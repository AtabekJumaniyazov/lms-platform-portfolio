import "server-only";
import type { SessionUser } from "@/lib/auth/session";
import { list, num, obj, optStr, str, strings } from "@/lib/data/json";
import { createClient } from "@/lib/supabase/server";
import { callTelegram, botUsername } from "@/lib/telegram/api";
import { cronSecret, telegramConfigured, webhookSecret } from "@/lib/telegram/config";
import type { TelegramCategory } from "@/lib/telegram/render";

// Telegram: ulanishlar (RLS — oʻziniki, oʻquvchi — ota-onalarniki, admin — markazniki),
// eʼlonlar va bot holati.

export type TelegramLink = {
  id: string;
  kind: "self" | "parent";
  tgUsername: string | null;
  tgName: string | null;
  muted: TelegramCategory[];
  createdAt: string;
};

export type MyTelegram = { configured: boolean; self: TelegramLink | null; parents: TelegramLink[] };

export async function getMyTelegram(user: SessionUser): Promise<MyTelegram> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("telegram_links")
    .select("id, kind, tg_username, tg_name, muted, created_at")
    .eq("profile_id", user.id)
    .order("created_at");
  if (error) throw new Error(error.message);
  const links: TelegramLink[] = data.map((row) => ({
    id: row.id,
    kind: row.kind === "parent" ? "parent" : "self",
    tgUsername: row.tg_username || null,
    tgName: row.tg_name || null,
    muted: row.muted as TelegramCategory[],
    createdAt: row.created_at,
  }));
  return {
    configured: telegramConfigured(),
    self: links.find((l) => l.kind === "self") ?? null,
    parents: links.filter((l) => l.kind === "parent"),
  };
}

export type OverviewLink = { id: string; kind: "self" | "parent"; tgUsername: string | null; tgName: string | null; createdAt: string };
export type OverviewRow = { id: string; fullName: string; username: string; role: string; links: OverviewLink[] };
export type TelegramOverview = {
  totals: { students: number; studentsLinked: number; parentsLinked: number; staff: number; staffLinked: number };
  rows: OverviewRow[];
};

export async function getTelegramOverview(search: string): Promise<TelegramOverview> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("telegram_overview", { p_search: search || undefined });
  if (error) throw new Error(error.message);
  const raw = obj(data);
  const t = obj(raw.totals);
  return {
    totals: {
      students: num(t.students),
      studentsLinked: num(t.students_linked),
      parentsLinked: num(t.parents_linked),
      staff: num(t.staff),
      staffLinked: num(t.staff_linked),
    },
    rows: list(raw.rows).map((r) => ({
      id: str(r.id),
      fullName: str(r.full_name),
      username: str(r.username),
      role: str(r.role),
      links: list(r.links).map((l) => ({
        id: str(l.id),
        kind: l.kind === "parent" ? "parent" : "self",
        tgUsername: optStr(l.tg_username) || null,
        tgName: optStr(l.tg_name) || null,
        createdAt: str(l.created_at),
      })),
    })),
  };
}

export type Announcement = {
  id: string;
  body: string;
  audience: string[];
  recipients: number;
  delivered: number;
  failed: number;
  createdAt: string;
  author: string | null;
  groups: string[];
};

export async function getAnnouncements(): Promise<Announcement[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("announcement_list");
  if (error) throw new Error(error.message);
  return list(data).map((a) => ({
    id: str(a.id),
    body: str(a.body),
    audience: strings(a.audience),
    recipients: num(a.recipients),
    delivered: num(a.delivered),
    failed: num(a.failed),
    createdAt: str(a.created_at),
    author: optStr(a.author),
    groups: strings(a.groups),
  }));
}

export type TelegramStatus = {
  configured: boolean;
  cron: boolean;
  bot: string | null;
  webhookUrl: string | null;
  webhookOk: boolean;
  pending: number;
  lastError: string | null;
};

/** Super admin: bot holati (token sozlanganmi, webhook qayerga ulangan). */
export async function getTelegramStatus(expectedUrl: string): Promise<TelegramStatus> {
  const configured = telegramConfigured();
  const status: TelegramStatus = {
    configured,
    cron: cronSecret() !== null,
    bot: null,
    webhookUrl: null,
    webhookOk: false,
    pending: 0,
    lastError: null,
  };
  if (!configured || !webhookSecret()) return status;
  const [bot, info] = await Promise.all([
    botUsername(),
    callTelegram<{ url?: string; pending_update_count?: number; last_error_message?: string }>("getWebhookInfo"),
  ]);
  status.bot = bot;
  if (info.ok) {
    status.webhookUrl = info.result.url || null;
    status.webhookOk = info.result.url === expectedUrl;
    status.pending = info.result.pending_update_count ?? 0;
    status.lastError = info.result.last_error_message ?? null;
  } else {
    status.lastError = info.description;
  }
  return status;
}
