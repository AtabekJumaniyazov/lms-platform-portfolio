"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2Icon, LockOpenIcon, PlayIcon, PlusIcon, XCircleIcon } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormError, PendingLabel } from "@/components/users/user-dialogs";
import { formatScore } from "@/lib/assignments/status";
import {
  createQuizAction,
  gradeAttemptAction,
  startQuizAction,
  voidAttemptAction,
  type FormState,
  quizStaffUnlockAction,
} from "@/lib/quizzes/actions";
import { format } from "@/lib/utils";
import { LANGUAGE_LABELS } from "@/lib/arena/languages";
import { cn } from "@/lib/utils";
import { m } from "@/i18n";

const q = m.quiz;

// ---------------------------------------------------------------------
// Darsga yangi test qoʻshish (dars muharriri)
// ---------------------------------------------------------------------
export function CreateQuizButton({ lessonId, editBase }: { lessonId: string; editBase: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await createQuizAction(prev, formData);
    if (result.ok && result.id) {
      toast.success(q.toastCreated);
      router.push(`${editBase}/${result.id}`);
    }
    return result;
  }, {});
  const fe = state.fieldErrors ?? {};
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <PlusIcon /> {q.add}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{q.createTitle}</DialogTitle>
          <DialogDescription>{q.createHint}</DialogDescription>
        </DialogHeader>
        <form action={formAction} className="grid gap-4" noValidate>
          <input type="hidden" name="lessonId" value={lessonId} />
          <FormError message={state.error} />
          <FormField id="quiz-new-title" label={q.name} error={fe.title}>
            <Input
              id="quiz-new-title"
              name="title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={q.namePlaceholder}
              maxLength={200}
              autoFocus
              autoComplete="off"
              aria-invalid={fe.title ? true : undefined}
            />
          </FormField>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={pending}>
                {m.common.cancel}
              </Button>
            </DialogClose>
            <Button type="submit" disabled={pending}>
              <PendingLabel pending={pending} idle={m.common.create} busy={m.common.creating} />
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------
// Oʻquvchi: testni boshlash / davom ettirish
// ---------------------------------------------------------------------
export function StartQuizButton({
  assignmentId,
  resume,
  label,
  languages = [],
}: {
  assignmentId: string;
  resume: boolean;
  label: string;
  /** Savollar tillarga ajratilgan boʻlsa — oʻquvchi tilni tanlaydi. */
  languages?: string[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const choose = !resume && languages.length > 0;
  const [language, setLanguage] = useState<string | null>(null);
  return (
    <div className="grid gap-2">
      <FormError message={error ?? undefined} />
      {choose ? (
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">{q.chooseLanguage}</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {languages.map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={language === l}
                onClick={() => setLanguage(l)}
                className={cn(
                  "rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                  language === l ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted",
                )}
              >
                {LANGUAGE_LABELS[l as keyof typeof LANGUAGE_LABELS] ?? l}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}
      <Button
        size="lg"
        disabled={pending || (choose && !language)}
        onClick={() =>
          start(async () => {
            setError(null);
            const result = await startQuizAction(assignmentId, choose && language ? language : undefined);
            if (!result.ok) {
              setError(result.error);
              router.refresh();
              return;
            }
            router.push(`/student/quizzes/attempts/${result.attemptId}`);
          })
        }
      >
        <PlayIcon /> <PendingLabel pending={pending} idle={label} busy={resume ? label : q.starting} />
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------
// Xodim: ochiq savollarni baholash
// ---------------------------------------------------------------------
export function AttemptGradeForm({
  attemptId,
  questions,
  feedback,
  regrade,
}: {
  attemptId: string;
  questions: { id: string; n: number; points: number; earned: number | null }[];
  feedback: string | null;
  regrade: boolean;
}) {
  const router = useRouter();
  const [scores, setScores] = useState<Record<string, string>>(() =>
    Object.fromEntries(questions.map((x) => [x.id, x.earned === null ? "" : formatScore(x.earned)])),
  );
  const [text, setText] = useState(feedback ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function save() {
    setError(null);
    const parsed: Record<string, number> = {};
    for (const x of questions) {
      const raw = (scores[x.id] ?? "").trim().replace(",", ".");
      const value = Number(raw);
      if (raw === "" || !Number.isFinite(value)) {
        setError(format(q.scoreFor, { n: x.n }));
        return;
      }
      if (value < 0 || value > x.points) {
        setError(format(q.scoreRange, { n: x.n, max: formatScore(x.points) }));
        return;
      }
      parsed[x.id] = Math.round(value * 100) / 100;
    }
    start(async () => {
      const result = await gradeAttemptAction({ attemptId, scores: parsed, feedback: text });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(m.review.toastGraded);
      router.refresh();
    });
  }

  return (
    <div className="grid gap-4">
      <FormError message={error ?? undefined} />
      {questions.map((x) => (
        <FormField key={x.id} id={`score-${x.id}`} label={format(q.scoreLabel, { n: x.n, max: formatScore(x.points) })}>
          <Input
            id={`score-${x.id}`}
            type="number"
            inputMode="decimal"
            min={0}
            max={x.points}
            step={0.5}
            value={scores[x.id] ?? ""}
            onChange={(event) => setScores((s) => ({ ...s, [x.id]: event.target.value }))}
          />
        </FormField>
      ))}
      <FormField id="attempt-feedback" label={m.review.feedback} hint={m.review.feedbackHint}>
        <Textarea
          id="attempt-feedback"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={m.review.feedbackPlaceholder}
          maxLength={5000}
          rows={4}
        />
      </FormField>
      <Button onClick={save} disabled={pending}>
        <PendingLabel pending={pending} idle={regrade ? m.review.regrade : m.review.approve} busy={m.common.saving} />
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------
// Xodim: urinishni bekor qilish (oʻquvchi qayta topshira oladi)
// ---------------------------------------------------------------------
export function VoidAttemptButton({ attemptId, label }: { attemptId: string; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="text-destructive hover:text-destructive">
          <XCircleIcon /> {q.void}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{q.voidTitle}</DialogTitle>
          <DialogDescription>{format(q.voidText, { attempt: label })}</DialogDescription>
        </DialogHeader>
        <VoidForm
          attemptId={attemptId}
          onSaved={() => {
            setOpen(false);
            toast.success(q.toastVoided);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function VoidForm({ attemptId, onSaved }: { attemptId: string; onSaved: () => void }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await voidAttemptAction(prev, formData);
    if (result.ok) {
      onSaved();
      router.refresh();
    }
    return result;
  }, {});
  const [reason, setReason] = useState("");
  const fe = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <input type="hidden" name="attemptId" value={attemptId} />
      <FormError message={state.error} />
      <FormField id="void-attempt-reason" label={q.voidReason} error={fe.reason}>
        <Input
          id="void-attempt-reason"
          name="reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={q.voidReasonPlaceholder}
          maxLength={200}
          autoFocus
          autoComplete="off"
          aria-invalid={fe.reason ? true : undefined}
        />
      </FormField>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={pending}>
            {m.common.cancel}
          </Button>
        </DialogClose>
        <Button type="submit" variant="destructive" disabled={pending}>
          <PendingLabel pending={pending} idle={q.void} busy={m.common.processing} />
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Xodim: qulflangan urinishni ochish. */
export function StaffUnlockButton({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const r = await quizStaffUnlockAction(attemptId);
          if (!r.ok) {
            toast.error(r.error);
            return;
          }
          toast.success(m.quiz.staffUnlocked);
          router.refresh();
        })
      }
    >
      {pending ? <Loader2Icon className="animate-spin" /> : <LockOpenIcon />} {m.quiz.staffUnlock}
    </Button>
  );
}
