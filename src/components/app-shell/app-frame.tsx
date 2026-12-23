import { Brand } from "@/components/brand";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Skeleton } from "@/components/ui/skeleton";
import { PageSkeleton } from "@/components/page";
import type { Role } from "@/lib/auth/roles";
import { m } from "@/i18n";
import { CommandMenu } from "./command-menu";
import { Dock } from "./dock";
import { RailToggle } from "./rail-toggle";
import { Sidebar } from "./sidebar";
import { UserMenu } from "./user-menu";

const container = "mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8";

/**
 * Ilova ramkasi — faqat koʻrinish, maʼlumot layout.tsx dan keladi. Kompyuterda chap panel va
 * qidiruvli yuqori qator, telefonda pastki menyu.
 */
export function AppFrame({
  role,
  fullName,
  username,
  orgLabel,
  platformName,
  children,
}: {
  role: Role;
  fullName: string;
  username: string;
  orgLabel: string | null;
  platformName: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="fixed top-3 left-3 z-[60] -translate-y-20 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-lg focus:translate-y-0"
      >
        {m.nav.skip}
      </a>
      <Sidebar role={role} brandName={platformName} orgLabel={orgLabel} />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Chiziq oʻrniga soʻnish: surilgan matn qator ostida asta yoʻqoladi (backdrop-blur zaif kompyuterni sekinlashtiradi) */}
        <header className="sticky top-0 z-30 bg-linear-to-b from-background from-75% to-transparent print:hidden">
          <div className={`${container} flex h-14 items-center gap-2`}>
            <Brand className="mr-auto min-w-0 lg:hidden" name={platformName} />
            <RailToggle />
            <CommandMenu role={role} />
            <div className="flex items-center gap-1 lg:ml-auto">
              <LanguageSwitcher className="max-lg:hidden" />
              <ThemeToggle className="max-lg:hidden" />
              <UserMenu fullName={fullName} username={username} roleLabel={m.roles[role]} />
            </div>
          </div>
        </header>
        <main id="main" tabIndex={-1} className={`${container} flex-1 pt-4 pb-28 outline-none lg:pt-5 lg:pb-10`}>
          {children}
        </main>
      </div>
      <Dock role={role} orgLabel={orgLabel} />
    </div>
  );
}

/** Sessiya oʻqilguncha: panel oʻz joyida va rangida turadi, shuning uchun sahifa sakramaydi. */
export function AppFrameSkeleton() {
  return (
    <div className="flex min-h-dvh" aria-busy="true">
      <div className="hidden h-dvh w-(--nav-w) shrink-0 p-3 pr-0 lg:block">
        <div className="flex h-full flex-col gap-2 rounded-[1.25rem] bg-sidebar p-4">
          <Skeleton className="mb-5 h-8 w-28 max-w-full bg-white/15" />
          {Array.from({ length: 7 }, (_, i) => (
            <Skeleton key={i} className="h-8 bg-white/10" />
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className={`${container} flex h-14 items-center justify-between gap-2`}>
          <Skeleton className="h-9 w-28 rounded-full lg:w-72" />
          <Skeleton className="size-9 rounded-full lg:w-40" />
        </div>
        <div className={`${container} pt-4 pb-28 lg:pt-5 lg:pb-10`}>
          <PageSkeleton />
        </div>
      </div>
      <div className="fixed inset-x-3 bottom-3 mx-auto h-[3.9375rem] max-w-md rounded-[1.5rem] bg-sidebar lg:hidden" />
    </div>
  );
}
