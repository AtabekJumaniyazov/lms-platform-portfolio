import { GroupsTable } from "@/components/groups-card";
import { CreateGroupButton } from "@/components/groups/group-dialogs";
import { PageHeader } from "@/components/page";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { getVisibleGroups } from "@/lib/data/groups";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.groups.title }));

export default async function AdminGroupsPage() {
  const user = await requireRole("admin");
  const groups = await getVisibleGroups();
  const g = m.groups;

  return (
    <div className="space-y-6">
      <PageHeader title={g.title} description={user.organizationName ?? g.subtitle} actions={<CreateGroupButton />} />
      <Card className="py-3">
        <CardContent className="px-2 sm:px-3">
          <GroupsTable rows={groups} emptyText={g.empty} showCreated hrefBase="/admin/groups" />
        </CardContent>
      </Card>
    </div>
  );
}
