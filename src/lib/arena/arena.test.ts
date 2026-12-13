// Arena: chiqishni solishtirish, cheklov tekshiruvi, darajalar va Judge0 mijozi (fetch taqlidi).
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { outputsMatch, tokens } = await import("./checker");
const { findViolation, stripCommentsAndStrings } = await import("./constraint");
const { levelInfo, levelThreshold, rankFor } = await import("./game");
const judge0 = await import("./judge0");

describe("checker", () => {
  it("tokenlar boʻyicha solishtiradi", () => {
    expect(outputsMatch("exact", null, "1 2\n", "1\n2")).toBe(true);
    expect(outputsMatch("exact", null, "1 2 3", "1 2")).toBe(false);
    expect(outputsMatch("exact", null, "YES", "yes")).toBe(false);
    expect(tokens("  ")).toEqual([]);
  });
  it("float rejimi eps bilan", () => {
    expect(outputsMatch("float", 0.01, "25.12", "25.12")).toBe(true);
    expect(outputsMatch("float", 0.01, "25.13", "25.12")).toBe(true);
    expect(outputsMatch("float", 0.01, "25.14", "25.12")).toBe(false);
    expect(outputsMatch("float", 0.0001, "-0.0000", "0.0000")).toBe(true);
    expect(outputsMatch("float", 0.01, "2000.00 so'm qimmat", "2000.0 so'm qimmat")).toBe(true);
    expect(outputsMatch("float", 0.01, "2000.00 so'm arzon", "2000.00 so'm qimmat")).toBe(false);
    expect(outputsMatch("float", 0.01, "inf", "inf")).toBe(true);
    expect(outputsMatch("float", 0.01, "nan", "1.00")).toBe(false);
    expect(outputsMatch("float", 0.01, "Infinity", "1e400")).toBe(false);
  });
  it("nocase — harf katta-kichikligi farqlanmaydi", () => {
    expect(outputsMatch("nocase", null, "yes", "YES")).toBe(true);
    expect(outputsMatch("nocase", null, "Yes no", "YES NO")).toBe(true);
    expect(outputsMatch("nocase", null, "yes", "no")).toBe(false);
    expect(outputsMatch("exact", null, "yes", "YES")).toBe(false);
  });
});

describe("constraint", () => {
  const rule = { forbid_words: ["if", "else", "str"], forbid_chars: "?[" };
  it("izoh va satrdagi soʻzlarni hisobga olmaydi", () => {
    expect(findViolation(rule, "n = int(input())  # if ishlatmaymiz\nprint(n % 10 * 10 + n // 10)", "python")).toBeNull();
    expect(findViolation(rule, 'print("if")', "python")).toBeNull();
    expect(findViolation(rule, "# o'qing\nprint(1)", "python")).toBeNull();
  });
  it("taqiqlarni topadi", () => {
    expect(findViolation(rule, "if n > 5:\n  print(1)", "python")).toBe("if");
    expect(findViolation(rule, "print(str(n)[::-1])", "python")).toBe("str");
    expect(findViolation(rule, "int a = n > 0 ? 1 : 2;", "cpp")).toBe("?");
    expect(findViolation(rule, "// if\n/* else */ int x = 1;", "cpp")).toBeNull();
  });
  it("Java main imzosi ruxsat", () => {
    const code = "public class Main { public static void main(String[] args) { int x = 1; } }";
    expect(findViolation(rule, code, "java")).toBeNull();
  });
  it("JS shablon satrlari", () => {
    expect(stripCommentsAndStrings("const s = `if ${x}`;", "javascript")).toBe('const s = "";');
  });
  it("qoida yoʻq — null", () => expect(findViolation(null, "if", "python")).toBeNull());
  it("boʻlish/koʻpaytirish taqiqi: #include, import va JS regex hisoblanmaydi", () => {
    const ops = { forbid_chars: "*/%[", forbid_seq: ["**"] };
    expect(findViolation(ops, "#include <bits/stdc++.h>\nint main(){ long long a; cin >> a; }", "cpp")).toBeNull();
    expect(findViolation(ops, "import java.util.*;\npublic class Main { public static void main(String[] args) {} }", "java")).toBeNull();
    expect(
      findViolation(ops, "const data = require('fs').readFileSync(0, 'utf8').trim().split(/\\s+/);\nconsole.log(data.shift());", "javascript"),
    ).toBeNull();
    expect(findViolation(ops, "int x = a / b;", "cpp")).toBe("/");
    expect(findViolation(ops, "const y = (a + b) / 2;", "javascript")).toBe("/");
    expect(findViolation({ forbid_seq: ["**"] }, "print(a ** 2)", "python")).toBe("**");
    expect(findViolation({ forbid_seq: ["**"] }, "print(a * a)", "python")).toBeNull();
  });
});

