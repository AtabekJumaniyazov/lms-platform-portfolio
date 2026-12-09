"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangleIcon, FileIcon, Loader2Icon, PaperclipIcon, PencilIcon, SendIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { UploadError, uploadToSignedUrl } from "@/components/courses/upload";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/components/users/user-dialogs";
import {
  createSubmissionUploadAction,
  discardSubmissionUploadAction,
  submitAssignmentAction,
} from "@/lib/assignments/actions";
import { MB, fileExtension, formatBytes } from "@/lib/courses/files";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";

const s = m.submission;
const MAX_TEXT = 20_000;

export type SubmissionRules = {
  assignmentId: string;
  allowText: boolean;
  allowFiles: boolean;
  allowedExtensions: string[];
  maxFileSizeMb: number;
  maxFiles: number;
};

export type ExistingFile = { path: string; name: string; size: number };

type FileItem = {
  key: string;
  name: string;
  size: number;
  path: string | null;
  existing: boolean;
  state: "uploading" | "ready" | "error";
  percent: number;
  error?: string;
};

export type SubmissionFormProps = {
  rules: SubmissionRules;
  mode: "new" | "update" | "revision";
  initialText: string;
  initialFiles: ExistingFile[];
  /** Muddat oʻtgan, lekin kechikishga ruxsat bor — javob "kechikkan" boʻladi. */
  late: boolean;
};

let keySeq = 0;
const nextKey = () => `f${(keySeq += 1)}`;

function uploadErrorMessage(error: unknown, maxMb: number): string {
  if (error instanceof UploadError) {
    if (error.kind === "too_large") return format(m.lesson.fileTooLarge, { max: maxMb });
    if (error.kind === "aborted") return s.removeFile;
  }
  return m.lesson.uploadFailed;
}

/**
 * Javob formasi: matn va/yoki fayllar. Fayllar tanlanishi bilan brauzerdan toʻgʻridan-toʻgʻri
 * Storage'ga yuklanadi (foiz koʻrinadi), "Yuborish" bosilganda server ularni tekshirib biriktiradi.
 */
