import { StudentAssignmentsPage } from "@/components/assignments/student-pages";
import { requireRole } from "@/lib/auth/session";
import { requestTime } from "@/lib/request";
import { parseAssignmentView } from "@/lib/data/filters";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.submission.title }));

export default async function StudentAssignmentsRoute({ searchParams }: PageProps<"/student/assignments">) {
  await requireRole("student");
  const [params, now] = await Promise.all([searchParams, requestTime()]);
  const view = parseAssignmentView(params);
  return <StudentAssignmentsPage view={view} now={now} />;
}
