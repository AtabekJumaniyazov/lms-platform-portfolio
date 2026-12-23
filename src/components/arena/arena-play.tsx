"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import confetti from "canvas-confetti";
import {
  CheckCircle2Icon,
  ChevronRightIcon,
  CircleIcon,
  ClockIcon,
  CoinsIcon,
  FlameIcon,
  LightbulbIcon,
  Loader2Icon,
  LockIcon,
  LogOutIcon,
  MaximizeIcon,
  PlayIcon,
  RotateCcwIcon,
  SendIcon,
  ShieldAlertIcon,
  TriangleAlertIcon,
  ZapIcon,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Markdown } from "@/components/courses/markdown";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import {
  exitArenaAction,
  reportViolationAction,
  runCodeAction,
  submitCodeAction,
  unlockArenaAction,
  unlockHintAction,
} from "@/lib/arena/actions";
import { badgeMeta, HINT_FREE_AFTER, HINT_PRICE, levelInfo, rankFor } from "@/lib/arena/game";
import type { RunOutcome } from "@/lib/arena/judge0";
import { ARENA_LANGUAGES, LANGUAGE_LABELS, STARTERS, isArenaLanguage, type ArenaLanguage } from "@/lib/arena/languages";
import type { ArenaProfile, ArenaSetView, ProblemItem, SubmitResult } from "@/lib/arena/model";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { ArenaAvatar } from "./avatar";
import { CodeEditor } from "./code-editor";

type Violation = "fullscreen_exit" | "blur" | "hidden" | "blocked_key" | "reload";

// Taqiqlangan tugmalar: yangilash, toʻliq ekran, dasturchi vositalari, yangi oyna/vkladka

const LevelUpOverlay = dynamic(() => import("./level-up").then((mod) => mod.LevelUpOverlay), { ssr: false });

function blockedKey(e: KeyboardEvent): { block: boolean; report: boolean } {
  const k = e.key.toLowerCase();
  const mod = e.ctrlKey || e.metaKey;
  if (["f5", "f11", "f12"].includes(k)) return { block: true, report: true };
  if (k === "escape") return { block: true, report: false };
  if (mod && e.shiftKey && ["i", "j", "c", "k", "r", "n", "t", "w", "delete"].includes(k)) return { block: true, report: true };
  if (mod && ["r", "w", "t", "n", "u", "s", "p", "o", "l", "h", "j", "d", "g", "f", "e", "q", "tab"].includes(k)) {
    return { block: true, report: ["r", "w", "t", "n", "u", "q"].includes(k) };
  }
  if (mod && ["c", "v", "x", "insert"].includes(k)) return { block: true, report: false };
  if (e.shiftKey && k === "insert") return { block: true, report: false };
  if (e.altKey && ["arrowleft", "arrowright", "home", "f4", "tab"].includes(k)) return { block: true, report: true };
  return { block: false, report: false };
}

function codeKey(problemId: string, lang: ArenaLanguage) {
  return `arena:code:${problemId}:${lang}`;
}

function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // brauzer xotirasi yopiq boʻlishi mumkin — kod faqat sahifada qoladi
  }
}

function beep(ok: boolean) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes = ok ? [523.25, 659.25, 783.99, 1046.5] : [220, 174.6];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = ok ? "triangle" : "sawtooth";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.11);
      g.gain.exponentialRampToValueAtTime(ok ? 0.18 : 0.08, ctx.currentTime + i * 0.11 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.11 + 0.22);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.11);
      o.stop(ctx.currentTime + i * 0.11 + 0.25);
    });
    setTimeout(() => void ctx.close(), 1500);
  } catch {
    // ovoz ixtiyoriy
  }
}

function celebrate(big: boolean) {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reduce) return;
  confetti({ particleCount: big ? 220 : 120, spread: big ? 100 : 70, origin: { y: 0.65 }, zIndex: 100 });
  if (big) setTimeout(() => confetti({ particleCount: 120, angle: 60, spread: 70, origin: { x: 0 }, zIndex: 100 }), 250);
}

