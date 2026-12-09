import { CourseReportPage } from "@/components/reports/report-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: `${m.reports.tabs.courses} · ${m.reports.title}` }));

export default async function AdminCourseReportRoute({ searchParams }: PageProps<"/admin/reports/courses">) {
  const user = await requireRole("admin");
  return <CourseReportPage user={user} basePath="/admin/reports" params={await searchParams} />;
}
