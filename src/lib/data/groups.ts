import "server-only";
import { toGroupRows, type GroupRow } from "@/components/groups-card";
import type { Role } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import type { Enums } from "@/types/database";
import { searchPatterns } from "./filters";

/**
 * Joriy foydalanuvchiga koʻrinadigan guruhlar (RLS hal qiladi):
 * admin — markazining barcha guruhlari; oʻqituvchi va oʻquvchi — oʻz guruhlari.
 */
export async function getVisibleGroups(): Promise<GroupRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("groups")
    .select(
      "id, name, description, created_at, members:group_members(user_id, member_role, profile:profiles!group_members_user_id_fkey(full_name))",
    )
    .order("name");
  if (error) throw new Error(error.message);
  return toGroupRows(data);
}

/** Tanlash maydonlari uchun: faqat id va nom. */
export async function getGroupOptions(): Promise<{ id: string; name: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("groups").select("id, name").order("name");
  if (error) throw new Error(error.message);
  return data;
}

export type GroupMember = {
  userId: string;
  role: Enums<"group_member_role">;
  fullName: string;
  username: string;
  status: Enums<"user_status">;
  lastLoginAt: string | null;
  addedAt: string;
};

export type GroupDetail = {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  teachers: GroupMember[];
  students: GroupMember[];
};

/** Guruh va aʼzolari. Koʻrish huquqi boʻlmasa (yoki guruh yoʻq boʻlsa) — null. */
export async function getGroupDetail(groupId: string): Promise<GroupDetail | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("groups")
    .select(
      "id, name, description, created_at, members:group_members(user_id, member_role, added_at, profile:profiles!group_members_user_id_fkey(full_name, username, status, last_login_at))",
    )
    .eq("id", groupId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;

  const members: GroupMember[] = data.members
    .filter((mem) => mem.profile !== null)
    .map((mem) => ({
      userId: mem.user_id,
      role: mem.member_role,
      fullName: mem.profile!.full_name,
      username: mem.profile!.username,
      status: mem.profile!.status,
      lastLoginAt: mem.profile!.last_login_at,
      addedAt: mem.added_at,
    }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

  return {
    id: data.id,
    name: data.name,
    description: data.description,
    createdAt: data.created_at,
    teachers: members.filter((mem) => mem.role === "teacher"),
    students: members.filter((mem) => mem.role === "student"),
  };
}

export type MemberCandidate = { id: string; fullName: string; username: string; role: Role };

/** Guruhga qoʻshish uchun nomzodlar: markazdagi faol oʻqituvchi/oʻquvchilar, aʼzo boʻlmaganlar. */
export async function searchMemberCandidates(groupId: string, q: string): Promise<MemberCandidate[]> {
  const supabase = await createClient();
  const [groupRes, membersRes] = await Promise.all([
    supabase.from("groups").select("organization_id").eq("id", groupId).maybeSingle(),
    supabase.from("group_members").select("user_id").eq("group_id", groupId),
  ]);
  if (groupRes.error) throw new Error(groupRes.error.message);
  if (membersRes.error) throw new Error(membersRes.error.message);
  if (!groupRes.data) return [];
  const memberIds = new Set(membersRes.data.map((row) => row.user_id));

  // Enum tartibi: teacher < student — oʻqituvchilar roʻyxat boshida
  let query = supabase
    .from("profiles")
    .select("id, full_name, username, role")
    .eq("organization_id", groupRes.data.organization_id)
    .in("role", ["teacher", "student"])
    .eq("status", "active")
    .order("role")
    .order("full_name")
    .limit(60);
  for (const pattern of searchPatterns(q)) {
    query = query.or(`full_name.ilike."${pattern}",username.ilike."${pattern}"`);
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data
    .filter((p) => !memberIds.has(p.id))
    .slice(0, 20)
    .map((p) => ({ id: p.id, fullName: p.full_name, username: p.username, role: p.role }));
}
