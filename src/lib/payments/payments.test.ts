import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { auditChanges, formatAuditChange } from "@/lib/audit-format";
import { dbErrorMessage } from "@/lib/db-errors";
import { adjustmentSchema, discountSchema, feeSchema, paymentSchema } from "@/lib/validation/payments";
import { chargeStatus, formatMoney, parseMoney, sharePercent } from "./money";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, refresh() {} }), usePathname: () => "/admin/payments" }));
vi.mock("@/lib/payments/actions", () => ({
  recordPaymentAction: vi.fn(),
  voidPaymentAction: vi.fn(),
  setGroupFeeAction: vi.fn(),
  setDiscountAction: vi.fn(),
  setAdjustmentAction: vi.fn(),
  removeAdjustmentAction: vi.fn(),
}));

const ID = "0b1c2d3e-4f50-4617-8899-aabbccddeeff";
const ID2 = "1b1c2d3e-4f50-4617-8899-aabbccddeeff";
const nbsp = (text: string) => text.replace(/[  ]/g, " ");

describe("pul summalari", () => {
  it("yozuvdan songa", () => {
    expect(parseMoney("1 250 000")).toBe(1250000);
    expect(parseMoney("1,250,000")).toBe(1250000);
    expect(parseMoney("500000")).toBe(500000);
    expect(parseMoney("12a")).toBeNull();
    expect(parseMoney("")).toBeNull();
    expect(parseMoney("-5")).toBeNull();
  });

  it("formatlash (oʻzbekcha)", () => {
    expect(nbsp(formatMoney(1250000))).toBe("1 250 000 soʻm");
  });

  it("oylik hisob holati", () => {
    const base = { month: "2026-12", currentMonth: "2026-12" };
    expect(chargeStatus({ ...base, amount: 500000, paid: 500000 })).toBe("paid");
    expect(chargeStatus({ ...base, amount: 500000, paid: 100000 })).toBe("partial");
    expect(chargeStatus({ ...base, amount: 500000, paid: 0 })).toBe("unpaid");
    expect(chargeStatus({ amount: 500000, paid: 0, month: "2027-01", currentMonth: "2026-12" })).toBe("upcoming");
    expect(chargeStatus({ amount: 500000, paid: 500000, month: "2027-01", currentMonth: "2026-12" })).toBe("paid");
    expect(sharePercent(1)).toBeNull();
    expect(sharePercent(0.4667)).toBe(47);
  });
});

describe("toʻlov formalari", () => {
  it("toʻlov: summa, sana, usul", () => {
    const ok = paymentSchema.parse({ studentId: ID, groupId: ID2, amount: "1 000 000", paidOn: "2026-12-12", method: "card", note: " " });
    expect(ok).toEqual({ studentId: ID, groupId: ID2, amount: 1000000, paidOn: "2026-12-12", method: "card", note: undefined });
    const bad = paymentSchema.safeParse({ studentId: "", groupId: ID2, amount: "0", paidOn: "2026-02-30", method: "cash" });
    expect(new Set(bad.error?.issues.map((i) => String(i.path[0])))).toEqual(new Set(["studentId", "amount", "paidOn"]));
  });

  it("narx, chegirma va tuzatish", () => {
    expect(feeSchema.parse({ groupId: ID, amount: "0", fromMonth: "2026-12" }).amount).toBe(0);
    expect(feeSchema.safeParse({ groupId: ID, amount: "100 000 001", fromMonth: "2026-12" }).success).toBe(false);
    expect(discountSchema.safeParse({ groupId: ID, studentId: ID2, kind: "percent", value: "101", fromMonth: "2026-12" }).success).toBe(false);
    expect(discountSchema.parse({ groupId: ID, studentId: ID2, kind: "fixed", value: "50 000", fromMonth: "2026-12" }).value).toBe(50000);
    expect(adjustmentSchema.safeParse({ groupId: ID, studentId: ID2, month: "2026-11", amount: "100000", reason: "  " }).success).toBe(false);
  });
});

describe("xato va audit", () => {
  it("bazadagi xatolar", () => {
    expect(dbErrorMessage({ code: "P0001", message: "LMS:payment_voided" })).toBe("Toʻlov allaqachon bekor qilingan.");
    expect(dbErrorMessage({ code: "23503", message: 'update or delete on table "groups" violates foreign key constraint "payments_group_id_fkey"' })).toBe(
      "Toʻlovlar bor — oʻchirib boʻlmaydi.",
    );
  });

  it("toʻlov va narx yozuvlari oʻqiladigan koʻrinishda", () => {
    const pay = auditChanges("payments.insert", { title: "Ali — Python-1", number: 12, amount: 500000, paid_on: "2026-12-12", method: "cash" })
      .map(formatAuditChange)
      .map(nbsp);
    expect(pay[0]).toBe("Kvitansiya №: 12");
    expect(pay[1]).toBe("Summa: 500 000 soʻm");
    expect(pay[3]).toBe("Usul: Naqd");
    const fee = auditChanges("group_fees.set", { title: "Python-1", old_amount: null, amount: 600000, effective_month: "2026-12-01" })
      .map(formatAuditChange)
      .map(nbsp);
    expect(fee).toEqual(["Summa: 600 000 soʻm", "Qaysi oydan: Dekabr, 2026"]);
  });
});

describe("toʻlov oynalari chiziladi", () => {
  it("tugmalar va holat belgilari", async () => {
    const dialogs = await import("@/components/payments/payment-dialogs");
    const groups = [{ id: ID, name: "Python-1", students: [{ id: ID2, fullName: "Ali", username: "ali", member: true }] }];
    const html = [
      renderToString(h(dialogs.RecordPaymentButton, { groups, today: "2026-12-12" })),
      renderToString(h(dialogs.VoidPaymentButton, { payment: { id: ID, number: 7, amount: 500000 } })),
      renderToString(h(dialogs.SetFeeButton, { groupId: ID, current: 500000, currentMonth: "2026-12" })),
      renderToString(
        h(dialogs.DiscountButton, {
          currentMonth: "2026-12",
          target: { groupId: ID, groupName: "Python-1", studentId: ID2, studentName: "Ali", current: null },
        }),
      ),
      renderToString(
        h(dialogs.AdjustChargeButton, {
          target: {
            groupId: ID,
            groupName: "Python-1",
            studentId: ID2,
            studentName: "Ali",
            month: "2026-11",
            computed: 250000,
            amount: 100000,
            adjusted: true,
            reason: "kelishilgan",
          },
        }),
      ),
    ].join("\n");
    expect(html).toContain("Toʻlov qabul qilish");
    expect(html).toContain("Bekor qilish");
    expect(html).toContain("Narxni oʻzgartirish");
    expect(html).toContain("Chegirma");
  });
});
