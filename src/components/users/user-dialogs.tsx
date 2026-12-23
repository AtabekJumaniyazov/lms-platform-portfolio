"use client";

import { useActionState, useState } from "react";
import { AlertCircleIcon, ListPlusIcon, Loader2Icon, UserPlusIcon } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { Textarea } from "@/components/ui/textarea";
import { bulkCreateUsersAction, createUserAction, updateUserAction, type UserFormState } from "@/lib/users/actions";
import type { Credentials, Option } from "@/lib/users/types";
import { suggestUsername } from "@/lib/users/username-suggest";
import { BULK_MAX, cleanText } from "@/lib/validation/users";
import { format } from "@/lib/utils";
import { m } from "@/i18n";
import { CredentialsDialog } from "./credentials-dialog";

const u = m.users;

type Created = { credentials: Credentials[]; warning?: string; failures?: string[] };

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <Alert variant="destructive" aria-live="assertive">
      <AlertCircleIcon />
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

export function PendingLabel({ pending, idle, busy }: { pending: boolean; idle: string; busy: string }) {
  return pending ? (
    <>
      <Loader2Icon className="animate-spin" /> {busy}
    </>
  ) : (
    idle
  );
}

/** Login maydoni: band boʻlsa serverdan kelgan tavsiyani bir bosishda qoʻllash mumkin. */
function UsernameField({
  value,
  onChange,
  error,
  suggestion,
  hint,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string;
  suggestion?: string;
  hint: string;
}) {
  const showSuggestion = suggestion && suggestion !== value;
  return (
    <FormField id="username" label={u.username} error={error} hint={hint}>
      <Input
        id="username"
        name="username"
        value={value}
        onChange={(event) => onChange(event.target.value.toLowerCase())}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        maxLength={32}
        required
        className="font-mono"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "username-error" : "username-hint"}
      />
      {showSuggestion ? (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">{format(u.usernameSuggestion, { username: suggestion })}</span>
          <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => onChange(suggestion)}>
            {u.useSuggestion}
          </Button>
        </p>
      ) : null}
    </FormField>
  );
}

// ---------------------------------------------------------------------
// Bitta foydalanuvchi yaratish
// ---------------------------------------------------------------------

type CreateProps =
  | { variant: "member"; groups: Option[]; defaultGroupId?: string; defaultRole?: "teacher" | "student" }
  | { variant: "admin"; organizations: Option[]; defaultOrganizationId?: string };

export function CreateUserButton(props: CreateProps & { label?: string; size?: "default" | "sm" }) {
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);
  const title = props.variant === "admin" ? u.createAdminTitle : u.createTitle;
  const label = props.label ?? (props.variant === "admin" ? u.addAdmin : u.add);

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button size={props.size}>
            <UserPlusIcon /> {label}
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{u.createDescription}</DialogDescription>
          </DialogHeader>
          <CreateUserForm
            {...props}
            onCreated={(result) => {
              setOpen(false);
              setCreated(result);
              toast.success(u.toastCreated);
            }}
          />
        </DialogContent>
      </Dialog>
      <CredentialsDialog
        credentials={created?.credentials ?? null}
        warning={created?.warning}
        description={u.credentialsCreated}
        onClose={() => setCreated(null)}
      />
    </>
  );
}

