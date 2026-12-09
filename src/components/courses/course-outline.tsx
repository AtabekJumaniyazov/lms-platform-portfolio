"use client";

import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDownIcon,
  ArrowRightLeftIcon,
  ArrowUpIcon,
  EyeIcon,
  EyeOffIcon,
  FileTextIcon,
  ListTreeIcon,
  MoreHorizontalIcon,
  PaperclipIcon,
  PencilIcon,
  PlayCircleIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormField } from "@/components/form-field";
import { EmptyState } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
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
import { FormError, PendingLabel } from "@/components/users/user-dialogs";
import {
  deleteOutlineItemAction,
  moveOutlineItemAction,
  reorderAction,
  saveOutlineItemAction,
  setLessonPublishedAction,
  type ActionResult,
  type FormState,
} from "@/lib/courses/actions";
import type { OutlineModule } from "@/lib/data/courses";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { LessonStatusBadge } from "./course-badges";

const o = m.outline;

type Kind = "module" | "topic" | "lesson";
type DialogState =
  | { type: "add"; kind: Kind; parentId: string }
  | { type: "edit"; kind: "module" | "topic"; id: string; title: string; description: string | null }
  | { type: "move"; kind: "topic" | "lesson"; id: string; title: string; parentId: string }
  | { type: "delete"; kind: Kind; id: string; title: string }
  | null;

