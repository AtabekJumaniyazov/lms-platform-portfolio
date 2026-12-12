"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2Icon, CircleAlertIcon, CloudIcon, SendIcon, TimerIcon } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Markdown } from "@/components/courses/markdown";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatScore } from "@/lib/assignments/status";
import type { AttemptQuestion } from "@/lib/data/quizzes";
import { saveQuizAnswersAction, submitQuizAction } from "@/lib/quizzes/actions";
import { LIMITS, formatCountdown, isAnswered, remainingMs, type AnswerValue, type Answers } from "@/lib/quizzes/model";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";

const q = m.quiz;
const AUTOSAVE_MS = 1500;

type SaveState = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; at: number } | { kind: "error"; message: string };

/** Test topshirish: javoblar avtomatik saqlanadi, vaqt server soati boʻyicha hisoblanadi. */
export function QuizRunner({
  attemptId,
  title,
  attemptNo,
  deadlineAt,
  serverNow,
  questions,
}: {
  attemptId: string;
  title: string;
  attemptNo: number;
  deadlineAt: string | null;
  serverNow: string;
  questions: Omit<AttemptQuestion, "earned" | "answer">[];
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Answers>(() =>
    Object.fromEntries(questions.map((x) => [x.id, x.given ?? null])),
  );
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const [confirm, setConfirm] = useState(false);
  const [submitting, startSubmit] = useTransition();
  // Server va qurilma soatlari farqi (sahifa yuklangan paytdagi)
  const [offset] = useState(() => Date.parse(serverNow) - Date.now());
  const [left, setLeft] = useState<number | null>(() => remainingMs(deadlineAt, Date.now(), offset));

  const latest = useRef(answers);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finished = useRef(false);

  const flush = useCallback(async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (!dirty.current || finished.current) return;
    dirty.current = false;
    setSave({ kind: "saving" });
    const result = await saveQuizAnswersAction(attemptId, latest.current);
    if (result.ok && result.status === "in_progress") {
      setSave({ kind: "saved", at: Date.now() });
    } else if ((result.ok && result.status === "finished") || (!result.ok && result.finished)) {
      finished.current = true;
      toast.info(q.timeUp);
      router.refresh();
    } else if (!result.ok) {
      dirty.current = true;
      setSave({ kind: "error", message: result.error });
    }
  }, [attemptId, router]);

  function setAnswer(id: string, value: AnswerValue) {
    const next = { ...latest.current, [id]: value };
    latest.current = next;
    setAnswers(next);
    dirty.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), AUTOSAVE_MS);
  }

  const submit = useCallback(
    (auto: boolean) =>
      new Promise<{ ok: true } | { ok: false; error: string }>((resolve) => {
        if (finished.current) return resolve({ ok: true });
        startSubmit(async () => {
          if (timer.current) clearTimeout(timer.current);
          const result = await submitQuizAction(attemptId, latest.current);
          if (result.ok) {
            finished.current = true;
            dirty.current = false;
            toast.success(auto ? q.timeUp : q.toastSubmitted);
            router.refresh();
          } else if (auto) {
            toast.error(result.error);
          }
          resolve(result);
        });
      }),
    [attemptId, router],
  );

  // Taymer: vaqt tugasa — avtomatik topshirish
  useEffect(() => {
    if (!deadlineAt) return;
    const id = setInterval(() => {
      const ms = remainingMs(deadlineAt, Date.now(), offset);
      setLeft(ms);
      if (ms !== null && ms <= 0) {
        clearInterval(id);
        void submit(true);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [deadlineAt, offset, submit]);

  // Sahifadan chiqilganda yoki yashirilganda — saqlanmagan javoblarni yuborish
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty.current && !finished.current) event.preventDefault();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", warn);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", warn);
    };
  }, [flush]);

  const answered = questions.filter((x) => isAnswered(answers[x.id])).length;
  const unanswered = questions.length - answered;
  const urgent = left !== null && left < 60_000;

  return (
    <div className="space-y-5">
      <div className="sticky top-14 z-10 -mx-1 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-background/95 px-4 py-2.5 shadow-sm backdrop-blur">
        <div className="mr-auto min-w-0">
          <p className="truncate text-sm font-semibold">{title}</p>
          <p className="text-xs text-muted-foreground">
            {format(q.attemptN, { n: attemptNo })} · {format(q.answeredOf, { answered, total: questions.length })}
          </p>
        </div>
        <SaveIndicator state={save} />
        {left !== null ? (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-mono text-sm font-semibold tabular-nums",
              urgent ? "bg-destructive/10 text-destructive" : "bg-muted",
            )}
            role="timer"
            aria-label={q.timeLeft}
            suppressHydrationWarning
          >
            <TimerIcon className="size-4" aria-hidden /> {formatCountdown(left)}
          </span>
        ) : null}
        <Button size="sm" onClick={() => setConfirm(true)} disabled={submitting}>
          <SendIcon /> {q.finish}
        </Button>
      </div>

      <nav aria-label={q.questionsNav} className="flex flex-wrap gap-1.5">
        {questions.map((x, i) => (
          <a
            key={x.id}
            href={`#question-${x.id}`}
            className={cn(
              "flex size-8 items-center justify-center rounded-md border text-xs font-medium tabular-nums transition-colors",
              isAnswered(answers[x.id]) ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted",
            )}
            aria-label={`${format(q.questionN, { n: i + 1 })}${isAnswered(answers[x.id]) ? ` — ${q.answered}` : ""}`}
          >
            {i + 1}
          </a>
        ))}
      </nav>

      <ol className="space-y-4">
        {questions.map((x, i) => (
          <li key={x.id} id={`question-${x.id}`} className="scroll-mt-32">
            <Card className="gap-4">
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <CardTitle className="text-sm">{format(q.questionN, { n: i + 1 })}</CardTitle>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {format(q.pointsN, { points: formatScore(x.points) })} · {q.kinds[x.kind]}
                </span>
              </CardHeader>
              <CardContent className="space-y-4">
                <Markdown>{x.prompt}</Markdown>
                <AnswerInput question={x} value={answers[x.id] ?? null} onChange={(value) => setAnswer(x.id, value)} />
              </CardContent>
            </Card>
          </li>
        ))}
      </ol>

      <div className="flex justify-end">
        <Button onClick={() => setConfirm(true)} disabled={submitting}>
          <SendIcon /> {q.finish}
        </Button>
      </div>

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={q.finishTitle}
        description={unanswered > 0 ? format(q.finishUnanswered, { count: unanswered }) : q.finishText}
        confirmLabel={q.finish}
        onConfirm={() => submit(false)}
      />
    </div>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  if (state.kind === "idle") return null;
  if (state.kind === "error") {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-destructive" title={state.message}>
        <CircleAlertIcon className="size-3.5" aria-hidden /> {q.saveFailed}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground" aria-live="polite">
      {state.kind === "saving" ? <CloudIcon className="size-3.5" aria-hidden /> : <CheckCircle2Icon className="size-3.5 text-success" aria-hidden />}
      {state.kind === "saving" ? m.common.saving : q.savedAuto}
    </span>
  );
}

