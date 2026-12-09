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
import { getLocale, localeNames, locales, m, type Locale } from "@/i18n";
import { setLocaleAction } from "@/i18n/actions";

/** Interfeys tili. Tanlangach sahifa toʻliq qayta yuklanadi — barcha matnlar yangi tilda chiziladi. */
export function LanguageSwitcher() {
  const [pending, startTransition] = useTransition();
  const current = getLocale();

  // Server <html lang> ni build paytida qoʻyadi — haqiqiy tilni shu yerda tuzatamiz
  useEffect(() => {
    document.documentElement.lang = current;
  }, [current]);

  function choose(locale: Locale) {
    if (locale === current) return;
    startTransition(async () => {
      const result = await setLocaleAction(locale);
      if (result.ok) window.location.reload();
    });
  }

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-1.5 px-2 text-xs font-semibold uppercase" aria-label={m.common.language}>
          {pending ? <Loader2Icon className="animate-spin" /> : <LanguagesIcon />}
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
