"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  FileIcon,
  LinkIcon,
  MoreHorizontalIcon,
  PaperclipIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormField } from "@/components/form-field";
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
import { FormError, PendingLabel } from "@/components/users/user-dialogs";
import {
  addMaterialFileAction,
  addMaterialLinkAction,
  createUploadAction,
  deleteMaterialAction,
  reorderAction,
  updateMaterialAction,
  type FormState,
} from "@/lib/courses/actions";
import { MB, fileExtension, formatBytes } from "@/lib/courses/files";
import type { Material } from "@/lib/data/courses";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { ProgressBar } from "./course-badges";
import { UploadError, uploadToSignedUrl } from "./upload";

const l = m.lesson;

type DialogState = { type: "link" } | { type: "edit"; material: Material } | { type: "delete"; material: Material } | null;

/** "https://docs.python.org/3/" -> "docs.python.org" */
function hostOf(url: string | null): string {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, "") : "";
  } catch {
    return "";
  }
}

export function MaterialsEditor({
  lessonId,
  materials,
  maxUploadMb,
  allowedExtensions,
}: {
  lessonId: string;
  materials: Material[];
  maxUploadMb: number;
  allowedExtensions: string[];
}) {
  const [dialog, setDialog] = useState<DialogState>(null);
  const [upload, setUpload] = useState<{ name: string; percent: number; index: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = pending || upload !== null;

  function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= materials.length) return;
    const ids = materials.map((x) => x.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    startTransition(async () => {
      const result = await reorderAction("material", lessonId, ids);
      if (!result.ok) toast.error(result.error);
    });
  }

  /** Bir nechta fayl ketma-ket yuklanadi; har biri alohida material boʻladi. */
  async function uploadFiles(files: File[]) {
    setError(null);
    const failures: string[] = [];
    let added = 0;
    for (const [index, file] of files.entries()) {
      const ext = fileExtension(file.name);
      if (!ext || !allowedExtensions.includes(ext)) {
        failures.push(`${file.name}: ${format(l.extensionNotAllowed, { ext: ext || "?" })}`);
        continue;
      }
      if (file.size > maxUploadMb * MB) {
        failures.push(`${file.name}: ${format(l.fileTooLarge, { max: maxUploadMb })}`);
        continue;
      }
      setUpload({ name: file.name, percent: 0, index: index + 1, total: files.length });
      try {
        const ticket = await createUploadAction({
          lessonId,
          purpose: "material",
          fileName: file.name,
          size: file.size,
          contentType: file.type,
        });
        if (!ticket.ok) {
          failures.push(`${file.name}: ${ticket.error}`);
          continue;
        }
        await uploadToSignedUrl(ticket.signedUrl, file, (percent) =>
          setUpload({ name: file.name, percent, index: index + 1, total: files.length }),
        );
        const stem = file.name.replace(/\.[^.]+$/, "").trim().slice(0, 200) || file.name.slice(0, 200);
        const result = await addMaterialFileAction({
          lessonId,
          path: ticket.path,
          title: stem,
          fileName: file.name,
          size: file.size,
        });
        if (!result.ok) failures.push(`${file.name}: ${result.error}`);
        else added += 1;
      } catch (err) {
        const message =
          err instanceof UploadError && err.kind === "too_large"
            ? format(l.fileTooLarge, { max: maxUploadMb })
            : l.uploadFailed;
        failures.push(`${file.name}: ${message}`);
      }
    }
    setUpload(null);
    if (fileInput.current) fileInput.current.value = "";
    if (added > 0) toast.success(l.toastMaterialAdded);
    if (failures.length > 0) setError(failures.join("\n"));
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PaperclipIcon className="size-4 text-muted-foreground" aria-hidden /> {l.materials}
        </CardTitle>
        <CardDescription>{l.materialsHint}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {error ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm whitespace-pre-line text-destructive" role="alert">
            {error}
          </div>
        ) : null}

        {materials.length === 0 ? (
          <p className="text-sm text-muted-foreground">{l.noMaterials}</p>
        ) : (
          <ul className={cn("divide-y rounded-lg border", pending && "opacity-60")}>
            {materials.map((material, index) => (
              <li key={material.id} className="flex items-center gap-3 py-2 pr-1.5 pl-3">
                {material.kind === "file" ? (
                  <FileIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                ) : (
                  <LinkIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                )}
                <div className="min-w-0 flex-1">
                  <a
                    href={material.kind === "file" ? `/materials/${material.id}` : (material.url ?? "#")}
                    target={material.kind === "link" ? "_blank" : undefined}
                    rel={material.kind === "link" ? "noopener noreferrer" : undefined}
                    className="block truncate text-sm font-medium hover:underline"
                  >
                    {material.title}
                  </a>
                  <p className="truncate text-xs text-muted-foreground">
                    {material.kind === "file"
                      ? [material.fileName, material.sizeBytes ? formatBytes(material.sizeBytes) : null]
                          .filter(Boolean)
                          .join(" · ")
                      : hostOf(material.url)}
                  </p>
                </div>
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 shrink-0"
                      disabled={busy}
                      aria-label={`${m.common.moreActions}: ${material.title}`}
                    >
                      <MoreHorizontalIcon />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setDialog({ type: "edit", material })}>
                      <PencilIcon /> {m.common.edit}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => move(index, -1)} disabled={index === 0}>
                      <ArrowUpIcon /> {m.outline.moveUp}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => move(index, 1)} disabled={index === materials.length - 1}>
                      <ArrowDownIcon /> {m.outline.moveDown}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={() => setDialog({ type: "delete", material })}>
                      <Trash2Icon /> {m.common.delete}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
        )}

        {upload ? (
          <div className="grid gap-2" aria-live="polite">
            <p className="truncate text-sm text-muted-foreground">
              {upload.total > 1 ? `${upload.index}/${upload.total} · ` : ""}
              {upload.name} — {format(l.uploading, { percent: upload.percent })}
            </p>
            <ProgressBar done={upload.percent} total={100} label={upload.name} />
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInput}
            type="file"
            multiple
            accept={allowedExtensions.map((ext) => `.${ext}`).join(",")}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              if (files.length > 0) void uploadFiles(files.slice(0, 20));
            }}
          />
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => fileInput.current?.click()}>
            <UploadIcon /> {l.addFile}
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setDialog({ type: "link" })}>
            <PlusIcon /> {l.addLink}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {format(l.allowedTypes, { max: maxUploadMb, types: allowedExtensions.join(", ") })}
        </p>
      </CardContent>

      <MaterialDialog
        key={dialog?.type === "edit" ? dialog.material.id : dialog?.type ?? "none"}
        state={dialog?.type === "link" || dialog?.type === "edit" ? dialog : null}
        lessonId={lessonId}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog?.type === "delete"}
        onOpenChange={(open) => !open && setDialog(null)}
        title={l.deleteMaterialTitle}
        description={dialog?.type === "delete" ? format(l.deleteMaterialText, { name: dialog.material.title }) : ""}
        confirmLabel={m.common.delete}
        destructive
        onConfirm={async () => {
          if (dialog?.type !== "delete") return { ok: true };
          const result = await deleteMaterialAction(dialog.material.id);
          if (result.ok) toast.success(l.toastMaterialDeleted);
          return result;
        }}
      />
    </Card>
  );
}

