"use client";

import { useState } from "react";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  BanIcon,
  CircleCheckIcon,
  KeyRoundIcon,
  MoreHorizontalIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog, type ConfirmResult } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { deleteUserAction, resetPasswordAction, setUserStatusAction } from "@/lib/users/actions";
import type { Credentials } from "@/lib/users/types";
import { format } from "@/lib/utils";
import { m } from "@/i18n";
import type { Enums } from "@/types/database";
import { CredentialsDialog } from "./credentials-dialog";
import { EditUserDialog } from "./user-dialogs";

const u = m.users;

export type ManagedUser = {
  id: string;
  fullName: string;
  username: string;
  status: Enums<"user_status">;
  lastLoginAt: string | null;
};

type DialogKind = "edit" | "reset" | "block" | "activate" | "archive" | "delete";

export function UserRowActions({ user }: { user: ManagedUser }) {
  const [dialog, setDialog] = useState<DialogKind | null>(null);
  const [credentials, setCredentials] = useState<Credentials[] | null>(null);
  const name = user.fullName;

  const statusChange = (status: Enums<"user_status">) => async (): Promise<ConfirmResult> => {
    const result = await setUserStatusAction(user.id, status);
    if (result.ok) toast.success(u.toastStatus);
    return result;
  };

  const confirmations: Record<
    Exclude<DialogKind, "edit">,
    { title: string; text: string; label: string; destructive?: boolean; run: () => Promise<ConfirmResult> }
  > = {
    reset: {
      title: u.resetTitle,
      text: format(u.resetText, { name }),
      label: u.resetPassword,
      run: async () => {
        const result = await resetPasswordAction(user.id);
        if (result.ok && result.credentials) {
          setCredentials([result.credentials]);
          toast.success(u.toastReset);
        }
        return result;
      },
    },
    block: { title: u.blockTitle, text: format(u.blockText, { name }), label: u.block, destructive: true, run: statusChange("blocked") },
    activate: {
      title: user.status === "archived" ? u.restore : u.unblock,
      text: format(u.activateText, { name }),
      label: user.status === "archived" ? u.restore : u.unblock,
      run: statusChange("active"),
    },
    archive: { title: u.archiveTitle, text: format(u.archiveText, { name }), label: u.archive, destructive: true, run: statusChange("archived") },
    delete: {
      title: u.deleteTitle,
      text: format(u.deleteText, { name }),
      label: m.common.delete,
      destructive: true,
      run: async () => {
        const result = await deleteUserAction(user.id);
        if (result.ok) toast.success(u.toastDeleted);
        return result;
      },
    },
  };
  const confirm = dialog && dialog !== "edit" ? confirmations[dialog] : null;

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-8" aria-label={`${m.common.moreActions}: ${name}`}>
            <MoreHorizontalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel className="max-w-56 truncate text-xs text-muted-foreground">{user.username}</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => setDialog("edit")}>
            <PencilIcon /> {m.common.edit}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("reset")} disabled={user.status !== "active"}>
            <KeyRoundIcon /> {u.resetPassword}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {user.status === "active" ? (
            <DropdownMenuItem onSelect={() => setDialog("block")}>
              <BanIcon /> {u.block}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => setDialog("activate")}>
              {user.status === "archived" ? <ArchiveRestoreIcon /> : <CircleCheckIcon />}
              {user.status === "archived" ? u.restore : u.unblock}
            </DropdownMenuItem>
          )}
          {user.status !== "archived" ? (
            <DropdownMenuItem onSelect={() => setDialog("archive")}>
              <ArchiveIcon /> {u.archive}
            </DropdownMenuItem>
          ) : null}
          {user.lastLoginAt === null ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setDialog("delete")}>
                <Trash2Icon /> {m.common.delete}
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <EditUserDialog user={user} open={dialog === "edit"} onOpenChange={(open) => setDialog(open ? "edit" : null)} />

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

      <CredentialsDialog
        credentials={credentials}
        description={u.credentialsReset}
        onClose={() => setCredentials(null)}
      />
    </>
  );
}
