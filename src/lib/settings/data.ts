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
 * Baza xatosi tashlanadi — tashlangan xato keshlanmaydi, keyingi soʻrov qayta urinadi.
 * null — kalit sozlanmagan (tizim holati kartasida koʻrsatiladi) yoki nom boʻsh.
 */
async function cachedPlatformName(): Promise<string | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(PLATFORM_NAME_TAG);
  let client;
  try {
    client = createAdminClient();
  } catch (error) {
    if (error instanceof ConfigError) return null;
    throw error;
  }
  const { data, error } = await client.from("app_settings").select("platform_name").maybeSingle();
  if (error) throw new Error(error.message);
  return data?.platform_name?.trim() || null;
}

/**
 * Platforma nomi (brend): menyu, kirish sahifasi va brauzer sarlavhasida. Kirish sahifasida
 * sessiya yoʻq, shuning uchun server kaliti bilan faqat shu bitta maydon oʻqiladi. Xato yoki
 * kalit boʻlmasa — standart nom (u joriy tilda, shuning uchun keshdan tashqarida tanlanadi).
 */
export const getPlatformName = cache(async (): Promise<string> => {
  try {
    return (await cachedPlatformName()) ?? m.common.appName;
  } catch (error) {
    console.error("platform name:", error instanceof Error ? error.message : error);
    return m.common.appName;
  }
});
