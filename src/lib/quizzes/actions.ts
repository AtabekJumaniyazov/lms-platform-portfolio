"use server";

import { revalidatePath } from "next/cache";
import { m } from "@/i18n";
import { homeForRole } from "@/lib/auth/roles";
import { requireRole, type SessionUser } from "@/lib/auth/session";
import { dbErrorMessage } from "@/lib/db-errors";
import { createClient } from "@/lib/supabase/server";
import { kickTelegram } from "@/lib/telegram/dispatch";
import { line } from "@/lib/validation/assignments";
import { fieldErrors } from "@/lib/validation/auth";
import {
  answersSchema,
  checkQuestions,
  gradeAttemptSchema,
  quizSettingsSchema,
  voidAttemptSchema,
} from "@/lib/validation/quizzes";
import { idSchema } from "@/lib/validation/users";
import type { Answers } from "./model";

// Testlar: yaratish va sozlash (admin, kurs oʻqituvchisi), topshirish (oʻquvchi),
// ochiq savollarni baholash va urinishni bekor qilish (nazoratdagi oʻqituvchi, admin).
// Haqiqiy ruxsat va vaqt chegaralarini har doim baza tekshiradi (RLS va RPC'lar).

export type FormState = { ok?: boolean; id?: string; error?: string; fieldErrors?: Record<string, string> };
export type ActionResult = { ok: true } | { ok: false; error: string };

const mu = m.mutations;
const STAFF = ["admin", "teacher"] as const;

function refresh(user: SessionUser) {
  revalidatePath(homeForRole(user.role), "layout");
  // Davomat, baho, toʻlov, jadval va nashr hodisalari Telegram navbatiga tushgan boʻlsa — yuboriladi
  kickTelegram();
}

// =====================================================================
// Yaratish, sozlamalar, savollar, nusxa
// =====================================================================

/** Darsga yangi test (yashirin, savollarsiz) — keyin test muharririga oʻtiladi. */
export async function createQuizAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(...STAFF);
  const lessonId = idSchema.safeParse(formData.get("lessonId"));
  if (!lessonId.success) return { error: mu.invalidValue };
  const title = line(2, 200, { error: () => m.assignments.titleLength }).safeParse(formData.get("title"));
  if (!title.success) return { fieldErrors: { title: m.assignments.titleLength } };

  const supabase = await createClient();
  const { data: lesson, error: lessonError } = await supabase
    .from("lessons")
    .select("id, course_id, organization_id")
    .eq("id", lessonId.data)
    .maybeSingle();
  if (lessonError) return { error: dbErrorMessage(lessonError) };
  if (!lesson) return { error: mu.notFound };
  const { count } = await supabase
    .from("assignments")
    .select("id", { count: "exact", head: true })
    .eq("lesson_id", lesson.id);
  const { data, error } = await supabase
    .from("assignments")
    .insert({
      lesson_id: lesson.id,
      course_id: lesson.course_id,
      organization_id: lesson.organization_id,
      position: count ?? 0,
      title: title.data,
      kind: "quiz",
      is_published: false,
      allow_late_submissions: false,
    })
    .select("id")
    .single();
  if (error) return { error: dbErrorMessage(error) };
  refresh(user);
  return { ok: true, id: data.id };
}

