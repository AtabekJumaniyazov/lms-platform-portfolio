import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeftIcon, GraduationCapIcon, UsersIcon } from "lucide-react";
import { AddMembersButton, GroupHeaderActions } from "@/components/groups/group-dialogs";
import { GroupMembersCard } from "@/components/groups/group-members";
import { PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { BulkCreateButton, CreateUserButton } from "@/components/users/user-dialogs";
import { requireRole } from "@/lib/auth/session";
import { getGroupDetail, getGroupOptions } from "@/lib/data/groups";
import { idSchema } from "@/lib/validation/users";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.groups.title }));

export default async function AdminGroupPage({ params }: PageProps<"/admin/groups/[id]">) {
  await requireRole("admin");
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const [group, groups] = await Promise.all([getGroupDetail(id), getGroupOptions()]);
  if (!group) notFound();
  const g = m.groups;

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
      </div>

      <div className="grid gap-6 xl:grid-cols-5">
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
    </div>
  );
}
