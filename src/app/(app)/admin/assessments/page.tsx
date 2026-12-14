import { AssessmentJournalPage } from "@/components/assignments/assessment-journal";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.assess.journalTitle }));

export default async function AssessmentsRoute({ searchParams }: PageProps<"/admin/assessments">) {
  await requireRole("admin");
  const q = await searchParams;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  return (
    <AssessmentJournalPage
      base="/admin/assessments"
      reviewBase="/admin/submissions"
      courseParam={str(q.course)}
      quarterParam={str(q.quarter)}
      groupParam={str(q.group)}
    />
  );
}
