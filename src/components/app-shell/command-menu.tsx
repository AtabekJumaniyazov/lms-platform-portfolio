"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  CornerDownLeftIcon,
  KeyRoundIcon,
  LanguagesIcon,
  LogOutIcon,
  MonitorIcon,
  MoonIcon,
  SearchIcon,
  SunIcon,
  type LucideIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useLocaleSwitch } from "@/components/language-switcher";
import type { Role } from "@/lib/auth/roles";
import { searchItems } from "@/lib/nav";
import { cn, format } from "@/lib/utils";
import { localeNames, locales, m } from "@/i18n";
import { navGroups } from "./nav-config";

type Command = { id: string; label: string; keywords?: string; hint?: string; icon: LucideIcon; run: () => void };

/** Test ishlanayotganda qidiruv ochilmaydi (quiz-runner `data-exam` belgisini qoʻyadi). */
const examOpen = () => document.querySelector("[data-exam]") !== null;

/**
 * Boʻlim qidirish: yuqori qatordagi maydon yoki Ctrl+K (Mac: ⌘K). Rolga tegishli barcha boʻlimlar va
 * bir nechta amal (mavzu, til, parol, chiqish) klaviatura bilan ochiladi.
 */
export function CommandMenu({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      if (examOpen()) return;
      event.preventDefault();
      setOpen((value) => !value);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger
        className={cn(
          "exam-hide inline-flex items-center gap-2.5 rounded-full text-sm text-muted-foreground transition-colors",
          "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
          "max-lg:size-9 max-lg:justify-center max-lg:hover:bg-accent max-lg:hover:text-accent-foreground",
          "lg:h-9 lg:w-72 lg:border lg:bg-card lg:pr-1.5 lg:pl-3.5 lg:hover:border-primary/50 lg:hover:text-foreground",
        )}
      >
        <SearchIcon className="size-4 shrink-0" aria-hidden />
        <span className="max-lg:sr-only">{m.nav.search.open}</span>
        <kbd className="ml-auto hidden rounded-full bg-muted px-2 py-1 font-sans text-[11px] leading-none font-medium lg:inline">Ctrl K</kbd>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-lajvard-deep/45 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 dark:bg-black/60" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed top-[max(1rem,12dvh)] left-1/2 z-50 flex max-h-[min(32rem,76dvh)] w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 flex-col overflow-hidden rounded-[1.25rem] border bg-popover text-popover-foreground shadow-lg duration-150 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[0.98] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.98]"
        >
          <DialogPrimitive.Title className="sr-only">{m.nav.search.open}</DialogPrimitive.Title>
          <Palette role={role} close={() => setOpen(false)} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function Palette({ role, close }: { role: Role; close: () => void }) {
  const s = m.nav.search;
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const locale = useLocaleSwitch();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const id = useId();

  const go = (href: string) => () => {
    close();
    router.push(href);
  };
  const sections: Command[] = navGroups(role).flatMap((group) =>
    group.items.map((item) => ({
      id: item.href,
      label: item.label,
      keywords: group.label ?? undefined,
      hint: group.label ?? undefined,
      icon: item.icon,
      run: go(item.href),
    })),
  );
  const themes = [
    { value: "light", label: m.common.themeLight, icon: SunIcon },
    { value: "dark", label: m.common.themeDark, icon: MoonIcon },
    { value: "system", label: m.common.themeSystem, icon: MonitorIcon },
  ];
  const actions: Command[] = [
    ...themes
      .filter((x) => x.value !== (theme ?? "system"))
      .map((x) => ({
        id: `theme-${x.value}`,
        label: format(s.theme, { name: x.label }),
        icon: x.icon,
        run: () => {
          setTheme(x.value);
          close();
        },
      })),
    ...locales
      .filter((x) => x !== locale.current)
      .map((x) => ({
        id: `lang-${x}`,
        label: format(s.language, { name: localeNames[x] }),
        icon: LanguagesIcon,
        run: () => locale.choose(x),
      })),
    { id: "password", label: m.profile.changePassword, icon: KeyRoundIcon, run: go("/change-password") },
    { id: "sign-out", label: m.common.signOut, icon: LogOutIcon, run: () => (document.getElementById(`${id}-sign-out`) as HTMLFormElement | null)?.requestSubmit() },
  ];

  const lists = [
    { key: "sections", title: s.sections, items: searchItems(sections, query) },
    { key: "actions", title: s.actions, items: searchItems(actions, query) },
  ].filter((list) => list.items.length > 0);
  const flat = lists.flatMap((list) => list.items);
  const selected = Math.min(index, flat.length - 1);

  function select(next: number) {
    if (flat.length === 0) return;
    const wrapped = (next + flat.length) % flat.length;
    setIndex(wrapped);
    document.getElementById(`${id}-${wrapped}`)?.scrollIntoView({ block: "nearest" });
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown") select(selected + 1);
    else if (event.key === "ArrowUp") select(selected - 1);
    else if (event.key === "Enter") flat[selected]?.run();
    else return;
    event.preventDefault();
  }

  return (
    <>
      <div className="flex items-center gap-3 border-b px-4">
        <SearchIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          type="text"
          role="combobox"
          aria-expanded
          aria-controls={`${id}-list`}
          aria-activedescendant={flat.length > 0 ? `${id}-${selected}` : undefined}
          aria-label={s.open}
          placeholder={s.placeholder}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setIndex(0);
          }}
          onKeyDown={onKeyDown}
          autoComplete="off"
          spellCheck={false}
          className="h-13 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
        />
      </div>

      <div id={`${id}-list`} role="listbox" aria-label={s.open} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {lists.map((list) => (
          <div key={list.key} role="group" aria-labelledby={`${id}-${list.key}`} className="not-first:mt-2">
            <p id={`${id}-${list.key}`} className="px-3 py-1.5 text-xs text-muted-foreground">
              {list.title}
            </p>
            {list.items.map((item) => {
              const position = flat.indexOf(item);
              const on = position === selected;
              return (
                <div
                  key={item.id}
                  id={`${id}-${position}`}
                  role="option"
                  aria-selected={on}
                  onClick={item.run}
                  onPointerMove={() => {
                    if (!on) setIndex(position);
                  }}
                  className={cn(
                    "flex h-10 cursor-pointer items-center gap-3 rounded-xl px-3 text-sm font-medium",
                    on && "bg-primary text-primary-foreground",
                  )}
                >
                  <item.icon className={cn("size-4 shrink-0", !on && "text-muted-foreground")} aria-hidden />
                  <span className="min-w-0 truncate">{item.label}</span>
                  {on ? (
                    <CornerDownLeftIcon className="ml-auto size-3.5 shrink-0" aria-hidden />
                  ) : item.hint ? (
                    <span className="ml-auto shrink-0 text-xs font-normal text-muted-foreground">{item.hint}</span>
                  ) : null}
                </div>
              );
            })}
          </div>
        ))}
        {flat.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-balance text-muted-foreground" role="status">
            {format(s.empty, { query })}
          </p>
        ) : null}
      </div>

      <p aria-hidden className="hidden items-center gap-4 border-t px-4 py-2.5 text-xs text-muted-foreground lg:flex">
        <span><kbd className="font-sans font-medium text-foreground">↑ ↓</kbd> {s.move}</span>
        <span><kbd className="font-sans font-medium text-foreground">Enter</kbd> {s.select}</span>
        <span><kbd className="font-sans font-medium text-foreground">Esc</kbd> {s.close}</span>
      </p>
      <form id={`${id}-sign-out`} action="/auth/signout" method="post" hidden />
    </>
  );
}
