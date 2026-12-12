import Link from "next/link";
import { CalendarDaysIcon, ChevronRightIcon, DoorOpenIcon } from "lucide-react";
import { EmptyState } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { RoomOption, ScheduleSession, ScheduleSlot } from "@/lib/data/schedule";
import { isoWeekday } from "@/lib/schedule/dates";
import { formatDay, formatDayMonth, timeRange, weekdayName, weekdayShortName } from "@/lib/schedule/format";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { AttendanceBadge, SessionBadges } from "./schedule-badges";
import { AddSlotButton, SlotRowActions } from "./slot-dialogs";

// Jadval kartalari: guruh sahifasi va bosh sahifalar uchun.

/** Mashgʻulotlar roʻyxati (bugungi, yaqin yoki oxirgi). hrefBase — mashgʻulot sahifasiga havola. */
export function SessionListCard({
  title,
  description,
  sessions,
  today,
  hrefBase,
  emptyText,
  showDate = false,
  audience = "staff",
  action,
}: {
  title: string;
  description?: string;
  sessions: ScheduleSession[];
  today: string;
  hrefBase: string | null;
  emptyText: string;
  showDate?: boolean;
  audience?: "staff" | "student";
  action?: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div className="space-y-1.5">
          <CardTitle>{title}</CardTitle>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </div>
        {action}
      </CardHeader>
      <CardContent>
        {sessions.length === 0 ? (
          <EmptyState icon={CalendarDaysIcon} text={emptyText} className="py-6" />
        ) : (
          <ul className="-my-2 divide-y">
            {sessions.map((session) => (
              <li key={session.id}>
                <SessionRow session={session} today={today} hrefBase={hrefBase} showDate={showDate} audience={audience} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function SessionRow({
  session,
  today,
  hrefBase,
  showDate,
  audience,
}: {
  session: ScheduleSession;
  today: string;
  hrefBase: string | null;
  showDate: boolean;
  audience: "staff" | "student";
}) {
  const s = m.schedule;
  const cancelled = session.status === "cancelled";
  const details = [session.roomName ?? s.noRoom, ...session.teachers].join(" · ");
  const content = (
    <>
      <div className="w-24 shrink-0 tabular-nums">
        {showDate ? (
          <span className="block text-xs text-muted-foreground">
            {session.date === today
              ? s.today
              : `${weekdayShortName(isoWeekday(session.date))}, ${formatDayMonth(session.date)}`}
          </span>
        ) : null}
        <span className={cn("text-sm", cancelled ? "text-muted-foreground line-through" : "font-medium")}>
          {timeRange(session.startsAt, session.endsAt)}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{session.groupName}</p>
        <p className="truncate text-xs text-muted-foreground" title={details}>
          {details}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1 text-xs">
        <SessionBadges status={session.status} isExtra={session.isExtra} isModified={session.isModified} />
        {!cancelled && audience === "staff" && session.date <= today ? (
          session.marked > 0 ? (
            <span className="text-muted-foreground tabular-nums">
              {format(s.marked, { marked: session.marked, total: Math.max(session.students, session.marked) })}
            </span>
          ) : (
            <span className={session.date < today ? "font-medium text-warning" : "text-muted-foreground"}>{s.notMarked}</span>
          )
        ) : null}
        {!cancelled && audience === "student" && session.myStatus ? <AttendanceBadge status={session.myStatus} /> : null}
      </div>
      {hrefBase ? <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden /> : null}
    </>
  );
  const className = "flex items-center gap-3 py-2.5";
  return hrefBase ? (
    <Link
      href={`${hrefBase}/${session.id}`}
      className={cn(className, "-mx-2 rounded-md px-2 transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none")}
    >
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}

/** Kartadagi "Jadval" havolasi. */
export function ScheduleLink({ href, label = m.dashboard.today.schedule }: { href: string; label?: string }) {
  return (
    <Button asChild variant="ghost" size="sm" className="-my-1">
      <Link href={href}>
        {label} <ChevronRightIcon />
      </Link>
    </Button>
  );
}

/** Guruhning haftalik jadvali. manage — admin uchun qoʻshish, tahrirlash va oʻchirish. */
export function GroupScheduleCard({
  groupId,
  slots,
  today,
  manage,
}: {
  groupId: string;
  slots: ScheduleSlot[];
  today: string;
  manage?: { rooms: RoomOption[] };
}) {
  const sl = m.schedule.slots;
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div className="space-y-1.5">
          <CardTitle>{sl.title}</CardTitle>
          <CardDescription>{sl.description}</CardDescription>
        </div>
        {manage ? <AddSlotButton groupId={groupId} rooms={manage.rooms} today={today} /> : null}
      </CardHeader>
      <CardContent>
        {slots.length === 0 ? (
          <EmptyState icon={CalendarDaysIcon} text={sl.empty} className="py-6" />
        ) : (
          <ul className="-my-2 divide-y">
            {slots.map((slot) => {
              const ended = slot.validUntil !== null && slot.validUntil < today;
              const period = slot.validUntil
                ? format(sl.range, { from: formatDay(slot.validFrom), to: formatDay(slot.validUntil) })
                : slot.validFrom > today
                  ? format(sl.from, { date: formatDay(slot.validFrom) })
                  : null;
              return (
                <li key={slot.id} className={cn("flex items-center gap-3 py-2.5", ended && "opacity-60")}>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">
                      {weekdayName(slot.weekday)}
                      <span className="ml-2 tabular-nums">{timeRange(slot.startsAt, slot.endsAt)}</span>
                    </p>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <DoorOpenIcon className="size-3.5" aria-hidden /> {slot.roomName ?? m.schedule.noRoom}
                      </span>
                      {period ? <span className="tabular-nums">{period}</span> : null}
                    </p>
                  </div>
                  {manage ? <SlotRowActions groupId={groupId} rooms={manage.rooms} today={today} slot={slot} /> : null}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
