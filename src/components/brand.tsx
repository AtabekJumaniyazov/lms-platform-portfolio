import { cn } from "@/lib/utils";
import { m } from "@/i18n";

/**
 * Tamgʻa: sakkiz qirrali girih yulduzi (Xorazm koshinlaridagi "xotam"), ichida
 * kichik yulduz. Bitta chiziq qalinligida chizilgan SVG — har qanday oʻlchamda aniq.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path fillRule="evenodd" fill="currentColor" d="M16.00 2.00 20.10 6.10 25.90 6.10 25.90 11.90 30.00 16.00 25.90 20.10 25.90 25.90 20.10 25.90 16.00 30.00 11.90 25.90 6.10 25.90 6.10 20.10 2.00 16.00 6.10 11.90 6.10 6.10 11.90 6.10Z M16.00 9.80 17.82 11.62 20.38 11.62 20.38 14.18 22.20 16.00 20.38 17.82 20.38 20.38 17.82 20.38 16.00 22.20 14.18 20.38 11.62 20.38 11.62 17.82 9.80 16.00 11.62 14.18 11.62 11.62 14.18 11.62Z" />
    </svg>
  );
}

/** Oʻsha yulduzning toʻldirilgan shakli — navigatsiyada faol boʻlim belgisi. */
export function StarShape({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path
        fill="currentColor"
        d="M16 2 20.1 6.1 25.9 6.1 25.9 11.9 30 16 25.9 20.1 25.9 25.9 20.1 25.9 16 30 11.9 25.9 6.1 25.9 6.1 20.1 2 16 6.1 11.9 6.1 6.1 11.9 6.1Z"
      />
    </svg>
  );
}

/** Logotip va platforma nomi (nom sozlamalardan keladi; berilmasa — standart). */
export function Brand({
  className,
  markClassName,
  nameClassName,
  inverted = false,
  name,
}: {
  className?: string;
  markClassName?: string;
  nameClassName?: string;
  inverted?: boolean;
  name?: string;
}) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <BrandMark className={cn("size-8 shrink-0", inverted ? "text-zar-bright" : "text-primary", markClassName)} />
      <span className={cn("font-display min-w-0 truncate text-[1.2rem] leading-none font-semibold", nameClassName)}>
        {name ?? m.common.appName}
      </span>
    </span>
  );
}
