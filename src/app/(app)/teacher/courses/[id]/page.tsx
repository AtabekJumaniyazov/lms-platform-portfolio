import { CourseManagePage } from "@/components/courses/manage-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.courses.title }));

export default async function TeacherCoursePage({ params }: PageProps<"/teacher/courses/[id]">) {
  const user = await requireRole("teacher");
  const { id } = await params;
  return <CourseManagePage user={user} courseId={id} basePath="/teacher/courses" />;
}
