import { AdminTelegramPage } from "@/components/telegram/telegram-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.telegram.web.adminTitle }));

export default async function AdminTelegramRoute({ searchParams }: PageProps<"/admin/telegram">) {
  await requireRole("admin");
  const query = await searchParams;
  const tab = query.tab === "links" ? "links" : query.tab === "invites" ? "invites" : "announcements";
  const q = (typeof query.q === "string" ? query.q : "").trim().slice(0, 80);
  return <AdminTelegramPage tab={tab} q={q} />;
}
