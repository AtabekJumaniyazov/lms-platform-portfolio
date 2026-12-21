import { m } from "@/i18n";
import { format } from "@/lib/utils";

/** Server sozlamasi xatosi (kalit yo'q yoki noto'g'ri) uchun matn. Kalitning o'zi ko'rsatilmaydi. */
export function configErrorMessage(variable: string, reason: "missing" | "invalid"): string {
  const e = m.auth.errors;
  return format(reason === "invalid" ? e.serverKeyInvalid : e.serverConfig, { variable });
}

/** Bazadagi xatolar "LMS:<kalit>" koʻrinishida keladi (masalan LMS:account_blocked). */
export function extractLmsCode(message: string | null | undefined): string | null {
  const match = message?.match(/LMS:([a-z_]+)/);
  return match ? match[1] : null;
}

type AuthLikeError = { message?: string; status?: number; code?: string } | null | undefined;

/** Supabase Auth kirish xatosini foydalanuvchiga tushunarli matnga aylantiradi. */
export function signInErrorMessage(error: AuthLikeError): string {
  const e = m.auth.errors;
  if (!error) return e.unknown;
  switch (extractLmsCode(error.message)) {
    case "account_blocked":
      return e.accountBlocked;
    case "account_archived":
      return e.accountArchived;
    case "organization_suspended":
      return e.organizationSuspended;
    case "no_profile":
      return e.noProfile;
  }
  if (error.status === 429 || error.code === "over_request_rate_limit") return e.rateLimited;
  if (error.code === "captcha_failed") return e.captchaFailed;
  if (error.code === "invalid_credentials" || error.status === 400) return e.invalidCredentials;
  return e.unknown;
}
