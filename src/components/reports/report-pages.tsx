import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangleIcon, BarChart3Icon, BookOpenIcon, ClipboardListIcon, UsersRoundIcon } from "lucide-react";
import { DeadlineLabel, LateBadge, SubmissionStatusBadge } from "@/components/assignments/assignment-badges";
import { BackLink, Notice } from "@/components/courses/lesson-reader";
import { ExportButton } from "@/components/export-button";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, StatCard, StatGrid, StatusBadge, formatDate, formatDateTime } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { SessionUser } from "@/lib/auth/session";
import { formatScore, percent } from "@/lib/assignments/status";
import { listCourses } from "@/lib/data/courses";
import { buildQuery, type SearchParams } from "@/lib/data/filters";
import { getGroupOptions } from "@/lib/data/groups";
import { ACTIVITY_PERIODS } from "@/lib/data/report-periods";
import { parseReportFilters } from "@/lib/data/report-filters";
import {
  INACTIVE_DAYS,
  getActivity,
  getCourseReport,
  getGroupReport,
  getStudentReport,
  type GroupReport,
} from "@/lib/data/reports";
import { requestTime } from "@/lib/request";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { ActivityCard, ActivitySection } from "./activity";
import { Meter } from "./meter";

// Hisobot sahifalari: admin (/admin/reports) va oʻqituvchi (/teacher/reports) uchun umumiy.
// Kim nimani koʻrishini RLS hal qiladi: admin — oʻz markazi, oʻqituvchi — oʻz guruhlari.

type ReportTab = "groups" | "courses" | "activity";
const TABS: ReportTab[] = ["groups", "courses", "activity"];

const pct = (value: number | null) => (value === null ? m.common.none : `${value}%`);

