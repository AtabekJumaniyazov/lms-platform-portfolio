"use server";

import { revalidatePath, updateTag } from "next/cache";
import { m } from "@/i18n";
import { requireRole } from "@/lib/auth/session";
import { PLATFORM_NAME_TAG } from "@/lib/settings/data";
import { dbErrorMessage } from "@/lib/db-errors";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation/auth";
import { settingsSchema } from "@/lib/validation/settings";

// Platforma sozlamalarini faqat super admin oʻzgartiradi (RLS: app_settings_update).
// Oʻzgarish audit jurnaliga trigger orqali yoziladi.

export type SettingsFormState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string> };

const FIELDS = [
  "platformName",
  "maxUploadMb",
  "maxVideoMb",
  "allowedExtensions",
  "videoCompletePercent",
  "loginMaxFailures",
  "loginLockMinutes",
  "loginIpMaxFailures",
  "attendanceEditDays",
] as const;

export async function updateSettingsAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  await requireRole("super_admin");
  const parsed = settingsSchema.safeParse(Object.fromEntries(FIELDS.map((name) => [name, formData.get(name) ?? ""])));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const d = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("app_settings")
    .update({
      platform_name: d.platformName,
      max_upload_mb: d.maxUploadMb,
      max_video_upload_mb: d.maxVideoMb,
      allowed_extensions: d.allowedExtensions,
      video_complete_ratio: d.videoCompletePercent / 100,
      login_max_failures: d.loginMaxFailures,
      login_lock_minutes: d.loginLockMinutes,
      login_ip_max_failures: d.loginIpMaxFailures,
      attendance_edit_days: d.attendanceEditDays,
    })
    .eq("id", true)
    .select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (data.length === 0) return { error: m.mutations.notFound };
  // Platforma nomi menyu va sarlavhalarda — butun ilova qayta chiziladi
  updateTag(PLATFORM_NAME_TAG);
  revalidatePath("/", "layout");
  return { ok: true };
}
