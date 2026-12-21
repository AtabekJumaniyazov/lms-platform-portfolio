"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { AlertCircleIcon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { PasswordInput } from "@/components/password-input";
import { Turnstile } from "@/components/turnstile";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { m } from "@/i18n";
import { changePassword, type ChangePasswordState } from "./actions";

const initialState: ChangePasswordState = {};

export function ChangePasswordForm({ forced }: { forced: boolean }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(changePassword, initialState);
  const fe = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.success) {
      toast.success(m.auth.passwordChanged);
      router.replace("/");
      router.refresh();
    }
  }, [state.success, router]);

  return (
    <form action={formAction} className="grid gap-5" noValidate>
      {state.error ? (
        <Alert variant="destructive" aria-live="assertive">
          <AlertCircleIcon />
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      ) : null}

      {!forced ? (
        <FormField id="currentPassword" label={m.auth.currentPassword} error={fe.currentPassword}>
          <PasswordInput
            id="currentPassword"
            name="currentPassword"
            autoComplete="current-password"
            required
            maxLength={128}
            aria-invalid={Boolean(fe.currentPassword)}
            aria-describedby={fe.currentPassword ? "currentPassword-error" : undefined}
          />
        </FormField>
      ) : null}

      <FormField id="newPassword" label={m.auth.newPassword} error={fe.newPassword} hint={m.auth.passwordRules}>
        <PasswordInput
          id="newPassword"
          name="newPassword"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={72}
          aria-invalid={Boolean(fe.newPassword)}
          aria-describedby={fe.newPassword ? "newPassword-error" : "newPassword-hint"}
          autoFocus={forced}
        />
      </FormField>

      <FormField id="confirmPassword" label={m.auth.confirmPassword} error={fe.confirmPassword}>
        <PasswordInput
          id="confirmPassword"
          name="confirmPassword"
          autoComplete="new-password"
          required
          maxLength={72}
          aria-invalid={Boolean(fe.confirmPassword)}
          aria-describedby={fe.confirmPassword ? "confirmPassword-error" : undefined}
        />
      </FormField>

      {!forced ? <Turnstile resetKey={state} /> : null}

      <Button type="submit" size="lg" className="w-full" disabled={pending || state.success}>
        {pending ? (
          <>
            <Loader2Icon className="animate-spin" /> {m.auth.savingPassword}
          </>
        ) : (
          m.auth.savePassword
        )}
      </Button>
    </form>
  );
}
