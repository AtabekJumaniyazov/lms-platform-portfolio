import "server-only";
import { formatAuditChange, auditActionLabel, auditActorLabel, auditChanges, auditRoleLabel } from "@/lib/audit-format";
import { gradeTotal, percent } from "@/lib/assignments/status";
import type { AuditRow } from "@/lib/data/audit";
import { cellKey, type Gradebook, type GradebookStudent } from "@/lib/data/assignments";
import type { Activity, CourseReport, GroupReport, StudentReport } from "@/lib/data/reports";
import type { Debtor, PaymentRow, TuitionMonth } from "@/lib/data/payments";
import type { QuizResults } from "@/lib/data/quizzes";
import type { AttendanceJournal } from "@/lib/data/schedule";
import { chargeStatus } from "@/lib/payments/money";
import type { AttendanceCounts } from "@/lib/schedule/attendance";
import type { JournalRow } from "@/lib/schedule/journal";
import type { UserListRow } from "@/lib/data/users";
import type { Sheet } from "@/lib/xlsx";
import { m } from "@/i18n";

// Excel varaqlari. Ustun nomlari joriy tilda; sana/vaqt — Excel sanasi (Toshkent vaqti),
// foizlar — 0..100 (faylda foiz formatida).

const col = () => m.exports.columns;
const yesNo = (value: boolean) => (value ? m.exports.yes : m.exports.no);

/** Davomat ustunlari: keldi, kechikdi, kelmadi, sababli, foiz. */
function attendanceColumns(): Sheet["columns"] {
  const c = col();
  return [
    { header: c.present, format: "number" },
    { header: c.lateArrival, format: "number" },
    { header: c.absent, format: "number" },
    { header: c.excused, format: "number" },
    { header: c.attendanceRate, format: "percent" },
  ];
}

const attendanceCells = (counts: AttendanceCounts, rate: number | null) => [
  counts.present,
  counts.late,
  counts.absent,
  counts.excused,
  rate,
];

export function usersSheet(rows: UserListRow[], options: { organization: boolean; groups: boolean }): Sheet {
  const c = col();
  return {
    name: m.exports.sheets.users,
    columns: [
      { header: c.fullName, width: 28 },
      { header: c.username, format: "text" },
      { header: c.role },
      { header: c.status },
      ...(options.organization ? [{ header: c.organization, width: 28 }] : []),
      ...(options.groups ? [{ header: c.groups, width: 30 }] : []),
      { header: c.lastLogin, format: "datetime" as const },
      { header: c.created, format: "datetime" as const },
      { header: c.mustChangePassword },
    ],
    rows: rows.map((u) => [
      u.fullName,
      u.username,
      m.roles[u.role],
      m.statuses[u.status],
      ...(options.organization ? [u.organization?.name ?? ""] : []),
      ...(options.groups ? [u.groups.map((g) => g.name).join(", ")] : []),
      u.lastLoginAt,
      u.createdAt,
      yesNo(u.mustChangePassword),
    ]),
  };
}

export function gradebookSheet(book: Gradebook, students: GradebookStudent[]): Sheet {
  const c = col();
  const statusText = m.assignments.status;
  return {
    name: m.exports.sheets.gradebook,
    columns: [
      { header: c.fullName, width: 28 },
      { header: c.username, format: "text" },
      { header: c.groups, width: 22 },
      ...book.assignments.map((a) => ({ header: `${a.title} (${a.maxScore})`, format: "number" as const, width: 14 })),
      { header: c.earned, format: "number" as const },
      { header: c.possible, format: "number" as const },
      { header: c.total, format: "percent" as const },
    ],
    rows: students.map((student) => {
      const cells = book.assignments.map((a) => book.cells[cellKey(student.id, a.id)]);
      const total = gradeTotal(book.assignments.map((a, i) => ({ maxScore: a.maxScore, cell: cells[i] })));
      return [
        student.fullName,
        student.username,
        student.groups.join(", "),
        // Baholangan — ball (son), boshqa holatlar — matn
        ...cells.map((cell) =>
          !cell ? "" : cell.status === "graded" && cell.score !== null ? cell.score : statusText[cell.status],
        ),
        total.graded > 0 ? total.earned : null,
        total.graded > 0 ? total.possible : null,
        total.percent,
      ];
    }),
  };
}

