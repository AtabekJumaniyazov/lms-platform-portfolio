import "server-only";
import type { SessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { Enums } from "@/types/database";

// Barcha soʻrovlar foydalanuvchi sessiyasi bilan: kim nimani koʻrishini RLS hal qiladi.

export type CourseStatus = Enums<"course_status">;
export type VideoProvider = Enums<"video_provider">;
export type Person = { id: string; fullName: string };
export type NamedRef = { id: string; name: string };

export type CourseCounts = { modules: number; topics: number; lessons: number; publishedLessons: number };

export type CourseSummary = {
  id: string;
  organizationId: string;
  title: string;
  description: string | null;
  status: CourseStatus;
  updatedAt: string;
  publishedAt: string | null;
  teachers: Person[];
  groups: NamedRef[];
  /** Kursga biriktirilgan, lekin joriy foydalanuvchiga koʻrinmaydigan guruhlar soni. */
  hiddenGroups: number;
  canEdit: boolean;
  counts: CourseCounts;
};

const COURSE_COLUMNS =
  "id, organization_id, title, description, status, updated_at, published_at, " +
  "course_teachers(teacher_id, teacher:profiles!course_teachers_teacher_id_fkey(full_name)), " +
  "course_groups(group_id, grp:groups(name))";

type CourseRow = {
  id: string;
  organization_id: string;
  title: string;
  description: string | null;
  status: CourseStatus;
  updated_at: string;
  published_at: string | null;
  course_teachers: { teacher_id: string; teacher: { full_name: string } | null }[];
  course_groups: { group_id: string; grp: { name: string } | null }[];
};

const EMPTY_COUNTS: CourseCounts = { modules: 0, topics: 0, lessons: 0, publishedLessons: 0 };
const byName = (a: { fullName?: string; name?: string }, b: { fullName?: string; name?: string }) =>
  (a.fullName ?? a.name ?? "").localeCompare(b.fullName ?? b.name ?? "");

function toSummary(row: CourseRow, user: SessionUser, counts: Map<string, CourseCounts>): CourseSummary {
  const teachers = row.course_teachers
    .filter((t) => t.teacher !== null)
    .map((t) => ({ id: t.teacher_id, fullName: t.teacher!.full_name }))
    .sort(byName);
  const groups = row.course_groups
    .filter((g) => g.grp !== null)
    .map((g) => ({ id: g.group_id, name: g.grp!.name }))
    .sort(byName);
  const canEdit =
    user.role === "admin" || user.role === "super_admin"
      ? true
      : user.role === "teacher" && row.course_teachers.some((t) => t.teacher_id === user.id);
  return {
    id: row.id,
    organizationId: row.organization_id,
    title: row.title,
    description: row.description,
    status: row.status,
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
    teachers,
    groups,
    hiddenGroups: row.course_groups.length - groups.length,
    canEdit,
    counts: counts.get(row.id) ?? EMPTY_COUNTS,
  };
}

async function contentCounts(): Promise<Map<string, CourseCounts>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("course_content_counts");
  if (error) throw new Error(error.message);
  return new Map(
    data.map((c) => [
      c.course_id,
      { modules: c.modules, topics: c.topics, lessons: c.lessons, publishedLessons: c.published_lessons },
    ]),
  );
}

/** Admin — markazning barcha kurslari; oʻqituvchi — tahrirlaydigan va guruhlariga biriktirilganlari. */
export async function listCourses(user: SessionUser): Promise<CourseSummary[]> {
  const supabase = await createClient();
  const [{ data, error }, counts] = await Promise.all([
    supabase.from("courses").select(COURSE_COLUMNS).order("title").overrideTypes<CourseRow[], { merge: false }>(),
    contentCounts(),
  ]);
  if (error) throw new Error(error.message);
  return data.map((row) => toSummary(row, user, counts));
}

export async function getCourse(courseId: string, user: SessionUser): Promise<CourseSummary | null> {
  const supabase = await createClient();
  const [{ data, error }, counts] = await Promise.all([
    supabase
      .from("courses")
      .select(COURSE_COLUMNS)
      .eq("id", courseId)
      .maybeSingle()
      .overrideTypes<CourseRow | null, { merge: false }>(),
    contentCounts(),
  ]);
  if (error) throw new Error(error.message);
  return data ? toSummary(data, user, counts) : null;
}

// ---------------------------------------------------------------------
// Mundarija: modul -> mavzu -> dars
// ---------------------------------------------------------------------
export type OutlineLesson = {
  id: string;
  topicId: string;
  title: string;
  isPublished: boolean;
  videoProvider: VideoProvider;
  materials: number;
};
export type OutlineTopic = {
  id: string;
  moduleId: string;
  title: string;
  description: string | null;
  lessons: OutlineLesson[];
};
export type OutlineModule = { id: string; title: string; description: string | null; topics: OutlineTopic[] };

