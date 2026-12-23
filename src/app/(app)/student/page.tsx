import Link from "next/link";
import { BookOpenIcon, ChevronRightIcon, ClipboardListIcon, UsersIcon, UsersRoundIcon } from "lucide-react";
import { UpcomingAssignmentsCard } from "@/components/assignments/dashboard-cards";
import { ProgressBar } from "@/components/courses/course-badges";
import { GroupsCard } from "@/components/groups-card";
import { ScheduleLink, SessionListCard } from "@/components/schedule/schedule-cards";
import { EmptyState, PageHeader, StatCard, StatGrid } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { deadlineState, isTodo } from "@/lib/assignments/status";
import { requireRole } from "@/lib/auth/session";
import { requestTime } from "@/lib/request";
import { getMyAssignments } from "@/lib/data/assignments";
import { listStudentCourses } from "@/lib/data/courses";
import { getVisibleGroups } from "@/lib/data/groups";
import { getSessions } from "@/lib/data/schedule";
import { addDays, tashkentToday } from "@/lib/schedule/dates";
import { format } from "@/lib/utils";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.dashboard.studentTitle }));

export default async function StudentDashboardPage() {
  const user = await requireRole("student");
  const now = await requestTime();
  const today = tashkentToday(now);
  const [groups, courses, assignments, nextSessions] = await Promise.all([
    getVisibleGroups(),
    listStudentCourses(),
    getMyAssignments(),
    // Jadval kartasi qoʻshimcha: xato boʻlsa bosh sahifa baribir ochiladi
    getSessions({ from: today, to: addDays(today, 6) }).catch((error: unknown) => {
      console.error("dashboard sessions:", error);
      return [];
    }),
  ]);
  const teacherCount = new Set(groups.flatMap((g) => g.teachers)).size;
  const todo = assignments
    .filter((x) => isTodo({ status: x.status, dueAt: x.dueAt, allowLate: x.allowLate, now }))
    .sort((x, y) => (x.dueAt ?? "9999").localeCompare(y.dueAt ?? "9999"));
  const overdue = todo.filter((x) => deadlineState(x.dueAt, now) === "overdue").length;
  const d = m.dashboard;
  const c = m.courses;

  return (
    <div className="space-y-8">
      <PageHeader title={format(d.greeting, { name: user.fullName })} description={d.studentTitle} />

      <StatGrid>
        <StatCard label={d.stats.myGroups} value={groups.length} icon={UsersRoundIcon} />
        <StatCard label={d.stats.myTeachers} value={teacherCount} icon={UsersIcon} />
        <StatCard label={d.stats.courses} value={courses.length} icon={BookOpenIcon} />
        <StatCard
          label={d.stats.todoAssignments}
          value={todo.length}
          icon={ClipboardListIcon}
          hint={overdue > 0 ? format(d.stats.overdueOf, { count: overdue }) : undefined}
        />
      </StatGrid>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle>{d.continueLearning}</CardTitle>
            {courses.length > 0 ? (
              <Button asChild variant="ghost" size="sm" className="-my-1">
                <Link href="/student/courses">
                  {d.viewAll} <ChevronRightIcon />
                </Link>
              </Button>
            ) : null}
          </CardHeader>
          <CardContent>
            {courses.length === 0 ? (
              <EmptyState icon={BookOpenIcon} text={c.emptyStudent} />
            ) : (
              <ul className="divide-y">
                {courses.slice(0, 4).map((course) => {
                  const finished = course.total > 0 && course.completed >= course.total;
                  const href = course.nextLessonId
                    ? `/student/courses/${course.id}/lessons/${course.nextLessonId}`
                    : `/student/courses/${course.id}`;
                  return (
                    <li key={course.id} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <Link href={`/student/courses/${course.id}`} className="block truncate font-medium hover:underline">
                          {course.title}
                        </Link>
                        <ProgressBar done={course.completed} total={course.total} label={course.title} />
                        <p className="text-xs text-muted-foreground">
                          {course.total > 0 ? format(c.progress, { done: course.completed, total: course.total }) : c.noLessonsYet}
                        </p>
                      </div>
                      {course.total > 0 ? (
                        <Button asChild size="sm" variant={finished ? "outline" : "default"}>
                          <Link href={finished ? `/student/courses/${course.id}` : href}>
                            {finished ? c.review : course.lastViewedAt ? c.continue : c.start}
                          </Link>
                        </Button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
        <UpcomingAssignmentsCard items={todo.slice(0, 5)} now={now} />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SessionListCard
          title={d.nextSessions.title}
          sessions={nextSessions.slice(0, 6)}
          today={today}
          hrefBase={null}
          emptyText={d.nextSessions.empty}
          showDate
          audience="student"
          action={<ScheduleLink href="/student/schedule" label={d.nextSessions.schedule} />}
        />
        <GroupsCard rows={groups} emptyText={d.groupsTable.emptyStudent} showStudents={false} />
      </div>
    </div>
  );
}
