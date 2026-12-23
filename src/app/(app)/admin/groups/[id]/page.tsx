import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeftIcon, GraduationCapIcon, UsersIcon } from "lucide-react";
import { AddMembersButton, GroupHeaderActions } from "@/components/groups/group-dialogs";
import { GroupMembersCard } from "@/components/groups/group-members";
import { PageHeader } from "@/components/page";
import { GroupFeeCard } from "@/components/payments/fee-card";
import { GroupScheduleCard, ScheduleLink, SessionListCard } from "@/components/schedule/schedule-cards";
import { AddSessionButton } from "@/components/schedule/session-dialogs";
import { Button } from "@/components/ui/button";
import { BulkCreateButton, CreateUserButton } from "@/components/users/user-dialogs";
import { requireRole } from "@/lib/auth/session";
import { getGroupDetail, getGroupOptions } from "@/lib/data/groups";
import { getGroupSessionLists, getGroupSlots, getRoomOptions } from "@/lib/data/schedule";
import { requestTime } from "@/lib/request";
import { tashkentToday } from "@/lib/schedule/dates";
import { idSchema } from "@/lib/validation/users";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.groups.title }));

export default async function AdminGroupPage({ params }: PageProps<"/admin/groups/[id]">) {
  await requireRole("admin");
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const [group, groups, now] = await Promise.all([getGroupDetail(id), getGroupOptions(), requestTime()]);
  if (!group) notFound();
  const today = tashkentToday(now);
  const [slots, rooms, sessions] = await Promise.all([
    getGroupSlots(group.id),
    getRoomOptions(),
    getGroupSessionLists(group.id, today),
  ]);
  const g = m.groups;
  const up = m.schedule.upcoming;

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
        <Link href="/admin/groups">
          <ChevronLeftIcon /> {g.title}
        </Link>
      </Button>

      <PageHeader
        title={group.name}
        description={group.description ?? undefined}
        actions={<GroupHeaderActions group={{ id: group.id, name: group.name, description: group.description }} />}
      />

      <div className="flex flex-wrap gap-2">
        <AddMembersButton groupId={group.id} />
        <CreateUserButton variant="member" groups={groups} defaultGroupId={group.id} label={m.users.add} />
        <BulkCreateButton groups={groups} defaultGroupId={group.id} />
        <AddSessionButton
          groups={[{ id: group.id, name: group.name }]}
          rooms={rooms}
          today={today}
          defaultGroupId={group.id}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        <div className="xl:col-span-2">
          <GroupMembersCard
            title={g.teachers}
            icon={UsersIcon}
            members={group.teachers}
            emptyText={g.noTeachers}
            manage={{ groupId: group.id, groupName: group.name }}
          />
        </div>
        <div className="xl:col-span-3">
          <GroupMembersCard
            title={g.students}
            icon={GraduationCapIcon}
            members={group.students}
            emptyText={g.noStudents}
            manage={{ groupId: group.id, groupName: group.name }}
          />
        </div>
      </div>

      <GroupFeeCard group={{ id: group.id, name: group.name, students: group.students }} today={today} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <GroupScheduleCard groupId={group.id} slots={slots} today={today} manage={{ rooms }} />
        <SessionListCard
          title={up.title}
          description={up.description}
          sessions={sessions.upcoming}
          today={today}
          hrefBase="/admin/sessions"
          emptyText={up.empty}
          showDate
          action={<ScheduleLink href={`/admin/schedule?group=${group.id}`} />}
        />
        <SessionListCard
          title={up.recentTitle}
          sessions={sessions.recent}
          today={today}
          hrefBase="/admin/sessions"
          emptyText={up.recentEmpty}
          showDate
          action={<ScheduleLink href={`/admin/reports/attendance?group=${group.id}`} label={m.reports.tabs.attendance} />}
        />
      </div>
    </div>
  );
}
