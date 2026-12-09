import { getStudentReport } from "@/lib/data/reports";
import { exportUser, fileName, notFoundResponse, xlsxResponse } from "@/lib/exports/respond";
import { studentReportSheets } from "@/lib/exports/sheets";
import { idSchema } from "@/lib/validation/users";
import { m } from "@/i18n";

export async function GET(_request: Request, { params }: RouteContext<"/exports/reports/student/[id]">) {
  const user = await exportUser("admin", "teacher");
  if (user instanceof Response) return user;
  const { id } = await params;
  if (!idSchema.safeParse(id).success) return notFoundResponse();
  const report = await getStudentReport(id);
  if (!report) return notFoundResponse();
  return xlsxResponse(
    studentReportSheets(report),
    fileName(m.exports.files.studentReport, report.student.username),
    report.student.fullName,
  );
}
