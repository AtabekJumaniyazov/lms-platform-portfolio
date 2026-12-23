import Link from "next/link";
import { notFound } from "next/navigation";
import { EyeIcon, PencilIcon, UsersIcon, UsersRoundIcon } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { AssignmentsEditor } from "@/components/assignments/assignments-editor";
import { PageHeader, formatDate } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { SessionUser } from "@/lib/auth/session";
import { requestTime } from "@/lib/request";
import { signedVideoUrl } from "@/lib/courses/storage";
import { getAssignmentStats, getLessonAssignments } from "@/lib/data/assignments";
import {
  getCourse,
  getCourseOutline,
  getLesson,
  getLessonMaterials,
  getTeacherOptions,
  getUploadLimits,
  listCourses,
} from "@/lib/data/courses";
import { getGroupOptions } from "@/lib/data/groups";
import { idSchema } from "@/lib/validation/users";
import { format } from "@/lib/utils";
import { m } from "@/i18n";
import { CourseStatusBadge, LessonStatusBadge } from "./course-badges";
import { AssignButton, CourseHeaderActions, CreateCourseButton, type CheckOption } from "./course-dialogs";
import { CourseOutline } from "./course-outline";
import { CourseGrid } from "./course-views";
import { DeleteLessonButton, LessonContentForm, LessonPublishButton, LessonVideoEditor } from "./lesson-editor";
import { MaterialsEditor } from "./lesson-materials";
import { LessonReader, Notice } from "./lesson-reader";

// Admin (/admin/courses) va oʻqituvchi (/teacher/courses) uchun umumiy sahifalar.
// Kim nimani koʻrishi va tahrirlashini RLS hal qiladi; bu yerda faqat koʻrinish.

const c = m.courses;

function mergeOptions(primary: CheckOption[], extra: CheckOption[]): CheckOption[] {
  const seen = new Set(primary.map((o) => o.id));
  return [...primary, ...extra.filter((o) => !seen.has(o.id))].sort((a, b) => a.label.localeCompare(b.label));
}

