"use server";

import { revalidatePath } from "next/cache";
import { m } from "@/i18n";
import { homeForRole, type Role } from "@/lib/auth/roles";
import { requireRole } from "@/lib/auth/session";
import { format } from "@/lib/utils";
import { fieldErrors } from "@/lib/validation/auth";
import {
  createUserSchema,
  idSchema,
  managedRoleSchema,
  parseBulkNames,
  updateUserSchema,
  userStatusSchema,
} from "@/lib/validation/users";
import { createAccounts, deleteAccount, resetPassword, setStatus, updateAccount } from "./service";
import type { Credentials } from "./types";

// Har bir amal: (1) sessiya va rol serverda qayta tekshiriladi, (2) kiritilgan
// maʼlumot tekshiriladi, (3) aniq ruxsatni baza hal qiladi (service.ts).

export type UserFormState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  /** Login band boʻlsa — boʻsh muqobil. */
  suggestion?: string;
  credentials?: Credentials[];
  /** Hisob yaratildi, lekin qoʻshimcha qadam (guruhga qoʻshish) bajarilmadi. */
  warning?: string;
  /** Roʻyxat bilan qoʻshishda yaratilmagan qatorlar. */
  failures?: string[];
};

export type ActionResult = { ok: true } | { ok: false; error: string };

function refreshSection(role: Role) {
  revalidatePath(homeForRole(role), "layout");
}

function invalid(): ActionResult {
  return { ok: false, error: m.mutations.invalidValue };
}

export async function createUserAction(_prev: UserFormState, formData: FormData): Promise<UserFormState> {
  const actor = await requireRole("super_admin", "admin");
  const parsed = createUserSchema.safeParse({
    fullName: formData.get("fullName"),
    username: formData.get("username"),
    role: formData.get("role"),
    // Admin faqat oʻz markaziga qoʻsha oladi — formadagi qiymatga ishonilmaydi
    organizationId: actor.role === "admin" ? actor.organizationId : formData.get("organizationId"),
    groupId: formData.get("groupId") ?? undefined,
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { fullName, username, role, organizationId, groupId } = parsed.data;

  const result = await createAccounts(actor, {
    role,
    organizationId,
    people: [{ fullName, username }],
    autoSuffix: false,
    groupId: groupId || null,
  });
  if (!result.ok) return { error: result.error };
  const failure = result.failed[0];
  if (failure) {
    return failure.field === "username"
      ? { fieldErrors: { username: failure.error }, suggestion: failure.suggestion }
      : { error: failure.error };
  }
  refreshSection(actor.role);
  return { ok: true, credentials: result.created, warning: result.groupError };
}

export async function bulkCreateUsersAction(_prev: UserFormState, formData: FormData): Promise<UserFormState> {
  const actor = await requireRole("super_admin", "admin");
  const errors: Record<string, string> = {};

  const role = managedRoleSchema.safeParse(formData.get("role"));
  if (!role.success) errors.role = m.validation.selectRole;
  const org = idSchema.safeParse(actor.role === "admin" ? actor.organizationId : formData.get("organizationId"));
  if (!org.success) errors.organizationId = m.validation.selectOrganization;
  const groupRaw = formData.get("groupId");
  const group = groupRaw ? idSchema.safeParse(groupRaw) : null;
  if (group && !group.success) errors.groupId = m.mutations.invalidValue;
  const bulk = parseBulkNames(String(formData.get("names") ?? ""));
  if (bulk.errors.length > 0) errors.names = bulk.errors.join(" ");

  if (!role.success || !org.success || Object.keys(errors).length > 0) return { fieldErrors: errors };

  const result = await createAccounts(actor, {
    role: role.data,
    organizationId: org.data,
    people: bulk.names.map((fullName) => ({ fullName })),
    autoSuffix: true,
    groupId: group?.success ? group.data : null,
  });
  if (!result.ok) return { error: result.error };
  if (result.created.length > 0) refreshSection(actor.role);

  const failures = result.failed.map((f) => format(m.users.bulkLine, { name: f.fullName, error: f.error }));
  if (result.created.length === 0) return { error: result.failed[0]?.error ?? m.mutations.unknown, failures };
  return { ok: true, credentials: result.created, failures, warning: result.groupError };
}

export async function updateUserAction(_prev: UserFormState, formData: FormData): Promise<UserFormState> {
  const actor = await requireRole("super_admin", "admin");
  const parsed = updateUserSchema.safeParse({
    userId: formData.get("userId"),
    fullName: formData.get("fullName"),
    username: formData.get("username"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const result = await updateAccount(actor, parsed.data);
  if (!result.ok) {
    return result.field
      ? { fieldErrors: { [result.field]: result.error }, suggestion: result.suggestion }
      : { error: result.error };
  }
  refreshSection(actor.role);
  return { ok: true };
}

export async function resetPasswordAction(userId: string): Promise<ActionResult & { credentials?: Credentials }> {
  const actor = await requireRole("super_admin", "admin");
  const id = idSchema.safeParse(userId);
  if (!id.success) return invalid();
  const result = await resetPassword(actor, id.data);
  if (!result.ok) return { ok: false, error: result.error };
  refreshSection(actor.role);
  return { ok: true, credentials: result.credentials };
}

export async function setUserStatusAction(userId: string, status: string): Promise<ActionResult> {
  const actor = await requireRole("super_admin", "admin");
  const id = idSchema.safeParse(userId);
  const next = userStatusSchema.safeParse(status);
  if (!id.success || !next.success) return invalid();
  const result = await setStatus(id.data, next.data);
  if (!result.ok) return { ok: false, error: result.error };
  refreshSection(actor.role);
  return { ok: true };
}

export async function deleteUserAction(userId: string): Promise<ActionResult> {
  const actor = await requireRole("super_admin", "admin");
  const id = idSchema.safeParse(userId);
  if (!id.success) return invalid();
  const result = await deleteAccount(actor, id.data);
  if (!result.ok) return { ok: false, error: result.error };
  refreshSection(actor.role);
  return { ok: true };
}
