// Hisobot va audit sahifalarining URL parametrlari (sof funksiyalar).
import { ACTIVITY_PERIODS, type ActivityPeriod } from "./report-periods";
import { uuidParam, type SearchParams } from "./filters";

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

export type ReportFilters = { q: string; group: string; course: string; period: ActivityPeriod };

export function parseReportFilters(params: SearchParams): ReportFilters {
  const period = Number(first(params.period));
  return {
    q: first(params.q).slice(0, 80),
    group: uuidParam(params, "group"),
    course: uuidParam(params, "course"),
    period: (ACTIVITY_PERIODS as readonly number[]).includes(period) ? (period as ActivityPeriod) : 30,
  };
}

export const AUDIT_CATEGORIES = [
  "all",
  "users",
  "groups",
  "courses",
  "grades",
  "schedule",
  "payments",
  "telegram",
  "organizations",
  "settings",
] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

export type AuditFilters = {
  q: string;
  category: AuditCategory;
  org: string;
  /** Mahalliy sana "YYYY-MM-DD" yoki "" (cheklovsiz). */
  from: string;
  to: string;
  page: number;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function dateParam(value: string): string {
  return ISO_DATE.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ? value : "";
}

export function parseAuditFilters(params: SearchParams): AuditFilters {
  const category = first(params.category);
  const page = Number.parseInt(first(params.page), 10);
  return {
    q: first(params.q).slice(0, 80),
    category: (AUDIT_CATEGORIES as readonly string[]).includes(category) ? (category as AuditCategory) : "all",
    org: uuidParam(params, "org"),
    from: dateParam(first(params.from)),
    to: dateParam(first(params.to)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, 10_000) : 1,
  };
}

/** Mahalliy (Toshkent, UTC+5) sana chegarasini ISO vaqtga aylantiradi. */
export function tashkentDayStart(isoDate: string): string {
  return `${isoDate}T00:00:00+05:00`;
}
