import { InboxPage } from "@/components/assignments/review-pages";
import { requireRole } from "@/lib/auth/session";
import { parseInboxFilters } from "@/lib/data/filters";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.review.title }));

export default async function SubmissionsRoute({ searchParams }: PageProps<"/teacher/submissions">) {
  const user = await requireRole("teacher");
  const filters = parseInboxFilters(await searchParams);
  return <InboxPage user={user} basePath="/teacher/submissions" filters={filters} />;
}