/** Havola qoʻshish yoki materialni (nomi, havolasi) tahrirlash. */
function MaterialDialog({
  state,
  lessonId,
  onClose,
}: {
  state: { type: "link" } | { type: "edit"; material: Material } | null;
  lessonId: string;
  onClose: () => void;
}) {
  const editing = state?.type === "edit" ? state.material : null;
  const showUrl = !editing || editing.kind === "link";
  const [title, setTitle] = useState(editing?.title ?? "");
  const [url, setUrl] = useState(editing?.url ?? "");
  const [formState, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = editing ? await updateMaterialAction(prev, formData) : await addMaterialLinkAction(prev, formData);
    if (result.ok) {
      toast.success(editing ? m.outline.toastSaved : l.toastMaterialAdded);
      onClose();
    }
    return result;
  }, {});
  const fe = formState.fieldErrors ?? {};

  return (
    <Dialog open={state !== null} onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? l.editMaterial : l.addLink}</DialogTitle>
          {editing?.fileName ? <DialogDescription>{editing.fileName}</DialogDescription> : null}
        </DialogHeader>
        <form action={formAction} className="grid gap-4" noValidate>
          {editing ? (
            <input type="hidden" name="materialId" value={editing.id} />
          ) : (
            <input type="hidden" name="lessonId" value={lessonId} />
          )}
          <FormError message={formState.error} />
          <FormField id="material-title" label={l.linkTitle} error={fe.title}>
            <Input
              id="material-title"
              name="title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={l.linkTitlePlaceholder}
              maxLength={200}
              required
              autoFocus
              autoComplete="off"
              aria-invalid={fe.title ? true : undefined}
            />
          </FormField>
          {showUrl ? (
            <FormField id="material-url" label={l.linkUrl} error={fe.url}>
              <Input
                id="material-url"
                name="url"
                type="url"
                inputMode="url"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://"
                maxLength={2000}
                required
                autoComplete="off"
                aria-invalid={fe.url ? true : undefined}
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
