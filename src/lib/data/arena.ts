import "server-only";
import { cache } from "react";
import {
  parseGroupCodes,
  parseLeaderboard,
  parseMatrix,
  parseOverview,
  parseProfile,
  parseSetView,
  parseStaffSets,
} from "@/lib/arena/model";
import { createClient } from "@/lib/supabase/server";
import { requestTime } from "@/lib/request";

// Arena: barcha oʻqishlar foydalanuvchi sessiyasi bilan (RLS va SECURITY DEFINER RPC'lar).
// Yashirin testlar bu yerda hech qachon oʻqilmaydi.

type RpcError = { message: string } | null;

function missing(error: RpcError): boolean {
  if (!error) return false;
  if (/LMS:(not_found|forbidden)/.test(error.message)) return true;
  throw new Error(error.message);
}

export const getArenaOverview = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("arena_overview");
  if (missing(error) || data === null) return null;
  return parseOverview(data);
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getArenaSetView(setId: string) {
  if (!UUID.test(setId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("arena_set_view", { p_set_id: setId });
  if (missing(error) || data === null) return null;
  return parseSetView(data);
}

/** Oʻquvchining faol arena sessiyasi (yoʻnaltirish uchun). */
export async function getActiveArenaSession(userId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("arena_sessions")
    .select("id, set_id")
    .eq("student_id", userId)
    .is("ended_at", null)
    .maybeSingle();
  return data;
}

export async function getLeaderboard(courseId: string, period: "week" | "month" | "all", groupId?: string | null) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("arena_leaderboard", {
    p_course_id: courseId,
    p_period: period,
    ...(groupId ? { p_group_id: groupId } : {}),
  });
  if (missing(error) || data === null) return null;
  return parseLeaderboard(data);
}

export type ShopItem = { key: string; kind: "avatar" | "frame" | "color" | "freeze"; price: number; emoji: string | null };

export async function getShop(userId: string) {
  const supabase = await createClient();
  const [items, purchases, profile] = await Promise.all([
    supabase.from("arena_items").select("key, kind, price, data, position").order("position"),
    supabase.from("arena_purchases").select("item_key").eq("student_id", userId),
    supabase.from("arena_profiles").select("*").eq("student_id", userId).maybeSingle(),
  ]);
  if (items.error) throw new Error(items.error.message);
  return {
    items: (items.data ?? []).map((i) => {
      const data = i.data && typeof i.data === "object" && !Array.isArray(i.data) ? i.data : {};
      return {
        key: i.key,
        kind: i.kind as ShopItem["kind"],
        price: i.price,
        emoji: typeof data.emoji === "string" ? data.emoji : null,
      } satisfies ShopItem;
    }),
    owned: new Set((purchases.data ?? []).map((p) => p.item_key)),
    profile: parseProfile(profile.data ?? {}),
  };
}

/** Avatar kalitlari -> emoji (reyting va profil uchun). */
export const getAvatarEmojis = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("arena_items").select("key, data").eq("kind", "avatar");
  const map: Record<string, string> = {};
  for (const row of data ?? []) {
    const d = row.data && typeof row.data === "object" && !Array.isArray(row.data) ? row.data : {};
    if (typeof d.emoji === "string") map[row.key] = d.emoji;
  }
  return map;
});

export async function getStaffSets() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("arena_staff_sets");
  if (error) throw new Error(error.message);
  return parseStaffSets(data);
}

export async function getArenaMatrix(setId: string, groupId?: string | null) {
  if (!UUID.test(setId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("arena_matrix", {
    p_set_id: setId,
    ...(groupId ? { p_group_id: groupId } : {}),
  });
  if (missing(error) || data === null) return null;
  return parseMatrix(data);
}

export async function getGroupCodes(courseId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("arena_group_codes_status", { p_course_id: courseId });
  if (error) throw new Error(error.message);
  return parseGroupCodes(data);
}

export type StaffSubmission = {
  id: string;
  problemId: string;
  studentId: string;
  language: string;
  source: string;
  status: string;
  passed: number | null;
  total: number | null;
  failedTest: number | null;
  timeMs: number | null;
  createdAt: string;
};

export async function getSetSubmissions(setId: string, studentId?: string | null, limit = 100): Promise<StaffSubmission[]> {
  const supabase = await createClient();
  let query = supabase
    .from("arena_submissions")
    .select("id, problem_id, student_id, language, source, status, passed, total, failed_test, time_ms, created_at")
    .eq("set_id", setId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (studentId) query = query.eq("student_id", studentId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []).map((s) => ({
    id: s.id,
    problemId: s.problem_id,
    studentId: s.student_id,
    language: s.language,
    source: s.source,
    status: s.status,
    passed: s.passed,
    total: s.total,
    failedTest: s.failed_test,
    timeMs: s.time_ms,
    createdAt: s.created_at,
  }));
}

export type ViolationRow = { id: number; studentId: string; kind: string; locked: boolean; createdAt: string };

export async function getSetViolations(setId: string, limit = 100): Promise<ViolationRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("arena_violations")
    .select("id, student_id, kind, locked, created_at, arena_sessions!inner(set_id)")
    .eq("arena_sessions.set_id", setId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []).map((v) => ({
    id: v.id,
    studentId: v.student_id,
    kind: v.kind,
    locked: v.locked,
    createdAt: v.created_at,
  }));
}

export type LoginStreak = { streak: number; activeToday: boolean; aliveYesterday: boolean };

/** Kunlik kirish seriyasi (RLS: oʻzining profili). */
export async function getLoginStreak(studentId: string): Promise<LoginStreak> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("arena_profiles")
    .select("login_streak, last_login_date")
    .eq("student_id", studentId)
    .maybeSingle();
  const now = await requestTime();
  const day = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(new Date(ms));
  const today = day(now);
  const yesterday = day(now - 86_400_000);
  const last = data?.last_login_date ?? null;
  const alive = last === today || last === yesterday;
  return { streak: alive ? (data?.login_streak ?? 0) : 0, activeToday: last === today, aliveYesterday: last === yesterday };
}

export type WeeklyWinners = {
  week: string | null;
  groups: { group: string; winners: { rank: number; name: string; xp: number; coins: number; me: boolean }[] }[];
};

export async function getWeeklyWinners(): Promise<WeeklyWinners> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("arena_weekly_winners_view");
  if (error) return { week: null, groups: [] };
  const o = (data ?? {}) as { week?: string | null; groups?: unknown };
  const groups = Array.isArray(o.groups) ? (o.groups as { group?: string; winners?: unknown }[]) : [];
  return {
    week: typeof o.week === "string" ? o.week : null,
    groups: groups.map((g) => ({
      group: String(g.group ?? ""),
      winners: (Array.isArray(g.winners) ? (g.winners as Record<string, unknown>[]) : []).map((w) => ({
        rank: Number(w.rank) || 0,
        name: String(w.name ?? ""),
        xp: Number(w.xp) || 0,
        coins: Number(w.coins) || 0,
        me: w.me === true,
      })),
    })),
  };
}
