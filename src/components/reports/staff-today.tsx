import { ActivityIcon, LockIcon, TriangleAlertIcon } from "lucide-react";
import { EmptyState, PageHeader, formatDateTime } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getGroupOptions } from "@/lib/data/groups";
import { getStaffToday, type TodayStudent } from "@/lib/data/staff-today";
import { requestTime } from "@/lib/request";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";

const t = () => m.staffToday;

function tashkentDay(ms: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(new Date(ms));
}

/** Oʻqituvchi / admin: guruhning bugungi holati. */
export async function StaffTodayPage({
  base,
  groupParam,
  dateParam,
}: {
  base: string;
  groupParam: string;
  dateParam: string;
}) {
  const s = t();
  const [groups, now] = await Promise.all([getGroupOptions(), requestTime()]);
  const today = tashkentDay(now);
  if (groups.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title={s.title} description={s.subtitle} />
        <EmptyState icon={ActivityIcon} text={s.noGroups} />
      </div>
    );
  }
  const groupId = groups.some((g) => g.id === groupParam) ? groupParam : groups[0].id;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateParam) && dateParam <= today ? dateParam : today;
  const data = await getStaffToday(groupId, date);
  const rows = data?.students ?? [];
  const isToday = date === today;
  const activeToday = (r: TodayStudent) =>
    r.lessonsDone + r.quizAttempts + r.submissions > 0 ||
    r.reading !== null ||
    (r.lastLoginAt !== null && tashkentDay(Date.parse(r.lastLoginAt)) === date);
  const active = rows.filter(activeToday).length;

  return (
    <div className="space-y-6">
      <PageHeader title={s.title} description={s.subtitle} />
      <Card className="gap-3 py-4">
        <CardContent className="space-y-4 px-3 sm:px-4">
          <form className="flex flex-wrap items-end gap-3" action={base}>
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">{s.group}</span>
              <NativeSelect name="group" defaultValue={groupId} className="min-w-40">
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">{s.date}</span>
              <Input type="date" name="date" defaultValue={date} max={today} className="w-40" />
            </label>
            <Button type="submit" variant="outline">
              {s.show}
            </Button>
          </form>
          {rows.length > 0 ? (
            <p className="text-sm text-muted-foreground tabular-nums">
              {format(s.summary, {
                active,
                total: rows.length,
                lessons: rows.reduce((n, r) => n + r.lessonsDone, 0),
                solved: rows.reduce((n, r) => n + r.solved, 0),
                stuck: rows.filter((r) => r.stuck).length,
              })}
            </p>
          ) : null}
        </CardContent>
        <CardContent className="px-2 sm:px-3">
          {rows.length === 0 ? (
            <EmptyState icon={ActivityIcon} text={s.empty} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{s.student}</TableHead>
                  <TableHead>{s.lesson}</TableHead>
                  <TableHead>{s.quiz}</TableHead>
                  <TableHead>{s.arena}</TableHead>
                  <TableHead>{s.stuck}</TableHead>
                  <TableHead className="text-right">{s.violations}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const on = activeToday(r);
                  return (
                    <TableRow key={r.id} className={cn(!on && "text-muted-foreground")}>
                      <TableCell>
                        <span className="block font-medium">{r.fullName}</span>
                        <span className="block text-xs text-muted-foreground">
                          {r.lastLoginAt
                            ? on || !isToday
                              ? format(s.lastSeen, { date: formatDateTime(r.lastLoginAt) })
                              : s.notToday
                            : s.never}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm">
                        {r.lessonsDone > 0 ? <span className="block">✅ {format(s.done, { n: r.lessonsDone })}</span> : null}
                        {r.reading ? (
                          <span className="block text-xs text-muted-foreground">{format(s.reading, { title: r.reading })}</span>
                        ) : null}
                        {r.lessonsDone === 0 && !r.reading ? "—" : null}
                      </TableCell>
                      <TableCell className="text-sm tabular-nums">
                        {r.quizAttempts > 0 || r.quizLocked ? (
                          <span className="flex flex-wrap items-center gap-1.5">
                            {r.quizAttempts > 0 ? format(s.quizLine, { n: r.quizAttempts }) : null}
                            {r.quizBest !== null ? (
                              <Badge variant={r.quizBest >= 70 ? "secondary" : "outline"}>
                                {format(s.quizBest, { p: r.quizBest })}
                              </Badge>
                            ) : null}
                            {r.quizLocked ? (
                              <Badge variant="destructive">
                                <LockIcon aria-hidden /> {s.locked}
                              </Badge>
                            ) : null}
                          </span>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="text-sm tabular-nums">
                        {r.submissions > 0 ? format(s.arenaLine, { solved: r.solved, subs: r.submissions }) : "—"}
                      </TableCell>
                      <TableCell className="text-sm">
                        {r.stuck ? (
                          <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                            <TriangleAlertIcon className="size-4 shrink-0" aria-hidden />
                            {format(s.stuckLine, { title: r.stuck.title, n: r.stuck.tries })}
                          </span>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className={cn("text-right tabular-nums", r.violations > 0 && "font-semibold text-destructive")}>
                        {r.violations || "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
