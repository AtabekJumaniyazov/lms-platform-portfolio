"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarOffIcon, CalendarPlusIcon, MoveRightIcon, RotateCcwIcon, Trash2Icon, XCircleIcon } from "lucide-react";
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
import type { RoomOption } from "@/lib/data/schedule";
import {
  addSessionAction,
  cancelDayAction,
  cancelSessionAction,
  deleteSessionAction,
  moveSessionAction,
  restoreSessionAction,
  type DayOffState,
  type FormState,
} from "@/lib/schedule/actions";
import { format } from "@/lib/utils";
import { m } from "@/i18n";

// Mashgʻulotlarni boshqarish (faqat admin): qoʻshimcha mashgʻulot, koʻchirish,
// bekor qilish/tiklash, oʻchirish va dam olish kuni. Toʻqnashuvni baza tekshiradi.

type TimeValues = { date: string; startsAt: string; endsAt: string; roomId: string };

function SessionTimeFields({
  idPrefix,
  values,
  onChange,
  rooms,
  errors,
  dateLocked = false,
}: {
  idPrefix: string;
  values: TimeValues;
  onChange: (values: TimeValues) => void;
  rooms: RoomOption[];
  errors: Record<string, string>;
  dateLocked?: boolean;
}) {
  const s = m.schedule;
  const set = (name: keyof TimeValues) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange({ ...values, [name]: event.target.value });
  const id = (name: string) => `${idPrefix}-${name}`;
  const invalid = (name: string) => (errors[name] ? true : undefined);
  const described = (name: string) => (errors[name] ? `${id(name)}-error` : undefined);

  return (
    <>
      <FormField id={id("date")} label={s.session.date} error={errors.date} hint={dateLocked ? s.session.moveLockedDate : undefined}>
        <Input
          id={id("date")}
          name="date"
          type="date"
          max="9999-12-31"
          value={values.date}
          onChange={set("date")}
          readOnly={dateLocked}
          required
          aria-invalid={invalid("date")}
          aria-describedby={errors.date ? `${id("date")}-error` : dateLocked ? `${id("date")}-hint` : undefined}
        />
      </FormField>
      <div className="grid grid-cols-2 gap-4">
        <FormField id={id("startsAt")} label={s.slots.startsAt} error={errors.startsAt}>
          <Input
            id={id("startsAt")}
            name="startsAt"
            type="time"
            step={300}
            value={values.startsAt}
            onChange={set("startsAt")}
            required
            aria-invalid={invalid("startsAt")}
            aria-describedby={described("startsAt")}
          />
        </FormField>
        <FormField id={id("endsAt")} label={s.slots.endsAt} error={errors.endsAt}>
          <Input
            id={id("endsAt")}
            name="endsAt"
            type="time"
            step={300}
            value={values.endsAt}
            onChange={set("endsAt")}
            required
            aria-invalid={invalid("endsAt")}
            aria-describedby={described("endsAt")}
          />
        </FormField>
      </div>
      <FormField id={id("roomId")} label={s.slots.room}>
        <NativeSelect id={id("roomId")} name="roomId" value={values.roomId} onChange={set("roomId")}>
          <option value="">{s.slots.noRoomOption}</option>
          {rooms.map((room) => (
            <option key={room.id} value={room.id}>
              {room.name}
            </option>
          ))}
        </NativeSelect>
      </FormField>
    </>
  );
}

function FormButtons({ pending, idle }: { pending: boolean; idle: string }) {
  return (
    <DialogFooter>
      <DialogClose asChild>
        <Button type="button" variant="outline" disabled={pending}>
          {m.common.cancel}
        </Button>
      </DialogClose>
      <Button type="submit" disabled={pending}>
        <PendingLabel pending={pending} idle={idle} busy={m.common.saving} />
      </Button>
    </DialogFooter>
  );
}

// ---------------------------------------------------------------------
// Qoʻshimcha mashgʻulot
// ---------------------------------------------------------------------

