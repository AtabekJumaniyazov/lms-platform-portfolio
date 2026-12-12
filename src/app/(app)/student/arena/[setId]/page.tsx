import { ArenaSetPage } from "@/components/arena/student-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.arena.title }));

export default async function StudentArenaSetRoute({ params }: PageProps<"/student/arena/[setId]">) {
  await requireRole("student");
  const { setId } = await params;
  return <ArenaSetPage setId={setId} />;
}
