// Audit jurnali yozuvlarini oʻqiladigan matnga aylantirish (sahifa va Excel uchun umumiy).
import { isRole } from "@/lib/auth/roles";
import { formatMoney, isPaymentMethod } from "@/lib/payments/money";
import { isAttendanceStatus } from "@/lib/schedule/attendance";
import { formatDay, formatMonth, weekdayName } from "@/lib/schedule/format";
import { format } from "@/lib/utils";
import { m } from "@/i18n";
import type { Json } from "@/types/database";

export type AuditChange = {
  field: string;
  from: string | null;
  to: string | null;
  /** Oʻzgarish emas, bitta qiymat (masalan bekor qilish sababi): "Sabab: …". */
  only?: boolean;
};

// Texnik maydonlar (ID, vaqt belgilari) koʻrsatilmaydi — ular foydalanuvchiga maʼno bermaydi
const HIDDEN_FIELDS = new Set([
  "id",
  "created_at",
  "updated_at",
  "created_by",
  "updated_by",
  "graded_by",
  "graded_at",
  "last_login_at",
  "locale",
  "organization_id",
  "submission_id",
  "assignment_id",
  "student_id",
  "course_id",
  "group_id",
  "user_id",
  "teacher_id",
  "cover_path",
  "room_id",
  "slot_id",
  "session_id",
  "marked_by",
  "occurrence_date",
]);

/** Kalendar sanasi maydonlari ("YYYY-MM-DD"). */
const DATE_FIELDS = new Set(["valid_from", "valid_until", "session_date", "paid_on"]);
/** Oy boshi sanasi ("YYYY-MM-01") — oy nomi bilan koʻrsatiladi. */
const MONTH_FIELDS = new Set(["effective_month", "month"]);
/** Pul summalari (soʻm). */
const MONEY_FIELDS = new Set(["amount", "old_amount", "computed"]);

/** Yaratish, oʻchirish va bekor qilish yozuvlarida koʻrsatiladigan qiymatlar. */
const FACT_FIELDS: Record<string, string[]> = {
  "schedule_slots.insert": ["weekday", "starts_at", "ends_at", "room", "valid_from", "valid_until"],
  "schedule_slots.delete": ["weekday", "starts_at", "ends_at", "room"],
  "class_sessions.insert": ["session_date", "starts_at", "ends_at", "room"],
  "class_sessions.cancel": ["reason"],
  "class_sessions.cancel_day": ["reason"],
  "group_fees.set": ["old_amount", "amount", "effective_month"],
  "student_discounts.set": ["discount", "effective_month", "reason"],
  "charge_adjustments.set": ["month", "computed", "amount", "reason"],
  "charge_adjustments.delete": ["month", "amount"],
  "payments.insert": ["number", "amount", "paid_on", "method"],
  "payments.void": ["number", "amount", "reason"],
  "quiz_attempts.void": ["attempt_no", "score", "reason"],
  "quiz_attempts.unlock": ["student", "attempt_no", "violations"],
  "arena_progress.reset": ["from_set", "solved", "quiz_attempts", "xp", "coins"],
  "lesson.read_time": ["title", "from", "to"],
  "student.read_time": ["student", "minutes"],
  "telegram_links.insert": ["kind", "tg_username"],
  "telegram_links.delete": ["kind", "tg_username", "via"],
  "announcements.insert": ["body", "audience", "recipients"],
};

const MAX_VALUE_LENGTH = 80;

type Dict = Record<string, string | undefined>;

export function auditActionLabel(action: string): string {
  const [entity, op] = action.split(".", 2);
  const group = (m.audit.actions as unknown as Record<string, Dict | undefined>)[entity];
  return (op ? group?.[op] : undefined) ?? action;
}

export function auditFieldLabel(field: string): string {
  return (m.audit.fields as unknown as Dict)[field] ?? field;
}

