import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CheckIcon, LockIcon, ServerIcon, SwordsIcon, XIcon } from "lucide-react";
import { BackLink } from "@/components/courses/lesson-reader";
import { EmptyState, PageHeader, StatCard, StatGrid, formatDateTime } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { judgeConfigured, judgeHealth } from "@/lib/arena/judge0";
import { LANGUAGE_LABELS, isArenaLanguage } from "@/lib/arena/languages";
import type { SessionUser } from "@/lib/auth/session";
import { getArenaMatrix, getGroupCodes, getSetSubmissions, getSetViolations, getStaffSets } from "@/lib/data/arena";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { listPacks } from "@/lib/arena/packs";
import { createClient } from "@/lib/supabase/server";
import { obj, num } from "@/lib/data/json";
import {
  AwardButton,
  GroupCodeButton,
  PackImportButton,
  SessionButtons,
  SetSettingsForm,
  ViewCodeButton,
} from "./staff-controls";

const a = () => m.arena;
type Base = "/admin" | "/teacher";

async function JudgeStatus() {
  if (!judgeConfigured()) {
    return <Badge variant="outline">{a().judgeNotSet}</Badge>;
  }
  const h = await judgeHealth();
  return h.ok ? (
    <Badge className="bg-emerald-600 text-white">{a().judgeOnline}</Badge>
  ) : (
    <Badge variant="destructive" title={h.reason}>
      {a().judgeOfflineShort}
    </Badge>
  );
}

