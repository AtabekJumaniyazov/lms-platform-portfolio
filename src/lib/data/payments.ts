import "server-only";
import { isPaymentMethod, type PaymentMethod } from "@/lib/payments/money";
import { createClient } from "@/lib/supabase/server";
import type { Enums } from "@/types/database";
import { list, num, obj, optStr, str, type Raw } from "./json";

// Toʻlovlar: barcha soʻrovlar foydalanuvchi sessiyasi bilan. Yozish va summalar — faqat
// markaz admini; oʻquvchi — oʻzi; oʻqituvchi — guruhidagi qarzdorlar (summasiz). Buni RPC'lar hal qiladi.

const month = (value: unknown) => (typeof value === "string" ? value.slice(0, 7) : "");
const method = (value: unknown): PaymentMethod => (isPaymentMethod(value) ? value : "cash");
const discountKind = (value: unknown) => (value === "percent" || value === "fixed" ? value : null);

export type ChargeRow = {
  studentId: string;
  fullName: string;
  username: string;
  status: Enums<"user_status">;
  member: boolean;
  groupId: string;
  groupName: string;
  fee: number;
  discountKind: "percent" | "fixed" | null;
  discountValue: number;
  share: number;
  computed: number;
  amount: number;
  adjusted: boolean;
  adjustReason: string | null;
  paid: number;
  /** Toʻlangan − joriy oygacha hisoblangan (manfiy — qarz). */
  balance: number;
};

export type TuitionMonth = {
  month: string;
  currentMonth: string;
  rows: ChargeRow[];
  charged: number;
  paid: number;
  collected: number;
};

export async function getTuitionMonth(monthValue: string, groupId: string | null): Promise<TuitionMonth> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("tuition_month", {
    p_month: `${monthValue}-01`,
    p_group_id: groupId ?? undefined,
  });
  if (error) throw new Error(error.message);
  const raw = obj(data);
  return {
    month: month(raw.month),
    currentMonth: month(raw.current_month),
    rows: list(raw.rows).map((r) => ({
      studentId: str(r.student_id),
      fullName: str(r.full_name),
      username: str(r.username),
      status: str(r.status) as Enums<"user_status">,
      member: r.member !== false,
      groupId: str(r.group_id),
      groupName: str(r.group_name),
      fee: num(r.fee),
      discountKind: discountKind(r.discount_kind),
      discountValue: num(r.discount_value),
      share: num(r.share) || 1,
      computed: num(r.computed),
      amount: num(r.amount),
      adjusted: r.adjusted === true,
      adjustReason: optStr(r.adjust_reason),
      paid: num(r.paid),
      balance: num(r.balance),
    })),
    charged: num(raw.charged),
    paid: num(raw.paid),
    collected: num(raw.collected),
  };
}

export type Debtor = {
  studentId: string;
  fullName: string;
  username: string;
  status: Enums<"user_status">;
  member: boolean;
  groupId: string;
  groupName: string;
  /** Faqat admin uchun. */
  debt: number | null;
  months: number;
  lastPaidOn: string | null;
};

export type Debtors = { amounts: boolean; rows: Debtor[]; total: number | null };

export async function getDebtors(groupId: string | null): Promise<Debtors> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("tuition_debtors", { p_group_id: groupId ?? undefined });
  if (error) throw new Error(error.message);
  const raw = obj(data);
  return {
    amounts: raw.amounts === true,
    total: raw.total === null || raw.total === undefined ? null : num(raw.total),
    rows: list(raw.rows).map((r) => ({
      studentId: str(r.student_id),
      fullName: str(r.full_name),
      username: str(r.username),
      status: str(r.status) as Enums<"user_status">,
      member: r.member !== false,
      groupId: str(r.group_id),
      groupName: str(r.group_name),
      debt: r.debt === undefined || r.debt === null ? null : num(r.debt),
      months: num(r.months),
      lastPaidOn: optStr(r.last_paid_on),
    })),
  };
}

export type PaymentRow = {
  id: string;
  number: number;
  studentId: string;
  fullName: string;
  username: string;
  groupId: string;
  groupName: string;
  amount: number;
  paidOn: string;
  method: PaymentMethod;
  note: string | null;
  voided: boolean;
  voidReason: string | null;
  createdBy: string | null;
  createdAt: string;
};

