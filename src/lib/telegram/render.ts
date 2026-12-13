// Telegram xabarlarini qabul qiluvchi tilida chizish (HTML parse_mode).
// Sof funksiyalar — serverda yuboruvchi va botda, testlarda ham ishlatiladi.
import { getIntlLocale, getMessages, isLocale, type Locale } from "@/i18n";
import { format } from "@/lib/utils";

export const TELEGRAM_CATEGORIES = [
  "attendance",
  "grades",
  "assignments",
  "payments",
  "schedule",
  "announcements",
  "digest",
] as const;
export type TelegramCategory = (typeof TELEGRAM_CATEGORIES)[number];

/** Rolga qarab sozlamada koʻrsatiladigan toifalar. */
export function categoriesFor(role: string, kind: "self" | "parent"): TelegramCategory[] {
  if (kind === "parent") return ["attendance", "grades", "payments", "schedule", "announcements"];
  if (role === "student") return ["attendance", "grades", "assignments", "payments", "schedule", "announcements"];
  if (role === "teacher") return ["schedule", "announcements", "digest"];
  return ["digest"];
}

export type Payload = Record<string, unknown>;

/** Telegram HTML uchun maxsus belgilar. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const str = (value: unknown): string => (typeof value === "string" ? value : typeof value === "number" ? String(value) : "");
const num = (value: unknown): number => (typeof value === "number" ? value : Number(value ?? 0) || 0);

function asLocale(value: unknown): Locale {
  return isLocale(value) ? value : "uz";
}

/** "YYYY-MM-DD" -> "dd.mm.yyyy"; ISO vaqt -> "dd.mm.yyyy HH:MM" (Toshkent). */
export function formatTgDate(value: unknown, withTime = false): string {
  const text = str(value);
  if (!text) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const [y, mo, d] = text.split("-");
    return `${d}.${mo}.${y}`;
  }
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tashkent",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const day = `${get("day")}.${get("month")}.${get("year")}`;
  return withTime ? `${day} ${get("hour")}:${get("minute")}` : day;
}

function formatScoreValue(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  return String(Math.round(n * 100) / 100);
}

/** Navbatdagi xabar matni. Nomaʼlum tur — null (yuborilmaydi). */
export function renderTelegram(event: string, payload: Payload, localeValue: unknown, kind: "self" | "parent"): string | null {
  const locale = asLocale(localeValue);
  const msgs = getMessages(locale);
  const t = msgs.telegram.events;
  const intl = getIntlLocale(locale);
  const e = (value: unknown) => escapeHtml(str(value));
  const money = (value: unknown) =>
    escapeHtml(format(msgs.payments.currency, { amount: new Intl.NumberFormat(intl, { maximumFractionDigits: 0 }).format(num(value)) }, intl));
  const fill = (template: string, values: Record<string, string | number>) => format(template, values, intl);

  const student = e(payload.student);
  let body: string;
  switch (event) {
    case "attendance":
      body = fill(payload.status === "late" ? t.attendanceLate : t.attendanceAbsent, {
        student,
        group: e(payload.group),
        date: formatTgDate(payload.date),
        time: e(payload.time),
      });
      break;
    case "grade":
      body =
        payload.decision === "needs_revision"
          ? fill(t.gradeRevision, { student, title: e(payload.title), course: e(payload.course) })
          : fill(payload.quiz ? t.gradeQuiz : t.grade, {
              student,
              title: e(payload.title),
              course: e(payload.course),
              score: formatScoreValue(payload.score),
              max: formatScoreValue(payload.max),
            });
      break;
    case "assignment_new":
      body =
        fill(payload.quiz ? t.quizNew : t.assignmentNew, { title: e(payload.title), course: e(payload.course) }) +
        (payload.due ? `\n${fill(t.dueLine, { date: formatTgDate(payload.due, true) })}` : "");
      break;
    case "deadline":
      body = fill(t.deadline, { title: e(payload.title), course: e(payload.course), date: formatTgDate(payload.due, true) });
      break;
    case "payment":
      body = fill(t.payment, {
        student,
        amount: money(payload.amount),
        group: e(payload.group),
        number: num(payload.number),
        date: formatTgDate(payload.date),
      });
      break;
    case "debt":
      body = fill(t.debt, { student, group: e(payload.group), amount: money(payload.debt), months: num(payload.months) });
      break;
    case "weekly_top":
      body = fill(t.weeklyTop, {
        student,
        group: e(payload.group),
        rank: num(payload.rank),
        xp: num(payload.xp),
        coins: num(payload.coins),
      });
      break;
    case "session_cancelled":
      body =
        fill(t.sessionCancelled, { group: e(payload.group), date: formatTgDate(payload.date), time: e(payload.time) }) +
        (str(payload.reason) ? `\n${fill(t.reasonLine, { reason: e(payload.reason) })}` : "");
      break;
    case "session_restored":
      body = fill(t.sessionRestored, { group: e(payload.group), date: formatTgDate(payload.date), time: e(payload.time) });
      break;
    case "session_moved":
      body =
        fill(t.sessionMoved, {
          group: e(payload.group),
          oldDate: formatTgDate(payload.old_date),
          oldTime: e(payload.old_time),
          date: formatTgDate(payload.date),
          time: e(payload.time),
        }) + (str(payload.room) ? `\n${fill(t.roomLine, { room: e(payload.room) })}` : "");
      break;
    case "announcement":
      return fill(t.announcement, { org: e(payload.org), body: e(payload.body) });
    case "teacher_digest":
      return fill(t.teacherDigest, { count: num(payload.pending) });
    case "admin_digest":
      return fill(t.adminDigest, {
        date: formatTgDate(payload.date),
        absent: num(payload.absent),
        late: num(payload.late),
        payments: num(payload.payments),
        income: money(payload.income),
        debtors: num(payload.debtors),
      });
    default:
      return null;
  }
  // Ota-onaga: qaysi farzandga oidligi koʻrinsin (bir nechta farzand boʻlishi mumkin)
  const scheduleEvent = event.startsWith("session_");
  if (kind === "parent" && scheduleEvent) return `${fill(msgs.telegram.parentPrefix, { student })}\n${body}`;
  return body;
}
