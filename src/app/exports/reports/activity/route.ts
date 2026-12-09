import type { NextRequest } from "next/server";
import { listCourses } from "@/lib/data/courses";
import { getGroupOptions } from "@/lib/data/groups";
import { parseReportFilters } from "@/lib/data/report-filters";
import { getActivity } from "@/lib/data/reports";
import { exportUser, fileName, notFoundResponse, xlsxResponse } from "@/lib/exports/respond";
import { searchParamsOf } from "@/lib/exports/params";
import { activitySheet } from "@/lib/exports/sheets";
import { m } from "@/i18n";

export async function GET(request: NextRequest) {
  const user = await exportUser("admin", "teacher");
  if (user instanceof Response) return user;
  const filters = parseReportFilters(searchParamsOf(request));
  const [groups, courses] = await Promise.all([getGroupOptions(), listCourses(user)]);
  const group = groups.find((g) => g.id === filters.group);
  const course = courses.find((c) => c.id === filters.course);
  const activity = await getActivity({
    period: filters.period,
    now: Date.now(),
    groupId: group?.id ?? null,
    courseId: course?.id ?? null,
  });
  if (!activity) return notFoundResponse();
  return xlsxResponse(
    [activitySheet(activity)],
    fileName(m.exports.files.activity, group?.name ?? "", course?.title ?? "", `${activity.from}-${activity.to}`),
    m.reports.tabs.activity,
  );
}
