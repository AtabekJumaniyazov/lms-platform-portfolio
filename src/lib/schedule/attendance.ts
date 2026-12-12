// Davomat qoidalari (sof funksiyalar). Bazadagi save_attendance bilan bir xil mantiq:
// interfeys tugmalarni oldindan yopadi, yakuniy tekshiruv baribir serverda.
import { daysBetween } from "./dates";

export const ATTENDANCE_STATUSES = ["present", "late", "absent", "excused"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
export type AttendanceCounts = Record<AttendanceStatus, number>;

export type SessionStatus = "scheduled" | "cancelled";

export function isAttendanceStatus(value: unknown): value is AttendanceStatus {
  return typeof value === "string" && (ATTENDANCE_STATUSES as readonly string[]).includes(value);
}

export function emptyCounts(): AttendanceCounts {
  return { present: 0, late: 0, absent: 0, excused: 0 };
}

export function countMarks(statuses: Iterable<AttendanceStatus | null | undefined>): AttendanceCounts {
  const counts = emptyCounts();
  for (const status of statuses) if (status) counts[status] += 1;
  return counts;
}

export function addCounts(a: AttendanceCounts, b: AttendanceCounts): AttendanceCounts {
  return { present: a.present + b.present, late: a.late + b.late, absent: a.absent + b.absent, excused: a.excused + b.excused };
}

export function markedTotal(counts: AttendanceCounts): number {
  return counts.present + counts.late + counts.absent + counts.excused;
}

/**
 * Davomat foizi: kelgan (keldi + kechikdi) / (kelgan + kelmadi). Sababli qoldirilgan
 * mashgʻulotlar hisobga olinmaydi. Belgi boʻlmasa — null.
 */
export function attendanceRate(counts: AttendanceCounts): number | null {
  const attended = counts.present + counts.late;
  const total = attended + counts.absent;
  return total > 0 ? Math.round((attended / total) * 100) : null;
}

export type EditState = "ok" | "future" | "cancelled" | "locked";

/** Kim davomatni oʻzgartira oladi: admin — har doim; oʻqituvchi — mashgʻulot kuni va keyingi editDays kun. */
export function attendanceEditState(input: {
  canOverride: boolean;
  status: SessionStatus;
  date: string;
  today: string;
  editDays: number;
}): EditState {
  if (input.status !== "scheduled") return "cancelled";
  const age = daysBetween(input.date, input.today);
  if (age < 0) return "future";
  if (!input.canOverride && age > input.editDays) return "locked";
  return "ok";
}
