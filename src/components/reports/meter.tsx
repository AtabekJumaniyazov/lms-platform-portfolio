import { cn } from "@/lib/utils";

/** Ingichka foiz chizigʻi: toʻldirilgan qism va oʻsha rangning ochiq izi (dataviz: meter). */
export function Meter({ value, className }: { value: number | null; className?: string }) {
  const width = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div className={cn("h-1.5 w-full min-w-12 overflow-hidden rounded-full bg-series-1/15", className)} aria-hidden>
      <div className="h-full rounded-full bg-series-1" style={{ width: `${width}%` }} />
    </div>
  );
}
