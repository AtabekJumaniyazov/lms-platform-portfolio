"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CheckIcon, Loader2Icon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ReadTimeLesson, StudentReadTimes } from "@/lib/data/read-time";
import { setLessonReadMinutesAction, setStudentReadMinutesAction, type ReadTimeResult } from "@/lib/read-time/actions";
import { m } from "@/i18n";

const t = () => m.readTime;

function minText(v: number | null): string {
  return v === null || v === 0 ? t().none : t().minUnit.replace("{n}", String(v));
}

/** Daqiqa maydoni: boʻsh — null (standart / cheklovsiz). */
function MinutesField({
  initial,
  min,
  label,
  onSave,
  removable = false,
}: {
  initial: number | null;
  min: number;
  label: string;
  onSave: (value: number | null) => Promise<ReadTimeResult>;
  removable?: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initial === null ? "" : String(initial));
  const [pending, startTransition] = useTransition();
  const dirty = value !== (initial === null ? "" : String(initial));

  function save(next: string) {
    const trimmed = next.trim();
    const parsed = trimmed === "" ? null : Number(trimmed);
    if (parsed !== null && (!Number.isInteger(parsed) || parsed < min || parsed > 180)) {
      toast.error(t().invalid);
      return;
    }
    startTransition(async () => {
      const r = await onSave(parsed);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setValue(parsed === null ? "" : String(parsed));
      toast.success(t().saved);
      router.refresh();
    });
  }

  return (
    <form
      className="flex items-center justify-end gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        save(value);
      }}
    >
      <Input
        type="number"
        inputMode="numeric"
        min={min}
        max={180}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="—"
        aria-label={label}
        className="h-8 w-20 tabular-nums"
      />
      <Button type="submit" size="sm" variant={dirty ? "default" : "outline"} disabled={pending || !dirty}>
        {pending ? <Loader2Icon className="animate-spin" /> : <CheckIcon />}
        <span className="sr-only sm:not-sr-only">{t().save}</span>
      </Button>
      {removable && initial !== null ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          title={t().remove}
          disabled={pending}
          onClick={() => save("")}
        >
          <XIcon />
          <span className="sr-only">{t().remove}</span>
        </Button>
      ) : null}
    </form>
  );
}

export function ReadTimeLessons({ lessons }: { lessons: ReadTimeLesson[] }) {
  const s = t();
  return (
    <Card className="gap-3 py-4">
      <CardHeader>
        <CardTitle>{s.lessonsTitle}</CardTitle>
        <CardDescription>{s.lessonsHint}</CardDescription>
      </CardHeader>
      <CardContent className="px-2 sm:px-3">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{s.lesson}</TableHead>
              <TableHead className="hidden md:table-cell">{s.course}</TableHead>
              <TableHead className="w-56 text-right">{s.minutes}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lessons.map((l) => (
              <TableRow key={l.id}>
                <TableCell>
                  <span className="block font-medium">{l.title}</span>
                  <span className="flex flex-wrap gap-1.5 text-xs text-muted-foreground">
                    <span className="md:hidden">{l.course}</span>
                    {!l.published ? <Badge variant="outline">{s.draft}</Badge> : null}
                    {l.overrides > 0 ? <span>{s.overrides.replace("{n}", String(l.overrides))}</span> : null}
                  </span>
                </TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">
                  {l.course}
                  <span className="block text-xs">{l.organization}</span>
                </TableCell>
                <TableCell className="text-right">
                  {l.video ? (
                    <Badge variant="secondary">{s.video}</Badge>
                  ) : (
                    <MinutesField
                      initial={l.minutes}
                      min={1}
                      label={`${l.title}: ${s.minutes}`}
                      onSave={(v) => setLessonReadMinutesAction(l.id, v)}
                    />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

export function StudentReadPanel({ data }: { data: StudentReadTimes }) {
  const s = t();
  const id = data.student.id;
  return (
    <div className="space-y-6">
      <Card className="gap-3 py-4">
        <CardHeader>
          <CardTitle>{s.generalTitle}</CardTitle>
          <CardDescription>{s.generalHint}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex justify-start">
            <MinutesField
              initial={data.general}
              min={0}
              label={s.generalTitle}
              removable
              onSave={(v) => setStudentReadMinutesAction(id, null, v)}
            />
          </div>
        </CardContent>
      </Card>

      <Card className="gap-3 py-4">
        <CardHeader>
          <CardTitle>{s.perLessonTitle}</CardTitle>
          <CardDescription>{s.perLessonHint}</CardDescription>
        </CardHeader>
        <CardContent className="px-2 sm:px-3">
          {data.lessons.length === 0 ? (
            <p className="px-2 text-sm text-muted-foreground">{s.noLessons}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{s.lesson}</TableHead>
                  <TableHead className="hidden md:table-cell">{s.effectiveCol}</TableHead>
                  <TableHead className="w-60 text-right">{s.minutes}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.lessons.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell>
                      <span className="block font-medium">{l.title}</span>
                      <span className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                        <span>{l.course}</span>
                        <span>{s.standard.replace("{v}", minText(l.defaultMinutes))}</span>
                        <span className="md:hidden">{s.effective.replace("{v}", minText(l.effective))}</span>
                        {l.completed ? <Badge variant="secondary">{s.completed}</Badge> : null}
                      </span>
                    </TableCell>
                    <TableCell className="hidden font-medium tabular-nums md:table-cell">
                      {minText(l.effective)}
                    </TableCell>
                    <TableCell className="text-right">
                      <MinutesField
                        initial={l.override}
                        min={0}
                        label={`${l.title}: ${s.minutes}`}
                        removable
                        onSave={(v) => setStudentReadMinutesAction(id, l.id, v)}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
