"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CopyIcon,
  CopyPlusIcon,
  LockIcon,
  PlusIcon,
  SaveIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";
import { CheckRow } from "@/components/assignments/assignments-editor";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { FormError, PendingLabel } from "@/components/users/user-dialogs";
import { formatScore, fromLocalInputValue, toLocalInputValue } from "@/lib/assignments/status";
import {
  duplicateQuizAction,
  saveQuizQuestionsAction,
  saveQuizSettingsAction,
  type FormState,
} from "@/lib/quizzes/actions";
import {
  LIMITS,
  QUESTION_KINDS,
  SHOW_ANSWERS,
  newOptionId,
  totalPoints,
  type QuestionKind,
  type QuizQuestion,
  type ShowAnswers,
} from "@/lib/quizzes/model";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";

const q = m.quiz;
const a = m.assignments;

// =====================================================================
// Sozlamalar
// =====================================================================
export type QuizSettings = {
  id: string;
  title: string;
  description: string | null;
  opensAt: string | null;
  dueAt: string | null;
  timeLimitMinutes: number | null;
  maxAttempts: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  showAnswers: ShowAnswers;
  isPublished: boolean;
  assessment: "formative" | "bsb" | "chsb" | null;
  quarter: number | null;
  proctored: boolean;
};

function DateTimeField({
  id,
  label,
  hint,
  error,
  value,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <FormField id={id} label={label} error={error} hint={hint}>
      <div className="flex gap-2">
        <Input
          id={id}
          type="datetime-local"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
        />
        {value ? (
          <Button type="button" variant="outline" size="icon" onClick={() => onChange("")} aria-label={q.clearDate} title={q.clearDate}>
            <XIcon />
          </Button>
        ) : null}
      </div>
    </FormField>
  );
}

