"use server";

import { redirect } from "next/navigation";
import { captchaOptions } from "@/lib/auth/captcha";
import { m } from "@/i18n";
import { ConfigError } from "@/lib/env";
import { format } from "@/lib/utils";
import { getClientIp, getUserAgent } from "@/lib/request";
import { configErrorMessage } from "@/lib/auth/errors";
import { getSession } from "@/lib/auth/session";
import { usernameToEmail } from "@/lib/auth/username";
import { createAdminClient, createStatelessClient, isInvalidKeyError } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { changePasswordSchema, fieldErrors } from "@/lib/validation/auth";

export type ChangePasswordState = {
  success?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
};

export async function changePassword(_prev: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const pe = m.auth.passwordErrors;
  const e = m.auth.errors;

  // Foydalanuvchini har doim serverda qayta tekshiramiz
  const session = await getSession();
  if (session.kind === "anonymous") redirect("/login");
  if (session.kind === "orphan") redirect("/inactive");
  const { user } = session;
  if (user.status !== "active") redirect(`/inactive?reason=${user.status}`);

  const requireCurrent = !user.mustChangePassword;
  const parsed = changePasswordSchema({ username: user.username, requireCurrent }).safeParse({
    currentPassword: formData.get("currentPassword") ?? undefined,
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { currentPassword, newPassword } = parsed.data;

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch (error) {
    if (error instanceof ConfigError) return { error: configErrorMessage(error.variable, error.reason) };
    throw error;
  }

  const email = usernameToEmail(user.username);
  const ip = await getClientIp();

  // Ixtiyoriy almashtirishda joriy parol tekshiriladi (login cheklovi bilan birga)
  if (requireCurrent) {
    const { data: waitSeconds, error: guardError } = await admin.rpc("login_guard", {
      p_username: user.username,
      p_ip: ip,
    });
    if (guardError && isInvalidKeyError(guardError)) {
      return { error: configErrorMessage("SUPABASE_SECRET_KEY", "invalid") };
    }
    if (waitSeconds && waitSeconds > 0) {
      return { error: format(e.tooManyAttempts, { minutes: Math.max(1, Math.ceil(waitSeconds / 60)) }) };
    }
    const verifier = createStatelessClient();
    const { error: verifyError } = await verifier.auth.signInWithPassword({
      email,
      password: currentPassword!,
      options: captchaOptions(formData),
    });
    await admin.rpc("login_record", { p_username: user.username, p_ip: ip, p_success: !verifyError });
    if (verifyError?.code === "captcha_failed") return { error: e.captchaFailed };
    if (verifyError) return { fieldErrors: { currentPassword: pe.currentWrong } };
    await verifier.auth.signOut({ scope: "local" });
  }

  // Parolni joriy sessiya bilan almashtiramiz: Supabase boshqa qurilmalardagi
  // sessiyalarni yopadi, bazadagi trigger esa "almashtirish shart" belgisini oladi.
  const supabase = await createClient();
  const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });

  if (updateError) {
    if (updateError.code === "same_password") return { fieldErrors: { newPassword: pe.sameAsCurrent } };
    if (updateError.code === "weak_password") return { fieldErrors: { newPassword: pe.weak } };
    if (updateError.code !== "reauthentication_needed") {
      console.error("updateUser:", updateError.code, updateError.message);
      return { error: e.unknown };
    }
    // "Secure password change" yoqilgan boʻlsa — Admin API orqali, keyin qayta kirish
    const { error: adminError } = await admin.auth.admin.updateUserById(user.id, { password: newPassword });
    if (adminError) {
      if (adminError.code === "weak_password") return { fieldErrors: { newPassword: pe.weak } };
      console.error("admin.updateUserById:", adminError.code, adminError.message);
      return { error: e.unknown };
    }
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password: newPassword });
    if (signInError) redirect("/login");
  } else {
    // Yangi token: JWT'dagi must_change_password=false boʻladi
    await supabase.auth.refreshSession();
  }

  const { error: auditError } = await admin.rpc("log_audit_event", {
    p_actor_id: user.id,
    p_action: "auth.password_changed",
    p_entity_type: "profiles",
    p_entity_id: user.id,
    // super admin uchun null — SQL funksiya buni qabul qiladi (generatsiya qilingan tur juda qatʼiy)
    p_organization_id: user.organizationId as string,
    p_details: { forced: user.mustChangePassword },
    p_ip: ip,
    p_user_agent: (await getUserAgent()) ?? undefined,
  });
  if (auditError) console.error("log_audit_event:", auditError.message);

  return { success: true };
}
