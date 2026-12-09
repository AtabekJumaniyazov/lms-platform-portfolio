import { LessonEditPage } from "@/components/courses/manage-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.lesson.editTitle }));

export default async function AdminLessonPage({
  params,
  searchParams,
}: PageProps<"/admin/courses/[id]/lessons/[lessonId]">) {
  const user = await requireRole("admin");
  const [{ id, lessonId }, query] = await Promise.all([params, searchParams]);
  return (
    <LessonEditPage
      user={user}
      courseId={id}
      lessonId={lessonId}
      basePath="/admin/courses"
      preview={query.view === "preview"}
    />
  );
}
