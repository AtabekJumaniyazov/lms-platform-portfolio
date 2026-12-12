"use server";

import { revalidatePath } from "next/cache";
import { m } from "@/i18n";
import { homeForRole } from "@/lib/auth/roles";
import { requireRole, type SessionUser } from "@/lib/auth/session";
import { num, obj } from "@/lib/data/json";
import { dbErrorMessage, violatedConstraint, type DbErrorLike } from "@/lib/db-errors";
import { createClient } from "@/lib/supabase/server";
import { kickTelegram } from "@/lib/telegram/dispatch";
import { fieldErrors } from "@/lib/validation/auth";
import {
  attendanceSchema,
  cancelSchema,
  dayOffSchema,
  roomSchema,
  sessionTimeSchema,
  slotSchema,
  type AttendanceInput,
} from "@/lib/validation/schedule";
import { idSchema } from "@/lib/validation/users";

// Jadval va davomat amallari. Xonalar, jadval va mashgʻulotlarni faqat markaz admini
// boshqaradi; davomatni admin va guruh oʻqituvchisi belgilaydi. requireRole — faqat aniq
// xabar uchun: haqiqiy ruxsatni har doim baza tekshiradi (RLS va RPC funksiyalari).

export type ActionResult = { ok: true } | { ok: false; error: string };
export type FormState = { ok?: boolean; id?: string; error?: string; fieldErrors?: Record<string, string> };
export type DayOffState = FormState & { cancelled?: number; skipped?: number };
export type AttendanceResult = { ok: true; saved: number } | { ok: false; error: string };

const mu = m.mutations;

// Funksiya: matn chaqirilgan paytdagi (foydalanuvchi) tilida olinadi
const invalid = () => ({ ok: false, error: mu.invalidValue }) as const;

function refresh(user: SessionUser) {
  revalidatePath(homeForRole(user.role), "layout");
  // Davomat, baho, toʻlov, jadval va nashr hodisalari Telegram navbatiga tushgan boʻlsa — yuboriladi
  kickTelegram();
}

function fail(error: DbErrorLike): { ok: false; error: string } {
  return { ok: false, error: dbErrorMessage(error) };
}

/** FormData'dagi ixtiyoriy maydon: yoʻq boʻlsa — undefined (zod "boʻsh" deb tushunadi). */
function field(formData: FormData, name: string): FormDataEntryValue | undefined {
  return formData.get(name) ?? undefined;
}

/** Yashirin identifikator maydonlari xatosi — foydalanuvchi tuzata olmaydi, umumiy xabar. */
function formErrors(error: Parameters<typeof fieldErrors>[0], hidden: string[]): FormState {
  const errors = fieldErrors(error);
  if (hidden.some((name) => name in errors)) return { error: mu.invalidValue };
  return { fieldErrors: errors };
}

// =====================================================================
// Xonalar
// =====================================================================

/** roomId boʻlsa — tahrirlash, aks holda yangi xona. */
export async function saveRoomAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("admin");
  const rawId = formData.get("roomId");
  const editing = typeof rawId === "string" && rawId !== "";
  const id = idSchema.safeParse(rawId);
  if (editing && !id.success) return { error: mu.invalidValue };
  const parsed = roomSchema.safeParse({ name: formData.get("name"), capacity: field(formData, "capacity") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const values = { name: parsed.data.name, capacity: parsed.data.capacity ?? null };

  const supabase = await createClient();
  const { data, error } =
    editing && id.success
      ? await supabase.from("rooms").update(values).eq("id", id.data).select("id")
      : await supabase
          .from("rooms")
          .insert({ organization_id: user.organizationId!, ...values })
          .select("id");
  if (error) {
    if (violatedConstraint(error) === "rooms_org_name_key") return { fieldErrors: { name: mu.roomNameTaken } };
    return { error: dbErrorMessage(error) };
  }
  if (data.length === 0) return { error: mu.notFound };
  refresh(user);
  return { ok: true, id: data[0].id };
}

export async function deleteRoomAction(roomId: string): Promise<ActionResult> {
  const user = await requireRole("admin");
  const id = idSchema.safeParse(roomId);
  if (!id.success) return invalid();
  const supabase = await createClient();
  const { data, error } = await supabase.from("rooms").delete().eq("id", id.data).select("id");
  if (error) return fail(error);
  if (data.length === 0) return { ok: false, error: mu.notFound };
  refresh(user);
  return { ok: true };
}

// =====================================================================
// Haftalik jadval
// =====================================================================

/** slotId boʻlsa — oʻzgartirish, aks holda guruh jadvaliga yangi kun. */
export async function saveSlotAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("admin");
  const parsed = slotSchema.safeParse({
    slotId: field(formData, "slotId"),
    groupId: formData.get("groupId"),
    weekday: formData.get("weekday"),
    startsAt: formData.get("startsAt"),
    endsAt: formData.get("endsAt"),
    roomId: field(formData, "roomId"),
    validFrom: formData.get("validFrom"),
    validUntil: field(formData, "validUntil"),
  });
  if (!parsed.success) return formErrors(parsed.error, ["slotId", "groupId", "roomId"]);
  const d = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_schedule_slot", {
    // Yangi slot — null (RPC parametri majburiy, lekin NULL qabul qiladi)
    p_slot_id: d.slotId ?? (null as unknown as string),
    p_group_id: d.groupId,
    p_weekday: d.weekday,
    p_starts_at: d.startsAt,
    p_ends_at: d.endsAt,
    p_room_id: d.roomId,
    p_valid_from: d.validFrom,
    p_valid_until: d.validUntil,
  });
  if (error) return { error: dbErrorMessage(error) };
  refresh(user);
  return { ok: true, id: data };
}

