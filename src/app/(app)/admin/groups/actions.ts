"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { m } from "@/i18n";
import { requireRole } from "@/lib/auth/session";
import { searchMemberCandidates, type MemberCandidate } from "@/lib/data/groups";
import { dbErrorMessage, violatedConstraint } from "@/lib/db-errors";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation/auth";
import { groupSchema, idSchema } from "@/lib/validation/users";

// Guruhlarni faqat markaz admini boshqaradi. Har bir soʻrov foydalanuvchi
// sessiyasi bilan bajariladi — RLS boshqa markaz guruhlariga yozishga yoʻl qoʻymaydi.

export type GroupFormState = { ok?: boolean; id?: string; error?: string; fieldErrors?: Record<string, string> };
export type GroupActionResult = { ok: true } | { ok: false; error: string };

function refresh() {
  revalidatePath("/admin", "layout");
}

function groupFailure(error: { code?: string; message?: string; details?: string | null }): GroupFormState {
  if (violatedConstraint(error) === "groups_org_name_key") return { fieldErrors: { name: m.mutations.groupNameTaken } };
  return { error: dbErrorMessage(error) };
}

function parseGroup(formData: FormData) {
  return groupSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") ?? undefined,
  });
}

export async function createGroupAction(_prev: GroupFormState, formData: FormData): Promise<GroupFormState> {
  const user = await requireRole("admin");
  const parsed = parseGroup(formData);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("groups")
    .insert({ organization_id: user.organizationId!, ...parsed.data })
    .select("id")
    .single();
  if (error) return groupFailure(error);
  refresh();
  return { ok: true, id: data.id };
}

export async function updateGroupAction(_prev: GroupFormState, formData: FormData): Promise<GroupFormState> {
  await requireRole("admin");
  const id = idSchema.safeParse(formData.get("groupId"));
  if (!id.success) return { error: m.mutations.invalidValue };
  const parsed = parseGroup(formData);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase.from("groups").update(parsed.data).eq("id", id.data).select("id");
  if (error) return groupFailure(error);
  if (data.length === 0) return { error: m.mutations.notFound };
  refresh();
  return { ok: true, id: id.data };
}

/**
 * Oʻchirilgan guruh sahifasi qayta chizilmasligi uchun bu yerda kesh yangilanmaydi:
 * mijoz guruhlar roʻyxatiga oʻtadi, u esa har safar yangi maʼlumot bilan yuklanadi.
 */
export async function deleteGroupAction(groupId: string): Promise<GroupActionResult> {
  await requireRole("admin");
  const id = idSchema.safeParse(groupId);
  if (!id.success) return { ok: false, error: m.mutations.invalidValue };

  const supabase = await createClient();
  const { data, error } = await supabase.from("groups").delete().eq("id", id.data).select("id");
  if (error) return { ok: false, error: dbErrorMessage(error) };
  if (data.length === 0) return { ok: false, error: m.mutations.notFound };
  return { ok: true };
}

export async function searchCandidatesAction(groupId: string, query: string): Promise<MemberCandidate[]> {
  await requireRole("admin");
  const id = idSchema.safeParse(groupId);
  if (!id.success) return [];
  return searchMemberCandidates(id.data, String(query ?? "").slice(0, 80));
}

const addMembersSchema = z.object({ groupId: idSchema, userIds: z.array(idSchema).min(1).max(100) });

export async function addMembersAction(groupId: string, userIds: string[]): Promise<GroupActionResult & { added?: number }> {
  await requireRole("admin");
  const parsed = addMembersSchema.safeParse({ groupId, userIds });
  if (!parsed.success) return { ok: false, error: m.mutations.invalidValue };

  const supabase = await createClient();
  const [{ data: group, error: groupError }, { data: existing, error: existingError }] = await Promise.all([
    supabase.from("groups").select("organization_id").eq("id", parsed.data.groupId).maybeSingle(),
    supabase.from("group_members").select("user_id").eq("group_id", parsed.data.groupId),
  ]);
  if (groupError || existingError) return { ok: false, error: dbErrorMessage(groupError ?? existingError) };
  if (!group) return { ok: false, error: m.mutations.notFound };

  const already = new Set(existing.map((row) => row.user_id));
  const fresh = [...new Set(parsed.data.userIds)].filter((id) => !already.has(id));
  if (fresh.length > 0) {
    const { error } = await supabase.from("group_members").insert(
      fresh.map((userId) => ({
        group_id: parsed.data.groupId,
        user_id: userId,
        // Ikkalasini baza triggeri profil va guruhdan qayta hisoblaydi (ishonch manbai — baza)
        organization_id: group.organization_id,
        member_role: "student" as const,
      })),
    );
    if (error) return { ok: false, error: dbErrorMessage(error) };
  }
  refresh();
  return { ok: true, added: fresh.length };
}

export async function removeMemberAction(groupId: string, userId: string): Promise<GroupActionResult> {
  await requireRole("admin");
  const group = idSchema.safeParse(groupId);
  const member = idSchema.safeParse(userId);
  if (!group.success || !member.success) return { ok: false, error: m.mutations.invalidValue };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("group_members")
    .delete()
    .eq("group_id", group.data)
    .eq("user_id", member.data)
    .select("user_id");
  if (error) return { ok: false, error: dbErrorMessage(error) };
  if (data.length === 0) return { ok: false, error: m.mutations.notFound };
  refresh();
  return { ok: true };
}
