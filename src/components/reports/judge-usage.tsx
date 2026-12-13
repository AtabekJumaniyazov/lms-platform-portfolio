import { CpuIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";

/** Oylik bepul limit (onlinecompiler.io Free — 100 000). JUDGE0_MONTHLY_LIMIT bilan oʻzgartiriladi. */
function monthlyLimit(): number {
  const v = Number(process.env.JUDGE0_MONTHLY_LIMIT);
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : 100_000;
}

/** Kompilyator sarfi kartasi (super admin va admin). Xato boʻlsa — koʻrsatilmaydi. */
export async function JudgeUsageCard() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("judge_usage_summary");
  if (error || !data || typeof data !== "object" || Array.isArray(data)) return null;
  const o = data as Record<string, unknown>;
  const used = Number(o.month_runs) || 0;
  const today = Number(o.today_runs) || 0;
  const passed = Math.max(1, Number(o.days_passed) || 1);
  const days = Math.max(passed, Number(o.days_in_month) || 30);
  const limit = monthlyLimit();
  const pct = Math.min(100, Math.round((used / limit) * 100));
  const forecast = Math.round((used / passed) * days);
  const nf = new Intl.NumberFormat("ru-RU");
  const t = m.judgeUsage;
  const danger = pct >= 90 || forecast > limit;
  const warn = !danger && (pct >= 70 || forecast > limit * 0.8);

  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <CpuIcon className="size-4" aria-hidden /> {t.title}
        </CardTitle>
        <CardDescription>{format(t.hint, { limit: nf.format(limit) })}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="text-sm font-medium tabular-nums">
          {format(t.text, { used: nf.format(used), limit: nf.format(limit), pct })}
        </p>
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div
            className={cn("h-full rounded-full", danger ? "bg-destructive" : warn ? "bg-amber-500" : "bg-primary")}
            style={{ width: `${Math.max(pct, used > 0 ? 1 : 0)}%` }}
          />
        </div>
        <p className="flex flex-wrap gap-x-4 text-xs text-muted-foreground tabular-nums">
          <span>{format(t.today, { n: nf.format(today) })}</span>
          <span>{format(t.forecast, { n: nf.format(forecast) })}</span>
        </p>
        {danger || warn ? <p className={cn("text-xs", danger ? "text-destructive" : "text-amber-600")}>{t.warn}</p> : null}
      </CardContent>
    </Card>
  );
}
