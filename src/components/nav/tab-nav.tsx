"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useIndicator, useIntent } from "./use-indicator";

export type TabItem = {
  key: string;
  href: string;
  label: string;
  icon?: React.ReactNode;
  /** Yorliq yonidagi son (masalan topshiriqlar soni). */
  count?: number;
};

/**
 * Sahifa ichidagi yorliqlar — butun saytda bitta koʻrinish. Har yorliq oddiy havola (URL oʻzgaradi),
 * faol belgi yorliqlar orasida siljiydi. Tor ekranda gorizontal suriladi.
 */
export function TabNav({
  id,
  label,
  items,
  active,
  className,
}: {
  /** Qatorning doimiy nomi: boshqa sahifadagi oʻsha qator belgini eski joyidan siljitadi. */
  id: string;
  label: string;
  items: TabItem[];
  active: string;
  className?: string;
}) {
  const { intent, setIntent } = useIntent(active);
  const current = intent ?? active;
  const track = useIndicator<HTMLDivElement>(current, id);
  const scroller = useRef<HTMLElement>(null);

  // Tor ekranda faol yorliq koʻrinib tursin
  useEffect(() => {
    const box = scroller.current;
    const el = box?.querySelector<HTMLElement>("[data-nav-active]");
    if (box && el) box.scrollLeft = el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2;
  }, [current]);

  return (
    <nav
      ref={scroller}
      aria-label={label}
      className={cn("no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0 print:hidden", className)}
    >
      <div ref={track} className="nav-track group/track relative inline-flex rounded-full border bg-muted p-1">
        <span
          aria-hidden
          data-pending={intent ? "" : undefined}
          className="nav-indicator absolute inset-y-1 left-0 w-(--ind-w) translate-x-(--ind-x) rounded-full bg-primary data-pending:animate-pulse"
        />
        <ul className="flex gap-0.5">
          {items.map((item) => {
            const on = item.key === current;
            return (
              <li key={item.key}>
                <Link
                  href={item.href}
                  onNavigate={() => setIntent(item.key)}
                  aria-current={item.key === active ? "page" : undefined}
                  data-nav-active={on ? "" : undefined}
                  className={cn(
                    "relative flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-medium whitespace-nowrap transition-colors duration-200",
                    "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none [&_svg]:size-4 [&_svg]:shrink-0",
                    on
                      ? "bg-primary text-primary-foreground group-data-placed/track:bg-transparent"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {item.icon}
                  {item.label}
                  {item.count === undefined ? null : (
                    <span
                      className={cn(
                        "rounded-full px-1.5 text-xs tabular-nums transition-colors duration-200",
                        on ? "bg-primary-foreground/20" : "bg-foreground/8",
                      )}
                    >
                      {item.count}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
