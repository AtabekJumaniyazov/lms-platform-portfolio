import "server-only";
import { createClient } from "@/lib/supabase/server";
import { obj, str, num, list } from "@/lib/data/json";

export type ResetScopeSet = {
  id: string;
  title: string;
  position: number;
  courseId: string;
  courseTitle: string;
  total: number;
  solved: number;
  lessonDone: boolean;
  quizAttempts: number;
};

export type ResetScope = {
  student: {
    id: string;
    fullName: string;
    username: string;
    organization: string;
  };
  profile: { xp: number; coins: number } | null;
  sets: ResetScopeSet[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Super admin uchun: o'quvchi va uning markazidagi arena mavzulari holati. Topilmasa null. */
export async function getResetScope(
  studentId: string,
): Promise<ResetScope | null> {
  if (!UUID.test(studentId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("arena_reset_scope", {
    p_student_id: studentId,
  });
  if (error) {
    if (error.message?.includes("LMS:not_found")) return null;
    throw new Error(error.message);
  }
  const o = obj(data);
  const s = obj(o.student);
  const p = o.profile ? obj(o.profile) : null;
  return {
    student: {
      id: str(s.id),
      fullName: str(s.full_name),
      username: str(s.username),
      organization: str(s.organization),
    },
    profile: p ? { xp: num(p.xp), coins: num(p.coins) } : null,
    sets: list(o.sets).map((x) => {
      const r = obj(x);
      return {
        id: str(r.id),
        title: str(r.title),
        position: num(r.position),
        courseId: str(r.course_id),
        courseTitle: str(r.course_title),
        total: num(r.total),
        solved: num(r.solved),
        lessonDone: r.lesson_done === true,
        quizAttempts: num(r.quiz_attempts),
      };
    }),
  };
}
