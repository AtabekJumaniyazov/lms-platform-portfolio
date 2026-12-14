"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { m } from "@/i18n";
import { homeForRole } from "@/lib/auth/roles";
import { requireRole, type SessionUser } from "@/lib/auth/session";
import { MB, fileExtension } from "@/lib/courses/files";
import { getUploadLimits } from "@/lib/data/courses";
import { dbErrorMessage, type DbErrorLike } from "@/lib/db-errors";
import { createClient } from "@/lib/supabase/server";
import { kickTelegram } from "@/lib/telegram/dispatch";
import { format } from "@/lib/utils";
import {
  assignmentSchema,
  gradeInputSchema,
  reorderAssignmentsSchema,
  submissionInputSchema,
  submissionUploadSchema,
} from "@/lib/validation/assignments";
import { fieldErrors } from "@/lib/validation/auth";
import { idSchema } from "@/lib/validation/users";
import { SUBMISSIONS_BUCKET, isPathInSubmissionFolder, submissionObjectPath } from "./files";

// Topshiriqlar: yaratish va tahrirlash (admin, kurs oʻqituvchisi), topshirish (oʻquvchi),
// baholash (oʻqituvchi — oʻz guruhidagi oʻquvchi, admin — oʻz markazi).
// requireRole — faqat aniq xabar uchun; haqiqiy ruxsatni har doim baza tekshiradi
// (RLS, submit_assignment va grade_submission funksiyalari, Storage siyosatlari).

export type ActionResult = { ok: true } | { ok: false; error: string };
export type FormState = { ok?: boolean; id?: string; error?: string; fieldErrors?: Record<string, string> };
export type UploadTicket = { ok: true; path: string; signedUrl: string } | { ok: false; error: string };
export type SubmitResult = { ok: true; attemptNo: number; isLate: boolean } | { ok: false; error: string };

const mu = m.mutations;
const a = m.assignments;
const STAFF = ["admin", "teacher"] as const;

// Funksiya: matn chaqirilgan paytdagi (foydalanuvchi) tilida olinadi
const invalid = () => ({ ok: false, error: mu.invalidValue }) as const;
const forbidden = () => ({ ok: false, error: mu.forbidden }) as const;
const notFound = () => ({ ok: false, error: mu.notFound }) as const;

function refresh(user: SessionUser) {
  revalidatePath(homeForRole(user.role), "layout");
  // Davomat, baho, toʻlov, jadval va nashr hodisalari Telegram navbatiga tushgan boʻlsa — yuboriladi
  kickTelegram();
}

function fail(error: DbErrorLike): { ok: false; error: string } {
  return { ok: false, error: dbErrorMessage(error) };
}

// =====================================================================
// Topshiriq yaratish va tahrirlash
// =====================================================================

