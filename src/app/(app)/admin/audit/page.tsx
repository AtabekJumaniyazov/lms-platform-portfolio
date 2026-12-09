import { AuditPage } from "@/components/audit/audit-page";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.audit.title }));

export default async function AdminAuditRoute({ searchParams }: PageProps<"/admin/audit">) {
  const user = await requireRole("admin");
  return <AuditPage user={user} params={await searchParams} pathname="/admin/audit" />;
}
