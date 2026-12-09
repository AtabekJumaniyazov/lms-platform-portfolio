"use client";

import { useId, useMemo, useState } from "react";
import { BarChart3Icon, TableIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { formatCount, niceTicks } from "./chart-format";

// Chiziqli grafik (vaqt boʻyicha 1–4 seriya). Qoidalar (dataviz): ranglar qatʼiy tartibda
// (--series-1..4, yorugʻ va qorongʻi fon uchun alohida tekshirilgan), 2px chiziq, bitta
// oʻq, ≥2 seriyada legenda, sichqoncha/klaviaturada vertikal chiziq + barcha seriyalar
// qiymati, jadval koʻrinishi (rangsiz muqobil). Sana va son yorliqlari serverda yoki
// deterministik formatlanadi — SSR va brauzer matni bir xil chiqadi.

export type ChartSeries = {
  label: string;
  /** Legendada koʻrsatiladigan jami (tayyor matn). */
  total?: string;
};

export type ChartPoint = {
  /** Toʻliq sana (tooltip va jadval uchun), masalan "Sesh, 8-dekabr, 2026". */
  label: string;
  /** Seriyalar tartibida qiymatlar. */
  values: number[];
};

export type ChartTick = { index: number; label: string };

const W = 1000;
const H = 1000;
const SERIES_COLORS = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)"];

