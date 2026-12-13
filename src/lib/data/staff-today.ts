import "server-only";
import { createClient } from "@/lib/supabase/server";
import { list, num, obj, optNum, optStr, str } from "@/lib/data/json";

export type TodayStudent = {
  id: string;
  fullName: string;
  username: string;
  lastLoginAt: string | null;
  lessonsDone: number;
  reading: string | null;
  quizAttempts: number;
  quizBest: number | null;
  quizLocked: boolean;
  submissions: number;
  solved: number;
  violations: number;
  stuck: { title: string; tries: number } | null;
};

export type StaffToday = { group: string; date: string; students: TodayStudent[] };

/** Guruhning bugungi (yoki tanlangan kun) faolligi. Ruxsat bazada (staff_today). */
export async function getStaffToday(groupId: string, date?: string): Promise<StaffToday | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("staff_today", { p_group_id: groupId, p_date: date });
  if (error) return null;
  const o = obj(data);
  return {
    group: str(o.group),
    date: str(o.date),
    students: list(o.students).map((r) => {
      const stuck = r.stuck && typeof r.stuck === "object" && !Array.isArray(r.stuck) ? obj(r.stuck) : null;
      return {
        id: str(r.id),
        fullName: str(r.full_name),
        username: str(r.username),
        lastLoginAt: optStr(r.last_login_at),
        lessonsDone: num(r.lessons_done),
        reading: optStr(r.reading),
        quizAttempts: num(r.quiz_attempts),
        quizBest: optNum(r.quiz_best),
        quizLocked: r.quiz_locked === true,
        submissions: num(r.submissions),
        solved: num(r.solved),
        violations: num(r.violations),
        stuck: stuck ? { title: str(stuck.title), tries: num(stuck.tries) } : null,
      };
    }),
  };
}
