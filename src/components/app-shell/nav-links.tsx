"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";
import { m } from "@/i18n";
import { navForRole } from "./nav-config";

function isActive(pathname: string, href: string, also: string[] = []): boolean {
  // Boʻlim bosh sahifasi (/admin) faqat aynan oʻzida faol boʻladi
  const isSectionRoot = href.split("/").length === 2;
  if (isSectionRoot) return pathname === href;
  return [href, ...also].some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function NavLinks({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label={m.common.menu} className="grid gap-0.5">
      {navForRole(role).map(({ href, label, icon: Icon, soon, also }) =>
        soon ? (
          <span
            key={href}
            aria-disabled="true"
            className="flex cursor-default items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/45"
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 truncate">{label}</span>
            <span className="ml-auto shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium tracking-wide whitespace-nowrap text-muted-foreground uppercase">
              {m.common.comingSoon}
            </span>
          </span>
        ) : (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={isActive(pathname, href, also) ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors",
              "hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
              "aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 truncate">{label}</span>
          </Link>
        ),
      )}
    </nav>
  );
}
