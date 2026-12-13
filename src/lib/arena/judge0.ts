import "server-only";
import { clip, outputsMatch, type CheckerKind } from "./checker";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_JUDGE0_IDS, TIME_FACTOR, type ArenaLanguage } from "./languages";

// Judge0 CE mijozi. Server maktab kompyuterida (Docker) ishlaydi va tunnel orqali
// ochiladi: JUDGE0_URL (masalan https://xxx.ngrok-free.app), JUDGE0_TOKEN (X-Auth-Token).
// Yashirin testlar faqat shu modul orqali Judge0'ga ketadi — brauzerga hech qachon.

function clean(value: string | undefined): string {
  return (value ?? "").trim().replace(/^["']+|["']+$/g, "");
}

export function judgeConfig(): { url: string; token: string | null } | null {
  const url = clean(process.env.JUDGE0_URL).replace(/\/+$/, "");
  if (!/^https?:\/\/[^\s]+$/.test(url)) return null;
  const token = clean(process.env.JUDGE0_TOKEN);
  return { url, token: token || null };
}

export function judgeConfigured(): boolean {
  return judgeConfig() !== null;
}

export function languageId(lang: ArenaLanguage): number {
  const fromEnv = Number(clean(process.env[`JUDGE0_LANG_${lang.toUpperCase()}`]));
  return Number.isInteger(fromEnv) && fromEnv > 0 ? fromEnv : DEFAULT_JUDGE0_IDS[lang];
}

export class JudgeUnavailableError extends Error {
  constructor(message = "judge_unavailable") {
    super(message);
    this.name = "JudgeUnavailableError";
  }
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const unb64 = (s: string | null | undefined) => (s ? Buffer.from(s, "base64").toString("utf8") : "");

type JudgeResult = {
  token?: string;
  status?: { id: number; description: string };
  status_id?: number;
  stdout?: string | null;
  stderr?: string | null;
  compile_output?: string | null;
  message?: string | null;
  time?: string | null;
  memory?: number | null;
};

export type Limits = { timeLimitMs: number; memoryKb: number };

function limitsFor(lang: ArenaLanguage, limits: Limits) {
  const f = TIME_FACTOR[lang];
  const cpu = Math.min(15, Math.round(((limits.timeLimitMs / 1000) * f.mul + f.add) * 10) / 10);
  return {
    cpu_time_limit: cpu,
    wall_time_limit: Math.min(30, Math.round((cpu * 3 + 2) * 10) / 10),
    // JVM uchun xotira kamida 256 MB
    memory_limit: lang === "java" ? Math.max(limits.memoryKb, 262144) : limits.memoryKb,
    // Chiqish hajmi (KB)
    max_file_size: 4096,
  };
}

async function call(path: string, init: RequestInit, timeoutMs = 20000): Promise<unknown> {
  const config = judgeConfig();
  if (!config) throw new JudgeUnavailableError("judge_not_configured");
  const headers: Record<string, string> = {
    "content-type": "application/json",
    // ngrok bepul tunnelining ogohlantirish sahifasini chetlab oʻtish
    "ngrok-skip-browser-warning": "1",
  };
  if (config.token) headers["X-Auth-Token"] = config.token;
  let res: Response;
  try {
    res = await fetch(`${config.url}${path}`, {
      ...init,
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new JudgeUnavailableError();
  }
  if (res.status === 401 || res.status === 403) throw new JudgeUnavailableError("judge_auth");
  if (!res.ok) throw new JudgeUnavailableError(`judge_http_${res.status}`);
  try {
    return await res.json();
  } catch {
    throw new JudgeUnavailableError("judge_bad_response");
  }
}

/** Judge0 MAX_SUBMISSION_BATCH_SIZE (standart 20). Kamroq soʻrov — tunnel limitlari uchun ham foydali. */
const BATCH = 20;
const FIELDS = "token,status_id,status,stdout,stderr,compile_output,message,time,memory";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Sarfni hisoblash (kompilyator limiti uchun). Xato tekshiruvga taʼsir qilmaydi. */
async function recordUsage(runs: number): Promise<void> {
  try {
    const { error } = await createAdminClient().rpc("judge_usage_add", { p_runs: runs });
    if (error) console.error("judge usage:", error.message);
  } catch (e) {
    console.error("judge usage:", e instanceof Error ? e.message : e);
  }
}

/** Bir nechta kirish uchun dastur ishga tushiriladi; natijalar kirish tartibida. */
export async function runBatch(
  lang: ArenaLanguage,
  source: string,
  inputs: string[],
  limits: Limits,
  deadline = Date.now() + 45000,
): Promise<JudgeResult[]> {
  const base = { language_id: languageId(lang), source_code: b64(source), ...limitsFor(lang, limits) };
  const created = (await call("/submissions/batch?base64_encoded=true", {
    method: "POST",
    body: JSON.stringify({ submissions: inputs.map((stdin) => ({ ...base, stdin: b64(stdin) })) }),
  })) as Array<{ token?: string; error?: unknown }>;
  if (!Array.isArray(created) || created.some((c) => !c.token)) throw new JudgeUnavailableError("judge_rejected");
  const tokens = created.map((c) => c.token as string);
  await recordUsage(tokens.length);

  const results = new Map<string, JudgeResult>();
  let delay = 700;
  while (results.size < tokens.length) {
    if (Date.now() > deadline) throw new JudgeUnavailableError("judge_timeout");
    await sleep(delay);
    delay = Math.min(2000, delay + 300);
    const pending = tokens.filter((t) => !results.has(t));
    const data = (await call(
      `/submissions/batch?tokens=${pending.join(",")}&base64_encoded=true&fields=${FIELDS}`,
      { method: "GET" },
    )) as { submissions?: JudgeResult[] };
    for (const r of data.submissions ?? []) {
      const id = r.status_id ?? r.status?.id ?? 0;
      if (r.token && id > 2) results.set(r.token, r);
    }
  }
  return tokens.map((t) => results.get(t) as JudgeResult);
}

export type Verdict =
  | "accepted"
  | "wrong_answer"
  | "time_limit"
  | "memory_limit"
  | "runtime_error"
  | "compile_error"
  | "judge_error";

function verdictOf(r: JudgeResult): Verdict | "ran" {
  const id = r.status_id ?? r.status?.id ?? 0;
  if (id === 3 || id === 4) return "ran";
  if (id === 5) return "time_limit";
  if (id === 6) return "compile_error";
  if (id >= 7 && id <= 12) {
    const text = `${unb64(r.stderr)} ${r.message ?? ""}`;
    return /memory|bad_alloc|OutOfMemory|MemoryError/i.test(text) ? "memory_limit" : "runtime_error";
  }
  return "judge_error";
}

export type TestCase = { input: string; output: string };
export type JudgeOutcome = {
  status: Verdict;
  passed: number;
  total: number;
  failedTest: number | null;
  timeMs: number | null;
  memoryKb: number | null;
  message: string | null;
};

/**
 * Yuborishni tekshirish: avval namunalar, keyin yashirin testlar 20 tadan (Judge0 paket chegarasi);
 * birinchi xatoda toʻxtaydi. Kompilyatsiya xatosi birinchi testdayoq aniqlanadi.
 */
export async function judge(
  lang: ArenaLanguage,
  source: string,
  tests: TestCase[],
  checker: { kind: CheckerKind; eps: number | null },
  limits: Limits,
  sampleCount: number,
): Promise<JudgeOutcome> {
  const deadline = Date.now() + 50000;
  let passed = 0;
  let maxTime = 0;
  let maxMem = 0;
  const chunks: TestCase[][] = [];
  if (sampleCount > 0) chunks.push(tests.slice(0, sampleCount));
  for (let i = sampleCount; i < tests.length; i += BATCH) chunks.push(tests.slice(i, i + BATCH));

  for (const chunk of chunks) {
    const results = await runBatch(lang, source, chunk.map((t) => t.input), limits, deadline);
    for (let i = 0; i < chunk.length; i++) {
      const r = results[i];
      const v = verdictOf(r);
      maxTime = Math.max(maxTime, Math.round(Number(r.time ?? 0) * 1000));
      maxMem = Math.max(maxMem, Number(r.memory ?? 0));
      const testNo = passed + 1;
      const isSample = testNo <= sampleCount;
      const base = { passed, total: tests.length, failedTest: testNo, timeMs: maxTime, memoryKb: maxMem };
      if (v === "compile_error") {
        return { ...base, status: v, message: clip(unb64(r.compile_output) || r.message, 3000) };
      }
      if (v === "judge_error") {
        return { ...base, status: v, message: clip(r.message ?? r.status?.description ?? "", 500) };
      }
      if (v !== "ran") {
        // Xato matni faqat namunada koʻrsatiladi (yashirin test maʼlumoti chiqmasin)
        return { ...base, status: v, message: isSample ? clip(unb64(r.stderr), 1500) || null : null };
      }
      const got = unb64(r.stdout);
      if (!outputsMatch(checker.kind, checker.eps, got, chunk[i].output)) {
        return { ...base, status: "wrong_answer", message: isSample ? clip(got, 500) : null };
      }
      passed++;
    }
  }
  return {
    status: "accepted",
    passed,
    total: tests.length,
    failedTest: null,
    timeMs: maxTime,
    memoryKb: maxMem,
    message: null,
  };
}

export type RunOutcome = {
  status: Verdict | "ok";
  stdout: string;
  stderr: string;
  compileOutput: string;
  timeMs: number | null;
  memoryKb: number | null;
};

/** "Sinash": oʻquvchi kiritgan maʼlumot bilan bir marta ishga tushirish. */
export async function runOnce(lang: ArenaLanguage, source: string, stdin: string, limits: Limits): Promise<RunOutcome> {
  const [r] = await runBatch(lang, source, [stdin], limits, Date.now() + 30000);
  const v = verdictOf(r);
  return {
    status: v === "ran" ? "ok" : v,
    stdout: clip(unb64(r.stdout), 20000),
    stderr: clip(unb64(r.stderr), 5000),
    compileOutput: clip(unb64(r.compile_output), 5000),
    timeMs: r.time ? Math.round(Number(r.time) * 1000) : null,
    memoryKb: r.memory ?? null,
  };
}

/** Sozlamalar sahifasi uchun: server javob beradimi. */
export async function judgeHealth(): Promise<{ ok: boolean; reason?: string }> {
  try {
    await call("/languages", { method: "GET" }, 8000);
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "error" };
  }
}