function toPayment(p: Raw): PaymentRow {
  return {
    id: str(p.id),
    number: num(p.number),
    studentId: str(p.student_id),
    fullName: str(p.full_name),
    username: str(p.username),
    groupId: str(p.group_id),
    groupName: str(p.group_name),
    amount: num(p.amount),
    paidOn: str(p.paid_on),
    method: method(p.method),
    note: optStr(p.note),
    voided: p.voided === true,
    voidReason: optStr(p.void_reason),
    createdBy: optStr(p.created_by),
    createdAt: str(p.created_at),
  };
}

export async function getPaymentList(from: string, to: string, groupId: string | null): Promise<PaymentRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("payment_list", {
    p_from: from,
    p_to: to,
    p_group_id: groupId ?? undefined,
  });
  if (error) throw new Error(error.message);
  return list(data).map(toPayment);
}

export type StudentMonth = {
  month: string;
  fee: number;
  discountKind: "percent" | "fixed" | null;
  discountValue: number;
  share: number;
  computed: number;
  amount: number;
  adjusted: boolean;
  adjustReason: string | null;
  paid: number;
};

export type StudentTuitionGroup = {
  groupId: string;
  groupName: string;
  member: boolean;
  fee: number;
  discount: { kind: "percent" | "fixed"; value: number; reason: string | null } | null;
  charged: number;
  paid: number;
  months: StudentMonth[];
};

export type StudentTuition = {
  student: { id: string; fullName: string; username: string; status: Enums<"user_status"> };
  groups: StudentTuitionGroup[];
  payments: PaymentRow[];
};

/** Admin — markazidagi oʻquvchi, oʻquvchi — oʻzi. Koʻrinmasa — null. */
export async function getStudentTuition(studentId: string): Promise<StudentTuition | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("student_tuition", { p_student_id: studentId });
  if (error) {
    if (error.message.includes("LMS:not_found")) return null;
    throw new Error(error.message);
  }
  const raw = obj(data);
  const st = obj(raw.student);
  return {
    student: {
      id: str(st.id),
      fullName: str(st.full_name),
      username: str(st.username),
      status: str(st.status) as Enums<"user_status">,
    },
    groups: list(raw.groups).map((g) => {
      const d = obj(g.discount);
      const kind = discountKind(d.kind);
      return {
        groupId: str(g.group_id),
        groupName: str(g.group_name),
        member: g.member !== false,
        fee: num(g.fee),
        discount: kind && num(d.value) > 0 ? { kind, value: num(d.value), reason: optStr(d.reason) } : null,
        charged: num(g.charged),
        paid: num(g.paid),
        months: list(g.months).map((mo) => ({
          month: month(mo.month),
          fee: num(mo.fee),
          discountKind: discountKind(mo.discount_kind),
          discountValue: num(mo.discount_value),
          share: num(mo.share) || 1,
          computed: num(mo.computed),
          amount: num(mo.amount),
          adjusted: mo.adjusted === true,
          adjustReason: optStr(mo.adjust_reason),
          paid: num(mo.paid),
        })),
      };
    }),
    payments: list(raw.payments).map((p) => toPayment({ ...p, student_id: st.id, full_name: st.full_name, username: st.username })),
  };
}

export type Receipt = {
  id: string;
  number: number;
  amount: number;
  paidOn: string;
  method: PaymentMethod;
  note: string | null;
  voided: boolean;
  voidReason: string | null;
  createdAt: string;
  studentId: string;
  studentName: string;
  studentUsername: string;
  groupName: string;
  organizationName: string;
  createdBy: string | null;
};

export async function getReceipt(paymentId: string): Promise<Receipt | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("payment_receipt", { p_payment_id: paymentId });
  if (error) throw new Error(error.message);
  if (!data) return null;
  const r = obj(data);
  return {
    id: str(r.id),
    number: num(r.number),
    amount: num(r.amount),
    paidOn: str(r.paid_on),
    method: method(r.method),
    note: optStr(r.note),
    voided: r.voided === true,
    voidReason: optStr(r.void_reason),
    createdAt: str(r.created_at),
    studentId: str(r.student_id),
    studentName: str(r.student_name),
    studentUsername: str(r.student_username),
    groupName: str(r.group_name),
    organizationName: str(r.organization_name),
    createdBy: optStr(r.created_by),
  };
}

export type TuitionOverview = { month: string; charged: number; collected: number; debt: number; debtors: number };

