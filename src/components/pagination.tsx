import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildQuery, PAGE_SIZE } from "@/lib/data/filters";
import { format } from "@/lib/utils";
import { m } from "@/i18n";

/** Sahifalash: "1–25, jami 120" va oldingi/keyingi havolalar (filtrlar saqlanadi). */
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
    <nav className="flex items-center justify-between gap-3 px-2 pt-3" aria-label={format(m.common.pageOf, { page, pages })}>
      <p className="text-xs text-muted-foreground tabular-nums">{format(m.common.showing, { from, to, total })}</p>
      {pages > 1 ? (
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground tabular-nums">{format(m.common.pageOf, { page, pages })}</span>
          {page > 1 ? (
            <Button asChild variant="outline" size="sm">
              <Link href={href(page - 1)} scroll={false}>
                <ChevronLeftIcon /> {m.common.previous}
              </Link>
            </Button>
          ) : (
            <Button variant="outline" size="sm" disabled>
              <ChevronLeftIcon /> {m.common.previous}
            </Button>
          )}
          {page < pages ? (
            <Button asChild variant="outline" size="sm">
              <Link href={href(page + 1)} scroll={false}>
                {m.common.next} <ChevronRightIcon />
              </Link>
            </Button>
          ) : (
            <Button variant="outline" size="sm" disabled>
              {m.common.next} <ChevronRightIcon />
            </Button>
          )}
        </div>
      ) : null}
    </nav>
  );
}
