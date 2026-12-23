import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { buildQuery, PAGE_SIZE } from "@/lib/data/filters";
import { pageWindow } from "@/lib/nav";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";

const cell =
  "flex h-8 min-w-8 items-center justify-center rounded-full px-2 text-sm font-medium tabular-nums transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none [&_svg]:size-4";

/** Sahifalash: "1–25, jami 120", sahifa raqamlari va oldingi/keyingi strelkalar (filtrlar saqlanadi). */
export function Pagination({
  pathname,
  page,
  total,
  query,
  pageSize = PAGE_SIZE,
}: {
  pathname: string;
  page: number;
  total: number;
  query: Record<string, string>;
  pageSize?: number;
}) {
  if (total === 0) return null;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const href = (p: number) => `${pathname}${buildQuery({ ...query, page: p })}`;

  return (
    <nav
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-2 pt-3"
      aria-label={format(m.common.pageOf, { page, pages })}
    >
      <p className="text-xs text-muted-foreground tabular-nums">{format(m.common.showing, { from, to, total })}</p>
      {pages > 1 ? (
        <ul className="flex items-center gap-0.5">
          <li>
            <Arrow href={page > 1 ? href(page - 1) : null} label={m.common.previous}>
              <ChevronLeftIcon aria-hidden />
            </Arrow>
          </li>
          {pageWindow(page, pages).map((n, i) => (
            <li key={n === "gap" ? `gap-${i}` : n}>
              {n === "gap" ? (
                <span aria-hidden className={cn(cell, "text-muted-foreground")}>
                  …
                </span>
              ) : (
                <Link
                  href={href(n)}
                  scroll={false}
                  aria-current={n === page ? "page" : undefined}
                  className={cn(cell, n === page ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-accent-foreground")}
                >
                  {n}
                </Link>
              )}
            </li>
          ))}
          <li>
            <Arrow href={page < pages ? href(page + 1) : null} label={m.common.next}>
              <ChevronRightIcon aria-hidden />
            </Arrow>
          </li>
        </ul>
      ) : null}
    </nav>
  );
}

/** Oldingi / keyingi sahifa; chetki sahifada oʻchgan holda turadi. */
function Arrow({ href, label, children }: { href: string | null; label: string; children: React.ReactNode }) {
  return href ? (
    <Link href={href} scroll={false} aria-label={label} title={label} className={cn(cell, "hover:bg-accent hover:text-accent-foreground")}>
      {children}
    </Link>
  ) : (
    <span aria-hidden className={cn(cell, "opacity-35")}>
      {children}
    </span>
  );
}
