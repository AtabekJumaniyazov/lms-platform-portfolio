import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { Role } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";
import { getIntlLocale, m } from "@/i18n";
import type { Enums } from "@/types/database";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        <h1 className="font-display text-[1.875rem] leading-tight font-semibold text-balance">{title}</h1>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
}: {
  label: string;
  value: number | string;
  icon: LucideIcon;
  hint?: string;
}) {
  return (
    <Card className="gap-2 py-3.5 sm:gap-3 sm:py-4">
      <div className="flex items-start justify-between gap-2 px-4 sm:items-center sm:px-5">
        <p className="text-[13px] leading-snug text-muted-foreground sm:text-sm">{label}</p>
        <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground sm:size-8" aria-hidden>
          <Icon className="size-4" />
        </span>
      </div>
      <div className="px-4 sm:px-5">
        <p className="text-2xl font-semibold">{value}</p>
        {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
      </div>
    </Card>
  );
}

export function StatGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4", className)}>{children}</div>;
}

export function EmptyState({ icon: Icon, text, className }: { icon: LucideIcon; text: string; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 px-6 py-10 text-center", className)}>
      <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground" aria-hidden>
        <Icon className="size-5" />
      </span>
      <p className="max-w-sm text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

export function RoleBadge({ role }: { role: Role }) {
  return <Badge variant={role === "super_admin" ? "default" : "secondary"}>{m.roles[role]}</Badge>;
}

export function StatusBadge({ status }: { status: Enums<"user_status"> | Enums<"org_status"> }) {
  const variant = status === "active" ? "success" : status === "archived" ? "outline" : "destructive";
  return <Badge variant={variant}>{m.statuses[status]}</Badge>;
}

export function PageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="space-y-2">
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <StatGrid>
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[108px] rounded-xl" />
        ))}
      </StatGrid>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}

type DateFormatters = { date: Intl.DateTimeFormat; dateTime: Intl.DateTimeFormat };
const formatters = new Map<string, DateFormatters>();

/** Sana formatlari joriy til boʻyicha (Toshkent vaqti). */
function dateFormatters(): DateFormatters {
  const locale = getIntlLocale();
  let cached = formatters.get(locale);
  if (!cached) {
    const base = { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Tashkent" } as const;
    cached = {
      date: new Intl.DateTimeFormat(locale, base),
      dateTime: new Intl.DateTimeFormat(locale, { ...base, hour: "2-digit", minute: "2-digit" }),
    };
    formatters.set(locale, cached);
  }
  return cached;
}

export function formatDate(value: string | null): string {
  return value ? dateFormatters().date.format(new Date(value)) : m.common.none;
}

export function formatDateTime(value: string | null): string {
  return value ? dateFormatters().dateTime.format(new Date(value)) : m.common.never;
}
