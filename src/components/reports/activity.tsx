import Link from "next/link";
import {
  ActivityIcon,
  BookOpenCheckIcon,
  BookOpenIcon,
  ChevronRightIcon,
  ClipboardCheckIcon,
  FileCheck2Icon,
  UsersIcon,
} from "lucide-react";
import { EmptyState, StatCard, StatGrid } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Activity } from "@/lib/data/reports";
import { format } from "@/lib/utils";
import { getIntlLocale, m } from "@/i18n";
import { formatCount } from "./chart-format";
import { LineChart, type ChartPoint, type ChartTick } from "./line-chart";

// Faollik: grafiklar va jami koʻrsatkichlar. Sana yorliqlari serverda joriy tilda tayyorlanadi
// (kunlar — Toshkent sanasi "YYYY-MM-DD", UTC sifatida formatlanadi). Uzun davr (12 oy)
// haftalik boʻlaklarda koʻrsatiladi — 365 ta kunlik nuqta oʻqib boʻlmas darajada zich.

/** Shundan uzun davr haftalik koʻrsatiladi. */
const WEEKLY_AFTER_DAYS = 120;

type Series = "lessonOpens" | "lessonCompletions" | "submissions" | "grades" | "activeStudents";
type Bucket = { start: number; end: number; values: Record<Series, number> };

export type ActivityChartData = {
  weekly: boolean;
  /** 4 ta seriya: ochilgan, tugatilgan darslar, topshirilgan ishlar, baholar. */
  events: ChartPoint[];
  /** Faol oʻquvchilar (kunlik yoki haftalik noyob soni). */
  active: ChartPoint[];
  ticks: ChartTick[];
  from: string;
  to: string;
};

const EVENT_SERIES: Series[] = ["lessonOpens", "lessonCompletions", "submissions", "grades"];

function buckets(activity: Activity, weekly: boolean): Bucket[] {
  const { days } = activity;
  if (!weekly) {
    return days.map((d, i) => ({
      start: i,
      end: i,
      values: {
        lessonOpens: d.lessonOpens,
        lessonCompletions: d.lessonCompletions,
        submissions: d.submissions,
        grades: d.grades,
        activeStudents: d.activeStudents,
      },
    }));
  }
  // Oxirgi kundan orqaga 7 kunlik boʻlaklar (SQL dagi 'weeks' bilan bir xil chegaralar)
  const activeByEnd = new Map(activity.weeks.map((w) => [w.end, w.activeStudents]));
  const out: Bucket[] = [];
  for (let end = days.length - 1; end >= 0; end -= 7) {
    const start = Math.max(0, end - 6);
    const values = {
      lessonOpens: 0,
      lessonCompletions: 0,
      submissions: 0,
      grades: 0,
      activeStudents: activeByEnd.get(days[end].day) ?? 0,
    };
    for (let i = start; i <= end; i++) {
      values.lessonOpens += days[i].lessonOpens;
      values.lessonCompletions += days[i].lessonCompletions;
      values.submissions += days[i].submissions;
      values.grades += days[i].grades;
    }
    out.push({ start, end, values });
  }
  return out.reverse();
}

export function activityChartData(activity: Activity): ActivityChartData {
  const locale = getIntlLocale();
  const utc = { timeZone: "UTC" } as const;
  const full = new Intl.DateTimeFormat(locale, { ...utc, weekday: "short", day: "numeric", month: "long", year: "numeric" });
  const range = new Intl.DateTimeFormat(locale, { ...utc, day: "numeric", month: "long", year: "numeric" });
  const shortRange = new Intl.DateTimeFormat(locale, { ...utc, day: "numeric", month: "short", year: "numeric" });
  const short = new Intl.DateTimeFormat(locale, { ...utc, day: "numeric", month: "short" });
  const month = new Intl.DateTimeFormat(locale, { ...utc, month: "short" });
  const monthYear = new Intl.DateTimeFormat(locale, { ...utc, month: "short", year: "numeric" });

  const dates = activity.days.map((d) => new Date(`${d.day}T00:00:00Z`));
  const weekly = dates.length > WEEKLY_AFTER_DAYS;
  const list = buckets(activity, weekly);

  const label = (b: Bucket) =>
    b.start === b.end ? full.format(dates[b.start]) : shortRange.formatRange(dates[b.start], dates[b.end]);

  let ticks: ChartTick[];
  if (weekly) {
    // Oy boshi tushgan boʻlak — oy nomi (yanvarda yil bilan)
    ticks = list.flatMap((b, index) => {
      for (let i = b.start; i <= b.end; i++) {
        if (dates[i].getUTCDate() === 1) {
          return [{ index, label: (dates[i].getUTCMonth() === 0 ? monthYear : month).format(dates[i]) }];
        }
      }
      return [];
    });
  } else {
    // Oxirgi kundan (bugundan) orqaga teng qadam bilan ~6 ta yorliq
    const count = list.length;
    const step = count <= 8 ? 1 : count <= 16 ? 2 : Math.ceil(count / 6);
    ticks = list.flatMap((b, index) =>
      (count - 1 - index) % step === 0 ? [{ index, label: short.format(dates[b.start]) }] : [],
    );
  }

  const point = (b: Bucket, keys: Series[]): ChartPoint => ({ label: label(b), values: keys.map((k) => b.values[k]) });
  return {
    weekly,
    events: list.map((b) => point(b, EVENT_SERIES)),
    active: list.map((b) => point(b, ["activeStudents"])),
    ticks,
    from: dates.length > 0 ? range.format(dates[0]) : "",
    to: dates.length > 0 ? range.format(dates[dates.length - 1]) : "",
  };
}

