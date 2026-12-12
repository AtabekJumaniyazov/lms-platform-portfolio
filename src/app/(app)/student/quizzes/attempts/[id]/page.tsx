import { StudentAttemptPage } from "@/components/quizzes/quiz-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.quiz.attemptTitle }));

export default async function StudentQuizAttemptRoute({ params }: PageProps<"/student/quizzes/attempts/[id]">) {
  await requireRole("student");
  const { id } = await params;
  return <StudentAttemptPage attemptId={id} />;
}
