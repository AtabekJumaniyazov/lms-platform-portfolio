import Link from "next/link";
import {
  BookOpenIcon,
  CheckCircle2Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleIcon,
  FileIcon,
  LinkIcon,
  PaperclipIcon,
  PlayCircleIcon,
} from "lucide-react";
import { EmptyState, formatDate } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { formatBytes } from "@/lib/courses/files";
import type {
  CourseSummary,
  LessonProgress,
  Material,
  OutlineLesson,
  OutlineModule,
  StudentCourse,
} from "@/lib/data/courses";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { CourseStatusBadge, ProgressBar } from "./course-badges";

const c = m.courses;

// ---------------------------------------------------------------------
// Admin / oʻqituvchi: kurslar kartochkalari
// ---------------------------------------------------------------------
export function CourseGrid({
  courses,
  basePath,
  emptyText,
  showAccess = false,
}: {
  courses: CourseSummary[];
  basePath: string;
  emptyText: string;
  /** Oʻqituvchi uchun: "Tahrirlaysiz" / "Faqat koʻrish" belgisi. */
  showAccess?: boolean;
}) {
  if (courses.length === 0) {
    return (
      <Card>
        <EmptyState icon={BookOpenIcon} text={emptyText} />
      </Card>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {courses.map((course) => (
        <Card key={course.id} className="relative gap-3 transition-colors hover:border-primary/40">
          <CardHeader className="gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <CourseStatusBadge status={course.status} />
              {showAccess ? (
                <Badge variant={course.canEdit ? "default" : "secondary"}>{course.canEdit ? c.canEdit : c.viewOnly}</Badge>
              ) : null}
            </div>
            <CardTitle className="text-base leading-snug">
              <Link href={`${basePath}/${course.id}`} className="after:absolute after:inset-0 hover:underline">
                {course.title}
              </Link>
            </CardTitle>
            {course.description ? (
              <CardDescription className="line-clamp-2">{course.description}</CardDescription>
            ) : null}
          </CardHeader>
          <CardContent className="mt-auto space-y-2 text-sm">
            <p className="text-muted-foreground">
              {format(c.modulesCount, { count: course.counts.modules })} ·{" "}
              {format(c.publishedOf, { published: course.counts.publishedLessons, total: course.counts.lessons })}
            </p>
            <p className="truncate" title={course.teachers.map((t) => t.fullName).join(", ")}>
              <span className="text-muted-foreground">{c.teachers}: </span>
              {course.teachers.length > 0 ? course.teachers.map((t) => t.fullName).join(", ") : c.noTeachers}
            </p>
            {course.groups.length > 0 || course.hiddenGroups > 0 ? (
              <div className="flex flex-wrap gap-1">
                {course.groups.slice(0, 4).map((group) => (
                  <Badge key={group.id} variant="secondary">
                    {group.name}
                  </Badge>
                ))}
                {course.groups.length + course.hiddenGroups > 4 ? (
                  <Badge variant="outline">
                    {format(c.otherGroups, { count: course.groups.length + course.hiddenGroups - 4 })}
                  </Badge>
                ) : null}
              </div>
            ) : (
              <p className="text-muted-foreground">{c.noGroups}</p>
            )}
          </CardContent>
          <CardFooter className="text-xs text-muted-foreground">
            {c.updated}: {formatDate(course.updatedAt)}
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------
// Oʻquvchi: kurs kartochkasi (progress va davom ettirish)
// ---------------------------------------------------------------------
export function StudentCourseCard({ course }: { course: StudentCourse }) {
  const started = course.lastViewedAt !== null || course.completed > 0;
  const finished = course.total > 0 && course.completed >= course.total;
  const href = course.nextLessonId
    ? `/student/courses/${course.id}/lessons/${course.nextLessonId}`
    : `/student/courses/${course.id}`;
  return (
    <Card className="gap-4">
      <CardHeader className="gap-2">
        <CardTitle className="text-base leading-snug">
          <Link href={`/student/courses/${course.id}`} className="hover:underline">
            {course.title}
          </Link>
        </CardTitle>
        {course.description ? <CardDescription className="line-clamp-2">{course.description}</CardDescription> : null}
        {course.teachers.length > 0 ? (
          <p className="truncate text-sm text-muted-foreground">{course.teachers.map((t) => t.fullName).join(", ")}</p>
        ) : null}
      </CardHeader>
      <CardContent className="mt-auto space-y-2">
        {course.total > 0 ? (
          <>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">{format(c.progress, { done: course.completed, total: course.total })}</span>
              {finished ? <Badge variant="success">{c.completed}</Badge> : null}
            </div>
            <ProgressBar done={course.completed} total={course.total} label={course.title} />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{c.noLessonsYet}</p>
        )}
      </CardContent>
      <CardFooter>
        <Button asChild variant={finished ? "outline" : "default"} size="sm" className="w-full sm:w-auto">
          <Link href={finished ? `/student/courses/${course.id}` : href}>
            {finished ? c.review : started ? c.continue : c.start} <ChevronRightIcon />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}

// ---------------------------------------------------------------------
// Mundarija (oʻquvchi va oldindan koʻrish): progress belgilari bilan
// ---------------------------------------------------------------------
function LessonIcon({ lesson, progress, current }: { lesson: OutlineLesson; progress?: LessonProgress; current: boolean }) {
  if (progress?.completed) return <CheckCircle2Icon className="size-4 shrink-0 text-success" aria-label={c.completed} />;
  if (current) return <PlayCircleIcon className="size-4 shrink-0 text-primary" aria-hidden />;
  if (lesson.videoProvider !== "none") return <PlayCircleIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />;
  return <CircleIcon className="size-4 shrink-0 text-muted-foreground/60" aria-hidden />;
}

export function CourseContents({
  outline,
  lessonHref,
  progress,
  currentLessonId,
  compact = false,
}: {
  outline: OutlineModule[];
  /** Dars havolasi uchun asos: `${lessonHref}/${lessonId}` */
  lessonHref: string;
  progress?: Map<string, LessonProgress>;
  currentLessonId?: string;
  compact?: boolean;
}) {
  if (outline.length === 0) return <EmptyState icon={BookOpenIcon} text={c.noLessonsYet} className="py-6" />;
  return (
    <ol className={cn("space-y-5", compact && "space-y-4")}>
      {outline.map((mod, mi) => (
        <li key={mod.id}>
          <p className={cn("font-semibold", compact ? "text-sm" : "text-base")}>
            <span className="text-muted-foreground tabular-nums">{mi + 1}.</span> {mod.title}
          </p>
          {!compact && mod.description ? (
            <p className="mt-0.5 text-sm whitespace-pre-line text-muted-foreground">{mod.description}</p>
          ) : null}
          <ol className="mt-2 space-y-3">
            {mod.topics.map((topic, ti) => (
              <li key={topic.id}>
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  {mi + 1}.{ti + 1}. {topic.title}
                </p>
                <ul className="mt-1">
                  {topic.lessons.map((lesson) => {
                    const current = lesson.id === currentLessonId;
                    return (
                      <li key={lesson.id}>
                        <Link
                          href={`${lessonHref}/${lesson.id}`}
                          aria-current={current ? "page" : undefined}
                          className={cn(
                            "flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-muted",
                            current && "bg-primary/10 font-medium text-primary hover:bg-primary/10",
                          )}
                        >
                          <LessonIcon lesson={lesson} progress={progress?.get(lesson.id)} current={current} />
                          <span className="min-w-0 flex-1 truncate">{lesson.title}</span>
                          {!lesson.isPublished ? (
                            <Badge variant="outline" className="shrink-0">
                              {c.status.draft}
                            </Badge>
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ol>
  );
}

// ---------------------------------------------------------------------
// Dars materiallari (faqat oʻqish)
// ---------------------------------------------------------------------
export function MaterialsList({ materials }: { materials: Material[] }) {
  if (materials.length === 0) return null;
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <PaperclipIcon className="size-4 text-muted-foreground" aria-hidden /> {m.lesson.materials}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y rounded-lg border">
          {materials.map((material) => {
            const isFile = material.kind === "file";
            return (
              <li key={material.id}>
                <a
                  href={isFile ? `/materials/${material.id}` : (material.url ?? "#")}
                  target={isFile ? undefined : "_blank"}
                  rel={isFile ? undefined : "noopener noreferrer"}
                  className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-muted/50"
                >
                  {isFile ? (
                    <FileIcon className="size-4 shrink-0 text-primary" aria-hidden />
                  ) : (
                    <LinkIcon className="size-4 shrink-0 text-primary" aria-hidden />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{material.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {isFile
                        ? [material.fileName, material.sizeBytes ? formatBytes(material.sizeBytes) : null]
                            .filter(Boolean)
                            .join(" · ")
                        : material.url}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-medium text-primary">
                    {isFile ? m.lesson.download : m.lesson.openLink}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------
// Oldingi / keyingi dars
// ---------------------------------------------------------------------
export function LessonPager({
  lessons,
  currentId,
  lessonHref,
}: {
  lessons: OutlineLesson[];
  currentId: string;
  lessonHref: string;
}) {
  const index = lessons.findIndex((lesson) => lesson.id === currentId);
  if (index === -1) return null;
  const prev = lessons[index - 1];
  const next = lessons[index + 1];
  return (
    <nav className="flex items-stretch justify-between gap-3 border-t pt-4" aria-label={m.lesson.courseContents}>
      {prev ? (
        <Button asChild variant="outline" className="h-auto max-w-[48%] justify-start py-2">
          <Link href={`${lessonHref}/${prev.id}`}>
            <ChevronLeftIcon />
            <span className="min-w-0 text-left">
              <span className="block text-xs text-muted-foreground">{m.lesson.previous}</span>
              <span className="block truncate">{prev.title}</span>
            </span>
          </Link>
        </Button>
      ) : (
        <span />
      )}
      <span className="self-center text-xs text-muted-foreground tabular-nums">
        {format(m.lesson.position, { index: index + 1, total: lessons.length })}
      </span>
      {next ? (
        <Button asChild variant="outline" className="h-auto max-w-[48%] justify-end py-2">
          <Link href={`${lessonHref}/${next.id}`}>
            <span className="min-w-0 text-right">
              <span className="block text-xs text-muted-foreground">{m.lesson.next}</span>
              <span className="block truncate">{next.title}</span>
            </span>
            <ChevronRightIcon />
          </Link>
        </Button>
      ) : (
        <span />
      )}
    </nav>
  );
}
