import { describe, expect, it } from "vitest";
import { dbErrorMessage } from "@/lib/db-errors";
import { inboxStatusParam, parseAssignmentView, parseInboxFilters, uuidParam } from "@/lib/data/filters";
import { assignmentSchema, gradeInputSchema, submissionInputSchema } from "@/lib/validation/assignments";
import { m } from "@/i18n";
import { isPathInSubmissionFolder, submissionFolder, submissionObjectPath, type SubmissionRef } from "./files";
import {
  DUE_SOON_MS,
  deadlineState,
  formatScore,
  fromLocalInputValue,
  gradeTotal,
  isTodo,
  percent,
  submitRule,
  toLocalInputValue,
} from "./status";

const NOW = Date.UTC(2026, 11, 10, 12, 0, 0);
const iso = (offsetMs: number) => new Date(NOW + offsetMs).toISOString();
const HOUR = 60 * 60 * 1000;

describe("muddat holati", () => {
  it("muddatsiz, ochiq, yaqin va oʻtgan", () => {
    expect(deadlineState(null, NOW)).toBe("none");
    expect(deadlineState("notoʻgʻri", NOW)).toBe("none");
    expect(deadlineState(iso(DUE_SOON_MS + HOUR), NOW)).toBe("open");
    expect(deadlineState(iso(HOUR), NOW)).toBe("soon");
    expect(deadlineState(iso(0), NOW)).toBe("overdue");
    expect(deadlineState(iso(-HOUR), NOW)).toBe("overdue");
  });
});

describe("topshirish qoidalari (submit_assignment bilan bir xil)", () => {
  const overdue = iso(-HOUR);
  const open = iso(5 * 24 * HOUR);

  it("baholangan ish — yakuniy", () => {
    expect(submitRule({ status: "graded", dueAt: open, allowLate: true, now: NOW })).toEqual({ allowed: false, reason: "graded" });
  });
  it("qayta ishlash — muddat oʻtgan boʻlsa ham yangi urinish, kechikkan emas", () => {
    expect(submitRule({ status: "needs_revision", dueAt: overdue, allowLate: false, now: NOW })).toEqual({
      allowed: true,
      mode: "revision",
      late: false,
    });
  });
  it("muddat oʻtgan: kechikishga ruxsat boʻlsa — kechikkan, boʻlmasa — yopiq", () => {
    expect(submitRule({ status: "not_submitted", dueAt: overdue, allowLate: true, now: NOW })).toEqual({
      allowed: true,
      mode: "new",
      late: true,
    });
    expect(submitRule({ status: "not_submitted", dueAt: overdue, allowLate: false, now: NOW })).toEqual({
      allowed: false,
      reason: "deadline",
    });
    expect(submitRule({ status: "submitted", dueAt: overdue, allowLate: false, now: NOW })).toEqual({
      allowed: false,
      reason: "deadline",
    });
  });
  it("tekshirilmagan ishni muddatgacha yangilash", () => {
    expect(submitRule({ status: "submitted", dueAt: open, allowLate: false, now: NOW })).toEqual({
      allowed: true,
      mode: "update",
      late: false,
    });
    expect(submitRule({ status: "not_submitted", dueAt: null, allowLate: false, now: NOW })).toEqual({
      allowed: true,
      mode: "new",
      late: false,
    });
  });
  it("bajarilishi kerak boʻlganlar", () => {
    expect(isTodo({ status: "not_submitted", dueAt: open, allowLate: false, now: NOW })).toBe(true);
    expect(isTodo({ status: "not_submitted", dueAt: overdue, allowLate: false, now: NOW })).toBe(false);
    expect(isTodo({ status: "needs_revision", dueAt: overdue, allowLate: false, now: NOW })).toBe(true);
    expect(isTodo({ status: "submitted", dueAt: open, allowLate: true, now: NOW })).toBe(false);
    expect(isTodo({ status: "graded", dueAt: open, allowLate: true, now: NOW })).toBe(false);
  });
});

