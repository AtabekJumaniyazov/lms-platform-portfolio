import Link from "next/link";
import { BookOpenIcon, ChevronRightIcon, GraduationCapIcon, UsersIcon, UsersRoundIcon } from "lucide-react";
import { GroupsCard } from "@/components/groups-card";
import { PageHeader, StatCard, StatGrid } from "@/components/page";
import { ActivityCard } from "@/components/reports/activity";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { getVisibleGroups } from "@/lib/data/groups";
import { getActivity } from "@/lib/data/reports";
import { requestTime } from "@/lib/request";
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
  const [teachers, students, courses, groups, activity] = await Promise.all([
    countProfiles("teacher"),
    countProfiles("student"),
    supabase.from("courses").select("id", { count: "exact", head: true }).eq("organization_id", orgId),
    getVisibleGroups(),
    // Grafik — qoʻshimcha karta: xato boʻlsa bosh sahifa baribir ochiladi
    getActivity({ period: 30, now }).catch((error: unknown) => {
      console.error("dashboard activity:", error);
      return null;
    }),
  ]);
  const d = m.dashboard;

  return (
    <div className="space-y-8">
      <PageHeader title={format(d.greeting, { name: user.fullName })} description={user.organizationName ?? d.adminTitle} />

      <StatGrid>
        <StatCard label={d.stats.teachers} value={teachers.count ?? 0} icon={UsersIcon} />
        <StatCard label={d.stats.students} value={students.count ?? 0} icon={GraduationCapIcon} />
        <StatCard label={d.stats.groups} value={groups.length} icon={UsersRoundIcon} />
        <StatCard label={d.stats.courses} value={courses.count ?? 0} icon={BookOpenIcon} />
      </StatGrid>

      {activity ? <ActivityCard activity={activity} href="/admin/reports/activity" /> : null}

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
  );
}
