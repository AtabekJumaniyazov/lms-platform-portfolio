import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ScheduleSession } from "@/lib/data/schedule";
import { buildQuery } from "@/lib/data/filters";
import { addDays, addMonths } from "@/lib/schedule/dates";
import { formatDayMonth, formatMonth, timeRange, weekdayName } from "@/lib/schedule/format";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { AttendanceBadge, SessionBadges } from "./schedule-badges";

// Haftalik jadval koʻrinishi (admin, oʻqituvchi va oʻquvchi uchun umumiy).

/** Hafta almashtirgich: oldingi / bu hafta / keyingi. Filtrlar saqlanadi. */
export function WeekNav({
  pathname,
  monday,
  currentMonday,
  query = {},
}: {
  pathname: string;
  monday: string;
  currentMonday: string;
  query?: Record<string, string>;
}) {
  const s = m.schedule;
  const href = (week: string) => `${pathname}${buildQuery({ ...query, week: week === currentMonday ? "" : week })}`;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm font-medium tabular-nums" aria-live="polite">
        {format(s.range, { from: formatDayMonth(monday), to: formatDayMonth(addDays(monday, 6)) })}
      </p>
      <nav aria-label={s.weekLabel} className="flex items-center gap-1">
        <Button asChild variant="outline" size="icon" className="size-8">
          <Link href={href(addDays(monday, -7))} aria-label={s.prevWeek} title={s.prevWeek} scroll={false}>
            <ChevronLeftIcon />
          </Link>
        </Button>
        <Button asChild variant={monday === currentMonday ? "secondary" : "outline"} size="sm">
          <Link href={href(currentMonday)} aria-current={monday === currentMonday ? "date" : undefined} scroll={false}>
            {s.thisWeek}
          </Link>
        </Button>
        <Button asChild variant="outline" size="icon" className="size-8">
          <Link href={href(addDays(monday, 7))} aria-label={s.nextWeek} title={s.nextWeek} scroll={false}>
            <ChevronRightIcon />
          </Link>
        </Button>
      </nav>
    </div>
  );
}

/**
 * Hafta kunlari boʻyicha mashgʻulotlar. hrefBase berilsa — mashgʻulot sahifasiga havola
 * (admin va oʻqituvchi); student — oʻz davomat belgisi koʻrsatiladi.
 */
