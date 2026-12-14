import "server-only";
import type { StudentStatus, SubmissionStatus } from "@/lib/assignments/status";
import { inboxStatusParam, PAGE_SIZE, searchPatterns, type InboxFilters } from "@/lib/data/filters";
import { SHOW_ANSWERS, type ShowAnswers } from "@/lib/quizzes/model";
import { createClient } from "@/lib/supabase/server";
import type { Enums } from "@/types/database";

// Barcha soʻrovlar foydalanuvchi sessiyasi bilan: kim nimani koʻrishini RLS hal qiladi
// (oʻquvchi — oʻzinikini, oʻqituvchi — oʻz guruhidagilarnikini, admin — markaznikini).

export type Assignment = {
  id: string;
  lessonId: string;
  courseId: string;
  organizationId: string;
  title: string;
  description: string | null;
  dueAt: string | null;
  maxScore: number;
  allowText: boolean;
  allowFiles: boolean;
  allowedExtensions: string[];
  maxFileSizeMb: number;
  maxFiles: number;
  allowLate: boolean;
  isPublished: boolean;
  kind: "task" | "quiz";
  opensAt: string | null;
  timeLimitMinutes: number | null;
  maxAttempts: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  showAnswers: ShowAnswers;
  /** Nazorat turi (Formativ / BSB / ChSB) va chorak; oddiy topshiriqda null. */
  assessment: Assessment | null;
  quarter: number | null;
  rubric: RubricItem[] | null;
  /** Himoyalangan test (boshqa oynaga oʻtish qulflaydi). */
  proctored: boolean;
};

export const ASSESSMENTS = ["formative", "bsb", "chsb"] as const;
export type Assessment = (typeof ASSESSMENTS)[number];
export type RubricItem = { id: string; task: string; label: string; text: string; points: number };

function toRubric(value: unknown): RubricItem[] | null {
  if (!Array.isArray(value)) return null;
  const items = value
    .filter((v): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v))
    .map((v) => ({
      id: String(v.id ?? ""),
      task: String(v.task ?? ""),
      label: String(v.label ?? ""),
      text: String(v.text ?? ""),
      points: Number(v.points) || 0,
    }))
    .filter((v) => v.id && v.text);
  return items.length > 0 ? items : null;
}

type AssignmentDbRow = {
  id: string;
  lesson_id: string;
  course_id: string;
  organization_id: string;
  title: string;
  description: string | null;
  due_at: string | null;
  max_score: number;
  allow_text: boolean;
  allow_files: boolean;
  allowed_extensions: string[];
  max_file_size_mb: number;
  max_files: number;
  allow_late_submissions: boolean;
  is_published: boolean;
  kind: string;
  opens_at: string | null;
  time_limit_minutes: number | null;
  max_attempts: number;
  shuffle_questions: boolean;
  shuffle_options: boolean;
  show_answers: string;
  assessment?: string | null;
  quarter?: number | null;
  rubric?: unknown;
  proctored?: boolean;
};

function toAssignment(row: AssignmentDbRow): Assignment {
  return {
    id: row.id,
    lessonId: row.lesson_id,
    courseId: row.course_id,
    organizationId: row.organization_id,
    title: row.title,
    description: row.description,
    dueAt: row.due_at,
    maxScore: Number(row.max_score),
    allowText: row.allow_text,
    allowFiles: row.allow_files,
    allowedExtensions: row.allowed_extensions,
    maxFileSizeMb: row.max_file_size_mb,
    maxFiles: row.max_files,
    allowLate: row.allow_late_submissions,
    isPublished: row.is_published,
    kind: row.kind === "quiz" ? "quiz" : "task",
    opensAt: row.opens_at,
    timeLimitMinutes: row.time_limit_minutes,
    maxAttempts: row.max_attempts,
    shuffleQuestions: row.shuffle_questions,
    shuffleOptions: row.shuffle_options,
    showAnswers: (SHOW_ANSWERS as readonly string[]).includes(row.show_answers)
      ? (row.show_answers as ShowAnswers)
      : "after_submit",
    assessment: (ASSESSMENTS as readonly string[]).includes(row.assessment ?? "") ? (row.assessment as Assessment) : null,
    quarter: row.quarter ?? null,
    rubric: toRubric(row.rubric),
    proctored: row.proctored === true,
  };
}