export function SubmissionForm({
  rules,
  mode,
  initialText,
  initialFiles,
  late,
  onCancel,
}: SubmissionFormProps & { onCancel?: () => void }) {
  const router = useRouter();
  const [text, setText] = useState(initialText);
  const [files, setFiles] = useState<FileItem[]>(() =>
    initialFiles.map((f) => ({
      key: nextKey(),
      name: f.name,
      size: f.size,
      path: f.path,
      existing: true,
      state: "ready",
      percent: 100,
    })),
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const controllers = useRef(new Map<string, AbortController>());

  const uploading = files.some((f) => f.state === "uploading");
  const activeCount = files.filter((f) => f.state !== "error").length;

  function update(key: string, patch: Partial<FileItem>) {
    setFiles((list) => list.map((f) => (f.key === key ? { ...f, ...patch } : f)));
  }

  async function addFiles(selected: File[]) {
    setError(null);
    const room = rules.maxFiles - activeCount;
    if (selected.length > room) toast.error(format(s.tooManyFiles, { max: rules.maxFiles }));
    const accepted = selected.slice(0, Math.max(0, room));

    const queue: { key: string; file: File }[] = [];
    const items: FileItem[] = accepted.map((file) => {
      const key = nextKey();
      const ext = fileExtension(file.name);
      let problem: string | undefined;
      if (!ext || !rules.allowedExtensions.includes(ext)) {
        problem = format(m.lesson.extensionNotAllowed, { ext: ext || "?" });
      } else if (file.size > rules.maxFileSizeMb * MB) {
        problem = format(m.lesson.fileTooLarge, { max: rules.maxFileSizeMb });
      } else if (file.size === 0) {
        problem = m.lesson.uploadFailed;
      }
      if (!problem) queue.push({ key, file });
      return {
        key,
        name: file.name,
        size: file.size,
        path: null,
        existing: false,
        state: problem ? "error" : "uploading",
        percent: 0,
        error: problem,
      };
    });
    setFiles((list) => [...list, ...items]);
    if (fileInput.current) fileInput.current.value = "";

    // Ketma-ket yuklash: har bir faylning foizi aniq koʻrinadi
    for (const { key, file } of queue) {
      try {
        const ticket = await createSubmissionUploadAction({
          assignmentId: rules.assignmentId,
          fileName: file.name,
          size: file.size,
          contentType: file.type,
        });
        if (!ticket.ok) {
          update(key, { state: "error", error: ticket.error });
          continue;
        }
        const controller = new AbortController();
        controllers.current.set(key, controller);
        await uploadToSignedUrl(ticket.signedUrl, file, (percent) => update(key, { percent }), controller.signal);
        update(key, { state: "ready", path: ticket.path, percent: 100 });
      } catch (err) {
        if (!(err instanceof UploadError && err.kind === "aborted")) {
          update(key, { state: "error", error: uploadErrorMessage(err, rules.maxFileSizeMb) });
        }
      } finally {
        controllers.current.delete(key);
      }
    }
  }

  function removeFile(item: FileItem) {
    controllers.current.get(item.key)?.abort();
    setFiles((list) => list.filter((f) => f.key !== item.key));
    // Yangi yuklangan (hali yuborilmagan) fayl Storage'dan oʻchiriladi
    if (!item.existing && item.path) void discardSubmissionUploadAction(rules.assignmentId, item.path);
  }

  function submit() {
    setError(null);
    const ready = files.filter((f) => f.state === "ready" && f.path);
    const answer = rules.allowText ? text : "";
    if (answer.trim() === "" && ready.length === 0) {
      setError(s.emptyAnswer);
      return;
    }
    startTransition(async () => {
      const result = await submitAssignmentAction({
        assignmentId: rules.assignmentId,
        text: answer,
        files: ready.map((f) => ({ path: f.path!, name: f.name })),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(mode === "update" ? s.toastUpdated : s.toastSubmitted);
      onCancel?.();
      router.refresh();
    });
  }

  const busy = pending || uploading;
  const typesText = rules.allowedExtensions.map((ext) => `.${ext}`).join(", ");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{mode === "revision" ? s.newAttempt : s.yourAnswer}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <FormError message={error ?? undefined} />

        {rules.allowText ? (
          <div className="grid gap-2">
            <Label htmlFor="submission-text">{s.textLabel}</Label>
            <Textarea
              id="submission-text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={s.textPlaceholder}
              maxLength={MAX_TEXT}
              rows={10}
              className="leading-relaxed"
              disabled={pending}
            />
            <p className="text-right text-xs text-muted-foreground tabular-nums">
              {format(s.textCounter, { count: text.length, max: MAX_TEXT })}
            </p>
          </div>
        ) : null}

        {rules.allowFiles ? (
          <div className="grid gap-2">
            <Label>{s.files}</Label>
            {files.length > 0 ? (
              <ul className="divide-y rounded-lg border">
                {files.map((item) => (
                  <li key={item.key} className="flex items-center gap-3 py-2 pr-1.5 pl-3">
                    {item.state === "uploading" ? (
                      <Loader2Icon className="size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />
                    ) : item.state === "error" ? (
                      <AlertTriangleIcon className="size-4 shrink-0 text-destructive" aria-hidden />
                    ) : (
                      <FileIcon className="size-4 shrink-0 text-primary" aria-hidden />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{item.name}</p>
                      <p className={cn("truncate text-xs", item.state === "error" ? "text-destructive" : "text-muted-foreground")}>
                        {item.state === "error"
                          ? item.error
                          : item.state === "uploading"
                            ? format(m.lesson.uploading, { percent: item.percent })
                            : formatBytes(item.size)}
                      </p>
                      {item.state === "uploading" ? (
                        <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                          <div className="h-full bg-primary transition-[width]" style={{ width: `${item.percent}%` }} />
                        </div>
                      ) : null}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7 shrink-0"
                      onClick={() => removeFile(item)}
                      disabled={pending}
                      aria-label={`${s.removeFile}: ${item.name}`}
                    >
                      <XIcon />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
            <input
              ref={fileInput}
              type="file"
              multiple
              accept={rules.allowedExtensions.map((ext) => `.${ext}`).join(",")}
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(event) => {
                const selected = Array.from(event.target.files ?? []);
                if (selected.length > 0) void addFiles(selected);
              }}
            />
            <div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pending || activeCount >= rules.maxFiles}
                onClick={() => fileInput.current?.click()}
              >
                <PaperclipIcon /> {s.addFiles}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              {format(s.answerFiles, { types: typesText, size: rules.maxFileSizeMb, count: rules.maxFiles })}
            </p>
          </div>
        ) : null}

        {late ? (
          <p className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-sm text-warning">
            <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden /> {s.lateWarning}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2">
          {uploading ? <span className="mr-auto text-xs text-muted-foreground">{s.waitUploads}</span> : null}
          {onCancel ? (
            <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
              {s.cancelEdit}
            </Button>
          ) : null}
          <Button type="button" onClick={submit} disabled={busy}>
            {pending ? <Loader2Icon className="animate-spin" /> : <SendIcon />}
            {pending ? s.submitting : mode === "update" ? s.update : mode === "revision" ? s.resubmit : s.submit}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/** Tekshirilmagan javob: koʻrinish + "Javobni tahrirlash" (muddat ichida yoki kechikishga ruxsat boʻlsa). */
export function EditableSubmission({ view, form }: { view: React.ReactNode; form: SubmissionFormProps }) {
  const [editing, setEditing] = useState(false);
  if (editing) return <SubmissionForm {...form} onCancel={() => setEditing(false)} />;
  return (
    <div className="space-y-3">
      {view}
      <Button variant="outline" onClick={() => setEditing(true)}>
        <PencilIcon /> {s.editAnswer}
      </Button>
    </div>
  );
}
