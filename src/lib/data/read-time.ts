import "server-only";
import { createClient } from "@/lib/supabase/server";
import { list, num, obj, optNum, str } from "@/lib/data/json";

// Darslikni oʻqish vaqti — faqat super admin (RPC ichida is_super_admin() tekshiriladi).

export type ReadTimeLesson = {
  id: string;
  title: string;
  course: string;
  organization: string;
  minutes: number | null;
  published: boolean;
  video: boolean;
  overrides: number;
};

export type StudentReadLesson = {
  id: string;
  title: string;
  course: string;
  defaultMinutes: number | null;
  override: number | null;
  effective: number | null;
  completed: boolean;
};

export type StudentReadTimes = {
  student: { id: string; fullName: string; username: string; organization: string };
  general: number | null;
  lessons: StudentReadLesson[];
};

export async function getReadTimeLessons(): Promise<ReadTimeLesson[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("read_time_lessons");
  if (error) throw new Error(error.message);
  return list(data).map((r) => ({
    id: str(r.id),
    title: str(r.title),
    course: str(r.course),
    organization: str(r.organization),
    minutes: optNum(r.minutes),
    published: r.published === true,
    video: r.video === true,
    overrides: num(r.overrides),
  }));
}

export async function getStudentReadTimes(studentId: string): Promise<StudentReadTimes | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("student_read_times", { p_student_id: studentId });
  if (error) {
    if (error.message.includes("LMS:not_found")) return null;
    throw new Error(error.message);
  }
  const o = obj(data);
  const s = obj(o.student);
  return {
    student: {
      id: str(s.id),
      fullName: str(s.full_name),
      username: str(s.username),
      organization: str(s.organization),
    },
    general: optNum(o.general),
    lessons: list(o.lessons).map((r) => ({
      id: str(r.id),
      title: str(r.title),
      course: str(r.course),
      defaultMinutes: optNum(r.default),
      override: optNum(r.override),
      effective: optNum(r.effective),
      completed: r.completed === true,
    })),
  };
}
