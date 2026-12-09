"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EyeIcon, EyeOffIcon, Loader2Icon, PencilLineIcon, SaveIcon, Trash2Icon, UploadIcon, VideoIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormError, PendingLabel } from "@/components/users/user-dialogs";
import {
  attachVideoAction,
  createUploadAction,
  deleteOutlineItemAction,
  removeVideoAction,
  saveLessonContentAction,
  setLessonPublishedAction,
  setYoutubeVideoAction,
  type FormState,
} from "@/lib/courses/actions";
import { MB, VIDEO_EXTENSIONS, fileExtension } from "@/lib/courses/files";
import { parseYouTubeId } from "@/lib/courses/youtube";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { ProgressBar } from "./course-badges";
import { Markdown } from "./markdown";
import { UploadError, uploadToSignedUrl } from "./upload";

const l = m.lesson;

/** Dars nomi va matni (Markdown) — "Yozish" / "Koʻrinishi" rejimlari bilan. */
export function LessonContentForm({ lesson }: { lesson: { id: string; title: string; body: string | null } }) {
  const [title, setTitle] = useState(lesson.title);
  const [body, setBody] = useState(lesson.body ?? "");
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await saveLessonContentAction(prev, formData);
    if (result.ok) toast.success(l.toastSaved);
    return result;
  }, {});
  const fe = state.fieldErrors ?? {};

  return (
    <Card>
      <CardHeader>
        <CardTitle>{l.content}</CardTitle>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="grid gap-4" noValidate>
          <input type="hidden" name="lessonId" value={lesson.id} />
          <FormError message={state.error} />
          <FormField id="lesson-title" label={l.title} error={fe.title}>
            <Input
              id="lesson-title"
              name="title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={200}
              required
              autoComplete="off"
              aria-invalid={fe.title ? true : undefined}
            />
          </FormField>

          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="lesson-body" className="text-sm font-medium">
                {l.body}
              </label>
              <div className="flex rounded-md border p-0.5" role="tablist" aria-label={l.body}>
                {(["write", "preview"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={tab === value}
                    onClick={() => setTab(value)}
                    className={cn(
                      "flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors",
                      tab === value ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {value === "write" ? <PencilLineIcon className="size-3.5" /> : <EyeIcon className="size-3.5" />}
                    {value === "write" ? l.write : l.preview}
                  </button>
                ))}
              </div>
            </div>
            {/* Matn maydoni koʻrinish rejimida ham formada qoladi — saqlanganda yuboriladi */}
            <Textarea
              id="lesson-body"
              name="body"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder={l.bodyPlaceholder}
              rows={18}
              maxLength={100_000}
              className={cn("font-mono text-sm leading-relaxed", tab === "preview" && "hidden")}
              aria-invalid={fe.body ? true : undefined}
              aria-describedby="lesson-body-hint"
            />
            {tab === "preview" ? (
              <div className="min-h-[18rem] rounded-md border px-4 py-3">
                {body.trim() ? <Markdown>{body}</Markdown> : <p className="text-sm text-muted-foreground">{l.previewEmpty}</p>}
              </div>
            ) : null}
            {fe.body ? (
              <p className="text-sm text-destructive">{fe.body}</p>
            ) : (
              <p id="lesson-body-hint" className="text-xs text-muted-foreground">
                {l.bodyHint}
              </p>
            )}
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2Icon className="animate-spin" /> : <SaveIcon />}
              {pending ? m.common.saving : m.common.save}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function LessonPublishButton({ lessonId, published }: { lessonId: string; published: boolean }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant={published ? "outline" : "default"}
      disabled={pending}
      title={l.publishHint}
      onClick={() =>
        startTransition(async () => {
          const result = await setLessonPublishedAction(lessonId, !published);
          if (!result.ok) toast.error(result.error);
          else toast.success(published ? l.toastUnpublished : l.toastPublished);
        })
      }
    >
      {pending ? <Loader2Icon className="animate-spin" /> : published ? <EyeOffIcon /> : <EyeIcon />}
      {published ? l.unpublish : l.publish}
    </Button>
  );
}

export function DeleteLessonButton({ lessonId, title, coursePath }: { lessonId: string; title: string; coursePath: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <>
      <Button
        variant="outline"
        className="text-destructive hover:text-destructive"
        onClick={() => setOpen(true)}
        aria-label={m.outline.deleteLessonTitle}
        title={m.outline.deleteLessonTitle}
      >
        <Trash2Icon />
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={m.outline.deleteLessonTitle}
        description={format(m.outline.deleteLessonText, { name: title })}
        confirmLabel={m.common.delete}
        destructive
        onConfirm={async () => {
          const result = await deleteOutlineItemAction("lesson", lessonId, { revalidate: false });
          if (result.ok) {
            toast.success(m.outline.toastDeleted);
            router.push(coursePath);
          }
          return result;
        }}
      />
    </>
  );
}

function uploadErrorMessage(error: unknown, maxMb: number): string {
  if (error instanceof UploadError) {
    if (error.kind === "too_large") return format(l.fileTooLarge, { max: maxMb });
    if (error.kind === "type") return l.videoTypeInvalid;
  }
  return l.uploadFailed;
}

/**
 * Dars videosi: YouTube havolasi yoki MP4/WebM fayl. Fayl brauzerdan toʻgʻridan-toʻgʻri
 * Storage'ga yuklanadi (serverdan olingan imzolangan havola bilan), keyin darsga biriktiriladi.
 */
export function LessonVideoEditor({
  lessonId,
  provider,
  youtubeId,
  videoUrl,
  maxVideoMb,
}: {
  lessonId: string;
  provider: "none" | "youtube" | "upload";
  youtubeId: string | null;
  videoUrl: string | null;
  maxVideoMb: number;
}) {
  const [mode, setMode] = useState<"youtube" | "upload">(provider === "upload" ? "upload" : "youtube");
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [pending, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = pending || progress !== null;

  function saveYoutube() {
    setError(null);
    if (!parseYouTubeId(url)) {
      setError(l.youtubeInvalid);
      return;
    }
    startTransition(async () => {
      const result = await setYoutubeVideoAction(lessonId, url);
      if (!result.ok) setError(result.error);
      else {
        setUrl("");
        toast.success(l.toastVideoSaved);
      }
    });
  }

  async function upload(file: File) {
    setError(null);
    const ext = fileExtension(file.name);
    if (!(VIDEO_EXTENSIONS as readonly string[]).includes(ext)) {
      setError(l.videoTypeInvalid);
      return;
    }
    if (file.size > maxVideoMb * MB) {
      setError(format(l.fileTooLarge, { max: maxVideoMb }));
      return;
    }
    // Brauzer turini aniqlamagan boʻlsa ham bucket talab qiladigan MIME tur yuboriladi
    const type = ext === "webm" ? "video/webm" : "video/mp4";
    const typed = file.type === type ? file : new File([file], file.name, { type });

    setProgress(0);
    try {
      const ticket = await createUploadAction({
        lessonId,
        purpose: "video",
        fileName: file.name,
        size: file.size,
        contentType: type,
      });
      if (!ticket.ok) {
        setError(ticket.error);
        return;
      }
      await uploadToSignedUrl(ticket.signedUrl, typed, setProgress);
      const result = await attachVideoAction(lessonId, ticket.path);
      if (!result.ok) setError(result.error);
      else toast.success(l.toastVideoSaved);
    } catch (err) {
      setError(uploadErrorMessage(err, maxVideoMb));
    } finally {
      setProgress(null);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2">
            <VideoIcon className="size-4 text-muted-foreground" aria-hidden /> {l.video}
          </CardTitle>
          {provider === "none" ? <CardDescription>{l.videoNone}</CardDescription> : null}
        </div>
        {provider !== "none" ? (
          <Button
            variant="ghost"
            size="sm"
            className="-mr-2 text-muted-foreground hover:text-destructive"
            disabled={busy}
            onClick={() => setConfirmRemove(true)}
          >
            <XIcon /> {l.removeVideo}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="grid gap-4">
        {provider === "youtube" && youtubeId ? (
          <div className="aspect-video overflow-hidden rounded-lg border bg-black">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0`}
              title={l.video}
              className="size-full"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          </div>
        ) : null}
        {provider === "upload" ? (
          videoUrl ? (
            <video src={videoUrl} controls preload="metadata" className="aspect-video w-full rounded-lg border bg-black" />
          ) : (
            <p className="text-sm text-destructive">{l.videoUnavailable}</p>
          )
        ) : null}

        <div className="flex rounded-md border p-0.5" role="tablist" aria-label={l.video}>
          {(["youtube", "upload"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              disabled={busy}
              onClick={() => {
                setMode(value);
                setError(null);
              }}
              className={cn(
                "flex-1 rounded px-2.5 py-1.5 text-xs font-medium transition-colors",
                mode === value ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {value === "youtube" ? l.youtube : l.upload}
            </button>
          ))}
        </div>

        <FormError message={error ?? undefined} />

        {mode === "youtube" ? (
          <form
            className="grid gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              saveYoutube();
            }}
          >
            <FormField id="youtube-url" label={l.youtubeUrl} hint={l.youtubeHint}>
              <Input
                id="youtube-url"
                type="url"
                inputMode="url"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder={l.youtubePlaceholder}
                autoComplete="off"
                disabled={busy}
              />
            </FormField>
            <Button type="submit" variant="secondary" disabled={busy || url.trim() === ""}>
              <PendingLabel pending={pending} idle={m.common.save} busy={m.common.saving} />
            </Button>
          </form>
        ) : (
          <div className="grid gap-2">
            <input
              ref={fileInput}
              type="file"
              accept="video/mp4,video/webm,.mp4,.webm"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void upload(file);
              }}
            />
            {progress !== null ? (
              <div className="grid gap-2" aria-live="polite">
                <p className="text-sm text-muted-foreground">{format(l.uploading, { percent: progress })}</p>
                <ProgressBar done={progress} total={100} label={l.video} />
              </div>
            ) : (
              <Button type="button" variant="secondary" disabled={busy} onClick={() => fileInput.current?.click()}>
                <UploadIcon /> {l.chooseVideo}
              </Button>
            )}
            <p className="text-xs text-muted-foreground">{format(l.uploadHint, { max: maxVideoMb })}</p>
          </div>
        )}
      </CardContent>

      <ConfirmDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        title={l.removeVideoTitle}
        description={l.removeVideoText}
        confirmLabel={l.removeVideo}
        destructive
        onConfirm={async () => {
          const result = await removeVideoAction(lessonId);
          if (result.ok) toast.success(l.toastVideoRemoved);
          return result;
        }}
      />
    </Card>
  );
}
