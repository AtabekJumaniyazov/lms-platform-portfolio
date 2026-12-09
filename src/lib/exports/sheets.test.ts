import { writeFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { buildWorkbook } from "@/lib/xlsx";

vi.mock("server-only", () => ({}));

const { activitySheet, auditSheet, courseReportSheets, gradebookSheet, groupReportSheet, studentReportSheets, usersSheet } =
  await import("./sheets");

const student = {
  id: "s1",
  fullName: "Valiyev Ali",
  username: "ali",
  status: "active" as const,
  lastLoginAt: "2026-12-07T10:00:00Z",
  lessonsCompleted: 3,
  lessonsOpened: 4,
  submitted: 2,
  graded: 1,
  needsRevision: 1,
  missing: 2,
  earned: 8.5,
  possible: 10,
  progress: 60,
  scorePercent: 85,
  lastActivityAt: "2026-12-08T05:00:00Z",
  atRisk: true,
};

describe("Excel varaqlari", () => {
  it("har bir hisobot uchun ustunlar va qatorlar mos", () => {
    const sheets = [
      usersSheet(
        [
          {
            id: "u1",
            username: "ali",
            fullName: "Valiyev Ali",
            role: "student",
            status: "active",
            mustChangePassword: true,
            lastLoginAt: null,
            createdAt: "2026-12-01T08:00:00Z",
            organization: { id: "o1", name: "Markaz" },
            groups: [{ id: "g1", name: "Python-1" }],
          },
        ],
        { organization: true, groups: true },
      ),
      gradebookSheet(
        {
          assignments: [
            { id: "a1", title: "=1+1", maxScore: 10, dueAt: null, isOpen: true, lessonTitle: "Kirish" },
            { id: "a2", title: "Uy ishi", maxScore: 5, dueAt: null, isOpen: true, lessonTitle: "Kirish" },
          ],
          students: [{ id: "s1", fullName: "Valiyev Ali", username: "ali", status: "active", groups: ["Python-1"], groupIds: ["g1"] }],
          cells: {
            "s1:a1": { submissionId: "x", attemptNo: 1, status: "graded", isLate: false, submittedAt: "2026-12-01T00:00:00Z", score: 8.5 },
            "s1:a2": { submissionId: "y", attemptNo: 1, status: "submitted", isLate: true, submittedAt: "2026-12-02T00:00:00Z", score: null },
          },
        },
        [{ id: "s1", fullName: "Valiyev Ali", username: "ali", status: "active", groups: ["Python-1"], groupIds: ["g1"] }],
      ),
      groupReportSheet(
        {
          group: { id: "g1", name: "Python-1" },
          courses: [],
          lessonsTotal: 5,
          assignmentsTotal: 4,
          students: [student],
          summary: { avgProgress: 60, avgScore: 85, atRisk: 1 },
        },
        [student],
      ),
      ...courseReportSheets({
        course: { id: "c1", title: "Python", status: "published" },
        groups: [],
        students: 10,
        notStarted: 2,
        completedAll: 1,
        avgProgress: 40,
        lessons: [{ id: "l1", title: "Kirish", topicTitle: "Asoslar", moduleTitle: "1-modul", opened: 8, completed: 5 }],
        assignments: [
          {
            id: "a1",
            title: "Uy ishi",
            lessonTitle: "Kirish",
            dueAt: "2026-12-10T13:00:00Z",
            maxScore: 10,
            submitted: 6,
            graded: 4,
            needsRevision: 1,
            late: 1,
            missing: 0,
            avgPercent: 72.5,
          },
        ],
      }),
      ...studentReportSheets({
        student: { id: "s1", fullName: "Valiyev Ali", username: "ali", status: "active", lastLoginAt: null, createdAt: "2026-12-01T00:00:00Z" },
        groups: [{ id: "g1", name: "Python-1" }],
        courses: [
          {
            id: "c1",
            title: "Python",
            lessonsTotal: 5,
            lessonsCompleted: 3,
            lessonsOpened: 4,
            lastViewedAt: null,
            lastLessonTitle: null,
            progress: 60,
          },
        ],
        assignments: [
          {
            id: "a1",
            courseId: "c1",
            title: "Uy ishi",
            lessonTitle: "Kirish",
            dueAt: null,
            maxScore: 10,
            submissionId: null,
            status: "not_submitted",
            attemptNo: null,
            isLate: false,
            submittedAt: null,
            score: null,
            gradedAt: null,
          },
        ],
      }),
      activitySheet({
        from: "2026-12-07",
        to: "2026-12-08",
        activeStudentsTotal: 3,
        days: [
          { day: "2026-12-07", lessonOpens: 4, lessonCompletions: 2, submissions: 1, grades: 0, activeStudents: 3 },
          { day: "2026-12-08", lessonOpens: 1, lessonCompletions: 1, submissions: 0, grades: 2, activeStudents: 1 },
        ],
        weeks: [{ end: "2026-12-08", activeStudents: 3 }],
        totals: { lessonOpens: 5, lessonCompletions: 3, submissions: 1, grades: 2 },
      }),
      auditSheet(
        [
          {
            id: 1,
            createdAt: "2026-12-08T06:30:00Z",
            action: "profiles.update",
            entityType: "profiles",
            entityId: "u1",
            actorId: "a1",
            actorRole: "admin",
            actorUsername: "admin",
            actorName: "Admin",
            organizationId: "o1",
            organizationName: "Markaz",
            targetLabel: "Valiyev Ali (ali)",
            details: { status: { old: "active", new: "blocked" } },
            ip: null,
          },
        ],
        { organization: true },
      ),
    ];

    for (const sheet of sheets) {
      expect(sheet.rows.length, sheet.name).toBeGreaterThan(0);
      for (const row of sheet.rows) expect(row.length, sheet.name).toBe(sheet.columns.length);
    }
    expect(sheets[1].rows[0]).toEqual(["Valiyev Ali", "ali", "Python-1", 8.5, "Tekshirilmoqda", 8.5, 10, 85]);
    expect(sheets.at(-1)!.rows[0][6]).toBe("Holat: Faol → Bloklangan");

    const bytes = buildWorkbook(sheets, { title: "Test" });
    expect(bytes.byteLength).toBeGreaterThan(1000);
    // Qoʻlda tekshirish uchun: XLSX_OUT=/tmp/sheets.xlsx npx vitest run src/lib/exports
    if (process.env.XLSX_OUT) writeFileSync(process.env.XLSX_OUT, bytes);
  });
});
