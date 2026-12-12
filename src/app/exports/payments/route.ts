import type { NextRequest } from "next/server";
import { uuidParam } from "@/lib/data/filters";
import { getGroupOptions } from "@/lib/data/groups";
import { getDebtors, getPaymentList, getTuitionMonth } from "@/lib/data/payments";
import { exportUser, fileName, xlsxResponse } from "@/lib/exports/respond";
import { searchParamsOf } from "@/lib/exports/params";
import { debtorsSheet, paymentsSheet, tuitionMonthSheet } from "@/lib/exports/sheets";
import { monthParamOr, monthRange, tashkentToday } from "@/lib/schedule/dates";
import { m } from "@/i18n";

/** Toʻlovlar eksporti (faqat admin): oylik hisob, qarzdorlar yoki toʻlovlar jurnali. */
export async function GET(request: NextRequest) {
  const user = await exportUser("admin");
  if (user instanceof Response) return user;
  const params = searchParamsOf(request);
  const groups = await getGroupOptions();
  const groupParam = uuidParam(params, "group");
  const group = groups.find((g) => g.id === groupParam) ?? null;
  const month = monthParamOr(params.month, tashkentToday(Date.now()));
  const files = m.exports.files;

  switch (params.view) {
    case "debtors": {
      const debtors = await getDebtors(group?.id ?? null);
      return xlsxResponse([debtorsSheet(debtors.rows)], fileName(files.debtors, group?.name ?? ""), m.exports.sheets.debtors);
    }
    case "journal": {
      const { from, to } = monthRange(month);
      const rows = await getPaymentList(from, to, group?.id ?? null);
      return xlsxResponse([paymentsSheet(rows)], fileName(files.paymentJournal, group?.name ?? "", month), m.exports.sheets.payments);
    }
    default: {
      const data = await getTuitionMonth(month, group?.id ?? null);
      return xlsxResponse([tuitionMonthSheet(data)], fileName(files.payments, group?.name ?? "", month), m.exports.sheets.payments);
    }
  }
}
