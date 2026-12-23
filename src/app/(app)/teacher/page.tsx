import { BookOpenIcon, ClipboardCheckIcon, GraduationCapIcon, UsersRoundIcon } from "lucide-react";
import { PendingReviewsCard } from "@/components/assignments/dashboard-cards";
import { GroupsCard } from "@/components/groups-card";
import { PageHeader, StatCard, StatGrid } from "@/components/page";
import { ActivityCard } from "@/components/reports/activity";
import { ScheduleLink, SessionListCard } from "@/components/schedule/schedule-cards";
import { requireRole } from "@/lib/auth/session";
import { getPendingReviews } from "@/lib/data/assignments";
import { listCourses } from "@/lib/data/courses";
import { getVisibleGroups } from "@/lib/data/groups";
import { getActivity } from "@/lib/data/reports";
import { getSessions } from "@/lib/data/schedule";
import { requestTime } from "@/lib/request";
import { tashkentToday } from "@/lib/schedule/dates";
import { format } from "@/lib/utils";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.dashboard.teacherTitle }));

export default async function TeacherDashboardPage() {
  const user = await requireRole("teacher");
  const now = await requestTime();
  const today = tashkentToday(now);
  const [groups, courses, pending, activity, todaySessions] = await Promise.all([
    getVisibleGroups(),
    listCourses(user),
    getPendingReviews(5),
    // Grafik — qoʻshimcha karta: xato boʻlsa bosh sahifa baribir ochiladi
    getActivity({ period: 30, now }).catch((error: unknown) => {
      console.error("dashboard activity:", error);
      return null;
    }),
    // Jadval kartasi qoʻshimcha: xato boʻlsa bosh sahifa baribir ochiladi
    getSessions({ from: today, to: today }).catch((error: unknown) => {
      console.error("dashboard sessions:", error);
      return [];
    }),
  ]);
  const studentTotal = new Set(groups.flatMap((g) => g.studentIds)).size;
  const d = m.dashboard;

  return (
    <div className="space-y-8">
      <PageHeader title={format(d.greeting, { name: user.fullName })} description={d.teacherTitle} />

      <StatGrid>
        <StatCard label={d.stats.myGroups} value={groups.length} icon={UsersRoundIcon} />
        <StatCard label={d.stats.myStudents} value={studentTotal} icon={GraduationCapIcon} />
        <StatCard
          label={d.stats.courses}
          value={courses.length}
          icon={BookOpenIcon}
          hint={format(m.courses.publishedOf, {
            published: courses.reduce((sum, course) => sum + course.counts.publishedLessons, 0),
            total: courses.reduce((sum, course) => sum + course.counts.lessons, 0),
          })}
        />
        <StatCard label={d.stats.pendingReviews} value={pending.total} icon={ClipboardCheckIcon} />
      </StatGrid>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SessionListCard
          title={d.today.title}
          sessions={todaySessions}
          today={today}
          hrefBase="/teacher/sessions"
          emptyText={d.today.empty}
          action={<ScheduleLink href="/teacher/schedule" />}
        />
        <PendingReviewsCard rows={pending.rows} total={pending.total} basePath="/teacher/submissions" />
      </div>

      <GroupsCard rows={groups} emptyText={d.groupsTable.emptyTeacher} hrefBase="/teacher/groups" />

      {activity ? <ActivityCard activity={activity} href="/teacher/reports/activity" /> : null}
    </div>
  );
}
