"use server";

import { revalidatePath } from "next/cache";
import { m } from "@/i18n";
import { requireRole } from "@/lib/auth/session";
import { num, obj } from "@/lib/data/json";
import { dbErrorMessage } from "@/lib/db-errors";
import { createClient } from "@/lib/supabase/server";
import { kickTelegram } from "@/lib/telegram/dispatch";
import { fieldErrors } from "@/lib/validation/auth";
import { adjustmentSchema, discountSchema, feeSchema, paymentSchema, voidSchema } from "@/lib/validation/payments";
import { idSchema } from "@/lib/validation/users";

// Toʻlovlar: barcha yozish amallari — faqat markaz admini. requireRole — aniq xabar uchun,
// haqiqiy ruxsat va chegaralarni bazadagi RPC'lar tekshiradi.

export type FormState = { ok?: boolean; id?: string; number?: number; error?: string; fieldErrors?: Record<string, string> };

const mu = m.mutations;

function refresh() {
  revalidatePath("/admin", "layout");
  // Davomat, baho, toʻlov, jadval va nashr hodisalari Telegram navbatiga tushgan boʻlsa — yuboriladi
  kickTelegram();
}

const field = (formData: FormData, name: string) => formData.get(name) ?? undefined;

/** Yashirin identifikator maydonlaridagi xato — foydalanuvchi tuzata olmaydi, umumiy xabar. */
function formErrors(error: Parameters<typeof fieldErrors>[0], hidden: string[]): FormState {
  const errors = fieldErrors(error);
  if (hidden.some((name) => name in errors)) return { error: mu.invalidValue };
  return { fieldErrors: errors };
}

export async function recordPaymentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  const parsed = paymentSchema.safeParse({
    studentId: formData.get("studentId") ?? "",
    groupId: formData.get("groupId"),
    amount: formData.get("amount"),
    paidOn: formData.get("paidOn"),
    method: formData.get("method"),
    note: field(formData, "note"),
  });
  if (!parsed.success) return formErrors(parsed.error, ["groupId", "method"]);
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_payment", {
    p_student_id: d.studentId,
    p_group_id: d.groupId,
    p_amount: d.amount,
    p_paid_on: d.paidOn,
    p_method: d.method,
    p_note: d.note,
  });
  if (error) return { error: dbErrorMessage(error) };
  refresh();
  const result = obj(data);
  return { ok: true, id: String(result.id ?? ""), number: num(result.number) };
}

export async function voidPaymentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  const parsed = voidSchema.safeParse({ paymentId: formData.get("paymentId"), reason: formData.get("reason") ?? "" });
  if (!parsed.success) return formErrors(parsed.error, ["paymentId"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("void_payment", { p_payment_id: parsed.data.paymentId, p_reason: parsed.data.reason });
  if (error) return { error: dbErrorMessage(error) };
  refresh();
  return { ok: true };
}

export async function setGroupFeeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  const parsed = feeSchema.safeParse({
    groupId: formData.get("groupId"),
    amount: formData.get("amount"),
    fromMonth: formData.get("fromMonth"),
  });
  if (!parsed.success) return formErrors(parsed.error, ["groupId"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_group_fee", {
    p_group_id: parsed.data.groupId,
    p_amount: parsed.data.amount,
    p_from_month: `${parsed.data.fromMonth}-01`,
  });
  if (error) return { error: dbErrorMessage(error) };
  refresh();
  return { ok: true };
}

export async function setDiscountAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  const parsed = discountSchema.safeParse({
    groupId: formData.get("groupId"),
    studentId: formData.get("studentId"),
    kind: formData.get("kind"),
    value: formData.get("value"),
    reason: field(formData, "reason"),
    fromMonth: formData.get("fromMonth"),
  });
  if (!parsed.success) return formErrors(parsed.error, ["groupId", "studentId", "kind"]);
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_student_discount", {
    p_group_id: d.groupId,
    p_student_id: d.studentId,
    p_kind: d.kind,
    p_value: d.value,
    p_reason: d.reason ?? "",
    p_from_month: `${d.fromMonth}-01`,
  });
  if (error) return { error: dbErrorMessage(error) };
  refresh();
  return { ok: true };
}

export async function setAdjustmentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  const parsed = adjustmentSchema.safeParse({
    groupId: formData.get("groupId"),
    studentId: formData.get("studentId"),
    month: formData.get("month"),
    amount: formData.get("amount"),
    reason: formData.get("reason") ?? "",
  });
  if (!parsed.success) return formErrors(parsed.error, ["groupId", "studentId", "month"]);
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_charge_adjustment", {
    p_group_id: d.groupId,
    p_student_id: d.studentId,
    p_month: `${d.month}-01`,
    p_amount: d.amount,
    p_reason: d.reason,
  });
  if (error) return { error: dbErrorMessage(error) };
  refresh();
  return { ok: true };
}

/** Qoʻlda tuzatishni olib tashlash — oy yana avtomatik hisoblanadi. */
export async function removeAdjustmentAction(
  groupId: string,
  studentId: string,
  monthValue: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireRole("admin");
  const group = idSchema.safeParse(groupId);
  const student = idSchema.safeParse(studentId);
  if (!group.success || !student.success || !/^\d{4}-(0[1-9]|1[0-2])$/.test(monthValue)) {
    return { ok: false, error: mu.invalidValue };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_charge_adjustment", {
    p_group_id: group.data,
    p_student_id: student.data,
    p_month: `${monthValue}-01`,
    // null — tuzatishni olib tashlash (RPC parametri majburiy, lekin NULL qabul qiladi)
    p_amount: null as unknown as number,
    p_reason: "",
  });
  if (error) return { ok: false, error: dbErrorMessage(error) };
  refresh();
  return { ok: true };
}
