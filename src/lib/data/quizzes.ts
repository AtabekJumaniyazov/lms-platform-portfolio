import "server-only";
import { getAssignment, type AssignmentContext } from "@/lib/data/assignments";
import { list, num, obj, optNum, optStr, str, strings, type Raw } from "@/lib/data/json";
import {
  QUESTION_KINDS,
  SHOW_ANSWERS,
  type AnswerValue,
  type AttemptStatus,
  type QuestionKind,
  type QuizQuestion,
  type ShowAnswers,
} from "@/lib/quizzes/model";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

// Testlar: barcha oʻqishlar foydalanuvchi sessiyasi bilan. Savollar jadvalini (toʻgʻri
// javoblar bilan) faqat kursni tahrirlay oladiganlar oʻqiydi (RLS); oʻquvchi savollarni
// faqat quiz_attempt_view orqali, toʻgʻri javoblarsiz oladi.

type RpcError = { message: string } | null;

/** "Topilmadi / ruxsat yoʻq" — sahifa uchun null; boshqa xatolar — istisno. */
function missing(error: RpcError): boolean {
  if (!error) return false;
  if (/LMS:(not_found|forbidden)/.test(error.message)) return true;
  throw new Error(error.message);
}

const kindOf = (value: Json | undefined): QuestionKind =>
  (QUESTION_KINDS as readonly string[]).includes(str(value)) ? (str(value) as QuestionKind) : "open";
const statusOf = (value: Json | undefined): AttemptStatus =>
  value === "in_progress" || value === "graded" ? value : "submitted";
const showOf = (value: Json | undefined): ShowAnswers =>
  (SHOW_ANSWERS as readonly string[]).includes(str(value)) ? (str(value) as ShowAnswers) : "after_submit";

function answerValue(value: Json | undefined): AnswerValue {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return strings(value);
  return null;
}

// ---------------------------------------------------------------------
// Muharrir
// ---------------------------------------------------------------------
export type QuizEditorData = {
  assignment: AssignmentContext;
  questions: QuizQuestion[];
  attempts: number;
};

export async function getQuizEditor(assignmentId: string): Promise<QuizEditorData | null> {
  const assignment = await getAssignment(assignmentId);
  if (!assignment || assignment.kind !== "quiz") return null;
  const supabase = await createClient();
  const [questions, attempts] = await Promise.all([
    supabase
      .from("quiz_questions")
      .select("kind, prompt, points, options, answer")
      .eq("assignment_id", assignment.id)
      .order("position"),
    supabase.from("quiz_attempts").select("id", { count: "exact", head: true }).eq("assignment_id", assignment.id),
  ]);
  if (questions.error) throw new Error(questions.error.message);
  if (attempts.error) throw new Error(attempts.error.message);
  return {
    assignment,
    questions: questions.data.map((row) => ({
      kind: row.kind,
      prompt: row.prompt,
      points: Number(row.points),
      options: list(row.options).map((o) => ({ id: str(o.id), text: str(o.text) })),
      answer: strings(row.answer),
    })),
    attempts: attempts.count ?? 0,
  };
}

// ---------------------------------------------------------------------
// Oʻquvchi: test holati
// ---------------------------------------------------------------------
export type QuizBlock = "no_questions" | "not_open" | "closed" | "no_attempts";

export type MyQuizAttempt = {
  id: string;
  attemptNo: number;
  status: AttemptStatus;
  startedAt: string;
  submittedAt: string | null;
  score: number | null;
  voided: boolean;
};

export type MyQuiz = {
  questions: number;
  /** Savollar tillarga ajratilgan boʻlsa — boshlashda tanlanadigan tillar. */
  languages: string[];
  used: number;
  openAttempt: string | null;
  canStart: boolean;
  blocked: QuizBlock | null;
  reveal: boolean;
  best: number | null;
  showAnswers: ShowAnswers;
  attempts: MyQuizAttempt[];
};

export async function getMyQuiz(assignmentId: string): Promise<MyQuiz | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_quiz", { p_assignment_id: assignmentId });
  if (missing(error)) return null;
  const raw = obj(data);
  const blocked = str(raw.blocked);
  return {
    questions: num(raw.questions),
    languages: strings(raw.languages),
    used: num(raw.used),
    openAttempt: optStr(raw.open_attempt),
    canStart: raw.can_start === true,
    blocked: ["no_questions", "not_open", "closed", "no_attempts"].includes(blocked) ? (blocked as QuizBlock) : null,
    reveal: raw.reveal === true,
    best: optNum(raw.best),
    showAnswers: showOf(raw.show_answers),
    attempts: list(raw.attempts).map((r) => ({
      id: str(r.id),
      attemptNo: num(r.attempt_no),
      status: statusOf(r.status),
      startedAt: str(r.started_at),
      submittedAt: optStr(r.submitted_at),
      score: optNum(r.score),
      voided: r.voided === true,
    })),
  };
}

