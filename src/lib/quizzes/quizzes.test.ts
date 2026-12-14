// Testlar: javobni solishtirish (bazadagi quiz_norm bilan bir xil), baholash, savollar tekshiruvi,
// taymer va sahifa komponentlarini serverda chizib koʻrish.
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { formatCountdown, isAnswered, newOptionId, quizNorm, remainingMs, scoreAnswer } from "./model";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push() {}, refresh() {}, replace() {} }),
  usePathname: () => "/teacher/quizzes/x",
}));
vi.mock("@/lib/quizzes/actions", () => ({
  createQuizAction: vi.fn(),
  saveQuizSettingsAction: vi.fn(),
  saveQuizQuestionsAction: vi.fn(),
  duplicateQuizAction: vi.fn(),
  startQuizAction: vi.fn(),
  saveQuizAnswersAction: vi.fn(),
  submitQuizAction: vi.fn(),
  gradeAttemptAction: vi.fn(),
  voidAttemptAction: vi.fn(),
}));
vi.mock("@/lib/assignments/actions", () => ({
  saveAssignmentAction: vi.fn(),
  setAssignmentPublishedAction: vi.fn(),
  deleteAssignmentAction: vi.fn(),
  reorderAssignmentsAction: vi.fn(),
}));

const { checkQuestions, quizSettingsSchema } = await import("@/lib/validation/quizzes");
const { QuestionsEditor, QuizSettingsForm } = await import("@/components/quizzes/quiz-editor");
const { QuizRunner } = await import("@/components/quizzes/quiz-runner");
const { AttemptGradeForm, StartQuizButton, VoidAttemptButton } = await import("@/components/quizzes/quiz-controls");

describe("quizNorm (SQL private.quiz_norm bilan bir xil)", () => {
  // Qiymatlar mahalliy bazadagi private.quiz_norm natijalaridan olingan
  const cases: [string, string][] = [
    ["3,50", "3.5"],
    ["  Toshkent   shahri ", "toshkent shahri"],
    ["-0.0", "0"],
    ["007", "7"],
    ["+5", "5"],
    ["1e5", "1e5"],
    ["0", "0"],
    ["-12.300", "-12.3"],
    ["ABC", "abc"],
    ["3.", "3."],
    ["-007.10", "-7.1"],
  ];
  it.each(cases)("%s -> %s", (input, expected) => {
    expect(quizNorm(input)).toBe(expected);
  });
});

describe("scoreAnswer", () => {
  it("bitta toʻgʻri javob", () => {
    const q = { kind: "single" as const, points: 2, answer: ["b"] };
    expect(scoreAnswer(q, "b")).toBe(2);
    expect(scoreAnswer(q, "a")).toBe(0);
    expect(scoreAnswer(q, null)).toBe(0);
  });
  it("bir nechta toʻgʻri: faqat aniq toʻplam", () => {
    const q = { kind: "multiple" as const, points: 3, answer: ["a", "c"] };
    expect(scoreAnswer(q, ["c", "a"])).toBe(3);
    expect(scoreAnswer(q, ["a"])).toBe(0);
    expect(scoreAnswer(q, ["a", "b", "c"])).toBe(0);
    expect(scoreAnswer(q, "a")).toBe(0);
  });
  it("qisqa javob: harf, boʻsh joy va vergul farqi hisobga olinmaydi", () => {
    const q = { kind: "short" as const, points: 1, answer: ["Toshkent", "3.5"] };
    expect(scoreAnswer(q, "  toshkent ")).toBe(1);
    expect(scoreAnswer(q, "3,50")).toBe(1);
    expect(scoreAnswer(q, "Samarqand")).toBe(0);
    expect(scoreAnswer(q, "   ")).toBe(0);
  });
  it("ochiq savol — qoʻlda", () => {
    expect(scoreAnswer({ kind: "open", points: 5, answer: [] }, "matn")).toBeNull();
  });
  it("isAnswered", () => {
    expect(isAnswered(null)).toBe(false);
    expect(isAnswered(" ")).toBe(false);
    expect(isAnswered([])).toBe(false);
    expect(isAnswered(["a"])).toBe(true);
    expect(isAnswered("x")).toBe(true);
  });
});

