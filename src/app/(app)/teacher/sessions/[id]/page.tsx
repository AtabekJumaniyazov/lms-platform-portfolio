import { notFound } from "next/navigation";
import { StaffSessionPage } from "@/components/schedule/schedule-pages";
import { requireRole } from "@/lib/auth/session";
import { idSchema } from "@/lib/validation/users";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.schedule.session.title }));

/** Oʻqituvchi: faqat oʻz guruhining mashgʻuloti (session_detail RLS bilan cheklangan). */
export default async function TeacherSessionRoute({ params }: PageProps<"/teacher/sessions/[id]">) {
  const user = await requireRole("teacher");
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  return <StaffSessionPage user={user} sessionId={id} />;
}