function AddSessionForm({
  groups,
  rooms,
  today,
  defaultGroupId,
  onSaved,
}: {
  groups: { id: string; name: string }[];
  rooms: RoomOption[];
  today: string;
  defaultGroupId?: string;
  onSaved: (id: string) => void;
}) {
  const s = m.schedule;
  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await addSessionAction(prev, formData);
    if (result.ok && result.id) onSaved(result.id);
    return result;
  }, {});
  const [groupId, setGroupId] = useState(defaultGroupId ?? groups[0]?.id ?? "");
  const [values, setValues] = useState<TimeValues>({ date: today, startsAt: "14:00", endsAt: "15:30", roomId: "" });

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <FormError message={state.error} />
      {defaultGroupId ? (
        <input type="hidden" name="groupId" value={groupId} />
      ) : (
        <FormField id="extra-groupId" label={s.session.group}>
          <NativeSelect id="extra-groupId" name="groupId" value={groupId} onChange={(event) => setGroupId(event.target.value)}>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      )}
      <SessionTimeFields idPrefix="extra" values={values} onChange={setValues} rooms={rooms} errors={state.fieldErrors ?? {}} />
      <FormButtons pending={pending} idle={m.common.create} />
    </form>
  );
}

export function AddSessionButton({
  groups,
  rooms,
  today,
  defaultGroupId,
  variant = "outline",
  size = "default",
}: {
  groups: { id: string; name: string }[];
  rooms: RoomOption[];
  today: string;
  defaultGroupId?: string;
  variant?: "outline" | "default";
  size?: "default" | "sm";
}) {
  const s = m.schedule;
  const [open, setOpen] = useState(false);
  const router = useRouter();
  if (groups.length === 0) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant} size={size}>
          <CalendarPlusIcon /> {s.addSession}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{s.session.extraTitle}</DialogTitle>
          <DialogDescription>{s.session.extraDescription}</DialogDescription>
        </DialogHeader>
        <AddSessionForm
          groups={groups}
          rooms={rooms}
          today={today}
          defaultGroupId={defaultGroupId}
          onSaved={(id) => {
            setOpen(false);
            toast.success(s.session.toastAdded);
            router.push(`/admin/sessions/${id}`);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------
// Dam olish kuni
// ---------------------------------------------------------------------

function DayOffForm({ today, onDone }: { today: string; onDone: () => void }) {
  const d = m.schedule.dayOffDialog;
  const [state, formAction, pending] = useActionState(async (prev: DayOffState, formData: FormData) => {
    const result = await cancelDayAction(prev, formData);
    if (result.ok) {
      const cancelled = result.cancelled ?? 0;
      const skipped = result.skipped ?? 0;
      const message = format(d.result, { count: cancelled });
      if (skipped > 0) toast.warning(message, { description: format(d.skipped, { count: skipped }) });
      else if (cancelled > 0) toast.success(message);
      else toast.info(message);
      onDone();
    }
    return result;
  }, {});
  const [date, setDate] = useState(today);
  const [reason, setReason] = useState("");
  const fe = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <FormError message={state.error} />
      <FormField id="dayoff-date" label={d.date} error={fe.date}>
        <Input
          id="dayoff-date"
          name="date"
          type="date"
          max="9999-12-31"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          required
          aria-invalid={fe.date ? true : undefined}
          aria-describedby={fe.date ? "dayoff-date-error" : undefined}
        />
      </FormField>
      <FormField id="dayoff-reason" label={`${d.reason} (${m.common.optional})`} error={fe.reason}>
        <Input
          id="dayoff-reason"
          name="reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={d.reasonPlaceholder}
          maxLength={200}
          autoComplete="off"
          aria-invalid={fe.reason ? true : undefined}
          aria-describedby={fe.reason ? "dayoff-reason-error" : undefined}
        />
      </FormField>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={pending}>
            {m.common.cancel}
          </Button>
        </DialogClose>
        <Button type="submit" variant="destructive" disabled={pending}>
          <PendingLabel pending={pending} idle={d.submit} busy={m.common.processing} />
        </Button>
      </DialogFooter>
    </form>
  );
}

export function DayOffButton({ today }: { today: string }) {
  const d = m.schedule.dayOffDialog;
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <CalendarOffIcon /> {m.schedule.dayOff}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{d.title}</DialogTitle>
          <DialogDescription>{d.description}</DialogDescription>
        </DialogHeader>
        <DayOffForm today={today} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------
// Bitta mashgʻulot: koʻchirish, bekor qilish, tiklash, oʻchirish
// ---------------------------------------------------------------------

export type SessionActionTarget = {
  id: string;
  /** "Python-1 — 12.12.2026 14:00" */
  title: string;
  date: string;
  startsAt: string;
  endsAt: string;
  roomId: string | null;
  status: "scheduled" | "cancelled";
  isExtra: boolean;
  /** Davomat belgilangan — sana oʻzgarmaydi, bekor qilinmaydi va oʻchirilmaydi. */
  hasMarks: boolean;
};

function MoveForm({ session, rooms, onSaved }: { session: SessionActionTarget; rooms: RoomOption[]; onSaved: () => void }) {
  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await moveSessionAction(prev, formData);
    if (result.ok) onSaved();
    return result;
  }, {});
  const [values, setValues] = useState<TimeValues>({
    date: session.date,
    startsAt: session.startsAt,
    endsAt: session.endsAt,
    roomId: session.roomId ?? "",
  });
  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <input type="hidden" name="sessionId" value={session.id} />
      <FormError message={state.error} />
      <SessionTimeFields
        idPrefix="move"
        values={values}
        onChange={setValues}
        rooms={rooms}
        errors={state.fieldErrors ?? {}}
        dateLocked={session.hasMarks}
      />
      <FormButtons pending={pending} idle={m.common.save} />
    </form>
  );
}

