"use server";

import { redirect } from "next/navigation";
import { m } from "@/i18n";
import { syncLocaleOnLogin } from "@/i18n/server";
import { ConfigError } from "@/lib/env";
import { format } from "@/lib/utils";
import { getClientIp } from "@/lib/request";
import { createAdminClient, isInvalidKeyError } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { configErrorMessage, signInErrorMessage } from "@/lib/auth/errors";
import { captchaOptions } from "@/lib/auth/captcha";
import { landingPath, safeNextPath, sessionHints } from "@/lib/auth/routing";
import { isValidUsername, normalizeUsername, usernameToEmail } from "@/lib/auth/username";
import { loginSchema } from "@/lib/validation/auth";

export type LoginState = { error?: string; username?: string };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const e = m.auth.errors;
  const parsed = loginSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
    next: formData.get("next") || undefined,
  });
  if (!parsed.success) return { error: e.invalidInput };

  const username = normalizeUsername(parsed.data.username);

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch (error) {
    if (error instanceof ConfigError) return { error: configErrorMessage(error.variable, error.reason), username };
    throw error;
  }

  // 1) Cheklov: shu login yoki IP'dan juda koʻp xato urinish boʻlsa — kutish
  const ip = await getClientIp();
  const { data: waitSeconds, error: guardError } = await admin.rpc("login_guard", {
    p_username: username,
    p_ip: ip,
  });
  if (guardError) {
    console.error("login_guard:", guardError.message);
    if (isInvalidKeyError(guardError)) {
      return { error: configErrorMessage("SUPABASE_SECRET_KEY", "invalid"), username };
    }
    return { error: e.unknown, username };
  }
  if (waitSeconds && waitSeconds > 0) {
    return { error: format(e.tooManyAttempts, { minutes: Math.max(1, Math.ceil(waitSeconds / 60)) }), username };
  }

  // 2) Kirish (notoʻgʻri formatdagi login Supabase'ga yuborilmaydi, lekin urinish sifatida yoziladi)
  const supabase = await createClient();
  const { data: signIn, error } = isValidUsername(username)
    ? await supabase.auth.signInWithPassword({
        email: usernameToEmail(username),
        password: parsed.data.password,
        options: captchaOptions(formData),
      })
    : { data: null, error: { message: "invalid_credentials", status: 400, code: "invalid_credentials" } };

  const { error: recordError } = await admin.rpc("login_record", {
    p_username: username,
    p_ip: ip,
    p_success: !error,
  });
  if (recordError) console.error("login_record:", recordError.message);

  if (error) return { error: signInErrorMessage(error), username };
  if (signIn?.user) await syncLocaleOnLogin(supabase, signIn.user.id);

  const { data: token } = await supabase.auth.getClaims();
  const next = safeNextPath(parsed.data.next);
  redirect(token ? landingPath(next, sessionHints(token.claims)) : (next ?? "/"));
}
