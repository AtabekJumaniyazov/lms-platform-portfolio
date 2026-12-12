// Onlayn testlar: brauzer va server uchun umumiy turlar va sof funksiyalar.
// Haqiqiy baholash bazada (private.quiz_score) — bu yerdagi nusxa faqat
// muharrirdagi tekshiruv va testlar uchun; quizNorm SQL'dagi quiz_norm bilan bir xil.

export const QUESTION_KINDS = ["single", "multiple", "short", "open"] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

export const SHOW_ANSWERS = ["after_submit", "after_close", "never"] as const;
export type ShowAnswers = (typeof SHOW_ANSWERS)[number];

export type AttemptStatus = "in_progress" | "submitted" | "graded";

export type QuizOption = { id: string; text: string };

/** Muharrirdagi savol (bazadagi quiz_questions qatori). */
export type QuizQuestion = {
  kind: QuestionKind;
  prompt: string;
  points: number;
  options: QuizOption[];
  /** single/multiple — toʻgʻri variant id'lari; short — qabul qilinadigan javoblar; open — boʻsh. */
  answer: string[];
};

/** Oʻquvchi javobi: single — variant id, multiple — id'lar, short/open — matn. */
export type AnswerValue = string | string[] | null;
export type Answers = Record<string, AnswerValue>;

export const LIMITS = {
  questions: 100,
  options: 10,
  accepted: 10,
  prompt: 5000,
  optionText: 1000,
  acceptedText: 200,
  answerText: 10_000,
  points: 100,
  total: 1000,
  attempts: 10,
  minutes: 600,
} as const;

/** Qisqa javobni solishtirish uchun: son boʻlsa — son (3,50 = 3.5), aks holda kichik harf va bitta boʻsh joy. */
export function quizNorm(text: string | null | undefined): string {
  const trimmed = (text ?? "").trim();
  if (/^[-+]?\d+([.,]\d+)?$/.test(trimmed)) {
    const [whole, frac = ""] = trimmed.replace(",", ".").split(".");
    const sign = whole.startsWith("-") ? "-" : "";
    const intPart = whole.replace(/^[-+]/, "").replace(/^0+(?=\d)/, "");
    const fracPart = frac.replace(/0+$/, "");
    const value = fracPart ? `${intPart}.${fracPart}` : intPart;
    return value === "0" ? "0" : `${sign}${value}`;
  }
  return trimmed.replace(/\s+/g, " ").toLowerCase();
}

/** Bitta javob uchun ball (ochiq savol — null): bazadagi private.quiz_score bilan bir xil qoida. */
export function scoreAnswer(question: Pick<QuizQuestion, "kind" | "points" | "answer">, given: AnswerValue): number | null {
  const { kind, points, answer } = question;
  if (kind === "open") return null;
  if (given === null || given === undefined) return 0;
  if (kind === "single") return typeof given === "string" && answer.includes(given) ? points : 0;
  if (kind === "multiple") {
    if (!Array.isArray(given)) return 0;
    const a = [...new Set(given)].sort();
    const b = [...new Set(answer)].sort();
    return a.length === b.length && a.every((x, i) => x === b[i]) ? points : 0;
  }
  if (typeof given !== "string" || given.trim() === "") return 0;
  const norm = quizNorm(given);
  return answer.some((x) => quizNorm(x) === norm) ? points : 0;
}

/** Javob berilganmi (boʻsh matn yoki boʻsh roʻyxat — berilmagan). */
export function isAnswered(value: AnswerValue | undefined): boolean {
  if (value === null || value === undefined) return false;
  if (Array.isArray(value)) return value.length > 0;
  return value.trim() !== "";
}

export function totalPoints(questions: Pick<QuizQuestion, "points">[]): number {
  return Math.round(questions.reduce((sum, q) => sum + q.points, 0) * 100) / 100;
}

/** Qolgan vaqt (ms) — server soati bilan: offset = serverNow - clientNow. */
export function remainingMs(deadlineAt: string | null, clientNow: number, offset: number): number | null {
  if (!deadlineAt) return null;
  return Math.max(0, Date.parse(deadlineAt) - (clientNow + offset));
}

/** "mm:ss" yoki "h:mm:ss". */
export function formatCountdown(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const mm = Math.floor((total % 3600) / 60);
  const ss = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(mm)}:${pad(ss)}` : `${pad(mm)}:${pad(ss)}`;
}

/** Yangi variant id (qisqa, takrorlanmas). */
export function newOptionId(existing: Iterable<string>): string {
  const used = new Set(existing);
  for (;;) {
    const id = Math.random().toString(36).slice(2, 8);
    if (id.length >= 4 && !used.has(id)) return id;
  }
}
