// URL qidiruv parametrlarini roʻyxat filtrlariga aylantirish (sof funksiyalar).

export const PAGE_SIZE = 25;

export const STATUS_FILTERS = ["current", "active", "blocked", "archived", "all"] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];

export type SearchParams = Record<string, string | string[] | undefined>;

export type UserListFilters = {
  q: string;
  status: StatusFilter;
  role: "" | "teacher" | "student";
  org: string;
  page: number;
};

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseUserFilters(params: SearchParams): UserListFilters {
  const status = first(params.status);
  const role = first(params.role);
  const org = first(params.org);
  const page = Number.parseInt(first(params.page), 10);
  return {
    q: first(params.q).slice(0, 80),
    status: (STATUS_FILTERS as readonly string[]).includes(status) ? (status as StatusFilter) : "current",
    role: role === "teacher" || role === "student" ? role : "",
    org: UUID.test(org) ? org.toLowerCase() : "",
    page: Number.isFinite(page) && page > 0 ? Math.min(page, 10_000) : 1,
  };
}

/** Holat filtri -> bazadagi holatlar roʻyxati (null — cheklovsiz). */
export function statusesFor(filter: StatusFilter): Array<"active" | "blocked" | "archived"> | null {
  switch (filter) {
    case "current":
      return ["active", "blocked"];
    case "all":
      return null;
    default:
      return [filter];
  }
}

/**
 * Qidiruv soʻzlari -> ILIKE naqshlari. PostgREST sintaksisini buzadigan belgilar
 * olib tashlanadi; tutuq belgisining har qanday shakli bitta istalgan belgiga
 * mos keladi ("o'g'il" ham "oʻgʻil" ni topadi).
 */
export function searchPatterns(q: string): string[] {
  return q
    .replace(/[%_*,()"\\:]/g, " ")
    .replace(/['ʻʼ‘’`´]/g, "_")
    .split(/\s+/)
    .filter((word) => word.replace(/_/g, "").length > 0)
    .slice(0, 3)
    .map((word) => `%${word.slice(0, 40)}%`);
}

/** URL'dagi UUID parametri (notoʻgʻri boʻlsa — boʻsh satr). */
export function uuidParam(params: SearchParams, key: string): string {
  const value = first(params[key]);
  return UUID.test(value) ? value.toLowerCase() : "";
}

function pageParam(params: SearchParams): number {
  const page = Number.parseInt(first(params.page), 10);
  return Number.isFinite(page) && page > 0 ? Math.min(page, 10_000) : 1;
}

// ---------------------------------------------------------------------
// Tekshirish roʻyxati (oʻqituvchi / admin)
// ---------------------------------------------------------------------
/** "" — standart: tekshirilishi kerak boʻlgan ishlar (URL'ga yozilmaydi). */
export const INBOX_STATUSES = ["", "needs_revision", "graded", "all"] as const;
export type InboxStatusFilter = (typeof INBOX_STATUSES)[number];

export type InboxFilters = {
  q: string;
  status: InboxStatusFilter;
  course: string;
  assignment: string;
  page: number;
};

export function parseInboxFilters(params: SearchParams): InboxFilters {
  const status = first(params.status);
  return {
    q: first(params.q).slice(0, 80),
    status: (INBOX_STATUSES as readonly string[]).includes(status) ? (status as InboxStatusFilter) : "",
    course: uuidParam(params, "course"),
    assignment: uuidParam(params, "assignment"),
    page: pageParam(params),
  };
}

/** Filtr -> submission_inbox RPC'ning p_status qiymati. */
export function inboxStatusParam(status: InboxStatusFilter): "submitted" | "needs_revision" | "graded" | "all" {
  return status === "" ? "submitted" : status;
}

// ---------------------------------------------------------------------
// Oʻquvchining topshiriqlari roʻyxati
// ---------------------------------------------------------------------
export const ASSIGNMENT_VIEWS = ["todo", "submitted", "graded", "all"] as const;
export type AssignmentView = (typeof ASSIGNMENT_VIEWS)[number];

export function parseAssignmentView(params: SearchParams): AssignmentView {
  const view = first(params.show);
  return (ASSIGNMENT_VIEWS as readonly string[]).includes(view) ? (view as AssignmentView) : "todo";
}

/** Joriy filtrlar asosida havola (boʻsh/standart qiymatlar URL'ga yozilmaydi). */
export function buildQuery(base: Record<string, string | number | null | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(base)) {
    if (value === undefined || value === "" || value === null) continue;
    if (key === "status" && value === "current") continue;
    if (key === "page" && Number(value) <= 1) continue;
    params.set(key, String(value));
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}
