import { CheckIcon, CopyIcon, TargetIcon, XIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Assessment, RubricItem } from "@/lib/data/assignments";
import { formatScore } from "@/lib/assignments/status";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";

const t = () => m.assess;

export function AssessmentBadge({ assessment, quarter }: { assessment: Assessment | null; quarter: number | null }) {
  if (!assessment) return null;
  return (
    <Badge variant="secondary" title={t().kindsFull[assessment]}>
      {format(t().badge, { kind: t().kinds[assessment], q: quarter ?? "" })}
    </Badge>
  );
}

export function TopicCard({ topic }: { topic: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border-2 border-primary/30 bg-primary/5 px-5 py-4">
      <TargetIcon className="size-6 shrink-0 text-primary" aria-hidden />
      <div>
        <p className="text-xs font-medium text-muted-foreground">{t().yourTopic}</p>
        <p className="text-lg font-semibold">{topic}</p>
      </div>
    </div>
  );
}

/** Rubrika: topshiriqlar boʻyicha guruhlangan bandlar. checks berilsa — baholangan holat (✓ / ✗). */
export function RubricView({ rubric, checks }: { rubric: RubricItem[]; checks: string[] | null }) {
  const tasks = [...new Set(rubric.map((r) => r.task))];
  const graded = checks !== null;
  const earned = graded ? rubric.filter((r) => checks.includes(r.id)).reduce((n, r) => n + r.points, 0) : null;
  const total = rubric.reduce((n, r) => n + r.points, 0);
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          {t().rubricTitle}
          {earned !== null ? (
            <span className="tabular-nums">{format(t().rubricTotal, { s: formatScore(earned), max: formatScore(total) })}</span>
          ) : null}
        </CardTitle>
        {!graded ? <CardDescription>{t().rubricHint}</CardDescription> : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {tasks.map((task) => {
          const items = rubric.filter((r) => r.task === task);
          const sum = items.reduce((n, r) => n + r.points, 0);
          return (
            <div key={task} className="space-y-1.5">
              <p className="flex items-baseline justify-between gap-2 text-sm font-semibold">
                <span>{format(t().rubricTask, { n: task, label: items[0]?.label ?? "" })}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{format(t().points, { n: formatScore(sum) })}</span>
              </p>
              <ul className="space-y-1">
                {items.map((r) => {
                  const ok = graded ? checks.includes(r.id) : null;
                  return (
                    <li
                      key={r.id}
                      className={cn(
                        "flex items-start gap-2 rounded-md px-2 py-1.5 text-sm",
                        ok === true && "bg-success/10",
                        ok === false && "bg-destructive/5 text-muted-foreground",
                      )}
                    >
                      {ok === true ? (
                        <CheckIcon className="mt-0.5 size-4 shrink-0 text-success" aria-label="✓" />
                      ) : ok === false ? (
                        <XIcon className="mt-0.5 size-4 shrink-0 text-destructive" aria-label="✗" />
                      ) : (
                        <span className="mt-0.5 font-medium text-primary">{r.id.slice(-1)})</span>
                      )}
                      <span className="flex-1">{r.text}</span>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                        {format(t().points, { n: formatScore(r.points) })}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

export function DuplicatesNotice({ items }: { items: { fileName: string; students: string[] }[] }) {
  if (items.length === 0) return null;
  return (
    <div className="space-y-1.5 rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm">
      <p className="flex items-center gap-2 font-semibold text-destructive">
        <CopyIcon className="size-4" aria-hidden /> {t().duplicatesTitle}
      </p>
      <p className="text-muted-foreground">{t().duplicatesHint}</p>
      <ul className="list-disc pl-5">
        {items.map((d, i) => (
          <li key={i}>{format(t().duplicateRow, { file: d.fileName, names: d.students.join(", ") })}</li>
        ))}
      </ul>
    </div>
  );
}