/** assignmentId boʻlsa — tahrirlash, aks holda lessonId darsiga yangi topshiriq (oxiriga). */
export async function saveAssignmentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(...STAFF);
  const rawId = formData.get("assignmentId");
  const editing = typeof rawId === "string" && rawId !== "";
  const target = idSchema.safeParse(editing ? rawId : formData.get("lessonId"));
  if (!target.success) return { error: mu.invalidValue };

  const parsed = assignmentSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description"),
    dueAt: formData.get("dueAt"),
    maxScore: formData.get("maxScore"),
    allowText: formData.get("allowText"),
    allowFiles: formData.get("allowFiles"),
    allowedExtensions: formData.getAll("allowedExtensions").map(String),
    maxFileSizeMb: formData.get("maxFileSizeMb"),
    maxFiles: formData.get("maxFiles"),
    allowLate: formData.get("allowLate"),
    isPublished: formData.get("isPublished"),
    assessment: formData.get("assessment") ?? "",
    quarter: formData.get("quarter") ?? "",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data;

  const limits = await getUploadLimits();
  if (v.allowFiles && v.maxFileSizeMb > limits.maxUploadMb) {
    return { fieldErrors: { maxFileSizeMb: format(a.maxFileSizeInvalid, { max: limits.maxUploadMb }) } };
  }
  const values = {
    title: v.title,
    description: v.description,
    due_at: v.dueAt,
    max_score: v.maxScore,
    allow_text: v.allowText,
    allow_files: v.allowFiles,
    // Fayl qabul qilinmasa ham roʻyxat saqlanadi (keyin yoqilsa, qayta tanlash shart emas)
    allowed_extensions: v.allowedExtensions.filter((ext) => limits.allowedExtensions.includes(ext)),
    max_file_size_mb: Math.min(v.maxFileSizeMb, limits.maxUploadMb),
    max_files: v.maxFiles,
    allow_late_submissions: v.allowLate,
    is_published: v.isPublished,
    assessment: v.assessment,
    quarter: v.assessment ? v.quarter : null,
  };

  const supabase = await createClient();
  if (editing) {
    const { data, error } = await supabase.from("assignments").update(values).eq("id", target.data).select("id");
    if (error) return { error: dbErrorMessage(error) };
    if (data.length === 0) return { error: mu.forbidden };
    refresh(user);
    return { ok: true, id: target.data };
  }

  const { data: lesson, error: lessonError } = await supabase
    .from("lessons")
    .select("id, course_id, organization_id")
    .eq("id", target.data)
    .maybeSingle();
  if (lessonError) return { error: dbErrorMessage(lessonError) };
  if (!lesson) return { error: mu.notFound };

  const { count } = await supabase
    .from("assignments")
    .select("id", { count: "exact", head: true })
    .eq("lesson_id", lesson.id);
  const { data, error } = await supabase
    .from("assignments")
    .insert({
      lesson_id: lesson.id,
      // course_id va organization_id'ni baza triggeri darsdan qayta hisoblaydi
      course_id: lesson.course_id,
      organization_id: lesson.organization_id,
      position: count ?? 0,
      ...values,
    })
    .select("id")
    .single();
  if (error) return { error: dbErrorMessage(error) };
  refresh(user);
  return { ok: true, id: data.id };
}

export async function setAssignmentPublishedAction(assignmentId: string, published: boolean): Promise<ActionResult> {
  const user = await requireRole(...STAFF);
  const id = idSchema.safeParse(assignmentId);
  if (!id.success || typeof published !== "boolean") return invalid();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assignments")
    .update({ is_published: published })
    .eq("id", id.data)
    .select("id");
  if (error) return fail(error);
  if (data.length === 0) return forbidden();
  refresh(user);
  return { ok: true };
}

/** Ishlari bor topshiriqni baza oʻchirtirmaydi (FK RESTRICT) — xabar shuni tushuntiradi. */
export async function deleteAssignmentAction(assignmentId: string): Promise<ActionResult> {
  const user = await requireRole(...STAFF);
  const id = idSchema.safeParse(assignmentId);
  if (!id.success) return invalid();
  const supabase = await createClient();
  const { data, error } = await supabase.from("assignments").delete().eq("id", id.data).select("id");
  if (error) return fail(error);
  if (data.length === 0) return forbidden();
  refresh(user);
  return { ok: true };
}

export async function reorderAssignmentsAction(lessonId: string, ids: string[]): Promise<ActionResult> {
  const user = await requireRole(...STAFF);
  const parsed = reorderAssignmentsSchema.safeParse({ lessonId, ids });
  if (!parsed.success) return invalid();
  const supabase = await createClient();
  const { error } = await supabase.rpc("reorder_items", {
    p_kind: "assignment",
    p_parent_id: parsed.data.lessonId,
    p_ids: parsed.data.ids,
  });
  if (error) return fail(error);
  refresh(user);
  return { ok: true };
}

// =====================================================================
// Oʻquvchi: fayl yuklash va topshirish
// =====================================================================