/** Dars topshiriqlari (tartib boʻyicha). Oʻquvchiga faqat nashr qilinganlari koʻrinadi. */
export async function getLessonAssignments(lessonId: string): Promise<Assignment[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assignments")
    .select(
      "id, lesson_id, course_id, organization_id, title, description, due_at, max_score, allow_text, allow_files, allowed_extensions, max_file_size_mb, max_files, allow_late_submissions, is_published, kind, opens_at, time_limit_minutes, max_attempts, shuffle_questions, shuffle_options, show_answers, assessment, quarter, rubric, proctored",
    )
    .eq("lesson_id", lessonId)
    .order("position")
    .order("created_at");
  if (error) throw new Error(error.message);
  return data.map(toAssignment);
}

export type AssignmentStats = {
  students: number;
  pending: number;
  needsRevision: number;
  graded: number;
  averageScore: number | null;
};

/** Kurs topshiriqlari statistikasi (faqat joriy foydalanuvchiga koʻrinadigan oʻquvchilar boʻyicha). */
export async function getAssignmentStats(courseId: string): Promise<Record<string, AssignmentStats>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("assignment_stats", { p_course_id: courseId });
  if (error) throw new Error(error.message);
  return Object.fromEntries(
    data.map((row) => [
      row.assignment_id,
      {
        students: row.students,
        pending: row.pending,
        needsRevision: row.needs_revision,
        graded: row.graded,
        averageScore: row.average_score === null ? null : Number(row.average_score),
      },
    ]),
  );
}

export type AssignmentContext = Assignment & {
  lessonTitle: string;
  lessonPublished: boolean;
  topicTitle: string;
  moduleTitle: string;
  courseTitle: string;
};

export async function getAssignment(assignmentId: string): Promise<AssignmentContext | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assignments")
    .select(
      "id, lesson_id, course_id, organization_id, title, description, due_at, max_score, allow_text, allow_files, allowed_extensions, max_file_size_mb, max_files, allow_late_submissions, is_published, kind, opens_at, time_limit_minutes, max_attempts, shuffle_questions, shuffle_options, show_answers, assessment, quarter, rubric, proctored, lesson:lessons(title, is_published, topic:topics(title, module:modules(title)))",
    )
    .eq("id", assignmentId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const { data: course, error: courseError } = await supabase
    .from("courses")
    .select("title")
    .eq("id", data.course_id)
    .maybeSingle();
  if (courseError) throw new Error(courseError.message);
  return {
    ...toAssignment(data),
    lessonTitle: data.lesson?.title ?? "",
    lessonPublished: data.lesson?.is_published ?? false,
    topicTitle: data.lesson?.topic?.title ?? "",
    moduleTitle: data.lesson?.topic?.module?.title ?? "",
    courseTitle: course?.title ?? "",
  };
}

// ---------------------------------------------------------------------
// Urinishlar (topshirilgan ishlar), fayllar va baholar
// ---------------------------------------------------------------------
export type SubmissionFile = { id: string; fileName: string; sizeBytes: number; path: string };

export type AttemptGrade = {
  decision: Enums<"grade_decision">;
  score: number | null;
  feedback: string | null;
  gradedAt: string;
  graderName: string | null;
  /** Rubrika boʻyicha belgilangan bandlar (rubrikasiz topshiriqda null). */
  rubricChecks: string[] | null;
};

export type Attempt = {
  id: string;
  attemptNo: number;
  text: string | null;
  status: SubmissionStatus;
  isLate: boolean;
  submittedAt: string;
  files: SubmissionFile[];
  grade: AttemptGrade | null;
};

