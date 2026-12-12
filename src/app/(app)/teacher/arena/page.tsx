import { StaffArenaPage } from "@/components/arena/staff-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.arena.title }));

export default async function TeacherArenaRoute() {
  const user = await requireRole("teacher");
  return <StaffArenaPage user={user} base="/teacher" />;
}
