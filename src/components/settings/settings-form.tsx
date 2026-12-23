"use client";

import { useActionState, useState } from "react";
import { InfoIcon } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormError, PendingLabel } from "@/components/users/user-dialogs";
import { updateSettingsAction, type SettingsFormState } from "@/app/(app)/platform/settings/actions";
import { m } from "@/i18n";

export type SettingsValues = {
  platformName: string;
  maxUploadMb: string;
  maxVideoMb: string;
  allowedExtensions: string;
  videoCompletePercent: string;
  loginMaxFailures: string;
  loginLockMinutes: string;
  loginIpMaxFailures: string;
  attendanceEditDays: string;
};

type Field = keyof SettingsValues;

/** Platforma sozlamalari. Maydonlar boshqariladi — xato boʻlsa kiritilgan qiymatlar yoʻqolmaydi. */
export function SettingsForm({ initial }: { initial: SettingsValues }) {
  const s = m.settings;
  const [values, setValues] = useState(initial);
  const [state, formAction, pending] = useActionState(async (prev: SettingsFormState, formData: FormData) => {
    const result = await updateSettingsAction(prev, formData);
    if (result.ok) toast.success(s.saved);
    return result;
  }, {});
  const fe = state.fieldErrors ?? {};

  const input = (name: Field, props: React.ComponentProps<typeof Input> = {}) => (
    <Input
      id={`settings-${name}`}
      name={name}
      value={values[name]}
      onChange={(event) => setValues((current) => ({ ...current, [name]: event.target.value }))}
      aria-invalid={fe[name] ? true : undefined}
      aria-describedby={fe[name] ? `settings-${name}-error` : `settings-${name}-hint`}
      {...props}
    />
  );
  const number = (name: Field, min: number, max: number) =>
    input(name, { type: "number", inputMode: "numeric", min, max, step: 1, required: true, className: "sm:max-w-48" });

  return (
    <form action={formAction} className="space-y-6" noValidate>
      <FormError message={state.error} />

      <Card>
        <CardHeader>
          <CardTitle>{s.general}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-5">
          <FormField id="settings-platformName" label={s.platformName} error={fe.platformName} hint={s.platformNameHint}>
            {input("platformName", { maxLength: 80, required: true, className: "sm:max-w-md" })}
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{s.uploads}</CardTitle>
          <CardDescription className="flex items-start gap-2">
            <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            {s.storageNote}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <FormField id="settings-maxUploadMb" label={s.maxUploadMb} error={fe.maxUploadMb} hint={s.maxUploadHint}>
            {number("maxUploadMb", 1, 5120)}
          </FormField>
          <FormField id="settings-maxVideoMb" label={s.maxVideoMb} error={fe.maxVideoMb} hint={s.maxVideoHint}>
            {number("maxVideoMb", 1, 51200)}
          </FormField>
          <div className="sm:col-span-2">
            <FormField
              id="settings-allowedExtensions"
              label={s.allowedExtensions}
              error={fe.allowedExtensions}
              hint={s.allowedExtensionsHint}
            >
              <Textarea
                id="settings-allowedExtensions"
                name="allowedExtensions"
                value={values.allowedExtensions}
                onChange={(event) => setValues((current) => ({ ...current, allowedExtensions: event.target.value }))}
                aria-invalid={fe.allowedExtensions ? true : undefined}
                aria-describedby={
                  fe.allowedExtensions ? "settings-allowedExtensions-error" : "settings-allowedExtensions-hint"
                }
                rows={3}
                maxLength={1500}
                spellCheck={false}
                className="font-mono text-sm"
              />
            </FormField>
          </div>
          <FormField
            id="settings-videoCompletePercent"
            label={s.videoCompletePercent}
            error={fe.videoCompletePercent}
            hint={s.videoCompleteHint}
          >
            {number("videoCompletePercent", 50, 100)}
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{s.security}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <FormField
            id="settings-loginMaxFailures"
            label={s.loginMaxFailures}
            error={fe.loginMaxFailures}
            hint={s.loginMaxFailuresHint}
          >
            {number("loginMaxFailures", 3, 20)}
          </FormField>
          <FormField
            id="settings-loginLockMinutes"
            label={s.loginLockMinutes}
            error={fe.loginLockMinutes}
            hint={s.loginLockMinutesHint}
          >
            {number("loginLockMinutes", 1, 1440)}
          </FormField>
          <div className="sm:col-span-2">
            <FormField
              id="settings-loginIpMaxFailures"
              label={s.loginIpMaxFailures}
              error={fe.loginIpMaxFailures}
              hint={s.loginIpMaxFailuresHint}
            >
              {number("loginIpMaxFailures", 10, 1000)}
            </FormField>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{s.attendance}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-5">
          <FormField
            id="settings-attendanceEditDays"
            label={s.attendanceEditDays}
            error={fe.attendanceEditDays}
            hint={s.attendanceEditDaysHint}
          >
            {number("attendanceEditDays", 0, 30)}
          </FormField>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          <PendingLabel pending={pending} idle={m.common.save} busy={m.common.saving} />
        </Button>
      </div>
    </form>
  );
}