/** Oʻquvchining shu topshiriq boʻyicha barcha urinishlari — eng yangisi birinchi. */
export async function getAttempts(assignmentId: string, studentId: string): Promise<Attempt[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("submissions")
    .select(
      "id, attempt_no, text_content, status, is_late, submitted_at, submission_files(id, file_name, size_bytes, storage_path, created_at), grade:grades(decision, score, feedback, graded_at, rubric_checks, grader:profiles!grades_graded_by_fkey(full_name))",
    )
    .eq("assignment_id", assignmentId)
    .eq("student_id", studentId)
    .order("attempt_no", { ascending: false });
  if (error) throw new Error(error.message);
  return data.map((row) => ({
    id: row.id,
    attemptNo: row.attempt_no,
    text: row.text_content,
    status: row.status,
    isLate: row.is_late,
    submittedAt: row.submitted_at,
    files: [...row.submission_files]
      .sort((x, y) => x.created_at.localeCompare(y.created_at))
      .map((f) => ({ id: f.id, fileName: f.file_name, sizeBytes: f.size_bytes, path: f.storage_path })),
    grade: row.grade
      ? {
          decision: row.grade.decision,
          score: row.grade.score === null ? null : Number(row.grade.score),
          feedback: row.grade.feedback,
          gradedAt: row.grade.graded_at,
          graderName: row.grade.grader?.full_name ?? null,
          rubricChecks: row.grade.rubric_checks ?? null,
        }
      : null,
  }));
}

// ---------------------------------------------------------------------
// Oʻquvchi: barcha topshiriqlari va dars topshiriqlari
// ---------------------------------------------------------------------
export type MyAssignment = {
  id: string;
  title: string;
  dueAt: string | null;
  maxScore: number;
  allowLate: boolean;
  courseId: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
  status: StudentStatus;
  attemptNo: number | null;
  isLate: boolean;
  submittedAt: string | null;
  score: number | null;
  gradedAt: string | null;
};

export async function getMyAssignments(): Promise<MyAssignment[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_assignments");
  if (error) throw new Error(error.message);
  return data.map((row) => ({
    id: row.assignment_id,
    title: row.title,
    dueAt: row.due_at,
    maxScore: Number(row.max_score),
    allowLate: row.allow_late_submissions,
    courseId: row.course_id,
    courseTitle: row.course_title,
    lessonId: row.lesson_id,
    lessonTitle: row.lesson_title,
    status: row.status ?? "not_submitted",
    attemptNo: row.attempt_no,
    isLate: row.is_late ?? false,
    submittedAt: row.submitted_at,
    score: row.score === null ? null : Number(row.score),
    gradedAt: row.graded_at,
  }));
}

export type LessonAssignmentItem = {
  id: string;
  title: string;
  dueAt: string | null;
  maxScore: number;
  isPublished: boolean;
  /** Faqat oʻquvchi koʻrinishida. */
  status: StudentStatus | null;
  score: number | null;
};

/** Dars sahifasi uchun: topshiriqlar va (oʻquvchi boʻlsa) uning oxirgi urinishi holati. */
export async function getLessonAssignmentItems(lessonId: string, studentId?: string): Promise<LessonAssignmentItem[]> {
  const list = await getLessonAssignments(lessonId);
  const items: LessonAssignmentItem[] = list.map((a) => ({
    id: a.id,
    title: a.title,
    dueAt: a.dueAt,
    maxScore: a.maxScore,
    isPublished: a.isPublished,
    status: null,
    score: null,
  }));
  if (!studentId || items.length === 0) return items;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("submissions")
    .select("assignment_id, attempt_no, status, grade:grades(score)")
    .in(
      "assignment_id",
      items.map((i) => i.id),
    )
    .eq("student_id", studentId);
  if (error) throw new Error(error.message);
  const latest = new Map<string, (typeof data)[number]>();
  for (const row of data) {
    const seen = latest.get(row.assignment_id);
    if (!seen || row.attempt_no > seen.attempt_no) latest.set(row.assignment_id, row);
  }
  return items.map((item) => {
    const row = latest.get(item.id);
    return {
      ...item,
      status: row ? row.status : "not_submitted",
      score: row?.grade?.score === null || row?.grade?.score === undefined ? null : Number(row.grade.score),
    };
  });
}

