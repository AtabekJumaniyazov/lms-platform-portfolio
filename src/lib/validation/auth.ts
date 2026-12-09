import { z } from "zod";
import { m } from "@/i18n";

const pe = m.auth.passwordErrors;

export const loginSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(128),
  next: z.string().max(512).optional(),
});

/** Parol siyosati. 72 — bcrypt cheklovi (undan uzun qismi hisobga olinmaydi). */
export const newPasswordSchema = z
  .string()
  .min(8, { error: () => pe.tooShort })
  .max(72, { error: () => pe.tooLong })
  .regex(/\p{L}/u, { error: () => pe.needLetter })
  .regex(/\d/, { error: () => pe.needDigit });

export function changePasswordSchema(opts: { username: string; requireCurrent: boolean }) {
  return z
    .object({
      currentPassword: z.string().max(128).optional(),
      newPassword: newPasswordSchema,
      confirmPassword: z.string().max(128),
    })
    .superRefine((v, ctx) => {
      if (opts.requireCurrent && !v.currentPassword) {
        ctx.addIssue({ code: "custom", path: ["currentPassword"], message: pe.currentRequired });
      }
      if (v.newPassword !== v.confirmPassword) {
        ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: pe.mismatch });
      }
      if (v.newPassword.toLowerCase() === opts.username.toLowerCase()) {
        ctx.addIssue({ code: "custom", path: ["newPassword"], message: pe.sameAsUsername });
      }
      if (opts.requireCurrent && v.currentPassword && v.currentPassword === v.newPassword) {
        ctx.addIssue({ code: "custom", path: ["newPassword"], message: pe.sameAsCurrent });
      }
    });
}

/** Zod xatolarini maydon -> birinchi xabar koʻrinishiga keltiradi. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}
