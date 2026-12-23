import { BookOpenIcon } from "lucide-react";
import { StudentCourseCard } from "@/components/courses/course-views";
import { EmptyState, PageHeader } from "@/components/page";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { listStudentCourses } from "@/lib/data/courses";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.nav.myCourses }));

export default async function StudentCoursesPage() {
  await requireRole("student");
  const courses = await listStudentCourses();
  const c = m.courses;

  return (
    <div className="space-y-6">
      <PageHeader title={m.nav.myCourses} description={c.studentSubtitle} />
      {courses.length === 0 ? (
        <Card>
          <EmptyState icon={BookOpenIcon} text={c.emptyStudent} />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {courses.map((course) => (
            <StudentCourseCard key={course.id} course={course} />
          ))}
        </div>
      )}
    </div>
  );
}
