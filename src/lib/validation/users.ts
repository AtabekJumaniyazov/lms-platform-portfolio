import { z } from "zod";
import { m } from "@/i18n";
import { isValidUsername, normalizeUsername } from "@/lib/auth/username";

const v = m.validation;

/**
 * Zod xabari "dangasa" — tekshiruv paytidagi (foydalanuvchi) tilida olinadi. Sxemalar modul
 * darajasida bir marta yaratiladi, shuning uchun matnni shu yerda oʻqib qoʻyib boʻlmaydi.
 */
export type LazyMessage = { error: () => string };

/** Bo'sh joylarni yig'ishtiradi: "  Ali   Valiyev " -> "Ali Valiyev". */
export function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

const text = (min: number, max: number, message: LazyMessage) =>
  z
    .string(message)
    .transform(cleanText)
    .pipe(z.string().min(min, message).max(max, message));

export const idSchema = z.guid();

export const fullNameSchema = text(2, 120, { error: () => v.fullNameLength });

export const usernameSchema = z
  .string({ error: () => v.usernameRequired })
  .transform(normalizeUsername)
  .pipe(z.string().min(1, { error: () => v.usernameRequired }).refine(isValidUsername, { error: () => v.usernameInvalid }));

export const userStatusSchema = z.enum(["active", "blocked", "archived"]);
export const orgStatusSchema = z.enum(["active", "suspended"]);

/** Admin yaratadigan rollar. Super admin rolini hech kim yaratmaydi. */
export const managedRoleSchema = z.enum(["admin", "teacher", "student"], { error: () => v.selectRole });

export const createUserSchema = z.object({
  fullName: fullNameSchema,
  username: usernameSchema,
  role: managedRoleSchema,
  organizationId: z.guid({ error: () => v.selectOrganization }),
  groupId: z.union([z.literal(""), z.guid()]).optional(),
});

export const updateUserSchema = z.object({
  userId: idSchema,
  fullName: fullNameSchema,
  username: usernameSchema,
});

export const BULK_MAX = 50;

/**
 * Roʻyxat: har qatorda bitta ism-familiya. Excel'dan ikki ustun (familiya | ism)
 * nusxalansa, ular orasidagi tab boʻsh joyga aylanadi.
 */
export function parseBulkNames(raw: string): { names: string[]; errors: string[] } {
  const lines = raw
    .split(/\r?\n/)
    .map(cleanText)
    .filter(Boolean);
  const errors: string[] = [];
  const names: string[] = [];
  lines.forEach((line, index) => {
    if (line.length < 2 || line.length > 120) {
      errors.push(v.bulkLineInvalid.replace("{line}", String(index + 1)));
    } else {
      names.push(line);
    }
  });
  if (lines.length === 0) errors.push(v.bulkEmpty);
  if (lines.length > BULK_MAX) errors.push(v.bulkTooMany.replace("{max}", String(BULK_MAX)));
  return { names, errors };
}

export const orgSchema = z.object({
  name: text(2, 150, { error: () => v.orgNameLength }),
  code: z
    .string({ error: () => v.orgCodeInvalid })
    .transform((s) => s.trim().toLowerCase())
    .pipe(z.string().regex(/^[a-z0-9][a-z0-9-]{0,18}[a-z0-9]$/, { error: () => v.orgCodeInvalid })),
});

export const groupSchema = z.object({
  name: text(2, 100, { error: () => v.groupNameLength }),
  description: z
    .string()
    .optional()
    .transform((s) => (s ?? "").trim())
    .pipe(z.string().max(1000, { error: () => v.descriptionLong }))
    .transform((s) => s || null),
});
