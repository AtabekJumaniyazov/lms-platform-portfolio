"use client";

import { useActionState, useState } from "react";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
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
import { FormError, PendingLabel } from "@/components/users/user-dialogs";
import { deleteRoomAction, saveRoomAction, type FormState } from "@/lib/schedule/actions";
import { format } from "@/lib/utils";
import { m } from "@/i18n";

const r = m.rooms;

export type RoomValues = { id: string; name: string; capacity: number | null };

function RoomForm({ room, onSaved }: { room?: RoomValues; onSaved: () => void }) {
  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await saveRoomAction(prev, formData);
    if (result.ok) onSaved();
    return result;
  }, {});
  const [name, setName] = useState(room?.name ?? "");
  const [capacity, setCapacity] = useState(room?.capacity ? String(room.capacity) : "");
  const fe = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      {room ? <input type="hidden" name="roomId" value={room.id} /> : null}
      <FormError message={state.error} />
      <FormField id="room-name" label={r.name} error={fe.name}>
        <Input
          id="room-name"
          name="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={r.namePlaceholder}
          maxLength={60}
          required
          autoFocus
          autoComplete="off"
          aria-invalid={fe.name ? true : undefined}
          aria-describedby={fe.name ? "room-name-error" : undefined}
        />
      </FormField>
      <FormField id="room-capacity" label={`${r.capacity} (${m.common.optional})`} error={fe.capacity} hint={r.capacityHint}>
        <Input
          id="room-capacity"
          name="capacity"
          type="number"
          inputMode="numeric"
          min={1}
          max={1000}
          step={1}
          value={capacity}
          onChange={(event) => setCapacity(event.target.value)}
          className="sm:max-w-40"
          aria-invalid={fe.capacity ? true : undefined}
          aria-describedby={fe.capacity ? "room-capacity-error" : "room-capacity-hint"}
        />
      </FormField>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={pending}>
            {m.common.cancel}
          </Button>
        </DialogClose>
        <Button type="submit" disabled={pending}>
          {room ? (
            <PendingLabel pending={pending} idle={m.common.save} busy={m.common.saving} />
          ) : (
            <PendingLabel pending={pending} idle={m.common.create} busy={m.common.creating} />
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CreateRoomButton() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <PlusIcon /> {r.add}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{r.createTitle}</DialogTitle>
          <DialogDescription>{r.description}</DialogDescription>
        </DialogHeader>
        <RoomForm
          onSaved={() => {
            setOpen(false);
            toast.success(r.toastCreated);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/** Jadvaldagi qator: tahrirlash va oʻchirish. */
export function RoomRowActions({ room }: { room: RoomValues }) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  return (
    <div className="flex justify-end gap-1">
      <Button
        variant="ghost"
        size="icon"
        className="size-8"
        onClick={() => setEditing(true)}
        aria-label={`${m.common.edit}: ${room.name}`}
        title={m.common.edit}
      >
        <PencilIcon />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-8 text-destructive hover:text-destructive"
        onClick={() => setDeleting(true)}
        aria-label={`${m.common.delete}: ${room.name}`}
        title={m.common.delete}
      >
        <Trash2Icon />
      </Button>

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{r.editTitle}</DialogTitle>
            <DialogDescription>{room.name}</DialogDescription>
          </DialogHeader>
          <RoomForm
            room={room}
            onSaved={() => {
              setEditing(false);
              toast.success(r.toastUpdated);
            }}
          />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={r.deleteTitle}
        description={format(r.deleteDescription, { name: room.name })}
        confirmLabel={m.common.delete}
        destructive
        onConfirm={async () => {
          const result = await deleteRoomAction(room.id);
          if (result.ok) toast.success(r.toastDeleted);
          return result;
        }}
      />
    </div>
  );
}
