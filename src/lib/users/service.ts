import "server-only";
import { m } from "@/i18n";
import { configErrorMessage } from "@/lib/auth/errors";
import type { SessionUser } from "@/lib/auth/session";
import { usernameToEmail } from "@/lib/auth/username";
import { dbErrorMessage, isEmailTakenError } from "@/lib/db-errors";
import { ConfigError } from "@/lib/env";
import { getClientIp, getUserAgent } from "@/lib/request";
import { createAdminClient, isInvalidKeyError } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Enums, Json } from "@/types/database";
import { generateTempPassword } from "./password";
import type { Credentials } from "./types";
import { nextAvailableUsername, suggestUsername } from "./username-suggest";

// ---------------------------------------------------------------------
// Ruxsat tartibi (har bir amalda):
//   1) foydalanuvchi sessiyasi bilan bazadagi tekshiruv (assert_* / RLS) —
//      kim nimani boshqara olishini FAQAT baza hal qiladi;
//   2) shundan keyingina secret key bilan Auth Admin API (yaratish, parol,
//      login, oʻchirish) va audit yozuvi.
// ---------------------------------------------------------------------

export type ManagedRole = "admin" | "teacher" | "student";

export type { Credentials } from "./types";

export type ServiceFailure = { ok: false; error: string; field?: "username"; suggestion?: string };
export type ServiceResult<T extends object = object> = ({ ok: true } & T) | ServiceFailure;

type AdminClient = ReturnType<typeof createAdminClient>;

const mu = m.mutations;

function fail(error: string, extra: Omit<ServiceFailure, "ok" | "error"> = {}): ServiceFailure {
  return { ok: false, error, ...extra };
}

function getAdmin(): { admin: AdminClient } | ServiceFailure {
  try {
    return { admin: createAdminClient() };
  } catch (error) {
    if (error instanceof ConfigError) return fail(configErrorMessage(error.variable, error.reason));
    throw error;
  }
}

function authFailure(scope: string, error: { code?: string; status?: number; message?: string }): ServiceFailure {
  if (isInvalidKeyError(error)) return fail(configErrorMessage("SUPABASE_SECRET_KEY", "invalid"));
  console.error(`${scope}:`, error.code, error.status, error.message);
  return fail(mu.unknown);
}

async function audit(
  admin: AdminClient,
  actor: SessionUser,
  action: string,
  entityId: string,
  organizationId: string | null,
  details: Json = {},
) {
  const { error } = await admin.rpc("log_audit_event", {
    p_actor_id: actor.id,
    p_action: action,
    p_entity_type: "profiles",
    p_entity_id: entityId,
    // Generatsiya qilingan tur juda qatʼiy: SQL funksiya null qabul qiladi
    p_organization_id: organizationId as string,
    p_details: details,
    p_ip: await getClientIp(),
    p_user_agent: (await getUserAgent()) ?? undefined,
  });
  if (error) console.error("log_audit_event:", error.message);
}

/** base bilan boshlanadigan band loginlar (butun platforma boʻyicha). */
async function takenUsernames(admin: AdminClient, base: string): Promise<Set<string> | null> {
  const { data, error } = await admin.from("profiles").select("username").like("username", `${base}%`).limit(1000);
  if (error) {
    console.error("takenUsernames:", error.message);
    return null;
  }
  return new Set(data.map((row) => row.username));
}

type Target = { id: string; username: string; full_name: string; organization_id: string | null; last_login_at: string | null };

/** Boshqarish huquqini bazada tekshiradi va maqsadli profilni qaytaradi. */
async function loadManageableUser(userId: string): Promise<{ target: Target } | ServiceFailure> {
  const supabase = await createClient();
  const { error: assertError } = await supabase.rpc("assert_can_manage_user", { p_user_id: userId });
  if (assertError) return fail(dbErrorMessage(assertError));
  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, full_name, organization_id, last_login_at")
    .eq("id", userId)
    .maybeSingle();
  if (error) return fail(dbErrorMessage(error));
  if (!data) return fail(mu.notFound);
  return { target: data };
}

// ---------------------------------------------------------------------
// Yaratish
// ---------------------------------------------------------------------

