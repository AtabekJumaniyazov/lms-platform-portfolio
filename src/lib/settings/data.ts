import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { cache } from "react";
import { ConfigError } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { m } from "@/i18n";

export type AppSettings = {
  platformName: string;
  maxUploadMb: number;
  maxVideoMb: number;
  allowedExtensions: string[];
  videoCompleteRatio: number;
  loginMaxFailures: number;
  loginLockMinutes: number;
  loginIpMaxFailures: number;
  /** Oʻqituvchi davomatni mashgʻulotdan keyin necha kun ichida oʻzgartira oladi. */
  attendanceEditDays: number;
  updatedAt: string;
  updatedBy: string | null;
};

/** Sozlamalar sahifasi uchun (RLS: oʻqish — har bir faol foydalanuvchi, oʻzgartirish — super admin). */
export async function getAppSettings(): Promise<AppSettings | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("app_settings")
    .select(
      "platform_name, max_upload_mb, max_video_upload_mb, allowed_extensions, video_complete_ratio, login_max_failures, login_lock_minutes, login_ip_max_failures, attendance_edit_days, updated_at, updater:profiles!app_settings_updated_by_fkey(full_name)",
    )
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return {
    platformName: data.platform_name,
    maxUploadMb: data.max_upload_mb,
    maxVideoMb: data.max_video_upload_mb,
    allowedExtensions: data.allowed_extensions,
    videoCompleteRatio: Number(data.video_complete_ratio),
    loginMaxFailures: data.login_max_failures,
    loginLockMinutes: data.login_lock_minutes,
    loginIpMaxFailures: data.login_ip_max_failures,
    attendanceEditDays: data.attendance_edit_days,
    updatedAt: data.updated_at,
    updatedBy: data.updater?.full_name ?? null,
  };
}

export const PLATFORM_NAME_TAG = "platform-name";

/**
 * Bazadagi nom — keshda (soatlab; sozlamalar saqlanganda darhol yangilanadi). Kesh tufayli
 * sahifa qobigʻi oldindan chizilayotganda (prerender) soʻrov uzilib qolmaydi.
 * Xato keshlanmasin deb qiymat qaytariladi: null — nom oʻqilmadi.
 */
async function cachedPlatformName(): Promise<{ name: string | null; error: string | null }> {
  "use cache";
  cacheLife("hours");
  cacheTag(PLATFORM_NAME_TAG);
  try {
    const { data, error } = await createAdminClient().from("app_settings").select("platform_name").maybeSingle();
    if (error) return { name: null, error: error.message };
    return { name: data?.platform_name?.trim() || null, error: null };
  } catch (error) {
    // Kalit sozlanmagani tizim holati kartasida koʻrsatiladi — bu yerda jim
    if (error instanceof ConfigError) return { name: null, error: null };
    return { name: null, error: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Platforma nomi (brend): menyu, kirish sahifasi va brauzer sarlavhasida. Kirish sahifasida
 * sessiya yoʻq, shuning uchun server kaliti bilan faqat shu bitta maydon oʻqiladi. Xato yoki
 * kalit boʻlmasa — standart nom (u joriy tilda, shuning uchun keshdan tashqarida tanlanadi).
 */
export const getPlatformName = cache(async (): Promise<string> => {
  const { name, error } = await cachedPlatformName();
  if (error) console.error("platform name:", error);
  return name ?? m.common.appName;
});
