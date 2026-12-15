import type { NextRequest } from "next/server";
import { getQuizAnswerSheets } from "@/lib/data/quizzes";
import { quizAnswersDocx } from "@/lib/exports/quiz-answers";
import { exportUser, fileName, notFoundResponse } from "@/lib/exports/respond";
import { idSchema } from "@/lib/validation/users";
import { m } from "@/i18n";

// Test javoblari Word (.docx) faylida: birinchi sahifada ballar roʻyxati, keyin har bir
// oʻquvchi alohida sahifada. Doirani quiz_answers_export RPC belgilaydi.
export async function GET(_request: NextRequest, { params }: RouteContext<"/exports/quizzes/[id]/answers">) {
  const user = await exportUser("admin", "teacher");
  if (user instanceof Response) return user;
  const { id } = await params;
  if (!idSchema.safeParse(id).success) return notFoundResponse();
  const data = await getQuizAnswerSheets(id);
  if (!data) return notFoundResponse();
  const bytes = await quizAnswersDocx(data);
  const name = fileName(m.exports.files.quizAnswers, data.assignment.title).replace(/\.xlsx$/, ".docx");
  const ascii = name.replace(/[^\x20-\x7e]/g, "").replace(/["\\]/g, "") || "javoblar.docx";
  return new Response(bytes as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
