import type { NextRequest } from "next/server";
import { listCourses } from "@/lib/data/courses";
import { parseReportFilters } from "@/lib/data/report-filters";
import { getCourseReport } from "@/lib/data/reports";
import { exportUser, fileName, notFoundResponse, xlsxResponse } from "@/lib/exports/respond";
import { searchParamsOf } from "@/lib/exports/params";
import { courseReportSheets } from "@/lib/exports/sheets";
import { m } from "@/i18n";

export async function GET(request: NextRequest) {
  const user = await exportUser("admin", "teacher");
  if (user instanceof Response) return user;
  const filters = parseReportFilters(searchParamsOf(request));
  const courses = await listCourses(user);
  const course = courses.find((c) => c.id === filters.course) ?? courses[0];
  if (!course) return notFoundResponse();

  let report = await getCourseReport(course.id, filters.group || null);
  if (report && filters.group && !report.groups.some((g) => g.id === filters.group)) {
    report = await getCourseReport(course.id, null);
  }
  if (!report) return notFoundResponse();
  const group = report.groups.find((g) => g.id === filters.group);
  return xlsxResponse(
    courseReportSheets(report),
    fileName(m.exports.files.courseReport, report.course.title, group?.name ?? ""),
    report.course.title,
  );
}