export function groupReportSheet(report: GroupReport, students: GroupReport["students"]): Sheet {
  const c = col();
  return {
    name: report.group.name || m.exports.sheets.students,
    columns: [
      { header: c.fullName, width: 28 },
      { header: c.username, format: "text" },
      { header: c.status },
      { header: c.lessonsTotal, format: "number" },
      { header: c.lessonsCompleted, format: "number" },
      { header: c.progress, format: "percent" },
      { header: c.submitted, format: "number" },
      { header: c.graded, format: "number" },
      { header: c.revision, format: "number" },
      { header: c.missing, format: "number" },
      { header: c.earned, format: "number" },
      { header: c.possible, format: "number" },
      { header: c.scorePercent, format: "percent" },
      { header: c.lastActivity, format: "datetime" },
      { header: c.lastLogin, format: "datetime" },
      { header: c.atRisk },
      ...attendanceColumns(),
    ],
    rows: students.map((s) => [
      s.fullName,
      s.username,
      m.statuses[s.status],
      report.lessonsTotal,
      s.lessonsCompleted,
      s.progress,
      s.submitted,
      s.graded,
      s.needsRevision,
      s.missing,
      s.earned,
      s.possible,
      s.scorePercent,
      s.lastActivityAt,
      s.lastLoginAt,
      yesNo(s.atRisk),
      ...attendanceCells(s.attendance, s.attendanceRate),
    ]),
  };
}

export function courseReportSheets(report: CourseReport): Sheet[] {
  const c = col();
  const students = report.students;
  return [
    {
      name: m.exports.sheets.lessons,
      columns: [
        { header: c.module, width: 24 },
        { header: c.topic, width: 24 },
        { header: c.lesson, width: 32 },
        { header: c.students, format: "number" },
        { header: c.opened, format: "number" },
        { header: c.completed, format: "number" },
        { header: c.progress, format: "percent" },
      ],
      rows: report.lessons.map((l) => [
        l.moduleTitle,
        l.topicTitle,
        l.title,
        students,
        l.opened,
        l.completed,
        students > 0 ? percent(l.completed, students) : null,
      ]),
    },
    {
      name: m.exports.sheets.assignments,
      columns: [
        { header: c.assignment, width: 30 },
        { header: c.lesson, width: 28 },
        { header: c.due, format: "datetime" },
        { header: c.maxScore, format: "number" },
        { header: c.students, format: "number" },
        { header: c.submitted, format: "number" },
        { header: c.graded, format: "number" },
        { header: c.revision, format: "number" },
        { header: c.late, format: "number" },
        { header: c.missing, format: "number" },
        { header: c.avgScore, format: "percent" },
      ],
      rows: report.assignments.map((a) => [
        a.title,
        a.lessonTitle,
        a.dueAt,
        a.maxScore,
        students,
        a.submitted,
        a.graded,
        a.needsRevision,
        a.late,
        a.missing,
        a.avgPercent,
      ]),
    },
  ];
}

export function studentReportSheets(report: StudentReport): Sheet[] {
  const c = col();
  const courseTitles = new Map(report.courses.map((course) => [course.id, course.title]));
  return [
    {
      name: m.exports.sheets.courses,
      columns: [
        { header: c.course, width: 30 },
        { header: c.lessonsTotal, format: "number" },
        { header: c.lessonsCompleted, format: "number" },
        { header: c.lessonsOpened, format: "number" },
        { header: c.progress, format: "percent" },
        { header: c.lastActivity, format: "datetime" },
      ],
      rows: report.courses.map((course) => [
        course.title,
        course.lessonsTotal,
        course.lessonsCompleted,
        course.lessonsOpened,
        course.progress,
        course.lastViewedAt,
      ]),
    },
    {
      name: m.exports.sheets.assignments,
      columns: [
        { header: c.course, width: 26 },
        { header: c.lesson, width: 26 },
        { header: c.assignment, width: 30 },
        { header: c.due, format: "datetime" },
        { header: c.status },
        { header: c.attempt, format: "number" },
        { header: c.late },
        { header: c.submittedAt, format: "datetime" },
        { header: c.score, format: "number" },
        { header: c.maxScore, format: "number" },
        { header: c.gradedAt, format: "datetime" },
      ],
      rows: report.assignments.map((a) => [
        courseTitles.get(a.courseId) ?? "",
        a.lessonTitle,
        a.title,
        a.dueAt,
        m.assignments.status[a.status],
        a.attemptNo,
        a.submissionId ? yesNo(a.isLate) : "",
        a.submittedAt,
        a.status === "graded" ? a.score : null,
        a.maxScore,
        a.gradedAt,
      ]),
    },
    {
      name: m.exports.sheets.attendance,
      columns: [{ header: c.group, width: 26 }, ...attendanceColumns()],
      rows: report.attendance.map((a) => [a.groupName, ...attendanceCells(a.counts, a.rate)]),
    },
  ];
}

