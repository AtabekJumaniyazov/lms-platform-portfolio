"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { LayoutGridIcon, MonitorIcon, MoonIcon, SunIcon, XIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { StarShape } from "@/components/brand";
import { useLocaleSwitch } from "@/components/language-switcher";
import { useIndicator, useIntent } from "@/components/nav/use-indicator";
import type { Role } from "@/lib/auth/roles";
import { activeHref } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { localeNames, locales, m } from "@/i18n";
import { dockForRole, navForRole, navGroups } from "./nav-config";

const MENU = "menu";

const slot =
  "relative flex w-full flex-col items-center pt-[0.6875rem] pb-2.5 text-[11px] leading-none font-medium transition-colors duration-200 rounded-2xl focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none";

/**
 * Telefon va planshetdagi pastki menyu: toʻrtta asosiy boʻlim va "Menyu" (barcha boʻlimlar oynasi).
 * Faol belgi — ikonka ortidagi sakkiz qirrali yulduz, boʻlimdan boʻlimga aylanib oʻtadi.
 * Test ishlanayotganda koʻrinmaydi (.exam-hide).
 */
export function Dock({ role, orgLabel }: { role: Role; orgLabel: string | null }) {
  const pathname = usePathname();
  const { intent, setIntent } = useIntent(pathname);
  const [open, setOpen] = useState(false);
  const items = dockForRole(role);
  const active = activeHref(navForRole(role), pathname);
  const target = intent ?? active;
  const step = items.findIndex((item) => item.href === target);
  const current = open || step < 0 ? MENU : target;
  const track = useIndicator<HTMLDivElement>(current);

  // Planshet burilib keng ekranga oʻtsa, bu oyna yashirinadi — ochiq qolib sahifani toʻsib qoʻymasin
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 64rem)");
    const close = () => setOpen(false);
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, []);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <nav
        aria-label={m.common.menu}
        className="exam-hide fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-[1.5rem] bg-sidebar px-1.5 text-sidebar-foreground shadow-lg ring-1 ring-sidebar-border lg:hidden print:hidden"
      >
        <div ref={track} className="nav-track relative">
          <span
            aria-hidden
            className="nav-indicator absolute top-0 left-0 flex w-(--ind-w) translate-x-(--ind-x) justify-center text-sidebar-accent"
          >
            <span
              data-pending={intent ? "" : undefined}
              style={{ "--nav-step": step < 0 ? items.length : step } as React.CSSProperties}
              className="nav-star mt-px block size-10"
            >
              <StarShape className="size-full" />
            </span>
          </span>
          <ul className="grid grid-cols-5">
            {items.map(({ href, label, icon: Icon }) => {
              const on = href === current;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onNavigate={() => setIntent(href)}
                    aria-current={href === active ? "page" : undefined}
                    data-nav-active={on ? "" : undefined}
                    className={cn(slot, on && "text-white")}
                  >
                    <Icon className={cn("size-5 transition-colors duration-200", on && "text-sidebar-accent-foreground")} aria-hidden />
                    <span className="mt-[0.6875rem] max-w-full truncate pb-px">{label}</span>
                  </Link>
                </li>
              );
            })}
            <li>
              <DialogPrimitive.Trigger
                data-nav-active={current === MENU ? "" : undefined}
                className={cn(slot, current === MENU && "text-white")}
              >
                <LayoutGridIcon
                  className={cn("size-5 transition-colors duration-200", current === MENU && "text-sidebar-accent-foreground")}
                  aria-hidden
                />
                <span className="mt-[0.6875rem] pb-px">{m.common.menu}</span>
              </DialogPrimitive.Trigger>
            </li>
          </ul>
        </div>
      </nav>

      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-lajvard-deep/45 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 lg:hidden dark:bg-black/60" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[88dvh] max-w-lg flex-col rounded-t-[1.75rem] border-t bg-background shadow-lg duration-250 ease-(--ease-glide) data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom motion-reduce:animate-none lg:hidden"
        >
          <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
            <div className="min-w-0">
              <DialogPrimitive.Title className="font-display text-xl leading-tight font-semibold">{m.nav.more}</DialogPrimitive.Title>
              {orgLabel ? <p className="truncate text-xs text-muted-foreground">{orgLabel}</p> : null}
            </div>
            <DialogPrimitive.Close
              aria-label={m.common.close}
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <XIcon className="size-4" aria-hidden />
            </DialogPrimitive.Close>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <nav aria-label={m.nav.more} className="space-y-3 pt-1">
              {navGroups(role).map((group) => (
                <div key={group.key}>
                  {group.label ? (
                    <p id={`menu-${group.key}`} className="px-2 pb-1 text-xs text-muted-foreground">
                      {group.label}
                    </p>
                  ) : null}
                  <ul className="grid grid-cols-3 gap-0.5 min-[375px]:grid-cols-4" aria-labelledby={group.label ? `menu-${group.key}` : undefined}>
                    {group.items.map(({ href, label, icon: Icon }) => {
                      const on = href === target;
                      return (
                        <li key={href}>
                          <Link
                            href={href}
                            onNavigate={() => {
                              setIntent(href);
                              setOpen(false);
                            }}
                            aria-current={href === active ? "page" : undefined}
                            className="flex h-full flex-col items-center gap-2 rounded-2xl px-0.5 py-2.5 text-center text-[11px] leading-tight font-medium transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                          >
                            <span className="relative flex size-12 items-center justify-center" aria-hidden>
                              <StarShape className={cn("absolute inset-0 size-full", on ? "text-primary" : "text-accent")} />
                              <Icon className={cn("relative size-5", on ? "text-primary-foreground" : "text-accent-foreground")} />
                            </span>
                            <span className={cn("max-w-full text-balance", on && "text-primary")}>{label}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>
            <Preferences />
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Til va mavzu — telefonda yuqori qatorni band qilmasligi uchun menyu oynasida. */
function Preferences() {
  const locale = useLocaleSwitch();
  const { theme, setTheme } = useTheme();
  const themes = [
    { value: "light", label: m.common.themeLight, icon: SunIcon },
    { value: "dark", label: m.common.themeDark, icon: MoonIcon },
    { value: "system", label: m.common.themeSystem, icon: MonitorIcon },
  ];
  const option = (on: boolean) =>
    cn(
      "flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full text-xs font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
      on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
    );
  return (
    <div className="mt-5 grid grid-cols-1 gap-2 border-t px-2 pt-4 sm:grid-cols-2">
      <div role="group" aria-label={m.common.language} className="flex rounded-full bg-muted p-1">
        {locales.map((x) => (
          <button
            key={x}
            type="button"
            lang={x}
            title={localeNames[x]}
            aria-pressed={x === locale.current}
            disabled={locale.pending}
            onClick={() => locale.choose(x)}
            className={cn(option(x === locale.current), "uppercase")}
          >
            {x}
            <span className="sr-only">, {localeNames[x]}</span>
          </button>
        ))}
      </div>
      <div role="group" aria-label={m.common.theme} className="flex rounded-full bg-muted p-1">
        {themes.map((x) => {
          const on = x.value === (theme ?? "system");
          return (
            <button key={x.value} type="button" aria-pressed={on} onClick={() => setTheme(x.value)} className={option(on)}>
              <x.icon className="size-4" aria-hidden /> {x.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
