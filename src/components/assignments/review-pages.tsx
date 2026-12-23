import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronRightIcon, ClipboardCheckIcon, InfoIcon, TableIcon, XIcon } from "lucide-react";
import { BackLink } from "@/components/courses/lesson-reader";
import { Markdown } from "@/components/courses/markdown";
import { ExportButton } from "@/components/export-button";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, formatDateTime } from "@/components/page";
import { Pagination } from "@/components/pagination";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { SessionUser } from "@/lib/auth/session";
import { formatScore, gradeTotal, percent } from "@/lib/assignments/status";
import {
  cellKey,
  getAssignment,
  getAssignmentTopic,
  getDuplicateFiles,
  getGradebook,
  getReview,
  listInbox,
} from "@/lib/data/assignments";
import { listCourses } from "@/lib/data/courses";
import { findReviewAttempt } from "@/lib/data/quizzes";
import { INBOX_STATUSES, buildQuery, type InboxFilters } from "@/lib/data/filters";
import { getGroupOptions } from "@/lib/data/groups";
import { idSchema } from "@/lib/validation/users";
import { cn, format, initials } from "@/lib/utils";
import { m } from "@/i18n";
import { DeadlineLabel, LateBadge, ScoreText, SubmissionStatusBadge } from "./assignment-badges";
import { AttemptAnswer, AttemptHistory } from "./attempts";
import { AssessmentBadge, TopicCard } from "./assessment";
import { GradeForm } from "./grade-form";
import { RubricGradeForm } from "./rubric-grade-form";

// Oʻqituvchi (/teacher/...) va admin (/admin/...) uchun umumiy sahifalar.
// Kim qaysi ishni koʻrishi va baholashini RLS hamda grade_submission hal qiladi.

const r = m.review;
const a = m.assignments;

const statusLabels = (): Record<(typeof INBOX_STATUSES)[number], string> => ({
  "": r.statusFilter.pending,
  needs_revision: r.statusFilter.needs_revision,
  graded: r.statusFilter.graded,
  all: r.statusFilter.all,
});