/**
 * Fayl yuklash uchun imzolangan havola. Fayl brauzerdan toʻgʻridan-toʻgʻri Storage'ga
 * oʻquvchining oʻz papkasiga yuklanadi; havola foydalanuvchi sessiyasi bilan yaratiladi —
 * Storage siyosati faqat oʻziga ochiq topshiriq papkasiga ruxsat beradi.
 */
export async function createSubmissionUploadAction(request: {
  assignmentId: string;
  fileName: string;
  size: number;
  contentType: string;
}): Promise<UploadTicket> {
  const user = await requireRole("student");
  const parsed = submissionUploadSchema.safeParse(request);
  if (!parsed.success) return invalid();
  const { assignmentId, fileName, size } = parsed.data;

  const supabase = await createClient();
  const { data: assignment, error } = await supabase
    .from("assignments")
    .select("id, organization_id, allow_files, allowed_extensions, max_file_size_mb, is_published")
    .eq("id", assignmentId)
    .maybeSingle();
  if (error) return fail(error);
  if (!assignment || !assignment.is_published) return notFound();
  if (!assignment.allow_files) return { ok: false, error: mu.filesNotAllowed };

  const ext = fileExtension(fileName);
  if (!ext || !assignment.allowed_extensions.includes(ext)) {
    return { ok: false, error: format(m.lesson.extensionNotAllowed, { ext: ext || "?" }) };
  }
  if (size > assignment.max_file_size_mb * MB) {
    return { ok: false, error: format(m.lesson.fileTooLarge, { max: assignment.max_file_size_mb }) };
  }

  const path = submissionObjectPath(
    { organizationId: assignment.organization_id, studentId: user.id, assignmentId: assignment.id },
    fileName,
    randomUUID(),
  );
  const { data, error: signError } = await supabase.storage.from(SUBMISSIONS_BUCKET).createSignedUploadUrl(path);
  if (signError) {
    console.error("createSubmissionUploadAction:", signError.message);
    return forbidden();
  }
  return { ok: true, path: data.path, signedUrl: data.signedUrl };
}

/** Yuklangan, lekin hali yuborilmagan faylni olib tashlash (Storage siyosati: faqat biriktirilmagan fayl). */
export async function discardSubmissionUploadAction(assignmentId: string, path: string): Promise<ActionResult> {
  const user = await requireRole("student");
  const id = idSchema.safeParse(assignmentId);
  if (!id.success || typeof path !== "string" || path.length > 500) return invalid();
  const supabase = await createClient();
  const { data: assignment, error } = await supabase
    .from("assignments")
    .select("id, organization_id")
    .eq("id", id.data)
    .maybeSingle();
  if (error) return fail(error);
  if (!assignment) return notFound();
  if (!isPathInSubmissionFolder(path, { organizationId: assignment.organization_id, studentId: user.id, assignmentId: assignment.id })) {
    return { ok: false, error: mu.invalidPath };
  }
  const { error: removeError } = await supabase.storage.from(SUBMISSIONS_BUCKET).remove([path]);
  if (removeError) console.error("discardSubmissionUploadAction:", removeError.message);
  return { ok: true };
}

/**
 * Javobni yuborish. Barcha qoidalar (muddat, kechikish, urinishlar, fayl turi va haqiqiy
 * hajmi) submit_assignment funksiyasida tekshiriladi. Tahrirlashda olib tashlangan eski
 * fayllar Storage'dan ham oʻchiriladi.
 */
export async function submitAssignmentAction(input: {
  assignmentId: string;
  text: string | null;
  files: { path: string; name: string }[];
}): Promise<SubmitResult> {
  const user = await requireRole("student");
  const parsed = submissionInputSchema.safeParse(input);
  if (!parsed.success) return invalid();
  const { assignmentId, text, files } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_assignment", {
    p_assignment_id: assignmentId,
    p_text_content: text.trim() === "" ? undefined : text,
    p_files: files,
  });
  if (error) return fail(error);

  const result = (data ?? {}) as { attempt_no?: number; is_late?: boolean; removed_paths?: string[] };
  const removed = (result.removed_paths ?? []).filter((p): p is string => typeof p === "string" && p !== "");
  if (removed.length > 0) {
    const { error: removeError } = await supabase.storage.from(SUBMISSIONS_BUCKET).remove(removed);
    if (removeError) console.error("submitAssignmentAction cleanup:", removeError.message);
  }
  refresh(user);
  return { ok: true, attemptNo: result.attempt_no ?? 1, isLate: result.is_late === true };
}

