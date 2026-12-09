import { LessonEditPage } from "@/components/courses/manage-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.lesson.editTitle }));

export default async function TeacherLessonPage({
  params,
  searchParams,
}: PageProps<"/teacher/courses/[id]/lessons/[lessonId]">) {
  const user = await requireRole("teacher");
  const [{ id, lessonId }, query] = await Promise.all([params, searchParams]);
  return (
    <LessonEditPage
      user={user}
      courseId={id}
      lessonId={lessonId}
      basePath="/teacher/courses"
      preview={query.view === "preview"}
    />
  );
}