export async function saveQuizSettingsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(...STAFF);
  const id = idSchema.safeParse(formData.get("assignmentId"));
  if (!id.success) return { error: mu.invalidValue };
  const parsed = quizSettingsSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description"),
    opensAt: formData.get("opensAt"),
    dueAt: formData.get("dueAt"),
    timeLimit: formData.get("timeLimit"),
    maxAttempts: formData.get("maxAttempts"),
    shuffleQuestions: formData.get("shuffleQuestions"),
    shuffleOptions: formData.get("shuffleOptions"),
    showAnswers: formData.get("showAnswers"),
    isPublished: formData.get("isPublished"),
    assessment: formData.get("assessment") ?? "",
    quarter: formData.get("quarter") ?? "",
    proctored: formData.get("proctored"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data;

  const supabase = await createClient();
  if (v.isPublished) {
    const { count, error } = await supabase
      .from("quiz_questions")
      .select("id", { count: "exact", head: true })
      .eq("assignment_id", id.data);
    if (error) return { error: dbErrorMessage(error) };
    if (!count) return { fieldErrors: { isPublished: m.quiz.publishNeedsQuestions } };
  }
  const { data, error } = await supabase
    .from("assignments")
    .update({
      title: v.title,
      description: v.description,
      opens_at: v.opensAt,
      due_at: v.dueAt,
      time_limit_minutes: v.timeLimit,
      max_attempts: v.maxAttempts,
      shuffle_questions: v.shuffleQuestions,
      shuffle_options: v.shuffleOptions,
      show_answers: v.showAnswers,
      is_published: v.isPublished,
      assessment: v.assessment,
      quarter: v.assessment ? v.quarter : null,
      proctored: v.proctored,
    })
    .eq("id", id.data)
    .eq("kind", "quiz")
    .select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (data.length === 0) return { error: mu.forbidden };
  refresh(user);
  return { ok: true, id: id.data };
}

export type SaveQuestionsResult = { ok: true; total: number } | { ok: false; error: string; index?: number };

/** Savollarni toʻliq almashtiradi; urinishlar boʻlsa baza rad etadi (LMS:quiz_locked). */
export async function saveQuizQuestionsAction(assignmentId: string, questions: unknown): Promise<SaveQuestionsResult> {
  const user = await requireRole(...STAFF);
  const id = idSchema.safeParse(assignmentId);
  if (!id.success) return { ok: false, error: mu.invalidValue };
  const checked = checkQuestions(questions);
  if (!checked.ok) {
    return { ok: false, error: checked.issue.message, index: checked.issue.index >= 0 ? checked.issue.index : undefined };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_quiz", {
    p_assignment_id: id.data,
    p_questions: checked.questions,
  });
  if (error) return { ok: false, error: dbErrorMessage(error) };
  refresh(user);
  return { ok: true, total: Number(data) };
}

export async function duplicateQuizAction(assignmentId: string): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const user = await requireRole(...STAFF);
  const id = idSchema.safeParse(assignmentId);
  if (!id.success) return { ok: false, error: mu.invalidValue };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("duplicate_quiz", { p_assignment_id: id.data });
  if (error) return { ok: false, error: dbErrorMessage(error) };
  refresh(user);
  return { ok: true, id: data };
}

// =====================================================================
// Oʻquvchi: boshlash, javoblarni saqlash, topshirish
// =====================================================================

export async function startQuizAction(
  assignmentId: string,
  language?: string,
): Promise<{ ok: true; attemptId: string } | { ok: false; error: string }> {
  await requireRole("student");
  const id = idSchema.safeParse(assignmentId);
  if (!id.success) return { ok: false, error: mu.invalidValue };
  const supabase = await createClient();
  if (language !== undefined && !["python", "cpp", "java", "javascript"].includes(language)) {
    return { ok: false, error: mu.invalidValue };
  }
  const { data, error } = await supabase.rpc("start_quiz", {
    p_assignment_id: id.data,
    ...(language ? { p_language: language } : {}),
  });
  if (error) return { ok: false, error: dbErrorMessage(error) };
  revalidatePath("/student", "layout");
  return { ok: true, attemptId: data };
}

export type SaveAnswersResult =
  | { ok: true; status: "in_progress"; savedAt: string }
  | { ok: true; status: "finished" }
  | { ok: false; error: string; finished?: boolean };

export async function saveQuizAnswersAction(attemptId: string, answers: Answers): Promise<SaveAnswersResult> {
  await requireRole("student");
  const id = idSchema.safeParse(attemptId);
  const parsed = answersSchema.safeParse(answers);
  if (!id.success || !parsed.success) return { ok: false, error: mu.invalidValue };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_quiz_answers", { p_attempt_id: id.data, p_answers: parsed.data });
  if (error) {
    return { ok: false, error: dbErrorMessage(error), finished: error.message.includes("LMS:quiz_finished") };
  }
  const raw = (data ?? {}) as { status?: string; saved_at?: string };
  if (raw.status === "finished") {
    revalidatePath("/student", "layout");
    return { ok: true, status: "finished" };
  }
  return { ok: true, status: "in_progress", savedAt: raw.saved_at ?? new Date().toISOString() };
}