function elapsed(fromIso: string, now: number) {
  const s = Math.max(0, Math.floor((now - new Date(fromIso).getTime()) / 1000));
  const h = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return `${h ? `${h}:` : ""}${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

export function ArenaPlay({
  view,
  profile: initialProfile,
  playerName,
}: {
  view: ArenaSetView;
  profile: ArenaProfile;
  playerName: string;
}) {
  const a = m.arena;
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  const session = view.session;
  const sessionId = session?.id ?? "";

  const firstOpen = view.problems.find((p) => p.open && !p.solved) ?? view.problems.find((p) => p.open) ?? view.problems[0];
  const [selectedId, setSelectedId] = useState(firstOpen?.id ?? "");
  const problem = view.problems.find((p) => p.id === selectedId) ?? firstOpen;

  // Kod manbasi: brauzer xotirasi -> oxirgi yuborish -> shablon
  const initialCode = (p: ProblemItem | undefined, l: ArenaLanguage) => {
    if (!p) return "";
    const saved = readStored(codeKey(p.id, l));
    const last = p.detail?.last;
    return saved ?? (last && last.language === l ? last.source : STARTERS[l]);
  };

  const [lang, setLang] = useState<ArenaLanguage>(() => {
    const saved = readStored("arena:lang");
    return isArenaLanguage(saved) ? saved : "python";
  });
  const [code, setCode] = useState(() => initialCode(problem, lang));
  const [stdin, setStdin] = useState(problem?.detail?.samples[0]?.input ?? "");
  const [runOut, setRunOut] = useState<RunOutcome | null>(null);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [panel, setPanel] = useState<"run" | "result">("run");
  const [hints, setHints] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"run" | "submit" | null>(null);
  const [took, setTook] = useState<number | null>(null);
  const [profile, setProfile] = useState(initialProfile);
  const [levelUp, setLevelUp] = useState<{ from: number; to: number } | null>(null);
  const [started, setStarted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [warning, setWarning] = useState<{ strikes: number; limit: number } | null>(null);
  const [exitOpen, setExitOpen] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [pending, startTransition] = useTransition();
  const exiting = useRef(false);
  const lastReport = useRef(0);

  // Server holati (router.refresh) kelganda mahalliy qiymat bekor qilinadi
  const [lockedLocal, setLockedLocal] = useState<{ src: boolean; value: boolean }>({
    src: session?.locked ?? false,
    value: session?.locked ?? false,
  });
  if (lockedLocal.src !== (session?.locked ?? false)) {
    setLockedLocal({ src: session?.locked ?? false, value: session?.locked ?? false });
  }
  const locked = lockedLocal.value;
  const setLocked = (value: boolean) => setLockedLocal((s) => ({ ...s, value }));
  const [solvedLocal, setSolvedLocal] = useState<{ src: number; value: number }>({
    src: session?.solvedCount ?? 0,
    value: session?.solvedCount ?? 0,
  });
  if (solvedLocal.src !== (session?.solvedCount ?? 0)) {
    setSolvedLocal({ src: session?.solvedCount ?? 0, value: session?.solvedCount ?? 0 });
  }
  const solvedCount = solvedLocal.value;
  const setSolvedCount = (value: number) => setSolvedLocal((s) => ({ ...s, value }));

  const hint = problem ? (hints[problem.id] ?? problem.detail?.hint ?? null) : null;

  const goal = session?.goal ?? view.sessionGoal;
  const allSolved = view.problems.every((p) => p.solved);
  const canExit = solvedCount >= goal || allSolved;

  /** Masala yoki til almashtirish (natija va kirish maydoni yangilanadi). */
  function select(nextId: string, nextLang: ArenaLanguage) {
    const p = view.problems.find((x) => x.id === nextId);
    setSelectedId(nextId);
    setLang(nextLang);
    setCode(initialCode(p, nextLang));
    if (nextId !== selectedId) setStdin(p?.detail?.samples[0]?.input ?? "");
    setRunOut(null);
    setResult(null);
  }

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const report = useCallback(
    async (kind: Violation) => {
      if (!sessionId || exiting.current) return;
      const t = Date.now();
      if (t - lastReport.current < 2500) return;
      lastReport.current = t;
      const res = await reportViolationAction(sessionId, kind);
      if (!res.ok) return;
      if (res.data.locked) {
        setLocked(true);
        setWarning(null);
        beep(false);
      } else {
        setWarning({ strikes: res.data.strikes, limit: res.data.limit || view.lockAfterViolations });
      }
    },
    [sessionId, view.lockAfterViolations],
  );

  // Qayta yuklash aniqlash: sessiya shu vkladkada boshlangan boʻlsa
  useEffect(() => {
    if (!sessionId) return;
    const t = setTimeout(() => {
      try {
        if (window.sessionStorage.getItem(`arena:started:${sessionId}`) === "1") void report("reload");
      } catch {
        // ixtiyoriy
      }
    }, 0);
    return () => clearTimeout(t);
  }, [sessionId, report]);

  // Himoya: toʻliq ekran, fokus, tugmalar, kontekst menyu, nusxa/joylashtirish
  useEffect(() => {
    if (!started) return;
    const onFs = () => {
      const fs = Boolean(document.fullscreenElement);
      setFullscreen(fs);
      if (!fs && !exiting.current) void report("fullscreen_exit");
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") void report("hidden");
    };
    const onBlur = () => {
      // Oyna fokusini yoʻqotish (boshqa dastur, Alt+Tab)
      setTimeout(() => {
        if (!document.hasFocus()) void report("blur");
      }, 300);
    };
    const onKey = (e: KeyboardEvent) => {
      const r = blockedKey(e);
      if (!r.block) return;
      e.preventDefault();
      e.stopPropagation();
      if (r.report) void report("blocked_key");
      else if (e.key !== "Escape") toast.warning(a.blockedAction, { id: "arena-blocked" });
    };
    const block = (e: Event) => {
      e.preventDefault();
      toast.warning(a.blockedAction, { id: "arena-blocked" });
    };
    const onUnload = (e: BeforeUnloadEvent) => {
      if (exiting.current) return;
      e.preventDefault();
    };
    document.addEventListener("fullscreenchange", onFs);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("keydown", onKey, { capture: true });
    document.addEventListener("contextmenu", block);
    document.addEventListener("copy", block);
    document.addEventListener("cut", block);
    document.addEventListener("paste", block);
    document.addEventListener("drop", block);
    document.addEventListener("dragover", block);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("keydown", onKey, { capture: true });
      document.removeEventListener("contextmenu", block);
      document.removeEventListener("copy", block);
      document.removeEventListener("cut", block);
      document.removeEventListener("paste", block);
      document.removeEventListener("drop", block);
      document.removeEventListener("dragover", block);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [started, report, a.blockedAction]);

  async function enterFullscreen() {
    try {
      await document.documentElement.requestFullscreen({ navigationUI: "hide" });
      const kb = (navigator as unknown as { keyboard?: { lock?: (keys?: string[]) => Promise<void> } }).keyboard;
      await kb?.lock?.(["Escape", "F11", "F5", "F12", "MetaLeft", "MetaRight", "AltLeft", "Tab"]).catch(() => undefined);
      setFullscreen(true);
      setStarted(true);
      setWarning(null);
      try {
        window.sessionStorage.setItem(`arena:started:${sessionId}`, "1");
      } catch {
        // ixtiyoriy
      }
    } catch {
      toast.error(a.fullscreenUnsupported);
    }
  }

  function changeCode(value: string) {
    setCode(value);
    if (problem) store(codeKey(problem.id, lang), value);
  }

  function changeLang(value: string) {
    if (!isArenaLanguage(value) || !problem) return;
    store("arena:lang", value);
    select(problem.id, value);
  }

  async function run() {
    if (!problem || busy) return;
    setBusy("run");
    setPanel("run");
    const t0 = performance.now();
    const res = await runCodeAction(problem.id, lang, code, stdin);
    setTook(performance.now() - t0);
    setBusy(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setRunOut(res.data);
  }

  async function submit() {
    if (!problem || busy) return;
    setBusy("submit");
    setPanel("result");
    setResult(null);
    setTook(null);
    const t0 = performance.now();
    const res = await submitCodeAction(problem.id, lang, code);
    setTook(performance.now() - t0);
    setBusy(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    const r = res.data;
    setResult(r);
    if (r.status === "accepted" && r.newSolve) {
      const before = levelInfo(profile.xp).level;
      const after = levelInfo(r.totalXp).level;
      setProfile((p) => ({ ...p, xp: r.totalXp, coins: r.totalCoins, streak: r.streak }));
      if (r.sessionGoal) setSolvedCount(r.sessionSolved);
      beep(true);
      if (after > before) setLevelUp({ from: before, to: after });
      else celebrate(r.badges.length > 0);
      toast.success(format(a.reward, { xp: r.xp, coins: r.coins }), {
        description: r.firstTry ? a.firstTryBonus : undefined,
      });
      if (r.streakBonus) toast.success(format(a.streakBonusMsg, { n: r.streak, coins: r.streakBonus }));
      if (r.freezeUsed) toast.info(a.freezeUsedMsg);
      for (const b of r.badges) {
        const meta = badgeMeta(b);
        if (meta) toast.success(format(a.newBadge, { name: `${meta.icon} ${a.badgeTitles[meta.key]}` }));
      }
      if (after > before) toast.success(format(a.levelUp, { n: after }));
      if (r.sessionGoal && r.sessionSolved === r.sessionGoal) toast.success(a.goalReached, { duration: 8000 });
      router.refresh();
    } else if (r.status !== "accepted") {
      beep(false);
    }
  }

  function goNext() {
    const idx = view.problems.findIndex((p) => p.id === problem?.id);
    const next = view.problems.slice(idx + 1).find((p) => p.open);
    if (next) select(next.id, lang);
  }

  async function openHint() {
    if (!problem) return;
    const res = await unlockHintAction(problem.id);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setHints((h) => ({ ...h, [problem.id]: res.data }));
    router.refresh();
  }

  function unlock() {
    startTransition(async () => {
      const res = await unlockArenaAction(sessionId, codeInput);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setCodeInput("");
      setLocked(false);
      setWarning(null);
      router.refresh();
    });
  }

  function exit(withCode: boolean) {
    startTransition(async () => {
      exiting.current = true;
      const res = await exitArenaAction(sessionId, withCode ? codeInput : undefined);
      if (!res.ok) {
        exiting.current = false;
        toast.error(res.error);
        return;
      }
      try {
        window.sessionStorage.removeItem(`arena:started:${sessionId}`);
        (navigator as unknown as { keyboard?: { unlock?: () => void } }).keyboard?.unlock?.();
        if (document.fullscreenElement) await document.exitFullscreen();
      } catch {
        // ixtiyoriy
      }
      router.replace(`/student/arena/${view.id}`);
    });
  }

  const detail = problem?.detail ?? null;
  const solvedTotal = view.problems.filter((p) => p.solved).length;
  const lv = levelInfo(profile.xp);
  const verdictTone = useMemo(
    () => (s: string) =>
      s === "accepted" || s === "ok"
        ? "text-firuza"
        : s === "judge_error"
          ? "text-warning"
          : "text-destructive",
    [],
  );

  if (!session) return null;

  return (
    <div className="arena-noselect flex h-dvh flex-col bg-background text-foreground">
      {levelUp ? (
        <LevelUpOverlay
          from={levelUp.from}
          to={levelUp.to}
          title={a.levelUpTitle}
          rank={a.ranks[rankFor(levelUp.to)]}
          continueLabel={a.levelUpContinue}
          onClose={() => setLevelUp(null)}
        />
      ) : null}
      {/* Yuqori panel */}
      <header className="flex h-12 shrink-0 items-center gap-3 border-b bg-sidebar px-3 text-sm">
        <span className="font-semibold">⚔️ {view.title}</span>
        <span className="hidden items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary sm:inline-flex">
          {format(a.sessionGoalShort, { solved: solvedCount, goal })}
        </span>
        <div className="ml-auto flex items-center gap-3 tabular-nums">
          <span className="hidden items-center gap-1 md:inline-flex" title={a.timeInArena}>
            <ClockIcon className="size-4 text-muted-foreground" /> {elapsed(session.startedAt, now)}
          </span>
          <span className="inline-flex items-center gap-1" title="XP">
            <ZapIcon className="size-4 text-zar" /> {profile.xp}
            <span className="hidden text-xs text-muted-foreground lg:inline">· {format(a.level, { n: lv.level })}</span>
          </span>
          <span className="inline-flex items-center gap-1" title={a.coins}>
            <CoinsIcon className="size-4 text-zar" /> {profile.coins}
          </span>
          <span className="inline-flex items-center gap-1" title={a.streak}>
            <FlameIcon className="size-4 text-warning" /> {profile.streak}
          </span>
          <span className="hidden items-center gap-1 sm:inline-flex" title={a.violationsLabel}>
            <ShieldAlertIcon className="size-4 text-destructive" /> {session.violations}
          </span>
          <span className="hidden items-center gap-2 lg:inline-flex">
            <ArenaAvatar avatar={profile.avatar} frame={profile.frame} size="sm" />
            <span className="max-w-32 truncate">{playerName}</span>
          </span>
          <Button size="sm" variant={canExit ? "default" : "outline"} onClick={() => setExitOpen(true)}>
            <LogOutIcon className="size-4" />
            {a.exit}
          </Button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[13rem_minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* Masalalar roʻyxati */}
        <nav className="min-h-0 overflow-y-auto border-r bg-muted/20 p-2" aria-label={a.problems}>
          <p className="px-2 pb-2 text-xs font-medium text-muted-foreground">
            {format(a.progress, { solved: solvedTotal, total: view.problems.length })}
          </p>
          <ul className="space-y-0.5">
            {view.problems.map((p) => (
              <ProblemLink key={p.id} p={p} active={p.id === problem?.id} onSelect={() => p.open && p.id !== problem?.id && select(p.id, lang)} />
            ))}
          </ul>
        </nav>

        {/* Shart */}
        <section className="min-h-0 overflow-y-auto px-6 py-5">
          {problem && detail ? (
            <article className="space-y-5">
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">
                  {problem.code} · +{problem.xp} XP · +{problem.coins} 🪙
                </p>
                <h1 className="text-xl font-semibold">{problem.title}</h1>
                <p className="text-xs text-muted-foreground">
                  {format(a.limits, {
                    time: (detail.timeLimitMs / 1000).toString(),
                    mem: Math.round(detail.memoryKb / 1024),
                  })}
                  {detail.checker === "float" && detail.eps ? ` · ${format(a.precision, { eps: detail.eps })}` : ""}
                  {detail.checker === "nocase" ? ` · ${a.caseInsensitive}` : ""}
                </p>
              </div>
              <Markdown>{detail.statement}</Markdown>
              {detail.constraint ? (
                <div className="flex gap-2 rounded-lg border border-warning/40 bg-zar-soft p-3 text-sm">
                  <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-warning" />
                  <p>{detail.constraint}</p>
                </div>
              ) : null}
              {detail.inputSpec ? (
                <div className="space-y-1">
                  <h2 className="font-semibold">{a.input}</h2>
                  <Markdown>{detail.inputSpec}</Markdown>
                </div>
              ) : null}
              {detail.outputSpec ? (
                <div className="space-y-1">
                  <h2 className="font-semibold">{a.output}</h2>
                  <Markdown>{detail.outputSpec}</Markdown>
                </div>
              ) : null}
              <div className="space-y-2">
                <h2 className="font-semibold">{a.examples}</h2>
                {detail.samples.map((s, i) => (
                  <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <p className="mb-1 text-xs text-muted-foreground">{format(a.exampleIn, { n: i + 1 })}</p>
                      <pre className="rounded-md border bg-muted/50 p-2.5 font-mono text-sm whitespace-pre-wrap">{s.input}</pre>
                    </div>
                    <div>
                      <p className="mb-1 text-xs text-muted-foreground">{format(a.exampleOut, { n: i + 1 })}</p>
                      <pre className="rounded-md border bg-muted/50 p-2.5 font-mono text-sm whitespace-pre-wrap">{s.output}</pre>
                    </div>
                  </div>
                ))}
              </div>
              {detail.note ? (
                <div className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
                  <Markdown>{detail.note}</Markdown>
                </div>
              ) : null}
              {detail.hasHint ? (
                hint ? (
                  <div className="rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm">
                    <p className="mb-1 flex items-center gap-1.5 font-semibold">
                      <LightbulbIcon className="size-4 text-primary" /> {a.hint}
                    </p>
                    <Markdown>{hint}</Markdown>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <Button variant="outline" size="sm" onClick={openHint}>
                      <LightbulbIcon className="size-4" />
                      {detail.failedAttempts >= HINT_FREE_AFTER || problem.solved
                        ? a.hintFree
                        : format(a.hintBuy, { price: HINT_PRICE })}
                    </Button>
                    {detail.failedAttempts < HINT_FREE_AFTER && !problem.solved ? (
                      <span className="text-xs text-muted-foreground">
                        {format(a.hintFreeAfter, { n: HINT_FREE_AFTER - detail.failedAttempts })}
                      </span>
                    ) : null}
                  </div>
                )
              ) : null}
              {detail.author || detail.source ? (
                <p className="border-t pt-3 text-xs text-muted-foreground">
                  {detail.author ? `${a.author}: ${detail.author}` : ""}
                  {detail.author && detail.source ? " · " : ""}
                  {detail.source ?? ""}
                </p>
              ) : null}
            </article>
          ) : (
            <p className="text-sm text-muted-foreground">{a.problemsLocked}</p>
          )}
        </section>

        {/* Muharrir va natija */}
        <section className="flex min-h-0 flex-col border-l">
          <div className="flex items-center gap-2 border-b px-3 py-2">
            <NativeSelect
              aria-label={a.language}
              value={lang}
              onChange={(e) => changeLang(e.target.value)}
              className="h-8 w-48"
            >
              {ARENA_LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {LANGUAGE_LABELS[l]}
                </option>
              ))}
            </NativeSelect>
            <Button
              size="sm"
              variant="ghost"
              title={a.resetCode}
              onClick={() => changeCode(STARTERS[lang])}
              disabled={!problem}
            >
              <RotateCcwIcon className="size-4" />
            </Button>
            <div className="ml-auto flex gap-2">
              <Button size="sm" variant="outline" onClick={run} disabled={!problem || !!busy || locked}>
                {busy === "run" ? <Loader2Icon className="size-4 animate-spin" /> : <PlayIcon className="size-4" />}
                {a.run}
              </Button>
              <Button size="sm" onClick={submit} disabled={!problem || !!busy || locked}>
                {busy === "submit" ? <Loader2Icon className="size-4 animate-spin" /> : <SendIcon className="size-4" />}
                {a.submit}
              </Button>
            </div>
          </div>
          <div className="min-h-0 flex-[3]">
            <CodeEditor
              value={code}
              language={lang}
              dark={resolvedTheme === "dark"}
              onChange={changeCode}
              onBlocked={() => toast.warning(a.blockedAction, { id: "arena-blocked" })}
              readOnly={locked || !problem}
            />
          </div>
          <div className="flex min-h-0 flex-[2] flex-col border-t">
            <div className="flex gap-1 border-b px-2 pt-1.5">
              {(["run", "result"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setPanel(t)}
                  className={cn(
                    "rounded-t-md px-3 py-1.5 text-sm",
                    panel === t ? "bg-muted font-medium" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t === "run" ? a.runTab : a.resultTab}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3 text-sm">
              {panel === "run" ? (
                <div className="grid grid-cols-1 h-full gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-muted-foreground" htmlFor="arena-stdin">
                      {a.customInput}
                    </label>
                    <Textarea
                      id="arena-stdin"
                      value={stdin}
                      onChange={(e) => setStdin(e.target.value)}
                      onPaste={(e) => e.preventDefault()}
                      className="min-h-24 flex-1 resize-none font-mono text-sm"
                      spellCheck={false}
                    />
                  </div>
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className="text-xs text-muted-foreground">
                      {a.stdout}
                      {runOut ? (
                        <span className={cn("ml-2 font-medium", verdictTone(runOut.status))}>
                          {a.verdicts[runOut.status]}
                          {runOut.timeMs != null ? ` · ${runOut.timeMs} ms` : ""}
                        </span>
                      ) : null}
                    </p>
                    <pre className="min-h-24 flex-1 overflow-auto rounded-md border bg-muted/40 p-2 font-mono text-sm whitespace-pre-wrap">
                      {busy === "run" ? <JudgeTimer label={a.running} inline /> : runOut ? runOut.compileOutput || runOut.stdout || runOut.stderr : ""}
                    </pre>
                    {runOut?.stderr && runOut.stdout ? (
                      <pre className="max-h-24 overflow-auto rounded-md border border-destructive/30 bg-destructive/5 p-2 font-mono text-xs whitespace-pre-wrap text-destructive">
                        {runOut.stderr}
                      </pre>
                    ) : null}
                  </div>
                </div>
              ) : busy === "submit" ? (
                <JudgeTimer label={a.judging} tips />
              ) : result ? (
                <div className={cn("space-y-2", result.status === "accepted" ? "arena-pop" : "arena-shake")}>
                  <p className={cn("text-lg font-semibold", verdictTone(result.status))}>
                    {result.status === "accepted" ? "✅ " : "❌ "}
                    {a.verdicts[result.status as keyof typeof a.verdicts] ?? result.status}
                  </p>
                  {took !== null ? (
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {a.judgeTook.replace("{s}", (took / 1000).toFixed(2))}
                    </p>
                  ) : null}
                  {result.status !== "constraint" && result.total ? (
                    <p className="text-muted-foreground">
                      {format(a.testsPassed, { passed: result.passed, total: result.total })}
                      {result.failedTest ? ` · ${format(a.failedOn, { n: result.failedTest })}` : ""}
                      {result.timeMs != null ? ` · ${result.timeMs} ms` : ""}
                    </p>
                  ) : null}
                  {result.status === "constraint" && result.message ? (
                    <p>{format(a.constraintBroken, { token: result.message })}</p>
                  ) : result.message ? (
                    <div>
                      <p className="mb-1 text-xs text-muted-foreground">
                        {result.status === "wrong_answer" ? a.yourOutput : a.errorDetails}
                      </p>
                      <pre className="max-h-40 overflow-auto rounded-md border bg-muted/40 p-2 font-mono text-xs whitespace-pre-wrap">
                        {result.message}
                      </pre>
                    </div>
                  ) : result.status !== "accepted" && result.failedTest && result.failedTest > (detail?.samples.length ?? 0) ? (
                    <p className="text-xs text-muted-foreground">{a.hiddenTestFailed}</p>
                  ) : null}
                  {result.status === "accepted" ? (
                    <div className="flex flex-wrap items-center gap-3">
                      {result.newSolve ? (
                        <span className="font-medium text-firuza">
                          {format(a.reward, { xp: result.xp, coins: result.coins })}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">{a.alreadySolved}</span>
                      )}
                      <Button size="sm" variant="outline" onClick={goNext}>
                        {a.nextProblem} <ChevronRightIcon className="size-4" />
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="text-muted-foreground">{a.resultEmpty}</p>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Boshlash / toʻliq ekranga qaytish */}
      {!locked && (!started || !fullscreen) ? (
        <Overlay>
          <MaximizeIcon className="mx-auto size-10 text-primary" />
          <h2 className="text-xl font-semibold">{started ? a.returnTitle : a.startTitle}</h2>
          {warning ? (
            <p className="text-sm text-destructive">
              {format(a.warningText, { left: Math.max(0, warning.limit - warning.strikes) })}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">{format(a.startText, { goal })}</p>
          )}
          <Button size="lg" onClick={enterFullscreen}>
            <MaximizeIcon className="size-4" />
            {started ? a.returnFullscreen : a.startButton}
          </Button>
        </Overlay>
      ) : null}

      {/* Ogohlantirish (toʻliq ekranda qolgan boʻlsa ham) */}
      {!locked && started && fullscreen && warning ? (
        <Overlay>
          <TriangleAlertIcon className="mx-auto size-10 text-warning" />
          <h2 className="text-xl font-semibold">{a.warningTitle}</h2>
          <p className="text-sm">{format(a.warningText, { left: Math.max(0, warning.limit - warning.strikes) })}</p>
          <Button onClick={() => setWarning(null)}>{a.understood}</Button>
        </Overlay>
      ) : null}

      {/* Blok */}
      {locked ? (
        <Overlay danger>
          <LockIcon className="mx-auto size-10 text-destructive" />
          <h2 className="text-xl font-semibold">{a.lockedTitle}</h2>
          <p className="text-sm text-muted-foreground">{a.lockedText}</p>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              unlock();
            }}
          >
            <Input
              type="password"
              autoComplete="off"
              placeholder={a.teacherCode}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              aria-label={a.teacherCode}
            />
            <Button type="submit" disabled={pending || !codeInput}>
              {a.unlock}
            </Button>
          </form>
          <Button variant="ghost" size="sm" onClick={() => router.refresh()}>
            {a.checkAgain}
          </Button>
        </Overlay>
      ) : null}

      {/* Chiqish */}
      {exitOpen && !locked ? (
        <Overlay>
          <LogOutIcon className="mx-auto size-9 text-primary" />
          <h2 className="text-xl font-semibold">{a.exitTitle}</h2>
          {canExit ? (
            <>
              <p className="text-sm text-muted-foreground">{a.exitGoalDone}</p>
              <div className="flex justify-center gap-2">
                <Button variant="outline" onClick={() => setExitOpen(false)}>
                  {m.common.cancel}
                </Button>
                <Button onClick={() => exit(false)} disabled={pending}>
                  {a.exit}
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">{format(a.exitNeedCode, { left: goal - solvedCount })}</p>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  exit(true);
                }}
              >
                <Input
                  type="password"
                  autoComplete="off"
                  placeholder={a.teacherCode}
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  aria-label={a.teacherCode}
                />
                <Button type="submit" disabled={pending || !codeInput}>
                  {a.exit}
                </Button>
              </form>
              <Button variant="ghost" size="sm" onClick={() => setExitOpen(false)}>
                {a.backToProblems}
              </Button>
            </>
          )}
        </Overlay>
      ) : null}
    </div>
  );
}

/** Tekshiruv davomida jonli sekundomer (ms aniqlikda) va almashib turuvchi maslahatlar. */
function JudgeTimer({ label, tips = false, inline = false }: { label: string; tips?: boolean; inline?: boolean }) {
  const a = m.arena;
  const [ms, setMs] = useState(0);
  useEffect(() => {
    const t0 = performance.now();
    let raf = 0;
    const loop = () => {
      setMs(performance.now() - t0);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  const secs = (ms / 1000).toFixed(3);
  if (inline) {
    return (
      <span className="tabular-nums">
        {label} {secs} s
      </span>
    );
  }
  const tip = tips && a.judgeTips.length ? a.judgeTips[Math.floor(ms / 4500) % a.judgeTips.length] : null;
  return (
    <div className="space-y-3" role="status" aria-live="polite">
      <p className="flex items-center gap-2 text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" aria-hidden /> {label}
      </p>
      <p className="font-mono text-3xl font-semibold tabular-nums" aria-hidden>
        {secs}
        <span className="ml-1 text-base font-normal text-muted-foreground">s</span>
      </p>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div className="arena-judge-bar h-full w-1/3 rounded-full bg-primary" />
      </div>
      {tip ? <p className="text-sm text-muted-foreground">💡 {tip}</p> : null}
    </div>
  );
}

function ProblemLink({ p, active, onSelect }: { p: ProblemItem; active: boolean; onSelect: () => void }) {
  return (
    <li>
      <button
        type="button"
        disabled={!p.open}
        onClick={onSelect}
        className={cn(
          "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
          active ? "bg-primary/10 font-medium text-primary" : p.open ? "hover:bg-muted" : "cursor-not-allowed opacity-50",
        )}
      >
        {p.solved ? (
          <CheckCircle2Icon className="size-4 shrink-0 text-firuza" />
        ) : p.open ? (
          <CircleIcon className="size-4 shrink-0 text-primary" />
        ) : (
          <LockIcon className="size-3.5 shrink-0" />
        )}
        <span className="w-6 shrink-0 text-xs tabular-nums text-muted-foreground">{p.position + 1}</span>
        <span className="truncate">{p.title}</span>
      </button>
    </li>
  );
}

function Overlay({ children, danger = false }: { children: React.ReactNode; danger?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-md" role="dialog" aria-modal>
      <div
        className={cn(
          "arena-pop w-full max-w-md space-y-4 rounded-xl border bg-card p-6 text-center shadow-2xl",
          danger && "border-destructive/50",
        )}
      >
        {children}
      </div>
    </div>
  );
}