// ---------------------------------------------------------------------
// Oʻqituvchi / admin: tekshirish roʻyxati, baholash sahifasi, jurnal
// ---------------------------------------------------------------------
export type InboxRow = {
  submissionId: string;
  assignmentId: string;
  assignmentTitle: string;
  maxScore: number;
  dueAt: string | null;
  courseId: string;
  courseTitle: string;
  lessonTitle: string;
  studentId: string;
  studentName: string;
  studentUsername: string;
  attemptNo: number;
  status: SubmissionStatus;
  isLate: boolean;
  submittedAt: string;
  score: number | null;
  gradedAt: string | null;
};

export async function listInbox(
  filters: InboxFilters,
  pageSize: number = PAGE_SIZE,
): Promise<{ rows: InboxRow[]; total: number; page: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submission_inbox", {
    p_status: inboxStatusParam(filters.status),
    p_course_id: filters.course || undefined,
    p_assignment_id: filters.assignment || undefined,
    p_search: searchPatterns(filters.q),
    p_limit: pageSize,
    p_offset: (filters.page - 1) * pageSize,
  });
  if (error) throw new Error(error.message);
  return {
    rows: data.map((row) => ({
      submissionId: row.submission_id,
      assignmentId: row.assignment_id,
      assignmentTitle: row.assignment_title,
      maxScore: Number(row.max_score),
      dueAt: row.due_at,
      courseId: row.course_id,
      courseTitle: row.course_title,
      lessonTitle: row.lesson_title,
      studentId: row.student_id,
      studentName: row.student_name,
      studentUsername: row.student_username,
      attemptNo: row.attempt_no,
      status: row.status,
      isLate: row.is_late,
      submittedAt: row.submitted_at,
      score: row.score === null ? null : Number(row.score),
      gradedAt: row.graded_at,
    })),
    total: data.length > 0 ? Number(data[0].total_count) : 0,
    page: filters.page,
  };
}

/** Bosh sahifa uchun: eng eski tekshirilmagan ishlar va ularning jami soni. */
export async function getPendingReviews(limit = 5): Promise<{ rows: InboxRow[]; total: number }> {
  const { rows, total } = await listInbox({ q: "", status: "", course: "", assignment: "", page: 1 }, limit);
  return { rows, total };
}

export type ReviewContext = {
  submissionId: string;
  status: SubmissionStatus;
  isLatest: boolean;
  assignment: AssignmentContext;
  student: { id: string; fullName: string; username: string };
  attempts: Attempt[];
  /** Navbatdagi tekshirilmagan ish (shu ishdan tashqari). */
  nextPendingId: string | null;
};

export async function getReview(submissionId: string): Promise<ReviewContext | null> {
  const supabase = await createClient();
  const { data: sub, error } = await supabase
    .from("submissions")
    .select("id, assignment_id, student_id, attempt_no, status")
    .eq("id", submissionId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!sub) return null;

  const [assignment, student, attempts, next] = await Promise.all([
    getAssignment(sub.assignment_id),
    supabase.from("profiles").select("id, full_name, username").eq("id", sub.student_id).maybeSingle(),
    getAttempts(sub.assignment_id, sub.student_id),
    supabase.from("submissions").select("id").eq("status", "submitted").neq("id", sub.id).order("submitted_at").limit(1),
  ]);
  if (student.error) throw new Error(student.error.message);
  if (next.error) throw new Error(next.error.message);
  if (!assignment || !student.data) return null;

  return {
    submissionId: sub.id,
    status: sub.status,
    isLatest: attempts.length === 0 || attempts[0].attemptNo === sub.attempt_no,
    assignment,
    student: { id: student.data.id, fullName: student.data.full_name, username: student.data.username },
    attempts,
    nextPendingId: next.data[0]?.id ?? null,
  };
}

