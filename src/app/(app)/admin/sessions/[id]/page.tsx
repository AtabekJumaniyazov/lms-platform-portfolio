import { notFound } from "next/navigation";
import { StaffSessionPage } from "@/components/schedule/schedule-pages";
import { requireRole } from "@/lib/auth/session";
import { idSchema } from "@/lib/validation/users";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.schedule.session.title }));

export default async function AdminSessionRoute({ params }: PageProps<"/admin/sessions/[id]">) {
  const user = await requireRole("admin");
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  return <StaffSessionPage user={user} sessionId={id} />;
}
