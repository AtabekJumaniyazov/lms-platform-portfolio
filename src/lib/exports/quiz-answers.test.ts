import { describe, expect, it, vi } from "vitest";
import type { QuizAnswerSheets } from "@/lib/data/quizzes";
import { answerText, quizAnswerSheet, quizAnswersDocx } from "./quiz-answers";

vi.mock("server-only", () => ({}));

const data: QuizAnswerSheets = {
  assignment: { id: "a", title: "2-BSB", maxScore: 25, course: "9-sinf Sun'iy intellekt" },
  questions: [
    { id: "q1", position: 0, kind: "single", prompt: "**3a)** Tur:\n\n```python\na = 2026\n```", points: 0.5,
      options: [{ id: "a", text: "int" }, { id: "b", text: "float" }], answer: ["a"] },
    { id: "q2", position: 1, kind: "open", prompt: "**4-tapsırma.** Programma jazıń.", points: 5, options: [], answer: null },
  ],
  students: [
    { id: "s1", fullName: "Namuna Oquvchi", username: "namuna.oquvchi", groups: "9-b 1-guruh", attemptNo: 1,
      status: "submitted", score: null, needsReview: true, violations: 0, startedAt: "2026-12-15T06:00:00Z",
      submittedAt: "2026-12-15T06:50:00Z", feedback: null,
      answers: { q1: "b", q2: "ism = input()\nprint(ism)" }, results: { q1: 0, q2: null } },
  ],
};

describe("quiz answers export", () => {
  it("variant javobini matn bilan beradi", () => {
    expect(answerText(data.questions[0], "a")).toBe("int");
    expect(answerText(data.questions[1], undefined)).toBe("");
  });
  it("Excel varagʻi: har savolga javob va ball ustuni", () => {
    const sheet = quizAnswerSheet(data);
    expect(sheet.columns).toHaveLength(4 + 4);
    expect(sheet.rows[0]).toEqual(["Namuna Oquvchi", "namuna.oquvchi", "9-b 1-guruh", null, "float", 0, "ism = input()\nprint(ism)", null]);
  });
  it("Word fayl yaratiladi", async () => {
    const bytes = await quizAnswersDocx(data);
    expect(bytes.length).toBeGreaterThan(5000);
    expect(String.fromCharCode(bytes[0], bytes[1])).toBe("PK");
    if (process.env.DOCX_OUT) (await import("node:fs")).writeFileSync(process.env.DOCX_OUT, bytes);
  });
});