function hasActivity(activity: Activity): boolean {
  const t = activity.totals;
  return activity.activeStudentsTotal + t.lessonOpens + t.lessonCompletions + t.submissions + t.grades > 0;
}

function eventSeries(activity: Activity, withTotals: boolean) {
  const r = m.reports.activity;
  const t = activity.totals;
  const total = (value: number) => (withTotals ? formatCount(value) : undefined);
  return [
    { label: r.lessonOpens, total: total(t.lessonOpens) },
    { label: r.lessonCompletions, total: total(t.lessonCompletions) },
    { label: r.submissions, total: total(t.submissions) },
    { label: r.grades, total: total(t.grades) },
  ];
}

/** Hisobot sahifasi: jami koʻrsatkichlar + ikkita grafik (kunlik yoki haftalik). */
export function ActivitySection({ activity }: { activity: Activity }) {
  const r = m.reports.activity;
  const data = activityChartData(activity);
  const period = format(r.period, { from: data.from, to: data.to });
  const t = activity.totals;
  const xLabel = data.weekly ? m.reports.chart.week : m.reports.chart.date;
  const eventsTitle = data.weekly ? r.weeklyTitle : r.dailyTitle;
  const activeTitle = data.weekly ? r.activeWeeklyTitle : r.activeTitle;

  return (
    <div className="space-y-6">
      <StatGrid className="grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard
          label={r.activeStudents}
          value={formatCount(activity.activeStudentsTotal)}
          icon={UsersIcon}
          hint={r.activeStudentsHint}
        />
        <StatCard label={r.lessonOpens} value={formatCount(t.lessonOpens)} icon={BookOpenIcon} />
        <StatCard label={r.lessonCompletions} value={formatCount(t.lessonCompletions)} icon={BookOpenCheckIcon} />
        <StatCard label={r.submissions} value={formatCount(t.submissions)} icon={ClipboardCheckIcon} />
        <StatCard label={r.grades} value={formatCount(t.grades)} icon={FileCheck2Icon} />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>{eventsTitle}</CardTitle>
          <CardDescription>{period}</CardDescription>
        </CardHeader>
        <CardContent>
          {hasActivity(activity) ? (
            <LineChart
              title={eventsTitle}
              series={eventSeries(activity, false)}
              points={data.events}
              ticks={data.ticks}
              xLabel={xLabel}
            />
          ) : (
            <EmptyState icon={ActivityIcon} text={r.empty} />
          )}
        </CardContent>
      </Card>

      {hasActivity(activity) ? (
        <Card>
          <CardHeader>
            <CardTitle>{activeTitle}</CardTitle>
            <CardDescription>{r.activeSubtitle}</CardDescription>
          </CardHeader>
          <CardContent>
            <LineChart
              title={activeTitle}
              series={[{ label: r.activeStudents }]}
              points={data.active}
              ticks={data.ticks}
              xLabel={xLabel}
              area
              height={160}
            />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

/**
 * Ixcham karta: kunlik grafik (legendada jami) va hisobotga havola.
 * showPeriod — tavsifda faol oʻquvchilar soni oʻrniga sanalar oraligʻi (oʻquvchi kartasi uchun).
 */
export function ActivityCard({
  activity,
  href,
  showPeriod = false,
}: {
  activity: Activity;
  href?: string;
  showPeriod?: boolean;
}) {
  const r = m.reports.activity;
  const data = activityChartData(activity);
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div className="space-y-1.5">
          <CardTitle>{r.dashboardTitle}</CardTitle>
          <CardDescription>
            {showPeriod
              ? format(r.period, { from: data.from, to: data.to })
              : format(r.dashboardSubtitle, { count: activity.activeStudentsTotal })}
          </CardDescription>
        </div>
        {href ? (
          <Button asChild variant="ghost" size="sm">
            <Link href={href}>
              {r.details} <ChevronRightIcon />
            </Link>
          </Button>
        ) : null}
      </CardHeader>
      <CardContent>
        {hasActivity(activity) ? (
          <LineChart
            title={r.dashboardTitle}
            series={eventSeries(activity, true)}
            points={data.events}
            ticks={data.ticks}
            xLabel={data.weekly ? m.reports.chart.week : m.reports.chart.date}
            height={180}
          />
        ) : (
          <EmptyState icon={ActivityIcon} text={r.empty} />
        )}
      </CardContent>
    </Card>
  );
}