describe("checkQuestions", () => {
  const single = { kind: "single", prompt: "2+2?", points: 1, options: [{ id: "a", text: "3" }, { id: "b", text: "4" }], answer: ["b"] };
  it("toʻgʻri savollar oʻtadi, ochiq savolning variantlari tozalanadi", () => {
    const result = checkQuestions([
      single,
      { kind: "open", prompt: "Izohlang", points: 5, options: [{ id: "x", text: "y" }], answer: ["z"] },
      { kind: "short", prompt: "Poytaxt?", points: 2, options: [], answer: [" Toshkent ", "Toshkent", ""] },
    ]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.questions[1]).toMatchObject({ options: [], answer: [] });
      expect(result.questions[2].answer).toEqual(["Toshkent"]);
    }
  });
  it("xatolar savol raqami bilan", () => {
    const bad = checkQuestions([single, { ...single, answer: [] }]);
    expect(bad).toMatchObject({ ok: false, issue: { index: 1 } });
    expect(checkQuestions([{ ...single, answer: ["a", "b"] }])).toMatchObject({ ok: false, issue: { index: 0 } });
    expect(checkQuestions([{ ...single, options: [{ id: "a", text: "x" }] }])).toMatchObject({ ok: false, issue: { index: 0 } });
    expect(checkQuestions([{ ...single, answer: ["zz"] }])).toMatchObject({ ok: false, issue: { index: 0 } });
    expect(checkQuestions([{ ...single, points: 0 }])).toMatchObject({ ok: false, issue: { index: 0 } });
    expect(checkQuestions([{ kind: "short", prompt: "?", points: 1, options: [], answer: [] }])).toMatchObject({ ok: false });
    expect(checkQuestions([])).toMatchObject({ ok: false, issue: { index: -1 } });
    expect(checkQuestions(Array.from({ length: 11 }, () => ({ ...single, points: 100 })))).toMatchObject({
      ok: false,
      issue: { index: -1 },
    });
  });
});

describe("quizSettingsSchema", () => {
  const base = {
    title: "Test",
    description: "",
    opensAt: "",
    dueAt: "",
    timeLimit: "",
    maxAttempts: "2",
    showAnswers: "after_submit",
  };
  it("boʻsh vaqt chegarasi — null", () => {
    const parsed = quizSettingsSchema.parse(base);
    expect(parsed).toMatchObject({ timeLimit: null, maxAttempts: 2, opensAt: null, dueAt: null, isPublished: false });
  });
  it("chegaralar", () => {
    expect(quizSettingsSchema.safeParse({ ...base, timeLimit: "0" }).success).toBe(false);
    expect(quizSettingsSchema.safeParse({ ...base, timeLimit: "45" }).success).toBe(true);
    expect(quizSettingsSchema.safeParse({ ...base, maxAttempts: "11" }).success).toBe(false);
    expect(quizSettingsSchema.safeParse({ ...base, showAnswers: "sometimes" }).success).toBe(false);
    expect(
      quizSettingsSchema.safeParse({ ...base, opensAt: "2026-12-20T10:00:00Z", dueAt: "2026-12-20T09:00:00Z" }).success,
    ).toBe(false);
  });
});

