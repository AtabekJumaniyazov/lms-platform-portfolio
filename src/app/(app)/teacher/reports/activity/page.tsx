import { ActivityReportPage } from "@/components/reports/report-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: `${m.reports.tabs.activity} · ${m.reports.title}` }));

export default async function TeacherActivityReportRoute({ searchParams }: PageProps<"/teacher/reports/activity">) {
  const user = await requireRole("teacher");
  return <ActivityReportPage user={user} basePath="/teacher/reports" params={await searchParams} />;
}