export function LineChart({
  title,
  series,
  points,
  ticks,
  area = false,
  height = 220,
  xLabel,
}: {
  title: string;
  series: ChartSeries[];
  points: ChartPoint[];
  ticks: ChartTick[];
  /** Jadval koʻrinishidagi birinchi ustun nomi (standart — "Sana"). */
  xLabel?: string;
  /** Bitta seriya uchun yengil fon (10%). */
  area?: boolean;
  /** Grafik maydoni balandligi, px (oʻqlar yorligʻisiz). */
  height?: number;
}) {
  const c = m.reports.chart;
  const [active, setActive] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const tableId = useId();
  const visible = series.slice(0, SERIES_COLORS.length);
  const count = points.length;

  const scale = useMemo(() => {
    const max = Math.max(0, ...points.flatMap((p) => p.values.slice(0, visible.length)));
    const yTicks = niceTicks(max);
    return { yTicks, top: yTicks.at(-1) || 1 };
  }, [points, visible.length]);

  const x = (index: number) => (count <= 1 ? 0.5 : index / (count - 1));
  const y = (value: number) => 1 - Math.min(1, Math.max(0, value / scale.top));

  const paths = useMemo(
    () =>
      visible.map((_, s) =>
        points
          .map((point, i) => `${i === 0 ? "M" : "L"}${(x(i) * W).toFixed(1)} ${(y(point.values[s] ?? 0) * H).toFixed(1)}`)
          .join(" "),
      ),
    // x va y faqat count va scale'ga bogʻliq
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [points, visible.length, scale.top],
  );

  function pick(clientX: number, rect: DOMRect) {
    if (count === 0 || rect.width === 0) return;
    const ratio = (clientX - rect.left) / rect.width;
    setActive(Math.min(count - 1, Math.max(0, Math.round(ratio * (count - 1)))));
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (count === 0) return;
    const current = active ?? count - 1;
    const next =
      event.key === "ArrowLeft"
        ? Math.max(0, current - 1)
        : event.key === "ArrowRight"
          ? Math.min(count - 1, current + 1)
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? count - 1
              : null;
    if (event.key === "Escape") {
      setActive(null);
      return;
    }
    if (next === null) return;
    event.preventDefault();
    setActive(next);
  }

  const activePoint = active !== null ? points[active] : null;
  const activeX = active !== null ? x(active) : 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {visible.length > 1 ? (
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs" aria-label={c.legend}>
            {visible.map((item, s) => (
              <li key={item.label} className="flex items-center gap-1.5">
                <span className="h-0.5 w-3.5 rounded-full" style={{ background: SERIES_COLORS[s] }} aria-hidden />
                <span className="text-muted-foreground">{item.label}</span>
                {item.total !== undefined ? <span className="font-medium tabular-nums">{item.total}</span> : null}
              </li>
            ))}
          </ul>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="ml-auto h-7 px-2 text-xs"
          aria-expanded={showTable}
          aria-controls={tableId}
          onClick={() => setShowTable((value) => !value)}
        >
          {showTable ? <BarChart3Icon /> : <TableIcon />}
          {showTable ? c.showChart : c.showTable}
        </Button>
      </div>

      {showTable ? (
        <div id={tableId} className="max-h-80 overflow-auto rounded-lg border">
          <table className="w-full text-sm">
            <caption className="sr-only">{format(c.tableCaption, { title })}</caption>
            <thead className="sticky top-0 bg-muted">
              <tr>
                <th scope="col" className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                  {xLabel ?? c.date}
                </th>
                {visible.map((item) => (
                  <th key={item.label} scope="col" className="px-3 py-2 text-right text-xs font-medium text-muted-foreground">
                    {item.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points
                .map((point, index) => ({ point, index }))
                .reverse()
                .map(({ point, index }) => (
                  <tr key={index} className="border-t">
                    <th scope="row" className="px-3 py-1.5 text-left font-normal whitespace-nowrap">
                      {point.label}
                    </th>
                    {visible.map((item, s) => (
                      <td key={item.label} className="px-3 py-1.5 text-right tabular-nums">
                        {formatCount(point.values[s] ?? 0)}
                      </td>
                    ))}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          tabIndex={0}
          role="group"
          aria-label={format(c.ariaLabel, { title })}
          aria-describedby={`${tableId}-hint`}
          onKeyDown={onKeyDown}
          onFocus={() => setActive((current) => current ?? (count > 0 ? count - 1 : null))}
          onBlur={() => setActive(null)}
          className="relative rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          style={{ paddingLeft: 40, paddingTop: 8, paddingBottom: 24 }}
        >
          <span id={`${tableId}-hint`} className="sr-only">
            {c.keyboardHint}
          </span>
          {/* Y oʻqi yorliqlari */}
          <div className="pointer-events-none absolute top-2 left-0 w-8" style={{ height }} aria-hidden>
            {scale.yTicks.map((tick) => (
              <span
                key={tick}
                className="absolute right-0 -translate-y-1/2 text-[11px] leading-none text-muted-foreground tabular-nums"
                style={{ top: `${y(tick) * 100}%` }}
              >
                {formatCount(tick)}
              </span>
            ))}
          </div>

          <div
            className="relative touch-pan-y"
            style={{ height }}
            onPointerMove={(event) => pick(event.clientX, event.currentTarget.getBoundingClientRect())}
            onPointerDown={(event) => pick(event.clientX, event.currentTarget.getBoundingClientRect())}
            onPointerLeave={() => setActive(null)}
          >
            <svg
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="none"
              className="absolute inset-0 size-full overflow-visible"
              aria-hidden
            >
              {scale.yTicks.map((tick) => (
                <line
                  key={tick}
                  x1={0}
                  x2={W}
                  y1={y(tick) * H}
                  y2={y(tick) * H}
                  stroke={tick === 0 ? "var(--muted-foreground)" : "var(--border)"}
                  strokeOpacity={tick === 0 ? 0.45 : 1}
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {area && visible.length === 1 && count > 1 ? (
                <path d={`${paths[0]} L${W} ${H} L0 ${H} Z`} fill={SERIES_COLORS[0]} fillOpacity={0.1} stroke="none" />
              ) : null}
              {activePoint ? (
                <line
                  x1={activeX * W}
                  x2={activeX * W}
                  y1={0}
                  y2={H}
                  stroke="var(--muted-foreground)"
                  strokeOpacity={0.5}
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              ) : null}
              {/* 1-seriya eng ustda chiziladi */}
              {paths
                .map((d, s) => ({ d, s }))
                .reverse()
                .map(({ d, s }) => (
                  <path
                    key={s}
                    d={d}
                    fill="none"
                    stroke={SERIES_COLORS[s]}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
            </svg>

            {activePoint ? (
              <>
                {visible.map((item, s) => (
                  <span
                    key={item.label}
                    className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                    style={{
                      left: `${activeX * 100}%`,
                      top: `${y(activePoint.values[s] ?? 0) * 100}%`,
                      background: SERIES_COLORS[s],
                      boxShadow: "0 0 0 2px var(--card)",
                    }}
                    aria-hidden
                  />
                ))}
                <div
                  className={cn(
                    "pointer-events-none absolute top-0 z-10 min-w-36 rounded-lg border bg-popover px-3 py-2 text-popover-foreground shadow-md",
                    activeX > 0.6 ? "-translate-x-[calc(100%+12px)]" : "translate-x-3",
                  )}
                  style={{ left: `${activeX * 100}%` }}
                >
                  <p className="mb-1.5 text-xs whitespace-nowrap text-muted-foreground">{activePoint.label}</p>
                  <ul className="space-y-1">
                    {visible.map((item, s) => (
                      <li key={item.label} className="flex items-center gap-2 text-xs whitespace-nowrap">
                        <span className="h-0.5 w-3 shrink-0 rounded-full" style={{ background: SERIES_COLORS[s] }} aria-hidden />
                        <span className="font-semibold text-foreground tabular-nums">
                          {formatCount(activePoint.values[s] ?? 0)}
                        </span>
                        <span className="text-muted-foreground">{item.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            ) : null}
          </div>

          {/* X oʻqi yorliqlari */}
          <div className="pointer-events-none absolute right-0 bottom-0 h-5" style={{ left: 40 }} aria-hidden>
            {ticks.map((tick, k) => {
              const position = x(tick.index);
              return (
                <span
                  key={tick.index}
                  className={cn(
                    "absolute top-1 text-[11px] leading-none whitespace-nowrap text-muted-foreground",
                    position <= 0.02 ? "" : position >= 0.98 ? "-translate-x-full" : "-translate-x-1/2",
                    // Tor ekranda har ikkinchi yorliq (oxirgisidan sanab) yashiriladi — ustma-ust tushmasin
                    (ticks.length - 1 - k) % 2 === 1 && "max-sm:hidden",
                  )}
                  style={{ left: `${position * 100}%` }}
                >
                  {tick.label}
                </span>
              );
            })}
          </div>

          {/* Ekran oʻquvchilari uchun: klaviaturada tanlangan kun qiymatlari */}
          <p className="sr-only" aria-live="polite">
            {activePoint
              ? `${activePoint.label}: ${visible.map((item, s) => `${item.label} ${formatCount(activePoint.values[s] ?? 0)}`).join(", ")}`
              : ""}
          </p>
        </div>
      )}
    </div>
  );
}