export async function StaffArenaPage({ user, base }: { user: SessionUser; base: Base }) {
  const sets = await getStaffSets();
  const courses = [...new Map(sets.map((s) => [s.courseId, s.courseTitle])).entries()];
  const codes = await Promise.all(courses.map(async ([id, title]) => ({ id, title, groups: await getGroupCodes(id) })));
  const locked = sets.reduce((n, s) => n + s.lockedSessions, 0);
  const active = sets.reduce((n, s) => n + s.activeSessions, 0);

  return (
    <div className="space-y-6">
      <PageHeader title={a().title} description={a().staffDesc} />
      <StatGrid>
        <StatCard label={a().setsCount} value={sets.length} icon={SwordsIcon} />
        <StatCard label={a().activeSessions} value={active} icon={ServerIcon} />
        <StatCard label={a().lockedSessions} value={locked} icon={LockIcon} />
        <Card className="gap-2 py-4">
          <p className="px-5 text-sm text-muted-foreground">{a().judgeStatus}</p>
          <div className="px-5">
            <Suspense fallback={<Badge variant="outline">…</Badge>}>
              <JudgeStatus />
            </Suspense>
          </div>
        </Card>
      </StatGrid>

      {sets.length === 0 ? (
        <EmptyState icon={SwordsIcon} text={a().noSetsStaff} />
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{a().setCol}</TableHead>
                <TableHead className="hidden md:table-cell">{a().courseCol}</TableHead>
                <TableHead className="text-right">{a().problems}</TableHead>
                <TableHead className="text-right">{a().solves}</TableHead>
                <TableHead className="text-right">{a().activeSessions}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sets.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">
                    {s.title}{" "}
                    <Badge variant={s.isPublished ? "secondary" : "outline"} className="ml-1">
                      {s.isPublished ? a().published : a().hidden}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">{s.courseTitle}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.problems}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.solves}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {s.activeSessions}
                    {s.lockedSessions ? <span className="ml-1 text-red-600">({s.lockedSessions} 🔒)</span> : null}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild size="sm" variant="outline">
                      <Link href={`${base}/arena/${s.id}`}>{a().openSet}</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {user.role === "admin" ? <PacksCard /> : null}

      <Card className="gap-4 px-5 py-5">
        <div className="space-y-1">
          <h2 className="font-semibold">{a().codesTitle}</h2>
          <p className="text-sm text-muted-foreground">{a().codesDesc}</p>
        </div>
        {codes.every((c) => c.groups.length === 0) ? (
          <p className="text-sm text-muted-foreground">{a().noGroups}</p>
        ) : (
          codes.map((c) => (
            <div key={c.id} className="space-y-2">
              {codes.length > 1 ? <p className="text-sm font-medium">{c.title}</p> : null}
              <ul className="divide-y rounded-lg border">
                {c.groups.map((g) => (
                  <li key={g.groupId} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span className="font-medium">{g.name}</span>
                    <span className="flex items-center gap-3">
                      {g.hasCode ? (
                        <span className="text-xs text-emerald-700 dark:text-emerald-400">
                          {a().codeSet} · {formatDateTime(g.updatedAt)}
                        </span>
                      ) : (
                        <span className="text-xs text-amber-600">{a().codeMissing}</span>
                      )}
                      {g.canEdit ? <GroupCodeButton groupId={g.groupId} groupName={g.name} /> : null}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}

export async function StaffSetPage({
  user,
  base,
  setId,
  params,
}: {
  user: SessionUser;
  base: Base;
  setId: string;
  params: { group?: string; student?: string };
}) {
  const matrix = await getArenaMatrix(setId, params.group ?? null);
  if (!matrix) notFound();
  const [submissions, violations] = await Promise.all([
    getSetSubmissions(setId, params.student ?? null, 60),
    getSetViolations(setId, 60),
  ]);
  const names = new Map(matrix.students.map((s) => [s.id, s.name]));
  const problems = new Map(matrix.problems.map((p) => [p.id, p]));
  const sessions = matrix.students.filter((s) => s.session && s.session.setId === setId);
  const q = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ group: params.group, student: params.student, ...extra })) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `?${s}` : "";
  };

  return (
    <div className="space-y-6">
      <BackLink href={`${base}/arena`} label={a().title} />
      <PageHeader title={matrix.set.title} description={a().matrixDesc} />

      {user.role === "admin" || user.role === "teacher" ? (
        <Card className="gap-3 px-5 py-5">
          <h2 className="font-semibold">{a().settingsTitle}</h2>
          <SetSettingsForm
            setId={setId}
            initial={{
              isPublished: matrix.set.isPublished,
              quizPassPercent: matrix.set.quizPassPercent,
              sessionGoal: matrix.set.sessionGoal,
              lockAfterViolations: matrix.set.lockAfterViolations,
            }}
          />
        </Card>
      ) : null}

      {sessions.length ? (
        <Card className="gap-3 px-5 py-5">
          <h2 className="font-semibold">{a().sessionsTitle}</h2>
          <ul className="divide-y rounded-lg border">
            {sessions.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="flex items-center gap-2">
                  {s.session?.locked ? <LockIcon className="size-4 text-red-500" /> : <span className="size-2 rounded-full bg-emerald-500" />}
                  <span className="font-medium">{s.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {format(a().sessionGoalShort, { solved: s.session?.solvedCount ?? 0, goal: s.session?.goal ?? 0 })} ·{" "}
                    {a().violationsLabel}: {s.session?.violations ?? 0} · {a().lastSeen}: {formatDateTime(s.session?.lastSeenAt ?? null)}
                  </span>
                </span>
                {s.session ? <SessionButtons sessionId={s.session.id} locked={s.session.locked} studentName={s.name} /> : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card className="gap-3 px-5 py-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{a().matrix}</h2>
          {matrix.groups.length > 1 ? (
            <div className="flex flex-wrap gap-1">
              <Button asChild size="sm" variant={!params.group ? "secondary" : "ghost"}>
                <Link href={q({ group: undefined })}>{a().allGroups}</Link>
              </Button>
              {matrix.groups.map((g) => (
                <Button key={g.id} asChild size="sm" variant={params.group === g.id ? "secondary" : "ghost"}>
                  <Link href={q({ group: g.id })}>{g.name}</Link>
                </Button>
              ))}
            </div>
          ) : null}
        </div>
        {matrix.students.length === 0 ? (
          <p className="text-sm text-muted-foreground">{a().noStudents}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-card p-1.5 text-left font-medium">{a().student}</th>
                  <th className="p-1.5 font-medium" title={a().stepLesson}>📖</th>
                  <th className="p-1.5 font-medium" title={a().stepQuiz}>📝</th>
                  {matrix.problems.map((p) => (
                    <th key={p.id} className="p-1 font-medium tabular-nums" title={`${p.code} — ${p.title}`}>
                      {p.position + 1}
                    </th>
                  ))}
                  <th className="p-1.5 text-right font-medium">Σ</th>
                  <th className="p-1.5 text-right font-medium">XP</th>
                  <th className="p-1.5 text-right font-medium" title={a().violationsLabel}>⚠</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {matrix.students.map((s) => {
                  const solved = Object.values(s.cells).filter((c) => c.solved).length;
                  return (
                    <tr key={s.id} className="border-t">
                      <td className="sticky left-0 z-10 bg-card p-1.5 whitespace-nowrap">
                        <Link className="font-medium hover:underline" href={q({ student: s.id })}>
                          {s.name}
                        </Link>
                      </td>
                      <td className="p-1 text-center">{s.gate.lessonDone ? <CheckIcon className="mx-auto size-3.5 text-emerald-600" /> : <XIcon className="mx-auto size-3.5 text-muted-foreground" />}</td>
                      <td className="p-1 text-center tabular-nums">
                        {s.gate.quizBest !== null ? (
                          <span className={s.gate.quizPassed ? "text-emerald-600" : "text-red-600"}>
                            {s.gate.quizBest}/{s.gate.quizMax}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      {matrix.problems.map((p) => {
                        const c = s.cells[p.id];
                        return (
                          <td key={p.id} className="p-0.5 text-center">
                            <span
                              title={
                                c
                                  ? `${p.code}: ${c.solved ? `${a().solvedLabel} (${c.language ?? ""}) ${formatDateTime(c.solvedAt)}` : ""} · ${format(a().attemptsN, { n: c.attempts })}${c.hint ? " · 💡" : ""}`
                                  : p.code
                              }
                              className={cn(
                                "mx-auto flex size-6 items-center justify-center rounded tabular-nums",
                                c?.solved
                                  ? "bg-emerald-500 text-white"
                                  : c && c.attempts > 0
                                    ? "bg-red-500/20 text-red-700 dark:text-red-300"
                                    : "bg-muted",
                              )}
                            >
                              {c?.solved ? "✓" : c && c.attempts > 0 ? c.attempts : ""}
                            </span>
                          </td>
                        );
                      })}
                      <td className="p-1.5 text-right font-semibold tabular-nums">{solved}</td>
                      <td className="p-1.5 text-right tabular-nums">{s.xp}</td>
                      <td className={cn("p-1.5 text-right tabular-nums", s.violations > 0 && "text-red-600")}>{s.violations}</td>
                      <td className="p-1">
                        <AwardButton studentId={s.id} courseId={matrix.set.courseId} studentName={s.name} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-muted-foreground">{a().matrixLegend}</p>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
        <Card className="gap-3 px-5 py-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">
              {a().submissionsTitle}
              {params.student ? ` — ${names.get(params.student) ?? ""}` : ""}
            </h2>
            {params.student ? (
              <Button asChild size="sm" variant="ghost">
                <Link href={q({ student: undefined })}>{a().allStudents}</Link>
              </Button>
            ) : null}
          </div>
          {submissions.length === 0 ? (
            <p className="text-sm text-muted-foreground">{a().noSubmissions}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{a().timeCol}</TableHead>
                  <TableHead>{a().student}</TableHead>
                  <TableHead>{a().problemCol}</TableHead>
                  <TableHead>{a().statusCol}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {submissions.map((s) => {
                  const p = problems.get(s.problemId);
                  return (
                    <TableRow key={s.id}>
                      <TableCell className="text-xs whitespace-nowrap text-muted-foreground">{formatDateTime(s.createdAt)}</TableCell>
                      <TableCell className="text-sm">{names.get(s.studentId) ?? "—"}</TableCell>
                      <TableCell className="text-sm">{p ? `${p.position + 1}. ${p.title}` : "—"}</TableCell>
                      <TableCell className="text-sm">
                        <span className={s.status === "accepted" ? "text-emerald-600" : s.status === "pending" ? "" : "text-red-600"}>
                          {a().verdicts[s.status as keyof ReturnType<typeof a>["verdicts"]] ?? s.status}
                        </span>
                        {s.total ? <span className="ml-1 text-xs text-muted-foreground">{s.passed}/{s.total}</span> : null}
                        <span className="ml-1 text-xs text-muted-foreground">
                          · {isArenaLanguage(s.language) ? LANGUAGE_LABELS[s.language] : s.language}
                        </span>
                      </TableCell>
                      <TableCell>
                        <ViewCodeButton
                          title={`${names.get(s.studentId) ?? ""} — ${p?.title ?? ""}`}
                          language={isArenaLanguage(s.language) ? LANGUAGE_LABELS[s.language] : s.language}
                          source={s.source}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </Card>
        <Card className="gap-3 px-5 py-5">
          <h2 className="font-semibold">{a().violationsTitle}</h2>
          {violations.length === 0 ? (
            <p className="text-sm text-muted-foreground">{a().noViolations}</p>
          ) : (
            <ul className="divide-y text-sm">
              {violations.map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-2 py-1.5">
                  <span>
                    <span className="font-medium">{names.get(v.studentId) ?? "—"}</span>{" "}
                    <span className="text-muted-foreground">
                      — {a().violationKinds[v.kind as keyof ReturnType<typeof a>["violationKinds"]] ?? v.kind}
                    </span>
                    {v.locked ? <LockIcon className="ml-1 inline size-3.5 text-red-500" /> : null}
                  </span>
                  <span className="text-xs whitespace-nowrap text-muted-foreground">{formatDateTime(v.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

async function PacksCard() {
  const supabase = await createClient();
  const packs = await Promise.all(
    listPacks().map(async (p) => {
      const { data } = await supabase.rpc("arena_pack_status", { p_course_title: p.courseTitle });
      const st = obj(data);
      return { ...p, installed: Boolean(st.course_id), courseId: typeof st.course_id === "string" ? st.course_id : null, problemsInDb: num(st.problems), groups: num(st.groups) };
    }),
  );
  return (
    <Card className="gap-4 px-5 py-5">
      <div className="space-y-1">
        <h2 className="font-semibold">{a().packsTitle}</h2>
        <p className="text-sm text-muted-foreground">{a().packsDesc}</p>
      </div>
      {packs.map((p) => (
        <div key={p.key} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border p-4">
          <div className="space-y-1">
            <p className="font-medium">{p.courseTitle}</p>
            <p className="text-sm text-muted-foreground">
              {p.sets.map((s) => format(a().packSet, { title: s.title, problems: s.problems, questions: s.questions })).join(" · ")}
            </p>
            {p.installed ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-400">
                {format(a().packInstalled, { problems: p.problemsInDb, groups: p.groups })}
              </p>
            ) : null}
            {p.installed && p.groups === 0 ? <p className="text-xs text-amber-600">{a().packNoGroups}</p> : null}
          </div>
          <div className="flex gap-2">
            {p.courseId ? (
              <Button asChild size="sm" variant="ghost">
                <Link href={`/admin/courses/${p.courseId}`}>{a().openCourse}</Link>
              </Button>
            ) : null}
            <PackImportButton packKey={p.key} installed={p.installed} />
          </div>
        </div>
      ))}
    </Card>
  );
}
