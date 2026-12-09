import type { NextRequest } from "next/server";
import { getGroupOptions } from "@/lib/data/groups";
import { parseReportFilters } from "@/lib/data/report-filters";
import { getGroupReport } from "@/lib/data/reports";
import { exportUser, fileName, notFoundResponse, xlsxResponse } from "@/lib/exports/respond";
import { searchParamsOf } from "@/lib/exports/params";
import { groupReportSheet } from "@/lib/exports/sheets";
import { m } from "@/i18n";

export async function GET(request: NextRequest) {
  const user = await exportUser("admin", "teacher");
  if (user instanceof Response) return user;
  const filters = parseReportFilters(searchParamsOf(request));
  const groups = await getGroupOptions();
  const group = groups.find((g) => g.id === filters.group) ?? groups[0];
  if (!group) return notFoundResponse();

  const now = Date.now();
  let report = await getGroupReport(group.id, filters.course || null, now);
  if (report && filters.course && !report.courses.some((c) => c.id === filters.course)) {
    report = await getGroupReport(group.id, null, now);
  }
  if (!report) return notFoundResponse();
  const q = filters.q.toLocaleLowerCase("uz");
  const students = report.students.filter(
    (s) => !q || s.fullName.toLocaleLowerCase("uz").includes(q) || s.username.toLocaleLowerCase("uz").includes(q),
  );
  const course = report.courses.find((c) => c.id === filters.course);
  return xlsxResponse(
    [groupReportSheet(report, students)],
    fileName(m.exports.files.groupReport, report.group.name, course?.title ?? ""),
    report.group.name,
  );
}
