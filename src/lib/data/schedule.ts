import "server-only";
import {
  ATTENDANCE_STATUSES,
  isAttendanceStatus,
  type AttendanceStatus,
  type SessionStatus,
} from "@/lib/schedule/attendance";
import { addDays, shortTime } from "@/lib/schedule/dates";
import { createClient } from "@/lib/supabase/server";
import type { Enums } from "@/types/database";
import { list, num, obj, optStr, str, strings, type Raw } from "./json";

// Jadval va davomat maʼlumotlari. Barcha soʻrovlar foydalanuvchi sessiyasi bilan:
// admin — oʻz markazi, oʻqituvchi — oʻz guruhlari, oʻquvchi — oʻzi (RLS va RPC'lar hal qiladi).

const sessionStatus = (value: unknown): SessionStatus => (value === "cancelled" ? "cancelled" : "scheduled");
const markOf = (value: unknown): AttendanceStatus | null => (isAttendanceStatus(value) ? value : null);

/**
 * Haftalik jadvaldan oraliqdagi mashgʻulotlarni yaratadi (takroriy chaqiruv xavfsiz).
 * Xato boʻlsa sahifa baribir ochiladi — mavjud mashgʻulotlar koʻrsatiladi.
 */
async function ensureSessions(from: string, to: string, groupId?: string | null): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("ensure_sessions", { p_from: from, p_to: to, p_group_id: groupId ?? undefined });
  if (error) console.error("ensure_sessions:", error.code, error.message);
}

// ---------------------------------------------------------------------
// Xonalar
// ---------------------------------------------------------------------
export type RoomOption = { id: string; name: string };

export type Room = RoomOption & {
  capacity: number | null;
  /** Hozir amal qilayotgan haftalik jadval kunlari soni. */
  weeklySlots: number;
};

export async function getRoomOptions(): Promise<RoomOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("rooms").select("id, name").order("name");
  if (error) throw new Error(error.message);
  return data;
}

export async function getRooms(today: string): Promise<Room[]> {
  const supabase = await createClient();
  const [rooms, slots] = await Promise.all([
    supabase.from("rooms").select("id, name, capacity").order("name"),
    supabase.from("schedule_slots").select("room_id").not("room_id", "is", null).or(`valid_until.is.null,valid_until.gte.${today}`),
  ]);
  if (rooms.error) throw new Error(rooms.error.message);
  if (slots.error) throw new Error(slots.error.message);
  const usage = new Map<string, number>();
  for (const slot of slots.data) {
    if (slot.room_id) usage.set(slot.room_id, (usage.get(slot.room_id) ?? 0) + 1);
  }
  return rooms.data.map((room) => ({ ...room, weeklySlots: usage.get(room.id) ?? 0 }));
}

// ---------------------------------------------------------------------
// Haftalik jadval (slotlar)
// ---------------------------------------------------------------------
export type ScheduleSlot = {
  id: string;
  groupId: string;
  weekday: number;
  /** "HH:MM" */
  startsAt: string;
  endsAt: string;
  roomId: string | null;
  roomName: string | null;
  validFrom: string;
  validUntil: string | null;
};

export async function getGroupSlots(groupId: string): Promise<ScheduleSlot[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("schedule_slots")
    .select("id, group_id, weekday, starts_at, ends_at, room_id, valid_from, valid_until, room:rooms(name)")
    .eq("group_id", groupId)
    .order("weekday")
    .order("starts_at");
  if (error) throw new Error(error.message);
  return data.map((slot) => ({
    id: slot.id,
    groupId: slot.group_id,
    weekday: slot.weekday,
    startsAt: shortTime(slot.starts_at),
    endsAt: shortTime(slot.ends_at),
    roomId: slot.room_id,
    roomName: slot.room?.name ?? null,
    validFrom: slot.valid_from,
    validUntil: slot.valid_until,
  }));
}

// ---------------------------------------------------------------------
// Mashgʻulotlar
// ---------------------------------------------------------------------
export type ScheduleSession = {
  id: string;
  groupId: string;
  groupName: string;
  date: string;
  startsAt: string;
  endsAt: string;
  roomId: string | null;
  roomName: string | null;
  status: SessionStatus;
  isExtra: boolean;
  isModified: boolean;
  cancelReason: string | null;
  topic: string | null;
  teachers: string[];
  /** Guruhdagi hozirgi oʻquvchilar soni. */
  students: number;
  marked: number;
  attended: number;
  absent: number;
  excused: number;
  /** Joriy oʻquvchining oʻz belgisi (oʻquvchi jadvali uchun). */
  myStatus: AttendanceStatus | null;
};

