import { GroupsTable } from "@/components/groups-card";
import { PageHeader } from "@/components/page";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { getVisibleGroups } from "@/lib/data/groups";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.nav.myGroups }));

export default async function TeacherGroupsPage() {
  await requireRole("teacher");
  const groups = await getVisibleGroups();
  const g = m.groups;

  return (
    <div className="space-y-6">
      <PageHeader title={m.nav.myGroups} description={g.teacherSubtitle} />
      <Card className="py-3">
        <CardContent className="px-2 sm:px-3">
          <GroupsTable rows={groups} emptyText={g.emptyTeacher} hrefBase="/teacher/groups" />
        </CardContent>
      </Card>
    </div>
  );
}
