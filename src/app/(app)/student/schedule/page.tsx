import { StudentSchedulePage } from "@/components/schedule/schedule-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.schedule.title }));

export default async function StudentScheduleRoute({ searchParams }: PageProps<"/student/schedule">) {
  const user = await requireRole("student");
  return <StudentSchedulePage user={user} params={await searchParams} />;
}
