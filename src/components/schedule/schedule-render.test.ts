// Jadval komponentlarini serverda chizib koʻrish: ish vaqtidagi xatolar, havolalar va holatlar.
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push() {}, refresh() {}, replace() {} }),
  usePathname: () => "/admin/schedule",
  notFound: () => {
    throw new Error("notFound");
  },
}));
vi.mock("@/lib/schedule/actions", () => ({
  saveRoomAction: vi.fn(),
  deleteRoomAction: vi.fn(),
  saveSlotAction: vi.fn(),
  deleteSlotAction: vi.fn(),
  addSessionAction: vi.fn(),
  moveSessionAction: vi.fn(),
  cancelSessionAction: vi.fn(),
  restoreSessionAction: vi.fn(),
  deleteSessionAction: vi.fn(),
  cancelDayAction: vi.fn(),
  saveAttendanceAction: vi.fn(),
}));

const { WeekView, WeekNav, MonthNav } = await import("@/components/schedule/week");
const { SessionListCard, GroupScheduleCard } = await import("@/components/schedule/schedule-cards");
const { AttendanceJournalTable } = await import("@/components/schedule/journal-table");
const { AttendanceForm } = await import("@/components/schedule/attendance-form");
const { SessionAdminActions, AddSessionButton, DayOffButton } = await import("@/components/schedule/session-dialogs");
const { CreateRoomButton, RoomRowActions } = await import("@/components/schedule/room-dialogs");
const { journalRows } = await import("@/lib/schedule/journal");
const { weekDates } = await import("@/lib/schedule/dates");

const session = (over: Record<string, unknown> = {}) => ({
  id: "s-1",
  groupId: "g1",
  groupName: "Python-1",
  date: "2026-12-12",
  startsAt: "14:00",
  endsAt: "15:30",
  roomId: "r1",
  roomName: "101-xona",
  status: "scheduled" as const,
  isExtra: false,
  isModified: false,
  cancelReason: null,
  topic: null,
  teachers: ["Ali Valiyev"],
  students: 12,
  marked: 0,
  attended: 0,
  absent: 0,
  excused: 0,
  myStatus: null,
  ...over,
});

const sessions = [
  session({ id: "a", date: "2026-12-07", marked: 12, attended: 11, absent: 1 }),
  session({ id: "b", date: "2026-12-09", status: "cancelled", cancelReason: "Bayram" }),
  session({ id: "c", date: "2026-12-10" }),
  session({ id: "d", date: "2026-12-12", isExtra: true, roomId: null, roomName: null }),
  session({ id: "e", date: "2026-12-13", isModified: true, myStatus: "late" }),
] as never[];

