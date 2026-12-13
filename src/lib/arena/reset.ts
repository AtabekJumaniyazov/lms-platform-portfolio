"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { m } from "@/i18n";
import { requireRole } from "@/lib/auth/session";
import { dbErrorMessage } from "@/lib/db-errors";
import { createClient } from "@/lib/supabase/server";
import { obj, str, num, list } from "@/lib/data/json";
import type { Json } from "@/types/database";

// O'quvchi natijalarini tozalash — faqat super admin. Ruxsat bazada ham tekshiriladi
// (arena_reset_scope / arena_reset_student ichida is_super_admin()).

export type ResetSummary = {
  sets: string[];
  lessons: number;
  quizAttempts: number;
  solved: number;
  submissions: number;
  sessions: number;
  xp: number;
  coins: number;
};

export type ResetResult =
  { ok: true; data: ResetSummary } | { ok: false; error: string };

const uuid = z.uuid();

function parseSummary(data: Json): ResetSummary {
  const o = obj(data);
  return {
    sets: list(o.sets).map((s) => str(s)),
    lessons: num(o.lessons),
    quizAttempts: num(o.quiz_attempts),
    solved: num(o.solved),
    submissions: num(o.submissions),
    sessions: num(o.sessions),
    xp: num(o.xp),
    coins: num(o.coins),
  };
}

async function call(
  studentId: string,
  setId: string,
  apply: boolean,
): Promise<ResetResult> {
  await requireRole("super_admin");
  if (!uuid.safeParse(studentId).success || !uuid.safeParse(setId).success) {
    return { ok: false, error: m.mutations.invalidValue };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("arena_reset_student", {
    p_student_id: studentId,
    p_from_set_id: setId,
    p_apply: apply,
  });
  if (error) return { ok: false, error: dbErrorMessage(error) };
  return { ok: true, data: parseSummary(data) };
}

/** Oldindan ko'rish: hech narsa o'zgarmaydi. */
export async function previewResetAction(
  studentId: string,
  setId: string,
): Promise<ResetResult> {
  return call(studentId, setId, false);
}

export async function applyResetAction(
  studentId: string,
  setId: string,
): Promise<ResetResult> {
  const result = await call(studentId, setId, true);
  if (result.ok) {
    revalidatePath("/", "layout");
  }
  return result;
}
