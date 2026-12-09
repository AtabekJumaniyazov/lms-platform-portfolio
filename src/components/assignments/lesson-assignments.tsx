import Link from "next/link";
import { ChevronRightIcon, ClipboardListIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { LessonAssignmentItem } from "@/lib/data/assignments";
import { formatScore } from "@/lib/assignments/status";
import { format } from "@/lib/utils";
import { m } from "@/i18n";
import { DeadlineLabel, DraftBadge, ScoreText, SubmissionStatusBadge } from "./assignment-badges";

const a = m.assignments;

/**
 * Dars sahifasidagi topshiriqlar. Oʻquvchi uchun — holati bilan va topshiriq sahifasiga havola;
 * oldindan koʻrishda (oʻqituvchi/admin) — faqat roʻyxat.
 */
export function LessonAssignments({
  items,
  mode,
  now,
}: {
  items: LessonAssignmentItem[];
  mode: "student" | "preview";
  now: number;
}) {
  if (items.length === 0) return null;
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ClipboardListIcon className="size-4 text-muted-foreground" aria-hidden /> {a.title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y rounded-lg border">
          {items.map((item) => {
            const done = item.status === "submitted" || item.status === "graded";
            const body = (
              <>
                <ClipboardListIcon className="size-4 shrink-0 text-primary" aria-hidden />
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="block truncate text-sm font-medium">{item.title}</span>
                  <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                    <DeadlineLabel dueAt={item.dueAt} now={now} showState={!done} />
                    <span>· {format(a.points, { max: formatScore(item.maxScore) })}</span>
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {mode === "preview" && !item.isPublished ? <DraftBadge /> : null}
                  {item.status === "graded" && item.score !== null ? (
                    <ScoreText score={item.score} max={item.maxScore} className="text-sm" />
                  ) : null}
                  {item.status ? <SubmissionStatusBadge status={item.status} /> : null}
                  {mode === "student" ? <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden /> : null}
                </span>
              </>
            );
            return (
              <li key={item.id}>
                {mode === "student" ? (
                  <Link
                    href={`/student/assignments/${item.id}`}
                    className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-muted/50"
                  >
                    {body}
                  </Link>
                ) : (
                  <div className="flex items-center gap-3 px-3 py-2.5">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
