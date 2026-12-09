"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2Icon, SearchIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { buildQuery } from "@/lib/data/filters";

export type ToolbarDate = {
  /** URL parametri nomi, masalan "from". Qiymat — YYYY-MM-DD yoki boʻsh. */
  name: string;
  label: string;
  value: string;
};

export type ToolbarSelect = {
  /** URL parametri nomi, masalan "role", "status", "course". */
  name: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
};

/**
 * Qidiruv va filtrlar. Holat URL'da saqlanadi (havolani ulashish, orqaga qaytish
 * ishlaydi); har oʻzgarishda sahifa raqami 1 ga qaytadi.
 * placeholder berilmasa — qidiruv maydoni koʻrsatilmaydi (faqat filtrlar).
 * keep — toolbar boshqarmaydigan, lekin saqlanishi kerak boʻlgan parametrlar.
 */
export function ListToolbar({
  q = "",
  placeholder,
  selects = [],
  dates = [],
  keep = {},
}: {
  q?: string;
  placeholder?: string;
  selects?: ToolbarSelect[];
  dates?: ToolbarDate[];
  keep?: Record<string, string>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [search, setSearch] = useState(q);
  const [selected, setSelected] = useState<Record<string, string>>(() =>
    Object.fromEntries([...selects, ...dates].map((s) => [s.name, s.value])),
  );

  // keep obyekti har renderda yangi boʻlmasligi uchun satr koʻrinishida kuzatiladi
  const keepKey = JSON.stringify(keep);
  const navigate = useCallback(
    (nextSearch: string, nextSelected: Record<string, string>) => {
      const query = buildQuery({
        ...(JSON.parse(keepKey) as Record<string, string>),
        q: nextSearch.trim(),
        ...nextSelected,
      });
      startTransition(() => router.replace(`${pathname}${query}`, { scroll: false }));
    },
    [pathname, router, keepKey],
  );

  // Yozish toʻxtagach (350 ms) qidiradi
  useEffect(() => {
    if (search.trim() === q.trim()) return;
    const timer = setTimeout(() => navigate(search, selected), 350);
    return () => clearTimeout(timer);
  }, [search, q, selected, navigate]);

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      {placeholder !== undefined ? (
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          {pending ? (
            <Loader2Icon
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
              aria-hidden
            />
          ) : (
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
          )}
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") navigate(search, selected);
            }}
            placeholder={placeholder}
            aria-label={placeholder}
            className="pl-9"
            maxLength={80}
          />
        </div>
      ) : pending ? (
        <Loader2Icon className="size-4 animate-spin text-muted-foreground sm:order-last" aria-hidden />
      ) : null}
      {selects.map((select) => (
        <NativeSelect
          key={select.name}
          aria-label={select.label}
          value={selected[select.name] ?? ""}
          wrapperClassName="sm:w-52"
          onChange={(event) => {
            const next = { ...selected, [select.name]: event.target.value };
            setSelected(next);
            navigate(search, next);
          }}
        >
          {select.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </NativeSelect>
      ))}
      {dates.map((date) => (
        <label key={date.name} className="flex items-center gap-2 text-sm text-muted-foreground">
          <span className="shrink-0">{date.label}</span>
          <Input
            type="date"
            value={selected[date.name] ?? ""}
            max="9999-12-31"
            className="w-auto sm:w-40"
            onChange={(event) => {
              const next = { ...selected, [date.name]: event.target.value };
              setSelected(next);
              navigate(search, next);
            }}
          />
        </label>
      ))}
    </div>
  );
}
