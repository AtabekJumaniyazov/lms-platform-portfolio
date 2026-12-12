import "server-only";
import type { StudentStatus, SubmissionStatus } from "@/lib/assignments/status";
import { percent } from "@/lib/assignments/status";
import { attendanceRate, type AttendanceCounts } from "@/lib/schedule/attendance";
import { createClient } from "@/lib/supabase/server";
import { list, num, obj, optNum, optStr, str } from "./json";
import type { ActivityPeriod } from "./report-periods";
import type { Enums } from "@/types/database";

// Hisobotlar: barcha soʻrovlar foydalanuvchi sessiyasi bilan — kim nimani koʻrishini RLS
// hal qiladi (admin — oʻz markazi, oʻqituvchi — oʻz guruhlari, super admin — hammasi).

const DAY_MS = 86_400_000;

function latest(...dates: (string | null)[]): string | null {
  return dates.filter((d): d is string => d !== null).sort().at(-1) ?? null;
}

/** Mahalliy (Toshkent) sana "YYYY-MM-DD". */
export function tashkentDate(time: number): string {
  return new Date(time + 5 * 3_600_000).toISOString().slice(0, 10);
}

export function addDays(isoDate: string, days: number): string {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------
// Guruh hisoboti
// ---------------------------------------------------------------------
export type GroupReportStudent = {
  id: string;
  fullName: string;
  username: string;
  status: Enums<"user_status">;
  lastLoginAt: string | null;
  lessonsCompleted: number;
  lessonsOpened: number;
  submitted: number;
  graded: number;
  needsRevision: number;
  missing: number;
  earned: number;
  possible: number;
  /** Darslar oʻzlashtirilishi, % (dars boʻlmasa — null). */
  progress: number | null;
  /** Baholangan ishlar boʻyicha ball, % (baho boʻlmasa — null). */
  scorePercent: number | null;
  lastActivityAt: string | null;
  /** Eʼtibor kerak: 2+ topshiriq muddati oʻtib topshirilmagan yoki 7 kundan beri faollik yoʻq. */
  atRisk: boolean;
  /** Shu guruhdagi davomat belgilari (bekor qilingan mashgʻulotlarsiz). */
  attendance: AttendanceCounts;
  /** Davomat, % (belgi boʻlmasa — null). */
  attendanceRate: number | null;
};

export type GroupReport = {
  group: { id: string; name: string };
  courses: { id: string; title: string; lessons: number; assignments: number }[];
  lessonsTotal: number;
  assignmentsTotal: number;
  students: GroupReportStudent[];
  summary: { avgProgress: number | null; avgScore: number | null; atRisk: number };
};

export const INACTIVE_DAYS = 7;

function isAtRisk(input: {
  status: Enums<"user_status">;
  missing: number;
  lessonsTotal: number;
  lastActivityAt: string | null;
  now: number;
}): boolean {
  if (input.status !== "active") return false;
  if (input.missing >= 2) return true;
  if (input.lessonsTotal === 0) return false;
  return input.lastActivityAt === null || input.now - Date.parse(input.lastActivityAt) >= INACTIVE_DAYS * DAY_MS;
}

function average(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  return present.length > 0 ? Math.round(present.reduce((sum, v) => sum + v, 0) / present.length) : null;
}

export async function getGroupReport(groupId: string, courseId: string | null, now: number): Promise<GroupReport | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("group_report", {
    p_group_id: groupId,
    p_course_id: courseId ?? undefined,
  });
  if (error) throw new Error(error.message);
  if (!data) return null;
  const raw = obj(data);
  const lessonsTotal = num(raw.lessons_total);
  const students = list(raw.students).map((s): GroupReportStudent => {
    const status = str(s.status) as Enums<"user_status">;
    const lessonsCompleted = num(s.lessons_completed);
    const earned = num(s.earned);
    const possible = num(s.possible);
    const missing = num(s.missing);
    const lastActivityAt = latest(optStr(s.last_viewed_at), optStr(s.last_submitted_at));
    const attendance: AttendanceCounts = {
      present: num(s.att_present),
      late: num(s.att_late),
      absent: num(s.att_absent),
      excused: num(s.att_excused),
    };
    return {
      id: str(s.id),
      fullName: str(s.full_name),
      username: str(s.username),
      status,
      lastLoginAt: optStr(s.last_login_at),
      lessonsCompleted,
      lessonsOpened: num(s.lessons_opened),
      submitted: num(s.submitted),
      graded: num(s.graded),
      needsRevision: num(s.needs_revision),
      missing,
      earned,
      possible,
      progress: lessonsTotal > 0 ? percent(lessonsCompleted, lessonsTotal) : null,
      scorePercent: possible > 0 ? percent(earned, possible) : null,
      lastActivityAt,
      atRisk: isAtRisk({ status, missing, lessonsTotal, lastActivityAt, now }),
      attendance,
      attendanceRate: attendanceRate(attendance),
    };
  });
  const active = students.filter((s) => s.status === "active");
  return {
    group: { id: str(obj(raw.group).id), name: str(obj(raw.group).name) },
    courses: list(raw.courses).map((c) => ({
      id: str(c.id),
      title: str(c.title),
      lessons: num(c.lessons),
      assignments: num(c.assignments),
    })),
    lessonsTotal,
    assignmentsTotal: num(raw.assignments_total),
    students,
    summary: {
      avgProgress: average(active.map((s) => s.progress)),
      avgScore: average(active.map((s) => s.scorePercent)),
      atRisk: students.filter((s) => s.atRisk).length,
    },
  };
}