export type NewAccount = { fullName: string; username?: string };

export type CreateAccountsInput = {
  role: ManagedRole;
  organizationId: string;
  people: NewAccount[];
  /** Login band boʻlsa raqam qoʻshib davom etish (roʻyxat bilan qoʻshishda). */
  autoSuffix: boolean;
  groupId?: string | null;
};

export type CreateAccountsResult = {
  created: Credentials[];
  failed: { fullName: string; error: string; field?: "username"; suggestion?: string }[];
  /** Hisoblar yaratildi, lekin guruhga qoʻshishda xato boʻldi. */
  groupError?: string;
};

export async function createAccounts(
  actor: SessionUser,
  input: CreateAccountsInput,
): Promise<ServiceResult<CreateAccountsResult>> {
  const supabase = await createClient();
  const { error: assertError } = await supabase.rpc("assert_can_create_user", {
    p_organization_id: input.organizationId,
    p_role: input.role,
  });
  if (assertError) return fail(dbErrorMessage(assertError));

  const client = getAdmin();
  if ("ok" in client) return client;
  const { admin } = client;

  const result: CreateAccountsResult = { created: [], failed: [] };
  const reserved = new Set<string>();

  for (const person of input.people) {
    const base = person.username || suggestUsername(person.fullName) || "user";
    const taken = await takenUsernames(admin, base);
    if (!taken) {
      result.failed.push({ fullName: person.fullName, error: mu.unknown });
      continue;
    }
    for (const name of reserved) taken.add(name);

    let username = base;
    let outcome: Credentials | CreateAccountsResult["failed"][number] | null = null;
    for (let attempt = 0; attempt < 5 && !outcome; attempt++) {
      if (taken.has(username)) {
        const suggestion = nextAvailableUsername(username, taken);
        if (!input.autoSuffix) {
          outcome = { fullName: person.fullName, error: mu.usernameTaken, field: "username", suggestion };
          break;
        }
        username = suggestion;
      }
      const password = generateTempPassword();
      const { data, error } = await admin.auth.admin.createUser({
        email: usernameToEmail(username),
        password,
        email_confirm: true,
        app_metadata: {
          lms_role: input.role,
          organization_id: input.organizationId,
          full_name: person.fullName,
          created_by: actor.id,
          must_change_password: true,
        },
      });
      if (!error && data.user) {
        outcome = { userId: data.user.id, fullName: person.fullName, username, password };
      } else if (isEmailTakenError(error)) {
        // Auth'da shu nomli (profilsiz) hisob bor yoki parallel yaratildi
        taken.add(username);
      } else {
        const failure = authFailure("createUser", error ?? {});
        // Kalit xatosi hamma qatorga taʼsir qiladi — darhol toʻxtaymiz
        if (failure.error !== mu.unknown) return failure;
        outcome = { fullName: person.fullName, error: failure.error };
      }
    }
    outcome ??= { fullName: person.fullName, error: mu.usernameTaken, field: "username" };
    if ("password" in outcome) {
      reserved.add(outcome.username);
      result.created.push(outcome);
    } else {
      result.failed.push(outcome);
    }
  }

  if (input.groupId && result.created.length > 0) {
    // Guruhga qoʻshish — foydalanuvchi sessiyasi bilan (RLS: faqat oʻz markazi guruhi)
    const { error } = await supabase.from("group_members").insert(
      result.created.map((c) => ({
        group_id: input.groupId!,
        user_id: c.userId,
        // Quyidagi ikkalasini baza triggeri profil va guruhdan qayta hisoblaydi
        organization_id: input.organizationId,
        member_role: input.role === "teacher" ? ("teacher" as const) : ("student" as const),
      })),
    );
    if (error) result.groupError = dbErrorMessage(error);
  }

  return { ok: true, ...result };
}

// ---------------------------------------------------------------------
// Parolni tiklash: yangi vaqtinchalik parol -> barcha sessiyalar yopiladi
// (Auth buni oʻzi qiladi) -> keyingi kirishda almashtirish majburiy.
// ---------------------------------------------------------------------

