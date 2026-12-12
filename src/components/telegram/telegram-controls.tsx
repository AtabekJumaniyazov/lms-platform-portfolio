"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ExternalLinkIcon, Link2Icon, RefreshCwIcon, SendIcon, UnlinkIcon, UsersIcon } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { CopyButton } from "@/components/copy-button";
import { FormField } from "@/components/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormError, PendingLabel } from "@/components/users/user-dialogs";
import {
  createTelegramLinkAction,
  deleteTelegramLinkAction,
  sendAnnouncementAction,
  setTelegramMutedAction,
  setupTelegramWebhookAction,
  type FormState,
} from "@/lib/telegram/actions";
import type { TelegramCategory } from "@/lib/telegram/render";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";

const t = m.telegram.web;

// ---------------------------------------------------------------------
// Ulanish havolasi (oʻzi uchun yoki ota-ona uchun)
// ---------------------------------------------------------------------
export function ConnectButton({
  kind,
  studentId,
  label,
  variant = "default",
  size = "default",
}: {
  kind: "self" | "parent";
  studentId?: string;
  label: string;
  variant?: "default" | "outline";
  size?: "default" | "sm";
}) {
  const router = useRouter();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function create() {
    setError(null);
    start(async () => {
      const result = await createTelegramLinkAction(kind, studentId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setUrl(result.url);
      if (kind === "self") window.open(result.url, "_blank", "noopener,noreferrer");
    });
  }

  if (url) {
    return (
      <div className="grid gap-2 rounded-lg border bg-muted/30 p-3">
        <p className="text-sm">{kind === "self" ? t.selfLinkHint : t.parentLinkHint}</p>
        <div className="flex gap-2">
          <Input value={url} readOnly className="font-mono text-xs" aria-label={t.link} onFocus={(e) => e.target.select()} />
          <CopyButton value={url} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm">
            <a href={url} target="_blank" rel="noopener noreferrer">
              <ExternalLinkIcon /> {t.openTelegram}
            </a>
          </Button>
          <Button size="sm" variant="outline" onClick={() => router.refresh()}>
            <RefreshCwIcon /> {t.checkStatus}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="grid gap-2">
      <FormError message={error ?? undefined} />
      <Button variant={variant} size={size} onClick={create} disabled={pending}>
        {kind === "self" ? <SendIcon /> : <Link2Icon />} <PendingLabel pending={pending} idle={label} busy={m.common.processing} />
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------
// Xabar turlari (oʻz ulanishi)
// ---------------------------------------------------------------------
export function MutedToggles({
  linkId,
  categories,
  muted,
}: {
  linkId: string;
  categories: TelegramCategory[];
  muted: TelegramCategory[];
}) {
  const [current, setCurrent] = useState<TelegramCategory[]>(muted);
  const [pending, start] = useTransition();
  function toggle(category: TelegramCategory, enabled: boolean) {
    const next = enabled ? current.filter((c) => c !== category) : [...current, category];
    const previous = current;
    setCurrent(next);
    start(async () => {
      const result = await setTelegramMutedAction(linkId, next);
      if (!result.ok) {
        setCurrent(previous);
        toast.error(result.error);
      }
    });
  }
  return (
    <fieldset className={cn("grid gap-2", pending && "opacity-70")} aria-busy={pending}>
      <legend className="mb-1 text-sm font-medium">{t.categoriesTitle}</legend>
      {categories.map((category) => {
        const enabled = !current.includes(category);
        return (
          <label key={category} className="flex cursor-pointer items-start gap-3 text-sm">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => toggle(category, event.target.checked)}
              className="mt-0.5 size-4 accent-primary"
            />
            <span>
              {m.telegram.categories[category]}
              <span className="block text-xs text-muted-foreground">{t.categoryHints[category]}</span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

// ---------------------------------------------------------------------
// Uzish
// ---------------------------------------------------------------------
export function UnlinkButton({ linkId, name, size = "sm" }: { linkId: string; name: string; size?: "sm" | "icon" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size={size === "icon" ? "icon" : "sm"}
        className={cn("text-destructive hover:text-destructive", size === "icon" && "size-7")}
        onClick={() => setOpen(true)}
        aria-label={`${t.unlink}: ${name}`}
        title={t.unlink}
      >
        <UnlinkIcon /> {size === "icon" ? null : t.unlink}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t.unlinkTitle}
        description={format(t.unlinkText, { name })}
        confirmLabel={t.unlink}
        destructive
        onConfirm={async () => {
          const result = await deleteTelegramLinkAction(linkId);
          if (result.ok) toast.success(t.toastUnlinked);
          return result;
        }}
      />
    </>
  );
}

// ---------------------------------------------------------------------
// Admin: oʻquvchi uchun ota-ona havolasi (dialog)
// ---------------------------------------------------------------------
export function ParentLinkDialog({ studentId, studentName }: { studentId: string; studentName: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <UsersIcon /> {t.parentLink}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t.parentLinkTitle}</DialogTitle>
          <DialogDescription>{format(t.parentLinkFor, { name: studentName })}</DialogDescription>
        </DialogHeader>
        <ConnectButton kind="parent" studentId={studentId} label={t.createParentLink} />
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------
// Admin: eʼlon yuborish
// ---------------------------------------------------------------------
export function AnnouncementForm({ groups }: { groups: { id: string; name: string }[] }) {
  const [body, setBody] = useState("");
  const [scope, setScope] = useState<"all" | "groups">("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [audience, setAudience] = useState<Set<string>>(new Set(["student", "parent"]));
  const [formKey, setFormKey] = useState(0);
  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await sendAnnouncementAction(prev, formData);
    if (result.ok) {
      toast.success(format(t.toastSent, { count: Number(result.message ?? 0) }));
      setBody("");
      setFormKey((k) => k + 1);
    }
    return result;
  }, {});
  const fe = state.fieldErrors ?? {};

  function toggle(set: Set<string>, value: string, update: (s: Set<string>) => void) {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    update(next);
  }

  return (
    <form key={formKey} action={formAction} className="grid gap-4" noValidate>
      <FormError message={state.error} />
      <FormField id="announcement-body" label={t.body} error={fe.body} hint={format(t.bodyHint, { count: body.length })}>
        <Textarea
          id="announcement-body"
          name="body"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder={t.bodyPlaceholder}
          maxLength={3000}
          rows={5}
          aria-invalid={fe.body ? true : undefined}
        />
      </FormField>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">{t.audience}</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {(["student", "parent", "teacher"] as const).map((value) => (
            <label key={value} className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="audience"
                value={value}
                checked={audience.has(value)}
                onChange={() => toggle(audience, value, setAudience)}
                className="size-4 accent-primary"
              />
              {t.audiences[value]}
            </label>
          ))}
        </div>
        {fe.audience ? <p className="text-sm text-destructive">{fe.audience}</p> : null}
      </fieldset>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">{t.scope}</legend>
        <input type="hidden" name="scope" value={scope} />
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {(["all", "groups"] as const).map((value) => (
            <label key={value} className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="radio"
                name="scope-choice"
                checked={scope === value}
                onChange={() => setScope(value)}
                className="size-4 accent-primary"
              />
              {t.scopes[value]}
            </label>
          ))}
        </div>
        {scope === "groups" ? (
          groups.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.noGroups}</p>
          ) : (
            <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto rounded-lg border p-2">
              {groups.map((g) => {
                const checked = selected.has(g.id);
                return (
                  <label
                    key={g.id}
                    className={cn(
                      "inline-flex cursor-pointer items-center rounded-md border px-2 py-1 text-xs transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/50",
                      checked ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted",
                    )}
                  >
                    <input
                      type="checkbox"
                      name="groupIds"
                      value={g.id}
                      checked={checked}
                      onChange={() => toggle(selected, g.id, setSelected)}
                      className="sr-only"
                    />
                    {g.name}
                  </label>
                );
              })}
            </div>
          )
        ) : null}
        {fe.groupIds ? <p className="text-sm text-destructive">{fe.groupIds}</p> : null}
      </fieldset>

      <Button type="submit" disabled={pending} className="justify-self-start">
        <SendIcon /> <PendingLabel pending={pending} idle={t.send} busy={t.sending} />
      </Button>
    </form>
  );
}

// ---------------------------------------------------------------------
// Super admin: webhookni oʻrnatish
// ---------------------------------------------------------------------
export function SetupWebhookButton({ label }: { label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="grid gap-2">
      <FormError message={error ?? undefined} />
      <Button
        variant="outline"
        disabled={pending}
        className="justify-self-start"
        onClick={() =>
          start(async () => {
            setError(null);
            const result = await setupTelegramWebhookAction();
            if (!result.ok) {
              setError(result.error);
              return;
            }
            toast.success(t.toastWebhook);
            router.refresh();
          })
        }
      >
        <RefreshCwIcon /> <PendingLabel pending={pending} idle={label} busy={m.common.processing} />
      </Button>
    </div>
  );
}

export function LinkBadge({ username, name }: { username: string | null; name: string | null }) {
  return <Badge variant="success">{username ? `@${username}` : (name ?? t.connected)}</Badge>;
}
