"use client";

import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ClipboardListIcon,
  EyeIcon,
  EyeOffIcon,
  InboxIcon,
  ListChecksIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormField } from "@/components/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { CreateQuizButton } from "@/components/quizzes/quiz-controls";
import { FormError, PendingLabel } from "@/components/users/user-dialogs";
import {
  deleteAssignmentAction,
  reorderAssignmentsAction,
  saveAssignmentAction,
  setAssignmentPublishedAction,
  type FormState,
} from "@/lib/assignments/actions";
import { formatScore, fromLocalInputValue, toLocalInputValue } from "@/lib/assignments/status";
import type { Assignment, AssignmentStats } from "@/lib/data/assignments";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { DeadlineLabel } from "./assignment-badges";

const a = m.assignments;

export type AssignmentLimits = { maxUploadMb: number; allowedExtensions: string[] };

const DEFAULT_EXTENSIONS = ["pdf", "docx", "pptx", "xlsx", "zip", "png", "jpg", "jpeg", "txt"];
const PRESETS: { label: string; extensions: string[] }[] = [
  { label: a.presetDocs, extensions: ["pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "txt", "csv", "md"] },
  { label: a.presetImages, extensions: ["png", "jpg", "jpeg", "webp", "gif"] },
  {
    label: a.presetCode,
    extensions: ["py", "cpp", "c", "h", "java", "pas", "js", "ts", "html", "css", "sql", "ipynb", "json", "txt"],
  },
  { label: a.presetArchives, extensions: ["zip", "rar", "7z"] },
];

type DialogState =
  | { type: "add" }
  | { type: "edit"; assignment: Assignment }
  | { type: "delete"; assignment: Assignment }
  | null;

/** Dars muharriridagi "Topshiriqlar" kartasi: roʻyxat, qoʻshish, tahrirlash, nashr, tartib, oʻchirish. */
export function AssignmentsEditor({
  lessonId,
  lessonPublished,
  assignments,
  stats,
  limits,
  reviewPath,
  quizPath,
  now,
}: {
  lessonId: string;
  lessonPublished: boolean;
  assignments: Assignment[];
  stats: Record<string, AssignmentStats>;
  limits: AssignmentLimits;
  /** Tekshirish sahifasi, masalan /teacher/submissions */
  reviewPath: string;
  /** Test muharriri, masalan /teacher/quizzes */
  quizPath: string;
  now: number;
}) {
  const [dialog, setDialog] = useState<DialogState>(null);
  const [pending, startTransition] = useTransition();

  function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= assignments.length) return;
    const ids = assignments.map((x) => x.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    startTransition(async () => {
      const result = await reorderAssignmentsAction(lessonId, ids);
      if (!result.ok) toast.error(result.error);
    });
  }

  function togglePublished(assignment: Assignment) {
    startTransition(async () => {
      const result = await setAssignmentPublishedAction(assignment.id, !assignment.isPublished);
      if (!result.ok) toast.error(result.error);
      else toast.success(assignment.isPublished ? a.toastUnpublished : a.toastPublished);
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2">
            <ClipboardListIcon className="size-4 text-muted-foreground" aria-hidden /> {a.title}
          </CardTitle>
          <CardDescription>{a.cardHint}</CardDescription>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <CreateQuizButton lessonId={lessonId} editBase={quizPath} />
          <Button size="sm" onClick={() => setDialog({ type: "add" })}>
            <PlusIcon /> {a.add}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="grid gap-3">
        {!lessonPublished && assignments.some((x) => x.isPublished) ? (
          <p className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">{a.lessonNotPublished}</p>
        ) : null}
        {assignments.length === 0 ? (
          <p className="text-sm text-muted-foreground">{a.empty}</p>
        ) : (
          <ul className={cn("divide-y rounded-lg border transition-opacity", pending && "opacity-60")} aria-busy={pending}>
            {assignments.map((assignment, index) => {
              const stat = stats[assignment.id];
              const quiz = assignment.kind === "quiz";
              const Icon = quiz ? ListChecksIcon : ClipboardListIcon;
              return (
                <li key={assignment.id} className="flex items-start gap-3 py-2.5 pr-1.5 pl-3">
                  <Icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {quiz ? (
                        <Link href={`${quizPath}/${assignment.id}`} className="truncate text-sm font-medium hover:underline">
                          {assignment.title}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDialog({ type: "edit", assignment })}
                          className="truncate text-left text-sm font-medium hover:underline"
                        >
                          {assignment.title}
                        </button>
                      )}
                      {quiz ? <Badge variant="secondary">{m.quiz.badge}</Badge> : null}
                      <Badge variant={assignment.isPublished ? "success" : "outline"}>
                        {assignment.isPublished ? m.courses.status.published : m.courses.status.draft}
                      </Badge>
                    </div>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                      <DeadlineLabel dueAt={assignment.dueAt} now={now} />
                      <span>· {format(a.points, { max: formatScore(assignment.maxScore) })}</span>
                    </p>
                    <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                      {stat && stat.students > 0 ? (
                        <>
                          <span>{format(a.statsLine, { students: stat.students, pending: stat.pending })}</span>
                          {stat.averageScore !== null ? (
                            <span>· {format(a.averageScore, { score: formatScore(stat.averageScore) })}</span>
                          ) : null}
                          <Link
                            href={quiz ? `${quizPath}/${assignment.id}/results` : `${reviewPath}?assignment=${assignment.id}&status=all`}
                            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                          >
                            <InboxIcon className="size-3.5" aria-hidden /> {quiz ? m.quiz.results : a.viewSubmissions}
                          </Link>
                        </>
                      ) : (
                        <span>{a.statsNone}</span>
                      )}
                    </p>
                  </div>
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 shrink-0"
                        disabled={pending}
                        aria-label={`${m.common.moreActions}: ${assignment.title}`}
                      >
                        <MoreHorizontalIcon />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {quiz ? (
                        <>
                          <DropdownMenuItem asChild>
                            <Link href={`${quizPath}/${assignment.id}`}>
                              <PencilIcon /> {m.common.edit}
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem asChild>
                            <Link href={`${quizPath}/${assignment.id}/results`}>
                              <InboxIcon /> {m.quiz.results}
                            </Link>
                          </DropdownMenuItem>
                        </>
                      ) : (
                        <DropdownMenuItem onSelect={() => setDialog({ type: "edit", assignment })}>
                          <PencilIcon /> {m.common.edit}
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem onSelect={() => togglePublished(assignment)}>
                        {assignment.isPublished ? <EyeOffIcon /> : <EyeIcon />}
                        {assignment.isPublished ? a.unpublish : a.publish}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => move(index, -1)} disabled={index === 0}>
                        <ArrowUpIcon /> {m.outline.moveUp}
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => move(index, 1)} disabled={index === assignments.length - 1}>
                        <ArrowDownIcon /> {m.outline.moveDown}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => setDialog({ type: "delete", assignment })}>
                        <Trash2Icon /> {m.common.delete}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>

      <Dialog open={dialog?.type === "add" || dialog?.type === "edit"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{dialog?.type === "edit" ? a.editTitle : a.createTitle}</DialogTitle>
            <DialogDescription>{a.publishedHint}</DialogDescription>
          </DialogHeader>
          {dialog?.type === "add" || dialog?.type === "edit" ? (
            <AssignmentForm
              key={dialog.type === "edit" ? dialog.assignment.id : "new"}
              lessonId={lessonId}
              assignment={dialog.type === "edit" ? dialog.assignment : null}
              limits={limits}
              onDone={() => setDialog(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={dialog?.type === "delete"}
        onOpenChange={(open) => !open && setDialog(null)}
        title={a.deleteTitle}
        description={dialog?.type === "delete" ? format(a.deleteText, { name: dialog.assignment.title }) : ""}
        confirmLabel={m.common.delete}
        destructive
        onConfirm={async () => {
          if (dialog?.type !== "delete") return { ok: true };
          const result = await deleteAssignmentAction(dialog.assignment.id);
          if (result.ok) toast.success(a.toastDeleted);
          return result;
        }}
      />
    </Card>
  );
}

function AssignmentForm({
  lessonId,
  assignment,
  limits,
  onDone,
}: {
  lessonId: string;
  assignment: Assignment | null;
  limits: AssignmentLimits;
  onDone: () => void;
}) {
  const available = limits.allowedExtensions;
  const [title, setTitle] = useState(assignment?.title ?? "");
  const [description, setDescription] = useState(assignment?.description ?? "");
  const [dueLocal, setDueLocal] = useState(() => toLocalInputValue(assignment?.dueAt ?? null));
  const [maxScore, setMaxScore] = useState(String(assignment?.maxScore ?? 100));
  const [allowText, setAllowText] = useState(assignment?.allowText ?? true);
  const [allowFiles, setAllowFiles] = useState(assignment?.allowFiles ?? true);
  const [extensions, setExtensions] = useState<Set<string>>(
    () => new Set((assignment?.allowedExtensions ?? DEFAULT_EXTENSIONS).filter((ext) => available.includes(ext))),
  );
  const [maxFileSizeMb, setMaxFileSizeMb] = useState(String(Math.min(assignment?.maxFileSizeMb ?? 10, limits.maxUploadMb)));
  const [maxFiles, setMaxFiles] = useState(String(assignment?.maxFiles ?? 5));
  const [allowLate, setAllowLate] = useState(assignment?.allowLate ?? true);
  const [isPublished, setIsPublished] = useState(assignment?.isPublished ?? false);
  const [assessment, setAssessment] = useState<string>(assignment?.assessment ?? "");
  const [quarter, setQuarter] = useState<string>(assignment?.quarter ? String(assignment.quarter) : "2");

  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await saveAssignmentAction(prev, formData);
    if (result.ok) {
      toast.success(assignment ? a.toastSaved : a.toastCreated);
      onDone();
    }
    return result;
  }, {});
  const fe = state.fieldErrors ?? {};

  function toggleExtension(ext: string) {
    setExtensions((current) => {
      const next = new Set(current);
      if (next.has(ext)) next.delete(ext);
      else next.add(ext);
      return next;
    });
  }

  function addPreset(list: string[]) {
    setExtensions((current) => new Set([...current, ...list.filter((ext) => available.includes(ext))]));
  }

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      {assignment ? (
        <input type="hidden" name="assignmentId" value={assignment.id} />
      ) : (
        <input type="hidden" name="lessonId" value={lessonId} />
      )}
      <input type="hidden" name="dueAt" value={fromLocalInputValue(dueLocal)} />
      <FormError message={state.error} />

      <FormField id="assignment-title" label={a.name} error={fe.title}>
        <Input
          id="assignment-title"
          name="title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={a.namePlaceholder}
          maxLength={200}
          required
          autoFocus
          autoComplete="off"
          aria-invalid={fe.title ? true : undefined}
        />
      </FormField>

      <FormField id="assignment-description" label={a.description} error={fe.description} hint={a.descriptionHint}>
        <Textarea
          id="assignment-description"
          name="description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={a.descriptionPlaceholder}
          maxLength={20_000}
          rows={6}
          aria-invalid={fe.description ? true : undefined}
        />
      </FormField>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <FormField id="assignment-due" label={a.dueAt} error={fe.dueAt} hint={a.dueAtHint}>
          <div className="flex gap-2">
            <Input
              id="assignment-due"
              type="datetime-local"
              value={dueLocal}
              onChange={(event) => setDueLocal(event.target.value)}
              aria-invalid={fe.dueAt ? true : undefined}
            />
            {dueLocal ? (
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setDueLocal("")}
                aria-label={a.clearDue}
                title={a.clearDue}
              >
                <XIcon />
              </Button>
            ) : null}
          </div>
        </FormField>
        <FormField id="assignment-max-score" label={a.maxScore} error={fe.maxScore}>
          <Input
            id="assignment-max-score"
            name="maxScore"
            type="number"
            inputMode="decimal"
            min={0.5}
            max={1000}
            step={0.5}
            value={maxScore}
            onChange={(event) => setMaxScore(event.target.value)}
            aria-invalid={fe.maxScore ? true : undefined}
          />
        </FormField>
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">{a.answerTypes}</legend>
        <CheckRow name="allowText" checked={allowText} onChange={setAllowText} label={a.allowText} />
        <CheckRow name="allowFiles" checked={allowFiles} onChange={setAllowFiles} label={a.allowFiles} />
        {fe.allowText ? <p className="text-sm text-destructive">{fe.allowText}</p> : null}
      </fieldset>

      {allowFiles ? (
        <div className="grid gap-4 rounded-lg border p-3">
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">{a.extensions}</legend>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((preset) => (
                <Button key={preset.label} type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => addPreset(preset.extensions)}>
                  <PlusIcon /> {preset.label}
                </Button>
              ))}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs text-muted-foreground"
                onClick={() => setExtensions(new Set())}
              >
                {a.clearExtensions}
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {available.map((ext) => {
                const checked = extensions.has(ext);
                return (
                  <label
                    key={ext}
                    className={cn(
                      "inline-flex cursor-pointer items-center rounded-md border px-2 py-1 font-mono text-xs transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/50",
                      checked ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted",
                    )}
                  >
                    <input
                      type="checkbox"
                      name="allowedExtensions"
                      value={ext}
                      checked={checked}
                      onChange={() => toggleExtension(ext)}
                      className="sr-only"
                    />
                    .{ext}
                  </label>
                );
              })}
            </div>
            {fe.allowedExtensions ? <p className="text-sm text-destructive">{fe.allowedExtensions}</p> : null}
          </fieldset>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id="assignment-file-size" label={a.maxFileSize} error={fe.maxFileSizeMb}>
              <Input
                id="assignment-file-size"
                name="maxFileSizeMb"
                type="number"
                inputMode="numeric"
                min={1}
                max={limits.maxUploadMb}
                value={maxFileSizeMb}
                onChange={(event) => setMaxFileSizeMb(event.target.value)}
                aria-invalid={fe.maxFileSizeMb ? true : undefined}
              />
            </FormField>
            <FormField id="assignment-max-files" label={a.maxFiles} error={fe.maxFiles}>
              <Input
                id="assignment-max-files"
                name="maxFiles"
                type="number"
                inputMode="numeric"
                min={1}
                max={20}
                value={maxFiles}
                onChange={(event) => setMaxFiles(event.target.value)}
                aria-invalid={fe.maxFiles ? true : undefined}
              />
            </FormField>
          </div>
        </div>
      ) : (
        <>
          {/* Fayl qabul qilinmasa ham sozlamalar saqlanadi */}
          {[...extensions].map((ext) => (
            <input key={ext} type="hidden" name="allowedExtensions" value={ext} />
          ))}
          <input type="hidden" name="maxFileSizeMb" value={maxFileSizeMb} />
          <input type="hidden" name="maxFiles" value={maxFiles} />
        </>
      )}

      <div className="grid gap-2">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">{m.assess.editorKind}</span>
            <NativeSelect name="assessment" value={assessment} onChange={(e) => setAssessment(e.target.value)}>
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
        <CheckRow name="allowLate" checked={allowLate} onChange={setAllowLate} label={a.allowLate} />
        <CheckRow name="isPublished" checked={isPublished} onChange={setIsPublished} label={a.published} />
      </div>

      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={pending}>
            {m.common.cancel}
          </Button>
        </DialogClose>
        <Button type="submit" disabled={pending}>
          {assignment ? (
            <PendingLabel pending={pending} idle={m.common.save} busy={m.common.saving} />
          ) : (
            <PendingLabel pending={pending} idle={m.common.create} busy={m.common.creating} />
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CheckRow({
  name,
  checked,
  onChange,
  label,
}: {
  name: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 text-sm">
      <input
        type="checkbox"
        name={name}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 accent-primary"
      />
      {label}
    </label>
  );
}
