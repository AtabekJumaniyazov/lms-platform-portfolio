"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BookOpenCheckIcon, Loader2Icon, RotateCcwIcon } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  applyResetAction,
  previewResetAction,
  type ResetSummary,
} from "@/lib/arena/reset";
import type { ResetScope, ResetScopeSet } from "@/lib/data/progress-reset";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";

const t = () => m.progressReset;

export function ProgressResetPanel({ scope }: { scope: ResetScope }) {
  const router = useRouter();
  const [selected, setSelected] = useState<ResetScopeSet | null>(null);
  const [summary, setSummary] = useState<ResetSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();

  const courses = new Map<string, { title: string; sets: ResetScopeSet[] }>();
  for (const s of scope.sets) {
    const c = courses.get(s.courseId) ?? { title: s.courseTitle, sets: [] };
    c.sets.push(s);
    courses.set(s.courseId, c);
  }

  function choose(set: ResetScopeSet) {
    setSelected(set);
    setSummary(null);
    setError(null);
    startTransition(async () => {
      const r = await previewResetAction(scope.student.id, set.id);
      if (r.ok) setSummary(r.data);
      else setError(r.error);
    });
  }

  const empty =
    summary !== null &&
    summary.lessons +
      summary.quizAttempts +
      summary.solved +
      summary.submissions +
      summary.sessions +
      summary.xp +
      summary.coins ===
      0;

  if (scope.sets.length === 0) {
    return <p className="text-sm text-muted-foreground">{t().noSets}</p>;
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="space-y-4">
        {[...courses.entries()].map(([id, c]) => (
          <Card key={id} className="gap-3">
            <CardHeader>
              <CardTitle>{c.title}</CardTitle>
              <CardDescription>{t().topicsHint}</CardDescription>
            </CardHeader>
            <CardContent>
              <ol
                className="space-y-1.5"
                role="radiogroup"
                aria-label={t().topics}
              >
                {c.sets.map((s) => {
                  const active = selected?.id === s.id;
                  const affected =
                    selected !== null &&
                    selected.courseId === s.courseId &&
                    s.position >= selected.position;
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => choose(s)}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-md border px-3 py-2.5 text-left transition-colors duration-150 outline-none",
                          "hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50",
                          affected && "border-destructive/40 bg-destructive/5",
                          active && "border-destructive",
                        )}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">{s.title}</span>
                          <span className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                            <span className="tabular-nums">
                              {format(t().solved, {
                                solved: s.solved,
                                total: s.total,
                              })}
                            </span>
                            {s.lessonDone ? (
                              <span className="inline-flex items-center gap-1">
                                <BookOpenCheckIcon
                                  className="size-3.5"
                                  aria-hidden
                                />
                                {t().lessonDone}
                              </span>
                            ) : null}
                            {s.quizAttempts > 0 ? (
                              <span>
                                {format(t().quizAttempts, {
                                  n: s.quizAttempts,
                                })}
                              </span>
                            ) : null}
                          </span>
                        </span>
                        {affected ? (
                          <RotateCcwIcon
                            className="size-4 shrink-0 text-destructive"
                            aria-hidden
                          />
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="lg:sticky lg:top-20 lg:self-start">
        <Card className="gap-4">
          <CardHeader>
            <CardTitle>
              {selected
                ? format(t().previewTitle, { set: selected.title })
                : t().topics}
            </CardTitle>
            {scope.profile ? (
              <CardDescription>
                {format(t().profileNow, {
                  xp: scope.profile.xp,
                  coins: scope.profile.coins,
                })}
              </CardDescription>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-4">
            {!selected ? (
              <p className="text-sm text-muted-foreground">{t().topicsHint}</p>
            ) : null}
            {selected && pending ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2Icon className="size-4 animate-spin" aria-hidden />
                {m.common.loading}
              </p>
            ) : null}
            {error ? (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}
            {summary && selected ? (
              <>
                <p className="text-sm text-muted-foreground">
                  {format(t().previewTopics, { list: summary.sets.join(", ") })}
                </p>
                <dl className="divide-y rounded-md border text-sm">
                  {(
                    [
                      [t().lessons, summary.lessons],
                      [t().quizAttemptsLabel, summary.quizAttempts],
                      [t().solvedLabel, summary.solved],
                      [t().submissions, summary.submissions],
                      [t().sessions, summary.sessions],
                      [t().xp, summary.xp],
                      [t().coins, summary.coins],
                    ] as const
                  ).map(([label, value]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between gap-4 px-3 py-2"
                    >
                      <dt>{label}</dt>
                      <dd
                        className={cn(
                          "font-semibold tabular-nums",
                          value > 0
                            ? "text-destructive"
                            : "text-muted-foreground",
                        )}
                      >
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="text-xs text-muted-foreground">{t().kept}</p>
                {empty ? (
                  <p className="text-sm">{t().nothing}</p>
                ) : (
                  <Button
                    variant="destructive"
                    className="w-full"
                    onClick={() => setConfirm(true)}
                  >
                    <RotateCcwIcon aria-hidden />
                    {t().apply}
                  </Button>
                )}
              </>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {selected ? (
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          destructive
          title={t().confirmTitle}
          description={format(t().confirmText, {
            name: scope.student.fullName,
            set: selected.title,
          })}
          confirmLabel={t().apply}
          onConfirm={async () => {
            const r = await applyResetAction(scope.student.id, selected.id);
            if (!r.ok) return r;
            toast.success(t().done);
            setSelected(null);
            setSummary(null);
            router.refresh();
            return { ok: true };
          }}
        />
      ) : null}
    </div>
  );
}
