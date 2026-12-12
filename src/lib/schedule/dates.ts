// Jadval uchun sana va vaqt yordamchilari (sof funksiyalar — server va brauzerda bir xil).
// Sana — Toshkent vaqti boʻyicha "YYYY-MM-DD" satri, vaqt — "HH:MM", oy — "YYYY-MM".

const DAY_MS = 86_400_000;
const TASHKENT_OFFSET_MS = 5 * 3_600_000;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Haqiqiy kalendar sanasi ("2026-02-30" emas). */
export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function isTime(value: string): boolean {
  return TIME.test(value);
}

export function isMonth(value: string): boolean {
  return MONTH.test(value);
}

/** Toshkent boʻyicha bugungi sana. */
export function tashkentToday(time: number): string {
  return new Date(time + TASHKENT_OFFSET_MS).toISOString().slice(0, 10);
}

export function addDays(isoDate: string, days: number): string {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** from dan to gacha necha kun (to oldin boʻlsa — manfiy). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

/** ISO hafta kuni: 1 — dushanba … 7 — yakshanba. */
export function isoWeekday(isoDate: string): number {
  const day = new Date(`${isoDate}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

/** Sana tushgan haftaning dushanbasi. */
export function weekStart(isoDate: string): string {
  return addDays(isoDate, 1 - isoWeekday(isoDate));
}

export function weekDates(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function monthOf(isoDate: string): string {
  return isoDate.slice(0, 7);
}

export function addMonths(month: string, count: number): string {
  const [year, mon] = month.split("-").map(Number);
  const index = year * 12 + (mon - 1) + count;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** Oyning birinchi va oxirgi kuni. */
export function monthRange(month: string): { from: string; to: string } {
  return { from: `${month}-01`, to: addDays(`${addMonths(month, 1)}-01`, -1) };
}

export function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/** Bazadagi "14:00:00" -> "14:00". */
export function shortTime(time: string): string {
  return time.slice(0, 5);
}

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

/** URL parametri: haqiqiy sana yoki boʻsh satr. */
export function dateParam(value: string | string[] | undefined): string {
  const v = first(value);
  return isIsoDate(v) ? v : "";
}

/** URL parametri: "YYYY-MM" yoki boʻsh satr. */
export function monthParam(value: string | string[] | undefined): string {
  const v = first(value);
  return isMonth(v) ? v : "";
}

/** URL'dagi hafta: istalgan sana -> oʻsha haftaning dushanbasi; boʻsh yoki juda uzoq — joriy hafta. */
export function weekParam(value: string | string[] | undefined, today: string): string {
  const monday = weekStart(dateParam(value) || today);
  const offset = daysBetween(today, monday);
  return offset < -728 || offset > 364 ? weekStart(today) : monday;
}

/** URL'dagi oy ("YYYY-MM"); boʻsh yoki juda uzoq — joriy oy. */
export function monthParamOr(value: string | string[] | undefined, today: string): string {
  const month = monthParam(value);
  if (!month) return monthOf(today);
  const offset = daysBetween(today, monthRange(month).from);
  return offset < -730 || offset > 365 ? monthOf(today) : month;
}