// ---------------------------------------------------------------------
// Tekshirish roʻyxati
// ---------------------------------------------------------------------
export async function InboxPage({
  user,
  basePath,
  filters,
}: {
  user: SessionUser;
  /** Masalan /teacher/submissions */
  basePath: string;
  filters: InboxFilters;
}) {
  const [list, courses, filterAssignment] = await Promise.all([
    listInbox(filters),
    listCourses(user),
    filters.assignment ? getAssignment(filters.assignment) : Promise.resolve(null),
  ]);
  const isFiltered = filters.q !== "" || filters.status !== "" || filters.course !== "" || filters.assignment !== "";

  return (
    <div className="space-y-6">
      <PageHeader title={r.title} description={user.role === "teacher" ? r.subtitleTeacher : r.subtitle} />

      <Card className="gap-3 py-4">
        <CardContent className="space-y-3 px-3 sm:px-4">
          <ListToolbar
            q={filters.q}
            placeholder={r.searchPlaceholder}
            keep={filters.assignment ? { assignment: filters.assignment } : {}}
            selects={[
              {
                name: "status",
                label: r.status,
                value: filters.status,
                options: INBOX_STATUSES.map((status) => ({ value: status, label: statusLabels()[status] })),
              },
              {
                name: "course",
                label: r.course,
                value: filters.course,
                options: [
                  { value: "", label: r.allCourses },
                  ...courses.map((course) => ({ value: course.id, label: course.title })),
                ],
              },
            ]}
          />
          {filterAssignment ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge variant="secondary">{format(r.filteredByAssignment, { name: filterAssignment.title })}</Badge>
              <Link
                href={`${basePath}${filters.status ? `?status=${filters.status}` : ""}`}
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <XIcon className="size-3.5" aria-hidden /> {r.clearAssignment}
              </Link>
            </div>
          ) : null}
        </CardContent>
        <CardContent className="px-2 sm:px-3">
          {list.rows.length === 0 ? (
            <EmptyState icon={ClipboardCheckIcon} text={isFiltered ? r.emptyFiltered : r.empty} />
          ) : (
            <ul className="divide-y rounded-lg border">
              {list.rows.map((row) => (
                <li key={row.submissionId}>
                  <Link
                    href={`${basePath}/${row.submissionId}`}
                    className="flex items-center gap-3 px-3 py-3 transition-colors hover:bg-muted/40"
                  >
                    <span
                      className="hidden size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary sm:flex"
                      aria-hidden
                    >
                      {initials(row.studentName)}
                    </span>
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span className="flex flex-wrap items-center gap-x-2">
                        <span className="truncate font-medium">{row.studentName}</span>
                        <span className="text-xs text-muted-foreground">@{row.studentUsername}</span>
                      </span>
                      <span className="block truncate text-sm">{row.assignmentTitle}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {row.courseTitle} · {row.lessonTitle}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1 text-right">
                      <span className="flex items-center gap-1.5">
                        {row.status === "graded" && row.score !== null ? (
                          <ScoreText score={row.score} max={row.maxScore} className="text-sm" />
                        ) : null}
                        <SubmissionStatusBadge status={row.status} />
                      </span>
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        {row.isLate ? <LateBadge /> : null}
                        {row.attemptNo > 1 ? <span>{format(a.attempt, { n: row.attemptNo })}</span> : null}
                        <span className="tabular-nums">{formatDateTime(row.submittedAt)}</span>
                      </span>
                    </span>
                    <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Pagination
            pathname={basePath}
            page={list.page}
            total={list.total}
            query={{ q: filters.q, status: filters.status, course: filters.course, assignment: filters.assignment }}
          />
        </CardContent>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------
// Ishni koʻrish va baholash
// ---------------------------------------------------------------------
export async function ReviewPage({
  basePath,
  submissionId,
  now,
}: {
  basePath: string;
  submissionId: string;
  now: number;
}) {
  if (!idSchema.safeParse(submissionId).success) notFound();
  const review = await getReview(submissionId);
  if (!review) notFound();
  const { assignment, student, attempts } = review;
  if (assignment.kind === "quiz") {
    const base = basePath.replace(/\/submissions$/, "");
    const attemptId = await findReviewAttempt(assignment.id, student.id);
    redirect(attemptId ? `${base}/quizzes/attempts/${attemptId}` : `${base}/quizzes/${assignment.id}/results`);
  }
  const latest = attempts[0];
  if (!latest) notFound();
  const [topic, duplicates] = await Promise.all([
    getAssignmentTopic(assignment.id, student.id),
    assignment.assessment ? getDuplicateFiles(assignment.id) : Promise.resolve([]),
  ]);
  const myDuplicates = duplicates.filter((d) => d.students.includes(student.fullName));
  const nextHref = review.nextPendingId ? `${basePath}/${review.nextPendingId}` : null;

  return (
    <div className="space-y-5">
      <BackLink href={basePath} label={r.backToList} />
      <PageHeader
        title={student.fullName}
        description={`${assignment.title} · ${assignment.courseTitle}`}
      />
      <AssessmentBadge assessment={assignment.assessment} quarter={assignment.quarter} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-6">
          {topic ? <TopicCard topic={topic} /> : null}
          {myDuplicates.length > 0 ? (
            <p className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm font-medium text-destructive">
              {format(m.assess.duplicateMe, {
                names: [...new Set(myDuplicates.flatMap((d) => d.students))].filter((n) => n !== student.fullName).join(", "),
              })}
            </p>
          ) : null}
          <Card className="gap-3">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">
                {r.latestAttempt} · {format(a.attempt, { n: latest.attemptNo })}
              </CardTitle>
              <SubmissionStatusBadge status={latest.status} />
            </CardHeader>
            <CardContent>
              <AttemptAnswer attempt={latest} />
            </CardContent>
          </Card>
          <AttemptHistory attempts={attempts.slice(1)} maxScore={assignment.maxScore} title={r.attemptsTitle} />
        </div>

        <aside className="space-y-4">
          {latest.status === "needs_revision" ? (
            <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/5 px-4 py-3 text-sm">
              <InfoIcon className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden /> {r.waitingStudent}
            </p>
          ) : null}
          {assignment.rubric ? (
            <RubricGradeForm
              key={latest.id}
              submissionId={latest.id}
              rubric={assignment.rubric}
              initialChecks={latest.grade?.rubricChecks ?? []}
              initialFeedback={latest.grade?.feedback ?? ""}
              nextHref={nextHref}
            />
          ) : (
            <GradeForm
              key={latest.id}
              submissionId={latest.id}
              maxScore={assignment.maxScore}
              initial={
                latest.grade
                  ? { decision: latest.grade.decision, score: latest.grade.score, feedback: latest.grade.feedback }
                  : null
              }
              nextHref={nextHref}
            />
          )}
          <Card className="gap-3 py-4">
            <CardHeader>
              <CardTitle className="text-sm">{r.assignment}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="font-medium">{assignment.title}</p>
              <p className="text-xs text-muted-foreground">{format(r.lessonLabel, { name: assignment.lessonTitle })}</p>
              <p className="text-xs">
                <DeadlineLabel dueAt={assignment.dueAt} now={now} showState={false} />
              </p>
              <p className="text-xs text-muted-foreground">{format(a.points, { max: formatScore(assignment.maxScore) })}</p>
              {assignment.description?.trim() ? (
                <details className="group rounded-md border px-3 py-2">
                  <summary className="cursor-pointer text-xs font-medium text-primary">{r.condition}</summary>
                  <div className="mt-2 max-h-96 overflow-y-auto">
                    <Markdown className="text-sm">{assignment.description}</Markdown>
                  </div>
                </details>
              ) : null}
              <p className="text-xs text-muted-foreground">@{student.username}</p>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Baholar jurnali
// ---------------------------------------------------------------------
export async function GradebookPage({
  user,
  courseId,
  groupId,
  q,
  reviewPath,
}: {
  user: SessionUser;
  courseId: string;
  groupId: string;
  q: string;
  /** Ishni ochish uchun, masalan /teacher/submissions */
  reviewPath: string;
}) {
  const g = m.gradebook;
  const courses = await listCourses(user);
  if (courses.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title={g.title} description={g.subtitle} />
        <Card>
          <EmptyState icon={TableIcon} text={g.noCourses} />
        </Card>
      </div>
    );
  }
  const course = courses.find((c) => c.id === courseId) ?? courses[0];
  const [book, visibleGroups] = await Promise.all([getGradebook(course.id), getGroupOptions()]);

  // Filtr uchun: shu kurs oʻquvchilari aʼzo boʻlgan (va foydalanuvchiga koʻrinadigan) guruhlar
  const bookGroupIds = new Set(book.students.flatMap((student) => student.groupIds));
  const groupOptions = visibleGroups.filter((group) => bookGroupIds.has(group.id));
  // Boshqa kursga oʻtilganda eski guruh filtri amal qilmaydi
  const activeGroup = groupOptions.some((group) => group.id === groupId) ? groupId : "";

  const query = q.trim().toLocaleLowerCase("uz");
  const students = book.students.filter(
    (student) =>
      (!activeGroup || student.groupIds.includes(activeGroup)) &&
      (!query ||
        student.fullName.toLocaleLowerCase("uz").includes(query) ||
        student.username.toLocaleLowerCase("uz").includes(query)),
  );

  const averages = book.assignments.map((assignment) => {
    const scores = students
      .map((student) => book.cells[cellKey(student.id, assignment.id)])
      .filter((cell) => cell?.status === "graded" && cell.score !== null)
      .map((cell) => cell!.score!);
    return scores.length > 0 ? scores.reduce((sum, v) => sum + v, 0) / scores.length : null;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={g.title}
        description={g.subtitle}
        actions={
          book.assignments.length > 0 && students.length > 0 ? (
            <ExportButton href={`/exports/gradebook${buildQuery({ course: course.id, group: activeGroup, q })}`} />
          ) : undefined
        }
      />
      <Card className="gap-3 py-4">
        <CardContent className="px-3 sm:px-4">
          <ListToolbar
            q={q}
            placeholder={r.searchPlaceholder}
            selects={[
              {
                name: "course",
                label: g.course,
                value: course.id,
                options: courses.map((c) => ({ value: c.id, label: c.title })),
              },
              {
                name: "group",
                label: g.group,
                value: activeGroup,
                options: [{ value: "", label: g.allGroups }, ...groupOptions.map((x) => ({ value: x.id, label: x.name }))],
              },
            ]}
          />
        </CardContent>
        <CardContent className="px-2 sm:px-3">
          {book.assignments.length === 0 ? (
            <EmptyState icon={TableIcon} text={g.noAssignments} />
          ) : book.students.length === 0 ? (
            <EmptyState icon={TableIcon} text={g.noStudents} />
          ) : students.length === 0 ? (
            <EmptyState icon={TableIcon} text={m.common.noResults} />
          ) : (
            <div className="relative overflow-x-auto rounded-lg border">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b bg-muted/40">
                    <th
                      scope="col"
                      className="sticky left-0 z-10 min-w-48 bg-muted px-3 py-2 text-left text-xs font-medium text-muted-foreground"
                    >
                      {g.student}
                    </th>
                    {book.assignments.map((assignment) => (
                      <th
                        key={assignment.id}
                        scope="col"
                        title={`${assignment.title} — ${assignment.lessonTitle}`}
                        className="max-w-36 min-w-24 px-2 py-2 text-center align-bottom text-xs font-medium text-muted-foreground"
                      >
                        <span className="line-clamp-2 text-foreground">{assignment.title}</span>
                        <span className="block font-normal tabular-nums">
                          / {formatScore(assignment.maxScore)}
                          {!assignment.isOpen ? ` · ${g.hidden}` : ""}
                        </span>
                      </th>
                    ))}
                    <th scope="col" title={g.totalHint} className="min-w-24 px-3 py-2 text-right text-xs font-medium text-muted-foreground">
                      {g.total}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((student) => {
                    const total = gradeTotal(
                      book.assignments.map((assignment) => ({
                        maxScore: assignment.maxScore,
                        cell: book.cells[cellKey(student.id, assignment.id)],
                      })),
                    );
                    return (
                      <tr key={student.id} className="border-b last:border-0 hover:bg-muted/30">
                        <th scope="row" className="sticky left-0 z-10 bg-card px-3 py-2 text-left font-normal">
                          <span className="block truncate font-medium">{student.fullName}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {student.groups.join(", ")}
                            {student.status !== "active" ? ` · ${g.inactive}` : ""}
                          </span>
                        </th>
                        {book.assignments.map((assignment) => {
                          const cell = book.cells[cellKey(student.id, assignment.id)];
                          return (
                            <td key={assignment.id} className="px-1 py-1 text-center">
                              {cell ? (
                                <Link
                                  href={`${reviewPath}/${cell.submissionId}`}
                                  title={`${student.fullName} — ${assignment.title}`}
                                  className={cn(
                                    "inline-flex min-w-14 items-center justify-center gap-1 rounded-md px-2 py-1 text-sm tabular-nums transition-colors hover:ring-2 hover:ring-primary/30",
                                    cell.status === "graded" &&
                                      (percent(cell.score ?? 0, assignment.maxScore) >= 60
                                        ? "bg-success/10 text-success"
                                        : "bg-destructive/10 text-destructive"),
                                    cell.status === "submitted" && "bg-primary/10 text-primary",
                                    cell.status === "needs_revision" && "bg-warning/15 text-warning",
                                  )}
                                >
                                  {cell.status === "graded" && cell.score !== null
                                    ? formatScore(cell.score)
                                    : cell.status === "submitted"
                                      ? "?"
                                      : "↺"}
                                  {cell.isLate ? <span className="size-1.5 rounded-full bg-destructive" aria-label={a.late} /> : null}
                                </Link>
                              ) : (
                                <span className="text-muted-foreground/60" aria-label={g.legendMissing}>
                                  —
                                </span>
                              )}
                            </td>
                          );
                        })}
                        <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                          {total.percent !== null ? (
                            <>
                              <span className="font-semibold">{total.percent}%</span>
                              <span className="block text-xs text-muted-foreground">
                                {formatScore(total.earned)} / {formatScore(total.possible)}
                              </span>
                            </>
                          ) : (
                            <span className="text-muted-foreground">{m.common.none}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t bg-muted/30 text-xs text-muted-foreground">
                    <th scope="row" className="sticky left-0 z-10 bg-muted px-3 py-2 text-left font-medium">
                      {g.average}
                    </th>
                    {averages.map((avg, i) => (
                      <td key={book.assignments[i].id} className="px-2 py-2 text-center tabular-nums">
                        {avg === null ? m.common.none : formatScore(avg)}
                      </td>
                    ))}
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 px-2 pt-3 text-xs text-muted-foreground">
            <span>
              <span className="mr-1 rounded bg-primary/10 px-1.5 text-primary">?</span> {g.legendPending}
            </span>
            <span>
              <span className="mr-1 rounded bg-warning/15 px-1.5 text-warning">↺</span> {g.legendRevision}
            </span>
            <span>
              <span className="mr-1">—</span> {g.legendMissing}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-1.5 rounded-full bg-destructive" aria-hidden /> {a.late}
            </span>
            <span>{g.totalHint}</span>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