// ---------------------------------------------------------------------
// Kurs hisoboti
// ---------------------------------------------------------------------
export type CourseReportLesson = {
  id: string;
  title: string;
  topicTitle: string;
  moduleTitle: string;
  opened: number;
  completed: number;
};

export type CourseReportAssignment = {
  id: string;
  title: string;
  lessonTitle: string;
  dueAt: string | null;
  maxScore: number;
  submitted: number;
  graded: number;
  needsRevision: number;
  late: number;
  missing: number;
  avgPercent: number | null;
};

export type CourseReport = {
  course: { id: string; title: string; status: Enums<"course_status"> };
  groups: { id: string; name: string }[];
  students: number;
  notStarted: number;
  completedAll: number;
  avgProgress: number | null;
  lessons: CourseReportLesson[];
  assignments: CourseReportAssignment[];
};

export async function getCourseReport(courseId: string, groupId: string | null): Promise<CourseReport | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("course_report", {
    p_course_id: courseId,
    p_group_id: groupId ?? undefined,
  });
  if (error) throw new Error(error.message);
  if (!data) return null;
  const raw = obj(data);
  const course = obj(raw.course);
  return {
    course: { id: str(course.id), title: str(course.title), status: str(course.status) as Enums<"course_status"> },
    groups: list(raw.groups).map((g) => ({ id: str(g.id), name: str(g.name) })),
    students: num(raw.students),
    notStarted: num(raw.not_started),
    completedAll: num(raw.completed_all),
    avgProgress: optNum(raw.avg_progress),
    lessons: list(raw.lessons).map((l) => ({
      id: str(l.id),
      title: str(l.title),
      topicTitle: str(l.topic_title),
      moduleTitle: str(l.module_title),
      opened: num(l.opened),
      completed: num(l.completed),
    })),
    assignments: list(raw.assignments).map((a) => ({
      id: str(a.id),
      title: str(a.title),
      lessonTitle: str(a.lesson_title),
      dueAt: optStr(a.due_at),
      maxScore: num(a.max_score),
      submitted: num(a.submitted),
      graded: num(a.graded),
      needsRevision: num(a.needs_revision),
      late: num(a.late),
      missing: Math.max(0, num(a.missing)),
      avgPercent: optNum(a.avg_percent),
    })),
  };
}

// ---------------------------------------------------------------------
// Oʻquvchi kartasi
// ---------------------------------------------------------------------
export type StudentReportCourse = {
  id: string;
  title: string;
  lessonsTotal: number;
  lessonsCompleted: number;
  lessonsOpened: number;
  lastViewedAt: string | null;
  lastLessonTitle: string | null;
  progress: number | null;
};

export type StudentReportAssignment = {
  id: string;
  courseId: string;
  title: string;
  lessonTitle: string;
  dueAt: string | null;
  maxScore: number;
  submissionId: string | null;
  status: StudentStatus;
  attemptNo: number | null;
  isLate: boolean;
  submittedAt: string | null;
  score: number | null;
  gradedAt: string | null;
};

export type StudentReportAttendance = {
  groupId: string;
  groupName: string;
  counts: AttendanceCounts;
  rate: number | null;
};

export type StudentReport = {
  student: {
    id: string;
    fullName: string;
    username: string;
    status: Enums<"user_status">;
    lastLoginAt: string | null;
    createdAt: string;
  };
  groups: { id: string; name: string }[];
  /** Guruhlar boʻyicha davomat (bekor qilingan mashgʻulotlarsiz). */
  attendance: StudentReportAttendance[];
  courses: StudentReportCourse[];
  assignments: StudentReportAssignment[];
};

