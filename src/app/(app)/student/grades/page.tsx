import { StudentGradesPage } from "@/components/assignments/student-pages";
import { requireRole } from "@/lib/auth/session";
import { requestTime } from "@/lib/request";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.grades.title }));

export default async function StudentGradesRoute() {
  await requireRole("student");
  return <StudentGradesPage now={await requestTime()} />;
}
