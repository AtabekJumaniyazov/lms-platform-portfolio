"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import {
  Building2Icon,
  CirclePauseIcon,
  CirclePlayIcon,
  MoreHorizontalIcon,
  PencilIcon,
  ShieldCheckIcon,
  Trash2Icon,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog, type ConfirmResult } from "@/components/confirm-dialog";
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
  createOrganizationAction,
  deleteOrganizationAction,
  setOrganizationStatusAction,
  updateOrganizationAction,
  type OrgFormState,
} from "@/app/(app)/platform/organizations/actions";
import { suggestOrgCode } from "@/lib/users/username-suggest";
import { format } from "@/lib/utils";
import { m } from "@/i18n";
import type { Enums } from "@/types/database";

const o = m.orgs;

type OrgValues = { id: string; name: string; code: string };

function OrgForm({ org, onSaved }: { org?: OrgValues; onSaved: () => void }) {
  const [state, formAction, pending] = useActionState(async (prev: OrgFormState, formData: FormData) => {
    const result = await (org ? updateOrganizationAction : createOrganizationAction)(prev, formData);
    if (result.ok) onSaved();
    return result;
  }, {});
  const [name, setName] = useState(org?.name ?? "");
  const [code, setCode] = useState(org?.code ?? "");
  const [codeEdited, setCodeEdited] = useState(Boolean(org));
  const fe = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      {org ? <input type="hidden" name="organizationId" value={org.id} /> : null}
      <FormError message={state.error} />
      <FormField id="org-name" label={o.name} error={fe.name}>
        <Input
          id="org-name"
          name="name"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (!codeEdited) setCode(suggestOrgCode(event.target.value));
          }}
          placeholder={o.namePlaceholder}
          maxLength={150}
          required
          autoFocus
          autoComplete="off"
          aria-invalid={fe.name ? true : undefined}
        />
      </FormField>
      <FormField id="org-code" label={o.code} error={fe.code} hint={o.codeHint}>
        <Input
          id="org-code"
          name="code"
          value={code}
          onChange={(event) => {
            setCode(event.target.value.toLowerCase());
            setCodeEdited(true);
          }}
          maxLength={20}
          required
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className="font-mono"
          aria-invalid={fe.code ? true : undefined}
          aria-describedby={fe.code ? "org-code-error" : "org-code-hint"}
        />
      </FormField>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={pending}>
            {m.common.cancel}
          </Button>
        </DialogClose>
        <Button type="submit" disabled={pending}>
          {org ? (
            <PendingLabel pending={pending} idle={m.common.save} busy={m.common.saving} />
          ) : (
            <PendingLabel pending={pending} idle={m.common.create} busy={m.common.creating} />
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CreateOrganizationButton() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Building2Icon /> {o.add}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{o.createTitle}</DialogTitle>
          <DialogDescription>{o.createDescription}</DialogDescription>
        </DialogHeader>
        <OrgForm
          onSaved={() => {
            setOpen(false);
            toast.success(o.toastCreated);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

type DialogKind = "edit" | "suspend" | "activate" | "delete";

export function OrganizationRowActions({
  org,
}: {
  org: OrgValues & { status: Enums<"org_status">; totalUsers: number };
}) {
  const [dialog, setDialog] = useState<DialogKind | null>(null);

  const statusChange = (status: Enums<"org_status">) => async (): Promise<ConfirmResult> => {
    const result = await setOrganizationStatusAction(org.id, status);
    if (result.ok) toast.success(o.toastStatus);
    return result;
  };

  const confirmations: Record<Exclude<DialogKind, "edit">, { title: string; text: string; label: string; destructive?: boolean; run: () => Promise<ConfirmResult> }> = {
    suspend: {
      title: o.suspendTitle,
      text: format(o.suspendText, { name: org.name }),
      label: o.suspend,
      destructive: true,
      run: statusChange("suspended"),
    },
    activate: {
      title: o.activate,
      text: format(o.activateText, { name: org.name }),
      label: o.activate,
      run: statusChange("active"),
    },
    delete: {
      title: o.deleteTitle,
      text: format(o.deleteText, { name: org.name }),
      label: m.common.delete,
      destructive: true,
      run: async () => {
        const result = await deleteOrganizationAction(org.id);
        if (result.ok) toast.success(o.toastDeleted);
        return result;
      },
    },
  };
  const confirm = dialog && dialog !== "edit" ? confirmations[dialog] : null;

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-8" aria-label={`${m.common.moreActions}: ${org.name}`}>
            <MoreHorizontalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild>
            <Link href={`/platform/admins?org=${org.id}`}>
              <ShieldCheckIcon /> {o.viewAdmins}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("edit")}>
            <PencilIcon /> {m.common.edit}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {org.status === "active" ? (
            <DropdownMenuItem onSelect={() => setDialog("suspend")}>
              <CirclePauseIcon /> {o.suspend}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => setDialog("activate")}>
              <CirclePlayIcon /> {o.activate}
            </DropdownMenuItem>
          )}
          {org.totalUsers === 0 ? (
            <DropdownMenuItem variant="destructive" onSelect={() => setDialog("delete")}>
              <Trash2Icon /> {m.common.delete}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={dialog === "edit"} onOpenChange={(open) => setDialog(open ? "edit" : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{o.editTitle}</DialogTitle>
            <DialogDescription>{org.name}</DialogDescription>
          </DialogHeader>
          <OrgForm
            org={org}
            onSaved={() => {
              setDialog(null);
              toast.success(o.toastUpdated);
            }}
          />
        </DialogContent>
      </Dialog>

      {confirm ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => (open ? undefined : setDialog(null))}
          title={confirm.title}
          description={confirm.text}
          confirmLabel={confirm.label}
          destructive={confirm.destructive}
          onConfirm={confirm.run}
        />
      ) : null}
    </>
  );
}
