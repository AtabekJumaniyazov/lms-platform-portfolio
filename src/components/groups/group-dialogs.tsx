"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2Icon, PencilIcon, PlusIcon, SearchIcon, Trash2Icon, UserMinusIcon, UserPlusIcon } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormField } from "@/components/form-field";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";
import { FormError, PendingLabel } from "@/components/users/user-dialogs";
import {
  addMembersAction,
  createGroupAction,
  deleteGroupAction,
  removeMemberAction,
  searchCandidatesAction,
  updateGroupAction,
  type GroupFormState,
} from "@/app/(app)/admin/groups/actions";
import type { MemberCandidate } from "@/lib/data/groups";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";

const g = m.groups;

type GroupValues = { id?: string; name: string; description: string | null };

function GroupForm({ group, onSaved }: { group?: GroupValues; onSaved: (state: GroupFormState) => void }) {
  const [state, formAction, pending] = useActionState(async (prev: GroupFormState, formData: FormData) => {
    const result = await (group?.id ? updateGroupAction : createGroupAction)(prev, formData);
    if (result.ok) onSaved(result);
    return result;
  }, {});
  const [name, setName] = useState(group?.name ?? "");
  const [description, setDescription] = useState(group?.description ?? "");
  const fe = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      {group?.id ? <input type="hidden" name="groupId" value={group.id} /> : null}
      <FormError message={state.error} />
      <FormField id="group-name" label={g.name} error={fe.name}>
        <Input
          id="group-name"
          name="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={g.namePlaceholder}
          maxLength={100}
          required
          autoFocus
          autoComplete="off"
          aria-invalid={fe.name ? true : undefined}
        />
      </FormField>
      <FormField id="group-description" label={`${g.description} (${m.common.optional})`} error={fe.description}>
        <Textarea
          id="group-description"
          name="description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={g.descriptionPlaceholder}
          maxLength={1000}
          rows={3}
          aria-invalid={fe.description ? true : undefined}
        />
      </FormField>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={pending}>
            {m.common.cancel}
          </Button>
        </DialogClose>
        <Button type="submit" disabled={pending}>
          {group?.id ? (
            <PendingLabel pending={pending} idle={m.common.save} busy={m.common.saving} />
          ) : (
            <PendingLabel pending={pending} idle={m.common.create} busy={m.common.creating} />
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CreateGroupButton() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <PlusIcon /> {g.add}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{g.createTitle}</DialogTitle>
          <DialogDescription>{g.createDescription}</DialogDescription>
        </DialogHeader>
        <GroupForm
          onSaved={(state) => {
            setOpen(false);
            toast.success(g.toastCreated);
            if (state.id) router.push(`/admin/groups/${state.id}`);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/** Guruh sahifasi sarlavhasidagi tahrirlash va oʻchirish tugmalari. */
export function GroupHeaderActions({ group }: { group: Required<GroupValues> }) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();

  return (
    <>
      <Button variant="outline" onClick={() => setEditing(true)}>
        <PencilIcon /> {m.common.edit}
      </Button>
      <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setDeleting(true)}>
        <Trash2Icon /> {m.common.delete}
      </Button>

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{g.editTitle}</DialogTitle>
            <DialogDescription>{group.name}</DialogDescription>
          </DialogHeader>
          <GroupForm
            group={group}
            onSaved={() => {
              setEditing(false);
              toast.success(g.toastUpdated);
            }}
          />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={g.deleteTitle}
        description={format(g.deleteText, { name: group.name })}
        confirmLabel={m.common.delete}
        destructive
        onConfirm={async () => {
          const result = await deleteGroupAction(group.id);
          if (result.ok) {
            toast.success(g.toastDeleted);
            router.push("/admin/groups");
          }
          return result;
        }}
      />
    </>
  );
}

// ---------------------------------------------------------------------
// Aʼzo qoʻshish: qidirish -> belgilash -> qoʻshish
// ---------------------------------------------------------------------

export function AddMembersButton({ groupId }: { groupId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlusIcon /> {g.addMembers}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{g.addMembersTitle}</DialogTitle>
          <DialogDescription>{g.addMembersDescription}</DialogDescription>
        </DialogHeader>
        <AddMembersForm groupId={groupId} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function AddMembersForm({ groupId, onDone }: { groupId: string; onDone: () => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MemberCandidate[]>([]);
  const [selected, setSelected] = useState<Map<string, MemberCandidate>>(new Map());
  const [searching, startSearch] = useTransition();
  const [saving, startSave] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Ochilganda va yozish toʻxtagach (250 ms) qidiradi
  useEffect(() => {
    const timer = setTimeout(
      () =>
        startSearch(async () => {
          setResults(await searchCandidatesAction(groupId, query));
        }),
      query ? 250 : 0,
    );
    return () => clearTimeout(timer);
  }, [groupId, query]);

  function toggle(candidate: MemberCandidate) {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(candidate.id)) next.delete(candidate.id);
      else next.set(candidate.id, candidate);
      return next;
    });
  }

  // Tanlanganlar qidiruv natijasidan chiqib ketsa ham roʻyxatda qoladi
  const visible = [...selected.values()].filter((c) => !results.some((r) => r.id === c.id)).concat(results);

  return (
    <div className="grid gap-4">
      <FormError message={error ?? undefined} />
      <div className="relative">
        {searching ? (
          <Loader2Icon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden />
        ) : (
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        )}
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={g.searchMembers}
          aria-label={g.searchMembers}
          className="pl-9"
          maxLength={80}
          autoFocus
        />
      </div>

      <div className="max-h-72 min-h-32 overflow-y-auto rounded-lg border" aria-busy={searching}>
        {visible.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            {searching ? g.searching : g.noCandidates}
          </p>
        ) : (
          <ul className="divide-y">
            {visible.map((candidate) => {
              const checked = selected.has(candidate.id);
              return (
                <li key={candidate.id}>
                  <label
                    className={cn(
                      "flex cursor-pointer items-center gap-3 px-3 py-2.5 transition-colors hover:bg-muted/50",
                      checked && "bg-primary/5",
                    )}
                  >
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={checked}
                      onChange={() => toggle(candidate)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{candidate.fullName}</span>
                      <span className="block truncate font-mono text-xs text-muted-foreground">{candidate.username}</span>
                    </span>
                    <Badge variant={candidate.role === "teacher" ? "default" : "secondary"}>
                      {m.roles[candidate.role]}
                    </Badge>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <DialogFooter className="sm:items-center">
        <p className="mr-auto text-sm text-muted-foreground" aria-live="polite">
          {format(g.selectedCount, { count: selected.size })}
        </p>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={saving}>
            {m.common.cancel}
          </Button>
        </DialogClose>
        <Button
          type="button"
          disabled={saving || selected.size === 0}
          onClick={() =>
            startSave(async () => {
              setError(null);
              const result = await addMembersAction(groupId, [...selected.keys()]);
              if (!result.ok) {
                setError(result.error);
                return;
              }
              toast.success(format(g.toastMembersAdded, { count: result.added ?? selected.size }));
              onDone();
            })
          }
        >
          <PendingLabel pending={saving} idle={m.common.add} busy={m.common.adding} />
        </Button>
      </DialogFooter>
    </div>
  );
}

export function RemoveMemberButton({
  groupId,
  groupName,
  member,
}: {
  groupId: string;
  groupName: string;
  member: { userId: string; fullName: string };
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="size-8 text-muted-foreground hover:text-destructive"
        onClick={() => setOpen(true)}
        aria-label={`${g.removeMember}: ${member.fullName}`}
        title={g.removeMember}
      >
        <UserMinusIcon />
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={g.removeTitle}
        description={format(g.removeText, { name: member.fullName, group: groupName })}
        confirmLabel={g.removeMember}
        destructive
        onConfirm={async () => {
          const result = await removeMemberAction(groupId, member.userId);
          if (result.ok) toast.success(g.toastMemberRemoved);
          return result;
        }}
      />
    </>
  );
}
