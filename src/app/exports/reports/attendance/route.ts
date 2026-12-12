import type { NextRequest } from "next/server";
import { getGroupOptions } from "@/lib/data/groups";
import { parseReportFilters } from "@/lib/data/report-filters";
import { getAttendanceJournal } from "@/lib/data/schedule";
import { exportUser, fileName, notFoundResponse, xlsxResponse } from "@/lib/exports/respond";
import { searchParamsOf } from "@/lib/exports/params";
import { attendanceJournalSheet } from "@/lib/exports/sheets";
import { monthParamOr, monthRange, tashkentToday } from "@/lib/schedule/dates";
import { journalRows } from "@/lib/schedule/journal";
import { m } from "@/i18n";

/** Davomat jurnali (guruh × oy) — sahifadagi bilan bir xil maʼlumot (sessiya + RLS). */
export async function GET(request: NextRequest) {
  const user = await exportUser("admin", "teacher");
  if (user instanceof Response) return user;
  const params = searchParamsOf(request);
  const filters = parseReportFilters(params);
  const groups = await getGroupOptions();
  const group = groups.find((g) => g.id === filters.group) ?? groups[0];
  if (!group) return notFoundResponse();

  const month = monthParamOr(params.month, tashkentToday(Date.now()));
  const { from, to } = monthRange(month);
  const journal = await getAttendanceJournal(group.id, from, to);
  if (!journal) return notFoundResponse();
  return xlsxResponse(
    [attendanceJournalSheet(journal, journalRows(journal))],
    fileName(m.exports.files.attendance, journal.group.name, month),
    journal.group.name,
  );
}