describe("game", () => {
  it("darajalar", () => {
    expect(levelThreshold(1)).toBe(0);
    expect(levelThreshold(2)).toBe(50);
    expect(levelInfo(0).level).toBe(1);
    expect(levelInfo(49).level).toBe(1);
    expect(levelInfo(50).level).toBe(2);
    expect(levelInfo(160).level).toBe(3);
    expect(levelInfo(100).progress).toBeCloseTo(0.5);
    expect(rankFor(1)).toBe("novice");
    expect(rankFor(4)).toBe("explorer");
    expect(rankFor(99)).toBe("legend");
  });
});

describe("judge0", () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
    vi.unstubAllGlobals();
  });

  function fakeJudge(run: (stdin: string, source: string) => { status_id: number; stdout?: string; compile_output?: string }) {
    const store = new Map<string, object>();
    let n = 0;
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push(`${init.method} ${url}`);
      const headers = init.headers as Record<string, string>;
      if (headers["X-Auth-Token"] !== "secret-token") return new Response("no", { status: 401 });
      if (init.method === "POST") {
        const body = JSON.parse(String(init.body)) as { submissions: Array<{ stdin: string; source_code: string }> };
        const out = body.submissions.map((s) => {
          const token = `t${++n}`;
          const r = run(Buffer.from(s.stdin, "base64").toString(), Buffer.from(s.source_code, "base64").toString());
          store.set(token, {
            token,
            status_id: r.status_id,
            stdout: r.stdout === undefined ? null : Buffer.from(r.stdout).toString("base64"),
            compile_output: r.compile_output ? Buffer.from(r.compile_output).toString("base64") : null,
            time: "0.01",
            memory: 1000,
          });
          return { token };
        });
        return Response.json(out);
      }
      const tokensParam = new URL(url).searchParams.get("tokens") ?? "";
      return Response.json({ submissions: tokensParam.split(",").map((t) => store.get(t)) });
    });
    return calls;
  }

  const tests = [
    { input: "4", output: "16" },
    { input: "1", output: "4" },
    { input: "10", output: "40" },
  ];
  const limits = { timeLimitMs: 1000, memoryKb: 65536 };

  it("sozlanmagan — mavjud emas", async () => {
    delete process.env.JUDGE0_URL;
    expect(judge0.judgeConfigured()).toBe(false);
    await expect(judge0.runOnce("python", "print(1)", "", limits)).rejects.toThrow("judge_not_configured");
  });

  it("toʻgʻri yechim — accepted, namunalar alohida", async () => {
    process.env.JUDGE0_URL = "https://judge.example.com/";
    process.env.JUDGE0_TOKEN = "secret-token";
    const calls = fakeJudge((stdin) => ({ status_id: 3, stdout: `${Number(stdin) * 4}\n` }));
    const r = await judge0.judge("python", "x", tests, { kind: "exact", eps: null }, limits, 1);
    expect(r.status).toBe("accepted");
    expect(r.passed).toBe(3);
    expect(calls.filter((c) => c.startsWith("POST")).length).toBe(2);
    expect(calls[0]).toContain("https://judge.example.com/submissions/batch");
  });

  it("yashirin testdagi xato — natija koʻrsatilmaydi", async () => {
    process.env.JUDGE0_URL = "https://judge.example.com";
    process.env.JUDGE0_TOKEN = "secret-token";
    fakeJudge((stdin) => ({ status_id: 3, stdout: stdin === "10" ? "41" : `${Number(stdin) * 4}` }));
    const r = await judge0.judge("python", "x", tests, { kind: "exact", eps: null }, limits, 1);
    expect(r).toMatchObject({ status: "wrong_answer", passed: 2, failedTest: 3, message: null });
  });

  it("namunadagi xato — chiqish koʻrsatiladi; kompilyatsiya xatosi", async () => {
    process.env.JUDGE0_URL = "https://judge.example.com";
    process.env.JUDGE0_TOKEN = "secret-token";
    fakeJudge(() => ({ status_id: 3, stdout: "15" }));
    const r = await judge0.judge("cpp", "x", tests, { kind: "exact", eps: null }, limits, 1);
    expect(r).toMatchObject({ status: "wrong_answer", failedTest: 1, message: "15" });
    fakeJudge(() => ({ status_id: 6, compile_output: "error: expected ';'" }));
    const c = await judge0.judge("cpp", "x", tests, { kind: "exact", eps: null }, limits, 1);
    expect(c).toMatchObject({ status: "compile_error", message: "error: expected ';'" });
  });

  it("notoʻgʻri token — server mavjud emas", async () => {
    process.env.JUDGE0_URL = "https://judge.example.com";
    process.env.JUDGE0_TOKEN = "wrong";
    fakeJudge(() => ({ status_id: 3, stdout: "" }));
    await expect(judge0.runOnce("python", "x", "", limits)).rejects.toBeInstanceOf(judge0.JudgeUnavailableError);
  });

  it("til raqamini almashtirish", () => {
    process.env.JUDGE0_LANG_PYTHON = "92";
    expect(judge0.languageId("python")).toBe(92);
    expect(judge0.languageId("java")).toBe(62);
  });
});
