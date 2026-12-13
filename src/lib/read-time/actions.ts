"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { m } from "@/i18n";
import { requireRole } from "@/lib/auth/session";
import { dbErrorMessage } from "@/lib/db-errors";
import { createClient } from "@/lib/supabase/server";

// Oʻqish vaqtini sozlash — faqat super admin. Ruxsat bazada ham tekshiriladi.

export type ReadTimeResult = { ok: true } | { ok: false; error: string };

const uuid = z.uuid();
const minutes = (max: number, min: number) => z.number().int().min(min).max(max).nullable();

export async function setLessonReadMinutesAction(lessonId: string, value: number | null): Promise<ReadTimeResult> {
  await requireRole("super_admin");
  if (!uuid.safeParse(lessonId).success || !minutes(180, 1).safeParse(value).success) {
    return { ok: false, error: m.readTime.invalid };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_lesson_read_minutes", { p_lesson_id: lessonId, p_minutes: value });
  if (error) return { ok: false, error: dbErrorMessage(error) };
  revalidatePath("/platform/reading-time");
  return { ok: true };
}

export async function setStudentReadMinutesAction(
  studentId: string,
  lessonId: string | null,
  value: number | null,
): Promise<ReadTimeResult> {
  await requireRole("super_admin");
  if (
    !uuid.safeParse(studentId).success ||
    (lessonId !== null && !uuid.safeParse(lessonId).success) ||
    !minutes(180, 0).safeParse(value).success
  ) {
    return { ok: false, error: m.readTime.invalid };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_student_read_minutes", {
    p_student_id: studentId,
    p_lesson_id: lessonId,
    p_minutes: value,
  });
  if (error) return { ok: false, error: dbErrorMessage(error) };
  revalidatePath("/platform/reading-time");
  return { ok: true };
}
