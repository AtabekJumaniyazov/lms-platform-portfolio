// Topshiriq holati, muddat va ballar bilan ishlash (sof funksiyalar; server va brauzerda).
import { getIntlLocale } from "@/i18n";
import type { Enums } from "@/types/database";

export type SubmissionStatus = Enums<"submission_status">;
/** Oʻquvchi nuqtai nazaridan: hali topshirmagan yoki oxirgi urinish holati. */
export type StudentStatus = "not_submitted" | SubmissionStatus;

/** "Muddat yaqin" belgisi: 48 soatdan kam qolganda. */
export const DUE_SOON_MS = 48 * 60 * 60 * 1000;

export type DeadlineState = "none" | "open" | "soon" | "overdue";

export function deadlineState(dueAt: string | null, now: number): DeadlineState {
  if (!dueAt) return "none";
  const due = Date.parse(dueAt);
  if (!Number.isFinite(due)) return "none";
  if (due <= now) return "overdue";
  return due - now <= DUE_SOON_MS ? "soon" : "open";
}

export type SubmitRule =
  | { allowed: true; mode: "new" | "update" | "revision"; late: boolean }
  | { allowed: false; reason: "graded" | "deadline" };

/**
 * submit_assignment qoidalarining interfeysdagi aksi (yakuniy tekshiruv — bazada):
 *  - baholangan ish — yakuniy;
 *  - qayta ishlashga qaytarilgan — yangi urinish, muddat cheklamaydi;
 *  - yangi yoki tekshirilmagan ish — muddat oʻtgan boʻlsa, faqat kechikishga ruxsat boʻlsa.
 */
export function submitRule(input: {
  status: StudentStatus;
  dueAt: string | null;
  allowLate: boolean;
  now: number;
}): SubmitRule {
  if (input.status === "graded") return { allowed: false, reason: "graded" };
  if (input.status === "needs_revision") return { allowed: true, mode: "revision", late: false };
  const overdue = deadlineState(input.dueAt, input.now) === "overdue";
  if (overdue && !input.allowLate) return { allowed: false, reason: "deadline" };
  return { allowed: true, mode: input.status === "submitted" ? "update" : "new", late: overdue };
}

/** Bajarilishi kerakmi: hali topshirilmagan (muddat yopilmagan) yoki qayta ishlashga qaytarilgan. */
export function isTodo(input: { status: StudentStatus; dueAt: string | null; allowLate: boolean; now: number }): boolean {
  if (input.status === "needs_revision") return true;
  if (input.status !== "not_submitted") return false;
  return submitRule(input).allowed;
}

/** Butun foiz (0–100). Maksimal ball 0 boʻlsa — 0. */
export function percent(score: number, max: number): number {
  if (!(max > 0) || !Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(100, Math.round((score / max) * 100)));
}

const round2 = (value: number) => Math.round(value * 100) / 100;
const scoreFormatters = new Map<string, Intl.NumberFormat>();

function scoreFormatter(): Intl.NumberFormat {
  const locale = getIntlLocale();
  let formatter = scoreFormatters.get(locale);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
    scoreFormatters.set(locale, formatter);
  }
  return formatter;
}

/** 88 -> "88", 8.5 -> "8,5" */
export function formatScore(value: number): string {
  return scoreFormatter().format(round2(value));
}

export type GradeCell = { status: SubmissionStatus; score: number | null };
export type GradeTotal = { earned: number; possible: number; graded: number; percent: number | null };

/**
 * Yigʻindi ball: faqat baholangan topshiriqlar hisobga olinadi — hali tekshirilmagan
 * yoki topshirilmagan ishlar foizni tushirmaydi.
 */
export function gradeTotal(items: Array<{ maxScore: number; cell: GradeCell | undefined }>): GradeTotal {
  let earned = 0;
  let possible = 0;
  let graded = 0;
  for (const { maxScore, cell } of items) {
    if (cell?.status === "graded" && cell.score !== null) {
      earned += cell.score;
      possible += maxScore;
      graded += 1;
    }
  }
  return {
    earned: round2(earned),
    possible: round2(possible),
    graded,
    percent: possible > 0 ? percent(earned, possible) : null,
  };
}

// ---------------------------------------------------------------------
// datetime-local maydoni (brauzer vaqt zonasi) <-> ISO vaqt
// ---------------------------------------------------------------------
const pad = (n: number) => String(n).padStart(2, "0");

/** ISO -> "YYYY-MM-DDTHH:mm" (qurilma vaqt zonasida). */
export function toLocalInputValue(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** "YYYY-MM-DDTHH:mm" (qurilma vaqt zonasida) -> ISO; boʻsh yoki notoʻgʻri boʻlsa — "". */
export function fromLocalInputValue(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}
