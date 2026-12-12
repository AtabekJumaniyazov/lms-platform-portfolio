import { z } from "zod";
import { ATTENDANCE_STATUSES } from "@/lib/schedule/attendance";
import { daysBetween, isIsoDate, isTime, timeToMinutes } from "@/lib/schedule/dates";
import { m } from "@/i18n";
import { cleanText, idSchema } from "./users";

// Jadval, xona va davomat formalari. Chegaralar bazadagi CHECK cheklovlari va RPC
// tekshiruvlari bilan bir xil — server baribir ularni qayta tekshiradi.

const se = m.schedule.errors;
const re = m.rooms.errors;

const lazy = (get: () => string) => ({ error: get });

/** Boʻsh satr -> undefined (ixtiyoriy maydonlar uchun). */
const emptyToUndefined = (value: unknown) => (typeof value === "string" && value.trim() === "" ? undefined : value);

const optionalId = z.preprocess(emptyToUndefined, idSchema.optional());

const timeSchema = z.string(lazy(() => se.time)).trim().refine(isTime, lazy(() => se.time));
const dateSchema = z.string(lazy(() => se.date)).trim().refine(isIsoDate, lazy(() => se.date));
const optionalDate = z.preprocess(emptyToUndefined, dateSchema.optional());

const MIN_MINUTES = 10;
const MAX_MINUTES = 8 * 60;

/**
 * Boshlanish va tugash vaqti juftligi: tugash keyin, davomiylik 10 daqiqa – 8 soat.
 * Vaqtlardan biri notoʻgʻri boʻlsa tekshirilmaydi — xato oʻsha maydonning oʻzida chiqadi.
 */
function checkTimes(value: { startsAt: string; endsAt: string }, ctx: z.RefinementCtx) {
  if (!isTime(String(value.startsAt)) || !isTime(String(value.endsAt))) return;
  const duration = timeToMinutes(value.endsAt) - timeToMinutes(value.startsAt);
  if (duration <= 0) {
    ctx.addIssue({ code: "custom", path: ["endsAt"], message: se.endAfterStart });
  } else if (duration < MIN_MINUTES || duration > MAX_MINUTES) {
    ctx.addIssue({ code: "custom", path: ["endsAt"], message: se.duration });
  }
}

export const roomSchema = z.object({
  name: z
    .string(lazy(() => re.name))
    .transform(cleanText)
    .pipe(z.string().min(1, lazy(() => re.name)).max(60, lazy(() => re.name))),
  capacity: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number(lazy(() => re.capacity))
      .int(lazy(() => re.capacity))
      .min(1, lazy(() => re.capacity))
      .max(1000, lazy(() => re.capacity))
      .optional(),
  ),
});
export type RoomInput = z.infer<typeof roomSchema>;

export const slotSchema = z
  .object({
    slotId: optionalId,
    groupId: idSchema,
    weekday: z.coerce
      .number(lazy(() => se.weekday))
      .int(lazy(() => se.weekday))
      .min(1, lazy(() => se.weekday))
      .max(7, lazy(() => se.weekday)),
    startsAt: timeSchema,
    endsAt: timeSchema,
    roomId: optionalId,
    validFrom: dateSchema,
    validUntil: optionalDate,
  })
  .superRefine((value, ctx) => {
    checkTimes(value, ctx);
    if (
      value.validUntil &&
      isIsoDate(String(value.validFrom)) &&
      isIsoDate(String(value.validUntil)) &&
      daysBetween(value.validFrom, value.validUntil) < 0
    ) {
      ctx.addIssue({ code: "custom", path: ["validUntil"], message: se.untilAfterFrom });
    }
  });
export type SlotInput = z.infer<typeof slotSchema>;

/** Qoʻshimcha mashgʻulot (groupId bilan) yoki koʻchirish (sessionId bilan). */
export const sessionTimeSchema = z
  .object({
    date: dateSchema,
    startsAt: timeSchema,
    endsAt: timeSchema,
    roomId: optionalId,
  })
  .superRefine(checkTimes);
export type SessionTimeInput = z.infer<typeof sessionTimeSchema>;

const reasonSchema = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .transform(cleanText)
    .pipe(z.string().max(200, lazy(() => se.reason)))
    .optional(),
);

export const cancelSchema = z.object({ reason: reasonSchema });

export const dayOffSchema = z.object({ date: dateSchema, reason: reasonSchema });

export const attendanceSchema = z.object({
  sessionId: idSchema,
  topic: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .transform(cleanText)
      .pipe(z.string().max(300))
      .optional(),
  ),
  marks: z
    .array(
      z.object({
        studentId: idSchema,
        status: z.enum(ATTENDANCE_STATUSES),
        note: z.preprocess(
          emptyToUndefined,
          z
            .string()
            .transform(cleanText)
            .pipe(z.string().max(200))
            .optional(),
        ),
      }),
    )
    .max(500),
});
export type AttendanceInput = z.infer<typeof attendanceSchema>;