function CancelForm({ session, onSaved }: { session: SessionActionTarget; onSaved: () => void }) {
  const s = m.schedule.session;
  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await cancelSessionAction(prev, formData);
    if (result.ok) onSaved();
    return result;
  }, {});
  const [reason, setReason] = useState("");
  const fe = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <input type="hidden" name="sessionId" value={session.id} />
      <FormError message={state.error} />
      <FormField id="cancel-reason" label={`${s.reason} (${m.common.optional})`} error={fe.reason}>
        <Input
          id="cancel-reason"
          name="reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={s.reasonPlaceholder}
          maxLength={200}
          autoFocus
          autoComplete="off"
          aria-invalid={fe.reason ? true : undefined}
          aria-describedby={fe.reason ? "cancel-reason-error" : undefined}
        />
      </FormField>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={pending}>
            {m.common.cancel}
          </Button>
        </DialogClose>
        <Button type="submit" variant="destructive" disabled={pending}>
          <PendingLabel pending={pending} idle={s.cancel} busy={m.common.processing} />
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Admin: mashgʻulot sahifasi sarlavhasidagi amallar. */
export function SessionAdminActions({
  session,
  rooms,
  backHref,
}: {
  session: SessionActionTarget;
  rooms: RoomOption[];
  /** Oʻchirilgandan keyin qaytiladigan sahifa. */
  backHref: string;
}) {
  const s = m.schedule.session;
  const router = useRouter();
  const [dialog, setDialog] = useState<"move" | "cancel" | "restore" | "delete" | null>(null);
  const close = (open: boolean) => {
    if (!open) setDialog(null);
  };
  const scheduled = session.status === "scheduled";

  return (
    <>
      {scheduled ? (
        <Button variant="outline" onClick={() => setDialog("move")}>
          <MoveRightIcon /> {s.move}
        </Button>
      ) : null}
      {scheduled && !session.hasMarks ? (
        <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setDialog("cancel")}>
          <XCircleIcon /> {s.cancel}
        </Button>
      ) : null}
      {!scheduled ? (
        <Button variant="outline" onClick={() => setDialog("restore")}>
          <RotateCcwIcon /> {s.restore}
        </Button>
      ) : null}
      {session.isExtra && !session.hasMarks ? (
        <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setDialog("delete")}>
          <Trash2Icon /> {s.delete}
        </Button>
      ) : null}

      <Dialog open={dialog === "move"} onOpenChange={close}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{s.moveTitle}</DialogTitle>
            <DialogDescription>{s.moveDescription}</DialogDescription>
          </DialogHeader>
          <MoveForm
            session={session}
            rooms={rooms}
            onSaved={() => {
              setDialog(null);
              toast.success(s.toastMoved);
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "cancel"} onOpenChange={close}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{s.cancelTitle}</DialogTitle>
            <DialogDescription>{format(s.cancelDescription, { title: session.title })}</DialogDescription>
          </DialogHeader>
          <CancelForm
            session={session}
            onSaved={() => {
              setDialog(null);
              toast.success(s.toastCancelled);
            }}
          />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={dialog === "restore"}
        onOpenChange={close}
        title={s.restoreTitle}
        description={format(s.restoreDescription, { title: session.title })}
        confirmLabel={s.restore}
        onConfirm={async () => {
          const result = await restoreSessionAction(session.id);
          if (result.ok) toast.success(s.toastRestored);
          return result;
        }}
      />

      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={close}
        title={s.deleteTitle}
        description={format(s.deleteDescription, { title: session.title })}
        confirmLabel={s.delete}
        destructive
        onConfirm={async () => {
          const result = await deleteSessionAction(session.id);
          if (result.ok) {
            toast.success(s.toastDeleted);
            router.push(backHref);
          }
          return result;
        }}
      />
    </>
  );
}
