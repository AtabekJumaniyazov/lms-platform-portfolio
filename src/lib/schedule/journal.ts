// Davomat jurnali hisob-kitoblari (sof funksiyalar): sahifa va Excel eksporti uchun umumiy.
import type { AttendanceJournal, JournalStudent } from "@/lib/data/schedule";
import { addCounts, attendanceRate, emptyCounts, type AttendanceCounts, type AttendanceStatus } from "./attendance";

export type JournalRow = {
  student: JournalStudent;
  /** Har bir mashgʻulot uchun belgi (jurnal ustunlari tartibida). */
  marks: ({ status: AttendanceStatus; note: string | null } | null)[];
  /** Bekor qilingan mashgʻulotlar hisobga olinmaydi. */
  counts: AttendanceCounts;
  rate: number | null;
};

export type JournalSummary = {
  /** Bugungacha (bugun ham) boʻlib oʻtgan, bekor qilinmagan mashgʻulotlar. */
  held: number;
  cancelled: number;
  /** Oʻtgan kunlardagi (bugundan oldingi), lekin birorta ham belgi qoʻyilmagan mashgʻulotlar. */
  unmarked: number;
  counts: AttendanceCounts;
  /** Guruh boʻyicha umumiy davomat, %. */
  rate: number | null;
};

export function journalRows(journal: AttendanceJournal): JournalRow[] {
  return journal.students.map((student) => {
    const counts = emptyCounts();
    const marks = journal.sessions.map((session) => {
      const mark = journal.marks.get(`${session.id}:${student.id}`) ?? null;
      if (mark && session.status === "scheduled") counts[mark.status] += 1;
      return mark;
    });
    return { student, marks, counts, rate: attendanceRate(counts) };
  });
}

export function journalSummary(journal: AttendanceJournal, rows: JournalRow[], today: string): JournalSummary {
  const markedSessions = new Set<string>();
  for (const key of journal.marks.keys()) markedSessions.add(key.slice(0, key.indexOf(":")));
  const past = journal.sessions.filter((s) => s.status === "scheduled" && s.date <= today);
  const counts = rows.reduce((total, row) => addCounts(total, row.counts), emptyCounts());
  return {
    held: past.length,
    cancelled: journal.sessions.filter((s) => s.status === "cancelled").length,
    unmarked: past.filter((s) => s.date < today && !markedSessions.has(s.id)).length,
    counts,
    rate: attendanceRate(counts),
  };
}
