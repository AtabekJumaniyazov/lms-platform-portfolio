"use client";

import { useEffect, useState, useTransition } from "react";
import { AlertCircleIcon, CheckCheckIcon, InfoIcon, Loader2Icon, MessageSquareTextIcon } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveAttendanceAction } from "@/lib/schedule/actions";
import { ATTENDANCE_STATUSES, countMarks, type AttendanceStatus, type EditState } from "@/lib/schedule/attendance";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { AttendanceBadge, MARK_STYLES } from "./schedule-badges";

export type AttendanceFormStudent = {
  id: string;
  fullName: string;
  username: string;
  /** false — guruhdan chiqqan (belgisi saqlangan). */
  member: boolean;
  blocked: boolean;
  mark: AttendanceStatus | null;
  note: string | null;
};

type Entry = { status: AttendanceStatus | null; note: string };

const toEntries = (students: AttendanceFormStudent[]): Record<string, Entry> =>
  Object.fromEntries(students.map((s) => [s.id, { status: s.mark, note: s.note ?? "" }]));

const changed = (a: Entry, b: Entry) => a.status !== b.status || a.note.trim() !== b.note.trim();

/**
 * Davomat formasi: har bir oʻquvchi uchun Keldi / Kechikdi / Kelmadi / Sababli, ixtiyoriy izoh
 * va mashgʻulot mavzusi. Faqat oʻzgargan belgilar yuboriladi; muddat va huquqni baza tekshiradi.
 */
