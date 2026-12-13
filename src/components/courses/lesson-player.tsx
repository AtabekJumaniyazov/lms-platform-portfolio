"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2Icon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { completeLessonAction, recordProgressAction } from "@/lib/courses/actions";
import { m } from "@/i18n";

const l = m.lesson;

/** Progress har 15 soniyada (va pauza / tugashda) yuboriladi. */
const REPORT_EVERY_MS = 15_000;

type YTPlayer = { getCurrentTime(): number; getDuration(): number; destroy(): void };
type YTNamespace = {
  Player: new (element: HTMLElement, options: Record<string, unknown>) => YTPlayer;
  PlayerState: { PLAYING: number; PAUSED: number; ENDED: number };
};

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let youtubeApi: Promise<YTNamespace> | null = null;

/** YouTube IFrame API skriptini bir marta yuklaydi. */
function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  youtubeApi ??= new Promise<YTNamespace>((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (window.YT) resolve(window.YT);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => {
      youtubeApi = null;
      reject(new Error("YouTube API"));
    };
    document.head.appendChild(script);
  });
  return youtubeApi;
}

/**
 * Video pleyer. track=true (oʻquvchi) boʻlsa koʻrish pozitsiyasini serverga yozadi;
 * video belgilangan foizgacha koʻrilganda dars avtomatik tugatiladi.
 */
export function LessonPlayer({
  lessonId,
  provider,
  youtubeId,
  videoUrl,
  startAt,
  track,
  completed,
}: {
  lessonId: string;
  provider: "youtube" | "upload";
  youtubeId: string | null;
  videoUrl: string | null;
  startAt: number;
  track: boolean;
  completed: boolean;
}) {
  const router = useRouter();
  const host = useRef<HTMLDivElement>(null);
  const done = useRef(completed);
  const lastSent = useRef({ at: 0, position: -1 });
  const [failed, setFailed] = useState(false);
  // Dars tugagach sahifa yangilanadi: yangi imzolangan havola yoki pozitsiya
  // videoni qayta yuklamasligi uchun birinchi qiymatlar saqlab qolinadi.
  const [src] = useState(videoUrl);
  const initialStart = useRef(startAt);

  async function report(position: number, duration: number, force = false) {
    if (!track || done.current || !Number.isFinite(position)) return;
    const now = Date.now();
    const pos = Math.floor(position);
    if (!force && (now - lastSent.current.at < REPORT_EVERY_MS - 500 || pos === lastSent.current.position)) return;
    lastSent.current = { at: now, position: pos };
    const result = await recordProgressAction(lessonId, pos, duration > 0 ? Math.floor(duration) : null);
    if (result.ok && result.completed && !done.current) {
      done.current = true;
      toast.success(l.toastCompleted);
      router.refresh();
    }
  }
  // Effekt ichidagi taymerlar har doim eng soʻnggi report'ni chaqirsin
  const reportRef = useRef(report);
  useEffect(() => {
    reportRef.current = report;
  });

  useEffect(() => {
    if (provider !== "youtube" || !youtubeId || !host.current) return;
    const container = host.current;
    let player: YTPlayer | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;
    let cancelled = false;

    const sample = (force: boolean) => {
      if (!player) return;
      void reportRef.current(player.getCurrentTime(), player.getDuration(), force);
    };

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return;
        // React bu ichki elementni boshqarmaydi — API uni iframe bilan almashtiradi
        const mount = document.createElement("div");
        container.appendChild(mount);
        const start = Math.floor(initialStart.current);
        player = new YT.Player(mount, {
          videoId: youtubeId,
          host: "https://www.youtube-nocookie.com",
          width: "100%",
          height: "100%",
          playerVars: { rel: 0, playsinline: 1, ...(start > 0 ? { start } : {}) },
          events: {
            onStateChange: (event: { data: number }) => {
              clearInterval(timer);
              if (event.data === YT.PlayerState.PLAYING) {
                timer = setInterval(() => sample(false), REPORT_EVERY_MS);
              } else if (event.data === YT.PlayerState.PAUSED || event.data === YT.PlayerState.ENDED) {
                sample(true);
              }
            },
          },
        });
      })
      .catch(() => setFailed(true));

    return () => {
      cancelled = true;
      clearInterval(timer);
      player?.destroy();
      container.replaceChildren();
    };
  }, [provider, youtubeId]);

  if (provider === "upload") {
    if (!src || failed) {
      return <p className="rounded-lg border px-4 py-6 text-sm text-destructive">{l.videoUnavailable}</p>;
    }
    return (
      <video
        src={src}
        controls
        playsInline
        preload="metadata"
        controlsList="nodownload"
        className="aspect-video w-full rounded-xl border bg-black"
        onLoadedMetadata={(event) => {
          const el = event.currentTarget;
          const start = initialStart.current;
          if (start > 0 && start < el.duration - 5) el.currentTime = start;
        }}
        onTimeUpdate={(event) => void report(event.currentTarget.currentTime, event.currentTarget.duration)}
        onPause={(event) => void report(event.currentTarget.currentTime, event.currentTarget.duration, true)}
        onEnded={(event) => void report(event.currentTarget.duration, event.currentTarget.duration, true)}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl border bg-black [&_iframe]:absolute [&_iframe]:inset-0 [&_iframe]:size-full">
      <div ref={host} className="absolute inset-0" />
      {failed ? (
        <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white/80">
          {l.videoUnavailable}
        </p>
      ) : null}
    </div>
  );
}

