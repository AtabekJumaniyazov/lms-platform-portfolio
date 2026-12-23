"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EyeOffIcon, PencilIcon, PlusIcon, SearchIcon, SendIcon, Settings2Icon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormError, PendingLabel } from "@/components/users/user-dialogs";
import {
  createCourseAction,
  deleteCourseAction,
  setCourseGroupsAction,
  setCourseStatusAction,
  setCourseTeachersAction,
  updateCourseAction,
  type FormState,
} from "@/lib/courses/actions";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";

const c = m.courses;

export type CheckOption = { id: string; label: string };

/**
 * Qidiruvli belgilash roʻyxati. Tanlanganlar yashirin maydonlar sifatida yuboriladi —
 * qidiruv natijasidan chiqib ketgan belgilangan element ham yoʻqolmaydi.
 */
function CheckList({
  name,
  label,
  hint,
  options,
  selected,
  onChange,
  emptyText,
}: {
  name?: string;
  label: string;
  hint?: string;
  options: CheckOption[];
  selected: Set<string>;
  onChange: (next: Set<string>) => void;
  emptyText: string;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLocaleLowerCase("uz");
  const visible = q ? options.filter((o) => o.label.toLocaleLowerCase("uz").includes(q)) : options;

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange(next);
  }

  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">
        {label}
        <span className="ml-2 font-normal text-muted-foreground tabular-nums">{selected.size > 0 ? selected.size : ""}</span>
      </legend>
      {name ? [...selected].map((id) => <input key={id} type="hidden" name={name} value={id} />) : null}
      {options.length > 8 ? (
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={m.common.search}
            aria-label={`${label}: ${m.common.search}`}
            className="pl-9"
          />
        </div>
      ) : null}
      <div className="max-h-52 overflow-y-auto rounded-lg border">
        {visible.length === 0 ? (
          <p className="px-3 py-4 text-sm text-muted-foreground">{options.length === 0 ? emptyText : m.common.noResults}</p>
        ) : (
          <ul className="divide-y">
            {visible.map((option) => {
              const checked = selected.has(option.id);
              return (
                <li key={option.id}>
                  <label
                    className={cn(
                      "flex cursor-pointer items-center gap-3 px-3 py-2 text-sm transition-colors hover:bg-muted/50",
                      checked && "bg-primary/5",
                    )}
                  >
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={checked}
                      onChange={() => toggle(option.id)}
                    />
                    <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </fieldset>
  );
}

type CourseValues = { id: string; title: string; description: string | null };

function CourseFields({ course, fe }: { course?: CourseValues; fe: Record<string, string> }) {
  const [title, setTitle] = useState(course?.title ?? "");
  const [description, setDescription] = useState(course?.description ?? "");
  return (
    <>
      <FormField id="course-title" label={c.name} error={fe.title}>
        <Input
          id="course-title"
          name="title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={c.namePlaceholder}
          maxLength={150}
          required
          autoFocus
          autoComplete="off"
          aria-invalid={fe.title ? true : undefined}
        />
      </FormField>
      <FormField id="course-description" label={`${c.description} (${m.common.optional})`} error={fe.description}>
        <Textarea
          id="course-description"
          name="description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={c.descriptionPlaceholder}
          maxLength={5000}
          rows={3}
          aria-invalid={fe.description ? true : undefined}
        />
      </FormField>
    </>
  );
}

export function CreateCourseButton({ teachers, groups }: { teachers: CheckOption[]; groups: CheckOption[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <PlusIcon /> {c.add}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{c.createTitle}</DialogTitle>
          <DialogDescription>{c.createDescription}</DialogDescription>
        </DialogHeader>
        <CreateCourseForm teachers={teachers} groups={groups} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function CreateCourseForm({
  teachers,
  groups,
  onDone,
}: {
  teachers: CheckOption[];
  groups: CheckOption[];
  onDone: () => void;
}) {
  const router = useRouter();
  const [teacherIds, setTeacherIds] = useState<Set<string>>(new Set());
  const [groupIds, setGroupIds] = useState<Set<string>>(new Set());
  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await createCourseAction(prev, formData);
    if (result.ok && result.id) {
      toast.success(c.toastCreated);
      onDone();
      router.push(`/admin/courses/${result.id}`);
    }
    return result;
  }, {});
  const fe = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <FormError message={state.error} />
      <CourseFields fe={fe} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <CheckList
          name="teacherIds"
          label={c.teachers}
          hint={c.teachersHint}
          options={teachers}
          selected={teacherIds}
          onChange={setTeacherIds}
          emptyText={c.noTeachersAvailable}
        />
        <CheckList
          name="groupIds"
          label={c.groups}
          hint={c.groupsHint}
          options={groups}
          selected={groupIds}
          onChange={setGroupIds}
          emptyText={c.noGroupsAvailable}
        />
      </div>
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
  );
}

function EditCourseForm({ course, onDone }: { course: CourseValues; onDone: () => void }) {
  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await updateCourseAction(prev, formData);
    if (result.ok) {
      toast.success(c.toastUpdated);
      onDone();
    }
    return result;
  }, {});
  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <input type="hidden" name="courseId" value={course.id} />
      <FormError message={state.error} />
      <CourseFields course={course} fe={state.fieldErrors ?? {}} />
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={pending}>
            {m.common.cancel}
          </Button>
        </DialogClose>
        <Button type="submit" disabled={pending}>
          <PendingLabel pending={pending} idle={m.common.save} busy={m.common.saving} />
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Kurs sahifasi sarlavhasidagi amallar: tahrirlash, nashr qilish, oʻchirish (admin). */
export function CourseHeaderActions({
  course,
  publishedLessons,
  groupCount,
  canDelete,
  listPath,
}: {
  course: CourseValues & { status: "draft" | "published" };
  publishedLessons: number;
  groupCount: number;
  canDelete: boolean;
  listPath: string;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<"edit" | "status" | "delete" | null>(null);
  const publishing = course.status === "draft";
  const warnings = publishing
    ? [publishedLessons === 0 ? c.publishNoLessons : null, groupCount === 0 ? c.publishNoGroups : null].filter(Boolean)
    : [];

  return (
    <>
      <Button variant="outline" onClick={() => setDialog("edit")}>
        <PencilIcon /> {m.common.edit}
      </Button>
      <Button variant={publishing ? "default" : "outline"} onClick={() => setDialog("status")}>
        {publishing ? <SendIcon /> : <EyeOffIcon />} {publishing ? c.publish : c.unpublish}
      </Button>
      {canDelete ? (
        <Button
          variant="outline"
          className="text-destructive hover:text-destructive"
          onClick={() => setDialog("delete")}
          aria-label={c.deleteTitle}
          title={c.deleteTitle}
        >
          <Trash2Icon />
        </Button>
      ) : null}

      <Dialog open={dialog === "edit"} onOpenChange={(open) => setDialog(open ? "edit" : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{c.editTitle}</DialogTitle>
            <DialogDescription>{course.title}</DialogDescription>
          </DialogHeader>
          <EditCourseForm course={course} onDone={() => setDialog(null)} />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={dialog === "status"}
        onOpenChange={(open) => setDialog(open ? "status" : null)}
        title={publishing ? c.publishTitle : c.unpublishTitle}
        description={
          <>
            {format(publishing ? c.publishText : c.unpublishText, { name: course.title })}
            {warnings.map((warning) => (
              <span key={warning} className="mt-2 block font-medium text-warning">
                {warning}
              </span>
            ))}
          </>
        }
        confirmLabel={publishing ? c.publish : c.unpublish}
        onConfirm={async () => {
          const result = await setCourseStatusAction(course.id, publishing ? "published" : "draft");
          if (result.ok) toast.success(publishing ? c.toastPublished : c.toastUnpublished);
          return result;
        }}
      />

      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(open) => setDialog(open ? "delete" : null)}
        title={c.deleteTitle}
        description={format(c.deleteText, { name: course.title })}
        confirmLabel={m.common.delete}
        destructive
        onConfirm={async () => {
          const result = await deleteCourseAction(course.id);
          if (result.ok) {
            toast.success(c.toastDeleted);
            router.push(listPath);
          }
          return result;
        }}
      />
    </>
  );
}

/** Kurs oʻqituvchilari yoki guruhlarini tanlash (faqat admin). */
export function AssignButton({
  courseId,
  kind,
  options,
  selected,
}: {
  courseId: string;
  kind: "teachers" | "groups";
  options: CheckOption[];
  selected: string[];
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set(selected));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const isTeachers = kind === "teachers";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        if (next) {
          setPicked(new Set(selected));
          setError(null);
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="-mr-2">
          <Settings2Icon /> {m.common.edit}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{isTeachers ? c.editTeachers : c.editGroups}</DialogTitle>
          <DialogDescription>{isTeachers ? c.teachersDialogText : c.groupsDialogText}</DialogDescription>
        </DialogHeader>
        <FormError message={error ?? undefined} />
        <CheckList
          label={isTeachers ? c.teachers : c.groups}
          options={options}
          selected={picked}
          onChange={setPicked}
          emptyText={isTeachers ? c.noTeachersAvailable : c.noGroupsAvailable}
        />
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={pending}>
              {m.common.cancel}
            </Button>
          </DialogClose>
          <Button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                setError(null);
                const ids = [...picked];
                const result = isTeachers
                  ? await setCourseTeachersAction(courseId, ids)
                  : await setCourseGroupsAction(courseId, ids);
                if (!result.ok) {
                  setError(result.error);
                  return;
                }
                toast.success(c.toastAssigned);
                setOpen(false);
              })
            }
          >
            <PendingLabel pending={pending} idle={m.common.save} busy={m.common.saving} />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
