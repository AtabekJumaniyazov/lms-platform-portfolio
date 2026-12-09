import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { m } from "@/i18n";
import type { Enums } from "@/types/database";

export function CourseStatusBadge({ status }: { status: Enums<"course_status"> }) {
  return <Badge variant={status === "published" ? "success" : "outline"}>{m.courses.status[status]}</Badge>;
}

export function LessonStatusBadge({ published }: { published: boolean }) {
  return (
    <Badge variant={published ? "success" : "outline"}>
      {published ? m.courses.status.published : m.courses.status.draft}
    </Badge>
  );
}

/** Oʻzlashtirish chizigʻi: ekran oʻquvchilar uchun progressbar roli bilan. */
export function ProgressBar({
  done,
  total,
  label,
  className,
}: {
  done: number;
  total: number;
  label: string;
  className?: string;
}) {
  const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-muted", className)}
    >
      <div
        className={cn("h-full rounded-full transition-[width]", percent === 100 ? "bg-success" : "bg-primary")}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
