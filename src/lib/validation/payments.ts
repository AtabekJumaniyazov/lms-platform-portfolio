import { z } from "zod";
import { MAX_AMOUNT, PAYMENT_METHODS, parseMoney } from "@/lib/payments/money";
import { isIsoDate, isMonth } from "@/lib/schedule/dates";
import { m } from "@/i18n";
import { cleanText, idSchema } from "./users";

// Toʻlov formalari. Chegaralar bazadagi CHECK va RPC tekshiruvlari bilan bir xil —
// server baribir ularni qayta tekshiradi.

const pe = m.payments.errors;
const lazy = (get: () => string) => ({ error: get });
const emptyToUndefined = (value: unknown) => (typeof value === "string" && value.trim() === "" ? undefined : value);

/** "1 250 000" -> 1250000 (min..max oraligʻida butun son). */
const money = (min: number, message: () => string) =>
  z.preprocess(
    (value) => parseMoney(value) ?? value,
    z.number(lazy(message)).int(lazy(message)).min(min, lazy(message)).max(MAX_AMOUNT, lazy(message)),
  );

const monthSchema = z.string(lazy(() => pe.month)).trim().refine(isMonth, lazy(() => pe.month));
const dateSchema = z.string(lazy(() => pe.date)).trim().refine(isIsoDate, lazy(() => pe.date));

const optionalText = (max: number, message: () => string) =>
  z.preprocess(
    emptyToUndefined,
    z.string().transform(cleanText).pipe(z.string().max(max, lazy(message))).optional(),
  );

const requiredReason = z
  .string(lazy(() => pe.reason))
  .transform(cleanText)
  .pipe(z.string().min(1, lazy(() => pe.reason)).max(200, lazy(() => pe.reason)));

export const paymentSchema = z.object({
  studentId: idSchema.or(z.literal("")).refine((value) => value !== "", lazy(() => pe.student)),
  groupId: idSchema,
  amount: money(1, () => pe.amount),
  paidOn: dateSchema,
  method: z.enum(PAYMENT_METHODS),
  note: optionalText(300, () => pe.note),
});

export const feeSchema = z.object({
  groupId: idSchema,
  amount: money(0, () => pe.fee),
  fromMonth: monthSchema,
});

export const discountSchema = z
  .object({
    groupId: idSchema,
    studentId: idSchema,
    kind: z.enum(["percent", "fixed"]),
    value: money(0, () => pe.fee),
    reason: optionalText(200, () => pe.reasonLong),
    fromMonth: monthSchema,
  })
  .superRefine((value, ctx) => {
    if (value.kind === "percent" && typeof value.value === "number" && value.value > 100) {
      ctx.addIssue({ code: "custom", path: ["value"], message: pe.percent });
    }
  });

export const adjustmentSchema = z.object({
  groupId: idSchema,
  studentId: idSchema,
  month: monthSchema,
  amount: money(0, () => pe.fee),
  reason: requiredReason,
});

export const voidSchema = z.object({ paymentId: idSchema, reason: requiredReason });
