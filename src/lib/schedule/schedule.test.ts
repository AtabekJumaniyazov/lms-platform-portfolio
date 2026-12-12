import { describe, expect, it } from "vitest";
import { auditChanges, formatAuditChange } from "@/lib/audit-format";
import type { AttendanceJournal } from "@/lib/data/schedule";
import { dbErrorMessage } from "@/lib/db-errors";
import { attendanceSchema, roomSchema, sessionTimeSchema, slotSchema } from "@/lib/validation/schedule";
import { attendanceEditState, attendanceRate, countMarks } from "./attendance";
import {
  addMonths,
  daysBetween,
  isIsoDate,
  isTime,
  isoWeekday,
  monthParamOr,
  monthRange,
  tashkentToday,
  weekDates,
  weekParam,
  weekStart,
} from "./dates";
import { scheduleConflictMessage, timeRange, weekdayName } from "./format";
import { journalRows, journalSummary } from "./journal";

const ID = "0b1c2d3e-4f50-4617-8899-aabbccddeeff";
const ID2 = "1b1c2d3e-4f50-4617-8899-aabbccddeeff";

describe("sana yordamchilari", () => {
  it("haqiqiy sana va vaqt", () => {
    expect(isIsoDate("2026-12-12")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2026-1-5")).toBe(false);
    expect(isTime("09:05")).toBe(true);
    expect(isTime("24:00")).toBe(false);
    expect(isTime("9:05")).toBe(false);
  });

  it("Toshkent sanasi (UTC+5): yarim tundan keyin yangi kun", () => {
    expect(tashkentToday(Date.parse("2026-12-11T18:59:00Z"))).toBe("2026-12-11");
    expect(tashkentToday(Date.parse("2026-12-11T19:00:00Z"))).toBe("2026-12-12");
  });

  it("ISO hafta: dushanba — 1, yakshanba — 7", () => {
    expect(isoWeekday("2026-12-14")).toBe(1);
    expect(isoWeekday("2026-12-13")).toBe(7);
    expect(weekStart("2026-12-13")).toBe("2026-12-07");
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
    expect(weekDates("2026-12-28")).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
  });

  it("oylar va oraliqlar", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(monthRange("2028-02")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(daysBetween("2026-12-31", "2027-01-02")).toBe(2);
  });

  it("URL parametrlari: notoʻgʻri yoki juda uzoq qiymat — joriy hafta/oy", () => {
    const today = "2026-12-12";
    expect(weekParam(undefined, today)).toBe("2026-12-07");
    expect(weekParam("2026-12-17", today)).toBe("2026-12-14");
    expect(weekParam("bad", today)).toBe("2026-12-07");
    expect(weekParam("2030-01-01", today)).toBe("2026-12-07");
    expect(monthParamOr("2026-11", today)).toBe("2026-11");
    expect(monthParamOr("2026-13", today)).toBe("2026-12");
    expect(monthParamOr("2019-01", today)).toBe("2026-12");
  });
});

describe("davomat qoidalari", () => {
  it("foiz: sababli hisobga olinmaydi, belgi boʻlmasa — null", () => {
    expect(attendanceRate(countMarks(["present", "late", "absent", "excused", null]))).toBe(67);
    expect(attendanceRate(countMarks(["excused"]))).toBeNull();
    expect(attendanceRate(countMarks([]))).toBeNull();
  });

  it("tahrirlash muddati: oʻqituvchi — N kun, admin — cheklovsiz", () => {
    const base = { status: "scheduled" as const, today: "2026-12-12", editDays: 3 };
    expect(attendanceEditState({ ...base, canOverride: false, date: "2026-12-09" })).toBe("ok");
    expect(attendanceEditState({ ...base, canOverride: false, date: "2026-12-08" })).toBe("locked");
    expect(attendanceEditState({ ...base, canOverride: true, date: "2026-01-08" })).toBe("ok");
    expect(attendanceEditState({ ...base, canOverride: true, date: "2026-12-13" })).toBe("future");
    expect(attendanceEditState({ ...base, canOverride: true, date: "2026-12-12", status: "cancelled" })).toBe(
      "cancelled",
    );
    expect(attendanceEditState({ ...base, canOverride: false, editDays: 0, date: "2026-12-12" })).toBe("ok");
  });
});

describe("jadval formalari", () => {
  const slot = {
    groupId: ID,
    weekday: "3",
    startsAt: "14:00",
    endsAt: "15:30",
    roomId: "",
    validFrom: "2026-12-12",
    validUntil: "",
  };

  it("slot: boʻsh xona va muddat — undefined, hafta kuni songa aylanadi", () => {
    const parsed = slotSchema.parse(slot);
    expect(parsed).toMatchObject({ weekday: 3, roomId: undefined, validUntil: undefined });
    expect(parsed.slotId).toBeUndefined();
  });

  it("slot: vaqt va sana xatolari tegishli maydonda", () => {
    const fieldsOf = (input: Record<string, unknown>) =>
      new Set(slotSchema.safeParse({ ...slot, ...input }).error?.issues.map((issue) => String(issue.path[0])));
    expect(fieldsOf({ endsAt: "13:00" })).toEqual(new Set(["endsAt"]));
    expect(fieldsOf({ endsAt: "14:05" })).toEqual(new Set(["endsAt"]));
    expect(fieldsOf({ startsAt: "08:00", endsAt: "16:30" })).toEqual(new Set(["endsAt"]));
    expect(fieldsOf({ validUntil: "2026-12-01" })).toEqual(new Set(["validUntil"]));
    expect(fieldsOf({ weekday: "8", startsAt: "25:00" })).toEqual(new Set(["weekday", "startsAt"]));
  });

  it("qoʻshimcha mashgʻulot va xona", () => {
    expect(sessionTimeSchema.safeParse({ date: "2026-02-30", startsAt: "10:00", endsAt: "11:00" }).success).toBe(false);
    expect(sessionTimeSchema.parse({ date: "2026-12-30", startsAt: "10:00", endsAt: "11:00", roomId: ID })).toMatchObject({
      roomId: ID,
    });
    expect(roomSchema.parse({ name: "  101   xona ", capacity: "" })).toEqual({ name: "101 xona", capacity: undefined });
    expect(roomSchema.safeParse({ name: "A", capacity: "0" }).success).toBe(false);
    expect(roomSchema.safeParse({ name: " ", capacity: "20" }).success).toBe(false);
  });

  it("davomat: holat faqat roʻyxatdan, izoh qisqartiriladi", () => {
    const ok = attendanceSchema.parse({
      sessionId: ID,
      topic: "  Funksiyalar  ",
      marks: [{ studentId: ID2, status: "late", note: "  10   daqiqa " }],
    });
    expect(ok).toEqual({ sessionId: ID, topic: "Funksiyalar", marks: [{ studentId: ID2, status: "late", note: "10 daqiqa" }] });
    expect(attendanceSchema.safeParse({ sessionId: ID, marks: [{ studentId: ID2, status: "sick" }] }).success).toBe(false);
    expect(attendanceSchema.safeParse({ sessionId: ID, marks: [{ studentId: ID2, status: "absent", note: "x".repeat(201) }] }).success).toBe(
      false,
    );
  });
});

describe("toʻqnashuv va xato xabarlari", () => {
  it("xona, guruh va oʻqituvchi toʻqnashuvi tushunarli matnda", () => {
    expect(
      scheduleConflictMessage(
        JSON.stringify({ kind: "room", group: "Python-1", weekday: 3, starts_at: "14:00", ends_at: "15:30", room: "101" }),
      ),
    ).toBe("Toʻqnashuv: «101» shu vaqtda band — «Python-1» guruhining mashgʻuloti (Chorshanba, 14:00–15:30).");
    expect(
      scheduleConflictMessage(JSON.stringify({ kind: "teacher", group: "Web-2", date: "2026-12-15", starts_at: "09:00", ends_at: "10:00" })),
    ).toContain("«Web-2»");
    expect(scheduleConflictMessage(JSON.stringify({ kind: "group", weekday: 1, starts_at: "09:00", ends_at: "10:00" }))).toBe(
      "Toʻqnashuv: guruhning shu vaqtda boshqa mashgʻuloti bor (Dushanba, 09:00–10:00).",
    );
    expect(scheduleConflictMessage("not json")).toBeNull();
    expect(scheduleConflictMessage(null)).toBeNull();
  });

  it("bazadagi xato kodlari", () => {
    expect(
      dbErrorMessage({
        code: "P0001",
        message: "LMS:schedule_conflict",
        details: JSON.stringify({ kind: "group", weekday: 2, starts_at: "10:00", ends_at: "11:00" }),
      }),
    ).toContain("Seshanba, 10:00–11:00");
    expect(dbErrorMessage({ code: "P0001", message: "LMS:schedule_conflict", details: null })).toBe(
      "Jadvalda toʻqnashuv bor — boshqa vaqt yoki xonani tanlang.",
    );
    expect(dbErrorMessage({ code: "P0001", message: "LMS:attendance_locked" })).toBe("Davomatni oʻzgartirish muddati tugagan.");
    expect(
      dbErrorMessage({ code: "23505", message: 'duplicate key value violates unique constraint "rooms_org_name_key"' }),
    ).toBe("Bunday nomli xona bor.");
    expect(dbErrorMessage({ code: "P0001", message: "LMS:room_in_use" })).toContain("Xona jadvalda");
  });

  it("matn yordamchilari", () => {
    expect(weekdayName(7)).toBe("Yakshanba");
    expect(timeRange("14:00:00", "15:30:00")).toBe("14:00–15:30");
  });
});

describe("davomat jurnali", () => {
  const journal: AttendanceJournal = {
    group: { id: "g1", name: "Python-1" },
    sessions: [
      { id: "a", date: "2026-12-07", startsAt: "14:00", endsAt: "15:00", status: "scheduled", topic: null, isExtra: false, cancelReason: null },
      { id: "b", date: "2026-12-09", startsAt: "14:00", endsAt: "15:00", status: "cancelled", topic: null, isExtra: false, cancelReason: null },
      { id: "c", date: "2026-12-10", startsAt: "14:00", endsAt: "15:00", status: "scheduled", topic: null, isExtra: false, cancelReason: null },
      { id: "d", date: "2026-12-12", startsAt: "14:00", endsAt: "15:00", status: "scheduled", topic: null, isExtra: false, cancelReason: null },
      { id: "e", date: "2026-12-14", startsAt: "14:00", endsAt: "15:00", status: "scheduled", topic: null, isExtra: false, cancelReason: null },
    ],
    students: [
      { id: "s1", fullName: "Ali", username: "ali", status: "active", member: true },
      { id: "s2", fullName: "Vali", username: "vali", status: "active", member: true },
    ],
    marks: new Map([
      ["a:s1", { status: "present", note: null }],
      ["a:s2", { status: "absent", note: null }],
      ["b:s1", { status: "late", note: null }],
      ["d:s2", { status: "excused", note: "kasal" }],
    ]),
  };

  it("qatorlar: bekor qilingan mashgʻulot hisobga olinmaydi", () => {
    const rows = journalRows(journal);
    expect(rows[0].counts).toEqual({ present: 1, late: 0, absent: 0, excused: 0 });
    expect(rows[0].rate).toBe(100);
    expect(rows[1].counts).toEqual({ present: 0, late: 0, absent: 1, excused: 1 });
    expect(rows[1].rate).toBe(0);
    expect(rows[1].marks[3]).toEqual({ status: "excused", note: "kasal" });
  });

  it("xulosa: oʻtgan, bekor qilingan va belgilanmagan mashgʻulotlar", () => {
    const summary = journalSummary(journal, journalRows(journal), "2026-12-12");
    expect(summary).toMatchObject({ held: 3, cancelled: 1, unmarked: 1, rate: 50 });
    expect(summary.counts.absent).toBe(1);
  });
});

describe("audit: jadval va davomat yozuvlari", () => {
  it("jadval oʻzgarishi — hafta kuni nomi bilan", () => {
    const changes = auditChanges("schedule_slots.update", {
      title: "Python-1",
      weekday: { old: 1, new: 3 },
      valid_until: { old: null, new: "2027-01-31" },
    }).map(formatAuditChange);
    expect(changes[0]).toBe("Hafta kuni: Dushanba → Chorshanba");
    expect(changes[1]).toMatch(/^Qaysi sanagacha: — → .*2027/);
  });

  it("bekor qilish sababi va kech oʻzgartirilgan davomat", () => {
    expect(auditChanges("class_sessions.cancel", { title: "X", reason: "Bayram" }).map(formatAuditChange)).toEqual([
      "Sabab: Bayram",
    ]);
    expect(auditChanges("class_sessions.cancel", { title: "X", reason: null })).toEqual([]);
    expect(
      auditChanges("attendance.late_edit", {
        title: "X",
        changes: [
          { student: "Ali", old: "absent", new: "excused" },
          { student: "Vali", old: null, new: "present" },
        ],
      }).map(formatAuditChange),
    ).toEqual(["Ali: Kelmadi → Sababli", "Vali: — → Keldi"]);
  });
});
