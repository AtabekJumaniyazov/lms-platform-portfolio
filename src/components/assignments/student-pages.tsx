import Link from "next/link";
import { notFound } from "next/navigation";
import { AwardIcon, ChevronRightIcon, ClipboardListIcon, InfoIcon, LockIcon } from "lucide-react";
import { ProgressBar } from "@/components/courses/course-badges";
import { BackLink } from "@/components/courses/lesson-reader";
import { Markdown } from "@/components/courses/markdown";
import { EmptyState, PageHeader, formatDateTime } from "@/components/page";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { SessionUser } from "@/lib/auth/session";
import { formatScore, gradeTotal, isTodo, submitRule, type StudentStatus } from "@/lib/assignments/status";
import {
  getAssignment,
  getAssignmentTopic,
  getAttempts,
  getMyAssignments,
  type Attempt,
  type MyAssignment,
} from "@/lib/data/assignments";
import type { AssignmentView } from "@/lib/data/filters";
import { idSchema } from "@/lib/validation/users";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { DeadlineLabel, ScoreText, SubmissionStatusBadge } from "./assignment-badges";
import { StudentQuizSection } from "@/components/quizzes/quiz-pages";
import { AssessmentBadge, RubricView, TopicCard } from "./assessment";
import { AttemptAnswer, AttemptHistory, GradeBox } from "./attempts";
import { EditableSubmission, SubmissionForm, type SubmissionRules } from "./submission-form";

const a = m.assignments;
const s = m.submission;

