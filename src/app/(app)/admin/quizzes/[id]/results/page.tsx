import { QuizResultsPage } from "@/components/quizzes/quiz-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.quiz.results }));

export default async function AdminQuizResultsRoute({ params }: PageProps<"/admin/quizzes/[id]/results">) {
  const user = await requireRole("admin");
  const { id } = await params;
  return <QuizResultsPage user={user} assignmentId={id} base="/admin" />;
}
