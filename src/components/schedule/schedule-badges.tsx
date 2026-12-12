import { Badge } from "@/components/ui/badge";
import type { AttendanceStatus, SessionStatus } from "@/lib/schedule/attendance";
import { cn } from "@/lib/utils";
import { m } from "@/i18n";

// Davomat belgilari: rang + harf + toʻliq nom (rangning oʻzi maʼno tashimaydi).

export const MARK_STYLES: Record<AttendanceStatus, string> = {
  present: "bg-success/12 text-success",
  late: "bg-warning/15 text-warning",
  absent: "bg-destructive/10 text-destructive",
  excused: "bg-series-1/12 text-series-1",
};

const BADGE_VARIANTS = {
  present: "success",
  late: "warning",
  absent: "destructive",
  excused: "secondary",
} as const satisfies Record<AttendanceStatus, string>;

/** Jurnal katagidagi qisqa belgi ("+", "K", "Y", "S"); toʻliq nomi va izoh — title'da. */
export function MarkChip({ status, note, className }: { status: AttendanceStatus; note?: string | null; className?: string }) {
  const label = m.attendance.statuses[status];
  return (
    <span
      title={note ? `${label}: ${note}` : label}
      className={cn(
        "inline-flex size-6 items-center justify-center rounded text-xs font-semibold tabular-nums",
        MARK_STYLES[status],
        className,
      )}
    >
      <span aria-hidden>{m.attendance.short[status]}</span>
      <span className="sr-only">{note ? `${label}: ${note}` : label}</span>
    </span>
  );
}

export function AttendanceBadge({ status }: { status: AttendanceStatus }) {
  return <Badge variant={BADGE_VARIANTS[status]}>{m.attendance.statuses[status]}</Badge>;
}

/** Mashgʻulot holati: bekor qilingan, qoʻshimcha, koʻchirilgan, bugun. */
export function SessionBadges({
  status,
  isExtra,
  isModified,
  isToday = false,
  className,
}: {
  status: SessionStatus;
  isExtra: boolean;
  isModified: boolean;
  isToday?: boolean;
  className?: string;
}) {
  const b = m.schedule.badges;
  const items: React.ReactNode[] = [];
  if (status === "cancelled") items.push(<Badge key="cancelled" variant="destructive">{b.cancelled}</Badge>);
  if (isExtra) items.push(<Badge key="extra">{b.extra}</Badge>);
  else if (isModified && status === "scheduled") items.push(<Badge key="moved" variant="warning">{b.moved}</Badge>);
  if (isToday && status === "scheduled") items.push(<Badge key="today" variant="success">{b.today}</Badge>);
  if (items.length === 0) return null;
  return <span className={cn("flex flex-wrap items-center gap-1", className)}>{items}</span>;
}