describe("taymer", () => {
  it("server soati farqi bilan", () => {
    const deadline = "2026-12-12T10:00:00.000Z";
    const client = Date.parse("2026-12-12T09:59:00.000Z");
    expect(remainingMs(deadline, client, 0)).toBe(60_000);
    expect(remainingMs(deadline, client, 30_000)).toBe(30_000);
    expect(remainingMs(deadline, client, 120_000)).toBe(0);
    expect(remainingMs(null, client, 0)).toBeNull();
  });
  it("formatCountdown", () => {
    expect(formatCountdown(65_000)).toBe("01:05");
    expect(formatCountdown(3_725_000)).toBe("1:02:05");
    expect(formatCountdown(0)).toBe("00:00");
    expect(formatCountdown(500)).toBe("00:01");
  });
  it("newOptionId takrorlanmaydi", () => {
    const ids = new Set<string>();
    for (let i = 0; i < 200; i++) ids.add(newOptionId(ids));
    expect(ids.size).toBe(200);
  });
});

describe("komponentlar (render)", () => {
  const questions = [
    { id: "11111111-1111-4111-8111-111111111111", kind: "single" as const, prompt: "**2+2**?", points: 1, options: [{ id: "a", text: "3" }, { id: "b", text: "4" }], given: "b" },
    { id: "22222222-2222-4222-8222-222222222222", kind: "multiple" as const, prompt: "Juft sonlar", points: 2, options: [{ id: "a", text: "2" }, { id: "b", text: "3" }], given: null },
    { id: "33333333-3333-4333-8333-333333333333", kind: "short" as const, prompt: "Poytaxt", points: 1, options: [], given: "Toshkent" },
    { id: "44444444-4444-4444-8444-444444444444", kind: "open" as const, prompt: "Izoh", points: 5, options: [], given: null },
  ];

  it("QuizRunner: taymer, savollar va javoblar", () => {
    const html = renderToString(
      h(QuizRunner, {
        attemptId: "a1",
        title: "Nazorat",
        attemptNo: 2,
        deadlineAt: new Date(Date.now() + 5 * 60_000).toISOString(),
        serverNow: new Date().toISOString(),
        questions,
      }),
    );
    expect(html).toContain('role="timer"');
    expect(html).toContain("<strong>2+2</strong>");
    expect(html).toContain('value="Toshkent"');
    expect(html.match(/type="radio"/g)?.length).toBe(2);
    expect(html.match(/type="checkbox"/g)?.length).toBe(2);
    expect(html).toContain("<textarea");
  });

  it("QuestionsEditor: qulflangan holat", () => {
    const html = renderToString(
      h(QuestionsEditor, {
        assignmentId: "x",
        locked: true,
        initial: [{ kind: "short", prompt: "Poytaxt", points: 1, options: [], answer: ["Toshkent", "Tashkent"] }],
      }),
    );
    expect(html).toContain("Toshkent\nTashkent");
    expect(html).toContain("disabled");
    expect(html).not.toContain("Savollarni saqlash");
  });

  it("QuizSettingsForm va boshqaruv tugmalari", () => {
    const settings = renderToString(
      h(QuizSettingsForm, {
        quiz: {
          id: "x",
          title: "Nazorat",
          description: null,
          opensAt: null,
          dueAt: "2026-12-20T10:00:00Z",
          timeLimitMinutes: 30,
          maxAttempts: 2,
          shuffleQuestions: true,
          shuffleOptions: false,
          showAnswers: "after_close",
          isPublished: false,
          assessment: "chsb",
          quarter: 2,
          proctored: true,
        },
      }),
    );
    expect(settings).toContain('value="30"');
    expect(settings).toContain('value="after_close"');
    expect(renderToString(h(StartQuizButton, { assignmentId: "x", resume: false, label: "Boshlash" }))).toContain("Boshlash");
    expect(renderToString(h(VoidAttemptButton, { attemptId: "x", label: "1-urinish" }))).toContain("button");
    const grade = renderToString(
      h(AttemptGradeForm, { attemptId: "x", questions: [{ id: "q", n: 4, points: 5, earned: 3 }], feedback: "Yaxshi", regrade: true }),
    );
    expect(grade).toContain('value="3"');
    expect(grade).toContain("Yaxshi");
  });
});
