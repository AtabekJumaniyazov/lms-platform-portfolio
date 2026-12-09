import { GradebookPage } from "@/components/assignments/review-pages";
import { requireRole } from "@/lib/auth/session";
import { uuidParam } from "@/lib/data/filters";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.gradebook.title }));

export default async function GradebookRoute({ searchParams }: PageProps<"/teacher/gradebook">) {
  const user = await requireRole("teacher");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.slice(0, 80) : "";
  return (
    <GradebookPage
      user={user}
      courseId={uuidParam(params, "course")}
      groupId={uuidParam(params, "group")}
      q={q}
      reviewPath="/teacher/submissions"
    />
  );
}
