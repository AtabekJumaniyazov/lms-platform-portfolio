import Link from "next/link";
import { CheckCircle2Icon, ChevronLeftIcon, InfoIcon } from "lucide-react";
import { LessonAssignments } from "@/components/assignments/lesson-assignments";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { LessonAssignmentItem } from "@/lib/data/assignments";
import {
  flattenLessons,
  type LessonDetail,
  type LessonProgress,
  type Material,
  type OutlineModule,
} from "@/lib/data/courses";
import { format } from "@/lib/utils";
import { m } from "@/i18n";
import { CourseContents, LessonPager, MaterialsList } from "./course-views";
import { CompleteLessonButton, LessonPlayer, MarkLessonViewed } from "./lesson-player";
import { Markdown } from "./markdown";

const l = m.lesson;

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
      <Link href={href}>
        <ChevronLeftIcon /> {label}
      </Link>
    </Button>
  );
}

export function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">
      <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden /> <span>{children}</span>
    </p>
  );
}

/**
 * Darsni oʻqish koʻrinishi: video, matn, materiallar, oldingi/keyingi dars va mundarija.
 * mode="student" — progress yoziladi; mode="preview" — oʻqituvchi/admin uchun oldindan koʻrish.
 */
export function LessonReader({
  lesson,
  materials,
  videoUrl,
  outline,
  lessonHref,
  mode,
  progress,
  completeRatio,
  back,
  notice,
  assignments,
}: {
  lesson: LessonDetail;
  materials: Material[];
  videoUrl: string | null;
  outline: OutlineModule[];
  /** Darslar havolasi asosi: `${lessonHref}/${lessonId}` */
  lessonHref: string;
  mode: "student" | "preview";
  progress?: Map<string, LessonProgress>;
  completeRatio: number;
  back: { href: string; label: string };
  notice?: React.ReactNode;
  /** Dars topshiriqlari; now — muddat holatini hisoblash uchun server vaqti. */
  assignments?: { items: LessonAssignmentItem[]; now: number };
}) {
  const own = progress?.get(lesson.id);
  const completed = own?.completed ?? false;
  const track = mode === "student";
  const hasVideo = lesson.videoProvider !== "none";

  return (
    <div className="space-y-5">
      <BackLink href={back.href} label={back.label} />
      {notice}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_20rem]">
        <article className="min-w-0 space-y-6">
          <header className="space-y-1">
            <p className="text-sm text-muted-foreground">
              {lesson.moduleTitle} · {lesson.topicTitle}
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-balance">{lesson.title}</h1>
          </header>

          {hasVideo ? (
            <LessonPlayer
              lessonId={lesson.id}
              provider={lesson.videoProvider === "upload" ? "upload" : "youtube"}
              youtubeId={lesson.youtubeVideoId}
              videoUrl={videoUrl}
              startAt={own && !own.completed ? own.position : 0}
              track={track}
              completed={completed}
            />
          ) : null}

          {track ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3">
              {hasVideo ? (
                completed ? (
                  <p className="flex items-center gap-2 text-sm font-medium text-success">
                    <CheckCircle2Icon className="size-5" aria-hidden /> {l.completed}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {format(l.autoComplete, { percent: Math.round(completeRatio * 100) })}
                  </p>
                )
              ) : (
                <CompleteLessonButton
                  lessonId={lesson.id}
                  completed={completed}
                  minReadMinutes={lesson.minReadMinutes}
                  firstViewedAt={own?.firstViewedAt ?? null}
                />
              )}
            </div>
          ) : null}

          {lesson.body?.trim() ? <Markdown>{lesson.body}</Markdown> : null}
          <MaterialsList materials={materials} />
          {assignments ? <LessonAssignments items={assignments.items} mode={mode} now={assignments.now} /> : null}
          <LessonPager lessons={flattenLessons(outline)} currentId={lesson.id} lessonHref={lessonHref} />
        </article>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          <Card className="gap-3 py-4">
            <CardHeader>
              <CardTitle className="text-sm">{l.courseContents}</CardTitle>
            </CardHeader>
            <CardContent className="max-h-[70dvh] overflow-y-auto">
              <CourseContents
                outline={outline}
                lessonHref={lessonHref}
                progress={progress}
                currentLessonId={lesson.id}
                compact
              />
            </CardContent>
          </Card>
        </aside>
      </div>
      {track ? <MarkLessonViewed lessonId={lesson.id} /> : null}
    </div>
  );
}