export type GradebookAssignment = {
  id: string;
  title: string;
  maxScore: number;
  dueAt: string | null;
  isOpen: boolean;
  lessonTitle: string;
};
export type GradebookStudent = {
  id: string;
  fullName: string;
  username: string;
  status: Enums<"user_status">;
  groups: string[];
  groupIds: string[];
};
export type GradebookCell = {
  submissionId: string;
  attemptNo: number;
  status: SubmissionStatus;
  isLate: boolean;
  submittedAt: string;
  score: number | null;
};
export type Gradebook = {
  assignments: GradebookAssignment[];
  students: GradebookStudent[];
  /** Kalit: `${studentId}:${assignmentId}` */
  cells: Record<string, GradebookCell>;
};

type RawGradebook = {
  assignments?: Array<{
    id: string;
    title: string;
    max_score: number;
    due_at: string | null;
    is_open: boolean;
    lesson_title: string;
  }>;
  students?: Array<{
    id: string;
    full_name: string;
    username: string;
    status: Enums<"user_status">;
    groups: string[] | null;
    group_ids: string[] | null;
  }>;
  cells?: Array<{
    assignment_id: string;
    student_id: string;
    submission_id: string;
    attempt_no: number;
    status: SubmissionStatus;
    is_late: boolean;
    submitted_at: string;
    score: number | null;
  }>;
};

export function cellKey(studentId: string, assignmentId: string): string {
  return `${studentId}:${assignmentId}`;
}

export async function getGradebook(courseId: string): Promise<Gradebook> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("course_gradebook", { p_course_id: courseId });
  if (error) throw new Error(error.message);
  const raw = (data ?? {}) as RawGradebook;
  return {
    assignments: (raw.assignments ?? []).map((a) => ({
      id: a.id,
      title: a.title,
      maxScore: Number(a.max_score),
      dueAt: a.due_at,
      isOpen: a.is_open,
      lessonTitle: a.lesson_title,
    })),
    students: (raw.students ?? []).map((s) => ({
      id: s.id,
      fullName: s.full_name,
      username: s.username,
      status: s.status,
      groups: s.groups ?? [],
      groupIds: s.group_ids ?? [],
    })),
    cells: Object.fromEntries(
      (raw.cells ?? []).map((c) => [
        cellKey(c.student_id, c.assignment_id),
        {
          submissionId: c.submission_id,
          attemptNo: c.attempt_no,
          status: c.status,
          isLate: c.is_late,
          submittedAt: c.submitted_at,
          score: c.score === null ? null : Number(c.score),
        },
      ]),
    ),
  };
}

// ---------------------------------------------------------------------
// Nazoratlar: loyiha mavzusi, bir xil fayllar, jurnal
// ---------------------------------------------------------------------

/** Oʻquvchiga biriktirilgan mavzu (RLS: oʻquvchi — oʻzi, xodim — kuzatadiganlari). */
export async function getAssignmentTopic(assignmentId: string, studentId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("assignment_topics")
    .select("topic")
    .eq("assignment_id", assignmentId)
    .eq("student_id", studentId)
    .maybeSingle();
  return data?.topic ?? null;
}

/** Bir xil fayl topshirgan oʻquvchilar (fayl mazmuni xeshi boʻyicha). */
export async function getDuplicateFiles(assignmentId: string): Promise<{ fileName: string; students: string[] }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("assignment_duplicate_files", { p_assignment_id: assignmentId });
  if (error || !Array.isArray(data)) return [];
  return (data as Record<string, unknown>[]).map((d) => ({
    fileName: String(d.file_name ?? ""),
    students: Array.isArray(d.students) ? d.students.map(String) : [],
  }));
}