describe("jadval komponentlari chiziladi", () => {
  it("hafta, navigatsiya va roʻyxatlar", () => {
    const days = weekDates("2026-12-07");
    const html = [
      renderToString(h(WeekView, { days, sessions, today: "2026-12-12", hrefBase: "/admin/sessions", audience: "staff" })),
      renderToString(h(WeekView, { days, sessions, today: "2026-12-12", hrefBase: null, audience: "student" })),
      renderToString(h(WeekNav, { pathname: "/admin/schedule", monday: "2026-12-14", currentMonday: "2026-12-07", query: { group: "g1" } })),
      renderToString(
        h(MonthNav, {
          pathname: "/student/schedule",
          month: "2026-11",
          currentMonth: "2026-12",
          query: { week: "" },
          labels: { prev: "<", next: ">", nav: "Oy" },
        }),
      ),
      renderToString(
        h(SessionListCard, { title: "Bugun", sessions, today: "2026-12-12", hrefBase: "/teacher/sessions", emptyText: "-", showDate: true }),
      ),
      renderToString(
        h(SessionListCard, { title: "Keyingi", sessions: [], today: "2026-12-12", hrefBase: null, emptyText: "boʻsh", audience: "student" }),
      ),
    ].join("\n");
    expect(html).toContain("Python-1");
    expect(html).toContain("Bekor qilingan");
    expect(html).toContain("Davomat: 12/12");
    expect(html).toContain("Kechikdi");
    // Oldingi hafta — joriy hafta: parametrsiz; filtrlar saqlanadi
    expect(html).toContain('href="/admin/schedule?group=g1"');
    expect(html).toContain("/admin/schedule?group=g1&amp;week=2026-12-21");
    expect(html).toContain("/student/schedule?month=2026-10");
    expect(html).toContain("Noyabr, 2026");
  });

  it("guruh jadvali, jurnal va dialog tugmalari", () => {
    const slots = [
      { id: "x", groupId: "g1", weekday: 1, startsAt: "14:00", endsAt: "15:30", roomId: "r1", roomName: "101", validFrom: "2026-09-01", validUntil: null },
      { id: "y", groupId: "g1", weekday: 3, startsAt: "09:00", endsAt: "10:00", roomId: null, roomName: null, validFrom: "2026-09-01", validUntil: "2026-11-30" },
    ];
    const journal = {
      group: { id: "g1", name: "Python-1" },
      sessions: [
        { id: "a", date: "2026-12-07", startsAt: "14:00", endsAt: "15:30", status: "scheduled" as const, topic: "Kirish", isExtra: false, cancelReason: null },
        { id: "a2", date: "2026-12-07", startsAt: "16:00", endsAt: "17:00", status: "scheduled" as const, topic: null, isExtra: true, cancelReason: null },
        { id: "b", date: "2026-12-09", startsAt: "14:00", endsAt: "15:30", status: "cancelled" as const, topic: null, isExtra: false, cancelReason: "Bayram" },
      ],
      students: [
        { id: "s1", fullName: "Ali", username: "ali", status: "active" as const, member: true },
        { id: "s2", fullName: "Vali", username: "vali", status: "active" as const, member: false },
      ],
      marks: new Map([["a:s1", { status: "present" as const, note: "zoʻr" }]]),
    };
    const html = [
      renderToString(h(GroupScheduleCard, { groupId: "g1", slots, today: "2026-12-12", manage: { rooms: [{ id: "r1", name: "101" }] } })),
      renderToString(h(GroupScheduleCard, { groupId: "g1", slots: [], today: "2026-12-12" })),
      renderToString(
        h(AttendanceJournalTable, {
          journal,
          rows: journalRows(journal),
          today: "2026-12-12",
          sessionHrefBase: "/admin/sessions",
          studentHrefBase: "/admin/reports/students",
        }),
      ),
      renderToString(h(CreateRoomButton)),
      renderToString(h(RoomRowActions, { room: { id: "r1", name: "101", capacity: 20 } })),
      renderToString(h(AddSessionButton, { groups: [{ id: "g1", name: "Python-1" }], rooms: [], today: "2026-12-12" })),
      renderToString(h(DayOffButton, { today: "2026-12-12" })),
      renderToString(
        h(SessionAdminActions, {
          session: {
            id: "a",
            title: "Python-1 — 07.12.2026 14:00",
            date: "2026-12-07",
            startsAt: "14:00",
            endsAt: "15:30",
            roomId: null,
            status: "scheduled",
            isExtra: true,
            hasMarks: false,
          },
          rooms: [],
          backHref: "/admin/schedule",
        }),
      ),
    ].join("\n");
    expect(html).toContain("Dushanba");
    expect(html).toContain("Xona belgilanmagan");
    expect(html).toContain("qoʻsh.");
    expect(html).toContain("guruhdan chiqqan");
    expect(html).toContain("100%");
    expect(html).toContain("Koʻchirish");
    expect(html).toContain("Oʻchirish");
  });

  it("davomat formasi: tahrirlash va yopiq holatlar", () => {
    const students = [
      { id: "s1", fullName: "Ali", username: "ali", member: true, blocked: false, mark: "present" as const, note: null },
      { id: "s2", fullName: "Vali", username: "vali", member: false, blocked: true, mark: "absent" as const, note: "kasal" },
      { id: "s3", fullName: "Gani", username: "gani", member: true, blocked: false, mark: null, note: null },
    ];
    const base = { sessionId: "a", students, topic: "Kirish", editDays: 3, lastMarked: { name: "Ali", time: "12.12.2026 14:05" } };
    const editable = renderToString(h(AttendanceForm, { ...base, editState: "ok", showEditWindow: true }));
    const locked = renderToString(h(AttendanceForm, { ...base, editState: "locked", showEditWindow: false }));
    const future = renderToString(h(AttendanceForm, { ...base, editState: "future", showEditWindow: false }));
    const empty = renderToString(h(AttendanceForm, { ...base, students: [], editState: "ok", showEditWindow: false }));
    expect(editable).toContain('type="radio"');
    expect(editable).toContain("Hammasi keldi");
    expect(editable).toContain("2 / 3 belgilangan");
    expect(editable).toContain("Oxirgi belgi: Ali, 12.12.2026 14:05");
    expect(editable).toContain("3 kun ichida");
    expect(locked).toContain("muddati tugagan (3 kun)");
    expect(locked).not.toContain('type="radio"');
    expect(future).toContain("hali boʻlmagan");
    expect(empty).toContain("Guruhda oʻquvchi yoʻq");
  });
});
