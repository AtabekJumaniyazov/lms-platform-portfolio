import { RoomsPage } from "@/components/schedule/schedule-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.rooms.title }));

export default async function AdminRoomsRoute() {
  await requireRole("admin");
  return <RoomsPage />;
}