export async function getCourseOutline(courseId: string): Promise<OutlineModule[]> {
  const supabase = await createClient();
  const [modules, topics, lessons, materials] = await Promise.all([
    supabase
      .from("modules")
      .select("id, title, description")
      .eq("course_id", courseId)
      .order("position")
      .order("created_at"),
    supabase
      .from("topics")
      .select("id, module_id, title, description")
      .eq("course_id", courseId)
      .order("position")
      .order("created_at"),
    supabase
      .from("lessons")
      .select("id, topic_id, title, is_published, video_provider")
      .eq("course_id", courseId)
      .order("position")
      .order("created_at"),
    supabase.from("lesson_materials").select("lesson_id").eq("course_id", courseId),
  ]);
  const failed = modules.error ?? topics.error ?? lessons.error ?? materials.error;
  if (failed) throw new Error(failed.message);

  const materialCount = new Map<string, number>();
  for (const row of materials.data!) materialCount.set(row.lesson_id, (materialCount.get(row.lesson_id) ?? 0) + 1);

  const lessonsByTopic = new Map<string, OutlineLesson[]>();
  for (const l of lessons.data!) {
    const list = lessonsByTopic.get(l.topic_id) ?? [];
    list.push({
      id: l.id,
      topicId: l.topic_id,
      title: l.title,
      isPublished: l.is_published,
      videoProvider: l.video_provider,
      materials: materialCount.get(l.id) ?? 0,
    });
    lessonsByTopic.set(l.topic_id, list);
  }
  const topicsByModule = new Map<string, OutlineTopic[]>();
  for (const t of topics.data!) {
    const list = topicsByModule.get(t.module_id) ?? [];
    list.push({
      id: t.id,
      moduleId: t.module_id,
      title: t.title,
      description: t.description,
      lessons: lessonsByTopic.get(t.id) ?? [],
    });
    topicsByModule.set(t.module_id, list);
  }
  return modules.data!.map((mod) => ({
    id: mod.id,
    title: mod.title,
    description: mod.description,
    topics: topicsByModule.get(mod.id) ?? [],
  }));
}

/** Mundarija tartibidagi darslar roʻyxati (oldingi/keyingi dars uchun). */
export function flattenLessons(outline: OutlineModule[]): OutlineLesson[] {
  return outline.flatMap((mod) => mod.topics.flatMap((topic) => topic.lessons));
}

/** Oʻquvchi koʻrinishi uchun: nashr qilingan darsi boʻlmagan mavzu va modullar yashiriladi. */
export function publishedOnly(outline: OutlineModule[]): OutlineModule[] {
  return outline
    .map((mod) => ({
      ...mod,
      topics: mod.topics
        .map((topic) => ({ ...topic, lessons: topic.lessons.filter((l) => l.isPublished) }))
        .filter((topic) => topic.lessons.length > 0),
    }))
    .filter((mod) => mod.topics.length > 0);
}

// ---------------------------------------------------------------------
// Dars va materiallar
// ---------------------------------------------------------------------
export type LessonDetail = {
  id: string;
  courseId: string;
  organizationId: string;
  topicId: string;
  title: string;
  body: string | null;
  videoProvider: VideoProvider;
  youtubeVideoId: string | null;
  videoPath: string | null;
  isPublished: boolean;
  updatedAt: string;
  /** Darsni tugatishdan oldin oʻqish uchun kerakli daqiqalar (null — cheklovsiz). */
  minReadMinutes: number | null;
  topicTitle: string;
  moduleTitle: string;
};

export async function getLesson(lessonId: string): Promise<LessonDetail | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lessons")
    .select(
      "id, course_id, organization_id, topic_id, title, body, video_provider, youtube_video_id, video_path, is_published, updated_at, min_read_minutes, topic:topics(title, module:modules(title))",
    )
    .eq("id", lessonId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return {
    id: data.id,
    courseId: data.course_id,
    organizationId: data.organization_id,
    topicId: data.topic_id,
    title: data.title,
    body: data.body,
    videoProvider: data.video_provider,
    youtubeVideoId: data.youtube_video_id,
    videoPath: data.video_path,
    isPublished: data.is_published,
    updatedAt: data.updated_at,
    minReadMinutes: data.min_read_minutes,
    topicTitle: data.topic?.title ?? "",
    moduleTitle: data.topic?.module?.title ?? "",
  };
}

