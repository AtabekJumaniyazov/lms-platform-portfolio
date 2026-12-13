import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeftIcon, ShieldCheckIcon } from "lucide-react";
import { AuthShell } from "@/components/auth-shell";
import { SignOutButton } from "@/components/sign-out-button";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";
import { ChangePasswordForm } from "./change-password-form";

export const generateMetadata = localizedMetadata(() => ({ title: m.auth.changePasswordTitle }));

export default function ChangePasswordPage() {
  return (
    <Suspense>
      <ChangePasswordContent />
    </Suspense>
  );
}

async function ChangePasswordContent() {
  const session = await getSession();
  if (session.kind === "anonymous") redirect("/login");
  if (session.kind === "orphan") redirect("/inactive");
  const { user } = session;
  if (user.status !== "active") redirect(`/inactive?reason=${user.status}`);
  const forced = user.mustChangePassword;

  return (
    <AuthShell>
      <div className="mb-8 space-y-3">
        <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary" aria-hidden>
          <ShieldCheckIcon className="size-5" />
        </span>
        <h1 className="font-display text-[2rem] leading-tight font-semibold">
          {forced ? m.auth.forcedTitle : m.auth.changePasswordTitle}
        </h1>
        <p className="text-sm text-muted-foreground">{forced ? m.auth.forcedSubtitle : m.auth.changePasswordSubtitle}</p>
        <p className="text-sm">
          <span className="font-medium">{user.fullName}</span>{" "}
          <span className="text-muted-foreground">({user.username})</span>
        </p>
      </div>
      <ChangePasswordForm forced={forced} />
      <div className="mt-6">
        {forced ? (
          <SignOutButton />
        ) : (
          <Button asChild variant="ghost" className="w-full">
            <Link href="/profile">
              <ArrowLeftIcon /> {m.common.back}
            </Link>
          </Button>
        )}
      </div>
    </AuthShell>
  );
}
