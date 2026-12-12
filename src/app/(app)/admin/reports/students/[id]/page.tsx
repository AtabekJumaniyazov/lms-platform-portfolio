import { notFound } from "next/navigation";
import { StudentReportPage } from "@/components/reports/report-pages";
import { requireRole } from "@/lib/auth/session";
import { idSchema } from "@/lib/validation/users";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.reports.student.title }));

export default async function AdminStudentReportRoute({ params }: PageProps<"/admin/reports/students/[id]">) {
  await requireRole("admin");
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  return <StudentReportPage basePath="/admin/reports" reviewPath="/admin/submissions" studentId={id} paymentsHref={`/admin/payments/students/${id}`} />;
}