export function QuizSettingsForm({ quiz }: { quiz: QuizSettings }) {
  const [title, setTitle] = useState(quiz.title);
  const [description, setDescription] = useState(quiz.description ?? "");
  const [opensLocal, setOpensLocal] = useState(() => toLocalInputValue(quiz.opensAt));
  const [dueLocal, setDueLocal] = useState(() => toLocalInputValue(quiz.dueAt));
  const [timeLimit, setTimeLimit] = useState(quiz.timeLimitMinutes ? String(quiz.timeLimitMinutes) : "");
  const [maxAttempts, setMaxAttempts] = useState(String(quiz.maxAttempts));
  const [shuffleQuestions, setShuffleQuestions] = useState(quiz.shuffleQuestions);
  const [shuffleOptions, setShuffleOptions] = useState(quiz.shuffleOptions);
  const [showAnswers, setShowAnswers] = useState<ShowAnswers>(quiz.showAnswers);
  const [isPublished, setIsPublished] = useState(quiz.isPublished);
  const [assessment, setAssessment] = useState<string>(quiz.assessment ?? "");
  const [quarter, setQuarter] = useState<string>(quiz.quarter ? String(quiz.quarter) : "2");
  const [proctored, setProctored] = useState(quiz.proctored);

  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await saveQuizSettingsAction(prev, formData);
    if (result.ok) toast.success(q.toastSettingsSaved);
    return result;
  }, {});
  const fe = state.fieldErrors ?? {};

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{q.settings}</CardTitle>
        <CardDescription>{a.publishedHint}</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="grid gap-4" noValidate>
          <input type="hidden" name="assignmentId" value={quiz.id} />
          <input type="hidden" name="opensAt" value={fromLocalInputValue(opensLocal)} />
          <input type="hidden" name="dueAt" value={fromLocalInputValue(dueLocal)} />
          <FormError message={state.error} />

          <FormField id="quiz-title" label={q.name} error={fe.title}>
            <Input
              id="quiz-title"
              name="title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={200}
              autoComplete="off"
              aria-invalid={fe.title ? true : undefined}
            />
          </FormField>
          <FormField id="quiz-description" label={q.instructions} error={fe.description} hint={a.descriptionHint}>
            <Textarea
              id="quiz-description"
              name="description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={q.instructionsPlaceholder}
              maxLength={20_000}
              rows={3}
            />
          </FormField>

          <DateTimeField id="quiz-opens" label={q.opensAt} hint={q.opensAtHint} error={fe.opensAt} value={opensLocal} onChange={setOpensLocal} />
          <DateTimeField id="quiz-due" label={q.closesAt} hint={q.closesAtHint} error={fe.dueAt} value={dueLocal} onChange={setDueLocal} />

          <div className="grid grid-cols-2 gap-3">
            <FormField id="quiz-time" label={q.timeLimit} error={fe.timeLimit} hint={q.timeLimitHint}>
              <Input
                id="quiz-time"
                name="timeLimit"
                type="number"
                inputMode="numeric"
                min={1}
                max={LIMITS.minutes}
                value={timeLimit}
                onChange={(event) => setTimeLimit(event.target.value)}
                placeholder={q.noLimit}
                aria-invalid={fe.timeLimit ? true : undefined}
              />
            </FormField>
            <FormField id="quiz-attempts" label={q.maxAttempts} error={fe.maxAttempts} hint={q.maxAttemptsHint}>
              <Input
                id="quiz-attempts"
                name="maxAttempts"
                type="number"
                inputMode="numeric"
                min={1}
                max={LIMITS.attempts}
                value={maxAttempts}
                onChange={(event) => setMaxAttempts(event.target.value)}
                aria-invalid={fe.maxAttempts ? true : undefined}
              />
            </FormField>
          </div>

          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">{q.shuffle}</legend>
            <CheckRow name="shuffleQuestions" checked={shuffleQuestions} onChange={setShuffleQuestions} label={q.shuffleQuestions} />
            <CheckRow name="shuffleOptions" checked={shuffleOptions} onChange={setShuffleOptions} label={q.shuffleOptions} />
          </fieldset>

          <FormField id="quiz-show" label={q.showAnswers} hint={q.showAnswersHint}>
            <NativeSelect
              id="quiz-show"
              name="showAnswers"
              value={showAnswers}
              onChange={(event) => setShowAnswers(event.target.value as ShowAnswers)}
            >
              {SHOW_ANSWERS.map((value) => (
                <option key={value} value={value}>
                  {q.showAnswersOptions[value]}
                </option>
              ))}
            </NativeSelect>
          </FormField>

          <div className="grid gap-1 rounded-lg border p-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm">
                <span className="font-medium">{m.assess.editorKind}</span>
                <NativeSelect
                  name="assessment"
                  value={assessment}
                  onChange={(e) => {
                    setAssessment(e.target.value);
                    // Nazorat testi sukut boʻyicha himoyalanadi
                    if (e.target.value) setProctored(true);
                  }}
                >
                  <option value="">{m.assess.editorNone}</option>
                  {(["formative", "bsb", "chsb"] as const).map((k) => (
                    <option key={k} value={k}>
                      {m.assess.kindsFull[k]}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              {assessment ? (
                <label className="grid gap-1.5 text-sm">
                  <span className="font-medium">{m.assess.editorQuarter}</span>
                  <NativeSelect name="quarter" value={quarter} onChange={(e) => setQuarter(e.target.value)}>
                    {[1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>
                        {format(m.assess.quarter, { n })}
                      </option>
                    ))}
                  </NativeSelect>
                </label>
              ) : (
                <input type="hidden" name="quarter" value="" />
              )}
            </div>
            <CheckRow name="proctored" checked={proctored} onChange={setProctored} label={m.assess.editorProctored} />
            <CheckRow name="isPublished" checked={isPublished} onChange={setIsPublished} label={a.published} />
            {fe.isPublished ? <p className="text-sm text-destructive">{fe.isPublished}</p> : null}
          </div>

          <Button type="submit" disabled={pending}>
            <PendingLabel pending={pending} idle={m.common.save} busy={m.common.saving} />
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

// =====================================================================
// Savollar
// =====================================================================
type Draft = {
  key: string;
  kind: QuestionKind;
  prompt: string;
  points: string;
  options: { id: string; text: string }[];
  correct: string[];
  /** Qisqa javob: har bir qabul qilinadigan javob yangi qatorda. */
  accepted: string;
};

let keySeq = 0;
const nextKey = () => `q${++keySeq}`;

function toDraft(question: QuizQuestion): Draft {
  return {
    key: nextKey(),
    kind: question.kind,
    prompt: question.prompt,
    points: formatScore(question.points),
    options: question.options.map((o) => ({ ...o })),
    correct: question.kind === "single" || question.kind === "multiple" ? [...question.answer] : [],
    accepted: question.kind === "short" ? question.answer.join("\n") : "",
  };
}

function blankDraft(kind: QuestionKind): Draft {
  const options =
    kind === "single" || kind === "multiple"
      ? (() => {
          const first = newOptionId([]);
          return [
            { id: first, text: "" },
            { id: newOptionId([first]), text: "" },
          ];
        })()
      : [];
  return { key: nextKey(), kind, prompt: "", points: "1", options, correct: [], accepted: "" };
}

/** Savol turini almashtirish: variantlar saqlanadi, mos kelmaydigan qismlar tozalanadi. */
function changeKind(draft: Draft, kind: QuestionKind): Draft {
  const choice = kind === "single" || kind === "multiple";
  let options = draft.options;
  if (choice && options.length < 2) {
    options = [...options];
    while (options.length < 2) options.push({ id: newOptionId(options.map((o) => o.id)), text: "" });
  }
  return {
    ...draft,
    kind,
    options,
    correct: kind === "single" ? draft.correct.slice(0, 1) : kind === "multiple" ? draft.correct : [],
  };
}

function toPayload(draft: Draft): QuizQuestion {
  const points = Number(draft.points.trim().replace(",", "."));
  const choice = draft.kind === "single" || draft.kind === "multiple";
  return {
    kind: draft.kind,
    prompt: draft.prompt,
    points: Number.isFinite(points) ? points : 0,
    options: choice ? draft.options : [],
    answer: choice
      ? draft.correct.filter((id) => draft.options.some((o) => o.id === id))
      : draft.kind === "short"
        ? draft.accepted.split("\n").map((s) => s.trim()).filter(Boolean)
        : [],
  };
}

export function QuestionsEditor({
  assignmentId,
  initial,
  locked,
}: {
  assignmentId: string;
  initial: QuizQuestion[];
  locked: boolean;
}) {
  const [drafts, setDrafts] = useState<Draft[]>(() => initial.map(toDraft));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<{ message: string; index?: number } | null>(null);
  const [saving, startSaving] = useTransition();
  const cards = useRef(new Map<string, HTMLElement>());

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function update(next: Draft[]) {
    setDrafts(next);
    setDirty(true);
  }
  function patch(index: number, change: Partial<Draft> | ((d: Draft) => Draft)) {
    update(drafts.map((d, i) => (i === index ? (typeof change === "function" ? change(d) : { ...d, ...change }) : d)));
  }
  function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= drafts.length) return;
    const next = [...drafts];
    [next[index], next[target]] = [next[target], next[index]];
    update(next);
  }
  function add(kind: QuestionKind) {
    if (drafts.length >= LIMITS.questions) return;
    const draft = blankDraft(kind);
    update([...drafts, draft]);
    requestAnimationFrame(() => cards.current.get(draft.key)?.querySelector("textarea")?.focus());
  }

  function save() {
    setError(null);
    startSaving(async () => {
      const result = await saveQuizQuestionsAction(assignmentId, drafts.map(toPayload));
      if (result.ok) {
        setDirty(false);
        toast.success(format(q.toastSaved, { total: formatScore(result.total) }));
        return;
      }
      setError({ message: result.error, index: result.index });
      const key = result.index !== undefined ? drafts[result.index]?.key : undefined;
      if (key) cards.current.get(key)?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  const total = totalPoints(drafts.map(toPayload));

  return (
    <div className="space-y-4">
      {locked ? (
        <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/5 px-4 py-3 text-sm">
          <LockIcon className="mt-0.5 size-4 shrink-0" aria-hidden /> <span>{q.lockedNotice}</span>
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {format(q.summary, { count: drafts.length, total: formatScore(total) })}
        </p>
        {!locked ? (
          <Button onClick={save} disabled={saving || drafts.length === 0}>
            <SaveIcon /> <PendingLabel pending={saving} idle={dirty ? q.saveQuestions : q.saved} busy={m.common.saving} />
          </Button>
        ) : null}
      </div>
      {error && error.index === undefined ? <FormError message={error.message} /> : null}

      {drafts.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">{q.noQuestions}</CardContent>
        </Card>
      ) : (
        <ol className="space-y-4">
          {drafts.map((draft, index) => (
            <li
              key={draft.key}
              ref={(node) => {
                if (node) cards.current.set(draft.key, node);
                else cards.current.delete(draft.key);
              }}
            >
              <QuestionCard
                draft={draft}
                index={index}
                count={drafts.length}
                locked={locked}
                error={error?.index === index ? error.message : undefined}
                onChange={(change) => patch(index, change)}
                onMove={(delta) => move(index, delta)}
                onCopy={() => {
                  const copy = { ...draft, key: nextKey(), options: draft.options.map((o) => ({ ...o })) };
                  update([...drafts.slice(0, index + 1), copy, ...drafts.slice(index + 1)]);
                }}
                onRemove={() => update(drafts.filter((_, i) => i !== index))}
              />
            </li>
          ))}
        </ol>
      )}

      {!locked ? (
        <Card className="gap-3 py-4">
          <CardContent className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm font-medium">{q.addQuestion}</span>
            {QUESTION_KINDS.map((kind) => (
              <Button key={kind} type="button" variant="outline" size="sm" onClick={() => add(kind)} disabled={drafts.length >= LIMITS.questions}>
                <PlusIcon /> {q.kinds[kind]}
              </Button>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {!locked && dirty && drafts.length > 0 ? (
        <div className="sticky bottom-4 z-10 flex justify-end max-lg:bottom-24">
          <Button onClick={save} disabled={saving} className="shadow-lg">
            <SaveIcon /> <PendingLabel pending={saving} idle={q.saveQuestions} busy={m.common.saving} />
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function QuestionCard({
  draft,
  index,
  count,
  locked,
  error,
  onChange,
  onMove,
  onCopy,
  onRemove,
}: {
  draft: Draft;
  index: number;
  count: number;
  locked: boolean;
  error?: string;
  onChange: (change: Partial<Draft> | ((d: Draft) => Draft)) => void;
  onMove: (delta: -1 | 1) => void;
  onCopy: () => void;
  onRemove: () => void;
}) {
  const id = `question-${draft.key}`;
  const choice = draft.kind === "single" || draft.kind === "multiple";

  function toggleCorrect(optionId: string) {
    onChange((d) => {
      if (d.kind === "single") return { ...d, correct: [optionId] };
      return { ...d, correct: d.correct.includes(optionId) ? d.correct.filter((x) => x !== optionId) : [...d.correct, optionId] };
    });
  }

  return (
    <Card className={cn("gap-4", error && "border-destructive")}>
      <CardHeader className="flex flex-row flex-wrap items-center gap-2">
        <CardTitle className="mr-auto text-sm">{format(q.questionN, { n: index + 1 })}</CardTitle>
        <NativeSelect
          aria-label={q.kind}
          value={draft.kind}
          disabled={locked}
          onChange={(event) => onChange((d) => changeKind(d, event.target.value as QuestionKind))}
          wrapperClassName="w-44"
          className="h-8"
        >
          {QUESTION_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {q.kinds[kind]}
            </option>
          ))}
        </NativeSelect>
        <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <span>{q.points}</span>
          <Input
            type="number"
            inputMode="decimal"
            min={0.5}
            max={LIMITS.points}
            step={0.5}
            value={draft.points}
            disabled={locked}
            onChange={(event) => onChange({ points: event.target.value })}
            className="h-8 w-20"
          />
        </label>
        {!locked ? (
          <div className="flex">
            <Button type="button" variant="ghost" size="icon" className="size-8" onClick={() => onMove(-1)} disabled={index === 0} aria-label={m.outline.moveUp}>
              <ArrowUpIcon />
            </Button>
            <Button type="button" variant="ghost" size="icon" className="size-8" onClick={() => onMove(1)} disabled={index === count - 1} aria-label={m.outline.moveDown}>
              <ArrowDownIcon />
            </Button>
            <Button type="button" variant="ghost" size="icon" className="size-8" onClick={onCopy} aria-label={q.copyQuestion} title={q.copyQuestion}>
              <CopyIcon />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 text-destructive hover:text-destructive"
              onClick={onRemove}
              aria-label={m.common.delete}
              title={m.common.delete}
            >
              <Trash2Icon />
            </Button>
          </div>
        ) : null}
      </CardHeader>
      <CardContent className="grid gap-4">
        {error ? <FormError message={error} /> : null}
        <FormField id={id} label={q.prompt} hint={q.promptHint}>
          <Textarea
            id={id}
            value={draft.prompt}
            disabled={locked}
            onChange={(event) => onChange({ prompt: event.target.value })}
            placeholder={q.promptPlaceholder}
            maxLength={LIMITS.prompt}
            rows={3}
          />
        </FormField>

        {choice ? (
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">
              {draft.kind === "single" ? q.optionsSingle : q.optionsMultiple}
            </legend>
            {draft.options.map((option, i) => (
              <div key={option.id} className="flex items-center gap-2">
                <input
                  type={draft.kind === "single" ? "radio" : "checkbox"}
                  name={`${id}-correct`}
                  checked={draft.correct.includes(option.id)}
                  disabled={locked}
                  onChange={() => toggleCorrect(option.id)}
                  className="size-4 shrink-0 accent-success"
                  aria-label={format(q.markCorrect, { n: i + 1 })}
                />
                <Input
                  value={option.text}
                  disabled={locked}
                  onChange={(event) =>
                    onChange((d) => ({
                      ...d,
                      options: d.options.map((o) => (o.id === option.id ? { ...o, text: event.target.value } : o)),
                    }))
                  }
                  placeholder={format(q.optionN, { n: i + 1 })}
                  maxLength={LIMITS.optionText}
                  className={cn(draft.correct.includes(option.id) && "border-success/60")}
                />
                {!locked ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0"
                    disabled={draft.options.length <= 2}
                    onClick={() =>
                      onChange((d) => ({
                        ...d,
                        options: d.options.filter((o) => o.id !== option.id),
                        correct: d.correct.filter((x) => x !== option.id),
                      }))
                    }
                    aria-label={q.removeOption}
                  >
                    <XIcon />
                  </Button>
                ) : null}
              </div>
            ))}
            {!locked && draft.options.length < LIMITS.options ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="justify-self-start"
                onClick={() =>
                  onChange((d) => ({ ...d, options: [...d.options, { id: newOptionId(d.options.map((o) => o.id)), text: "" }] }))
                }
              >
                <PlusIcon /> {q.addOption}
              </Button>
            ) : null}
            <p className="text-xs text-muted-foreground">{draft.kind === "single" ? q.singleHint : q.multipleHint}</p>
          </fieldset>
        ) : null}

        {draft.kind === "short" ? (
          <FormField id={`${id}-accepted`} label={q.accepted} hint={q.acceptedHint}>
            <Textarea
              id={`${id}-accepted`}
              value={draft.accepted}
              disabled={locked}
              onChange={(event) => onChange({ accepted: event.target.value })}
              placeholder={q.acceptedPlaceholder}
              rows={3}
            />
          </FormField>
        ) : null}

        {draft.kind === "open" ? <p className="text-xs text-muted-foreground">{q.openHint}</p> : null}
      </CardContent>
    </Card>
  );
}

// =====================================================================
// Nusxa olish
// =====================================================================
export function DuplicateQuizButton({ assignmentId, editBase }: { assignmentId: string; editBase: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await duplicateQuizAction(assignmentId);
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          toast.success(q.toastDuplicated);
          router.push(`${editBase}/${result.id}`);
        })
      }
    >
      <CopyPlusIcon /> {q.duplicate}
    </Button>
  );
}
