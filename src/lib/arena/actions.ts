"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { m } from "@/i18n";
import { format } from "@/lib/utils";
import { requireRole } from "@/lib/auth/session";
import { dbErrorMessage } from "@/lib/db-errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { obj, str, num, optNum, list } from "@/lib/data/json";
import type { ConstraintRule } from "./constraint";
import { findViolation } from "./constraint";
import { judge, JudgeUnavailableError, runOnce, type RunOutcome } from "./judge0";
import { isArenaLanguage } from "./languages";
import { parseFinish, type SubmitResult } from "./model";
import type { Json } from "@/types/database";

// Arena amallari. Har bir ruxsat bazada tekshiriladi (RPC'lar); yashirin testlar
// faqat shu yerda service_role orqali olinadi va Judge0'ga yuboriladi.

export type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

const uuid = z.uuid();
const VIOLATIONS = ["fullscreen_exit", "blur", "hidden", "blocked_key", "paste", "copy", "context_menu", "devtools", "reload"] as const;

function fail(error: { message?: string } | null | undefined): { ok: false; error: string } {
  return { ok: false, error: dbErrorMessage(error) };
}

// ---------------------------------------------------------------------
// Sessiya
// ---------------------------------------------------------------------
export async function startArenaSessionAction(setId: string): Promise<Result<string>> {
  await requireRole("student");
  if (!uuid.safeParse(setId).success) return { ok: false, error: m.mutations.invalidValue };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("arena_start_session", { p_set_id: setId });
  if (error || !data) return fail(error);
  revalidatePath("/student", "layout");
  return { ok: true, data };
}