export type Material = {
  id: string;
  kind: Enums<"material_kind">;
  title: string;
  url: string | null;
  fileName: string | null;
  sizeBytes: number | null;
};

export async function getLessonMaterials(lessonId: string): Promise<Material[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lesson_materials")
    .select("id, kind, title, url, file_name, size_bytes")
    .eq("lesson_id", lessonId)
    .order("position")
    .order("created_at");
  if (error) throw new Error(error.message);
  return data.map((row) => ({
    id: row.id,
    kind: row.kind,
    title: row.title,
    url: row.url,
    fileName: row.file_name,
    sizeBytes: row.size_bytes,
  }));
}

export type UploadLimits = {
  maxUploadMb: number;
  maxVideoMb: number;
  allowedExtensions: string[];
  videoCompleteRatio: number;
};

/** Platforma sozlamalari: yuklash limitlari va video yakunlash foizi. */
export async function getUploadLimits(): Promise<UploadLimits> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("app_settings")
    .select("max_upload_mb, max_video_upload_mb, allowed_extensions, video_complete_ratio")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return {
    maxUploadMb: data?.max_upload_mb ?? 50,
    maxVideoMb: data?.max_video_upload_mb ?? 50,
    allowedExtensions: data?.allowed_extensions ?? [],
    videoCompleteRatio: Number(data?.video_complete_ratio ?? 0.9),
  };
}

/** Kursga biriktirish uchun: markazdagi faol oʻqituvchilar. */
export async function getTeacherOptions(organizationId: string): Promise<Person[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("organization_id", organizationId)
    .eq("role", "teacher")
    .eq("status", "active")
    .order("full_name");
  if (error) throw new Error(error.message);
  return data.map((p) => ({ id: p.id, fullName: p.full_name }));
}

// ---------------------------------------------------------------------
// Oʻquvchi: kurslar va progress
// ---------------------------------------------------------------------
export type StudentCourse = {
  id: string;
  title: string;
  description: string | null;
  teachers: Person[];
  total: number;
  completed: number;
  nextLessonId: string | null;
  lastViewedAt: string | null;
};

export async function listStudentCourses(): Promise<StudentCourse[]> {
  const supabase = await createClient();
  const [courses, progress] = await Promise.all([
    supabase
      .from("courses")
      .select("id, title, description, course_teachers(teacher_id, teacher:profiles!course_teachers_teacher_id_fkey(full_name))")
      .eq("status", "published")
      .order("title"),
    supabase.rpc("my_course_progress"),
  ]);
  if (courses.error) throw new Error(courses.error.message);
  if (progress.error) throw new Error(progress.error.message);
  const byCourse = new Map(progress.data.map((p) => [p.course_id, p]));

  return courses.data
    .map((c) => {
      const p = byCourse.get(c.id);
      return {
        id: c.id,
        title: c.title,
        description: c.description,
        teachers: c.course_teachers
          .filter((t) => t.teacher !== null)
          .map((t) => ({ id: t.teacher_id, fullName: t.teacher!.full_name }))
          .sort(byName),
        total: p?.total_lessons ?? 0,
        completed: p?.completed_lessons ?? 0,
        nextLessonId: p?.next_lesson_id ?? null,
        lastViewedAt: p?.last_viewed_at ?? null,
      };
    })
    .sort((a, b) => (b.lastViewedAt ?? "").localeCompare(a.lastViewedAt ?? "") || a.title.localeCompare(b.title));
}

export type LessonProgress = {
  completed: boolean;
  position: number;
  duration: number | null;
  /** Dars birinchi ochilgan vaqt (ISO). */
  firstViewedAt: string;
};

/** Oʻquvchining shu kursdagi darslar progressi (RLS: faqat oʻziniki). */
export async function getMyProgress(courseId: string, studentId: string): Promise<Map<string, LessonProgress>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lesson_progress")
    .select("lesson_id, completed_at, video_position_seconds, video_duration_seconds, first_viewed_at")
    .eq("course_id", courseId)
    .eq("student_id", studentId);
  if (error) throw new Error(error.message);
  return new Map(
    data.map((row) => [
      row.lesson_id,
      {
        completed: row.completed_at !== null,
        position: row.video_position_seconds,
        duration: row.video_duration_seconds,
        firstViewedAt: row.first_viewed_at,
      },
    ]),
  );
}

/** Oʻquvchi uchun amaldagi oʻqish vaqti (dars standarti yoki super admin sozlamasi; null — cheklovsiz). */
export async function getMyReadMinutes(lessonId: string): Promise<number | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_lesson_read_minutes", { p_lesson_id: lessonId });
  if (error) throw new Error(error.message);
  return typeof data === "number" && data > 0 ? data : null;
}
