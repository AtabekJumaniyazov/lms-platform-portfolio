import { z } from "zod";
import { assessmentField, quarterField } from "./assignments";
import { m } from "@/i18n";
import { LIMITS, QUESTION_KINDS, SHOW_ANSWERS, totalPoints } from "@/lib/quizzes/model";
import { checkbox, dueAtSchema, line, numberFrom, optionalText } from "./assignments";
import { idSchema } from "./users";

const a = m.assignments;
const q = m.quiz;

// ---------------------------------------------------------------------
// Test sozlamalari (forma)
// ---------------------------------------------------------------------
const optionalInt = (min: number, max: number, message: () => string) =>
  z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? null : value),
    numberFrom({ error: message })
      .pipe(z.number().int({ error: message }).min(min, { error: message }).max(max, { error: message }))
      .nullable(),
  );

export const quizSettingsSchema = z
  .object({
    title: line(2, 200, { error: () => a.titleLength }),
    description: optionalText(20_000, { error: () => a.descriptionLong }),
    opensAt: dueAtSchema,
    dueAt: dueAtSchema,
    timeLimit: optionalInt(1, LIMITS.minutes, () => q.timeLimitInvalid),
    maxAttempts: numberFrom({ error: () => q.attemptsInvalid }).pipe(
      z.number().int({ error: () => q.attemptsInvalid }).min(1, { error: () => q.attemptsInvalid }).max(LIMITS.attempts, { error: () => q.attemptsInvalid }),
    ),
    shuffleQuestions: checkbox,
    shuffleOptions: checkbox,
    showAnswers: z.enum(SHOW_ANSWERS, { error: () => m.mutations.invalidValue }),
    isPublished: checkbox,
    assessment: assessmentField,
    quarter: quarterField,
    proctored: checkbox,
  })
  .superRefine((value, ctx) => {
    if (value.assessment && !value.quarter) {
      ctx.addIssue({ code: "custom", path: ["quarter"], message: m.mutations.invalidValue });
    }
    if (value.opensAt && value.dueAt && Date.parse(value.opensAt) >= Date.parse(value.dueAt)) {
      ctx.addIssue({ code: "custom", path: ["dueAt"], message: q.windowInvalid });
    }
  });

// ---------------------------------------------------------------------
// Savollar (muharrir -> save_quiz)
// ---------------------------------------------------------------------
const optionSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/i),
  text: z.string().transform((s) => s.trim()),
});

const questionSchema = z
  .object({
    kind: z.enum(QUESTION_KINDS),
    prompt: z.string().transform((s) => s.replace(/\r\n/g, "\n").trim()),
    points: z.number().finite().transform((v) => Math.round(v * 100) / 100),
    options: z.array(optionSchema).max(LIMITS.options),
    answer: z.array(z.string().transform((s) => s.trim())).max(LIMITS.options),
  })
  .transform((value) =>
    value.kind === "single" || value.kind === "multiple"
      ? value
      : { ...value, options: [], answer: value.kind === "open" ? [] : [...new Set(value.answer.filter(Boolean))] },
  );

export type QuestionIssue = { index: number; message: string };

/** Savollar roʻyxati: tekshiradi va birinchi xatoni savol raqami bilan qaytaradi. */
export function checkQuestions(input: unknown):
  | { ok: true; questions: z.infer<typeof questionSchema>[] }
  | { ok: false; issue: QuestionIssue } {
  const parsed = z.array(questionSchema).safeParse(input);
  if (!parsed.success) {
    const index = typeof parsed.error.issues[0]?.path[0] === "number" ? (parsed.error.issues[0].path[0] as number) : -1;
    return { ok: false, issue: { index, message: m.mutations.invalidValue } };
  }
  const questions = parsed.data;
  if (questions.length === 0) return { ok: false, issue: { index: -1, message: q.needQuestion } };
  if (questions.length > LIMITS.questions) return { ok: false, issue: { index: -1, message: q.tooManyQuestions } };

  for (const [index, x] of questions.entries()) {
    const fail = (message: string) => ({ ok: false as const, issue: { index, message } });
    if (x.prompt.length < 1 || x.prompt.length > LIMITS.prompt) return fail(q.promptInvalid);
    if (!(x.points > 0 && x.points <= LIMITS.points)) return fail(q.pointsInvalid);
    if (x.kind === "single" || x.kind === "multiple") {
      if (x.options.length < 2) return fail(q.optionsMin);
      if (x.options.some((o) => o.text.length < 1 || o.text.length > LIMITS.optionText)) return fail(q.optionEmpty);
      const ids = x.options.map((o) => o.id);
      if (new Set(ids).size !== ids.length) return fail(m.mutations.invalidValue);
      if (x.answer.some((id) => !ids.includes(id))) return fail(m.mutations.invalidValue);
      if (x.answer.length === 0) return fail(q.correctRequired);
      if (x.kind === "single" && x.answer.length !== 1) return fail(q.singleOneCorrect);
    }
    if (x.kind === "short") {
      if (x.answer.length === 0) return fail(q.acceptedRequired);
      if (x.answer.length > LIMITS.accepted || x.answer.some((s) => s.length > LIMITS.acceptedText)) {
        return fail(q.acceptedInvalid);
      }
    }
  }
  if (totalPoints(questions) > LIMITS.total) return { ok: false, issue: { index: -1, message: q.totalTooLarge } };
  return { ok: true, questions };
}

// ---------------------------------------------------------------------
// Javoblar va baholash
// ---------------------------------------------------------------------
export const answersSchema = z.record(
  idSchema,
  z.union([
    z.string().max(LIMITS.answerText),
    z.array(z.string().max(40)).max(LIMITS.options),
    z.null(),
  ]),
);

export const gradeAttemptSchema = z.object({
  attemptId: idSchema,
  scores: z.record(idSchema, z.number().min(0).max(LIMITS.points)),
  feedback: optionalText(5000, { error: () => m.review.feedbackLong }),
});

export const voidAttemptSchema = z.object({
  attemptId: idSchema,
  reason: line(2, 200, { error: () => q.voidReasonInvalid }),
});
