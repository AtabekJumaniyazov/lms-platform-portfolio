"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { EyeOffIcon, Loader2Icon, LockIcon, PlayIcon, RotateCwIcon, SquareIcon } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { examControlAction } from "@/lib/assignments/actions";
import type { ExamControl } from "@/lib/data/assignments";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";

function clock(iso: string): string {
  return new Intl.DateTimeFormat("uz-UZ", {
    timeZone: "Asia/Tashkent",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(iso));
}

function Row({ exam, now }: { exam: ExamControl; now: number }) {
  const t = m.assess;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [minutes, setMinutes] = useState(String(exam.timeLimit ?? 40));
  const due = exam.dueAt ? new Date(exam.dueAt).getTime() : null;
  const state = !exam.isPublished ? "hidden" : due !== null && due <= now ? "ended" : "open";
  const left = state === "open" && due !== null ? Math.max(0, Math.ceil((due - now) / 60000)) : null;

  function run(op: "open" | "close" | "hide") {
    if (op === "close" && !window.confirm(t.examConfirmClose)) return;
    start(async () => {
      const r = await examControlAction(exam.id, op, op === "open" ? Number(minutes) : undefined);
      if (!r.ok) {
        toast.error(r.error ?? m.mutations.invalidValue);
        return;
      }
      router.refresh();
    });
  }

  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{t.kinds[exam.assessment]}</Badge>
          <Badge variant="secondary">{exam.kind === "quiz" ? t.examTest : t.examTask}</Badge>
          <span className="truncate font-medium">{exam.title}</span>
        </div>
        <p className="mt-1 truncate text-xs text-muted-foreground">{exam.lessonTitle}</p>
      </div>
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
          state === "hidden" && "bg-muted text-muted-foreground",
          state === "open" && "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
          state === "ended" && "bg-amber-500/15 text-amber-700 dark:text-amber-400",
        )}
      >
        {state === "hidden" && <LockIcon className="size-3.5" />}
        {state === "hidden" && t.examHidden}
        {state === "open" && (exam.dueAt ? `${format(t.examOpenUntil, { time: clock(exam.dueAt) })} · ${left}′` : t.examOpenNoLimit)}
        {state === "ended" && t.examEnded}
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="sr-only sm:not-sr-only">{t.examMinutes}</span>
            <Input
              type="number"
              min={1}
              max={600}
              inputMode="numeric"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              className="h-8 w-20"
            />
          </label>
        <Button size="sm" onClick={() => run("open")} disabled={pending}>
          {pending ? <Loader2Icon className="animate-spin" /> : state === "open" ? <RotateCwIcon /> : <PlayIcon />}
          {state === "open" ? t.examExtend : t.examOpen}
        </Button>
        {state === "open" && (
          <Button size="sm" variant="destructive" onClick={() => run("close")} disabled={pending}>
            <SquareIcon />
            {t.examClose}
          </Button>
        )}
        {state !== "hidden" && (
          <Button size="sm" variant="ghost" onClick={() => run("hide")} disabled={pending} title={t.examHide}>
            <EyeOffIcon />
            <span className="sr-only">{t.examHide}</span>
          </Button>
        )}
      </div>
    </li>
  );
}

/** Nazoratlarni qoʻlda ochish va yopish paneli (oʻqituvchi/admin). */
export function ExamControls({ exams, serverNow }: { exams: ExamControl[]; serverNow: number }) {
  const t = m.assess;
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <Card className="gap-2">
      <CardHeader>
        <CardTitle>{t.examTitle}</CardTitle>
        <CardDescription>{t.examHint}</CardDescription>
      </CardHeader>
      <CardContent>
        {exams.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.examNone}</p>
        ) : (
          <ul className="divide-y">
            {exams.map((e) => (
              <Row key={e.id} exam={e} now={now} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
