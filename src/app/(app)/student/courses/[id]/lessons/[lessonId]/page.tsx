import { notFound } from "next/navigation";
import { LessonReader } from "@/components/courses/lesson-reader";
import { requireRole } from "@/lib/auth/session";
import { requestTime } from "@/lib/request";
import { signedVideoUrl } from "@/lib/courses/storage";
import { getLessonAssignmentItems } from "@/lib/data/assignments";
import {
  getCourse,
  getCourseOutline,
  getLesson,
  getLessonMaterials,
  getMyProgress,
  getMyReadMinutes,
  getUploadLimits,
  publishedOnly,
} from "@/lib/data/courses";
import { idSchema } from "@/lib/validation/users";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.nav.myCourses }));

export default async function StudentLessonPage({ params }: PageProps<"/student/courses/[id]/lessons/[lessonId]">) {
  const user = await requireRole("student");
  const { id, lessonId } = await params;
  if (!idSchema.safeParse(id).success || !idSchema.safeParse(lessonId).success) notFound();

  // RLS: oʻquvchi faqat oʻz guruhiga ochilgan kursning nashr qilingan darsini koʻradi
  const [course, lesson] = await Promise.all([getCourse(id, user), getLesson(lessonId)]);
  if (!course || !lesson || lesson.courseId !== course.id) notFound();

  const [outline, progress, materials, limits, videoUrl, assignments, now, readMinutes] = await Promise.all([
    getCourseOutline(course.id).then(publishedOnly),
    getMyProgress(course.id, user.id),
    getLessonMaterials(lesson.id),
    getUploadLimits(),
    lesson.videoProvider === "upload" && lesson.videoPath ? signedVideoUrl(lesson.videoPath) : Promise.resolve(null),
    getLessonAssignmentItems(lesson.id, user.id),
    requestTime(),
    getMyReadMinutes(lesson.id),
  ]);

  return (
    <LessonReader
      lesson={{ ...lesson, minReadMinutes: readMinutes }}
      materials={materials}
      videoUrl={videoUrl}
      outline={outline}
      lessonHref={`/student/courses/${course.id}/lessons`}
      mode="student"
      progress={progress}
      completeRatio={limits.videoCompleteRatio}
      back={{ href: `/student/courses/${course.id}`, label: course.title }}
      assignments={{ items: assignments, now }}
    />
  );
}