export async function deleteSlotAction(slotId: string): Promise<ActionResult> {
  const user = await requireRole("admin");
  const id = idSchema.safeParse(slotId);
  if (!id.success) return invalid();
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_schedule_slot", { p_slot_id: id.data });
  if (error) return fail(error);
  refresh(user);
  return { ok: true };
}

// =====================================================================
// Mashgʻulotlar
// =====================================================================

function parseSessionTime(formData: FormData) {
  return sessionTimeSchema.safeParse({
    date: formData.get("date"),
    startsAt: formData.get("startsAt"),
    endsAt: formData.get("endsAt"),
    roomId: field(formData, "roomId"),
  });
}

/** Jadvaldan tashqari qoʻshimcha mashgʻulot. */
export async function addSessionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("admin");
  const group = idSchema.safeParse(formData.get("groupId"));
  if (!group.success) return { error: mu.invalidValue };
  const parsed = parseSessionTime(formData);
  if (!parsed.success) return formErrors(parsed.error, ["roomId"]);
  const d = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_class_session", {
    p_group_id: group.data,
    p_date: d.date,
    p_starts_at: d.startsAt,
    p_ends_at: d.endsAt,
    p_room_id: d.roomId,
  });
  if (error) return { error: dbErrorMessage(error) };
  refresh(user);
  return { ok: true, id: data };
}

/** Koʻchirish: sana, vaqt yoki xona (davomat belgilangan boʻlsa — sana oʻzgarmaydi). */
export async function moveSessionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("admin");
  const session = idSchema.safeParse(formData.get("sessionId"));
  if (!session.success) return { error: mu.invalidValue };
  const parsed = parseSessionTime(formData);
  if (!parsed.success) return formErrors(parsed.error, ["roomId"]);
  const d = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_class_session", {
    p_session_id: session.data,
    p_date: d.date,
    p_starts_at: d.startsAt,
    p_ends_at: d.endsAt,
    p_room_id: d.roomId,
  });
  if (error) return { error: dbErrorMessage(error) };
  refresh(user);
  return { ok: true, id: session.data };
}

export async function cancelSessionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("admin");
  const session = idSchema.safeParse(formData.get("sessionId"));
  if (!session.success) return { error: mu.invalidValue };
  const parsed = cancelSchema.safeParse({ reason: field(formData, "reason") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_class_session", {
    p_session_id: session.data,
    p_reason: parsed.data.reason,
  });
  if (error) return { error: dbErrorMessage(error) };
  refresh(user);
  return { ok: true, id: session.data };
}

export async function restoreSessionAction(sessionId: string): Promise<ActionResult> {
  const user = await requireRole("admin");
  const id = idSchema.safeParse(sessionId);
  if (!id.success) return invalid();
  const supabase = await createClient();
  const { error } = await supabase.rpc("restore_class_session", { p_session_id: id.data });
  if (error) return fail(error);
  refresh(user);
  return { ok: true };
}

/**
 * Faqat qoʻshimcha (jadvaldan tashqari) va davomatsiz mashgʻulot oʻchiriladi. Oʻchirilgan
 * mashgʻulot sahifasi qayta chizilmasligi uchun kesh yangilanmaydi: mijoz jadvalga oʻtadi,
 * u esa har safar yangi maʼlumot bilan yuklanadi.
 */
export async function deleteSessionAction(sessionId: string): Promise<ActionResult> {
  await requireRole("admin");
  const id = idSchema.safeParse(sessionId);
  if (!id.success) return invalid();
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_class_session", { p_session_id: id.data });
  if (error) return fail(error);
  return { ok: true };
}

/** Dam olish kuni: markazning shu sanadagi barcha mashgʻulotlari bekor qilinadi. */
export async function cancelDayAction(_prev: DayOffState, formData: FormData): Promise<DayOffState> {
  const user = await requireRole("admin");
  const parsed = dayOffSchema.safeParse({ date: formData.get("date"), reason: field(formData, "reason") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("cancel_day", { p_date: parsed.data.date, p_reason: parsed.data.reason });
  if (error) return { error: dbErrorMessage(error) };
  refresh(user);
  const result = obj(data);
  return { ok: true, cancelled: num(result.cancelled), skipped: num(result.skipped) };
}

// =====================================================================
// Davomat
// =====================================================================

/**
 * Davomat va mashgʻulot mavzusi. Mavzu har safar yuboriladi: boʻsh satr — mavzuni oʻchirish.
 * Oʻqituvchi — oʻz guruhida va ruxsat etilgan muddatda, admin — cheklovsiz (baza tekshiradi).
 */
export async function saveAttendanceAction(input: AttendanceInput): Promise<AttendanceResult> {
  const user = await requireRole("admin", "teacher");
  const parsed = attendanceSchema.safeParse(input);
  if (!parsed.success) return invalid();
  const d = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_attendance", {
    p_session_id: d.sessionId,
    p_marks: d.marks.map((mark) => ({ student_id: mark.studentId, status: mark.status, note: mark.note ?? null })),
    p_topic: d.topic ?? "",
  });
  if (error) return fail(error);
  refresh(user);
  return { ok: true, saved: num(obj(data).saved) };
}