export async function resetPassword(
  actor: SessionUser,
  userId: string,
): Promise<ServiceResult<{ credentials: Credentials }>> {
  const loaded = await loadManageableUser(userId);
  if ("ok" in loaded) return loaded;
  const { target } = loaded;

  const client = getAdmin();
  if ("ok" in client) return client;
  const { admin } = client;

  const password = generateTempPassword();
  const { error: updateError } = await admin.auth.admin.updateUserById(userId, { password });
  if (updateError) return authFailure("resetPassword", updateError);

  // Tartib muhim: parol oʻrnatilganda trigger belgini oladi, shuning uchun belgi KEYIN qoʻyiladi
  const supabase = await createClient();
  const { error: flagError } = await supabase.rpc("admin_flag_password_reset", { p_user_id: userId });
  if (flagError) return fail(dbErrorMessage(flagError));

  await audit(admin, actor, "auth.password_reset", userId, target.organization_id);
  return {
    ok: true,
    credentials: { userId, fullName: target.full_name, username: target.username, password },
  };
}

// ---------------------------------------------------------------------
// Holat: bloklash / arxivlash / faollashtirish (token hook va RLS darhol amal qiladi)
// ---------------------------------------------------------------------

export async function setStatus(userId: string, status: Enums<"user_status">): Promise<ServiceResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_user_status", { p_user_id: userId, p_status: status });
  return error ? fail(dbErrorMessage(error)) : { ok: true };
}

// ---------------------------------------------------------------------
// Tahrirlash: ism (bazada) va login (Auth email -> trigger profilni yangilaydi)
// ---------------------------------------------------------------------

export async function updateAccount(
  actor: SessionUser,
  input: { userId: string; fullName: string; username: string },
): Promise<ServiceResult> {
  const loaded = await loadManageableUser(input.userId);
  if ("ok" in loaded) return loaded;
  const { target } = loaded;
  const supabase = await createClient();

  if (input.fullName !== target.full_name) {
    const { error } = await supabase.rpc("admin_update_user", { p_user_id: input.userId, p_full_name: input.fullName });
    if (error) return fail(dbErrorMessage(error));
  }

  if (input.username !== target.username) {
    const client = getAdmin();
    if ("ok" in client) return client;
    const { admin } = client;

    const taken = await takenUsernames(admin, input.username);
    if (!taken) return fail(mu.unknown);
    if (taken.has(input.username)) {
      return fail(mu.usernameTaken, { field: "username", suggestion: nextAvailableUsername(input.username, taken) });
    }
    // The database refuses any login change it was not told about first (guard_auth_email_change)
    const { error: grantError } = await admin.rpc("allow_username_change", {
      p_user_id: input.userId,
      p_username: input.username,
    });
    if (grantError) return authFailure("changeUsername", grantError);
    const { error } = await admin.auth.admin.updateUserById(input.userId, {
      email: usernameToEmail(input.username),
      email_confirm: true,
    });
    if (isEmailTakenError(error)) {
      taken.add(input.username);
      return fail(mu.usernameTaken, { field: "username", suggestion: nextAvailableUsername(input.username, taken) });
    }
    if (error) return authFailure("changeUsername", error);
    await audit(admin, actor, "auth.username_changed", input.userId, target.organization_id, {
      from: target.username,
      to: input.username,
    });
  }
  return { ok: true };
}

// ---------------------------------------------------------------------
// Oʻchirish — faqat hali kirmagan hisob (xato bilan yaratilgan). Qolganlari arxivlanadi:
// baholar va topshiriqlar tarixi yoʻqolmasligi kerak.
// ---------------------------------------------------------------------

export async function deleteAccount(actor: SessionUser, userId: string): Promise<ServiceResult> {
  const loaded = await loadManageableUser(userId);
  if ("ok" in loaded) return loaded;
  const { target } = loaded;
  if (target.last_login_at) return fail(mu.deleteOnlyNewUsers);

  const client = getAdmin();
  if ("ok" in client) return client;
  const { admin } = client;

  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) return authFailure("deleteUser", error);
  await audit(admin, actor, "auth.user_deleted", userId, target.organization_id, {
    username: target.username,
    full_name: target.full_name,
  });
  return { ok: true };
}