// ---------------------------------------------------------------------
// Urinish (oʻquvchi — oʻziniki, xodim — nazoratidagi oʻquvchiniki)
// ---------------------------------------------------------------------
export type AttemptQuestion = {
  id: string;
  kind: QuestionKind;
  prompt: string;
  points: number;
  options: { id: string; text: string }[];
  given: AnswerValue;
  /** Olingan ball: null — koʻrsatilmaydi yoki ochiq savol hali tekshirilmagan. */
  earned: number | null;
  /** Toʻgʻri javob — faqat ruxsat boʻlsa. */
  answer: string[] | null;
};

export type AttemptView = {
  id: string;
  assignmentId: string;
  title: string;
  attemptNo: number;
  status: AttemptStatus;
  studentId: string;
  studentName: string;
  startedAt: string;
  deadlineAt: string | null;
  submittedAt: string | null;
  now: string;
  maxScore: number;
  score: number | null;
  needsReview: boolean;
  feedback: string | null;
  voided: boolean;
  voidReason: string | null;
  showAnswers: ShowAnswers;
  reveal: boolean;
  staff: boolean;
  /** Himoyalangan test: boshqa oynaga oʻtish urinishni qulflaydi. */
  proctored: boolean;
  locked: boolean;
  violations: number;
  questions: AttemptQuestion[];
};

function toQuestion(r: Raw): AttemptQuestion {
  return {
    id: str(r.id),
    kind: kindOf(r.kind),
    prompt: str(r.prompt),
    points: num(r.points),
    options: list(r.options).map((o) => ({ id: str(o.id), text: str(o.text) })),
    given: answerValue(r.given),
    earned: optNum(r.earned),
    answer: Array.isArray(r.answer) ? strings(r.answer) : null,
  };
}

export async function getAttemptView(attemptId: string): Promise<AttemptView | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("quiz_attempt_view", { p_attempt_id: attemptId });
  if (missing(error)) return null;
  const raw = obj(data);
  return {
    id: str(raw.id),
    assignmentId: str(raw.assignment_id),
    title: str(raw.title),
    attemptNo: num(raw.attempt_no),
    status: statusOf(raw.status),
    studentId: str(raw.student_id),
    studentName: str(raw.student_name),
    startedAt: str(raw.started_at),
    deadlineAt: optStr(raw.deadline_at),
    submittedAt: optStr(raw.submitted_at),
    now: str(raw.now),
    maxScore: num(raw.max_score),
    score: optNum(raw.score),
    needsReview: raw.needs_review === true,
    feedback: optStr(raw.feedback),
    voided: raw.voided === true,
    voidReason: optStr(raw.void_reason),
    showAnswers: showOf(raw.show_answers),
    reveal: raw.reveal === true,
    staff: raw.staff === true,
    proctored: raw.proctored === true,
    locked: raw.locked === true,
    violations: num(raw.violations),
    questions: list(raw.questions).map(toQuestion),
  };
}

// ---------------------------------------------------------------------
// Natijalar (oʻqituvchi, admin)
// ---------------------------------------------------------------------
export type ResultAttempt = {
  id: string;
  attemptNo: number;
  status: AttemptStatus;
  score: number | null;
  startedAt: string;
  submittedAt: string | null;
  needsReview: boolean;
  voided: boolean;
  voidReason: string | null;
};

export type ResultStudent = {
  id: string;
  fullName: string;
  username: string;
  status: string;
  best: number | null;
  attempts: ResultAttempt[];
};

export type QuestionStat = {
  id: string;
  position: number;
  kind: QuestionKind;
  prompt: string;
  points: number;
  answered: number;
  full: number;
  average: number | null;
};

export type QuizResults = {
  assignment: {
    id: string;
    title: string;
    courseId: string;
    lessonId: string;
    maxScore: number;
    maxAttempts: number;
    timeLimitMinutes: number | null;
    opensAt: string | null;
    dueAt: string | null;
    isPublished: boolean;
  };
  students: ResultStudent[];
  questions: QuestionStat[];
  pending: number;
};