function toSession(s: Raw): ScheduleSession {
  return {
    id: str(s.id),
    groupId: str(s.group_id),
    groupName: str(s.group_name),
    date: str(s.date),
    startsAt: str(s.starts_at),
    endsAt: str(s.ends_at),
    roomId: optStr(s.room_id),
    roomName: optStr(s.room_name),
    status: sessionStatus(s.status),
    isExtra: s.is_extra === true,
    isModified: s.is_modified === true,
    cancelReason: optStr(s.cancel_reason),
    topic: optStr(s.topic),
    teachers: strings(s.teachers),
    students: num(s.students),
    marked: num(s.marked),
    attended: num(s.attended),
    absent: num(s.absent),
    excused: num(s.excused),
    myStatus: markOf(s.my_status),
  };
}

export type SessionFilters = {
  from: string;
  to: string;
  groupId?: string | null;
  roomId?: string | null;
  teacherId?: string | null;
};

/** Oraliqdagi mashgʻulotlar (62 kungacha), sana va vaqt boʻyicha tartiblangan. */
export async function getSessions(filters: SessionFilters): Promise<ScheduleSession[]> {
  await ensureSessions(filters.from, filters.to, filters.groupId);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("schedule_sessions", {
    p_from: filters.from,
    p_to: filters.to,
    p_group_id: filters.groupId ?? undefined,
    p_room_id: filters.roomId ?? undefined,
    p_teacher_id: filters.teacherId ?? undefined,
  });
  if (error) throw new Error(error.message);
  return list(data).map(toSession);
}

/** Guruh sahifasi uchun: keyingi 14 kun (bugun ham) va oxirgi 30 kundagi oʻtgan mashgʻulotlar. */
export async function getGroupSessionLists(
  groupId: string,
  today: string,
): Promise<{ upcoming: ScheduleSession[]; recent: ScheduleSession[] }> {
  const sessions = await getSessions({ from: addDays(today, -30), to: addDays(today, 13), groupId });
  return {
    upcoming: sessions.filter((s) => s.date >= today).slice(0, 8),
    // Yangisi birinchi
    recent: sessions.filter((s) => s.date < today).reverse().slice(0, 8),
  };
}

export type SessionStudent = {
  id: string;
  fullName: string;
  username: string;
  status: Enums<"user_status">;
  /** false — guruhdan chiqqan, lekin bu mashgʻulotda belgisi bor. */
  member: boolean;
  mark: AttendanceStatus | null;
  note: string | null;
  markedAt: string | null;
};

export type SessionDetail = Omit<ScheduleSession, "students" | "marked" | "attended" | "absent" | "excused" | "myStatus"> & {
  editDays: number;
  students: SessionStudent[];
  markedBy: string | null;
  markedAt: string | null;
};

/** Bitta mashgʻulot va oʻquvchilar belgilari (admin va oʻqituvchi). Koʻrinmasa — null. */
export async function getSessionDetail(sessionId: string): Promise<SessionDetail | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("session_detail", { p_session_id: sessionId });
  if (error) throw new Error(error.message);
  if (!data) return null;
  const raw = obj(data);
  const base = toSession(raw);
  return {
    id: base.id,
    groupId: base.groupId,
    groupName: base.groupName,
    date: base.date,
    startsAt: base.startsAt,
    endsAt: base.endsAt,
    roomId: base.roomId,
    roomName: base.roomName,
    status: base.status,
    isExtra: base.isExtra,
    isModified: base.isModified,
    cancelReason: base.cancelReason,
    topic: base.topic,
    teachers: base.teachers,
    editDays: num(raw.edit_days),
    students: list(raw.students).map((s) => ({
      id: str(s.id),
      fullName: str(s.full_name),
      username: str(s.username),
      status: str(s.status) as Enums<"user_status">,
      member: s.member !== false,
      mark: markOf(s.mark),
      note: optStr(s.note),
      markedAt: optStr(s.marked_at),
    })),
    markedBy: optStr(raw.marked_by),
    markedAt: optStr(raw.marked_at),
  };
}

// ---------------------------------------------------------------------
// Davomat jurnali (guruh × oy)
// ---------------------------------------------------------------------
export type JournalSession = {
  id: string;
  date: string;
  startsAt: string;
  endsAt: string;
  status: SessionStatus;
  topic: string | null;
  isExtra: boolean;
  cancelReason: string | null;
};

export type JournalStudent = {
  id: string;
  fullName: string;
  username: string;
  status: Enums<"user_status">;
  member: boolean;
};

