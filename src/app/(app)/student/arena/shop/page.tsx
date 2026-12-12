import { ArenaShopPage } from "@/components/arena/student-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.arena.shop }));

export default async function StudentArenaShopRoute() {
  const user = await requireRole("student");
  return <ArenaShopPage user={user} />;
}