/** Qoʻshni elementlar orasida bitta qadam surish: yangi tartib yoki chegarada null. */
function shifted(ids: string[], index: number, delta: -1 | 1): string[] | null {
  const target = index + delta;
  if (target < 0 || target >= ids.length) return null;
  const next = [...ids];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/**
 * Kurs mundarijasi. canEdit=false boʻlsa — faqat koʻrish (guruhi orqali kursni koʻradigan oʻqituvchi).
 * Har bir oʻzgarishdan keyin server sahifani yangi maʼlumot bilan qayta chizadi.
 */
export function CourseOutline({
  courseId,
  modules,
  canEdit,
  basePath,
}: {
  courseId: string;
  modules: OutlineModule[];
  canEdit: boolean;
  /** Kurs sahifasi manzili: darslar `${basePath}/lessons/${id}` */
  basePath: string;
}) {
  const [dialog, setDialog] = useState<DialogState>(null);
  const [pending, startTransition] = useTransition();

  function run(task: () => Promise<ActionResult>, success?: string) {
    startTransition(async () => {
      const result = await task();
      if (!result.ok) toast.error(result.error);
      else if (success) toast.success(success);
    });
  }

  function reorder(kind: "module" | "topic" | "lesson", parentId: string, ids: string[], index: number, delta: -1 | 1) {
    const next = shifted(ids, index, delta);
    if (next) run(() => reorderAction(kind, parentId, next));
  }

  const topicCount = modules.reduce((sum, mod) => sum + mod.topics.length, 0);

  return (
    <Card className="gap-0 py-0">
      <CardHeader className="flex flex-row items-center justify-between gap-3 border-b py-4">
        <CardTitle className="flex items-center gap-2">
          <ListTreeIcon className="size-4 text-muted-foreground" aria-hidden /> {o.title}
        </CardTitle>
        {canEdit ? (
          <Button size="sm" onClick={() => setDialog({ type: "add", kind: "module", parentId: courseId })}>
            <PlusIcon /> {o.addModule}
          </Button>
        ) : null}
      </CardHeader>

      {modules.length === 0 ? (
        <EmptyState icon={ListTreeIcon} text={o.emptyCourse} />
      ) : (
        <ol className={cn("divide-y transition-opacity", pending && "opacity-60")} aria-busy={pending}>
          {modules.map((mod, mi) => (
            <li key={mod.id} className="px-4 py-4 sm:px-5">
              <div className="flex items-start gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-sm font-semibold text-primary tabular-nums">
                  {mi + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="leading-7 font-semibold">{mod.title}</h3>
                  {mod.description ? (
                    <p className="text-sm whitespace-pre-line text-muted-foreground">{mod.description}</p>
                  ) : null}
                </div>
                {canEdit ? (
                  <ItemMenu
                    label={mod.title}
                    disabled={pending}
                    onEdit={() =>
                      setDialog({ type: "edit", kind: "module", id: mod.id, title: mod.title, description: mod.description })
                    }
                    onUp={mi > 0 ? () => reorder("module", courseId, modules.map((x) => x.id), mi, -1) : undefined}
                    onDown={
                      mi < modules.length - 1
                        ? () => reorder("module", courseId, modules.map((x) => x.id), mi, 1)
                        : undefined
                    }
                    onDelete={() => setDialog({ type: "delete", kind: "module", id: mod.id, title: mod.title })}
                  />
                ) : null}
              </div>

              <div className="mt-3 space-y-3 sm:ml-10">
                {mod.topics.length === 0 ? <p className="text-sm text-muted-foreground">{o.emptyModule}</p> : null}
                {mod.topics.map((topic, ti) => (
                  <section key={topic.id} className="overflow-hidden rounded-lg border">
                    <div className="flex items-center gap-2 border-b bg-muted/40 py-1.5 pr-1.5 pl-3">
                      <div className="min-w-0 flex-1">
                        <h4 className="truncate text-sm font-medium">
                          <span className="text-muted-foreground tabular-nums">
                            {mi + 1}.{ti + 1}.
                          </span>{" "}
                          {topic.title}
                        </h4>
                      </div>
                      {canEdit ? (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7"
                            disabled={pending}
                            onClick={() => setDialog({ type: "add", kind: "lesson", parentId: topic.id })}
                          >
                            <PlusIcon /> <span className="hidden sm:inline">{o.addLesson}</span>
                          </Button>
                          <ItemMenu
                            label={topic.title}
                            disabled={pending}
                            onEdit={() =>
                              setDialog({
                                type: "edit",
                                kind: "topic",
                                id: topic.id,
                                title: topic.title,
                                description: topic.description,
                              })
                            }
                            onUp={
                              ti > 0
                                ? () => reorder("topic", mod.id, mod.topics.map((x) => x.id), ti, -1)
                                : undefined
                            }
                            onDown={
                              ti < mod.topics.length - 1
                                ? () => reorder("topic", mod.id, mod.topics.map((x) => x.id), ti, 1)
                                : undefined
                            }
                            onMove={
                              modules.length > 1
                                ? () =>
                                    setDialog({ type: "move", kind: "topic", id: topic.id, title: topic.title, parentId: mod.id })
                                : undefined
                            }
                            onDelete={() => setDialog({ type: "delete", kind: "topic", id: topic.id, title: topic.title })}
                          />
                        </>
                      ) : null}
                    </div>

                    {topic.lessons.length === 0 ? (
                      <p className="px-3 py-3 text-sm text-muted-foreground">{o.emptyTopic}</p>
                    ) : (
                      <ul className="divide-y">
                        {topic.lessons.map((lesson, li) => {
                          const Icon = lesson.videoProvider === "none" ? FileTextIcon : PlayCircleIcon;
                          return (
                            <li key={lesson.id} className="flex items-center gap-3 py-1.5 pr-1.5 pl-3">
                              <Icon
                                className={cn(
                                  "size-4 shrink-0",
                                  lesson.videoProvider === "none" ? "text-muted-foreground" : "text-primary",
                                )}
                                aria-label={lesson.videoProvider === "none" ? undefined : o.hasVideo}
                              />
                              <Link
                                href={`${basePath}/lessons/${lesson.id}`}
                                className="min-w-0 flex-1 truncate py-1 text-sm hover:underline"
                              >
                                {lesson.title}
                              </Link>
                              {lesson.materials > 0 ? (
                                <span
                                  className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex"
                                  title={format(o.materialsCount, { count: lesson.materials })}
                                >
                                  <PaperclipIcon className="size-3.5" aria-hidden />
                                  <span className="sr-only">{format(o.materialsCount, { count: lesson.materials })}</span>
                                  <span aria-hidden>{lesson.materials}</span>
                                </span>
                              ) : null}
                              <LessonStatusBadge published={lesson.isPublished} />
                              {canEdit ? (
                                <ItemMenu
                                  label={lesson.title}
                                  disabled={pending}
                                  editHref={`${basePath}/lessons/${lesson.id}`}
                                  publish={{
                                    published: lesson.isPublished,
                                    toggle: () =>
                                      run(
                                        () => setLessonPublishedAction(lesson.id, !lesson.isPublished),
                                        lesson.isPublished ? m.lesson.toastUnpublished : m.lesson.toastPublished,
                                      ),
                                  }}
                                  onUp={
                                    li > 0
                                      ? () => reorder("lesson", topic.id, topic.lessons.map((x) => x.id), li, -1)
                                      : undefined
                                  }
                                  onDown={
                                    li < topic.lessons.length - 1
                                      ? () => reorder("lesson", topic.id, topic.lessons.map((x) => x.id), li, 1)
                                      : undefined
                                  }
                                  onMove={
                                    topicCount > 1
                                      ? () =>
                                          setDialog({
                                            type: "move",
                                            kind: "lesson",
                                            id: lesson.id,
                                            title: lesson.title,
                                            parentId: topic.id,
                                          })
                                      : undefined
                                  }
                                  onDelete={() =>
                                    setDialog({ type: "delete", kind: "lesson", id: lesson.id, title: lesson.title })
                                  }
                                />
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                ))}
                {canEdit ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    onClick={() => setDialog({ type: "add", kind: "topic", parentId: mod.id })}
                  >
                    <PlusIcon /> {o.addTopic}
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      )}

      {canEdit ? (
        <>
          <ItemDialog
            key={dialog?.type === "add" || dialog?.type === "edit" ? JSON.stringify(dialog) : "item"}
            state={dialog?.type === "add" || dialog?.type === "edit" ? dialog : null}
            basePath={basePath}
            onClose={() => setDialog(null)}
          />
          <MoveDialog
            key={dialog?.type === "move" ? dialog.id : "move"}
            state={dialog?.type === "move" ? dialog : null}
            modules={modules}
            onClose={() => setDialog(null)}
          />
          <ConfirmDialog
            open={dialog?.type === "delete"}
            onOpenChange={(open) => !open && setDialog(null)}
            title={
              dialog?.type === "delete"
                ? { module: o.deleteModuleTitle, topic: o.deleteTopicTitle, lesson: o.deleteLessonTitle }[dialog.kind]
                : ""
            }
            description={
              dialog?.type === "delete"
                ? format(
                    { module: o.deleteModuleText, topic: o.deleteTopicText, lesson: o.deleteLessonText }[dialog.kind],
                    { name: dialog.title },
                  )
                : ""
            }
            confirmLabel={m.common.delete}
            destructive
            onConfirm={async () => {
              if (dialog?.type !== "delete") return { ok: true };
              const result = await deleteOutlineItemAction(dialog.kind, dialog.id);
              if (result.ok) toast.success(o.toastDeleted);
              return result;
            }}
          />
        </>
      ) : null}
    </Card>
  );
}

function ItemMenu({
  label,
  disabled,
  editHref,
  onEdit,
  publish,
  onUp,
  onDown,
  onMove,
  onDelete,
}: {
  label: string;
  disabled?: boolean;
  editHref?: string;
  onEdit?: () => void;
  publish?: { published: boolean; toggle: () => void };
  onUp?: () => void;
  onDown?: () => void;
  onMove?: () => void;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-7 shrink-0"
          disabled={disabled}
          aria-label={`${m.common.moreActions}: ${label}`}
        >
          <MoreHorizontalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {editHref ? (
          <DropdownMenuItem asChild>
            <Link href={editHref}>
              <PencilIcon /> {m.common.edit}
            </Link>
          </DropdownMenuItem>
        ) : onEdit ? (
          <DropdownMenuItem onSelect={onEdit}>
            <PencilIcon /> {m.common.edit}
          </DropdownMenuItem>
        ) : null}
        {publish ? (
          <DropdownMenuItem onSelect={publish.toggle}>
            {publish.published ? <EyeOffIcon /> : <EyeIcon />}
            {publish.published ? m.lesson.unpublish : m.lesson.publish}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onUp} disabled={!onUp}>
          <ArrowUpIcon /> {o.moveUp}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onDown} disabled={!onDown}>
          <ArrowDownIcon /> {o.moveDown}
        </DropdownMenuItem>
        {onMove ? (
          <DropdownMenuItem onSelect={onMove}>
            <ArrowRightLeftIcon /> {o.moveTo}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>
          <Trash2Icon /> {m.common.delete}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const DIALOG_TEXT = {
  module: { add: o.newModule, edit: o.editModule, label: o.moduleTitle, placeholder: o.modulePlaceholder },
  topic: { add: o.newTopic, edit: o.editTopic, label: o.topicTitle, placeholder: o.topicPlaceholder },
  lesson: { add: o.newLesson, edit: m.lesson.editTitle, label: o.lessonTitle, placeholder: o.lessonPlaceholder },
} as const;

function ItemDialog({
  state,
  basePath,
  onClose,
}: {
  state: Extract<DialogState, { type: "add" | "edit" }> | null;
  basePath: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const kind = state?.kind ?? "module";
  const editing = state?.type === "edit";
  const text = DIALOG_TEXT[kind];
  const [title, setTitle] = useState(state?.type === "edit" ? state.title : "");
  const [description, setDescription] = useState(state?.type === "edit" ? (state.description ?? "") : "");
  const [formState, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await saveOutlineItemAction(prev, formData);
    if (result.ok) {
      toast.success(editing ? o.toastSaved : o.toastAdded);
      onClose();
      if (!editing && kind === "lesson" && result.id) router.push(`${basePath}/lessons/${result.id}`);
    }
    return result;
  }, {});
  const fe = formState.fieldErrors ?? {};

  return (
    <Dialog open={state !== null} onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? text.edit : text.add}</DialogTitle>
          {kind === "lesson" ? <DialogDescription>{o.lessonCreateHint}</DialogDescription> : null}
        </DialogHeader>
        <form action={formAction} className="grid gap-4" noValidate>
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="mode" value={editing ? "edit" : "add"} />
          <input
            type="hidden"
            name="targetId"
            value={state?.type === "edit" ? state.id : state?.type === "add" ? state.parentId : ""}
          />
          <FormError message={formState.error} />
          <FormField id="outline-title" label={text.label} error={fe.title}>
            <Input
              id="outline-title"
              name="title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={text.placeholder}
              maxLength={kind === "lesson" ? 200 : 150}
              required
              autoFocus
              autoComplete="off"
              aria-invalid={fe.title ? true : undefined}
            />
          </FormField>
          {kind !== "lesson" ? (
            <FormField id="outline-description" label={`${o.itemDescription} (${m.common.optional})`} error={fe.description}>
              <Textarea
                id="outline-description"
                name="description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={2000}
                rows={3}
                aria-invalid={fe.description ? true : undefined}
              />
            </FormField>
          ) : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={pending}>
                {m.common.cancel}
              </Button>
            </DialogClose>
            <Button type="submit" disabled={pending}>
              {editing ? (
                <PendingLabel pending={pending} idle={m.common.save} busy={m.common.saving} />
              ) : (
                <PendingLabel pending={pending} idle={m.common.add} busy={m.common.adding} />
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MoveDialog({
  state,
  modules,
  onClose,
}: {
  state: Extract<DialogState, { type: "move" }> | null;
  modules: OutlineModule[];
  onClose: () => void;
}) {
  const [target, setTarget] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const isTopic = state?.kind === "topic";

  return (
    <Dialog open={state !== null} onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{isTopic ? o.moveTopicTitle : o.moveLessonTitle}</DialogTitle>
          <DialogDescription>
            “{state?.title}” — {o.moveHint}
          </DialogDescription>
        </DialogHeader>
        <FormError message={error ?? undefined} />
        <FormField id="move-target" label={o.target}>
          <NativeSelect id="move-target" value={target} onChange={(event) => setTarget(event.target.value)}>
            <option value="" disabled>
              —
            </option>
            {isTopic
              ? modules.map((mod, mi) => (
                  <option key={mod.id} value={mod.id} disabled={mod.id === state?.parentId}>
                    {mi + 1}. {mod.title}
                  </option>
                ))
              : modules.map((mod, mi) => (
                  <optgroup key={mod.id} label={`${mi + 1}. ${mod.title}`}>
                    {mod.topics.map((topic, ti) => (
                      <option key={topic.id} value={topic.id} disabled={topic.id === state?.parentId}>
                        {mi + 1}.{ti + 1}. {topic.title}
                      </option>
                    ))}
                  </optgroup>
                ))}
          </NativeSelect>
        </FormField>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={pending}>
              {m.common.cancel}
            </Button>
          </DialogClose>
          <Button
            type="button"
            disabled={pending || !target || !state}
            onClick={() =>
              startTransition(async () => {
                if (!state) return;
                setError(null);
                const result = await moveOutlineItemAction(state.kind, state.id, target);
                if (!result.ok) {
                  setError(result.error);
                  return;
                }
                toast.success(o.toastMoved);
                onClose();
              })
            }
          >
            <PendingLabel pending={pending} idle={o.moveTo} busy={m.common.processing} />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
