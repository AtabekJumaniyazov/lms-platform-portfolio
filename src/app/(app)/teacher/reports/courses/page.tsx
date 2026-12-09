import { CourseReportPage } from "@/components/reports/report-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: `${m.reports.tabs.courses} · ${m.reports.title}` }));

export default async function TeacherCourseReportRoute({ searchParams }: PageProps<"/teacher/reports/courses">) {
  const user = await requireRole("teacher");
  return <CourseReportPage user={user} basePath="/teacher/reports" params={await searchParams} />;
}
