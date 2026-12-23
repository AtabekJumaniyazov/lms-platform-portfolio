import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import type { AttendanceJournal, JournalSession } from "@/lib/data/schedule";
import { isoWeekday } from "@/lib/schedule/dates";
import type { JournalRow } from "@/lib/schedule/journal";
import { formatDay, timeRange, weekdayShortName } from "@/lib/schedule/format";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { MarkChip } from "./schedule-badges";

// Davomat jurnali: oʻquvchilar × mashgʻulotlar. Birinchi ustun gorizontal aylantirishda qotadi.

function sessionTitle(session: JournalSession): string {
  const parts = [`${formatDay(session.date)} ${timeRange(session.startsAt, session.endsAt)}`];
  if (session.status === "cancelled") {
    parts.push(m.schedule.badges.cancelled + (session.cancelReason ? `: ${session.cancelReason}` : ""));
  } else if (session.topic) {
    parts.push(session.topic);
  }
  if (session.isExtra) parts.push(m.schedule.badges.extra);
  return parts.join(" · ");
}

export function AttendanceJournalTable({
  journal,
  rows,
  today,
  sessionHrefBase,
  studentHrefBase,
}: {
  journal: AttendanceJournal;
  rows: JournalRow[];
  today: string;
  /** Mashgʻulot sahifasi, masalan /teacher/sessions */
  sessionHrefBase: string;
  /** Oʻquvchi kartasi, masalan /teacher/reports/students */
  studentHrefBase: string;
}) {
  const ra = m.reports.attendance;
  const { sessions } = journal;
  const perDate = new Map<string, number>();
  for (const s of sessions) perDate.set(s.date, (perDate.get(s.date) ?? 0) + 1);

  // Har bir mashgʻulot boʻyicha: kelganlar / belgilanganlar
  const columnTotals = sessions.map((session, index) => {
    let attended = 0;
    let marked = 0;
    for (const row of rows) {
      const mark = row.marks[index];
      if (!mark) continue;
      marked += 1;
      if (mark.status === "present" || mark.status === "late") attended += 1;
    }
    return { attended, marked, cancelled: session.status === "cancelled" };
  });

  const stickyCell = "sticky left-0 z-10 bg-card";

  return (
    // relative — ichidagi ekran oʻquvchi matnlari (sr-only) jadval bilan birga suriladi, sahifani kengaytirmaydi
    <div className="relative overflow-x-auto">
      <table className="w-full border-separate border-spacing-0 text-sm">
        <caption className="sr-only">
          {journal.group.name} · {m.attendance.legend}
        </caption>
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th scope="col" className={cn(stickyCell, "min-w-44 border-b px-2 py-2 text-left font-medium")}>
              {ra.student}
            </th>
            {sessions.map((session) => {
              const cancelled = session.status === "cancelled";
              return (
                <th
                  key={session.id}
                  scope="col"
                  className={cn("border-b px-0.5 py-1 text-center font-normal", session.date === today && "bg-primary/5")}
                  title={sessionTitle(session)}
                >
                  <Link
                    href={`${sessionHrefBase}/${session.id}`}
                    className={cn(
                      "inline-flex min-w-8 flex-col items-center rounded px-1 py-0.5 leading-tight tabular-nums hover:bg-accent hover:text-foreground",
                      cancelled && "line-through opacity-60",
                    )}
                  >
                    <span>{weekdayShortName(isoWeekday(session.date))}</span>
                    <span className="font-semibold text-foreground">{Number(session.date.slice(8, 10))}</span>
                    {(perDate.get(session.date) ?? 0) > 1 ? <span>{session.startsAt}</span> : null}
                    {session.isExtra ? <span className="text-[10px] text-primary no-underline">{ra.extraShort}</span> : null}
                    <span className="sr-only">{sessionTitle(session)}</span>
                  </Link>
                </th>
              );
            })}
            <th scope="col" className="border-b px-2 py-2 text-right font-medium whitespace-nowrap">
              {ra.total}
            </th>
            <th scope="col" className="border-b px-2 py-2 text-right font-medium whitespace-nowrap">
              {ra.rate}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const attended = row.counts.present + row.counts.late;
            return (
              <tr key={row.student.id} className="group">
                <th scope="row" className={cn(stickyCell, "border-b px-2 py-1.5 text-left font-normal group-hover:bg-muted")}>
                  {row.student.member ? (
                    <Link href={`${studentHrefBase}/${row.student.id}`} className="block max-w-56 truncate font-medium hover:underline">
                      {row.student.fullName}
                    </Link>
                  ) : (
                    <span className="block max-w-56 truncate font-medium text-muted-foreground">{row.student.fullName}</span>
                  )}
                  {!row.student.member ? (
                    <Badge variant="outline" className="mt-0.5">
                      {m.attendance.formerMember}
                    </Badge>
                  ) : null}
                </th>
                {row.marks.map((mark, index) => {
                  const session = sessions[index];
                  return (
                    <td
                      key={session.id}
                      className={cn("border-b px-0.5 py-1.5 text-center group-hover:bg-muted/60", session.date === today && "bg-primary/5")}
                    >
                      {session.status === "cancelled" ? (
                        <span className="text-muted-foreground">
                          <span aria-hidden>–</span>
                          <span className="sr-only">{m.schedule.badges.cancelled}</span>
                        </span>
                      ) : mark ? (
                        <MarkChip status={mark.status} note={mark.note} />
                      ) : session.date < today && row.student.member ? (
                        <span className="text-muted-foreground" title={m.attendance.my.notMarked}>
                          <span aria-hidden>·</span>
                          <span className="sr-only">{m.attendance.my.notMarked}</span>
                        </span>
                      ) : null}
                    </td>
                  );
                })}
                <td className="border-b px-2 py-1.5 text-right whitespace-nowrap tabular-nums text-muted-foreground group-hover:bg-muted/60">
                  {attended} / {attended + row.counts.absent}
                </td>
                <td className="border-b px-2 py-1.5 text-right font-semibold whitespace-nowrap tabular-nums group-hover:bg-muted/60">
                  {row.rate === null ? m.common.none : `${row.rate}%`}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="text-xs text-muted-foreground">
            <th scope="row" className={cn(stickyCell, "px-2 py-2 text-left font-medium")}>
              {ra.total}
            </th>
            {columnTotals.map((total, index) => (
              <td key={sessions[index].id} className="px-0.5 py-2 text-center tabular-nums">
                {total.cancelled ? (
                  <span title={m.schedule.badges.cancelled}>{ra.cancelledShort}</span>
                ) : total.marked > 0 ? (
                  <span title={format(m.schedule.marked, { marked: total.attended, total: total.marked })}>{total.attended}</span>
                ) : null}
              </td>
            ))}
            <td className="px-2 py-2" />
            <td className="px-2 py-2" />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
