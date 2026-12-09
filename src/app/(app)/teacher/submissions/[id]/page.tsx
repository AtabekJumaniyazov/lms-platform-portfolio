import { ReviewPage } from "@/components/assignments/review-pages";
import { requireRole } from "@/lib/auth/session";
import { requestTime } from "@/lib/request";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.review.title }));

export default async function SubmissionReviewRoute({ params }: PageProps<"/teacher/submissions/[id]">) {
  await requireRole("teacher");
  const [{ id }, now] = await Promise.all([params, requestTime()]);
  return <ReviewPage basePath="/teacher/submissions" submissionId={id} now={now} />;
}
