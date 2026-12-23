import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRightIcon } from "lucide-react";
import { ProgressBar } from "@/components/courses/course-badges";
import { CourseContents } from "@/components/courses/course-views";
import { BackLink } from "@/components/courses/lesson-reader";
import { PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { flattenLessons, getCourse, getCourseOutline, getMyProgress, publishedOnly } from "@/lib/data/courses";
import { idSchema } from "@/lib/validation/users";
import { format } from "@/lib/utils";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.nav.myCourses }));

export default async function StudentCoursePage({ params }: PageProps<"/student/courses/[id]">) {
  const user = await requireRole("student");
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const course = await getCourse(id, user);
  if (!course) notFound();

  const [outline, progress] = await Promise.all([
    getCourseOutline(course.id).then(publishedOnly),
    getMyProgress(course.id, user.id),
  ]);
  const lessons = flattenLessons(outline);
  const completed = lessons.filter((lesson) => progress.get(lesson.id)?.completed).length;
  const next = lessons.find((lesson) => !progress.get(lesson.id)?.completed);
  const started = lessons.some((lesson) => progress.has(lesson.id));
  const c = m.courses;
  const lessonHref = `/student/courses/${course.id}/lessons`;

  return (
    <div className="space-y-6">
      <BackLink href="/student/courses" label={m.nav.myCourses} />
      <PageHeader
        title={course.title}
        description={course.teachers.length > 0 ? course.teachers.map((t) => t.fullName).join(", ") : undefined}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="order-2 lg:order-1">
          <CardHeader>
            <CardTitle>{m.outline.title}</CardTitle>
          </CardHeader>
          <CardContent>
            <CourseContents outline={outline} lessonHref={lessonHref} progress={progress} />
          </CardContent>
        </Card>

        <div className="order-1 space-y-4 lg:order-2">
          <Card className="gap-4">
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{format(c.progress, { done: completed, total: lessons.length })}</span>
                <span className="font-medium tabular-nums">
                  {lessons.length > 0 ? Math.round((completed / lessons.length) * 100) : 0}%
                </span>
              </div>
              <ProgressBar done={completed} total={lessons.length} label={course.title} />
              {lessons.length > 0 ? (
                <Button asChild className="w-full">
                  <Link href={`${lessonHref}/${(next ?? lessons[0]).id}`}>
                    {next ? (started ? c.continue : c.start) : c.review} <ChevronRightIcon />
                  </Link>
                </Button>
              ) : (
                <p className="text-sm text-muted-foreground">{c.noLessonsYet}</p>
              )}
            </CardContent>
          </Card>
          {course.description ? (
            <Card className="gap-3 py-4">
              <CardContent className="text-sm whitespace-pre-line text-muted-foreground">{course.description}</CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
