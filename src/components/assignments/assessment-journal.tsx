import Link from "next/link";
import { ClipboardListIcon } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ASSESSMENT_CAPS, ASSESSMENT_ORDER, studentTotals } from "@/lib/assignments/assessment";
import { formatScore } from "@/lib/assignments/status";
import type { SessionUser } from "@/lib/auth/session";
import { getAssessmentCourses, getAssessmentJournal, getExamControls, type JournalCell } from "@/lib/data/assignments";
import { ExamControls } from "./exam-controls";
import { requestTime } from "@/lib/request";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";

const t = () => m.assess;

/** Oʻzbekiston maktab choraklari: I — sen–okt, II — noy–dek, III — yan–mar, IV — apr–avg. */
function currentQuarter(ms: number): number {
  const month = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tashkent", month: "numeric" }).format(new Date(ms)));
  if (month >= 9 && month <= 10) return 1;
  if (month >= 11) return 2;
  if (month <= 3) return 3;
  return 4;
}

function cellText(cell: JournalCell | undefined): { text: string; muted: boolean } {
  if (!cell) return { text: t().notSubmitted, muted: true };
  if (cell.score !== null) return { text: formatScore(cell.score), muted: false };
  if (cell.status === "in_progress") return { text: t().inProgress, muted: true };
  return { text: t().notGraded, muted: true };
}

