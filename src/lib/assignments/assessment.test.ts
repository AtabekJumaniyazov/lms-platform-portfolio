import { describe, expect, it } from "vitest";
import { studentTotals } from "./assessment";

const A = [
  { id: "f1", assessment: "formative" as const, maxScore: 10 },
  { id: "b3", assessment: "bsb" as const, maxScore: 20 },
  { id: "b4", assessment: "bsb" as const, maxScore: 30 },
  { id: "c1", assessment: "chsb" as const, maxScore: 40 },
];

describe("studentTotals", () => {
  it("turlar boʻyicha qoʻshadi va jami 100 dan", () => {
    const t = studentTotals(A, new Map([["f1", 8], ["b3", 15], ["b4", 27], ["c1", 33.5]]));
    expect(t.formative.earned).toBe(8);
    expect(t.bsb.earned).toBe(42);
    expect(t.chsb.earned).toBe(33.5);
    expect(t.total).toBe(83.5);
    expect(t.totalCap).toBe(100);
    expect(t.bsb.pending).toBe(false);
  });
  it("chegaradan oshmaydi va baholanmaganini belgilaydi", () => {
    const t = studentTotals(
      [...A, { id: "b5", assessment: "bsb", maxScore: 30 }],
      new Map<string, number | null>([["b3", 20], ["b4", 30], ["b5", 30], ["c1", null]]),
    );
    expect(t.bsb.earned).toBe(50);
    expect(t.bsb.planned).toBe(50);
    expect(t.chsb.pending).toBe(true);
    expect(t.formative.pending).toBe(true);
  });
  it("faqat 4-BSB eʼlon qilingan boʻlsa", () => {
    const t = studentTotals([A[2]], new Map([["b4", 21]]));
    expect(t.bsb).toEqual({ earned: 21, planned: 30, cap: 50, pending: false });
    expect(t.total).toBe(21);
  });
});