function enumLabel(field: string, value: string): string {
  if (field === "role" || field === "member_role") return isRole(value) ? m.roles[value] : value;
  if (field === "status") {
    return (m.statuses as unknown as Dict)[value] ?? (m.courses.status as unknown as Dict)[value] ?? value;
  }
  if (field === "decision") return (m.assignments.status as unknown as Dict)[value] ?? value;
  if (field === "kind") return (m.telegram.web.kinds as unknown as Dict)[value] ?? (m.quiz.kinds as unknown as Dict)[value] ?? value;
  if (field === "audience") return (m.telegram.web.audiences as unknown as Dict)[value] ?? value;
  return value;
}

export function auditValue(field: string, value: Json | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (field === "weekday" && (typeof value === "number" || typeof value === "string")) {
    const day = Number(value);
    if (Number.isInteger(day) && day >= 1 && day <= 7) return weekdayName(day);
  }
  if (DATE_FIELDS.has(field) && typeof value === "string") return formatDay(value);
  if (MONTH_FIELDS.has(field) && typeof value === "string" && /^\d{4}-\d{2}/.test(value)) return formatMonth(value.slice(0, 7));
  if (MONEY_FIELDS.has(field) && typeof value === "number") return formatMoney(value);
  if (field === "method" && isPaymentMethod(value)) return m.payments.methods[value];
  if (typeof value === "boolean") return value ? m.audit.values.yes : m.audit.values.no;
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) return truncate(value.map((item) => enumLabel(field, String(item))).join(", "));
  if (typeof value === "object") return truncate(JSON.stringify(value));
  return truncate(enumLabel(field, value));
}

function truncate(text: string): string {
  const single = text.replace(/\s+/g, " ").trim();
  return single.length > MAX_VALUE_LENGTH ? `${single.slice(0, MAX_VALUE_LENGTH - 1)}…` : single;
}

function isRecord(value: Json | undefined): value is { [key: string]: Json | undefined } {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Yozuvdagi oʻzgarishlar: UPDATE — eski/yangi qiymatlar; login almashuvi — avvalgi/yangi. */
export function auditChanges(action: string, details: Json): AuditChange[] {
  if (!isRecord(details)) return [];
  if (action === "auth.username_changed") {
    return [{ field: auditFieldLabel("username"), from: auditValue("username", details.from), to: auditValue("username", details.to) }];
  }
  if (action === "attendance.late_edit") {
    // O'tgan kun davomati: kimning belgisi qanday o'zgardi
    const items = Array.isArray(details.changes) ? details.changes : [];
    return items.filter(isRecord).map((item) => ({
      field: typeof item.student === "string" ? item.student : m.common.none,
      from: attendanceLabel(item.old),
      to: attendanceLabel(item.new),
    }));
  }
  const facts = FACT_FIELDS[action];
  if (facts) {
    return facts.flatMap((field) => {
      const value = auditValue(field, details[field]);
      return value === null ? [] : [{ field: auditFieldLabel(field), from: null, to: value, only: true }];
    });
  }
  if (!action.endsWith(".update")) return [];
  const changes: AuditChange[] = [];
  for (const [field, change] of Object.entries(details)) {
    if (HIDDEN_FIELDS.has(field) || !isRecord(change) || !("new" in change)) continue;
    changes.push({ field: auditFieldLabel(field), from: auditValue(field, change.old), to: auditValue(field, change.new) });
  }
  return changes;
}

function attendanceLabel(value: Json | undefined): string | null {
  return typeof value === "string" && isAttendanceStatus(value) ? m.attendance.statuses[value] : null;
}

export function formatAuditChange(change: AuditChange): string {
  if (change.only) return `${change.field}: ${change.to ?? m.common.none}`;
  return `${change.field}: ${change.from ?? m.common.none} → ${change.to ?? m.common.none}`;
}

export function auditActorLabel(row: { actorName: string | null; actorUsername: string | null }): string {
  if (row.actorName && row.actorUsername) return `${row.actorName} (@${row.actorUsername})`;
  return row.actorName ?? (row.actorUsername ? `@${row.actorUsername}` : m.audit.system);
}

export function auditRoleLabel(role: string | null): string {
  return role && isRole(role) ? m.roles[role] : "";
}

/** "+ yana N ta" — sahifada koʻrsatilmagan oʻzgarishlar soni. */
export function moreChangesLabel(count: number): string {
  return format(m.audit.moreChanges, { count });
}
