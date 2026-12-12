import { StudentPaymentsPage } from "@/components/payments/payments-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.payments.my.title }));

export default async function StudentPaymentsRoute() {
  const user = await requireRole("student");
  return <StudentPaymentsPage studentId={user.id} audience="student" />;
}
