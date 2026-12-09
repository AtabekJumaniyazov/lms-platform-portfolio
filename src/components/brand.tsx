import { GraduationCapIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { m } from "@/i18n";

/** Logotip va platforma nomi (nom sozlamalardan keladi; berilmasa — standart). */
export function Brand({ className, inverted = false, name }: { className?: string; inverted?: boolean; name?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5 font-semibold tracking-tight", className)}>
      <span
        className={cn(
          "flex size-8 items-center justify-center rounded-lg",
          inverted ? "bg-white/15 text-white" : "bg-primary text-primary-foreground",
        )}
        aria-hidden
      >
        <GraduationCapIcon className="size-[18px]" />
      </span>
      <span className="min-w-0 truncate text-base">{name ?? m.common.appName}</span>
    </span>
  );
}