describe("ballar", () => {
  it("foiz va formatlash", () => {
    expect(percent(88, 100)).toBe(88);
    expect(percent(7, 9)).toBe(78);
    expect(percent(5, 0)).toBe(0);
    expect(percent(150, 100)).toBe(100);
    expect(formatScore(88)).toBe("88");
    expect(formatScore(8.5)).toBe("8,5");
  });
  it("jami: faqat baholanganlar hisobga olinadi", () => {
    expect(
      gradeTotal([
        { maxScore: 100, cell: { status: "graded", score: 80 } },
        { maxScore: 50, cell: { status: "graded", score: 45.5 } },
        { maxScore: 100, cell: { status: "submitted", score: null } },
        { maxScore: 100, cell: { status: "needs_revision", score: 30 } },
        { maxScore: 100, cell: undefined },
      ]),
    ).toEqual({ earned: 125.5, possible: 150, graded: 2, percent: 84 });
    expect(gradeTotal([{ maxScore: 10, cell: undefined }])).toEqual({ earned: 0, possible: 0, graded: 0, percent: null });
  });
});

describe("datetime-local maydoni", () => {
  it("ISO <-> mahalliy vaqt (qurilma vaqt zonasida) aylanib qaytadi", () => {
    const value = "2026-12-15T18:30";
    const back = fromLocalInputValue(value);
    expect(back).not.toBe("");
    expect(toLocalInputValue(back)).toBe(value);
  });
  it("boʻsh va notoʻgʻri qiymatlar", () => {
    expect(fromLocalInputValue("")).toBe("");
    expect(fromLocalInputValue("15.12.2026")).toBe("");
    expect(toLocalInputValue(null)).toBe("");
    expect(toLocalInputValue("abc")).toBe("");
  });
});

describe("oʻquvchi ishlari fayllari", () => {
  const ref: SubmissionRef = {
    organizationId: "a0000000-0000-4000-8000-000000000001",
    studentId: "00000000-0000-4000-8000-0000000000a4",
    assignmentId: "33000000-0000-4000-8000-000000000001",
  };
  it("yoʻl: markaz/oʻquvchi/topshiriq/uuid-nom", () => {
    const path = submissionObjectPath(ref, "Hisobot (yakuniy).PDF", "11111111-0000-4000-8000-000000000001");
    expect(path).toBe(`${submissionFolder(ref)}11111111-0000-4000-8000-000000000001-Hisobot-yakuniy.pdf`);
    expect(isPathInSubmissionFolder(path, ref)).toBe(true);
  });
  it("begona papka va ichki papkalar rad etiladi", () => {
    expect(isPathInSubmissionFolder(`${submissionFolder({ ...ref, studentId: ref.assignmentId })}x.pdf`, ref)).toBe(false);
    expect(isPathInSubmissionFolder(`${submissionFolder(ref)}a/b.pdf`, ref)).toBe(false);
    expect(isPathInSubmissionFolder(`${submissionFolder(ref)}..x.pdf`, ref)).toBe(false);
    expect(isPathInSubmissionFolder(submissionFolder(ref), ref)).toBe(false);
  });
});

describe("topshiriq formasi", () => {
  const base = {
    title: "  1-uy   vazifa ",
    description: "Shart\r\nikkinchi qator",
    dueAt: "2026-12-15T13:30:00.000Z",
    maxScore: "8,5",
    allowText: "on",
    allowFiles: "on",
    allowedExtensions: ["PDF", "py", "pdf"],
    maxFileSizeMb: "10",
    maxFiles: "5",
    allowLate: null,
    isPublished: "on",
  };

  it("toʻgʻri qiymatlar tozalanadi", () => {
    const parsed = assignmentSchema.parse(base);
    expect(parsed).toEqual({
      title: "1-uy vazifa",
      description: "Shart\nikkinchi qator",
      dueAt: "2026-12-15T13:30:00.000Z",
      maxScore: 8.5,
      allowText: true,
      allowFiles: true,
      allowedExtensions: ["pdf", "py"],
      maxFileSizeMb: 10,
      maxFiles: 5,
      allowLate: false,
      isPublished: true,
      assessment: null,
      quarter: null,
    });
    expect(assignmentSchema.parse({ ...base, dueAt: "" }).dueAt).toBeNull();
    expect(assignmentSchema.parse({ ...base, assessment: "bsb", quarter: "2" })).toMatchObject({ assessment: "bsb", quarter: 2 });
    expect(assignmentSchema.safeParse({ ...base, assessment: "bsb", quarter: "" }).success).toBe(false);
    expect(assignmentSchema.safeParse({ ...base, assessment: "imtihon" }).success).toBe(false);
  });

  it("xatolar maydonlar boʻyicha", () => {
    const issues = (input: Record<string, unknown>) => {
      const result = assignmentSchema.safeParse(input);
      return result.success ? [] : result.error.issues.map((issue) => String(issue.path[0]));
    };
    expect(issues({ ...base, allowText: null, allowFiles: null })).toContain("allowText");
    expect(issues({ ...base, allowedExtensions: [] })).toContain("allowedExtensions");
    expect(issues({ ...base, allowFiles: null, allowedExtensions: [] })).toEqual([]);
    expect(issues({ ...base, maxScore: "0" })).toContain("maxScore");
    expect(issues({ ...base, maxScore: "abc" })).toContain("maxScore");
    expect(issues({ ...base, maxFiles: "21" })).toContain("maxFiles");
    expect(issues({ ...base, maxFileSizeMb: "1.5" })).toContain("maxFileSizeMb");
    expect(issues({ ...base, dueAt: "ertaga" })).toContain("dueAt");
    expect(issues({ ...base, dueAt: "1999-01-01T00:00:00Z" })).toContain("dueAt");
    expect(issues({ ...base, title: "x" })).toContain("title");
    expect(issues({ ...base, allowedExtensions: ["../x"] })).toContain("allowedExtensions");
  });
});