export async function getTuitionOverview(): Promise<TuitionOverview> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("tuition_overview");
  if (error) throw new Error(error.message);
  const raw = obj(data);
  return {
    month: month(raw.month),
    charged: num(raw.charged),
    collected: num(raw.collected),
    debt: num(raw.debt),
    debtors: num(raw.debtors),
  };
}

// ---------------------------------------------------------------------
// Guruh sahifasi (admin): narx va chegirmalar
// ---------------------------------------------------------------------
export type GroupFeeInfo = {
  /** Joriy oyda amal qiladigan narx (belgilanmagan — null). */
  current: number | null;
  /** Kelgusi oylardan boshlanadigan narxlar. */
  upcoming: { month: string; amount: number }[];
  discounts: Map<string, { kind: "percent" | "fixed"; value: number; reason: string | null; fromMonth: string }>;
};

export async function getGroupFeeInfo(groupId: string, currentMonth: string): Promise<GroupFeeInfo> {
  const supabase = await createClient();
  const [fees, discounts] = await Promise.all([
    supabase.from("group_fees").select("effective_month, amount").eq("group_id", groupId).order("effective_month"),
    supabase
      .from("student_discounts")
      .select("student_id, effective_month, kind, value, reason")
      .eq("group_id", groupId)
      .order("effective_month"),
  ]);
  if (fees.error) throw new Error(fees.error.message);
  if (discounts.error) throw new Error(discounts.error.message);
  const cur = `${currentMonth}-01`;
  const past = fees.data.filter((f) => f.effective_month <= cur);
  // Har oʻquvchi uchun: joriy oyda amal qiladigan chegirma, boʻlmasa — eng yaqin kelgusidagisi
  const byStudent = new Map<string, typeof discounts.data>();
  for (const d of discounts.data) byStudent.set(d.student_id, [...(byStudent.get(d.student_id) ?? []), d]);
  const map: GroupFeeInfo["discounts"] = new Map();
  for (const [studentId, rows] of byStudent) {
    const active = rows.filter((r) => r.effective_month <= cur).at(-1);
    const next = rows.find((r) => r.effective_month > cur);
    const pick = active && active.value > 0 ? active : !active || active.value === 0 ? next : undefined;
    const kind = pick ? discountKind(pick.kind) : null;
    if (pick && kind && pick.value > 0) {
      map.set(studentId, { kind, value: pick.value, reason: pick.reason, fromMonth: month(pick.effective_month) });
    }
  }
  return {
    current: past.length > 0 ? past[past.length - 1].amount : null,
    upcoming: fees.data.filter((f) => f.effective_month > cur).map((f) => ({ month: month(f.effective_month), amount: f.amount })),
    discounts: map,
  };
}

// ---------------------------------------------------------------------
// Toʻlov qabul qilish formasi: guruhlar va ularning oʻquvchilari (chiqib ketganlar ham)
// ---------------------------------------------------------------------
export type PayerGroup = {
  id: string;
  name: string;
  students: { id: string; fullName: string; username: string; member: boolean }[];
};

export async function getPayerOptions(): Promise<PayerGroup[]> {
  const supabase = await createClient();
  const [groups, periods] = await Promise.all([
    supabase.from("groups").select("id, name").order("name"),
    supabase
      .from("group_member_periods")
      .select("group_id, student_id, ended_on, student:profiles!group_member_periods_student_id_fkey(full_name, username)"),
  ]);
  if (groups.error) throw new Error(groups.error.message);
  if (periods.error) throw new Error(periods.error.message);
  const byGroup = new Map<string, Map<string, PayerGroup["students"][number]>>();
  for (const p of periods.data) {
    if (!p.student) continue;
    const students = byGroup.get(p.group_id) ?? new Map();
    const existing = students.get(p.student_id);
    students.set(p.student_id, {
      id: p.student_id,
      fullName: p.student.full_name,
      username: p.student.username,
      member: (existing?.member ?? false) || p.ended_on === null,
    });
    byGroup.set(p.group_id, students);
  }
  return groups.data.map((g) => ({
    id: g.id,
    name: g.name,
    students: [...(byGroup.get(g.id)?.values() ?? [])].sort(
      (a, b) => Number(b.member) - Number(a.member) || a.fullName.localeCompare(b.fullName),
    ),
  }));
}
