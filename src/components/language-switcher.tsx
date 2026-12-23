"use client";

import { useEffect, useTransition } from "react";
import { CheckIcon, LanguagesIcon, Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { getLocale, localeNames, locales, m, type Locale } from "@/i18n";
import { setLocaleAction } from "@/i18n/actions";

/** Tilni almashtirish. Tanlangach sahifa toʻliq qayta yuklanadi — barcha matnlar yangi tilda chiziladi. */
export function useLocaleSwitch(): { current: Locale; pending: boolean; choose: (locale: Locale) => void } {
  const [pending, startTransition] = useTransition();
  const current = getLocale();
  return {
    current,
    pending,
    choose: (locale) => {
      if (locale === current) return;
      startTransition(async () => {
        const result = await setLocaleAction(locale);
        if (result.ok) window.location.reload();
      });
    },
  };
}

/** Interfeys tili (yuqori qator va kirish sahifasi). */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { current, pending, choose } = useLocaleSwitch();

  // Server <html lang> ni build paytida qoʻyadi — haqiqiy tilni shu yerda tuzatamiz
  useEffect(() => {
    document.documentElement.lang = current;
  }, [current]);

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={cn("gap-1.5 rounded-full px-2.5 text-xs font-semibold uppercase", className)}
        >
          {pending ? <Loader2Icon className="animate-spin" /> : <LanguagesIcon />}
          <span className="sr-only">{m.common.language}:</span>
          {current}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {locales.map((locale) => (
          <DropdownMenuItem key={locale} onSelect={() => choose(locale)} lang={locale}>
            <CheckIcon className={locale === current ? "opacity-100" : "opacity-0"} aria-hidden />
            {localeNames[locale]}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
