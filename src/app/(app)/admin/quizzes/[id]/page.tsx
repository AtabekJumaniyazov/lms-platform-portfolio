import { QuizEditorPage } from "@/components/quizzes/quiz-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.quiz.editor }));

export default async function AdminQuizEditorRoute({ params }: PageProps<"/admin/quizzes/[id]">) {
  const user = await requireRole("admin");
  const { id } = await params;
  return <QuizEditorPage user={user} assignmentId={id} base="/admin" />;
}
