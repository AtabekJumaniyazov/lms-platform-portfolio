import { StudentAssessmentsPage } from "@/components/assignments/assessment-journal";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.assess.myTitle }));

export default async function MyAssessmentsRoute({ searchParams }: PageProps<"/student/assessments">) {
  const user = await requireRole("student");
  const q = await searchParams;
  return <StudentAssessmentsPage user={user} quarterParam={typeof q.quarter === "string" ? q.quarter : ""} />;
}
