import { ArenaHomePage } from "@/components/arena/student-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.arena.title }));

export default async function StudentArenaRoute() {
  const user = await requireRole("student");
  return <ArenaHomePage user={user} />;
}
