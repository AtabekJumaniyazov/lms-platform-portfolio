import { StaffSchedulePage } from "@/components/schedule/schedule-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.schedule.title }));

export default async function TeacherScheduleRoute({ searchParams }: PageProps<"/teacher/schedule">) {
  const user = await requireRole("teacher");
  return <StaffSchedulePage user={user} params={await searchParams} />;
}
