import { CoursesListPage } from "@/components/courses/manage-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.courses.title }));

export default async function AdminCoursesPage() {
  const user = await requireRole("admin");
  return <CoursesListPage user={user} basePath="/admin/courses" />;
}
