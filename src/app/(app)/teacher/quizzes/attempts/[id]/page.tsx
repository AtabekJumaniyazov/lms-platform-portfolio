import { StaffAttemptPage } from "@/components/quizzes/quiz-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.quiz.attemptTitle }));

export default async function TeacherQuizAttemptRoute({ params }: PageProps<"/teacher/quizzes/attempts/[id]">) {
  await requireRole("teacher");
  const { id } = await params;
  return <StaffAttemptPage attemptId={id} base="/teacher" />;
}