export async function CoursesListPage({ user, basePath }: { user: SessionUser; basePath: string }) {
  const isAdmin = user.role === "admin";
  const [courses, teachers, groups] = await Promise.all([
    listCourses(user),
    isAdmin ? getTeacherOptions(user.organizationId!) : Promise.resolve([]),
    isAdmin ? getGroupOptions() : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={c.title}
        description={isAdmin ? (user.organizationName ?? c.subtitle) : c.teacherSubtitle}
        actions={
          isAdmin ? (
            <CreateCourseButton
              teachers={teachers.map((t) => ({ id: t.id, label: t.fullName }))}
              groups={groups.map((g) => ({ id: g.id, label: g.name }))}
            />
          ) : undefined
        }
      />
      <CourseGrid
        courses={courses}
        basePath={basePath}
        emptyText={isAdmin ? c.empty : c.emptyTeacher}
        showAccess={!isAdmin}
      />
    </div>
  );
}

export async function CourseManagePage({
  user,
  courseId,
  basePath,
}: {
  user: SessionUser;
  courseId: string;
  /** Kurslar roʻyxati manzili, masalan /admin/courses */
  basePath: string;
}) {
  if (!idSchema.safeParse(courseId).success) notFound();
  const course = await getCourse(courseId, user);
  if (!course) notFound();
  const isAdmin = user.role === "admin";
  const coursePath = `${basePath}/${course.id}`;

  const [outline, teachers, groups] = await Promise.all([
    getCourseOutline(course.id),
    isAdmin ? getTeacherOptions(course.organizationId) : Promise.resolve([]),
    isAdmin ? getGroupOptions() : Promise.resolve([]),
  ]);
  const firstLesson = outline.flatMap((mod) => mod.topics.flatMap((t) => t.lessons))[0];

  return (
    <div className="space-y-6">
      <BackLink href={basePath} label={c.title} />
      <PageHeader
        title={course.title}
        description={course.description ?? undefined}
        actions={
          <>
            {firstLesson ? (
              <Button asChild variant="outline">
                <Link href={`${coursePath}/lessons/${firstLesson.id}?view=preview`}>
                  <EyeIcon /> {c.preview}
                </Link>
              </Button>
            ) : null}
            {course.canEdit ? (
              <CourseHeaderActions
                course={{ id: course.id, title: course.title, description: course.description, status: course.status }}
                publishedLessons={course.counts.publishedLessons}
                groupCount={course.groups.length + course.hiddenGroups}
                canDelete={isAdmin}
                listPath={basePath}
              />
            ) : null}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <CourseOutline courseId={course.id} modules={outline} canEdit={course.canEdit} basePath={coursePath} />
        </div>

        <div className="space-y-4">
          <Card className="gap-3 py-4">
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{m.users.status}</span>
                <CourseStatusBadge status={course.status} />
              </div>
              {course.publishedAt && course.status === "published" ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">{c.status.published}</span>
                  <span>{formatDate(course.publishedAt)}</span>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{m.nav.courses}</span>
                <span className="text-right">
                  {format(c.modulesCount, { count: course.counts.modules })} ·{" "}
                  {format(c.lessonsCount, { count: course.counts.lessons })}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {format(c.publishedOf, { published: course.counts.publishedLessons, total: course.counts.lessons })}
              </p>
              {!course.canEdit ? <Badge variant="secondary">{c.viewOnly}</Badge> : null}
            </CardContent>
          </Card>

          <Card className="gap-3 py-4">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <UsersIcon className="size-4 text-muted-foreground" aria-hidden /> {c.teachers}
              </CardTitle>
              {isAdmin ? (
                <AssignButton
                  courseId={course.id}
                  kind="teachers"
                  options={mergeOptions(
                    teachers.map((t) => ({ id: t.id, label: t.fullName })),
                    course.teachers.map((t) => ({ id: t.id, label: t.fullName })),
                  )}
                  selected={course.teachers.map((t) => t.id)}
                />
              ) : null}
            </CardHeader>
            <CardContent>
              {course.teachers.length === 0 ? (
                <p className="text-sm text-muted-foreground">{c.noTeachers}</p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {course.teachers.map((t) => (
                    <li key={t.id} className="truncate">
                      {t.fullName}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="gap-3 py-4">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <UsersRoundIcon className="size-4 text-muted-foreground" aria-hidden /> {c.groups}
              </CardTitle>
              {isAdmin ? (
                <AssignButton
                  courseId={course.id}
                  kind="groups"
                  options={mergeOptions(
                    groups.map((g) => ({ id: g.id, label: g.name })),
                    course.groups.map((g) => ({ id: g.id, label: g.name })),
                  )}
                  selected={course.groups.map((g) => g.id)}
                />
              ) : null}
            </CardHeader>
            <CardContent>
              {course.groups.length === 0 && course.hiddenGroups === 0 ? (
                <p className="text-sm text-muted-foreground">{c.noGroups}</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {course.groups.map((g) =>
                    isAdmin ? (
                      <Badge key={g.id} variant="secondary" asChild>
                        <Link href={`/admin/groups/${g.id}`}>{g.name}</Link>
                      </Badge>
                    ) : (
                      <Badge key={g.id} variant="secondary">
                        {g.name}
                      </Badge>
                    ),
                  )}
                  {course.hiddenGroups > 0 ? (
                    <Badge variant="outline">{format(c.otherGroups, { count: course.hiddenGroups })}</Badge>
                  ) : null}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export async function LessonEditPage({
  user,
  courseId,
  lessonId,
  basePath,
  preview,
}: {
  user: SessionUser;
  courseId: string;
  lessonId: string;
  basePath: string;
  preview: boolean;
}) {
  if (!idSchema.safeParse(courseId).success || !idSchema.safeParse(lessonId).success) notFound();
  const [course, lesson] = await Promise.all([getCourse(courseId, user), getLesson(lessonId)]);
  if (!course || !lesson || lesson.courseId !== course.id) notFound();

  const coursePath = `${basePath}/${course.id}`;
  const lessonPath = `${coursePath}/lessons/${lesson.id}`;
  const [materials, limits, videoUrl, assignments, now] = await Promise.all([
    getLessonMaterials(lesson.id),
    getUploadLimits(),
    lesson.videoProvider === "upload" && lesson.videoPath ? signedVideoUrl(lesson.videoPath) : Promise.resolve(null),
    getLessonAssignments(lesson.id),
    requestTime(),
  ]);

  // Tahrirlash huquqi boʻlmasa (guruhi orqali koʻradigan oʻqituvchi) — faqat koʻrish
  if (preview || !course.canEdit) {
    const outline = await getCourseOutline(course.id);
    return (
      <LessonReader
        lesson={lesson}
        materials={materials}
        videoUrl={videoUrl}
        outline={outline}
        lessonHref={`${coursePath}/lessons`}
        mode="preview"
        completeRatio={limits.videoCompleteRatio}
        back={{ href: coursePath, label: course.title }}
        assignments={{
          items: assignments.map((x) => ({
            id: x.id,
            title: x.title,
            dueAt: x.dueAt,
            maxScore: x.maxScore,
            isPublished: x.isPublished,
            status: null,
            score: null,
          })),
          now,
        }}
        notice={
          <Notice>
            {m.lesson.previewNote}
            {!lesson.isPublished ? ` ${m.lesson.notPublishedNote}` : ""}
            {course.canEdit ? (
              <>
                {" "}
                <Link href={lessonPath} className="font-medium text-primary hover:underline">
                  <PencilIcon className="mr-1 inline size-3.5" aria-hidden />
                  {m.lesson.editTitle}
                </Link>
              </>
            ) : null}
          </Notice>
        }
      />
    );
  }

  const stats = assignments.length > 0 ? await getAssignmentStats(course.id) : {};

  return (
    <div className="space-y-6">
      <BackLink href={coursePath} label={course.title} />
      <PageHeader
        title={lesson.title}
        description={`${lesson.moduleTitle} · ${lesson.topicTitle}`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`${lessonPath}?view=preview`}>
                <EyeIcon /> {c.preview}
              </Link>
            </Button>
            <LessonPublishButton lessonId={lesson.id} published={lesson.isPublished} />
            <DeleteLessonButton lessonId={lesson.id} title={lesson.title} coursePath={coursePath} />
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <LessonStatusBadge published={lesson.isPublished} />
        <span>{m.lesson.publishHint}</span>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-6">
          <LessonContentForm lesson={{ id: lesson.id, title: lesson.title, body: lesson.body }} />
          <AssignmentsEditor
            lessonId={lesson.id}
            lessonPublished={lesson.isPublished}
            assignments={assignments}
            stats={stats}
            limits={{ maxUploadMb: limits.maxUploadMb, allowedExtensions: limits.allowedExtensions }}
            reviewPath={basePath.replace(/\/courses$/, "/submissions")}
            quizPath={basePath.replace(/\/courses$/, "/quizzes")}
            now={now}
          />
        </div>
        <div className="space-y-6">
          <LessonVideoEditor
            lessonId={lesson.id}
            provider={lesson.videoProvider}
            youtubeId={lesson.youtubeVideoId}
            videoUrl={videoUrl}
            maxVideoMb={limits.maxVideoMb}
          />
          <MaterialsEditor
            lessonId={lesson.id}
            materials={materials}
            maxUploadMb={limits.maxUploadMb}
            allowedExtensions={limits.allowedExtensions}
          />
        </div>
      </div>
    </div>
  );
}
