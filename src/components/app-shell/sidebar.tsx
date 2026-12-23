"use client";

import { useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand, StarShape } from "@/components/brand";
import { useIndicator, useIntent } from "@/components/nav/use-indicator";
import type { Role } from "@/lib/auth/roles";
import { activeHref } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { m } from "@/i18n";
import { navGroups } from "./nav-config";

/**
 * Kompyuterdagi chap panel: lajvard koshin devor, boʻlimlar guruhlarga ajratilgan. Faol boʻlim —
 * ganch rangli plitka, unda sakkiz qirrali yulduz: boʻlim almashganda aylanib siljiydi, sahifa
 * kutilayotganda aylanib turadi. Yigʻilganda (rail) yulduzning oʻzi ikonka ortiga oʻtadi.
 */
export function Sidebar({ role, brandName, orgLabel }: { role: Role; brandName: string; orgLabel: string | null }) {
  const pathname = usePathname();
  const { intent, setIntent } = useIntent(pathname);
  const groups = navGroups(role);
  const items = groups.flatMap((group) => group.items);
  const active = activeHref(items, pathname);
  const current = intent ?? active;
  const step = items.findIndex((item) => item.href === current);
  const track = useIndicator<HTMLElement>(current);
  const tip = useRef<HTMLSpanElement>(null);

  // Yigʻilgan panelda boʻlim nomi yonida chiqadi. Bitta yozuv — sichqoncha yoki fokus ortidan yuradi.
  function showTip(event: React.SyntheticEvent<HTMLElement>, label: string) {
    const el = tip.current;
    const host = el?.offsetParent?.getBoundingClientRect();
    if (!el || !host) return;
    const box = event.currentTarget.getBoundingClientRect();
    el.textContent = label;
    el.style.top = `${box.top + box.height / 2 - host.top}px`;
    el.dataset.show = "";
  }
  const hideTip = () => {
    if (tip.current) delete tip.current.dataset.show;
  };

  return (
    <aside
      data-long={items.length > 12 ? "" : undefined}
      className="exam-hide-proctored sticky top-0 z-40 hidden h-dvh w-(--nav-w) shrink-0 p-3 pr-0 transition-[width] duration-200 ease-(--ease-glide) motion-reduce:transition-none lg:block print:hidden"
    >
      <div className="relative flex h-full flex-col overflow-hidden rounded-[1.25rem] bg-sidebar text-sidebar-foreground shadow-lg dark:ring-1 dark:ring-sidebar-border">
        {/* Panel etagidagi girih — yuqoriga qarab soʻnadi */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-72 [mask-image:linear-gradient(to_top,black,transparent)]">
          <div className="girih size-full text-white/[0.09] [--girih-size:72px]" />
        </div>

        <Link
          href={items[0].href}
          onNavigate={() => setIntent(items[0].href)}
          aria-label={brandName}
          className="relative m-2 flex h-12 shrink-0 short:my-1 items-center rounded-xl px-3 focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none rail:justify-center rail:px-0"
        >
          <Brand name={brandName} className="min-w-0 text-white" markClassName="text-white" nameClassName="rail:hidden" />
        </Link>

        <div className="nav-scroll no-scrollbar relative min-h-0 flex-1 overflow-y-auto px-2 pt-1 pb-6 short:pb-4">
          <nav ref={track} aria-label={m.common.menu} className="nav-track group/track relative" onPointerLeave={hideTip}>
            <span
              aria-hidden
              className="nav-indicator absolute inset-x-0 top-0 h-(--ind-h) translate-y-(--ind-y) rounded-xl bg-sidebar-accent text-primary rail:bg-transparent rail:text-sidebar-accent dark:text-sidebar-accent-foreground dark:rail:text-sidebar-accent"
            >
              <span
                data-pending={intent ? "" : undefined}
                style={{ "--nav-step": step } as React.CSSProperties}
                className="nav-star absolute top-1/2 right-3 block size-3.5 -translate-y-1/2 rail:right-1/2 rail:size-12 rail:translate-x-1/2"
              >
                <StarShape className="size-full" />
              </span>
            </span>

            {groups.map((group) => (
              <div key={group.key} className="mt-4 first:mt-0 short:mt-2">
                {group.label ? (
                  <>
                    <p id={`nav-${group.key}`} className="px-3 pb-1 text-xs text-sidebar-muted rail:sr-only">
                      {group.label}
                    </p>
                    <span aria-hidden className="mx-3 mb-2.5 hidden h-px bg-sidebar-border rail:block" />
                  </>
                ) : null}
                <ul className="grid gap-0.5" aria-labelledby={group.label ? `nav-${group.key}` : undefined}>
                  {group.items.map(({ href, label, icon: Icon }) => {
                    const on = href === current;
                    return (
                      <li key={href}>
                        <Link
                          href={href}
                          onNavigate={() => {
                            setIntent(href);
                            hideTip();
                          }}
                          onPointerEnter={(event) => showTip(event, label)}
                          onFocus={(event) => showTip(event, label)}
                          onBlur={hideTip}
                          aria-current={href === active ? "page" : undefined}
                          data-nav-active={on ? "" : undefined}
                          className={cn(
                            "relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors duration-200 short:h-9",
                            "focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none rail:justify-center rail:px-0",
                            on
                              ? "bg-sidebar-accent text-sidebar-accent-foreground group-data-placed/track:bg-transparent"
                              : "hover:bg-sidebar-hover hover:text-white",
                          )}
                        >
                          <Icon className="size-[1.125rem] shrink-0" aria-hidden />
                          <span className="min-w-0 truncate pr-5 rail:sr-only">{label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        {orgLabel ? (
          <div className="relative border-t border-sidebar-border px-5 py-3.5 rail:hidden short:hidden">
            <p className="text-xs text-sidebar-muted">{m.roles[role]}</p>
            <p className="mt-0.5 truncate text-sm font-medium text-white" title={orgLabel}>
              {orgLabel}
            </p>
          </div>
        ) : null}
      </div>

      <span
        ref={tip}
        aria-hidden
        className="pointer-events-none absolute left-full z-50 ml-2 hidden -translate-y-1/2 rounded-lg border bg-popover px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-popover-foreground opacity-0 shadow-lg transition-[top,opacity] duration-150 data-show:opacity-100 rail:block"
      />
    </aside>
  );
}
