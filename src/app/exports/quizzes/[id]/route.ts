import type { NextRequest } from "next/server";
import { getQuizAnswerSheets, getQuizResults } from "@/lib/data/quizzes";
import { quizAnswerSheet } from "@/lib/exports/quiz-answers";
import { exportUser, fileName, notFoundResponse, xlsxResponse } from "@/lib/exports/respond";
import { quizResultSheets } from "@/lib/exports/sheets";
import { idSchema } from "@/lib/validation/users";
import { m } from "@/i18n";

// Test natijalari: oʻquvchilar (eng yaxshi ball), urinishlar, savollar statistikasi va javoblar.
// Doirani quiz_results RPC belgilaydi (oʻqituvchi — oʻz guruhlari, admin — markaz).
export async function GET(_request: NextRequest, { params }: RouteContext<"/exports/quizzes/[id]">) {
  const user = await exportUser("admin", "teacher");
  if (user instanceof Response) return user;
  const { id } = await params;
  if (!idSchema.safeParse(id).success) return notFoundResponse();
  const [results, answers] = await Promise.all([getQuizResults(id), getQuizAnswerSheets(id)]);
  if (!results) return notFoundResponse();
  return xlsxResponse(
    answers ? [...quizResultSheets(results), quizAnswerSheet(answers)] : quizResultSheets(results),
    fileName(m.exports.files.quizResults, results.assignment.title),
    results.assignment.title,
  );
}