// =====================================================================
// Baholash
// =====================================================================

export async function gradeSubmissionAction(input: {
  submissionId: string;
  decision: "graded" | "needs_revision";
  score: number | null;
  feedback: string | null;
}): Promise<{ ok: true } | { ok: false; error?: string; fieldErrors?: Record<string, string> }> {
  const user = await requireRole(...STAFF);
  const parsed = gradeInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const { submissionId, decision, score, feedback } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("grade_submission", {
    p_submission_id: submissionId,
    p_decision: decision,
    p_score: score ?? undefined,
    p_feedback: feedback ?? undefined,
  });
  if (error) return fail(error);
  refresh(user);
  return { ok: true };
}

/** Rubrika bilan baholash: ball serverda belgilangan bandlar yigʻindisidan hisoblanadi. */
export async function gradeWithRubricAction(input: {
  submissionId: string;
  checks: string[];
  feedback: string | null;
}): Promise<{ ok: true } | { ok: false; error?: string }> {
  const user = await requireRole(...STAFF);
  if (
    !idSchema.safeParse(input.submissionId).success ||
    !Array.isArray(input.checks) ||
    input.checks.length > 60 ||
    input.checks.some((c) => typeof c !== "string" || !/^[a-z0-9_-]{1,20}$/.test(c)) ||
    (input.feedback !== null && input.feedback.length > 5000)
  ) {
    return { ok: false, error: m.mutations.invalidValue };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("grade_with_rubric", {
    p_submission_id: input.submissionId,
    p_checks: input.checks,
    p_feedback: input.feedback?.trim() || undefined,
  });
  if (error) return fail(error);
  refresh(user);
  return { ok: true };
}

/** Oʻquvchiga loyiha mavzusini biriktirish (boʻsh — olib tashlash). */
export async function setAssignmentTopicAction(
  assignmentId: string,
  studentId: string,
  topic: string,
): Promise<{ ok: true } | { ok: false; error?: string }> {
  const user = await requireRole(...STAFF);
  if (!idSchema.safeParse(assignmentId).success || !idSchema.safeParse(studentId).success || topic.length > 200) {
    return { ok: false, error: m.mutations.invalidValue };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_assignment_topic", {
    p_assignment_id: assignmentId,
    p_student_id: studentId,
    p_topic: topic,
  });
  if (error) return fail(error);
  refresh(user);
  return { ok: true };
}

/** Imtihonni oʻqituvchi qoʻlda boshqaradi: ochish (N daqiqa), yopish, yana yashirish. */
export async function examControlAction(
  assignmentId: string,
  op: "open" | "close" | "hide",
  minutes?: number,
): Promise<{ ok: true } | { ok: false; error?: string }> {
  const user = await requireRole(...STAFF);
  if (!idSchema.safeParse(assignmentId).success) return { ok: false, error: m.mutations.invalidValue };
  const supabase = await createClient();
  let error: DbErrorLike | null = null;
  if (op === "open") {
    const min = Math.round(Number(minutes));
    if (!Number.isFinite(min) || min < 1 || min > 600) return { ok: false, error: m.mutations.invalidValue };
    ({ error } = await supabase.rpc("exam_open", { p_assignment_id: assignmentId, p_minutes: min }));
  } else if (op === "close") {
    ({ error } = await supabase.rpc("exam_close", { p_assignment_id: assignmentId }));
  } else {
    ({ error } = await supabase.rpc("exam_hide", { p_assignment_id: assignmentId }));
  }
  if (error) return fail(error);
  refresh(user);
  return { ok: true };
}