export function AttendanceForm({
  sessionId,
  students,
  topic: initialTopic,
  editState,
  editDays,
  showEditWindow,
  lastMarked,
}: {
  sessionId: string;
  students: AttendanceFormStudent[];
  topic: string | null;
  editState: EditState;
  editDays: number;
  /** Oʻqituvchiga: davomatni necha kun ichida oʻzgartirish mumkinligi. */
  showEditWindow: boolean;
  /** Serverda formatlangan: "Ali Valiyev, 12.12.2026 14:05". */
  lastMarked: { name: string; time: string } | null;
}) {
  const a = m.attendance;
  const editable = editState === "ok";
  const [baseline, setBaseline] = useState(() => toEntries(students));
  const [entries, setEntries] = useState(baseline);
  const [baseTopic, setBaseTopic] = useState(initialTopic ?? "");
  const [topic, setTopic] = useState(initialTopic ?? "");
  const [openNotes, setOpenNotes] = useState<Set<string>>(() => new Set(students.filter((s) => s.note).map((s) => s.id)));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const dirtyIds = students.filter((s) => changed(entries[s.id], baseline[s.id])).map((s) => s.id);
  const dirty = dirtyIds.length > 0 || topic.trim() !== baseTopic.trim();
  const counts = countMarks(students.map((s) => entries[s.id].status));
  const marked = students.filter((s) => entries[s.id].status !== null).length;
  const unmarkedMembers = students.filter((s) => s.member && entries[s.id].status === null);

  // Saqlanmagan oʻzgarish bilan sahifadan chiqib ketishdan oldin brauzer ogohlantiradi
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const setEntry = (id: string, patch: Partial<Entry>) =>
    setEntries((current) => ({ ...current, [id]: { ...current[id], ...patch } }));

  function markAllPresent() {
    setEntries((current) => {
      const next = { ...current };
      for (const s of unmarkedMembers) next[s.id] = { ...next[s.id], status: "present" };
      return next;
    });
  }

  function save() {
    startTransition(async () => {
      setError(null);
      const marks = dirtyIds.flatMap((id) => {
        const entry = entries[id];
        return entry.status ? [{ studentId: id, status: entry.status, note: entry.note.trim() || undefined }] : [];
      });
      const result = await saveAttendanceAction({ sessionId, topic: topic.trim() || undefined, marks });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setBaseline(entries);
      setBaseTopic(topic);
      toast.success(a.saved);
    });
  }

  if (students.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">{a.noStudents}</p>;
  }

  return (
    <div className="space-y-4">
      {!editable ? <EditNotice state={editState} editDays={editDays} /> : null}
      {editable && showEditWindow ? (
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <InfoIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {format(a.editWindow, { days: editDays })}
        </p>
      ) : null}

      <div className="grid gap-2">
        <Label htmlFor="attendance-topic">{`${a.topic} (${m.common.optional})`}</Label>
        <Input
          id="attendance-topic"
          value={topic}
          onChange={(event) => setTopic(event.target.value)}
          placeholder={a.topicPlaceholder}
          maxLength={300}
          disabled={!editable || pending}
          autoComplete="off"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
          {format(a.progress, { marked, total: students.length })}
          <span className="hidden sm:inline">
            {" · "}
            {ATTENDANCE_STATUSES.map((status) => `${a.statuses[status]}: ${counts[status]}`).join(" · ")}
          </span>
        </p>
        {editable ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={markAllPresent}
            disabled={pending || unmarkedMembers.length === 0}
          >
            <CheckCheckIcon /> {a.allPresent}
          </Button>
        ) : null}
      </div>

      <ul className="divide-y rounded-lg border">
        {students.map((student) => {
          const entry = entries[student.id];
          const noteOpen = openNotes.has(student.id) || entry.note !== "";
          return (
            <li
              key={student.id}
              className={cn("space-y-2 px-3 py-2.5", dirtyIds.includes(student.id) && "bg-primary/5")}
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{student.fullName}</p>
                  <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    @{student.username}
                    {!student.member ? <Badge variant="outline">{a.formerMember}</Badge> : null}
                    {student.blocked ? <Badge variant="destructive">{m.statuses.blocked}</Badge> : null}
                  </p>
                </div>
                {editable ? (
                  <div className="flex items-center gap-1">
                    <StatusPicker
                      name={`mark-${student.id}`}
                      label={student.fullName}
                      value={entry.status}
                      disabled={pending}
                      onChange={(status) => setEntry(student.id, { status })}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className={cn("size-8 shrink-0", noteOpen && "text-primary")}
                      onClick={() =>
                        setOpenNotes((current) => {
                          const next = new Set(current);
                          if (next.has(student.id)) next.delete(student.id);
                          else next.add(student.id);
                          return next;
                        })
                      }
                      aria-expanded={noteOpen}
                      aria-controls={`note-${student.id}`}
                      aria-label={`${a.note}: ${student.fullName}`}
                      title={a.note}
                      disabled={pending || entry.note !== ""}
                    >
                      <MessageSquareTextIcon />
                    </Button>
                  </div>
                ) : entry.status ? (
                  <AttendanceBadge status={entry.status} />
                ) : (
                  <span className="text-xs text-muted-foreground">{m.attendance.my.notMarked}</span>
                )}
              </div>
              {editable && noteOpen ? (
                <Input
                  id={`note-${student.id}`}
                  value={entry.note}
                  onChange={(event) => setEntry(student.id, { note: event.target.value })}
                  placeholder={a.notePlaceholder}
                  aria-label={`${a.note}: ${student.fullName}`}
                  maxLength={200}
                  disabled={pending}
                  autoComplete="off"
                  className="h-8 text-sm"
                />
              ) : null}
              {!editable && entry.note ? <p className="text-xs text-muted-foreground">{entry.note}</p> : null}
            </li>
          );
        })}
      </ul>

      {error ? (
        <Alert variant="destructive" aria-live="assertive">
          <AlertCircleIcon />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {dirty ? (
            <span className="font-medium text-warning">{a.unsaved}</span>
          ) : lastMarked ? (
            format(a.lastMarked, lastMarked)
          ) : null}
        </p>
        {editable ? (
          <Button type="button" onClick={save} disabled={!dirty || pending}>
            {pending ? (
              <>
                <Loader2Icon className="animate-spin" /> {m.common.saving}
              </>
            ) : (
              a.save
            )}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Toʻrt holatli tanlash: brauzerning radio tugmalari (klaviatura va ekran oʻquvchi uchun). */
function StatusPicker({
  name,
  label,
  value,
  disabled,
  onChange,
}: {
  name: string;
  label: string;
  value: AttendanceStatus | null;
  disabled: boolean;
  onChange: (status: AttendanceStatus) => void;
}) {
  const a = m.attendance;
  return (
    <fieldset className="flex rounded-md border bg-background p-0.5" disabled={disabled}>
      <legend className="sr-only">{label}</legend>
      {ATTENDANCE_STATUSES.map((status) => (
        <label key={status} className="relative cursor-pointer has-[:disabled]:cursor-not-allowed">
          <input
            type="radio"
            name={name}
            value={status}
            checked={value === status}
            onChange={() => onChange(status)}
            className="peer sr-only"
          />
          <span
            className={cn(
              "flex h-7 items-center rounded px-2 text-xs font-medium whitespace-nowrap transition-colors select-none",
              "peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50",
              value === status ? MARK_STYLES[status] : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            {a.statuses[status]}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function EditNotice({ state, editDays }: { state: EditState; editDays: number }) {
  const a = m.attendance;
  const text = state === "future" ? a.future : state === "cancelled" ? a.cancelled : format(a.locked, { days: editDays });
  return (
    <p className="flex items-start gap-2 rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">
      <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{text}</span>
    </p>
  );
}
