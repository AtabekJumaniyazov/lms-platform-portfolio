import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeftIcon, GraduationCapIcon, UsersIcon } from "lucide-react";
import { GroupMembersCard } from "@/components/groups/group-members";
import { PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { getGroupDetail } from "@/lib/data/groups";
import { idSchema } from "@/lib/validation/users";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.nav.myGroups }));

/** Oʻqituvchi uchun faqat koʻrish: RLS faqat oʻzi dars beradigan guruhni koʻrsatadi. */
export default async function TeacherGroupPage({ params }: PageProps<"/teacher/groups/[id]">) {
  await requireRole("teacher");
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const group = await getGroupDetail(id);
  if (!group) notFound();
  const g = m.groups;

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
        <Link href="/teacher/groups">
          <ChevronLeftIcon /> {m.nav.myGroups}
        </Link>
      </Button>

      <PageHeader title={group.name} description={group.description ?? undefined} />

      <div className="grid gap-6 xl:grid-cols-5">
        <div className="xl:col-span-2">
          <GroupMembersCard title={g.teachers} icon={UsersIcon} members={group.teachers} emptyText={g.noTeachers} />
        </div>
        <div className="xl:col-span-3">
          <GroupMembersCard title={g.students} icon={GraduationCapIcon} members={group.students} emptyText={g.noStudents} />
        </div>
      </div>
    </div>
  );
}
