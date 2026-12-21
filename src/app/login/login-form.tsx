"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircleIcon, Loader2Icon } from "lucide-react";
import { FormField } from "@/components/form-field";
import { PasswordInput } from "@/components/password-input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Turnstile } from "@/components/turnstile";
import { m } from "@/i18n";
import { login, type LoginState } from "./actions";

const initialState: LoginState = {};

export function LoginForm() {
  const next = useSearchParams().get("next") ?? "";
  const [state, formAction, pending] = useActionState(login, initialState);

  return (
    <form action={formAction} className="grid gap-5" noValidate>
      <input type="hidden" name="next" value={next} />

      {state.error ? (
        <Alert variant="destructive" aria-live="assertive">
          <AlertCircleIcon />
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      ) : null}

      <FormField id="username" label={m.auth.username}>
        <Input
          id="username"
          name="username"
          defaultValue={state.username}
          placeholder={m.auth.usernamePlaceholder}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          maxLength={64}
          autoFocus
        />
      </FormField>

      <FormField id="password" label={m.auth.password}>
        <PasswordInput id="password" name="password" autoComplete="current-password" required maxLength={128} />
      </FormField>

      <Turnstile resetKey={state} />

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? (
          <>
            <Loader2Icon className="animate-spin" /> {m.auth.signingIn}
          </>
        ) : (
          m.auth.signIn
        )}
      </Button>
    </form>
  );
}
