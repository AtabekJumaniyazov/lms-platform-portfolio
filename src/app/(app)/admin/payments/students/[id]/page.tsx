import { notFound } from "next/navigation";
import { StudentPaymentsPage } from "@/components/payments/payments-pages";
import { requireRole } from "@/lib/auth/session";
import { idSchema } from "@/lib/validation/users";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.payments.student.title }));

export default async function AdminStudentPaymentsRoute({ params }: PageProps<"/admin/payments/students/[id]">) {
  await requireRole("admin");
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  return <StudentPaymentsPage studentId={id} audience="admin" />;
}
