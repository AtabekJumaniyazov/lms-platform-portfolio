import { Suspense } from "react";
import { connection } from "next/server";
import { AuthShell } from "@/components/auth-shell";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";
import { LoginForm } from "./login-form";

export const generateMetadata = localizedMetadata(() => ({ title: m.auth.loginTitle }));

export default function LoginPage() {
  return (
    <Suspense>
      <LoginScreen />
    </Suspense>
  );
}

/** Matnlar foydalanuvchi tanlagan tilda boʻlishi uchun sahifa soʻrov vaqtida chiziladi. */
async function LoginScreen() {
  await connection();
  return (
    <AuthShell>
      <div className="mb-8 space-y-2">
        <h1 className="font-display text-[2rem] leading-tight font-semibold">{m.auth.loginTitle}</h1>
        <p className="text-sm text-muted-foreground">{m.auth.loginSubtitle}</p>
      </div>
      <LoginForm />
      <p className="mt-8 text-center text-xs leading-relaxed text-muted-foreground">{m.auth.noAccount}</p>
    </AuthShell>
  );
}