/** "mm:ss" koʻrinishi. */
function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const mm = Math.floor(total / 60);
  const ss = total % 60;
  return `${mm}:${String(ss).padStart(2, "0")}`;
}

/**
 * Videosiz dars uchun "Darsni tugatdim" tugmasi.
 * minReadMinutes berilsa, tugma dars ochilganidan shuncha vaqt oʻtguncha bloklanadi
 * (asosiy tekshiruv serverda — complete_lesson; bu yerda faqat qulay taymer).
 */
export function CompleteLessonButton({
  lessonId,
  completed,
  minReadMinutes = null,
  firstViewedAt = null,
}: {
  lessonId: string;
  completed: boolean;
  minReadMinutes?: number | null;
  firstViewedAt?: string | null;
}) {
  const [pending, startTransition] = useTransition();
  const [now, setNow] = useState<number | null>(null);
  const [start, setStart] = useState<number | null>(() => (firstViewedAt ? Date.parse(firstViewedAt) : null));

  useEffect(() => {
    if (completed || !minReadMinutes) return;
    const tick = () => {
      const t = Date.now();
      setStart((s) => s ?? t);
      setNow(t);
    };
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [completed, minReadMinutes]);

  if (completed) {
    return (
      <p className="flex items-center gap-2 text-sm font-medium text-success">
        <CheckCircle2Icon className="size-5" aria-hidden /> {l.completed}
      </p>
    );
  }

  const unlockAt = minReadMinutes && start !== null ? start + minReadMinutes * 60_000 : null;
  const left = minReadMinutes ? (unlockAt !== null && now !== null ? unlockAt - now : minReadMinutes * 60_000) : 0;
  const locked = left > 0;

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        disabled={pending || locked}
        onClick={() =>
          startTransition(async () => {
            const result = await completeLessonAction(lessonId);
            if (!result.ok) toast.error(result.error);
            else toast.success(l.toastCompleted);
          })
        }
      >
        {pending ? <Loader2Icon className="animate-spin" /> : <CheckCircle2Icon />} {l.markComplete}
      </Button>
      {locked ? (
        <p className="text-sm text-muted-foreground" aria-live="off">
          <span className="font-medium tabular-nums text-foreground">
            {l.readCountdown.replace("{time}", clock(left))}
          </span>
          <span className="block text-xs">{l.readMinHint.replace("{min}", String(minReadMinutes))}</span>
        </p>
      ) : null}
    </div>
  );
}

/** Oʻquvchi darsni ochganini belgilaydi ("oxirgi faollik" va davom ettirish uchun). */
export function MarkLessonViewed({ lessonId }: { lessonId: string }) {
  useEffect(() => {
    void recordProgressAction(lessonId, null, null);
  }, [lessonId]);
  return null;
}