function Notice({ icon: Icon = InfoIcon, children, tone = "muted" }: {
  icon?: typeof InfoIcon;
  children: React.ReactNode;
  tone?: "muted" | "warning" | "success";
}) {
  return (
    <p
      className={cn(
        "flex items-start gap-2 rounded-lg border px-4 py-3 text-sm",
        tone === "warning" && "border-warning/40 bg-warning/5",
        tone === "success" && "border-success/40 bg-success/5",
        tone === "muted" && "border-dashed text-muted-foreground",
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden /> <span>{children}</span>
    </p>
  );
}

// ---------------------------------------------------------------------
// Topshiriqlarim: roʻyxat va filtrlar
// ---------------------------------------------------------------------
function byDueDate(x: MyAssignment, y: MyAssignment): number {
  if (x.dueAt && y.dueAt) return x.dueAt.localeCompare(y.dueAt);
  if (x.dueAt) return -1;
  if (y.dueAt) return 1;
  return x.courseTitle.localeCompare(y.courseTitle);
}

export async function StudentAssignmentsPage({ view, now }: { view: AssignmentView; now: number }) {
  const all = await getMyAssignments();
  const todo = all.filter((x) => isTodo({ status: x.status, dueAt: x.dueAt, allowLate: x.allowLate, now }));
  const groups: Record<AssignmentView, MyAssignment[]> = {
    todo: [...todo].sort(byDueDate),
    submitted: all
      .filter((x) => x.status === "submitted")
      .sort((x, y) => (y.submittedAt ?? "").localeCompare(x.submittedAt ?? "")),
    graded: all
      .filter((x) => x.status === "graded")
      .sort((x, y) => (y.gradedAt ?? "").localeCompare(x.gradedAt ?? "")),
    all,
  };
  const rows = groups[view];
  const views: AssignmentView[] = ["todo", "submitted", "graded", "all"];

  return (
    <div className="space-y-6">
      <PageHeader title={s.title} description={s.subtitle} />
      <nav className="flex flex-wrap gap-2" aria-label={s.title}>
        {views.map((v) => (
          <Link
            key={v}
            href={v === "todo" ? "/student/assignments" : `/student/assignments?show=${v}`}
            aria-current={v === view ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors",
              v === view ? "border-primary bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted",
            )}
          >
            {s.filters[v]}
            <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground tabular-nums">{groups[v].length}</span>
          </Link>
        ))}
      </nav>

      <Card className="py-0">
        {rows.length === 0 ? (
          <EmptyState
            icon={ClipboardListIcon}
            text={all.length === 0 ? s.empty : view === "todo" ? s.emptyTodo : s.emptyFiltered}
          />
        ) : (
          <ul className="divide-y">
            {rows.map((x) => (
              <li key={x.id}>
                <Link
                  href={`/student/assignments/${x.id}`}
                  className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40 sm:px-5"
                >
                  <ClipboardListIcon className="size-4 shrink-0 text-primary" aria-hidden />
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="block truncate font-medium">{x.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {x.courseTitle} · {x.lessonTitle}
                    </span>
                    <span className="block text-xs">
                      <DeadlineLabel dueAt={x.dueAt} now={now} showState={x.status === "not_submitted" || x.status === "needs_revision"} />
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-2">
                    {x.status === "graded" && x.score !== null ? <ScoreText score={x.score} max={x.maxScore} className="text-sm" /> : null}
                    <SubmissionStatusBadge status={x.status} />
                  </span>
                  <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------
// Bitta topshiriq: shart, talablar, javob yuborish va natija
// ---------------------------------------------------------------------
export async function StudentAssignmentPage({
  user,
  assignmentId,
  now,
}: {
  user: SessionUser;
  assignmentId: string;
  now: number;
}) {
  if (!idSchema.safeParse(assignmentId).success) notFound();
  // RLS: oʻquvchi faqat oʻziga ochiq (nashr qilingan) topshiriqni koʻradi
  const assignment = await getAssignment(assignmentId);
  if (!assignment || !assignment.isPublished) notFound();

  if (assignment.kind === "quiz") {
    return (
      <div className="space-y-5">
        <BackLink href="/student/assignments" label={s.title} />
        <PageHeader title={assignment.title} description={`${assignment.courseTitle} · ${assignment.lessonTitle}`} />
        <AssessmentBadge assessment={assignment.assessment} quarter={assignment.quarter} />
        <div className="max-w-3xl space-y-6">
          {assignment.description?.trim() ? (
            <Card className="gap-3">
              <CardContent>
                <Markdown>{assignment.description}</Markdown>
              </CardContent>
            </Card>
          ) : null}
          <StudentQuizSection assignment={assignment} now={now} />
        </div>
      </div>
    );
  }

  const [attempts, topic] = await Promise.all([
    getAttempts(assignment.id, user.id),
    getAssignmentTopic(assignment.id, user.id),
  ]);
  const latest: Attempt | null = attempts.length > 0 ? attempts[0] : null;
  const status: StudentStatus = latest?.status ?? "not_submitted";
  const rule = submitRule({ status, dueAt: assignment.dueAt, allowLate: assignment.allowLate, now });
  const rules: SubmissionRules = {
    assignmentId: assignment.id,
    allowText: assignment.allowText,
    allowFiles: assignment.allowFiles,
    allowedExtensions: assignment.allowedExtensions,
    maxFileSizeMb: assignment.maxFileSizeMb,
    maxFiles: assignment.maxFiles,
  };
  const lessonHref = `/student/courses/${assignment.courseId}/lessons/${assignment.lessonId}`;

  let main: React.ReactNode;
  if (status === "graded" && latest) {
    main = (
      <div className="space-y-3">
        {latest.grade ? <GradeBox grade={latest.grade} maxScore={assignment.maxScore} /> : null}
        <Card className="gap-3">
          <CardHeader>
            <CardTitle className="text-base">{s.yourAnswer}</CardTitle>
          </CardHeader>
          <CardContent>
            <AttemptAnswer attempt={latest} />
          </CardContent>
        </Card>
        <Notice icon={AwardIcon} tone="success">
          {s.gradedFinal}
        </Notice>
      </div>
    );
  } else if (status === "needs_revision" && latest) {
    main = (
      <div className="space-y-3">
        <Notice tone="warning">{s.revisionNote}</Notice>
        {latest.grade ? <GradeBox grade={latest.grade} maxScore={assignment.maxScore} /> : null}
        <SubmissionForm rules={rules} mode="revision" initialText={latest.text ?? ""} initialFiles={[]} late={false} />
      </div>
    );
  } else if (status === "submitted" && latest) {
    const view = (
      <Card className="gap-3">
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-base">{s.yourAnswer}</CardTitle>
          <SubmissionStatusBadge status="submitted" />
        </CardHeader>
        <CardContent className="space-y-3">
          <AttemptAnswer attempt={latest} />
          <p className="text-sm text-muted-foreground">{rule.allowed ? s.pendingNote : s.pendingLocked}</p>
        </CardContent>
      </Card>
    );
    main = rule.allowed ? (
      <EditableSubmission
        view={view}
        form={{
          rules,
          mode: "update",
          initialText: latest.text ?? "",
          initialFiles: latest.files.map((f) => ({ path: f.path, name: f.fileName, size: f.sizeBytes })),
          late: rule.late,
        }}
      />
    ) : (
      view
    );
  } else if (rule.allowed) {
    main = <SubmissionForm rules={rules} mode="new" initialText="" initialFiles={[]} late={rule.late} />;
  } else {
    main = (
      <Notice icon={LockIcon} tone="warning">
        {s.deadlineClosed}
      </Notice>
    );
  }

  return (
    <div className="space-y-5">
      <BackLink href="/student/assignments" label={s.title} />
      <PageHeader
        title={assignment.title}
        description={`${assignment.courseTitle} · ${assignment.lessonTitle}`}
      />
      <AssessmentBadge assessment={assignment.assessment} quarter={assignment.quarter} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">
          {topic ? <TopicCard topic={topic} /> : null}
          {assignment.description?.trim() ? (
            <Card className="gap-3">
              <CardHeader>
                <CardTitle className="text-base">{a.description}</CardTitle>
              </CardHeader>
              <CardContent>
                <Markdown>{assignment.description}</Markdown>
              </CardContent>
            </Card>
          ) : null}
          {main}
          {assignment.rubric ? (
            <RubricView
              rubric={assignment.rubric}
              checks={status === "graded" ? (latest?.grade?.rubricChecks ?? null) : null}
            />
          ) : null}
          <AttemptHistory attempts={attempts.slice(1)} maxScore={assignment.maxScore} />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card className="gap-3 py-4">
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{m.review.status}</span>
                <SubmissionStatusBadge status={status} />
              </div>
              {status === "graded" && latest?.grade?.score !== null && latest?.grade?.score !== undefined ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">{s.score}</span>
                  <ScoreText score={latest.grade.score} max={assignment.maxScore} />
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">{a.maxScore}</span>
                  <span className="font-medium tabular-nums">{formatScore(assignment.maxScore)}</span>
                </div>
              )}
              <div className="text-xs">
                <DeadlineLabel dueAt={assignment.dueAt} now={now} showState={status === "not_submitted" || status === "needs_revision"} />
              </div>
            </CardContent>
          </Card>
          <Card className="gap-2 py-4">
            <CardHeader>
              <CardTitle className="text-sm">{s.requirements}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="list-disc space-y-1.5 pl-4 text-sm text-muted-foreground">
                {assignment.allowText ? <li>{s.answerText}</li> : null}
                {assignment.allowFiles ? (
                  <li>
                    {format(s.answerFiles, {
                      types: assignment.allowedExtensions.map((ext) => `.${ext}`).join(", "),
                      size: assignment.maxFileSizeMb,
                      count: assignment.maxFiles,
                    })}
                  </li>
                ) : null}
                {assignment.dueAt ? <li>{assignment.allowLate ? s.lateAllowed : s.lateNotAllowed}</li> : null}
              </ul>
            </CardContent>
          </Card>
          <Link href={lessonHref} className="flex items-center gap-1 px-1 text-sm font-medium text-primary hover:underline">
            {s.openLesson} <ChevronRightIcon className="size-4" aria-hidden />
          </Link>
        </aside>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Baholarim: kurslar boʻyicha natijalar
// ---------------------------------------------------------------------
export async function StudentGradesPage({ now }: { now: number }) {
  const all = await getMyAssignments();
  const courses = new Map<string, { title: string; items: MyAssignment[] }>();
  for (const x of all) {
    const course = courses.get(x.courseId) ?? { title: x.courseTitle, items: [] };
    course.items.push(x);
    courses.set(x.courseId, course);
  }
  const g = m.grades;

  return (
    <div className="space-y-6">
      <PageHeader title={g.title} description={g.subtitle} />
      {courses.size === 0 ? (
        <Card>
          <EmptyState icon={AwardIcon} text={g.empty} />
        </Card>
      ) : (
        [...courses.entries()].map(([courseId, course]) => {
          const total = gradeTotal(
            course.items.map((x) => ({
              maxScore: x.maxScore,
              cell: x.status === "not_submitted" ? undefined : { status: x.status, score: x.score },
            })),
          );
          return (
            <Card key={courseId} className="gap-4">
              <CardHeader className="gap-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <CardTitle className="text-base">{course.title}</CardTitle>
                  {total.percent !== null ? (
                    <span className="text-sm font-semibold tabular-nums">
                      {format(g.total, { earned: formatScore(total.earned), possible: formatScore(total.possible) })} ·{" "}
                      {total.percent}%
                    </span>
                  ) : (
                    <span className="text-sm text-muted-foreground">{g.noScoreYet}</span>
                  )}
                </div>
                <ProgressBar done={total.graded} total={course.items.length} label={course.title} />
                <p className="text-xs text-muted-foreground">
                  {format(g.gradedOf, { graded: total.graded, total: course.items.length })}
                </p>
              </CardHeader>
              <CardContent>
                <ul className="divide-y rounded-lg border">
                  {course.items.map((x) => (
                    <li key={x.id}>
                      <Link
                        href={`/student/assignments/${x.id}`}
                        className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-muted/40"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{x.title}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {x.status === "graded" && x.gradedAt ? formatDateTime(x.gradedAt) : x.lessonTitle}
                          </span>
                        </span>
                        {x.status === "graded" && x.score !== null ? (
                          <ScoreText score={x.score} max={x.maxScore} className="text-sm" />
                        ) : (
                          <span className="flex shrink-0 items-center gap-2">
                            {x.status === "not_submitted" && !isTodo({ status: x.status, dueAt: x.dueAt, allowLate: x.allowLate, now }) ? (
                              <span className="text-xs text-destructive">{a.overdue}</span>
                            ) : null}
                            <SubmissionStatusBadge status={x.status} />
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
}