export type AttendanceJournal = {
  group: { id: string; name: string };
  sessions: JournalSession[];
  students: JournalStudent[];
  /** Kalit: `${sessionId}:${studentId}` */
  marks: Map<string, { status: AttendanceStatus; note: string | null }>;
};

export const markKey = (sessionId: string, studentId: string) => `${sessionId}:${studentId}`;

export async function getAttendanceJournal(groupId: string, from: string, to: string): Promise<AttendanceJournal | null> {
  await ensureSessions(from, to, groupId);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("group_attendance", { p_group_id: groupId, p_from: from, p_to: to });
  if (error) throw new Error(error.message);
  if (!data) return null;
  const raw = obj(data);
  const marks: AttendanceJournal["marks"] = new Map();
  for (const mk of list(raw.marks)) {
    const status = markOf(mk.status);
    if (status) marks.set(markKey(str(mk.session_id), str(mk.student_id)), { status, note: optStr(mk.note) });
  }
  return {
    group: { id: str(obj(raw.group).id), name: str(obj(raw.group).name) },
    sessions: list(raw.sessions).map((s) => ({
      id: str(s.id),
      date: str(s.date),
      startsAt: str(s.starts_at),
      endsAt: str(s.ends_at),
      status: sessionStatus(s.status),
      topic: optStr(s.topic),
      isExtra: s.is_extra === true,
      cancelReason: optStr(s.cancel_reason),
    })),
    students: list(raw.students).map((s) => ({
      id: str(s.id),
      fullName: str(s.full_name),
      username: str(s.username),
      status: str(s.status) as Enums<"user_status">,
      member: s.member !== false,
    })),
    marks,
  };
}

// ---------------------------------------------------------------------
// Oʻquvchining davomati
// ---------------------------------------------------------------------
export type StudentAttendanceSession = JournalSession & {
  groupId: string;
  mark: AttendanceStatus | null;
  note: string | null;
};

export type StudentAttendance = {
  groups: { id: string; name: string }[];
  /** Yangisi birinchi. */
  sessions: StudentAttendanceSession[];
};

export async function getStudentAttendance(studentId: string, from: string, to: string): Promise<StudentAttendance | null> {
  await ensureSessions(from, to);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("student_attendance", { p_student_id: studentId, p_from: from, p_to: to });
  if (error) throw new Error(error.message);
  if (!data) return null;
  const raw = obj(data);
  return {
    groups: list(raw.groups).map((g) => ({ id: str(g.id), name: str(g.name) })),
    sessions: list(raw.sessions).map((s) => ({
      id: str(s.id),
      groupId: str(s.group_id),
      date: str(s.date),
      startsAt: str(s.starts_at),
      endsAt: str(s.ends_at),
      status: sessionStatus(s.status),
      topic: optStr(s.topic),
      isExtra: false,
      cancelReason: optStr(s.cancel_reason),
      mark: markOf(s.mark),
      note: optStr(s.note),
    })),
  };
}

// ---------------------------------------------------------------------
// Bosh sahifa
// ---------------------------------------------------------------------
export type AttendanceOverview = {
  today: number;
  todayCancelled: number;
  /** Oxirgi N kunda oʻtgan (bekor qilinmagan) mashgʻulotlar. */
  held: number;
  /** Oʻtgan, lekin davomat qoʻyilmagan mashgʻulotlar. */
  unmarked: number;
  counts: Record<AttendanceStatus, number>;
};

export async function getAttendanceOverview(today: string, days = 30): Promise<AttendanceOverview> {
  await ensureSessions(addDays(today, -(days - 1)), today);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("attendance_overview", { p_days: days });
  if (error) throw new Error(error.message);
  const raw = obj(data);
  return {
    today: num(raw.today),
    todayCancelled: num(raw.today_cancelled),
    held: num(raw.held),
    unmarked: num(raw.unmarked),
    counts: Object.fromEntries(ATTENDANCE_STATUSES.map((s) => [s, num(raw[s])])) as Record<AttendanceStatus, number>,
  };
}

// ---------------------------------------------------------------------
// Filtrlar uchun
// ---------------------------------------------------------------------
/** Markazning faol oʻqituvchilari (admin jadval filtri). */
export async function getTeacherOptions(organizationId: string): Promise<{ id: string; name: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("organization_id", organizationId)
    .eq("role", "teacher")
    .eq("status", "active")
    .order("full_name");
  if (error) throw new Error(error.message);
  return data.map((p) => ({ id: p.id, name: p.full_name }));
}
