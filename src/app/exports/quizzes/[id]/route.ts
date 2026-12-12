import type { NextRequest } from "next/server";
import { getQuizResults } from "@/lib/data/quizzes";
import { exportUser, fileName, notFoundResponse, xlsxResponse } from "@/lib/exports/respond";
import { quizResultSheets } from "@/lib/exports/sheets";
import { idSchema } from "@/lib/validation/users";
import { m } from "@/i18n";

// Test natijalari: oʻquvchilar (eng yaxshi ball), urinishlar va savollar statistikasi.
// Doirani quiz_results RPC belgilaydi (oʻqituvchi — oʻz guruhlari, admin — markaz).
export async function GET(_request: NextRequest, { params }: RouteContext<"/exports/quizzes/[id]">) {
  const user = await exportUser("admin", "teacher");
  if (user instanceof Response) return user;
  const { id } = await params;
  if (!idSchema.safeParse(id).success) return notFoundResponse();
  const results = await getQuizResults(id);
  if (!results) return notFoundResponse();
  return xlsxResponse(
    quizResultSheets(results),
    fileName(m.exports.files.quizResults, results.assignment.title),
    results.assignment.title,
  );
}