describe("javob va baholash", () => {
  const id = "33000000-0000-4000-8000-000000000001";
  it("javob: fayllar soni cheklangan", () => {
    expect(submissionInputSchema.safeParse({ assignmentId: id, text: "salom", files: [] }).success).toBe(true);
    const files = Array.from({ length: 21 }, (_, i) => ({ path: `p${i}`, name: `f${i}.pdf` }));
    expect(submissionInputSchema.safeParse({ assignmentId: id, text: "", files }).success).toBe(false);
  });
  it("baholash: ball majburiy faqat baholashda", () => {
    expect(gradeInputSchema.safeParse({ submissionId: id, decision: "graded", score: null, feedback: "" }).success).toBe(false);
    const revision = gradeInputSchema.parse({ submissionId: id, decision: "needs_revision", score: null, feedback: "  Tuzating " });
    expect(revision.feedback).toBe("Tuzating");
    expect(gradeInputSchema.parse({ submissionId: id, decision: "graded", score: 9.5, feedback: "" }).feedback).toBeNull();
  });
});

describe("filtrlar", () => {
  const course = "20000000-0000-4000-8000-000000000001";
  it("tekshirish roʻyxati", () => {
    expect(parseInboxFilters({})).toEqual({ q: "", status: "", course: "", assignment: "", page: 1 });
    expect(parseInboxFilters({ status: "graded", course, assignment: "x", page: "3", q: " ali " })).toEqual({
      q: "ali",
      status: "graded",
      course,
      assignment: "",
      page: 3,
    });
    expect(parseInboxFilters({ status: "boshqa" }).status).toBe("");
    expect(inboxStatusParam("")).toBe("submitted");
    expect(inboxStatusParam("all")).toBe("all");
    expect(uuidParam({ course: course.toUpperCase() }, "course")).toBe(course);
  });
  it("oʻquvchi roʻyxati koʻrinishi", () => {
    expect(parseAssignmentView({})).toBe("todo");
    expect(parseAssignmentView({ show: "graded" })).toBe("graded");
    expect(parseAssignmentView({ show: "x" })).toBe("todo");
  });
});

describe("baza xatolari", () => {
  it("topshirish va baholash xatolari tushunarli matnga aylanadi", () => {
    expect(dbErrorMessage({ code: "P0001", message: "LMS:deadline_passed" })).toBe(m.mutations.deadlinePassed);
    expect(dbErrorMessage({ code: "P0001", message: "LMS:already_graded" })).toBe(m.mutations.alreadyGraded);
    expect(dbErrorMessage({ code: "P0001", message: "LMS:file_type_not_allowed" })).toBe(m.mutations.extensionNotAllowed);
    expect(dbErrorMessage({ code: "P0001", message: "LMS:score_out_of_range" })).toBe(m.mutations.scoreOutOfRange);
    expect(
      dbErrorMessage({
        code: "23503",
        message: 'update or delete on table "assignments" violates foreign key constraint "submissions_assignment_id_fkey"',
      }),
    ).toBe(m.mutations.hasSubmissions);
  });
});