function CreateUserForm(props: CreateProps & { onCreated: (result: Created) => void }) {
  const { onCreated } = props;
  const [state, formAction, pending] = useActionState(async (prev: UserFormState, formData: FormData) => {
    const result = await createUserAction(prev, formData);
    if (result.ok && result.credentials) onCreated({ credentials: result.credentials, warning: result.warning });
    return result;
  }, {});

  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [role, setRole] = useState(props.variant === "member" ? (props.defaultRole ?? "student") : "admin");
  const [organizationId, setOrganizationId] = useState(
    props.variant === "admin" ? (props.defaultOrganizationId ?? (props.organizations.length === 1 ? props.organizations[0].id : "")) : "",
  );
  const [groupId, setGroupId] = useState(props.variant === "member" ? (props.defaultGroupId ?? "") : "");
  const fe = state.fieldErrors ?? {};

  if (props.variant === "admin" && props.organizations.length === 0) {
    return <FormError message={u.noActiveOrganizations} />;
  }

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <FormError message={state.error} />

      {props.variant === "admin" ? (
        <>
          <input type="hidden" name="role" value="admin" />
          <FormField id="organizationId" label={u.organization} error={fe.organizationId}>
            <NativeSelect
              id="organizationId"
              name="organizationId"
              value={organizationId}
              onChange={(event) => setOrganizationId(event.target.value)}
              required
              aria-invalid={fe.organizationId ? true : undefined}
            >
              <option value="" disabled>
                {m.validation.selectOrganization}
              </option>
              {props.organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        </>
      ) : (
        <FormField id="role" label={u.role} error={fe.role}>
          <NativeSelect id="role" name="role" value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="student">{m.roles.student}</option>
            <option value="teacher">{m.roles.teacher}</option>
          </NativeSelect>
        </FormField>
      )}

      <FormField id="fullName" label={u.fullName} error={fe.fullName}>
        <Input
          id="fullName"
          name="fullName"
          value={fullName}
          onChange={(event) => {
            setFullName(event.target.value);
            if (!usernameEdited) setUsername(suggestUsername(event.target.value));
          }}
          placeholder={u.fullNamePlaceholder}
          autoComplete="off"
          maxLength={120}
          required
          autoFocus
          aria-invalid={fe.fullName ? true : undefined}
        />
      </FormField>

      <UsernameField
        value={username}
        onChange={(value) => {
          setUsername(value);
          setUsernameEdited(true);
        }}
        error={fe.username}
        suggestion={state.suggestion}
        hint={u.usernameHint}
      />

      {props.variant === "member" && props.groups.length > 0 ? (
        <FormField id="groupId" label={`${u.group} (${m.common.optional})`} error={fe.groupId}>
          <NativeSelect id="groupId" name="groupId" value={groupId} onChange={(event) => setGroupId(event.target.value)}>
            <option value="">{u.noGroup}</option>
            {props.groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      ) : null}

      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={pending}>
            {m.common.cancel}
          </Button>
        </DialogClose>
        <Button type="submit" disabled={pending}>
          <PendingLabel pending={pending} idle={m.common.create} busy={m.common.creating} />
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---------------------------------------------------------------------
// Roʻyxat bilan qoʻshish (faqat markaz admini: oʻqituvchi/oʻquvchilar)
// ---------------------------------------------------------------------

export function BulkCreateButton({ groups, defaultGroupId }: { groups: Option[]; defaultGroupId?: string }) {
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="outline">
            <ListPlusIcon /> {u.addBulk}
          </Button>
        </DialogTrigger>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{u.bulkTitle}</DialogTitle>
            <DialogDescription>{u.bulkDescription}</DialogDescription>
          </DialogHeader>
          <BulkCreateForm
            groups={groups}
            defaultGroupId={defaultGroupId}
            onCreated={(result) => {
              setOpen(false);
              setCreated(result);
              toast.success(format(u.bulkResult, { created: result.credentials.length }));
            }}
          />
        </DialogContent>
      </Dialog>
      <CredentialsDialog
        credentials={created?.credentials ?? null}
        warning={created?.warning}
        failures={created?.failures}
        description={u.credentialsCreated}
        onClose={() => setCreated(null)}
      />
    </>
  );
}

function BulkCreateForm({
  groups,
  defaultGroupId,
  onCreated,
}: {
  groups: Option[];
  defaultGroupId?: string;
  onCreated: (result: Created) => void;
}) {
  const [state, formAction, pending] = useActionState(async (prev: UserFormState, formData: FormData) => {
    const result = await bulkCreateUsersAction(prev, formData);
    if (result.ok && result.credentials) {
      onCreated({ credentials: result.credentials, warning: result.warning, failures: result.failures });
    }
    return result;
  }, {});
  const [names, setNames] = useState("");
  const [role, setRole] = useState("student");
  const [groupId, setGroupId] = useState(defaultGroupId ?? "");
  const count = names.split(/\r?\n/).map(cleanText).filter(Boolean).length;
  const fe = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <FormError message={state.error} />
      {state.failures && state.failures.length > 0 ? (
        <ul className="list-disc space-y-0.5 pl-5 text-sm text-destructive">
          {state.failures.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField id="bulk-role" label={u.role} error={fe.role}>
          <NativeSelect id="bulk-role" name="role" value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="student">{m.roles.student}</option>
            <option value="teacher">{m.roles.teacher}</option>
          </NativeSelect>
        </FormField>
        <FormField id="bulk-group" label={`${u.group} (${m.common.optional})`} error={fe.groupId}>
          <NativeSelect id="bulk-group" name="groupId" value={groupId} onChange={(event) => setGroupId(event.target.value)}>
            <option value="">{u.noGroup}</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      </div>

      <FormField
        id="bulk-names"
        label={u.bulkNames}
        error={fe.names}
        hint={`${format(u.bulkCount, { count })} · max ${BULK_MAX}`}
      >
        <Textarea
          id="bulk-names"
          name="names"
          value={names}
          onChange={(event) => setNames(event.target.value)}
          placeholder={u.bulkPlaceholder}
          rows={8}
          className="font-mono text-sm"
          required
          autoFocus
          aria-invalid={fe.names ? true : undefined}
        />
      </FormField>

      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={pending}>
            {m.common.cancel}
          </Button>
        </DialogClose>
        <Button type="submit" disabled={pending || count === 0}>
          <PendingLabel pending={pending} idle={u.bulkSubmit} busy={m.common.creating} />
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---------------------------------------------------------------------
// Tahrirlash (ism va login)
// ---------------------------------------------------------------------

export function EditUserDialog({
  user,
  open,
  onOpenChange,
}: {
  user: { id: string; fullName: string; username: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{u.editTitle}</DialogTitle>
          <DialogDescription>{user.fullName}</DialogDescription>
        </DialogHeader>
        <EditUserForm
          user={user}
          onSaved={() => {
            onOpenChange(false);
            toast.success(u.toastUpdated);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function EditUserForm({
  user,
  onSaved,
}: {
  user: { id: string; fullName: string; username: string };
  onSaved: () => void;
}) {
  const [state, formAction, pending] = useActionState(async (prev: UserFormState, formData: FormData) => {
    const result = await updateUserAction(prev, formData);
    if (result.ok) onSaved();
    return result;
  }, {});
  const [fullName, setFullName] = useState(user.fullName);
  const [username, setUsername] = useState(user.username);
  const fe = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <input type="hidden" name="userId" value={user.id} />
      <FormError message={state.error} />
      <FormField id="edit-fullName" label={u.fullName} error={fe.fullName}>
        <Input
          id="edit-fullName"
          name="fullName"
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          autoComplete="off"
          maxLength={120}
          required
          aria-invalid={fe.fullName ? true : undefined}
        />
      </FormField>
      <UsernameField
        value={username}
        onChange={setUsername}
        error={fe.username}
        suggestion={state.suggestion}
        hint={u.usernameChangeHint}
      />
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
