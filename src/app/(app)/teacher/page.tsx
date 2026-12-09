import { BookOpenIcon, ClipboardCheckIcon, GraduationCapIcon, UsersRoundIcon } from "lucide-react";
import { PendingReviewsCard } from "@/components/assignments/dashboard-cards";
import { GroupsCard } from "@/components/groups-card";
import { PageHeader, StatCard, StatGrid } from "@/components/page";
import { ActivityCard } from "@/components/reports/activity";
import { requireRole } from "@/lib/auth/session";
import { getPendingReviews } from "@/lib/data/assignments";
import { listCourses } from "@/lib/data/courses";
import { getVisibleGroups } from "@/lib/data/groups";
import { getActivity } from "@/lib/data/reports";
import { requestTime } from "@/lib/request";
import { format } from "@/lib/utils";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.dashboard.teacherTitle }));

export default async function TeacherDashboardPage() {
  const user = await requireRole("teacher");
  const now = await requestTime();
  const [groups, courses, pending, activity] = await Promise.all([
    getVisibleGroups(),
    listCourses(user),
    getPendingReviews(5),
    // Grafik — qoʻshimcha karta: xato boʻlsa bosh sahifa baribir ochiladi
    getActivity({ period: 30, now }).catch((error: unknown) => {
      console.error("dashboard activity:", error);
      return null;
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

      <div className="grid gap-6 lg:grid-cols-2">
        <PendingReviewsCard rows={pending.rows} total={pending.total} basePath="/teacher/submissions" />
        <GroupsCard rows={groups} emptyText={d.groupsTable.emptyTeacher} hrefBase="/teacher/groups" />
      </div>

      {activity ? <ActivityCard activity={activity} href="/teacher/reports/activity" /> : null}
    </div>
  );
}
