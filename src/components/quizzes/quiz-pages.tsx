import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  AwardIcon,
  BarChart3Icon,
  CheckIcon,
  ChevronRightIcon,
  CircleHelpIcon,
  ClockIcon,
  InboxIcon,
  InfoIcon,
  ListChecksIcon,
  LockIcon,
  PencilIcon,
  UsersIcon,
  XIcon,
  FileTextIcon,
} from "lucide-react";
import { BackLink } from "@/components/courses/lesson-reader";
import { Markdown } from "@/components/courses/markdown";
import { ExportButton } from "@/components/export-button";
import { EmptyState, PageHeader, StatCard, StatGrid, formatDateTime } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { SessionUser } from "@/lib/auth/session";
import { formatScore, percent } from "@/lib/assignments/status";
import type { AssignmentContext } from "@/lib/data/assignments";
import { getCourse } from "@/lib/data/courses";
import {
  getAttemptView,
  getMyQuiz,
  getQuizEditor,
  getQuizResults,
  type AttemptQuestion,
  type AttemptView,
  type MyQuizAttempt,
} from "@/lib/data/quizzes";
import type { AttemptStatus } from "@/lib/quizzes/model";
import { idSchema } from "@/lib/validation/users";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { DuplicateQuizButton, QuestionsEditor, QuizSettingsForm } from "./quiz-editor";
import { AttemptGradeForm, StaffUnlockButton, StartQuizButton, VoidAttemptButton } from "./quiz-controls";
import { QuizRunner } from "./quiz-runner";

const q = m.quiz;

/** Rol boʻlimi: "/teacher" yoki "/admin". */
export type StaffBase = "/teacher" | "/admin";

