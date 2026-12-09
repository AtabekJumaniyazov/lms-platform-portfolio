// Ochiq (brauzerga chiqadigan) sozlamalar. Maxfiy kalitlar bu yerda EMAS —
// ular faqat src/lib/supabase/admin.ts ichida, serverda o'qiladi.

export class ConfigError extends Error {
  constructor(
    public readonly variable: string,
    public readonly reason: "missing" | "invalid" = "missing",
  ) {
    super(`Sozlama ${reason === "missing" ? "yetishmayapti" : "noto'g'ri"}: ${variable}`);
    this.name = "ConfigError";
  }
}

export function getPublicEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url) throw new ConfigError("NEXT_PUBLIC_SUPABASE_URL");
  if (!key) throw new ConfigError("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  return { url, key };
}

/** Supabase Auth uchun ichki email domeni: login "ali" -> "ali@lms.local". */
export const AUTH_EMAIL_DOMAIN = "lms.local";