export async function submitQuizAction(attemptId: string, answers: Answers): Promise<ActionResult> {
  await requireRole("student");
  const id = idSchema.safeParse(attemptId);
  const parsed = answersSchema.safeParse(answers);
  if (!id.success || !parsed.success) return { ok: false, error: mu.invalidValue };
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_quiz", { p_attempt_id: id.data, p_answers: parsed.data });
  if (error) return { ok: false, error: dbErrorMessage(error) };
  revalidatePath("/student", "layout");
  kickTelegram();
  return { ok: true };
}

// =====================================================================
// Test himoyasi: qoidabuzarlik, qulfni ochish
// =====================================================================

const VIOLATIONS = ["blur", "hidden", "paste", "copy", "cut", "context_menu", "blocked_key", "devtools"] as const;
export type QuizViolationKind = (typeof VIOLATIONS)[number];

export async function quizViolationAction(
  attemptId: string,
  kind: QuizViolationKind,
): Promise<{ ok: true; locked: boolean } | { ok: false; error: string }> {
  await requireRole("student");
  const id = idSchema.safeParse(attemptId);
  if (!id.success || !VIOLATIONS.includes(kind)) return { ok: false, error: mu.invalidValue };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("quiz_violation", { p_attempt_id: id.data, p_kind: kind });
  if (error) return { ok: false, error: dbErrorMessage(error) };
  return { ok: true, locked: (data as { locked?: boolean } | null)?.locked === true };
}

export async function quizUnlockAction(attemptId: string, code: string): Promise<ActionResult> {
  await requireRole("student");
  const id = idSchema.safeParse(attemptId);
  const value = code.trim();
  if (!id.success || !value || value.length > 64) return { ok: false, error: m.quiz.unlockWrong };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("quiz_unlock", { p_attempt_id: id.data, p_code: value });
  if (error) return { ok: false, error: dbErrorMessage(error) };
  if (data !== true) return { ok: false, error: m.quiz.unlockWrong };
  return { ok: true };
}

export async function quizStaffUnlockAction(attemptId: string): Promise<ActionResult> {
  await requireRole(...STAFF);
  const id = idSchema.safeParse(attemptId);
  if (!id.success) return { ok: false, error: mu.invalidValue };
  const supabase = await createClient();
  const { error } = await supabase.rpc("quiz_staff_unlock", { p_attempt_id: id.data });
  if (error) return { ok: false, error: dbErrorMessage(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}

// =====================================================================
// Xodim: ochiq savollarni baholash va urinishni bekor qilish
// =====================================================================

export async function gradeAttemptAction(input: {
  attemptId: string;
  scores: Record<string, number>;
  feedback: string;
}): Promise<ActionResult> {
  const user = await requireRole(...STAFF);
  const parsed = gradeAttemptSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: m.review.scoreRequired };
  const supabase = await createClient();
  const { error } = await supabase.rpc("grade_quiz_attempt", {
    p_attempt_id: parsed.data.attemptId,
    p_scores: parsed.data.scores,
    p_feedback: parsed.data.feedback ?? undefined,
  });
  if (error) return { ok: false, error: dbErrorMessage(error) };
  refresh(user);
  return { ok: true };
}

export async function voidAttemptAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(...STAFF);
  const parsed = voidAttemptSchema.safeParse({ attemptId: formData.get("attemptId"), reason: formData.get("reason") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("void_quiz_attempt", {
    p_attempt_id: parsed.data.attemptId,
    p_reason: parsed.data.reason,
  });
  if (error) return { error: dbErrorMessage(error) };
  refresh(user);
  return { ok: true };
}
