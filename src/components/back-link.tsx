import Link from "next/link";
import { ArrowLeftIcon } from "lucide-react";

/** Yuqori sahifaga qaytish: doiradagi strelka va sahifa nomi. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="group/back inline-flex max-w-full items-center gap-2.5 rounded-full pr-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none print:hidden"
    >
      <span
        aria-hidden
        className="flex size-8 shrink-0 items-center justify-center rounded-full border bg-card transition-colors group-hover/back:border-primary group-hover/back:bg-primary group-hover/back:text-primary-foreground"
      >
        <ArrowLeftIcon className="size-4 transition-transform duration-200 group-hover/back:-translate-x-0.5" />
      </span>
      <span className="min-w-0 truncate">{label}</span>
    </Link>
  );
}
