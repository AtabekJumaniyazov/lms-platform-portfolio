import { QuizResultsPage } from "@/components/quizzes/quiz-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.quiz.results }));

export default async function TeacherQuizResultsRoute({ params }: PageProps<"/teacher/quizzes/[id]/results">) {
  const user = await requireRole("teacher");
  const { id } = await params;
  return <QuizResultsPage user={user} assignmentId={id} base="/teacher" />;
}
