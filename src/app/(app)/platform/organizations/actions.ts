"use server";

import { revalidatePath } from "next/cache";
import { m } from "@/i18n";
import { requireRole } from "@/lib/auth/session";
import { dbErrorMessage, violatedConstraint } from "@/lib/db-errors";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation/auth";
import { idSchema, orgSchema, orgStatusSchema } from "@/lib/validation/users";

// Oʻquv markazlarini faqat super admin boshqaradi (RLS: organizations_* siyosatlari).

export type OrgFormState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string> };
export type OrgActionResult = { ok: true } | { ok: false; error: string };

function refresh() {
  revalidatePath("/platform", "layout");
}

function orgFailure(error: { code?: string; message?: string; details?: string | null }): OrgFormState {
  if (violatedConstraint(error) === "organizations_code_key") return { fieldErrors: { code: m.mutations.orgCodeTaken } };
  return { error: dbErrorMessage(error) };
}

function parseOrg(formData: FormData) {
  return orgSchema.safeParse({ name: formData.get("name"), code: formData.get("code") });
}

export async function createOrganizationAction(_prev: OrgFormState, formData: FormData): Promise<OrgFormState> {
  await requireRole("super_admin");
  const parsed = parseOrg(formData);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.from("organizations").insert(parsed.data);
  if (error) return orgFailure(error);
  refresh();
  return { ok: true };
}

export async function updateOrganizationAction(_prev: OrgFormState, formData: FormData): Promise<OrgFormState> {
  await requireRole("super_admin");
  const id = idSchema.safeParse(formData.get("organizationId"));
  if (!id.success) return { error: m.mutations.invalidValue };
  const parsed = parseOrg(formData);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase.from("organizations").update(parsed.data).eq("id", id.data).select("id");
  if (error) return orgFailure(error);
  if (data.length === 0) return { error: m.mutations.notFound };
  refresh();
  return { ok: true };
}

export async function setOrganizationStatusAction(organizationId: string, status: string): Promise<OrgActionResult> {
  await requireRole("super_admin");
  const id = idSchema.safeParse(organizationId);
  const next = orgStatusSchema.safeParse(status);
  if (!id.success || !next.success) return { ok: false, error: m.mutations.invalidValue };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organizations")
    .update({ status: next.data })
    .eq("id", id.data)
    .select("id");
  if (error) return { ok: false, error: dbErrorMessage(error) };
  if (data.length === 0) return { ok: false, error: m.mutations.notFound };
  refresh();
  return { ok: true };
}

/** Faqat foydalanuvchisi yoʻq markaz oʻchadi — aks holda baza (FK) rad etadi. */
export async function deleteOrganizationAction(organizationId: string): Promise<OrgActionResult> {
  await requireRole("super_admin");
  const id = idSchema.safeParse(organizationId);
  if (!id.success) return { ok: false, error: m.mutations.invalidValue };

  const supabase = await createClient();
  const { data, error } = await supabase.from("organizations").delete().eq("id", id.data).select("id");
  if (error) return { ok: false, error: dbErrorMessage(error) };
  if (data.length === 0) return { ok: false, error: m.mutations.notFound };
  refresh();
  return { ok: true };
}
