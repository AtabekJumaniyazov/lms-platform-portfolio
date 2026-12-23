import { AlarmClockIcon, CalendarClockIcon } from "lucide-react";
import { formatDateTime } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { deadlineState, formatScore, type StudentStatus } from "@/lib/assignments/status";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";

const a = m.assignments;

export function SubmissionStatusBadge({ status }: { status: StudentStatus }) {
  const variant =
    status === "graded"
      ? "success"
      : status === "needs_revision"
        ? "warning"
        : status === "submitted"
          ? "default"
          : "outline";
  return <Badge variant={variant}>{a.status[status]}</Badge>;
}

export function LateBadge() {
  return <Badge variant="destructive">{a.late}</Badge>;
}

export function DraftBadge() {
  return <Badge variant="outline">{m.courses.status.draft}</Badge>;
}

/** "Muddat: 15.12.2026, 18:00" — yaqinlashganda va oʻtganda rang bilan. */
export function DeadlineLabel({
  dueAt,
  now,
  className,
  showState = true,
}: {
  dueAt: string | null;
  now: number;
  className?: string;
  /** Muddat yaqin / oʻtgan belgisini koʻrsatish (topshirilgan ishlar uchun oʻchiriladi). */
  showState?: boolean;
}) {
  if (!dueAt) {
    return <span className={cn("text-muted-foreground", className)}>{a.noDue}</span>;
  }
  const state = showState ? deadlineState(dueAt, now) : "open";
  const Icon = state === "overdue" || state === "soon" ? AlarmClockIcon : CalendarClockIcon;
  const note = state === "overdue" ? a.overdue : state === "soon" ? a.dueSoon : null;
  return (
    <span
      className={cn(
        "inline-flex items-start gap-1",
        state === "overdue" ? "text-destructive" : state === "soon" ? "text-warning" : "text-muted-foreground",
        className,
      )}
    >
      <span className="flex h-[1lh] shrink-0 items-center" aria-hidden>
        <Icon className="size-3.5" />
      </span>
      {/* Tor joyda sana boʻlinmaydi: matn faqat "·" oldidan yangi qatorga oʻtadi */}
      <span>
        <span className="whitespace-nowrap">{format(a.dueOn, { date: formatDateTime(dueAt) })}</span>
        {note ? <> <span className="font-medium whitespace-nowrap">· {note}</span></> : null}
      </span>
    </span>
  );
}

/** "88 / 100" */
export function ScoreText({ score, max, className }: { score: number; max: number; className?: string }) {
  return (
    <span className={cn("font-semibold tabular-nums", className)}>
      {format(m.submission.scoreOf, { score: formatScore(score), max: formatScore(max) })}
    </span>
  );
}
