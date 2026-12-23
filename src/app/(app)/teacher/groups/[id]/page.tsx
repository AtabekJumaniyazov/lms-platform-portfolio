import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeftIcon, GraduationCapIcon, UsersIcon } from "lucide-react";
import { GroupMembersCard } from "@/components/groups/group-members";
import { PageHeader } from "@/components/page";
import { TeacherDebtorsCard } from "@/components/payments/payments-pages";
import { GroupScheduleCard, ScheduleLink, SessionListCard } from "@/components/schedule/schedule-cards";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { getGroupDetail } from "@/lib/data/groups";
import { getGroupSessionLists, getGroupSlots } from "@/lib/data/schedule";
import { requestTime } from "@/lib/request";
import { tashkentToday } from "@/lib/schedule/dates";
import { idSchema } from "@/lib/validation/users";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.nav.myGroups }));

/** Oʻqituvchi uchun faqat koʻrish: RLS faqat oʻzi dars beradigan guruhni koʻrsatadi. */
export default async function TeacherGroupPage({ params }: PageProps<"/teacher/groups/[id]">) {
  await requireRole("teacher");
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const [group, now] = await Promise.all([getGroupDetail(id), requestTime()]);
  if (!group) notFound();
  const today = tashkentToday(now);
  const [slots, sessions] = await Promise.all([getGroupSlots(group.id), getGroupSessionLists(group.id, today)]);
  const g = m.groups;
  const up = m.schedule.upcoming;

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
        <Link href="/teacher/groups">
          <ChevronLeftIcon /> {m.nav.myGroups}
        </Link>
      </Button>

      <PageHeader title={group.name} description={group.description ?? undefined} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        <div className="xl:col-span-2">
          <GroupMembersCard title={g.teachers} icon={UsersIcon} members={group.teachers} emptyText={g.noTeachers} />
        </div>
        <div className="xl:col-span-3">
          <GroupMembersCard title={g.students} icon={GraduationCapIcon} members={group.students} emptyText={g.noStudents} />
          <div className="mt-6">
            <TeacherDebtorsCard groupId={group.id} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <GroupScheduleCard groupId={group.id} slots={slots} today={today} />
        <SessionListCard
          title={up.title}
          description={up.description}
          sessions={sessions.upcoming}
          today={today}
          hrefBase="/teacher/sessions"
          emptyText={up.empty}
          showDate
          action={<ScheduleLink href={`/teacher/schedule?group=${group.id}`} />}
        />
        <SessionListCard
          title={up.recentTitle}
          sessions={sessions.recent}
          today={today}
          hrefBase="/teacher/sessions"
          emptyText={up.recentEmpty}
          showDate
          action={<ScheduleLink href={`/teacher/reports/attendance?group=${group.id}`} label={m.reports.tabs.attendance} />}
        />
      </div>
    </div>
  );
}
