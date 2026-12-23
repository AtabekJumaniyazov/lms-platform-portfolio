"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BadgePercentIcon, BanknoteIcon, PencilIcon, PlusIcon, XCircleIcon } from "lucide-react";
import { toast } from "sonner";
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
import type { PayerGroup } from "@/lib/data/payments";
import {
  recordPaymentAction,
  removeAdjustmentAction,
  setAdjustmentAction,
  setDiscountAction,
  setGroupFeeAction,
  voidPaymentAction,
  type FormState,
} from "@/lib/payments/actions";
import { PAYMENT_METHODS, formatMoney, formatNumber, parseMoney } from "@/lib/payments/money";
import { addMonths } from "@/lib/schedule/dates";
import { formatMonth } from "@/lib/schedule/format";
import { format } from "@/lib/utils";
import { m } from "@/i18n";

// Toʻlovlar bilan ishlash oynalari (faqat admin). Summa va ruxsatni baza tekshiradi.

const p = m.payments;

/** Summa maydoni: yozish paytida raqamlar guruhlanadi (1 250 000). */
function MoneyInput({
  id,
  name,
  value,
  onChange,
  error,
  autoFocus,
}: {
  id: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  autoFocus?: boolean;
}) {
  return (
    <Input
      id={id}
      name={name}
      value={value}
      inputMode="numeric"
      autoComplete="off"
      autoFocus={autoFocus}
      maxLength={15}
      className="tabular-nums sm:max-w-56"
      onChange={(event) => {
        const parsed = parseMoney(event.target.value);
        onChange(parsed === null ? event.target.value.replace(/[^\d\s]/g, "") : formatNumber(parsed));
      }}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${id}-error` : undefined}
    />
  );
}

/** Joriy va keyingi 12 oy (narx va chegirma faqat oldinga qoʻyiladi). */
function MonthSelect({ id, name, value, onChange, from }: { id: string; name: string; value: string; onChange: (v: string) => void; from: string }) {
  return (
    <NativeSelect id={id} name={name} value={value} onChange={(event) => onChange(event.target.value)} wrapperClassName="sm:max-w-56">
      {Array.from({ length: 13 }, (_, i) => addMonths(from, i)).map((month) => (
        <option key={month} value={month}>
          {formatMonth(month)}
        </option>
      ))}
    </NativeSelect>
  );
}

function Footer({ pending, idle, destructive = false }: { pending: boolean; idle: string; destructive?: boolean }) {
  return (
    <DialogFooter>
      <DialogClose asChild>
        <Button type="button" variant="outline" disabled={pending}>
          {m.common.cancel}
        </Button>
      </DialogClose>
      <Button type="submit" variant={destructive ? "destructive" : "default"} disabled={pending}>
        <PendingLabel pending={pending} idle={idle} busy={m.common.saving} />
      </Button>
    </DialogFooter>
  );
}

// ---------------------------------------------------------------------
// Toʻlov qabul qilish
// ---------------------------------------------------------------------
function RecordPaymentForm({
  groups,
  today,
  defaultGroupId,
  defaultStudentId,
  defaultAmount,
  onSaved,
}: {
  groups: PayerGroup[];
  today: string;
  defaultGroupId?: string;
  defaultStudentId?: string;
  defaultAmount?: number;
  onSaved: (state: FormState) => void;
}) {
  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await recordPaymentAction(prev, formData);
    if (result.ok) onSaved(result);
    return result;
  }, {});
  const [groupId, setGroupId] = useState(defaultGroupId ?? groups[0]?.id ?? "");
  const [studentId, setStudentId] = useState(defaultStudentId ?? "");
  const [amount, setAmount] = useState(defaultAmount ? formatNumber(defaultAmount) : "");
  const [paidOn, setPaidOn] = useState(today);
  const [method, setMethod] = useState<string>("cash");
  const [note, setNote] = useState("");
  const fe = state.fieldErrors ?? {};
  const group = groups.find((g) => g.id === groupId);
  const fixed = Boolean(defaultGroupId && defaultStudentId);

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <FormError message={state.error} />
      {fixed ? (
        <>
          <input type="hidden" name="groupId" value={groupId} />
          <input type="hidden" name="studentId" value={studentId} />
          <p className="text-sm">
            <span className="font-medium">{group?.students.find((s) => s.id === studentId)?.fullName}</span>
            <span className="text-muted-foreground"> · {group?.name}</span>
          </p>
        </>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField id="pay-group" label={p.fields.group}>
            <NativeSelect
              id="pay-group"
              name="groupId"
              value={groupId}
              onChange={(event) => {
                setGroupId(event.target.value);
                setStudentId("");
              }}
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField id="pay-student" label={p.fields.student} error={fe.studentId}>
            <NativeSelect
              id="pay-student"
              name="studentId"
              value={studentId}
              onChange={(event) => setStudentId(event.target.value)}
              aria-invalid={fe.studentId ? true : undefined}
              aria-describedby={fe.studentId ? "pay-student-error" : undefined}
            >
              <option value="">{p.fields.studentPlaceholder}</option>
              {(group?.students ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.member ? s.fullName : `${s.fullName} (${p.formerMember})`}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField id="pay-amount" label={p.fields.amount} error={fe.amount}>
          <MoneyInput id="pay-amount" name="amount" value={amount} onChange={setAmount} error={fe.amount} autoFocus={fixed} />
        </FormField>
        <FormField id="pay-paidOn" label={p.fields.paidOn} error={fe.paidOn}>
          <Input
            id="pay-paidOn"
            name="paidOn"
            type="date"
            value={paidOn}
            max={today}
            onChange={(event) => setPaidOn(event.target.value)}
            aria-invalid={fe.paidOn ? true : undefined}
            aria-describedby={fe.paidOn ? "pay-paidOn-error" : undefined}
          />
        </FormField>
      </div>
      <FormField id="pay-method" label={p.fields.method}>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={p.fields.method}>
          {PAYMENT_METHODS.map((value) => (
            <label key={value} className="cursor-pointer">
              <input
                type="radio"
                name="method"
                value={value}
                checked={method === value}
                onChange={() => setMethod(value)}
                className="peer sr-only"
              />
              <span className="flex h-8 items-center rounded-md border px-3 text-sm transition-colors peer-checked:border-primary peer-checked:bg-primary/10 peer-checked:text-primary peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50 hover:bg-accent">
                {p.methods[value]}
              </span>
            </label>
          ))}
        </div>
      </FormField>
      <FormField id="pay-note" label={`${p.fields.note} (${m.common.optional})`} error={fe.note}>
        <Input
          id="pay-note"
          name="note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={p.fields.notePlaceholder}
          maxLength={300}
          autoComplete="off"
        />
      </FormField>
      <Footer pending={pending} idle={p.record} />
    </form>
  );
}

export function RecordPaymentButton({
  groups,
  today,
  defaultGroupId,
  defaultStudentId,
  defaultAmount,
  size = "default",
  variant = "default",
  label = p.record,
}: {
  groups: PayerGroup[];
  today: string;
  defaultGroupId?: string;
  defaultStudentId?: string;
  defaultAmount?: number;
  size?: "default" | "sm";
  variant?: "default" | "outline" | "ghost";
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  if (groups.length === 0) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size={size} variant={variant}>
          {size === "sm" && variant === "ghost" ? <BanknoteIcon /> : <PlusIcon />} {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{p.recordTitle}</DialogTitle>
          <DialogDescription>{p.recordDescription}</DialogDescription>
        </DialogHeader>
        <RecordPaymentForm
          groups={groups}
          today={today}
          defaultGroupId={defaultGroupId}
          defaultStudentId={defaultStudentId}
          defaultAmount={defaultAmount}
          onSaved={(state) => {
            setOpen(false);
            toast.success(format(p.toastRecorded, { number: state.number ?? "" }), {
              action: state.id
                ? { label: p.receipt, onClick: () => router.push(`/admin/payments/receipts/${state.id}`) }
                : undefined,
            });
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------
// Bekor qilish
// ---------------------------------------------------------------------
function VoidForm({ paymentId, onSaved }: { paymentId: string; onSaved: () => void }) {
  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await voidPaymentAction(prev, formData);
    if (result.ok) onSaved();
    return result;
  }, {});
  const [reason, setReason] = useState("");
  const fe = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <input type="hidden" name="paymentId" value={paymentId} />
      <FormError message={state.error} />
      <FormField id="void-reason" label={p.voidReason} error={fe.reason}>
        <Input
          id="void-reason"
          name="reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={p.voidReasonPlaceholder}
          maxLength={200}
          autoFocus
          autoComplete="off"
          aria-invalid={fe.reason ? true : undefined}
          aria-describedby={fe.reason ? "void-reason-error" : undefined}
        />
      </FormField>
      <Footer pending={pending} idle={p.void} destructive />
    </form>
  );
}

export function VoidPaymentButton({ payment }: { payment: { id: string; number: number; amount: number } }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive">
          <XCircleIcon /> {p.void}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{p.voidTitle}</DialogTitle>
          <DialogDescription>
            {format(p.voidDescription, { number: payment.number, amount: formatMoney(payment.amount) })}
          </DialogDescription>
        </DialogHeader>
        <VoidForm
          paymentId={payment.id}
          onSaved={() => {
            setOpen(false);
            toast.success(p.toastVoided);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------
// Oylik hisobni tuzatish
// ---------------------------------------------------------------------
export type AdjustTarget = {
  groupId: string;
  groupName: string;
  studentId: string;
  studentName: string;
  /** "YYYY-MM" */
  month: string;
  computed: number;
  amount: number;
  adjusted: boolean;
  reason: string | null;
};

function AdjustForm({ target, onSaved }: { target: AdjustTarget; onSaved: (message: string) => void }) {
  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await setAdjustmentAction(prev, formData);
    if (result.ok) onSaved(p.toastAdjusted);
    return result;
  }, {});
  const [amount, setAmount] = useState(formatNumber(target.amount));
  const [reason, setReason] = useState(target.reason ?? "");
  const [removing, startRemove] = useTransition();
  const [removeError, setRemoveError] = useState<string | null>(null);
  const fe = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <input type="hidden" name="groupId" value={target.groupId} />
      <input type="hidden" name="studentId" value={target.studentId} />
      <input type="hidden" name="month" value={target.month} />
      <FormError message={state.error ?? removeError ?? undefined} />
      <FormField id="adj-amount" label={p.adjustAmount} error={fe.amount}>
        <MoneyInput id="adj-amount" name="amount" value={amount} onChange={setAmount} error={fe.amount} autoFocus />
      </FormField>
      <FormField id="adj-reason" label={p.adjustReason} error={fe.reason}>
        <Input
          id="adj-reason"
          name="reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={p.adjustReasonPlaceholder}
          maxLength={200}
          autoComplete="off"
          aria-invalid={fe.reason ? true : undefined}
          aria-describedby={fe.reason ? "adj-reason-error" : undefined}
        />
      </FormField>
      {target.adjusted ? (
        <Button
          type="button"
          variant="link"
          className="h-auto justify-start p-0"
          disabled={pending || removing}
          onClick={() =>
            startRemove(async () => {
              setRemoveError(null);
              const result = await removeAdjustmentAction(target.groupId, target.studentId, target.month);
              if (result.ok) onSaved(p.toastAdjusted);
              else setRemoveError(result.error);
            })
          }
        >
          {p.adjustRemove}
        </Button>
      ) : null}
      <Footer pending={pending || removing} idle={m.common.save} />
    </form>
  );
}

export function AdjustChargeButton({ target }: { target: AdjustTarget }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label={`${p.adjust}: ${target.studentName}, ${formatMonth(target.month)}`}
          title={p.adjust}
        >
          <PencilIcon />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{p.adjustTitle}</DialogTitle>
          <DialogDescription>
            {format(p.adjustDescription, {
              name: target.studentName,
              group: target.groupName,
              month: formatMonth(target.month),
              computed: formatMoney(target.computed),
            })}
          </DialogDescription>
        </DialogHeader>
        <AdjustForm
          target={target}
          onSaved={(message) => {
            setOpen(false);
            toast.success(message);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------
// Guruh narxi va chegirma
// ---------------------------------------------------------------------
function FeeForm({ groupId, current, currentMonth, onSaved }: { groupId: string; current: number | null; currentMonth: string; onSaved: () => void }) {
  const f = p.fee;
  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await setGroupFeeAction(prev, formData);
    if (result.ok) onSaved();
    return result;
  }, {});
  const [amount, setAmount] = useState(current !== null ? formatNumber(current) : "");
  const [fromMonth, setFromMonth] = useState(currentMonth);
  const fe = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <input type="hidden" name="groupId" value={groupId} />
      <FormError message={state.error} />
      <FormField id="fee-amount" label={f.amount} error={fe.amount}>
        <MoneyInput id="fee-amount" name="amount" value={amount} onChange={setAmount} error={fe.amount} autoFocus />
      </FormField>
      <FormField id="fee-fromMonth" label={f.fromMonth} error={fe.fromMonth}>
        <MonthSelect id="fee-fromMonth" name="fromMonth" value={fromMonth} onChange={setFromMonth} from={currentMonth} />
      </FormField>
      <Footer pending={pending} idle={m.common.save} />
    </form>
  );
}

export function SetFeeButton({ groupId, current, currentMonth }: { groupId: string; current: number | null; currentMonth: string }) {
  const f = p.fee;
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <PencilIcon /> {f.set}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{f.setTitle}</DialogTitle>
          <DialogDescription>{f.setDescription}</DialogDescription>
        </DialogHeader>
        <FeeForm
          groupId={groupId}
          current={current}
          currentMonth={currentMonth}
          onSaved={() => {
            setOpen(false);
            toast.success(f.toastSaved);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

export type DiscountTarget = {
  groupId: string;
  groupName: string;
  studentId: string;
  studentName: string;
  current: { kind: "percent" | "fixed"; value: number; reason: string | null } | null;
};

function DiscountForm({ target, currentMonth, onSaved }: { target: DiscountTarget; currentMonth: string; onSaved: () => void }) {
  const d = p.discount;
  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await setDiscountAction(prev, formData);
    if (result.ok) onSaved();
    return result;
  }, {});
  const [kind, setKind] = useState<"percent" | "fixed">(target.current?.kind ?? "percent");
  const [value, setValue] = useState(target.current ? formatNumber(target.current.value) : "");
  const [reason, setReason] = useState(target.current?.reason ?? "");
  const [fromMonth, setFromMonth] = useState(currentMonth);
  const fe = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <input type="hidden" name="groupId" value={target.groupId} />
      <input type="hidden" name="studentId" value={target.studentId} />
      <FormError message={state.error} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField id="disc-kind" label={d.kind}>
          <NativeSelect id="disc-kind" name="kind" value={kind} onChange={(event) => setKind(event.target.value as "percent" | "fixed")}>
            <option value="percent">{d.percent}</option>
            <option value="fixed">{d.fixed}</option>
          </NativeSelect>
        </FormField>
        <FormField id="disc-value" label={d.value} error={fe.value}>
          <MoneyInput id="disc-value" name="value" value={value} onChange={setValue} error={fe.value} autoFocus />
        </FormField>
      </div>
      <FormField id="disc-reason" label={`${d.reason} (${m.common.optional})`} error={fe.reason}>
        <Input
          id="disc-reason"
          name="reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={d.reasonPlaceholder}
          maxLength={200}
          autoComplete="off"
        />
      </FormField>
      <FormField id="disc-fromMonth" label={d.fromMonth}>
        <MonthSelect id="disc-fromMonth" name="fromMonth" value={fromMonth} onChange={setFromMonth} from={currentMonth} />
      </FormField>
      <Footer pending={pending} idle={m.common.save} />
    </form>
  );
}

export function DiscountButton({ target, currentMonth }: { target: DiscountTarget; currentMonth: string }) {
  const d = p.discount;
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`${d.set}: ${target.studentName}`}>
          <BadgePercentIcon /> {d.set}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{d.setTitle}</DialogTitle>
          <DialogDescription>{format(d.setDescription, { name: target.studentName, group: target.groupName })}</DialogDescription>
        </DialogHeader>
        <DiscountForm
          target={target}
          currentMonth={currentMonth}
          onSaved={() => {
            setOpen(false);
            toast.success(d.toastSaved);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
