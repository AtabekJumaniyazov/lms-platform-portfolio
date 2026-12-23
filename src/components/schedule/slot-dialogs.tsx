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
import { NativeSelect } from "@/components/ui/native-select";
import { FormError, PendingLabel } from "@/components/users/user-dialogs";
import type { RoomOption, ScheduleSlot } from "@/lib/data/schedule";
import { deleteSlotAction, saveSlotAction, type FormState } from "@/lib/schedule/actions";
import { timeRange, weekdayName } from "@/lib/schedule/format";
import { format } from "@/lib/utils";
import { m } from "@/i18n";

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

type SlotFormProps = {
  groupId: string;
  rooms: RoomOption[];
  /** Yangi kun uchun "Qaysi sanadan" (bugun). */
  today: string;
  slot?: ScheduleSlot;
  onSaved: () => void;
};

function SlotForm({ groupId, rooms, today, slot, onSaved }: SlotFormProps) {
  const sl = m.schedule.slots;
  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await saveSlotAction(prev, formData);
    if (result.ok) onSaved();
    return result;
  }, {});
  const [values, setValues] = useState({
    weekday: String(slot?.weekday ?? 1),
    startsAt: slot?.startsAt ?? "14:00",
    endsAt: slot?.endsAt ?? "15:30",
    roomId: slot?.roomId ?? "",
    validFrom: slot?.validFrom ?? today,
    validUntil: slot?.validUntil ?? "",
  });
  const fe = state.fieldErrors ?? {};
  const set = (name: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setValues((current) => ({ ...current, [name]: event.target.value }));
  const described = (name: string, hint = false) =>
    fe[name] ? `slot-${name}-error` : hint ? `slot-${name}-hint` : undefined;

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <input type="hidden" name="groupId" value={groupId} />
      {slot ? <input type="hidden" name="slotId" value={slot.id} /> : null}
      <FormError message={state.error} />

      <FormField id="slot-weekday" label={sl.weekday} error={fe.weekday}>
        <NativeSelect
          id="slot-weekday"
          name="weekday"
          value={values.weekday}
          onChange={set("weekday")}
          aria-invalid={fe.weekday ? true : undefined}
          aria-describedby={described("weekday")}
        >
          {WEEKDAYS.map((day) => (
            <option key={day} value={day}>
              {weekdayName(day)}
            </option>
          ))}
        </NativeSelect>
      </FormField>

      <div className="grid grid-cols-2 gap-4">
        <FormField id="slot-startsAt" label={sl.startsAt} error={fe.startsAt}>
          <Input
            id="slot-startsAt"
            name="startsAt"
            type="time"
            step={300}
            value={values.startsAt}
            onChange={set("startsAt")}
            required
            aria-invalid={fe.startsAt ? true : undefined}
            aria-describedby={described("startsAt")}
          />
        </FormField>
        <FormField id="slot-endsAt" label={sl.endsAt} error={fe.endsAt}>
          <Input
            id="slot-endsAt"
            name="endsAt"
            type="time"
            step={300}
            value={values.endsAt}
            onChange={set("endsAt")}
            required
            aria-invalid={fe.endsAt ? true : undefined}
            aria-describedby={described("endsAt")}
          />
        </FormField>
      </div>

      <FormField id="slot-roomId" label={sl.room} error={fe.roomId}>
        <NativeSelect id="slot-roomId" name="roomId" value={values.roomId} onChange={set("roomId")}>
          <option value="">{sl.noRoomOption}</option>
          {rooms.map((room) => (
            <option key={room.id} value={room.id}>
              {room.name}
            </option>
          ))}
        </NativeSelect>
      </FormField>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField id="slot-validFrom" label={sl.validFrom} error={fe.validFrom}>
          <Input
            id="slot-validFrom"
            name="validFrom"
            type="date"
            max="9999-12-31"
            value={values.validFrom}
            onChange={set("validFrom")}
            required
            aria-invalid={fe.validFrom ? true : undefined}
            aria-describedby={described("validFrom")}
          />
        </FormField>
        <FormField id="slot-validUntil" label={sl.validUntil} error={fe.validUntil} hint={sl.validUntilHint}>
          <Input
            id="slot-validUntil"
            name="validUntil"
            type="date"
            max="9999-12-31"
            min={values.validFrom || undefined}
            value={values.validUntil}
            onChange={set("validUntil")}
            aria-invalid={fe.validUntil ? true : undefined}
            aria-describedby={described("validUntil", true)}
          />
        </FormField>
      </div>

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

export function AddSlotButton(props: Omit<SlotFormProps, "slot" | "onSaved">) {
  const sl = m.schedule.slots;
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <PlusIcon /> {sl.add}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{sl.addTitle}</DialogTitle>
          <DialogDescription>{sl.formDescription}</DialogDescription>
        </DialogHeader>
        <SlotForm
          {...props}
          onSaved={() => {
            setOpen(false);
            toast.success(sl.toastSaved);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

export function SlotRowActions(props: Omit<SlotFormProps, "onSaved"> & { slot: ScheduleSlot }) {
  const sl = m.schedule.slots;
  const { slot } = props;
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const label = `${weekdayName(slot.weekday)}, ${timeRange(slot.startsAt, slot.endsAt)}`;
  return (
    <div className="flex shrink-0 gap-1">
      <Button
        variant="ghost"
        size="icon"
        className="size-8"
        onClick={() => setEditing(true)}
        aria-label={`${m.common.edit}: ${label}`}
        title={m.common.edit}
      >
        <PencilIcon />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-8 text-destructive hover:text-destructive"
        onClick={() => setDeleting(true)}
        aria-label={`${m.common.delete}: ${label}`}
        title={m.common.delete}
      >
        <Trash2Icon />
      </Button>

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{sl.editTitle}</DialogTitle>
            <DialogDescription>{sl.formDescription}</DialogDescription>
          </DialogHeader>
          <SlotForm
            {...props}
            onSaved={() => {
              setEditing(false);
              toast.success(sl.toastSaved);
            }}
          />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={sl.deleteTitle}
        description={format(sl.deleteDescription, {
          day: weekdayName(slot.weekday),
          time: timeRange(slot.startsAt, slot.endsAt),
        })}
        confirmLabel={m.common.delete}
        destructive
        onConfirm={async () => {
          const result = await deleteSlotAction(slot.id);
          if (result.ok) toast.success(sl.toastDeleted);
          return result;
        }}
      />
    </div>
  );
}
