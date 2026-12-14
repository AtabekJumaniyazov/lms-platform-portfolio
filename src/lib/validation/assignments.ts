import { z } from "zod";
import { m } from "@/i18n";
import { cleanText, idSchema, type LazyMessage } from "./users";

const a = m.assignments;
const r = m.review;

/** Bir qatorli matn: ortiqcha boʻsh joylar yigʻiladi. */
export const line = (min: number, max: number, message: LazyMessage) =>
  z
    .string(message)
    .transform(cleanText)
    .pipe(z.string().min(min, message).max(max, message));

/** Koʻp qatorli ixtiyoriy matn: boʻsh boʻlsa — null. Qator tashlanishlari saqlanadi. */
export const optionalText = (max: number, message: LazyMessage) =>
  z
    .string()
    .nullish()
    .transform((s) => (s ?? "").replace(/\r\n/g, "\n").trim())
    .pipe(z.string().max(max, message))
    .transform((s) => s || null);

/** Forma belgisi (checkbox): "on" / "true" -> true, yoʻq boʻlsa -> false. */
export const checkbox = z.preprocess((value) => value === "on" || value === "true" || value === true, z.boolean());

const MIN_DUE = Date.UTC(2000, 0, 1);
const MAX_DUE = Date.UTC(2100, 0, 1);

/** Muddat: ISO vaqt (brauzer oʻz vaqt zonasidan aylantirib yuboradi) yoki boʻsh — muddatsiz. */
export const dueAtSchema = z
  .string()
  .nullish()
  .transform((s) => (s ?? "").trim())
  .refine((s) => {
    if (s === "") return true;
    const time = Date.parse(s);
    return /^\d{4}-\d{2}-\d{2}T/.test(s) && Number.isFinite(time) && time >= MIN_DUE && time < MAX_DUE;
  }, { error: () => a.dueInvalid })
  .transform((s) => (s === "" ? null : new Date(s).toISOString()));

export const numberFrom = (message: LazyMessage) =>
  z.preprocess(
    (value) => (typeof value === "string" ? Number(value.trim().replace(",", ".")) : value),
    z.number(message),
  );

export const extensionSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]{1,10}$/);

/** Nazorat turi: boʻsh — oddiy topshiriq. */
export const assessmentField = z
  .union([z.literal(""), z.literal("formative"), z.literal("bsb"), z.literal("chsb"), z.null()])
  .optional()
  .transform((v) => (v ? v : null));
/** Chorak 1–4; boʻsh — null. */
export const quarterField = z
  .union([z.literal(""), z.literal("1"), z.literal("2"), z.literal("3"), z.literal("4"), z.null()])
  .optional()
  .transform((v) => (v ? Number(v) : null));

export const assignmentSchema = z
  .object({
    title: line(2, 200, { error: () => a.titleLength }),
    description: optionalText(20_000, { error: () => a.descriptionLong }),
    dueAt: dueAtSchema,
    maxScore: numberFrom({ error: () => a.maxScoreInvalid })
      .refine((v) => v > 0 && v <= 1000, { error: () => a.maxScoreInvalid })
      .transform((v) => Math.round(v * 100) / 100),
    allowText: checkbox,
    allowFiles: checkbox,
    allowedExtensions: z
      .array(extensionSchema)
      .max(100)
      .transform((list) => [...new Set(list)].sort()),
    maxFileSizeMb: numberFrom({ error: () => a.maxFileSizeInvalid }).pipe(z.number().int({ error: () => a.maxFileSizeInvalid }).min(1, { error: () => a.maxFileSizeInvalid }).max(5120, { error: () => a.maxFileSizeInvalid })),
    maxFiles: numberFrom({ error: () => a.maxFilesInvalid }).pipe(z.number().int({ error: () => a.maxFilesInvalid }).min(1, { error: () => a.maxFilesInvalid }).max(20, { error: () => a.maxFilesInvalid })),
    allowLate: checkbox,
    isPublished: checkbox,
    assessment: assessmentField,
    quarter: quarterField,
  })
  .superRefine((value, ctx) => {
    if (value.assessment && !value.quarter) {
      ctx.addIssue({ code: "custom", path: ["quarter"], message: m.mutations.invalidValue });
    }
    if (!value.allowText && !value.allowFiles) {
      ctx.addIssue({ code: "custom", path: ["allowText"], message: a.formatRequired });
    }
    if (value.allowFiles && value.allowedExtensions.length === 0) {
      ctx.addIssue({ code: "custom", path: ["allowedExtensions"], message: a.extensionsRequired });
    }
  });

export type AssignmentInput = z.infer<typeof assignmentSchema>;

export const reorderAssignmentsSchema = z.object({
  lessonId: idSchema,
  ids: z.array(idSchema).min(1).max(500),
});

export const submissionUploadSchema = z.object({
  assignmentId: idSchema,
  fileName: z.string().trim().min(1).max(255),
  size: z.number().int().positive(),
  contentType: z.string().max(200),
});

export const submissionInputSchema = z.object({
  assignmentId: idSchema,
  text: z
    .string()
    .nullish()
    .transform((s) => (s ?? "").replace(/\r\n/g, "\n"))
    .pipe(z.string().max(21_000)),
  files: z
    .array(
      z.object({
        path: z.string().min(1).max(500),
        name: z.string().trim().min(1).max(255),
      }),
    )
    .max(20),
});

export const gradeInputSchema = z
  .object({
    submissionId: idSchema,
    decision: z.enum(["graded", "needs_revision"]),
    score: z.number().min(0).max(1000).nullable(),
    feedback: optionalText(5000, { error: () => r.feedbackLong }),
  })
  .superRefine((value, ctx) => {
    if (value.decision === "graded" && value.score === null) {
      ctx.addIssue({ code: "custom", path: ["score"], message: r.scoreRequired });
    }
  });
