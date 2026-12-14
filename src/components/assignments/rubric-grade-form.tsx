"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ChevronRightIcon, Loader2Icon, SaveIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { gradeWithRubricAction } from "@/lib/assignments/actions";
import type { RubricItem } from "@/lib/data/assignments";
import { formatScore } from "@/lib/assignments/status";
import { format } from "@/lib/utils";
import { m } from "@/i18n";

/** Rubrika bilan baholash: bandlarni belgilash, ball avtomatik (serverda qayta hisoblanadi). */
export function RubricGradeForm({
  submissionId,
  rubric,
  initialChecks,
  initialFeedback,
  nextHref,
}: {
  submissionId: string;
  rubric: RubricItem[];
  initialChecks: string[];
  initialFeedback: string;
  nextHref: string | null;
}) {
  const t = m.assess;
  const router = useRouter();
  const [checks, setChecks] = useState<Set<string>>(new Set(initialChecks));
  const [feedback, setFeedback] = useState(initialFeedback);
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);
  const total = rubric.reduce((n, r) => n + r.points, 0);
  const score = rubric.filter((r) => checks.has(r.id)).reduce((n, r) => n + r.points, 0);
  const tasks = [...new Set(rubric.map((r) => r.task))];

  function toggle(id: string, on: boolean) {
    setSaved(false);
    setChecks((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function save() {
    startTransition(async () => {
      const r = await gradeWithRubricAction({ submissionId, checks: [...checks], feedback: feedback.trim() || null });
      if (!r.ok) {
        toast.error(r.error ?? m.mutations.invalidValue);
        return;
      }
      setSaved(true);
      toast.success(t.saved);
      router.refresh();
    });
  }

  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          {t.rubricGrade}
          <span className="tabular-nums text-primary">{format(t.rubricTotal, { s: formatScore(score), max: formatScore(total) })}</span>
        </CardTitle>
        <CardDescription>{t.rubricGradeHint}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {tasks.map((task) => {
          const items = rubric.filter((r) => r.task === task);
          return (
            <fieldset key={task} className="space-y-1">
              <legend className="mb-1 text-sm font-semibold">{format(t.rubricTask, { n: task, label: items[0]?.label ?? "" })}</legend>
              {items.map((r) => (
                <label key={r.id} className="flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                  <input
                    type="checkbox"
                    checked={checks.has(r.id)}
                    onChange={(e) => toggle(r.id, e.target.checked)}
                    className="mt-0.5 size-4 shrink-0 accent-primary"
                  />
                  <span className="flex-1">{r.text}</span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{format(t.points, { n: formatScore(r.points) })}</span>
                </label>
              ))}
            </fieldset>
          );
        })}
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">{t.feedback}</span>
          <Textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} rows={3} maxLength={5000} />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button onClick={save} disabled={pending}>
            {pending ? <Loader2Icon className="animate-spin" /> : <SaveIcon />} {t.save}
          </Button>
          {saved && nextHref ? (
            <Button variant="outline" asChild>
              <Link href={nextHref}>
                {t.next} <ChevronRightIcon />
              </Link>
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
