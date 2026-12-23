import Link from "next/link";
import {
  BookOpenIcon,
  CalendarDaysIcon,
  ChevronRightIcon,
  GraduationCapIcon,
  PercentIcon,
  UsersIcon,
  UsersRoundIcon,
  WalletIcon,
  BanknoteIcon,
} from "lucide-react";
import { GroupsCard } from "@/components/groups-card";
import { PageHeader, StatCard, StatGrid } from "@/components/page";
import { ActivityCard } from "@/components/reports/activity";
import { JudgeUsageCard } from "@/components/reports/judge-usage";
import { ScheduleLink, SessionListCard } from "@/components/schedule/schedule-cards";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { getVisibleGroups } from "@/lib/data/groups";
import { getActivity } from "@/lib/data/reports";
import { getTuitionOverview } from "@/lib/data/payments";
import { getAttendanceOverview, getSessions } from "@/lib/data/schedule";
import { formatMoney } from "@/lib/payments/money";
import { requestTime } from "@/lib/request";
import { attendanceRate } from "@/lib/schedule/attendance";
import { tashkentToday } from "@/lib/schedule/dates";
import { createClient } from "@/lib/supabase/server";
import { format } from "@/lib/utils";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.dashboard.adminTitle }));

export default async function AdminDashboardPage() {
  const user = await requireRole("admin");
  const orgId = user.organizationId!;
  const supabase = await createClient();
  const countProfiles = (role: "teacher" | "student") =>
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", orgId)
      .eq("role", role)
      .eq("status", "active");

  const now = await requestTime();
  const today = tashkentToday(now);
  // Jadval kartalari qoʻshimcha: xato boʻlsa bosh sahifa baribir ochiladi
  const optional = <T,>(label: string, fallback: T) => (error: unknown) => {
    console.error(`dashboard ${label}:`, error);
    return fallback;
  };
  const [teachers, students, courses, groups, activity, overview, todaySessions, tuition] = await Promise.all([
    countProfiles("teacher"),
    countProfiles("student"),
    supabase.from("courses").select("id", { count: "exact", head: true }).eq("organization_id", orgId),
    getVisibleGroups(),
    // Grafik — qoʻshimcha karta: xato boʻlsa bosh sahifa baribir ochiladi
    getActivity({ period: 30, now }).catch((error: unknown) => {
      console.error("dashboard activity:", error);
      return null;
    }),
    getAttendanceOverview(today).catch(optional("attendance", null)),
    getSessions({ from: today, to: today }).catch(optional("sessions", [])),
    getTuitionOverview().catch(optional("tuition", null)),
  ]);
  const d = m.dashboard;
  const rate = overview ? attendanceRate(overview.counts) : null;

  return (
    <div className="space-y-8">
      <PageHeader title={format(d.greeting, { name: user.fullName })} description={user.organizationName ?? d.adminTitle} />

      <StatGrid>
        <StatCard label={d.stats.teachers} value={teachers.count ?? 0} icon={UsersIcon} />
        <StatCard label={d.stats.students} value={students.count ?? 0} icon={GraduationCapIcon} />
        <StatCard label={d.stats.groups} value={groups.length} icon={UsersRoundIcon} />
        <StatCard label={d.stats.courses} value={courses.count ?? 0} icon={BookOpenIcon} />
        <StatCard
          label={d.stats.sessionsToday}
          value={overview?.today ?? 0}
          icon={CalendarDaysIcon}
          hint={overview && overview.todayCancelled > 0 ? format(d.stats.sessionsTodayHint, { count: overview.todayCancelled }) : undefined}
        />
        <StatCard
          label={d.stats.attendanceRate}
          value={rate === null ? m.common.none : `${rate}%`}
          icon={PercentIcon}
          hint={overview && overview.unmarked > 0 ? format(d.stats.attendanceRateHint, { count: overview.unmarked }) : undefined}
        />
        <StatCard
          label={d.stats.collected}
          value={formatMoney(tuition?.collected ?? 0)}
          icon={BanknoteIcon}
          hint={tuition ? format(d.stats.collectedHint, { amount: formatMoney(tuition.charged) }) : undefined}
        />
        <StatCard
          label={d.stats.debt}
          value={formatMoney(tuition?.debt ?? 0)}
          icon={WalletIcon}
          hint={tuition ? format(d.stats.debtHint, { count: tuition.debtors }) : undefined}
        />
      </StatGrid>

      <JudgeUsageCard />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SessionListCard
          title={d.today.title}
          sessions={todaySessions}
          today={today}
          hrefBase="/admin/sessions"
          emptyText={d.today.empty}
          action={<ScheduleLink href="/admin/schedule" />}
        />
        <GroupsCard
          rows={groups}
          emptyText={m.groups.empty}
          hrefBase="/admin/groups"
          action={
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/groups">
                {d.viewAll} <ChevronRightIcon />
              </Link>
            </Button>
          }
        />
      </div>

      {activity ? <ActivityCard activity={activity} href="/admin/reports/activity" /> : null}
    </div>
  );
}