function AnswerInput({
  question,
  value,
  onChange,
}: {
  question: Omit<AttemptQuestion, "earned" | "answer">;
  value: AnswerValue;
  onChange: (value: AnswerValue) => void;
}) {
  const name = `answer-${question.id}`;
  if (question.kind === "single" || question.kind === "multiple") {
    const selected = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
    return (
      <fieldset className="grid gap-2">
        <legend className="sr-only">{question.kind === "single" ? q.chooseOne : q.chooseMany}</legend>
        <p className="text-xs text-muted-foreground" aria-hidden>
          {question.kind === "single" ? q.chooseOne : q.chooseMany}
        </p>
        {question.options.map((option) => {
          const checked = selected.includes(option.id);
          return (
            <label
              key={option.id}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/50",
                checked ? "border-primary bg-primary/5" : "hover:bg-muted/50",
              )}
            >
              <input
                type={question.kind === "single" ? "radio" : "checkbox"}
                name={name}
                checked={checked}
                onChange={() => {
                  if (question.kind === "single") onChange(option.id);
                  else onChange(checked ? selected.filter((x) => x !== option.id) : [...selected, option.id]);
                }}
                className="mt-0.5 size-4 shrink-0 accent-primary"
              />
              <span className="min-w-0 break-words whitespace-pre-wrap">{option.text}</span>
            </label>
          );
        })}
        {question.kind === "single" && selected.length > 0 ? (
          <Button type="button" variant="ghost" size="sm" className="justify-self-start text-muted-foreground" onClick={() => onChange(null)}>
            {q.clearChoice}
          </Button>
        ) : null}
      </fieldset>
    );
  }
  if (question.kind === "short") {
    return (
      <Input
        aria-label={q.yourAnswer}
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onChange(event.target.value)}
        placeholder={q.shortPlaceholder}
        maxLength={500}
        autoComplete="off"
        spellCheck={false}
      />
    );
  }
  return (
    <Textarea
      aria-label={q.yourAnswer}
      value={typeof value === "string" ? value : ""}
      onChange={(event) => onChange(event.target.value)}
      placeholder={q.openPlaceholder}
      maxLength={LIMITS.answerText}
      rows={6}
    />
  );
}
