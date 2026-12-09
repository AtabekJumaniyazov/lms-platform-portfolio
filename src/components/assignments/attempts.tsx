import { ChevronDownIcon, DownloadIcon, FileIcon, MessageSquareTextIcon } from "lucide-react";
import { formatDateTime } from "@/components/page";
import { formatBytes } from "@/lib/courses/files";
import type { Attempt, AttemptGrade, SubmissionFile } from "@/lib/data/assignments";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { LateBadge, ScoreText, SubmissionStatusBadge } from "./assignment-badges";

const s = m.submission;

export function AttemptFiles({ files }: { files: SubmissionFile[] }) {
  if (files.length === 0) return null;
  return (
    <ul className="divide-y rounded-lg border">
      {files.map((file) => (
        <li key={file.id}>
          <a
            href={`/submissions/files/${file.id}`}
            className="flex items-center gap-3 px-3 py-2 text-sm transition-colors hover:bg-muted/50"
          >
            <FileIcon className="size-4 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0 flex-1 truncate font-medium">{file.fileName}</span>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatBytes(file.sizeBytes)}</span>
            <DownloadIcon className="size-4 shrink-0 text-muted-foreground" aria-label={m.lesson.download} />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Javob matni (oddiy matn sifatida, boʻsh joy va qatorlar saqlanadi) va fayllar. */
export function AttemptAnswer({ attempt }: { attempt: Attempt }) {
  return (
    <div className="space-y-3">
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>{format(s.submittedAt, { date: formatDateTime(attempt.submittedAt) })}</span>
        {attempt.isLate ? <LateBadge /> : null}
      </p>
      {attempt.text ? (
        <div className="max-h-[32rem] overflow-y-auto rounded-lg border bg-muted/30 px-4 py-3 text-sm leading-relaxed break-words whitespace-pre-wrap">
          {attempt.text}
        </div>
      ) : attempt.files.length === 0 ? (
        <p className="text-sm text-muted-foreground">{s.noText}</p>
      ) : null}
      <AttemptFiles files={attempt.files} />
    </div>
  );
}

/** Baho yoki "qayta ishlash kerak" izohi. */
export function GradeBox({ grade, maxScore }: { grade: AttemptGrade; maxScore: number }) {
  const revision = grade.decision === "needs_revision";
  return (
    <div
      className={cn(
        "space-y-2 rounded-lg border px-4 py-3",
        revision ? "border-warning/40 bg-warning/5" : "border-success/40 bg-success/5",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-medium">
          <MessageSquareTextIcon className={cn("size-4", revision ? "text-warning" : "text-success")} aria-hidden />
          {revision ? m.assignments.status.needs_revision : s.teacherFeedback}
        </span>
        {grade.score !== null ? <ScoreText score={grade.score} max={maxScore} className="text-base" /> : null}
      </div>
      {grade.feedback ? <p className="text-sm break-words whitespace-pre-wrap">{grade.feedback}</p> : null}
      <p className="text-xs text-muted-foreground">
        {format(s.gradedBy, { name: grade.graderName ?? m.common.none, date: formatDateTime(grade.gradedAt) })}
      </p>
    </div>
  );
}

/** Eski urinishlar: yigʻilgan holda, ochib koʻrish mumkin (JavaScript'siz). */
export function AttemptHistory({ attempts, maxScore, title = s.history }: { attempts: Attempt[]; maxScore: number; title?: string }) {
  if (attempts.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold text-muted-foreground">{title}</h2>
      <div className="space-y-2">
        {attempts.map((attempt) => (
          <details key={attempt.id} className="group rounded-lg border bg-card">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 text-sm [&::-webkit-details-marker]:hidden">
              <span className="font-medium">{format(m.assignments.attempt, { n: attempt.attemptNo })}</span>
              <SubmissionStatusBadge status={attempt.status} />
              {attempt.grade?.score !== null && attempt.grade?.score !== undefined ? (
                <ScoreText score={attempt.grade.score} max={maxScore} className="text-xs font-medium" />
              ) : null}
              <span className="ml-auto text-xs text-muted-foreground">{formatDateTime(attempt.submittedAt)}</span>
              <ChevronDownIcon className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="space-y-3 border-t px-4 py-3">
              <AttemptAnswer attempt={attempt} />
              {attempt.grade ? <GradeBox grade={attempt.grade} maxScore={maxScore} /> : null}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