function ReportTabs({ basePath, active, carry }: { basePath: string; active: ReportTab; carry: Record<string, string> }) {
  const hrefs: Record<ReportTab, string> = {
    groups: basePath,
    courses: `${basePath}/courses`,
    activity: `${basePath}/activity`,
  };
  return (
    <nav aria-label={m.reports.tabsLabel} className="flex gap-1 overflow-x-auto border-b">
      {TABS.map((tab) => (
        <Link
          key={tab}
          href={`${hrefs[tab]}${buildQuery(carry)}`}
          aria-current={tab === active ? "page" : undefined}
          className={cn(
            "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
            tab === active
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {m.reports.tabs[tab]}
        </Link>
      ))}
    </nav>
  );
}

function ReportsHeader({
  basePath,
  active,
  carry,
  exportHref,
}: {
  basePath: string;
  active: ReportTab;
  carry: Record<string, string>;
  exportHref?: string;
}) {
  return (
    <div className="space-y-4">
      <PageHeader
        title={m.reports.title}
        description={m.reports.subtitle}
        actions={exportHref ? <ExportButton href={exportHref} /> : undefined}
      />
      <ReportTabs basePath={basePath} active={active} carry={carry} />
    </div>
  );
}

function matchesQuery(query: string, ...values: string[]): boolean {
  const q = query.trim().toLocaleLowerCase("uz");
  return !q || values.some((value) => value.toLocaleLowerCase("uz").includes(q));
}

// ---------------------------------------------------------------------
// Guruh hisoboti
// ---------------------------------------------------------------------
export async function GroupReportPage({
  user,
  basePath,
  params,
}: {
  user: SessionUser;
  basePath: string;
  params: SearchParams;
}) {
  const r = m.reports;
  const g = r.group;
  const filters = parseReportFilters(params);
  const groups = await getGroupOptions();
  if (groups.length === 0) {
    return (
      <div className="space-y-6">
        <ReportsHeader basePath={basePath} active="groups" carry={{}} />
        <Card>
          <EmptyState icon={UsersRoundIcon} text={user.role === "teacher" ? g.emptyTeacher : g.empty} />
        </Card>
      </div>
    );
  }

  const group = groups.find((x) => x.id === filters.group) ?? groups[0];
  const now = await requestTime();
  let report = await getGroupReport(group.id, filters.course || null, now);
  // Boshqa guruhga oʻtilganda eski kurs filtri amal qilmaydi
  if (report && filters.course && !report.courses.some((c) => c.id === filters.course)) {
    report = await getGroupReport(group.id, null, now);
  }
  if (!report) notFound();
  const course = report.courses.some((c) => c.id === filters.course) ? filters.course : "";
  const students = report.students.filter((s) => matchesQuery(filters.q, s.fullName, s.username));
  const activeCount = report.students.filter((s) => s.status === "active").length;
  const query = { group: group.id, course, q: filters.q };

  return (
    <div className="space-y-6">
      <ReportsHeader
        basePath={basePath}
        active="groups"
        carry={{ group: group.id, course }}
        exportHref={`/exports/reports/group${buildQuery(query)}`}
      />

      <Card className="gap-3 py-4">
        <CardContent className="px-3 sm:px-4">
          <ListToolbar
            q={filters.q}
            placeholder={r.filters.searchStudent}
            selects={[
              {
                name: "group",
                label: r.filters.group,
                value: group.id,
                options: groups.map((x) => ({ value: x.id, label: x.name })),
              },
              {
                name: "course",
                label: r.filters.course,
                value: course,
                options: [
                  { value: "", label: r.filters.allCourses },
                  ...report.courses.map((c) => ({ value: c.id, label: c.title })),
                ],
              },
            ]}
          />
        </CardContent>
      </Card>

      <StatGrid>
        <StatCard
          label={g.students}
          value={report.students.length}
          icon={UsersRoundIcon}
          hint={format(g.studentsHint, { active: activeCount })}
        />
        <StatCard label={g.avgProgress} value={pct(report.summary.avgProgress)} icon={BookOpenIcon} hint={g.avgProgressHint} />
        <StatCard label={g.avgScore} value={pct(report.summary.avgScore)} icon={BarChart3Icon} hint={g.avgScoreHint} />
        <StatCard
          label={g.atRisk}
          value={report.summary.atRisk}
          icon={AlertTriangleIcon}
          hint={format(g.atRiskHint, { days: INACTIVE_DAYS })}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>{report.group.name}</CardTitle>
          <CardDescription>
            {format(g.scope, { lessons: report.lessonsTotal, assignments: report.assignmentsTotal })}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 px-2 sm:px-3">
          {report.courses.length === 0 ? <Notice>{g.noCourses}</Notice> : null}
          {report.students.length === 0 ? (
            <EmptyState icon={UsersRoundIcon} text={g.noStudents} />
          ) : students.length === 0 ? (
            <EmptyState icon={UsersRoundIcon} text={m.common.noResults} />
          ) : (
            <GroupReportTable report={report} students={students} basePath={basePath} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function GroupReportTable({
  report,
  students,
  basePath,
}: {
  report: GroupReport;
  students: GroupReport["students"];
  basePath: string;
}) {
  const g = m.reports.group;
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>{g.student}</TableHead>
          <TableHead className="min-w-40">{g.lessons}</TableHead>
          <TableHead>{g.work}</TableHead>
          <TableHead className="text-right">{g.score}</TableHead>
          <TableHead className="text-right">{g.lastActivity}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {students.map((s) => (
          <TableRow key={s.id}>
            <TableCell className="max-w-[18rem]">
              <Link href={`${basePath}/students/${s.id}`} className="block truncate font-medium hover:underline">
                {s.fullName}
              </Link>
              <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                @{s.username}
                {s.status !== "active" ? <StatusBadge status={s.status} /> : null}
                {s.atRisk ? (
                  <Badge variant="warning" title={format(g.atRiskHint, { days: INACTIVE_DAYS })}>
                    <AlertTriangleIcon aria-hidden /> {g.atRisk}
                  </Badge>
                ) : null}
              </span>
            </TableCell>
            <TableCell>
              <div className="flex items-center gap-2">
                <Meter value={s.progress} className="w-24" />
                <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                  {s.lessonsCompleted} / {report.lessonsTotal}
                </span>
              </div>
            </TableCell>
            <TableCell className="whitespace-nowrap">
              <span className="tabular-nums">
                {s.submitted} / {report.assignmentsTotal}
              </span>
              {s.missing > 0 ? (
                <span className="block text-xs text-destructive">{format(g.missing, { count: s.missing })}</span>
              ) : null}
              {s.needsRevision > 0 ? (
                <span className="block text-xs text-warning">{format(g.revision, { count: s.needsRevision })}</span>
              ) : null}
            </TableCell>
            <TableCell className="text-right whitespace-nowrap tabular-nums">
              {s.scorePercent !== null ? (
                <>
                  <span className="font-semibold">{s.scorePercent}%</span>
                  <span className="block text-xs text-muted-foreground">
                    {formatScore(s.earned)} / {formatScore(s.possible)}
                  </span>
                </>
              ) : (
                <span className="text-muted-foreground">{m.common.none}</span>
              )}
            </TableCell>
            <TableCell className="text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">
              {s.lastActivityAt ? formatDateTime(s.lastActivityAt) : g.noActivity}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

// ---------------------------------------------------------------------
// Kurs hisoboti
// ---------------------------------------------------------------------
export async function CourseReportPage({
  user,
  basePath,
  params,
}: {
  user: SessionUser;
  basePath: string;
  params: SearchParams;
}) {
  const r = m.reports;
  const c = r.course;
  const filters = parseReportFilters(params);
  const courses = await listCourses(user);
  if (courses.length === 0) {
    return (
      <div className="space-y-6">
        <ReportsHeader basePath={basePath} active="courses" carry={{ group: filters.group }} />
        <Card>
          <EmptyState icon={BookOpenIcon} text={user.role === "teacher" ? c.emptyTeacher : c.empty} />
        </Card>
      </div>
    );
  }

  const course = courses.find((x) => x.id === filters.course) ?? courses[0];
  let report = await getCourseReport(course.id, filters.group || null);
  if (report && filters.group && !report.groups.some((x) => x.id === filters.group)) {
    report = await getCourseReport(course.id, null);
  }
  if (!report) notFound();
  const group = report.groups.some((x) => x.id === filters.group) ? filters.group : "";
  const now = await requestTime();

  return (
    <div className="space-y-6">
      <ReportsHeader
        basePath={basePath}
        active="courses"
        carry={{ course: course.id, group }}
        exportHref={`/exports/reports/course${buildQuery({ course: course.id, group })}`}
      />

      <Card className="gap-3 py-4">
        <CardContent className="px-3 sm:px-4">
          <ListToolbar
            selects={[
              {
                name: "course",
                label: r.filters.course,
                value: course.id,
                options: courses.map((x) => ({ value: x.id, label: x.title })),
              },
              {
                name: "group",
                label: r.filters.group,
                value: group,
                options: [
                  { value: "", label: r.filters.allGroups },
                  ...report.groups.map((x) => ({ value: x.id, label: x.name })),
                ],
              },
            ]}
          />
        </CardContent>
      </Card>

      {report.course.status !== "published" ? <Notice>{c.notPublished}</Notice> : null}
      {report.groups.length === 0 ? <Notice>{c.noGroups}</Notice> : null}

      <StatGrid>
        <StatCard label={c.students} value={report.students} icon={UsersRoundIcon} />
        <StatCard label={c.avgProgress} value={pct(report.avgProgress)} icon={BookOpenIcon} />
        <StatCard label={c.completedAll} value={report.completedAll} icon={BarChart3Icon} />
        <StatCard label={c.notStarted} value={report.notStarted} icon={AlertTriangleIcon} />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>{c.lessonsTitle}</CardTitle>
          <CardDescription>{c.lessonsSubtitle}</CardDescription>
        </CardHeader>
        <CardContent className="px-2 sm:px-3">
          {report.lessons.length === 0 ? (
            <EmptyState icon={BookOpenIcon} text={c.noLessons} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{c.lesson}</TableHead>
                  <TableHead className="text-right">{c.opened}</TableHead>
                  <TableHead className="min-w-48">{c.completed}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.lessons.map((lesson) => {
                  const completed = report.students > 0 ? percent(lesson.completed, report.students) : null;
                  return (
                    <TableRow key={lesson.id}>
                      <TableCell className="max-w-[24rem]">
                        <span className="block truncate font-medium">{lesson.title}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {lesson.moduleTitle} › {lesson.topicTitle}
                        </span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {lesson.opened}
                        {report.students > 0 ? (
                          <span className="block text-xs text-muted-foreground">
                            {percent(lesson.opened, report.students)}%
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Meter value={completed} className="w-28" />
                          <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                            {lesson.completed} / {report.students}
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{c.assignmentsTitle}</CardTitle>
          <CardDescription>{c.assignmentsSubtitle}</CardDescription>
        </CardHeader>
        <CardContent className="px-2 sm:px-3">
          {report.assignments.length === 0 ? (
            <EmptyState icon={ClipboardListIcon} text={c.noAssignments} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{c.assignment}</TableHead>
                  <TableHead>{c.due}</TableHead>
                  <TableHead className="text-right">{c.submitted}</TableHead>
                  <TableHead className="text-right">{c.graded}</TableHead>
                  <TableHead className="text-right">{c.revision}</TableHead>
                  <TableHead className="text-right">{c.late}</TableHead>
                  <TableHead className="text-right" title={c.missingHint}>
                    {c.missing}
                  </TableHead>
                  <TableHead className="text-right">{c.avgScore}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.assignments.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="max-w-[20rem]">
                      <span className="block truncate font-medium">{a.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">{a.lessonTitle}</span>
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      <DeadlineLabel dueAt={a.dueAt} now={now} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {a.submitted} / {report.students}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{a.graded}</TableCell>
                    <TableCell className="text-right tabular-nums">{a.needsRevision}</TableCell>
                    <TableCell className="text-right tabular-nums">{a.late}</TableCell>
                    <TableCell className={cn("text-right tabular-nums", a.missing > 0 && "text-destructive")}>
                      {a.missing}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {a.avgPercent !== null ? `${formatScore(a.avgPercent)}%` : m.common.none}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------
// Faollik
// ---------------------------------------------------------------------
export async function ActivityReportPage({
  user,
  basePath,
  params,
}: {
  user: SessionUser;
  basePath: string;
  params: SearchParams;
}) {
  const r = m.reports;
  const filters = parseReportFilters(params);
  const [groups, courses] = await Promise.all([getGroupOptions(), listCourses(user)]);
  const group = groups.some((x) => x.id === filters.group) ? filters.group : "";
  const course = courses.some((x) => x.id === filters.course) ? filters.course : "";
  const activity = await getActivity({
    period: filters.period,
    now: await requestTime(),
    groupId: group || null,
    courseId: course || null,
  });
  if (!activity) notFound();
  const query = { period: filters.period === 30 ? "" : String(filters.period), group, course };

  return (
    <div className="space-y-6">
      <ReportsHeader
        basePath={basePath}
        active="activity"
        carry={{ group, course }}
        exportHref={`/exports/reports/activity${buildQuery(query)}`}
      />

      <Card className="gap-3 py-4">
        <CardContent className="px-3 sm:px-4">
          <ListToolbar
            keep={{}}
            selects={[
              {
                name: "period",
                label: r.filters.period,
                value: String(filters.period),
                options: ACTIVITY_PERIODS.map((p) => ({ value: String(p), label: r.periods[`${p}`] })),
              },
              {
                name: "group",
                label: r.filters.group,
                value: group,
                options: [{ value: "", label: r.filters.allGroups }, ...groups.map((x) => ({ value: x.id, label: x.name }))],
              },
              {
                name: "course",
                label: r.filters.course,
                value: course,
                options: [{ value: "", label: r.filters.allCourses }, ...courses.map((x) => ({ value: x.id, label: x.title }))],
              },
            ]}
          />
        </CardContent>
      </Card>

      <ActivitySection activity={activity} />
    </div>
  );
}

// ---------------------------------------------------------------------
// Oʻquvchi kartasi
// ---------------------------------------------------------------------
export async function StudentReportPage({
  basePath,
  reviewPath,
  studentId,
}: {
  basePath: string;
  /** Ishni ochish uchun, masalan /teacher/submissions */
  reviewPath: string;
  studentId: string;
}) {
  const s = m.reports.student;
  const now = await requestTime();
  const [report, activity] = await Promise.all([
    getStudentReport(studentId),
    getActivity({ period: 30, now, studentId }),
  ]);
  if (!report) notFound();

  const lessonsTotal = report.courses.reduce((sum, c) => sum + c.lessonsTotal, 0);
  const lessonsCompleted = report.courses.reduce((sum, c) => sum + c.lessonsCompleted, 0);
  const graded = report.assignments.filter((a) => a.status === "graded" && a.score !== null);
  const earned = graded.reduce((sum, a) => sum + (a.score ?? 0), 0);
  const possible = graded.reduce((sum, a) => sum + a.maxScore, 0);
  const submitted = report.assignments.filter((a) => a.status !== "not_submitted").length;
  const missing = report.assignments.filter(
    (a) => a.status === "not_submitted" && a.dueAt !== null && Date.parse(a.dueAt) < now,
  ).length;
  const courseTitles = new Map(report.courses.map((c) => [c.id, c.title]));
  const { student } = report;

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <BackLink href={basePath} label={s.back} />
        <PageHeader
          title={student.fullName}
          description={[`@${student.username}`, ...report.groups.map((g) => g.name)].join(" · ")}
          actions={<ExportButton href={`/exports/reports/student/${student.id}`} />}
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {student.status !== "active" ? <StatusBadge status={student.status} /> : null}
          <span>
            {s.lastLogin}: {formatDateTime(student.lastLoginAt)}
          </span>
          <span>
            {s.created}: {formatDate(student.createdAt)}
          </span>
        </div>
      </div>

      <StatGrid>
        <StatCard
          label={s.progress}
          value={pct(lessonsTotal > 0 ? percent(lessonsCompleted, lessonsTotal) : null)}
          icon={BookOpenIcon}
          hint={format(s.progressHint, { completed: lessonsCompleted, total: lessonsTotal })}
        />
        <StatCard
          label={s.avgScore}
          value={pct(possible > 0 ? percent(earned, possible) : null)}
          icon={BarChart3Icon}
          hint={format(s.avgScoreHint, { earned: formatScore(earned), possible: formatScore(possible) })}
        />
        <StatCard
          label={s.submitted}
          value={submitted}
          icon={ClipboardListIcon}
          hint={format(s.submittedHint, { total: report.assignments.length })}
        />
        <StatCard label={s.missing} value={missing} icon={AlertTriangleIcon} hint={s.missingHint} />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>{s.coursesTitle}</CardTitle>
        </CardHeader>
        <CardContent className="px-2 sm:px-3">
          {report.courses.length === 0 ? (
            <EmptyState icon={BookOpenIcon} text={s.noCourses} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{s.course}</TableHead>
                  <TableHead className="min-w-48">{s.lessons}</TableHead>
                  <TableHead>{s.lastLesson}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.courses.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="max-w-[18rem] truncate font-medium">{c.title}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Meter value={c.progress} className="w-28" />
                        <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                          {c.lessonsCompleted} / {c.lessonsTotal}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[18rem]">
                      {c.lastLessonTitle ? (
                        <>
                          <span className="block truncate">{c.lastLessonTitle}</span>
                          <span className="block text-xs text-muted-foreground">{formatDateTime(c.lastViewedAt)}</span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">{m.common.none}</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{s.assignmentsTitle}</CardTitle>
        </CardHeader>
        <CardContent className="px-2 sm:px-3">
          {report.assignments.length === 0 ? (
            <EmptyState icon={ClipboardListIcon} text={s.noAssignments} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{s.assignment}</TableHead>
                  <TableHead>{s.due}</TableHead>
                  <TableHead>{s.status}</TableHead>
                  <TableHead className="text-right">{s.score}</TableHead>
                  <TableHead className="text-right">{s.submittedAt}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.assignments.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="max-w-[20rem]">
                      {a.submissionId ? (
                        <Link href={`${reviewPath}/${a.submissionId}`} className="block truncate font-medium hover:underline">
                          {a.title}
                        </Link>
                      ) : (
                        <span className="block truncate font-medium">{a.title}</span>
                      )}
                      <span className="block truncate text-xs text-muted-foreground">
                        {courseTitles.get(a.courseId) ?? ""} › {a.lessonTitle}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      <DeadlineLabel dueAt={a.dueAt} now={now} showState={a.status === "not_submitted"} />
                    </TableCell>
                    <TableCell>
                      <span className="flex flex-wrap items-center gap-1">
                        <SubmissionStatusBadge status={a.status} />
                        {a.isLate ? <LateBadge /> : null}
                      </span>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap tabular-nums">
                      {a.status === "graded" && a.score !== null ? (
                        <span className="font-semibold">
                          {formatScore(a.score)} / {formatScore(a.maxScore)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">{m.common.none}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                      {a.submittedAt ? formatDateTime(a.submittedAt) : m.common.none}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {activity ? <ActivityCard activity={activity} showPeriod /> : null}
    </div>
  );
}