/** Xodim: nazoratlar jurnali (kurs, chorak, guruh boʻyicha). */
export async function AssessmentJournalPage({
  base,
  courseParam,
  quarterParam,
  groupParam,
  reviewBase,
}: {
  base: string;
  courseParam: string;
  quarterParam: string;
  groupParam: string;
  reviewBase: string;
}) {
  const s = t();
  const [courses, now] = await Promise.all([getAssessmentCourses(), requestTime()]);
  if (courses.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title={s.journalTitle} description={s.journalSubtitle} />
        <EmptyState icon={ClipboardListIcon} text={s.noCourses} />
      </div>
    );
  }
  const courseId = courses.some((c) => c.id === courseParam) ? courseParam : courses[0].id;
  const q = Number(quarterParam);
  const quarter = q >= 1 && q <= 4 ? q : currentQuarter(now);
  const [journal, exams] = await Promise.all([getAssessmentJournal(courseId, quarter), getExamControls(courseId, quarter)]);
  const groups = [
    ...new Map(journal.students.flatMap((st) => st.groupIds.map((id, i) => [id, st.groups[i] ?? ""] as const))),
  ]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const groupId = groups.some((g) => g.id === groupParam) ? groupParam : "";
  const students = groupId ? journal.students.filter((st) => st.groupIds.includes(groupId)) : journal.students;
  const byKey = new Map(journal.cells.map((c) => [`${c.assignmentId}:${c.studentId}`, c]));

  return (
    <div className="space-y-6">
      <PageHeader title={s.journalTitle} description={s.journalSubtitle} />
      <Card className="gap-3 py-4">
        <CardContent className="px-3 sm:px-4">
          <form className="flex flex-wrap items-end gap-3" action={base}>
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">{s.course}</span>
              <NativeSelect name="course" defaultValue={courseId} className="min-w-48">
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">{s.editorQuarter}</span>
              <NativeSelect name="quarter" defaultValue={String(quarter)}>
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {format(s.quarter, { n })}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">{s.group}</span>
              <NativeSelect name="group" defaultValue={groupId} className="min-w-36">
                <option value="">{s.allGroups}</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <Button type="submit" variant="outline">
              {s.show}
            </Button>
          </form>
        </CardContent>
      </Card>

      <ExamControls exams={exams} serverNow={now} />

      {journal.assessments.length === 0 ? (
        <EmptyState icon={ClipboardListIcon} text={s.empty} />
      ) : (
        <Card className="gap-0 py-0">
          <CardContent className="relative overflow-x-auto px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="sticky left-0 z-10 min-w-48 bg-card">{s.student}</TableHead>
                  {journal.assessments.map((a) => (
                    <TableHead key={a.id} className="min-w-28 text-center align-bottom">
                      <Badge variant="outline" className="mb-1">
                        {s.kinds[a.assessment]}
                      </Badge>
                      <span className="block max-w-40 truncate text-xs font-normal" title={a.title}>
                        {a.title}
                      </span>
                      <span className="block text-xs font-normal text-muted-foreground">/ {formatScore(a.maxScore)}</span>
                    </TableHead>
                  ))}
                  {ASSESSMENT_ORDER.map((k) => (
                    <TableHead key={k} className="bg-muted/50 text-center">
                      {s.kinds[k]}
                      <span className="block text-xs font-normal text-muted-foreground">/ {ASSESSMENT_CAPS[k]}</span>
                    </TableHead>
                  ))}
                  <TableHead className="bg-primary/10 text-center">
                    {s.total}
                    <span className="block text-xs font-normal text-muted-foreground">/ 100</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {students.map((st) => {
                  const scores = new Map(
                    journal.assessments.map((a) => [a.id, byKey.get(`${a.id}:${st.id}`)?.score ?? null] as const),
                  );
                  const totals = studentTotals(journal.assessments, scores);
                  return (
                    <TableRow key={st.id}>
                      <TableCell className="sticky left-0 z-10 bg-card">
                        <span className="block font-medium">{st.fullName}</span>
                        <span className="text-xs text-muted-foreground">{st.groups.join(", ")}</span>
                      </TableCell>
                      {journal.assessments.map((a) => {
                        const cell = byKey.get(`${a.id}:${st.id}`);
                        const v = cellText(cell);
                        return (
                          <TableCell key={a.id} className={cn("text-center tabular-nums", v.muted && "text-xs text-muted-foreground")}>
                            {a.kind === "task" && cell ? (
                              <Link href={`${reviewBase}?assignment=${a.id}`} className="hover:underline">
                                {v.text}
                              </Link>
                            ) : (
                              v.text
                            )}
                            {cell?.late ? <span className="block text-[10px] text-warning">{s.late}</span> : null}
                          </TableCell>
                        );
                      })}
                      {ASSESSMENT_ORDER.map((k) => (
                        <TableCell key={k} className="bg-muted/30 text-center font-medium tabular-nums">
                          {formatScore(totals[k].earned)}
                        </TableCell>
                      ))}
                      <TableCell className="bg-primary/5 text-center text-base font-semibold tabular-nums">
                        {formatScore(totals.total)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/** Oʻquvchi: oʻz nazoratlari (har bir kurs, joriy chorak). */
export async function StudentAssessmentsPage({ user, quarterParam }: { user: SessionUser; quarterParam: string }) {
  const s = t();
  const [courses, now] = await Promise.all([getAssessmentCourses(), requestTime()]);
  const q = Number(quarterParam);
  const quarter = q >= 1 && q <= 4 ? q : currentQuarter(now);
  const journals = await Promise.all(courses.map(async (c) => ({ course: c, j: await getAssessmentJournal(c.id, quarter) })));
  const visible = journals.filter((x) => x.j.assessments.length > 0);

  return (
    <div className="space-y-6">
      <PageHeader title={s.myTitle} description={s.mySubtitle} />
      <nav className="flex flex-wrap gap-2" aria-label={s.myTitle}>
        {[1, 2, 3, 4].map((n) => (
          <Link
            key={n}
            href={`/student/assessments?quarter=${n}`}
            aria-current={n === quarter ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm",
              n === quarter ? "border-primary bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted",
            )}
          >
            {format(s.quarter, { n })}
          </Link>
        ))}
      </nav>
      {visible.length === 0 ? (
        <EmptyState icon={ClipboardListIcon} text={s.empty} />
      ) : (
        visible.map(({ course, j }) => {
          const byId = new Map(j.cells.filter((c) => c.studentId === user.id).map((c) => [c.assignmentId, c]));
          const totals = studentTotals(j.assessments, new Map(j.assessments.map((a) => [a.id, byId.get(a.id)?.score ?? null])));
          return (
            <Card key={course.id} className="gap-4">
              <CardHeader className="flex flex-row flex-wrap items-baseline justify-between gap-2">
                <CardTitle className="text-base">{course.title}</CardTitle>
                <span className="text-2xl font-bold tabular-nums">
                  {formatScore(totals.total)} <span className="text-sm font-normal text-muted-foreground">/ 100</span>
                </span>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {ASSESSMENT_ORDER.map((k) => {
                    const c = totals[k];
                    return (
                      <div key={k} className="rounded-lg border px-4 py-3">
                        <p className="text-xs text-muted-foreground">{s.kindsFull[k]}</p>
                        <p className="text-xl font-semibold tabular-nums">
                          {formatScore(c.earned)} <span className="text-sm font-normal text-muted-foreground">/ {c.cap}</span>
                        </p>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${(c.earned / c.cap) * 100}%` }} />
                        </div>
                        {c.planned < c.cap ? (
                          <p className="mt-1 text-[11px] text-muted-foreground">{format(s.planned, { n: formatScore(c.planned) })}</p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
                <ul className="divide-y rounded-lg border">
                  {j.assessments.map((a) => {
                    const v = cellText(byId.get(a.id));
                    return (
                      <li key={a.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                        <Badge variant="outline">{s.kinds[a.assessment]}</Badge>
                        <Link href={`/student/assignments/${a.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">
                          {a.title}
                        </Link>
                        <span className={cn("tabular-nums", v.muted && "text-xs text-muted-foreground")}>
                          {v.text}
                          {!v.muted ? <span className="text-muted-foreground"> / {formatScore(a.maxScore)}</span> : null}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
}
