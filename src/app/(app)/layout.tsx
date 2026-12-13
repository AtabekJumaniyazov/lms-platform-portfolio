import { Suspense } from "react";
import { Brand } from "@/components/brand";
import { DailyCheckin } from "@/components/arena/daily-checkin";
import { MobileNav } from "@/components/app-shell/mobile-nav";
import { NavLinks } from "@/components/app-shell/nav-links";
import { LanguageSwitcher } from "@/components/language-switcher";
import { UserMenu } from "@/components/app-shell/user-menu";
import { PageSkeleton } from "@/components/page";
import { ThemeToggle } from "@/components/theme-toggle";
import { Skeleton } from "@/components/ui/skeleton";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { getActiveArenaSession } from "@/lib/data/arena";
import { getPlatformName } from "@/lib/settings/data";
import { m } from "@/i18n";

/**
 * Ilova qobigʻi. Sessiyani oʻqish soʻrov vaqtida boʻladi, shuning uchun u
 * <Suspense> ichida: skelet darhol koʻrinadi, menyu va sahifa keyin oqib keladi.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: React.ReactNode }) {
  const [user, platformName] = await Promise.all([requireUser(), getPlatformName()]);
  // Ochiq arena sessiyasi boʻlsa — oʻquvchi faqat arenada boʻla oladi
  if (user.role === "student") {
    const active = await getActiveArenaSession(user.id);
    if (active) redirect(`/arena/play/${active.set_id}`);
  }
  const orgLabel = user.role === "super_admin" ? m.profile.platformOwner : user.organizationName;

  return (
    <div className="flex min-h-dvh">
      {user.role === "student" ? <DailyCheckin userId={user.id} /> : null}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex print:hidden">
        <div className="flex h-14 items-center px-5">
          <Brand name={platformName} />
        </div>
        <div aria-hidden className="girih-frieze mx-5 mb-2 text-primary/35" />
        <div className="flex-1 overflow-y-auto px-3 py-2">
          <NavLinks role={user.role} />
        </div>
        {orgLabel ? (
          <div className="border-t border-sidebar-border px-5 py-4">
            <p className="text-xs text-muted-foreground">{m.roles[user.role]}</p>
            <p className="mt-0.5 truncate text-sm font-medium" title={orgLabel}>
              {orgLabel}
            </p>
          </div>
        ) : null}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 print:hidden items-center gap-2 border-b bg-background/85 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70 sm:px-6">
          <MobileNav role={user.role} organizationName={orgLabel} brandName={platformName} />
          <Brand className="min-w-0 lg:hidden" name={platformName} />
          <div className="ml-auto flex items-center gap-1">
            <LanguageSwitcher />
            <ThemeToggle />
            <UserMenu fullName={user.fullName} username={user.username} roleLabel={m.roles[user.role]} />
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
        </main>
      </div>
    </div>
  );
}

function ShellSkeleton() {
  return (
    <div className="flex min-h-dvh" aria-busy="true">
      <aside className="hidden w-64 shrink-0 flex-col gap-2 border-r border-sidebar-border bg-sidebar p-5 lg:flex">
        <Skeleton className="mb-4 h-8 w-24" />
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-8" />
        ))}
      </aside>
      <div className="flex flex-1 flex-col">
        <div className="flex h-14 items-center justify-end gap-2 border-b px-6">
          <Skeleton className="size-8 rounded-full" />
          <Skeleton className="h-8 w-32" />
        </div>
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <PageSkeleton />
        </div>
      </div>
    </div>
  );
}