function Notice({ icon: Icon = InfoIcon, tone = "muted", children }: {
  icon?: typeof InfoIcon;
  tone?: "muted" | "warning" | "success";
  children: React.ReactNode;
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

export function AttemptStatusBadge({ status, voided }: { status: AttemptStatus; voided?: boolean }) {
  if (voided) return <Badge variant="outline">{q.attemptStatus.voided}</Badge>;
  const variant = status === "graded" ? "success" : status === "submitted" ? "warning" : "default";
  return <Badge variant={variant}>{q.attemptStatus[status]}</Badge>;
}

function minutesText(minutes: number | null): string {
  return minutes ? format(q.minutesN, { n: minutes }) : q.noLimit;
}

// =====================================================================
// Muharrir
// =====================================================================
export async function QuizEditorPage({ user, assignmentId, base }: { user: SessionUser; assignmentId: string; base: StaffBase }) {
  if (!idSchema.safeParse(assignmentId).success) notFound();
  const data = await getQuizEditor(assignmentId);
  if (!data) notFound();
  const { assignment, questions, attempts } = data;
  const course = await getCourse(assignment.courseId, user);
  if (!course) notFound();
  if (!course.canEdit) redirect(`${base}/quizzes/${assignment.id}/results`);

  const lessonHref = `${base}/courses/${assignment.courseId}/lessons/${assignment.lessonId}`;
  return (
    <div className="space-y-6">
      <BackLink href={lessonHref} label={assignment.lessonTitle} />
      <PageHeader
        title={assignment.title}
        description={`${assignment.courseTitle} · ${assignment.lessonTitle}`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`${base}/quizzes/${assignment.id}/results`}>
                <BarChart3Icon /> {q.results}
                {attempts > 0 ? <span className="text-muted-foreground tabular-nums">({attempts})</span> : null}
              </Link>
            </Button>
            <DuplicateQuizButton assignmentId={assignment.id} editBase={`${base}/quizzes`} />
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <Badge variant={assignment.isPublished ? "success" : "outline"}>
          {assignment.isPublished ? m.courses.status.published : m.courses.status.draft}
        </Badge>
        <span>{q.editorHint}</span>
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0">
          <QuestionsEditor assignmentId={assignment.id} initial={questions} locked={attempts > 0} />
        </div>
        <div className="space-y-6 xl:sticky xl:top-20 xl:self-start">
          <QuizSettingsForm
            quiz={{
              id: assignment.id,
              title: assignment.title,
              description: assignment.description,
              opensAt: assignment.opensAt,
              dueAt: assignment.dueAt,
              timeLimitMinutes: assignment.timeLimitMinutes,
              maxAttempts: assignment.maxAttempts,
              shuffleQuestions: assignment.shuffleQuestions,
              shuffleOptions: assignment.shuffleOptions,
              showAnswers: assignment.showAnswers,
              isPublished: assignment.isPublished,
              assessment: assignment.assessment,
              quarter: assignment.quarter,
              proctored: assignment.proctored,
            }}
          />
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// Natijalar
// =====================================================================
export async function QuizResultsPage({ user, assignmentId, base }: { user: SessionUser; assignmentId: string; base: StaffBase }) {
  if (!idSchema.safeParse(assignmentId).success) notFound();
  const results = await getQuizResults(assignmentId);
  if (!results) notFound();
  const { assignment, students, questions, pending } = results;
  const course = await getCourse(assignment.courseId, user);

  const started = students.filter((s) => s.attempts.some((t) => !t.voided));
  const bests = students.map((s) => s.best).filter((x): x is number => x !== null);
  const average = bests.length > 0 ? bests.reduce((sum, x) => sum + x, 0) / bests.length : null;
  const back = course?.canEdit
    ? { href: `${base}/quizzes/${assignment.id}`, label: q.editor }
    : { href: `${base}/courses/${assignment.courseId}/lessons/${assignment.lessonId}`, label: course?.title ?? q.results };

  return (
    <div className="space-y-6">
      <BackLink href={back.href} label={back.label} />
      <PageHeader
        title={format(q.resultsTitle, { name: assignment.title })}
        description={[
          format(q.maxScoreN, { max: formatScore(assignment.maxScore) }),
          format(q.attemptsN, { n: assignment.maxAttempts }),
          minutesText(assignment.timeLimitMinutes),
          assignment.dueAt ? format(q.closesOn, { date: formatDateTime(assignment.dueAt) }) : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <>
            <ExportButton href={`/exports/quizzes/${assignment.id}`} />
            <Button asChild variant="outline" size="sm">
              <a href={`/exports/quizzes/${assignment.id}/answers`} download title={m.exports.answers.wordHint}>
                <FileTextIcon /> {m.exports.answers.word}
              </a>
            </Button>
            {course?.canEdit ? (
              <Button asChild variant="outline">
                <Link href={`${base}/quizzes/${assignment.id}`}>
                  <PencilIcon /> {q.editor}
                </Link>
              </Button>
            ) : null}
          </>
        }
      />
      <StatGrid>
        <StatCard label={q.statStudents} value={students.length} icon={UsersIcon} />
        <StatCard label={q.statStarted} value={started.length} icon={ListChecksIcon} />
        <StatCard
          label={q.statAverage}
          value={average === null ? "—" : `${percent(average, assignment.maxScore)}%`}
          hint={average === null ? undefined : format(m.submission.scoreOf, { score: formatScore(average), max: formatScore(assignment.maxScore) })}
          icon={AwardIcon}
        />
        <StatCard label={q.statPending} value={pending} icon={InboxIcon} />
      </StatGrid>

      <Card className="gap-0 py-0">
        <CardHeader className="py-4">
          <CardTitle className="text-base">{q.studentsTitle}</CardTitle>
        </CardHeader>
        {students.length === 0 ? (
          <EmptyState icon={UsersIcon} text={q.noStudents} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{m.review.columns.student}</TableHead>
                <TableHead>{q.attemptsCol}</TableHead>
                <TableHead className="text-right">{q.bestCol}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {students.map((s) => (
                <TableRow key={s.id} className="align-top">
                  <TableCell>
                    <div className="font-medium">{s.fullName}</div>
                    <div className="text-xs text-muted-foreground">{s.username}</div>
                  </TableCell>
                  <TableCell>
                    {s.attempts.length === 0 ? (
                      <span className="text-sm text-muted-foreground">{q.notStarted}</span>
                    ) : (
                      <ul className="flex flex-wrap gap-1.5">
                        {s.attempts.map((t) => (
                          <li key={t.id}>
                            <Link
                              href={`${base}/quizzes/attempts/${t.id}`}
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors hover:bg-muted",
                                t.voided && "text-muted-foreground line-through",
                                t.needsReview && "border-warning/60",
                              )}
                              title={t.voidReason ?? undefined}
                            >
                              <span className="font-medium">#{t.attemptNo}</span>
                              {t.status === "graded" && t.score !== null ? (
                                <span className="tabular-nums">{formatScore(t.score)}</span>
                              ) : (
                                <span>{t.voided ? q.attemptStatus.voided : q.attemptStatus[t.status]}</span>
                              )}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {s.best === null ? "—" : `${formatScore(s.best)} / ${formatScore(assignment.maxScore)}`}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Card className="gap-0 py-0">
        <CardHeader className="py-4">
          <CardTitle className="text-base">{q.questionsTitle}</CardTitle>
          <CardDescription>{q.questionsStatHint}</CardDescription>
        </CardHeader>
        {questions.length === 0 ? (
          <EmptyState icon={CircleHelpIcon} text={q.noQuestions} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">#</TableHead>
                <TableHead>{q.prompt}</TableHead>
                <TableHead>{q.kind}</TableHead>
                <TableHead className="text-right">{q.points}</TableHead>
                <TableHead className="text-right">{q.answeredCol}</TableHead>
                <TableHead className="text-right">{q.fullCol}</TableHead>
                <TableHead className="text-right">{q.averageCol}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {questions.map((x, i) => (
                <TableRow key={x.id}>
                  <TableCell className="tabular-nums">{i + 1}</TableCell>
                  <TableCell className="max-w-md">
                    <span className="line-clamp-2 text-sm">{x.prompt}</span>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{q.kinds[x.kind]}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatScore(x.points)}</TableCell>
                  <TableCell className="text-right tabular-nums">{x.answered}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {x.answered > 0 ? `${Math.round((x.full / x.answered) * 100)}%` : "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{x.average === null ? "—" : formatScore(x.average)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}

// =====================================================================
// Urinish natijasi (oʻquvchi va xodim uchun umumiy)
// =====================================================================
function givenText(question: AttemptQuestion): string[] {
  const { given } = question;
  if (given === null) return [];
  if (question.kind === "single" || question.kind === "multiple") {
    const ids = Array.isArray(given) ? given : [given];
    return question.options.filter((o) => ids.includes(o.id)).map((o) => o.text);
  }
  return typeof given === "string" && given.trim() ? [given] : [];
}

function QuestionResult({ question, n, showScore }: { question: AttemptQuestion; n: number; showScore: boolean }) {
  const given = givenText(question);
  const choice = question.kind === "single" || question.kind === "multiple";
  const selected = Array.isArray(question.given) ? question.given : typeof question.given === "string" ? [question.given] : [];
  const earned = question.earned;
  const tone =
    earned === null || !showScore ? "neutral" : earned >= question.points ? "right" : earned > 0 ? "partial" : "wrong";
  return (
    <Card className={cn("gap-3", tone === "right" && "border-success/50", tone === "wrong" && "border-destructive/40")}>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <CardTitle className="text-sm">{format(q.questionN, { n })}</CardTitle>
        <span className="shrink-0 text-xs text-muted-foreground">
          {showScore && earned !== null
            ? format(q.earnedOf, { earned: formatScore(earned), max: formatScore(question.points) })
            : question.kind === "open" && showScore
              ? q.awaitingReview
              : format(q.pointsN, { points: formatScore(question.points) })}
        </span>
      </CardHeader>
      <CardContent className="space-y-3">
        <Markdown>{question.prompt}</Markdown>
        {choice ? (
          <ul className="grid gap-1.5">
            {question.options.map((o) => {
              const picked = selected.includes(o.id);
              const correct = question.answer?.includes(o.id) ?? false;
              return (
                <li
                  key={o.id}
                  className={cn(
                    "flex items-start gap-2 rounded-md border px-3 py-2 text-sm",
                    picked && "border-primary bg-primary/5",
                    question.answer && correct && "border-success/60 bg-success/5",
                  )}
                >
                  <span className="mt-0.5 size-4 shrink-0" aria-hidden>
                    {question.answer && correct ? (
                      <CheckIcon className="size-4 text-success" />
                    ) : question.answer && picked ? (
                      <XIcon className="size-4 text-destructive" />
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1 break-words whitespace-pre-wrap">{o.text}</span>
                  {picked ? <span className="shrink-0 text-xs text-muted-foreground">{q.yourChoice}</span> : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="rounded-md border bg-muted/30 px-3 py-2 text-sm">
            <p className="mb-1 text-xs text-muted-foreground">{q.yourAnswer}</p>
            {given.length > 0 ? (
              <p className="break-words whitespace-pre-wrap">{given[0]}</p>
            ) : (
              <p className="text-muted-foreground italic">{q.noAnswer}</p>
            )}
          </div>
        )}
        {question.kind === "short" && question.answer ? (
          <p className="text-xs text-muted-foreground">
            {q.acceptedAnswers}: <span className="font-medium text-foreground">{question.answer.join(" · ")}</span>
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function AttemptSummary({ view }: { view: AttemptView }) {
  return (
    <Card className="gap-3 py-4">
      <CardContent className="space-y-2.5 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground">{m.review.status}</span>
          <AttemptStatusBadge status={view.status} voided={view.voided} />
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground">{m.submission.score}</span>
          <span className="font-semibold tabular-nums">
            {view.score !== null && !view.voided
              ? `${formatScore(view.score)} / ${formatScore(view.maxScore)}`
              : view.needsReview && !view.voided
                ? q.awaitingReview
                : "—"}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground">{q.startedAt}</span>
          <span className="tabular-nums">{formatDateTime(view.startedAt)}</span>
        </div>
        {view.submittedAt ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">{q.submittedAt}</span>
            <span className="tabular-nums">{formatDateTime(view.submittedAt)}</span>
          </div>
        ) : null}
        {view.voided ? (
          <p className="rounded-md bg-muted px-2 py-1.5 text-xs">
            {q.voidedNote}
            {view.voidReason ? `: ${view.voidReason}` : ""}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Feedback({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <Card className="gap-2 border-primary/30">
      <CardHeader>
        <CardTitle className="text-sm">{m.submission.teacherFeedback}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm break-words whitespace-pre-wrap">{text}</p>
      </CardContent>
    </Card>
  );
}

// =====================================================================
// Xodim: urinishni koʻrish, ochiq savollarni baholash, bekor qilish
// =====================================================================
export async function StaffAttemptPage({ attemptId, base }: { attemptId: string; base: StaffBase }) {
  if (!idSchema.safeParse(attemptId).success) notFound();
  const view = await getAttemptView(attemptId);
  if (!view || !view.staff) notFound();
  const open = view.questions
    .map((x, i) => ({ x, n: i + 1 }))
    .filter(({ x }) => x.kind === "open");
  const gradable = view.status !== "in_progress" && !view.voided && open.length > 0;

  return (
    <div className="space-y-5">
      <BackLink href={`${base}/quizzes/${view.assignmentId}/results`} label={q.results} />
      <PageHeader
        title={view.studentName}
        description={`${view.title} · ${format(q.attemptN, { n: view.attemptNo })}`}
        actions={view.voided ? null : <VoidAttemptButton attemptId={view.id} label={format(q.attemptN, { n: view.attemptNo })} />}
      />
      {view.status === "in_progress" ? <Notice icon={ClockIcon}>{q.inProgressNote}</Notice> : null}
      {view.proctored && (view.locked || view.violations > 0) ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
          <LockIcon className="size-4 text-destructive" aria-hidden />
          {view.locked ? <span className="font-medium text-destructive">{q.lockedBadge}</span> : null}
          <span className="text-muted-foreground">{format(q.violationsN, { n: view.violations })}</span>
          {view.locked && view.status === "in_progress" ? (
            <span className="ml-auto">
              <StaffUnlockButton attemptId={view.id} />
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <ol className="min-w-0 space-y-4">
          {view.questions.map((x, i) => (
            <li key={x.id}>
              <QuestionResult question={x} n={i + 1} showScore={view.status !== "in_progress"} />
            </li>
          ))}
        </ol>
        <aside className="space-y-4 xl:sticky xl:top-20 xl:self-start">
          <AttemptSummary view={view} />
          {gradable ? (
            <Card className="gap-3">
              <CardHeader>
                <CardTitle className="text-base">{q.gradeOpen}</CardTitle>
                <CardDescription>{q.gradeOpenHint}</CardDescription>
              </CardHeader>
              <CardContent>
                <AttemptGradeForm
                  key={`${view.id}-${view.status}`}
                  attemptId={view.id}
                  questions={open.map(({ x, n }) => ({ id: x.id, n, points: x.points, earned: x.earned }))}
                  feedback={view.feedback}
                  regrade={view.status === "graded"}
                />
              </CardContent>
            </Card>
          ) : (
            <Feedback text={view.feedback} />
          )}
        </aside>
      </div>
    </div>
  );
}

// =====================================================================
// Oʻquvchi: topshiriq sahifasidagi test bloki
// =====================================================================
function attemptLine(t: MyQuizAttempt, maxScore: number): string {
  if (t.voided) return q.attemptStatus.voided;
  if (t.status === "graded" && t.score !== null) return `${formatScore(t.score)} / ${formatScore(maxScore)}`;
  return q.attemptStatus[t.status];
}

export async function StudentQuizSection({ assignment, now }: { assignment: AssignmentContext; now: number }) {
  const quiz = await getMyQuiz(assignment.id);
  if (!quiz) notFound();
  const left = assignment.maxAttempts - quiz.used;

  let action: React.ReactNode;
  if (quiz.openAttempt) {
    action = <StartQuizButton assignmentId={assignment.id} resume label={q.resume} />;
  } else if (quiz.canStart) {
    action = (
      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">{assignment.timeLimitMinutes ? format(q.startWarningTimed, { minutes: assignment.timeLimitMinutes }) : q.startWarning}</p>
        <StartQuizButton
          assignmentId={assignment.id}
          resume={false}
          label={quiz.used > 0 ? q.startAgain : q.start}
          languages={quiz.languages}
        />
      </div>
    );
  } else if (quiz.blocked) {
    const text =
      quiz.blocked === "not_open" && assignment.opensAt
        ? format(q.blocked.not_open, { date: formatDateTime(assignment.opensAt) })
        : q.blocked[quiz.blocked];
    action = (
      <Notice icon={LockIcon} tone={quiz.blocked === "no_attempts" ? "muted" : "warning"}>
        {text}
      </Notice>
    );
  }

  const opensLater = assignment.opensAt !== null && Date.parse(assignment.opensAt) > now;
  return (
    <div className="space-y-4">
      <Card className="gap-4">
        <CardHeader>
          <CardTitle className="text-base">{q.aboutTitle}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">{q.questionsCount}</dt>
              <dd className="font-medium tabular-nums">{quiz.questions}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">{q.timeLimit}</dt>
              <dd className="font-medium">{minutesText(assignment.timeLimitMinutes)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">{q.maxAttempts}</dt>
              <dd className="font-medium tabular-nums">
                {format(q.usedOf, { used: quiz.used, max: assignment.maxAttempts })}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">{m.assignments.maxScore}</dt>
              <dd className="font-medium tabular-nums">{formatScore(assignment.maxScore)}</dd>
            </div>
            {opensLater && assignment.opensAt ? (
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">{q.opensAt}</dt>
                <dd className="font-medium">{formatDateTime(assignment.opensAt)}</dd>
              </div>
            ) : null}
            {assignment.dueAt ? (
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">{q.closesAt}</dt>
                <dd className="font-medium">{formatDateTime(assignment.dueAt)}</dd>
              </div>
            ) : null}
          </dl>
          {assignment.maxAttempts > 1 ? <p className="text-xs text-muted-foreground">{q.bestCounts}</p> : null}
          {action}
          {!quiz.openAttempt && quiz.canStart && left > 0 && quiz.used > 0 ? (
            <p className="text-xs text-muted-foreground">{format(q.attemptsLeft, { count: left })}</p>
          ) : null}
        </CardContent>
      </Card>

      {quiz.attempts.length > 0 ? (
        <Card className="gap-3">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-base">{q.myAttempts}</CardTitle>
            {quiz.best !== null ? (
              <span className="text-sm font-semibold tabular-nums">
                {q.best}: {formatScore(quiz.best)} / {formatScore(assignment.maxScore)}
              </span>
            ) : null}
          </CardHeader>
          <CardContent>
            <ul className="divide-y rounded-lg border">
              {[...quiz.attempts].reverse().map((t) => (
                <li key={t.id}>
                  <Link
                    href={`/student/quizzes/attempts/${t.id}`}
                    className="flex items-center gap-3 px-3 py-2.5 text-sm transition-colors hover:bg-muted/40"
                  >
                    <span className="min-w-0 flex-1">
                      <span className={cn("block font-medium", t.voided && "text-muted-foreground line-through")}>
                        {format(q.attemptN, { n: t.attemptNo })}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {formatDateTime(t.submittedAt ?? t.startedAt)}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums">{attemptLine(t, assignment.maxScore)}</span>
                    <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

// =====================================================================
// Oʻquvchi: urinish (topshirish yoki natija)
// =====================================================================
export async function StudentAttemptPage({ attemptId }: { attemptId: string }) {
  if (!idSchema.safeParse(attemptId).success) notFound();
  const view = await getAttemptView(attemptId);
  if (!view || view.staff) notFound();
  const back = `/student/assignments/${view.assignmentId}`;

  if (view.status === "in_progress" && !view.voided) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <BackLink href={back} label={view.title} />
        <QuizRunner
          attemptId={view.id}
          title={view.title}
          attemptNo={view.attemptNo}
          deadlineAt={view.deadlineAt}
          serverNow={view.now}
          proctored={view.proctored}
          locked={view.locked}
          questions={view.questions.map(({ earned, answer, ...rest }) => {
            void earned;
            void answer;
            return rest;
          })}
        />
      </div>
    );
  }

  const showScore = view.showAnswers !== "never" || view.reveal;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <BackLink href={back} label={view.title} />
      <PageHeader title={view.title} description={format(q.attemptN, { n: view.attemptNo })} />
      <AttemptSummary view={view} />
      {view.needsReview && !view.voided ? <Notice icon={ClockIcon}>{q.reviewPendingNote}</Notice> : null}
      <Feedback text={view.feedback} />
      {!view.reveal ? (
        <Notice icon={LockIcon}>{view.showAnswers === "after_close" ? q.answersAfterClose : q.answersHidden}</Notice>
      ) : null}
      {showScore ? (
        <ol className="space-y-4">
          {view.questions.map((x, i) => (
            <li key={x.id}>
              <QuestionResult question={x} n={i + 1} showScore />
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
