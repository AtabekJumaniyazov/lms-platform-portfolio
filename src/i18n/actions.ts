"use server";

import { isLocale } from "@/i18n";
import { createClient } from "@/lib/supabase/server";
import { writeLocaleCookie } from "./server";

/** Interfeys tilini almashtirish: cookie va (kirgan boʻlsa) profil. Keyin sahifa qayta yuklanadi. */
export async function setLocaleAction(locale: string): Promise<{ ok: boolean }> {
  if (!isLocale(locale)) return { ok: false };
  await writeLocaleCookie(locale);
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (userId) {
    // RLS: foydalanuvchi faqat oʻz profilining "locale" ustunini oʻzgartira oladi
    const { error } = await supabase.from("profiles").update({ locale }).eq("id", userId);
    if (error) console.error("setLocaleAction:", error.message);
  }
  return { ok: true };
}