export async function getQuizResults(assignmentId: string): Promise<QuizResults | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("quiz_results", { p_assignment_id: assignmentId });
  if (missing(error)) return null;
  const raw = obj(data);
  const a = obj(raw.assignment);
  return {
    assignment: {
      id: str(a.id),
      title: str(a.title),
      courseId: str(a.course_id),
      lessonId: str(a.lesson_id),
      maxScore: num(a.max_score),
      maxAttempts: num(a.max_attempts),
      timeLimitMinutes: optNum(a.time_limit_minutes),
      opensAt: optStr(a.opens_at),
      dueAt: optStr(a.due_at),
      isPublished: a.is_published === true,
    },
    students: list(raw.students).map((s) => ({
      id: str(s.id),
      fullName: str(s.full_name),
      username: str(s.username),
      status: str(s.status),
      best: optNum(s.best),
      attempts: list(s.attempts).map((t) => ({
        id: str(t.id),
        attemptNo: num(t.attempt_no),
        status: statusOf(t.status),
        score: optNum(t.score),
        startedAt: str(t.started_at),
        submittedAt: optStr(t.submitted_at),
        needsReview: t.needs_review === true,
        voided: t.voided === true,
        voidReason: optStr(t.void_reason),
      })),
    })),
    questions: list(raw.questions).map((q) => ({
      id: str(q.id),
      position: num(q.position),
      kind: kindOf(q.kind),
      prompt: str(q.prompt),
      points: num(q.points),
      answered: num(q.answered),
      full: num(q.full),
      average: optNum(q.average),
    })),
    pending: num(raw.pending),
  };
}

/** Tekshirish roʻyxatidan kelganda: oʻquvchining tekshirilmagan (yoki oxirgi) urinishi. */
export async function findReviewAttempt(assignmentId: string, studentId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quiz_attempts")
    .select("id, status, voided_at")
    .eq("assignment_id", assignmentId)
    .eq("student_id", studentId)
    .order("attempt_no", { ascending: false });
  if (error) throw new Error(error.message);
  const live = data.filter((t) => t.voided_at === null && t.status !== "in_progress");
  return (live.find((t) => t.status === "submitted") ?? live[0] ?? data[0])?.id ?? null;
}

// ---------------------------------------------------------------------
// Javoblarni yigʻish (Word va Excel eksport)
// ---------------------------------------------------------------------
export type AnswerSheetQuestion = {
  id: string;
  position: number;
  kind: QuestionKind;
  prompt: string;
  points: number;
  options: { id: string; text: string }[];
  answer: string[] | null;
};

export type AnswerSheetStudent = {
  id: string;
  fullName: string;
  username: string;
  groups: string;
  attemptNo: number;
  status: AttemptStatus;
  score: number | null;
  needsReview: boolean;
  violations: number;
  startedAt: string;
  submittedAt: string | null;
  feedback: string | null;
  answers: Record<string, AnswerValue>;
  results: Record<string, number | null>;
};

export type QuizAnswerSheets = {
  assignment: { id: string; title: string; maxScore: number; course: string };
  questions: AnswerSheetQuestion[];
  students: AnswerSheetStudent[];
};

/** Har bir oʻquvchidan bitta (eng yaxshi) urinish javoblari. Doira — quiz_answers_export (bazada). */
export async function getQuizAnswerSheets(assignmentId: string): Promise<QuizAnswerSheets | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("quiz_answers_export", { p_assignment_id: assignmentId });
  if (missing(error)) return null;
  const raw = obj(data);
  const a = obj(raw.assignment);
  return {
    assignment: { id: str(a.id), title: str(a.title), maxScore: num(a.max_score), course: str(a.course) },
    questions: list(raw.questions).map((q) => ({
      id: str(q.id),
      position: num(q.position),
      kind: kindOf(q.kind),
      prompt: str(q.prompt),
      points: num(q.points),
      options: list(q.options).map((o) => ({ id: str(o.id), text: str(o.text) })),
      answer: Array.isArray(q.answer) ? strings(q.answer) : null,
    })),
    students: list(raw.students).map((s) => {
      const answers = obj(s.answers);
      const results = obj(s.results);
      return {
        id: str(s.id),
        fullName: str(s.full_name),
        username: str(s.username),
        groups: optStr(s.groups) ?? "",
        attemptNo: num(s.attempt_no),
        status: statusOf(s.status),
        score: optNum(s.score),
        needsReview: s.needs_review === true,
        violations: num(s.violations),
        startedAt: str(s.started_at),
        submittedAt: optStr(s.submitted_at),
        feedback: optStr(s.feedback),
        answers: Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, answerValue(v)])),
        results: Object.fromEntries(Object.entries(results).map(([k, v]) => [k, optNum(v)])),
      };
    }),
  };
}
