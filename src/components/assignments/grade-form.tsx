"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2Icon, ChevronRightIcon, Loader2Icon, RotateCcwIcon } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/components/users/user-dialogs";
import { gradeSubmissionAction } from "@/lib/assignments/actions";
import { formatScore } from "@/lib/assignments/status";
import { format } from "@/lib/utils";
import { m } from "@/i18n";

const r = m.review;

/**
 * Baholash formasi (faqat oxirgi urinish uchun). "Baholash" — ball majburiy, yakuniy;
 * "Qayta ishlashga qaytarish" — oʻquvchi tuzatib, yangi urinish yuboradi.
 */
export function GradeForm({
  submissionId,
  maxScore,
  initial,
  nextHref,
}: {
  submissionId: string;
  maxScore: number;
  initial: { decision: "graded" | "needs_revision"; score: number | null; feedback: string | null } | null;
  /** Navbatdagi tekshirilmagan ish havolasi (boʻlmasa — null). */
  nextHref: string | null;
}) {
  const router = useRouter();
  const [score, setScore] = useState(initial?.score !== null && initial?.score !== undefined ? String(initial.score) : "");
  const [feedback, setFeedback] = useState(initial?.feedback ?? "");
  const [error, setError] = useState<string | null>(null);
  const [scoreError, setScoreError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();
  const [pendingDecision, setPendingDecision] = useState<"graded" | "needs_revision" | null>(null);

  function parseScore(): { ok: true; value: number | null } | { ok: false } {
    const raw = score.trim().replace(",", ".");
    if (raw === "") return { ok: true, value: null };
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > maxScore) return { ok: false };
    return { ok: true, value: Math.round(value * 100) / 100 };
  }

  function send(decision: "graded" | "needs_revision") {
    setError(null);
    setScoreError(null);
    const parsed = parseScore();
    if (!parsed.ok) {
      setScoreError(format(r.scoreInvalid, { max: formatScore(maxScore) }));
      return;
    }
    if (decision === "graded" && parsed.value === null) {
      setScoreError(r.scoreRequired);
      return;
    }
    setPendingDecision(decision);
    startTransition(async () => {
      const result = await gradeSubmissionAction({
        submissionId,
        decision,
        score: parsed.value,
        feedback: feedback.trim() === "" ? null : feedback,
      });
      setPendingDecision(null);
      if (!result.ok) {
        if (result.fieldErrors?.score) setScoreError(result.fieldErrors.score);
        setError(result.error ?? result.fieldErrors?.feedback ?? null);
        return;
      }
      toast.success(decision === "graded" ? r.toastGraded : r.toastReturned);
      setDone(true);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{initial ? r.regrade : r.gradeTitle}</CardTitle>
        <CardDescription>{r.returnHint}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <FormError message={error ?? undefined} />
        <FormField id="grade-score" label={format(r.scoreLabel, { max: formatScore(maxScore) })} error={scoreError ?? undefined}>
          <Input
            id="grade-score"
            type="number"
            inputMode="decimal"
            min={0}
            max={maxScore}
            step="any"
            value={score}
            onChange={(event) => {
              setScore(event.target.value);
              setDone(false);
            }}
            className="max-w-40"
            aria-invalid={scoreError ? true : undefined}
            disabled={pending}
          />
        </FormField>
        <FormField id="grade-feedback" label={r.feedback} hint={r.feedbackHint}>
          <Textarea
            id="grade-feedback"
            value={feedback}
            onChange={(event) => {
              setFeedback(event.target.value);
              setDone(false);
            }}
            placeholder={r.feedbackPlaceholder}
            maxLength={5000}
            rows={5}
            disabled={pending}
          />
        </FormField>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => send("graded")} disabled={pending}>
            {pendingDecision === "graded" ? <Loader2Icon className="animate-spin" /> : <CheckCircle2Icon />} {r.approve}
          </Button>
          <Button type="button" variant="outline" onClick={() => send("needs_revision")} disabled={pending}>
            {pendingDecision === "needs_revision" ? <Loader2Icon className="animate-spin" /> : <RotateCcwIcon />}{" "}
            {r.returnForRevision}
          </Button>
        </div>
        {nextHref || done ? (
          <div className="flex flex-wrap items-center justify-end gap-3 border-t pt-3 text-sm">
            {nextHref ? (
              <Button asChild size="sm" variant={done ? "default" : "ghost"}>
                <Link href={nextHref}>
                  {r.next} <ChevronRightIcon />
                </Link>
              </Button>
            ) : (
              <span className="text-muted-foreground">{r.allDone}</span>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