export function WeekView({
  days,
  sessions,
  today,
  hrefBase,
  audience,
}: {
  days: string[];
  sessions: ScheduleSession[];
  today: string;
  hrefBase: string | null;
  audience: "staff" | "student";
}) {
  const byDay = new Map<string, ScheduleSession[]>();
  for (const session of sessions) byDay.set(session.date, [...(byDay.get(session.date) ?? []), session]);

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-7">
      {days.map((day, index) => {
        const items = byDay.get(day) ?? [];
        const isToday = day === today;
        return (
          <section
            key={day}
            aria-labelledby={`day-${day}`}
            className={cn(
              "flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-2",
              isToday && "border-primary/60 ring-1 ring-primary/30",
              items.length === 0 && "max-xl:hidden",
            )}
          >
            <h2 id={`day-${day}`} className="flex items-baseline justify-between gap-2 px-1 xl:flex-col xl:gap-0">
              <span className="text-sm font-medium">{weekdayName(index + 1)}</span>
              <span className={cn("text-xs tabular-nums", isToday ? "font-medium text-primary" : "text-muted-foreground")}>
                {isToday ? `${m.schedule.today}, ` : ""}
                {formatDayMonth(day)}
              </span>
            </h2>
            {items.length === 0 ? (
              <p className="px-1 pb-1 text-xs text-muted-foreground">{m.schedule.emptyDay}</p>
            ) : (
              <ul className="space-y-2">
                {items.map((session) => (
                  <li key={session.id}>
                    <SessionCard session={session} today={today} hrefBase={hrefBase} audience={audience} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function SessionCard({
  session,
  today,
  hrefBase,
  audience,
}: {
  session: ScheduleSession;
  today: string;
  hrefBase: string | null;
  audience: "staff" | "student";
}) {
  const s = m.schedule;
  const cancelled = session.status === "cancelled";
  const body = (
    <>
      <p className={cn("text-xs tabular-nums", cancelled ? "text-muted-foreground line-through" : "font-semibold")}>
        {timeRange(session.startsAt, session.endsAt)}
      </p>
      <p className="truncate text-sm font-medium" title={session.groupName}>
        {session.groupName}
      </p>
      <p className="truncate text-xs text-muted-foreground" title={session.roomName ?? s.noRoom}>
        {session.roomName ?? s.noRoom}
      </p>
      {session.teachers.length > 0 ? (
        <p className="truncate text-xs text-muted-foreground" title={session.teachers.join(", ")}>
          {session.teachers.join(", ")}
        </p>
      ) : null}
      <SessionBadges
        status={session.status}
        isExtra={session.isExtra}
        isModified={session.isModified}
        className="pt-0.5"
      />
      {cancelled && session.cancelReason ? (
        <p className="truncate text-xs text-muted-foreground" title={session.cancelReason}>
          {format(s.session.cancelledReason, { reason: session.cancelReason })}
        </p>
      ) : null}
      {!cancelled && audience === "staff" ? <StaffAttendanceLine session={session} today={today} /> : null}
      {!cancelled && audience === "student" && session.myStatus ? (
        <span className="block pt-0.5">
          <AttendanceBadge status={session.myStatus} />
        </span>
      ) : null}
    </>
  );
  const className = cn(
    "block space-y-0.5 rounded-lg border bg-background p-2 transition-colors",
    cancelled && "border-dashed opacity-75",
  );
  return hrefBase ? (
    <Link
      href={`${hrefBase}/${session.id}`}
      className={cn(className, "hover:border-primary/40 hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none")}
    >
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** Xodimlar uchun: davomat holati (oʻtgan va bugungi mashgʻulotlarda). */
function StaffAttendanceLine({ session, today }: { session: ScheduleSession; today: string }) {
  if (session.date > today) return null;
  const s = m.schedule;
  if (session.marked === 0) {
    return (
      <p className={cn("text-xs", session.date < today ? "font-medium text-warning" : "text-muted-foreground")}>
        {s.notMarked}
      </p>
    );
  }
  const complete = session.students > 0 && session.marked >= session.students;
  return (
    <p className={cn("text-xs tabular-nums", complete ? "text-success" : "text-muted-foreground")}>
      {format(s.marked, { marked: session.marked, total: Math.max(session.students, session.marked) })}
    </p>
  );
}

/** Oy almashtirgich (davomat jurnali va oʻquvchi davomati). */
export function MonthNav({
  pathname,
  month,
  currentMonth,
  query = {},
  labels,
}: {
  pathname: string;
  month: string;
  currentMonth: string;
  query?: Record<string, string>;
  labels: { prev: string; next: string; nav: string };
}) {
  const href = (target: string) => `${pathname}${buildQuery({ ...query, month: target === currentMonth ? "" : target })}`;
  return (
    <nav aria-label={labels.nav} className="flex items-center gap-1">
      <Button asChild variant="outline" size="icon" className="size-8">
        <Link href={href(addMonths(month, -1))} aria-label={labels.prev} title={labels.prev} scroll={false}>
          <ChevronLeftIcon />
        </Link>
      </Button>
      <span className="min-w-36 px-2 text-center text-sm font-medium tabular-nums" aria-live="polite">
        {formatMonth(month)}
      </span>
      <Button asChild variant="outline" size="icon" className="size-8">
        <Link href={href(addMonths(month, 1))} aria-label={labels.next} title={labels.next} scroll={false}>
          <ChevronRightIcon />
        </Link>
      </Button>
    </nav>
  );
}