export async function reportViolationAction(
  sessionId: string,
  kind: string,
): Promise<Result<{ locked: boolean; strikes: number; limit: number }>> {
  await requireRole("student");
  if (!uuid.safeParse(sessionId).success || !(VIOLATIONS as readonly string[]).includes(kind)) {
    return { ok: false, error: m.mutations.invalidValue };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("arena_violation", { p_session_id: sessionId, p_kind: kind });
  if (error) return fail(error);
  const o = obj(data);
  return { ok: true, data: { locked: o.locked === true, strikes: num(o.strikes), limit: num(o.limit) } };
}

const codeSchema = z.string().trim().min(1).max(32);

export async function unlockArenaAction(sessionId: string, code: string): Promise<Result<boolean>> {
  await requireRole("student");
  const c = codeSchema.safeParse(code);
  if (!uuid.safeParse(sessionId).success || !c.success) return { ok: false, error: m.arena.wrongCode };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("arena_unlock", { p_session_id: sessionId, p_code: c.data });
  if (error) return fail(error);
  return data ? { ok: true, data: true } : { ok: false, error: m.arena.wrongCode };
}

export async function exitArenaAction(sessionId: string, code?: string): Promise<Result<string>> {
  await requireRole("student");
  if (!uuid.safeParse(sessionId).success) return { ok: false, error: m.mutations.invalidValue };
  const c = code === undefined ? null : codeSchema.safeParse(code);
  if (c && !c.success) return { ok: false, error: m.arena.wrongCode };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("arena_exit", {
    p_session_id: sessionId,
    ...(c ? { p_code: c.data } : {}),
  });
  if (error) return fail(error);
  if (data === "wrong_code") return { ok: false, error: m.arena.wrongCode };
  revalidatePath("/student", "layout");
  return { ok: true, data: data ?? "goal" };
}

// ---------------------------------------------------------------------
// Kodni ishga tushirish va tekshirish
// ---------------------------------------------------------------------
const sourceSchema = z.string().min(1).max(65536);

async function problemLimits(problemId: string) {
  // Cheklovlar ochiq maʼlumot, lekin oʻquvchi masalalar jadvalini oʻqiy olmaydi — service orqali
  const admin = createAdminClient();
  const { data } = await admin
    .from("arena_problems")
    .select("time_limit_ms, memory_kb, constraint_rule")
    .eq("id", problemId)
    .maybeSingle();
  return data;
}

function judgeError(e: unknown): string {
  return e instanceof JudgeUnavailableError ? m.arena.judgeOffline : m.mutations.unknown;
}

export async function runCodeAction(
  problemId: string,
  language: string,
  source: string,
  stdin: string,
): Promise<Result<RunOutcome>> {
  await requireRole("student");
  if (!uuid.safeParse(problemId).success || !isArenaLanguage(language) || !sourceSchema.safeParse(source).success) {
    return { ok: false, error: m.mutations.invalidValue };
  }
  if (stdin.length > 20000) return { ok: false, error: m.arena.inputTooLong };
  const supabase = await createClient();
  const { error } = await supabase.rpc("arena_begin_run", { p_problem_id: problemId });
  if (error) return fail(error);
  const limits = await problemLimits(problemId);
  if (!limits) return { ok: false, error: m.mutations.notFound };
  const violation = findViolation(limits.constraint_rule as ConstraintRule | null, source, language);
  if (violation) return { ok: false, error: format(m.arena.constraintBroken, { token: violation }) };
  try {
    const out = await runOnce(language, source, stdin, { timeLimitMs: limits.time_limit_ms, memoryKb: limits.memory_kb });
    return { ok: true, data: out };
  } catch (e) {
    return { ok: false, error: judgeError(e) };
  }
}

export async function submitCodeAction(problemId: string, language: string, source: string): Promise<Result<SubmitResult>> {
  await requireRole("student");
  if (!uuid.safeParse(problemId).success || !isArenaLanguage(language) || !sourceSchema.safeParse(source).success) {
    return { ok: false, error: m.mutations.invalidValue };
  }
  const supabase = await createClient();
  const { data: submissionId, error } = await supabase.rpc("arena_begin_submission", {
    p_problem_id: problemId,
    p_language: language,
    p_source: source,
  });
  if (error || !submissionId) return fail(error);

  const admin = createAdminClient();
  const finish = async (
    status: string,
    o: { passed: number; total: number; failedTest?: number | null; timeMs?: number | null; memoryKb?: number | null; message?: string | null },
  ): Promise<Result<SubmitResult>> => {
    const { data, error: finishError } = await admin.rpc("arena_finish_submission", {
      p_submission_id: submissionId,
      p_status: status,
      p_passed: o.passed,
      p_total: o.total,
      ...(o.failedTest ? { p_failed_test: o.failedTest } : {}),
      ...(o.timeMs != null ? { p_time_ms: o.timeMs } : {}),
      ...(o.memoryKb != null ? { p_memory_kb: o.memoryKb } : {}),
      ...(o.message ? { p_message: o.message } : {}),
    });
    if (finishError) return fail(finishError);
    revalidatePath("/student", "layout");
    return {
      ok: true,
      data: {
        ...parseFinish(data),
        passed: o.passed,
        total: o.total,
        failedTest: o.failedTest ?? null,
        timeMs: o.timeMs ?? null,
        memoryKb: o.memoryKb ?? null,
        message: o.message ?? null,
      },
    };
  };

  const { data: payload, error: payloadError } = await admin.rpc("arena_judge_payload", { p_submission_id: submissionId });
  if (payloadError || !payload) return finish("judge_error", { passed: 0, total: 0, message: "payload" });
  const p = obj(payload);
  const problem = obj(p.problem);
  const tests = list(p.tests).map((t) => ({ input: str(t.input), output: str(t.output) }));
  const sampleCount = await sampleCountOf(str(problem.id));

  const violation = findViolation(obj(problem.constraint) as ConstraintRule, source, language);
  if (violation) {
    return finish("constraint", { passed: 0, total: tests.length, message: violation });
  }
  try {
    const outcome = await judge(
      language,
      source,
      tests,
      { kind: problem.checker === "float" || problem.checker === "nocase" ? problem.checker : "exact", eps: optNum(problem.eps) },
      { timeLimitMs: num(problem.time_limit_ms) || 2000, memoryKb: num(problem.memory_kb) || 262144 },
      sampleCount,
    );
    return finish(outcome.status, outcome);
  } catch (e) {
    await finish("judge_error", { passed: 0, total: tests.length, message: e instanceof Error ? e.message : "error" });
    return { ok: false, error: judgeError(e) };
  }
}

async function sampleCountOf(problemId: string): Promise<number> {
  const admin = createAdminClient();
  const { data } = await admin.from("arena_problems").select("samples").eq("id", problemId).maybeSingle();
  return Array.isArray(data?.samples) ? data.samples.length : 0;
}

export async function unlockHintAction(problemId: string): Promise<Result<string>> {
  await requireRole("student");
  if (!uuid.safeParse(problemId).success) return { ok: false, error: m.mutations.invalidValue };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("arena_unlock_hint", { p_problem_id: problemId });
  if (error || data === null) return fail(error);
  return { ok: true, data };
}

// ---------------------------------------------------------------------
// Doʻkon
// ---------------------------------------------------------------------
const itemSchema = z.string().regex(/^[a-z0-9-]{2,40}$/);

export async function buyItemAction(key: string): Promise<Result> {
  await requireRole("student");
  if (!itemSchema.safeParse(key).success) return { ok: false, error: m.mutations.invalidValue };
  const supabase = await createClient();
  const { error } = await supabase.rpc("arena_buy", { p_item_key: key });
  if (error) return fail(error);
  revalidatePath("/student/arena", "layout");
  return { ok: true, data: undefined };
}

export async function equipItemAction(key: string): Promise<Result> {
  await requireRole("student");
  if (!itemSchema.safeParse(key).success) return { ok: false, error: m.mutations.invalidValue };
  const supabase = await createClient();
  const { error } = await supabase.rpc("arena_equip", { p_item_key: key });
  if (error) return fail(error);
  revalidatePath("/student/arena", "layout");
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------------
// Oʻqituvchi va admin
// ---------------------------------------------------------------------
const STAFF = ["admin", "teacher"] as const;

export async function setGroupCodeAction(groupId: string, code: string): Promise<Result> {
  await requireRole(...STAFF);
  const c = z.string().trim().regex(/^[A-Za-z0-9]{6,16}$/).safeParse(code);
  if (!uuid.safeParse(groupId).success) return { ok: false, error: m.mutations.invalidValue };
  if (!c.success) return { ok: false, error: m.arena.codeFormat };
  const supabase = await createClient();
  const { error } = await supabase.rpc("arena_set_group_code", { p_group_id: groupId, p_code: c.data });
  if (error) return fail(error);
  return { ok: true, data: undefined };
}

export async function staffSessionAction(sessionId: string, action: "unlock" | "end"): Promise<Result> {
  const user = await requireRole(...STAFF);
  if (!uuid.safeParse(sessionId).success || (action !== "unlock" && action !== "end")) {
    return { ok: false, error: m.mutations.invalidValue };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("arena_staff_session", { p_session_id: sessionId, p_action: action });
  if (error) return fail(error);
  revalidatePath(`/${user.role}/arena`, "layout");
  return { ok: true, data: undefined };
}

export async function awardCoinsAction(studentId: string, courseId: string, coins: number, note: string): Promise<Result> {
  const user = await requireRole(...STAFF);
  const n = z.number().int().min(-500).max(500).refine((v) => v !== 0).safeParse(coins);
  const t = z.string().trim().min(2).max(300).safeParse(note);
  if (!uuid.safeParse(studentId).success || !uuid.safeParse(courseId).success || !n.success) {
    return { ok: false, error: m.arena.awardRange };
  }
  if (!t.success) return { ok: false, error: m.arena.awardNote };
  const supabase = await createClient();
  const { error } = await supabase.rpc("arena_award", {
    p_student_id: studentId,
    p_course_id: courseId,
    p_coins: n.data,
    p_note: t.data,
  });
  if (error) return fail(error);
  revalidatePath(`/${user.role}/arena`, "layout");
  return { ok: true, data: undefined };
}

const settingsSchema = z.object({
  isPublished: z.boolean(),
  quizPassPercent: z.number().int().min(0).max(100),
  sessionGoal: z.number().int().min(1).max(50),
  lockAfterViolations: z.number().int().min(1).max(20),
});

export async function updateArenaSetAction(setId: string, settings: z.input<typeof settingsSchema>): Promise<Result> {
  const user = await requireRole(...STAFF);
  const s = settingsSchema.safeParse(settings);
  if (!uuid.safeParse(setId).success || !s.success) return { ok: false, error: m.mutations.invalidValue };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("arena_sets")
    .update({
      is_published: s.data.isPublished,
      quiz_pass_percent: s.data.quizPassPercent,
      session_goal: s.data.sessionGoal,
      lock_after_violations: s.data.lockAfterViolations,
    })
    .eq("id", setId)
    .select("id");
  if (error) return fail(error);
  if (!data?.length) return { ok: false, error: m.mutations.forbidden };
  revalidatePath(`/${user.role}/arena`, "layout");
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------------
// Mazmun paketini import qilish (markaz admini)
// ---------------------------------------------------------------------
export async function importArenaPackAction(key: string): Promise<Result<{ problems: number; quizSkipped: number }>> {
  await requireRole("admin");
  const { getPack } = await import("./packs");
  const pack = getPack(key);
  if (!pack) return { ok: false, error: m.mutations.notFound };
  const supabase = await createClient();
  // Har bir mavzu alohida chaqiruv: so'rov hajmi va statement_timeout chegarasidan uzoq turadi.
  // RPC idempotent (kod bo'yicha yangilaydi), shuning uchun yarim yo'lda to'xtasa — qayta bosish yetarli.
  let problems = 0;
  let quizSkipped = 0;
  for (const set of pack.sets) {
    const part = { ...pack, sets: [set] };
    const { data, error } = await supabase.rpc("arena_import_pack", { p_pack: part as unknown as Json });
    if (error) return fail(error);
    const o = obj(data);
    problems += num(o.problems);
    quizSkipped += num(o.quiz_skipped);
  }
  revalidatePath("/admin", "layout");
  return { ok: true, data: { problems, quizSkipped } };
}
