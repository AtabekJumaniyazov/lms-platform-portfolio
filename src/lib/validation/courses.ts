import { z } from "zod";
import { m } from "@/i18n";
import { cleanText, idSchema, type LazyMessage } from "./users";

const v = m.validation;

/** Bir qatorli matn: ortiqcha boʻsh joylar yigʻiladi. */
const line = (min: number, max: number, message: LazyMessage) =>
  z
    .string(message)
    .transform(cleanText)
    .pipe(z.string().min(min, message).max(max, message));

/** Koʻp qatorli ixtiyoriy matn: boʻsh boʻlsa — null. Qator tashlanishlari saqlanadi. */
const optionalText = (max: number, message: LazyMessage) =>
  z
    .string()
    .nullish()
    .transform((s) => (s ?? "").replace(/\r\n/g, "\n").trim())
    .pipe(z.string().max(max, message))
    .transform((s) => s || null);

export const courseSchema = z.object({
  title: line(2, 150, { error: () => v.courseTitleLength }),
  description: optionalText(5000, { error: () => v.courseDescriptionLong }),
});

export const createCourseSchema = courseSchema.extend({
  teacherIds: z.array(idSchema).max(50),
  groupIds: z.array(idSchema).max(200),
});

export const outlineKindSchema = z.enum(["module", "topic", "lesson"]);
export type OutlineKind = z.infer<typeof outlineKindSchema>;

export const itemTitleSchema = line(1, 150, { error: () => v.itemTitleLength });
export const itemDescriptionSchema = optionalText(2000, { error: () => v.itemDescriptionLong });
export const lessonTitleSchema = line(1, 200, { error: () => v.lessonTitleLength });

export const lessonContentSchema = z.object({
  lessonId: idSchema,
  title: lessonTitleSchema,
  body: optionalText(100_000, { error: () => v.lessonBodyLong }),
});

export const materialTitleSchema = line(1, 200, { error: () => m.lesson.titleLength });

export const linkUrlSchema = z
  .string()
  .trim()
  .max(2000, { error: () => m.lesson.linkUrlInvalid })
  .refine((value) => {
    if (/\s/.test(value)) return false;
    try {
      const url = new URL(value);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch {
      return false;
    }
  }, { error: () => m.lesson.linkUrlInvalid });

export const reorderSchema = z.object({
  kind: z.enum(["module", "topic", "lesson", "material"]),
  parentId: idSchema,
  ids: z.array(idSchema).min(1).max(500),
});

export const uploadRequestSchema = z.object({
  lessonId: idSchema,
  purpose: z.enum(["video", "material"]),
  fileName: z.string().trim().min(1).max(255),
  size: z.number().int().positive(),
  contentType: z.string().max(200),
});

export const progressSchema = z.object({
  lessonId: idSchema,
  position: z.number().int().min(0).max(86_400).nullable(),
  duration: z.number().int().min(1).max(86_400).nullable(),
});
