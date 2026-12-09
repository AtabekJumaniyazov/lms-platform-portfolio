import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";
import { defaultLocale, isLocale, LOCALE_COOKIE, type Locale } from "@/i18n";

const ONE_YEAR = 60 * 60 * 24 * 365;

export async function readLocaleCookie(): Promise<Locale | null> {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : null;
}

export async function writeLocaleCookie(locale: Locale): Promise<void> {
  (await cookies()).set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: ONE_YEAR,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    httpOnly: false, // brauzer ham oʻqiydi (klient komponentlari matni)
  });
}

/**
 * Kirishdan keyin: kirish sahifasida til tanlangan boʻlsa — u profilga yoziladi;
 * aks holda profildagi til (boshqa qurilmada tanlangan) cookie'ga oʻtkaziladi.
 */
export async function syncLocaleOnLogin(supabase: SupabaseClient<Database>, userId: string): Promise<void> {
  const chosen = await readLocaleCookie();
  if (chosen) {
    const { error } = await supabase.from("profiles").update({ locale: chosen }).eq("id", userId);
    if (error) console.error("syncLocaleOnLogin:", error.message);
    return;
  }
  const { data, error } = await supabase.from("profiles").select("locale").eq("id", userId).maybeSingle();
  if (error) console.error("syncLocaleOnLogin:", error.message);
  if (data && isLocale(data.locale) && data.locale !== defaultLocale) await writeLocaleCookie(data.locale);
}
