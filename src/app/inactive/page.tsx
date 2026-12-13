import { Suspense } from "react";
import { LockIcon } from "lucide-react";
import { AuthShell } from "@/components/auth-shell";
import { SignOutButton } from "@/components/sign-out-button";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.auth.inactiveTitle }));

export default function InactivePage({ searchParams }: PageProps<"/inactive">) {
  return (
    <Suspense>
      <InactiveScreen searchParams={searchParams} />
    </Suspense>
  );
}

/** Sahifa soʻrov vaqtida chiziladi: sabab URL'dan olinadi, matnlar — foydalanuvchi tilida. */
async function InactiveScreen({ searchParams }: { searchParams: PageProps<"/inactive">["searchParams"] }) {
  const { reason } = await searchParams;
  const messages = m.auth.inactive;
  const text =
    reason === "blocked" ? messages.blocked
    : reason === "archived" ? messages.archived
    : reason === "suspended" ? messages.suspended
    : messages.generic;

  return (
    <AuthShell>
      <div className="space-y-4 text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive" aria-hidden>
          <LockIcon className="size-5" />
        </span>
        <h1 className="font-display text-[2rem] leading-tight font-semibold">{m.auth.inactiveTitle}</h1>
        <p className="text-sm text-muted-foreground">{text}</p>
        <p className="text-xs text-muted-foreground">{m.auth.inactiveHint}</p>
        <SignOutButton variant="outline" className="pt-2" />
      </div>
    </AuthShell>
  );
}
