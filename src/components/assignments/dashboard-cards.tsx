import Link from "next/link";
import { ChevronRightIcon, ClipboardCheckIcon, ClipboardListIcon } from "lucide-react";
import { EmptyState, formatDateTime } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { InboxRow, MyAssignment } from "@/lib/data/assignments";
import { m } from "@/i18n";
import { DeadlineLabel, LateBadge, SubmissionStatusBadge } from "./assignment-badges";

const d = m.dashboard;

function ViewAll({ href }: { href: string }) {
  return (
    <Button asChild variant="ghost" size="sm" className="-my-1">
      <Link href={href}>
        {d.viewAll} <ChevronRightIcon />
      </Link>
    </Button>
  );
}

/** Oʻqituvchi / admin: eng eski tekshirilmagan ishlar. */
export function PendingReviewsCard({ rows, total, basePath }: { rows: InboxRow[]; total: number; basePath: string }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>
          {d.pendingTitle}
          {total > 0 ? <span className="ml-2 text-sm font-normal text-muted-foreground tabular-nums">{total}</span> : null}
        </CardTitle>
        {total > 0 ? <ViewAll href={basePath} /> : null}
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <EmptyState icon={ClipboardCheckIcon} text={d.pendingEmpty} className="py-6" />
        ) : (
          <ul className="divide-y">
            {rows.map((row) => (
              <li key={row.submissionId} className="first:pt-0 last:pb-0">
                <Link href={`${basePath}/${row.submissionId}`} className="flex items-center gap-3 py-2.5 hover:underline-offset-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{row.studentName}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {row.assignmentTitle} · {row.courseTitle}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    {row.isLate ? <LateBadge /> : null}
                    <span className="text-xs text-muted-foreground tabular-nums">{formatDateTime(row.submittedAt)}</span>
                  </span>
                  <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/** Oʻquvchi: bajarilishi kerak boʻlgan topshiriqlar (muddati yaqinlari birinchi). */
export function UpcomingAssignmentsCard({ items, now }: { items: MyAssignment[]; now: number }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>{d.upcomingTitle}</CardTitle>
        <ViewAll href="/student/assignments" />
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <EmptyState icon={ClipboardListIcon} text={d.upcomingEmpty} className="py-6" />
        ) : (
          <ul className="divide-y">
            {items.map((item) => (
              <li key={item.id} className="first:pt-0 last:pb-0">
                <Link
                  href={`/student/assignments/${item.id}`}
                  className="flex flex-col items-start gap-2 py-2.5 sm:flex-row sm:items-center sm:gap-3"
                >
                  <span className="w-full min-w-0 space-y-0.5 sm:flex-1">
                    <span className="block truncate text-sm font-medium hover:underline">{item.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{item.courseTitle}</span>
                    <span className="block text-xs">
                      <DeadlineLabel dueAt={item.dueAt} now={now} />
                    </span>
                  </span>
                  <SubmissionStatusBadge status={item.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
