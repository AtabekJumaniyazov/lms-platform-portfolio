import { StaffTodayPage } from "@/components/reports/staff-today";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.staffToday.title }));

export default async function TodayRoute({ searchParams }: PageProps<"/teacher/today">) {
  await requireRole("teacher");
  const q = await searchParams;
  return (
    <StaffTodayPage
      base="/teacher/today"
      groupParam={typeof q.group === "string" ? q.group : ""}
      dateParam={typeof q.date === "string" ? q.date : ""}
    />
  );
}