export async function getStudentReport(studentId: string): Promise<StudentReport | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("student_report", { p_student_id: studentId });
  if (error) throw new Error(error.message);
  if (!data) return null;
  const raw = obj(data);
  const st = obj(raw.student);
  return {
    student: {
      id: str(st.id),
      fullName: str(st.full_name),
      username: str(st.username),
      status: str(st.status) as Enums<"user_status">,
      lastLoginAt: optStr(st.last_login_at),
      createdAt: str(st.created_at),
    },
    groups: list(raw.groups).map((g) => ({ id: str(g.id), name: str(g.name) })),
    attendance: list(raw.attendance).map((a) => {
      const counts: AttendanceCounts = {
        present: num(a.present),
        late: num(a.late),
        absent: num(a.absent),
        excused: num(a.excused),
      };
      return { groupId: str(a.group_id), groupName: str(a.group_name), counts, rate: attendanceRate(counts) };
    }),
    courses: list(raw.courses).map((c) => {
      const lessonsTotal = num(c.lessons_total);
      const lessonsCompleted = num(c.lessons_completed);
      return {
        id: str(c.id),
        title: str(c.title),
        lessonsTotal,
        lessonsCompleted,
        lessonsOpened: num(c.lessons_opened),
        lastViewedAt: optStr(c.last_viewed_at),
        lastLessonTitle: optStr(c.last_lesson_title),
        progress: lessonsTotal > 0 ? percent(lessonsCompleted, lessonsTotal) : null,
      };
    }),
    assignments: list(raw.assignments).map((a) => ({
      id: str(a.id),
      courseId: str(a.course_id),
      title: str(a.title),
      lessonTitle: str(a.lesson_title),
      dueAt: optStr(a.due_at),
      maxScore: num(a.max_score),
      submissionId: optStr(a.submission_id),
      status: (optStr(a.status) as SubmissionStatus | null) ?? "not_submitted",
      attemptNo: optNum(a.attempt_no),
      isLate: a.is_late === true,
      submittedAt: optStr(a.submitted_at),
      score: optNum(a.score),
      gradedAt: optStr(a.graded_at),
    })),
  };
}

// ---------------------------------------------------------------------
// Faollik
// ---------------------------------------------------------------------

export type ActivityDay = {
  day: string;
  lessonOpens: number;
  lessonCompletions: number;
  submissions: number;
  grades: number;
  activeStudents: number;
};

export type Activity = {
  from: string;
  to: string;
  activeStudentsTotal: number;
  days: ActivityDay[];
  /** 7 kunlik boʻlaklar ('to' dan orqaga), kaliti — boʻlakning oxirgi kuni. Faollik boʻlmagan haftalar yoʻq. */
  weeks: { end: string; activeStudents: number }[];
  totals: Omit<ActivityDay, "day" | "activeStudents">;
};

export async function getActivity(options: {
  period: ActivityPeriod;
  now: number;
  groupId?: string | null;
  courseId?: string | null;
  studentId?: string | null;
}): Promise<Activity | null> {
  const to = tashkentDate(options.now);
  const from = addDays(to, -(options.period - 1));
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("activity_report", {
    p_from: from,
    p_to: to,
    p_group_id: options.groupId ?? undefined,
    p_course_id: options.courseId ?? undefined,
    p_student_id: options.studentId ?? undefined,
  });
  if (error) throw new Error(error.message);
  if (!data) return null;
  const raw = obj(data);
  const days = list(raw.days).map((d) => ({
    day: str(d.day),
    lessonOpens: num(d.lesson_opens),
    lessonCompletions: num(d.lesson_completions),
    submissions: num(d.submissions),
    grades: num(d.grades),
    activeStudents: num(d.active_students),
  }));
  const sum = (key: keyof Omit<ActivityDay, "day">) => days.reduce((total, d) => total + d[key], 0);
  return {
    from: str(raw.from),
    to: str(raw.to),
    activeStudentsTotal: num(raw.active_students_total),
    days,
    weeks: list(raw.weeks).map((w) => ({ end: str(w.end), activeStudents: num(w.active_students) })),
    totals: {
      lessonOpens: sum("lessonOpens"),
      lessonCompletions: sum("lessonCompletions"),
      submissions: sum("submissions"),
      grades: sum("grades"),
    },
  };
}

// ---------------------------------------------------------------------
// Platforma statistikasi (super admin)
// ---------------------------------------------------------------------
export type PlatformOrganizationStats = {
  id: string;
  name: string;
  status: Enums<"org_status">;
  students: number;
  activeUsers7d: number;
  coursesPublished: number;
  lessonCompletions: number;
  submissions: number;
  grades: number;
};

export async function getPlatformStats(days = 30): Promise<PlatformOrganizationStats[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("platform_stats", { p_days: days });
  if (error) throw new Error(error.message);
  return list(obj(data).organizations).map((o) => ({
    id: str(o.id),
    name: str(o.name),
    status: str(o.status) as Enums<"org_status">,
    students: num(o.students),
    activeUsers7d: num(o.active_users_7d),
    coursesPublished: num(o.courses_published),
    lessonCompletions: num(o.lesson_completions),
    submissions: num(o.submissions),
    grades: num(o.grades),
  }));
}