/** Davomat jurnali: oʻquvchilar × mashgʻulotlar (bekor qilingani — "—"). */
export function attendanceJournalSheet(journal: AttendanceJournal, rows: JournalRow[]): Sheet {
  const c = col();
  const statuses = m.attendance.statuses;
  const cancelled = m.reports.attendance.cancelledShort;
  return {
    name: journal.group.name || m.exports.sheets.attendance,
    columns: [
      { header: c.fullName, width: 28 },
      { header: c.username, format: "text" },
      ...journal.sessions.map((session) => ({
        // "15.12 14:00" — kalendar sanasi, vaqt zonasiz
        header: `${session.date.slice(8, 10)}.${session.date.slice(5, 7)} ${session.startsAt}${
          session.status === "cancelled" ? ` (${cancelled})` : ""
        }`,
      })),
      ...attendanceColumns(),
    ],
    rows: rows.map((row) => [
      row.student.fullName,
      row.student.username,
      ...row.marks.map((mark, index) =>
        journal.sessions[index].status === "cancelled" ? "—" : mark ? statuses[mark.status] : "",
      ),
      ...attendanceCells(row.counts, row.rate),
    ]),
  };
}

export function activitySheet(activity: Activity): Sheet {
  const c = col();
  const r = m.reports.activity;
  return {
    name: m.exports.sheets.activity,
    columns: [
      { header: c.date, format: "date" },
      { header: r.activeStudents, format: "number" },
      { header: r.lessonOpens, format: "number" },
      { header: r.lessonCompletions, format: "number" },
      { header: r.submissions, format: "number" },
      { header: r.grades, format: "number" },
    ],
    // Kun — Toshkent sanasi: Excel'da oʻsha kun boʻlib koʻrinishi uchun mahalliy yarim tun
    rows: activity.days.map((d) => [
      `${d.day}T00:00:00+05:00`,
      d.activeStudents,
      d.lessonOpens,
      d.lessonCompletions,
      d.submissions,
      d.grades,
    ]),
  };
}

export function auditSheet(rows: AuditRow[], options: { organization: boolean }): Sheet {
  const c = col();
  return {
    name: m.exports.sheets.audit,
    columns: [
      { header: c.time, format: "datetime" },
      { header: c.actor, width: 30 },
      { header: c.actorRole },
      { header: c.action, width: 30 },
      { header: c.target, width: 32 },
      ...(options.organization ? [{ header: c.organization, width: 26 }] : []),
      { header: c.details, width: 60 },
      { header: c.ip, format: "text" as const },
    ],
    rows: rows.map((row) => [
      row.createdAt,
      auditActorLabel(row),
      auditRoleLabel(row.actorRole),
      auditActionLabel(row.action),
      row.targetLabel ?? "",
      ...(options.organization ? [row.organizationName ?? ""] : []),
      auditChanges(row.action, row.details).map(formatAuditChange).join("; "),
      row.ip ?? "",
    ]),
  };
}

// ---------------------------------------------------------------------
// Toʻlovlar (summalar — soʻm, son formatida)
// ---------------------------------------------------------------------
export function tuitionMonthSheet(data: TuitionMonth): Sheet {
  const c = col();
  const p = m.payments;
  return {
    name: m.exports.sheets.payments,
    columns: [
      { header: c.fullName, width: 28 },
      { header: c.username, format: "text" },
      { header: c.group, width: 20 },
      { header: c.fee, format: "number" },
      { header: c.discount },
      { header: c.charged, format: "number" },
      { header: c.paidAmount, format: "number" },
      { header: c.status },
      { header: c.balance, format: "number" },
      { header: c.adjustReason, width: 24 },
    ],
    rows: data.rows.map((r) => [
      r.fullName,
      r.username,
      r.groupName,
      r.fee,
      r.discountKind && r.discountValue > 0 ? (r.discountKind === "percent" ? `${r.discountValue}%` : r.discountValue) : "",
      r.amount,
      r.paid,
      p.status[chargeStatus({ amount: r.amount, paid: r.paid, month: data.month, currentMonth: data.currentMonth })],
      r.balance,
      r.adjusted ? (r.adjustReason ?? "") : "",
    ]),
  };
}

