import { z } from "zod";
import { format } from "@/lib/utils";
import { m } from "@/i18n";
import { cleanText } from "./users";

// Platforma sozlamalari formasi. Chegaralar bazadagi CHECK cheklovlari bilan bir xil
// (app_settings): server baribir ularni qayta tekshiradi.

const e = m.settings.errors;

function intRange(min: number, max: number) {
  const message = { error: () => format(e.range, { min, max }) };
  return z.coerce.number(message).int(message).min(min, message).max(max, message);
}

/** "pdf, .DOCX  py" -> ["pdf", "docx", "py"] (takrorlarsiz, tartib saqlanadi). */
export function parseExtensions(raw: string): string[] {
  const items = raw
    .split(/[\s,;]+/)
    .map((item) => item.trim().replace(/^\.+/, "").toLowerCase())
    .filter(Boolean);
  return [...new Set(items)];
}

const extensionsMessage = { error: () => e.extensions };

export const settingsSchema = z.object({
  platformName: z
    .string({ error: () => e.platformName })
    .transform(cleanText)
    .pipe(z.string().min(1, { error: () => e.platformName }).max(80, { error: () => e.platformName })),
  maxUploadMb: intRange(1, 5120),
  maxVideoMb: intRange(1, 51200),
  allowedExtensions: z
    .string(extensionsMessage)
    .transform(parseExtensions)
    .pipe(z.array(z.string().regex(/^[a-z0-9]{1,10}$/, extensionsMessage)).min(1, extensionsMessage).max(100, extensionsMessage)),
  videoCompletePercent: intRange(50, 100),
  loginMaxFailures: intRange(3, 20),
  loginLockMinutes: intRange(1, 1440),
  loginIpMaxFailures: intRange(10, 1000),
  attendanceEditDays: intRange(0, 30),
});

export type SettingsInput = z.infer<typeof settingsSchema>;
