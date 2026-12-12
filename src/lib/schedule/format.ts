// Jadval matnlari: hafta kunlari, vaqt oraligʻi, kalendar sanalari va toʻqnashuv xabari.
// Sana — kalendar kuni ("YYYY-MM-DD"), shuning uchun UTC boʻyicha formatlanadi (siljimaydi).
import { getIntlLocale, m } from "@/i18n";
import { format } from "@/lib/utils";
import { isIsoDate, shortTime } from "./dates";

type WeekdayKey = keyof typeof m.schedule.weekdays;

const weekdayKey = (weekday: number) => String(weekday) as WeekdayKey;

export function weekdayName(weekday: number): string {
  return m.schedule.weekdays[weekdayKey(weekday)] ?? String(weekday);
}

export function weekdayShortName(weekday: number): string {
  return m.schedule.weekdaysShort[weekdayKey(weekday)] ?? String(weekday);
}

/** "14:00–15:30" */
export function timeRange(start: string, end: string): string {
  return format(m.schedule.timeRange, { start: shortTime(start), end: shortTime(end) });
}

type DayFormatters = { numeric: Intl.DateTimeFormat; dayMonth: Intl.DateTimeFormat; month: Intl.DateTimeFormat };
const formatters = new Map<string, DayFormatters>();

function dayFormatters(): DayFormatters {
  const locale = getIntlLocale();
  let cached = formatters.get(locale);
  if (!cached) {
    cached = {
      numeric: new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }),
      dayMonth: new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" }),
      month: new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }),
    };
    formatters.set(locale, cached);
  }
  return cached;
}

const utc = (isoDate: string) => new Date(`${isoDate}T00:00:00Z`);

/** "12.12.2026" (til qoidasiga koʻra). */
export function formatDay(isoDate: string): string {
  return isIsoDate(isoDate) ? dayFormatters().numeric.format(utc(isoDate)) : isoDate;
}

/** "12-dekabr" / "12 декабря" / "12 December". */
export function formatDayMonth(isoDate: string): string {
  return isIsoDate(isoDate) ? dayFormatters().dayMonth.format(utc(isoDate)) : isoDate;
}

/** "Dekabr, 2026" — oy sarlavhasi ("YYYY-MM"). */
export function formatMonth(month: string): string {
  const text = dayFormatters().month.format(utc(`${month}-01`));
  return text.charAt(0).toLocaleUpperCase(getIntlLocale()) + text.slice(1);
}

/**
 * Bazadagi toʻqnashuv tafsiloti (LMS:schedule_conflict xatosining DETAIL qismi, JSON) ->
 * foydalanuvchiga tushunarli matn: qaysi guruh, qaysi xona, qachon. Tushunib boʻlmasa — null.
 */
export function scheduleConflictMessage(detail: string | null | undefined): string | null {
  if (!detail) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(detail);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const data = parsed as Record<string, unknown>;
  const text = (key: string) => (typeof data[key] === "string" ? (data[key] as string) : "");

  const date = text("date");
  const day =
    typeof data.weekday === "number" ? weekdayName(data.weekday) : isIsoDate(date) ? formatDay(date) : "";
  const range = text("starts_at") && text("ends_at") ? timeRange(text("starts_at"), text("ends_at")) : "";
  const when = [day, range].filter(Boolean).join(", ");

  const c = m.schedule.conflict;
  switch (data.kind) {
    case "room":
      return format(c.room, { room: text("room"), group: text("group"), when });
    case "group":
      return format(c.group, { when });
    case "teacher":
      return format(c.teacher, { group: text("group"), when });
    default:
      return null;
  }
}
