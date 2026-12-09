import { StudentAssignmentPage } from "@/components/assignments/student-pages";
import { requireRole } from "@/lib/auth/session";
import { requestTime } from "@/lib/request";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.submission.title }));

export default async function StudentAssignmentRoute({ params }: PageProps<"/student/assignments/[id]">) {
  const user = await requireRole("student");
  const [{ id }, now] = await Promise.all([params, requestTime()]);
  return <StudentAssignmentPage user={user} assignmentId={id} now={now} />;
}