export function debtorsSheet(rows: Debtor[]): Sheet {
  const c = col();
  return {
    name: m.exports.sheets.debtors,
    columns: [
      { header: c.fullName, width: 28 },
      { header: c.username, format: "text" },
      { header: c.group, width: 20 },
      { header: c.debt, format: "number" },
      { header: c.monthsUnpaid, format: "number" },
      { header: c.lastPaid, format: "date" },
    ],
    rows: rows.map((r) => [
      r.fullName,
      r.username,
      r.groupName,
      r.debt ?? 0,
      r.months,
      r.lastPaidOn ? `${r.lastPaidOn}T00:00:00+05:00` : null,
    ]),
  };
}

export function paymentsSheet(rows: PaymentRow[]): Sheet {
  const c = col();
  return {
    name: m.exports.sheets.payments,
    columns: [
      { header: c.receiptNumber, format: "number" },
      { header: c.date, format: "date" },
      { header: c.fullName, width: 28 },
      { header: c.username, format: "text" },
      { header: c.group, width: 20 },
      { header: c.amount, format: "number" },
      { header: c.paymentMethod },
      { header: c.details, width: 24 },
      { header: c.voided },
      { header: c.actor, width: 22 },
    ],
    rows: rows.map((r) => [
      r.number,
      `${r.paidOn}T00:00:00+05:00`,
      r.fullName,
      r.username,
      r.groupName,
      r.amount,
      m.payments.methods[r.method],
      r.note ?? "",
      r.voided ? `${m.exports.yes}${r.voidReason ? `: ${r.voidReason}` : ""}` : "",
      r.createdBy ?? "",
    ]),
  };
}

export function quizResultSheets(results: QuizResults): Sheet[] {
  const c = col();
  const q = m.quiz;
  const max = results.assignment.maxScore;
  const attemptStatus = (t: QuizResults["students"][number]["attempts"][number]) =>
    t.voided ? q.attemptStatus.voided : q.attemptStatus[t.status];
  return [
    {
      name: q.sheets.students,
      columns: [
        { header: c.fullName, width: 28 },
        { header: c.username, format: "text" },
        { header: q.attemptsCol, format: "number" },
        { header: q.bestCol, format: "number" },
        { header: c.scorePercent, format: "percent" },
        { header: q.statPending, format: "number" },
      ],
      rows: results.students.map((s) => {
        const live = s.attempts.filter((t) => !t.voided);
        return [
          s.fullName,
          s.username,
          live.length,
          s.best,
          s.best === null ? null : percent(s.best, max),
          live.filter((t) => t.needsReview).length,
        ];
      }),
    },
    {
      name: q.sheets.attempts,
      columns: [
        { header: c.fullName, width: 28 },
        { header: c.username, format: "text" },
        { header: c.attempt, format: "number" },
        { header: c.status },
        { header: q.startedAt, format: "datetime" },
        { header: q.submittedAt, format: "datetime" },
        { header: c.score, format: "number" },
        { header: c.voided, width: 24 },
      ],
      rows: results.students.flatMap((s) =>
        s.attempts.map((t) => [
          s.fullName,
          s.username,
          t.attemptNo,
          attemptStatus(t),
          t.startedAt,
          t.submittedAt,
          t.score,
          t.voided ? `${m.exports.yes}${t.voidReason ? `: ${t.voidReason}` : ""}` : "",
        ]),
      ),
    },
    {
      name: q.sheets.questions,
      columns: [
        { header: "#", format: "number" },
        { header: q.prompt, width: 50 },
        { header: q.kind },
        { header: q.points, format: "number" },
        { header: q.answeredCol, format: "number" },
        { header: q.fullCol, format: "percent" },
        { header: q.averageCol, format: "number" },
      ],
      rows: results.questions.map((x, i) => [
        i + 1,
        x.prompt.length > 500 ? `${x.prompt.slice(0, 500)}…` : x.prompt,
        q.kinds[x.kind],
        x.points,
        x.answered,
        x.answered > 0 ? Math.round((x.full / x.answered) * 100) : null,
        x.average,
      ]),
    },
  ];
}