export type JournalAssessment = {
  id: string;
  title: string;
  assessment: Assessment;
  kind: "task" | "quiz";
  maxScore: number;
  dueAt: string | null;
};
export type JournalCell = { assignmentId: string; studentId: string; status: string; late: boolean; score: number | null };
export type AssessmentJournal = {
  assessments: JournalAssessment[];
  students: { id: string; fullName: string; username: string; groups: string[]; groupIds: string[] }[];
  cells: JournalCell[];
};

export async function getAssessmentJournal(courseId: string, quarter: number): Promise<AssessmentJournal> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("assessment_journal", { p_course_id: courseId, p_quarter: quarter });
  if (error) throw new Error(error.message);
  const o = (data ?? {}) as Record<string, unknown>;
  const arr = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
  return {
    assessments: arr(o.assessments)
      .filter((x) => (ASSESSMENTS as readonly string[]).includes(String(x.assessment)))
      .map((x) => ({
        id: String(x.id),
        title: String(x.title ?? ""),
        assessment: x.assessment as Assessment,
        kind: x.kind === "quiz" ? "quiz" : "task",
        maxScore: Number(x.max_score) || 0,
        dueAt: typeof x.due_at === "string" ? x.due_at : null,
      })),
    students: arr(o.students).map((x) => ({
      id: String(x.id),
      fullName: String(x.full_name ?? ""),
      username: String(x.username ?? ""),
      groups: Array.isArray(x.groups) ? x.groups.map(String) : [],
      groupIds: Array.isArray(x.group_ids) ? x.group_ids.map(String) : [],
    })),
    cells: arr(o.cells).map((x) => ({
      assignmentId: String(x.assignment_id),
      studentId: String(x.student_id),
      status: String(x.status ?? ""),
      late: x.late === true,
      score: x.score === null || x.score === undefined ? null : Number(x.score),
    })),
  };
}

/** Nazorati bor kurslar (RLS: foydalanuvchiga koʻrinadiganlari). */
export async function getAssessmentCourses(): Promise<{ id: string; title: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("assignments").select("course_id").not("assessment", "is", null);
  if (error) throw new Error(error.message);
  const ids = [...new Set(data.map((r) => r.course_id))];
  if (ids.length === 0) return [];
  const courses = await supabase.from("courses").select("id, title").in("id", ids).order("title");
  if (courses.error) throw new Error(courses.error.message);
  return courses.data;
}

export type ExamControl = {
  id: string;
  title: string;
  lessonTitle: string;
  kind: "quiz" | "task";
  assessment: Assessment;
  quarter: number | null;
  isPublished: boolean;
  dueAt: string | null;
  timeLimit: number | null;
};

/** Kursdagi barcha nazoratlar (yashirinlari ham) — imtihonni ochish/yopish uchun. RLS: kurs xodimi. */
export async function getExamControls(courseId: string, quarter: number): Promise<ExamControl[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assignments")
    .select("id, title, kind, assessment, quarter, is_published, due_at, time_limit_minutes, lesson:lessons(title, position)")
    .eq("course_id", courseId)
    .eq("quarter", quarter)
    .not("assessment", "is", null)
    .order("position");
  if (error) throw new Error(error.message);
  return data
    .filter((r) => (ASSESSMENTS as readonly string[]).includes(String(r.assessment)))
    .map((r) => {
      const lesson = (Array.isArray(r.lesson) ? r.lesson[0] : r.lesson) as { title?: string } | null;
      return {
        id: r.id,
        title: r.title,
        lessonTitle: lesson?.title ?? "",
        kind: r.kind === "quiz" ? ("quiz" as const) : ("task" as const),
        assessment: r.assessment as Assessment,
        quarter: r.quarter,
        isPublished: r.is_published,
        dueAt: r.due_at,
        timeLimit: r.time_limit_minutes,
      };
    });
}
