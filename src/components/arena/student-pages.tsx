import Link from "next/link";
import { redirect } from "next/navigation";
import {
  BookOpenIcon,
  CheckCircle2Icon,
  CircleIcon,
  CoinsIcon,
  FlameIcon,
  LockIcon,
  ShieldIcon,
  SnowflakeIcon,
  StoreIcon,
  SwordsIcon,
  TrophyIcon,
  ZapIcon,
} from "lucide-react";
import { BackLink } from "@/components/courses/lesson-reader";
import { EmptyState, PageHeader } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BADGES, badgeMeta, levelInfo, rankFor } from "@/lib/arena/game";
import type { ArenaProfile, Gate } from "@/lib/arena/model";
import type { SessionUser } from "@/lib/auth/session";
import {
  getArenaOverview,
  getArenaSetView,
  getLeaderboard,
  getLoginStreak,
  getShop,
  getWeeklyWinners,
  type LoginStreak,
  type WeeklyWinners,
} from "@/lib/data/arena";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { ArenaMapClient } from "./arena-map-client";
import { ArenaAvatar, PlayerName } from "./avatar";
import { ShopButton, StartArenaButton } from "./student-controls";

const a = () => m.arena;

// ---------------------------------------------------------------------
// Profil kartasi
// ---------------------------------------------------------------------
export function ProfileCard({
  user,
  profile,
  solved,
  badges,
}: {
  user: SessionUser;
  profile: ArenaProfile;
  solved: number;
  badges: string[];
}) {
  const lv = levelInfo(profile.xp);
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex flex-col gap-5 bg-gradient-to-br from-accent/60 via-transparent to-zar-soft/60 p-5 sm:flex-row sm:items-center">
        <ArenaAvatar avatar={profile.avatar} frame={profile.frame} size="lg" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <PlayerName name={user.fullName} color={profile.nameColor} className="text-lg" />
            <Badge variant="secondary">{a().ranks[rankFor(lv.level)]}</Badge>
          </div>
          <div>
            <div className="mb-1 flex justify-between text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{format(a().level, { n: lv.level })}</span>
              <span className="tabular-nums">
                {profile.xp} / {lv.to} XP
              </span>
            </div>
            <div
              className="h-2.5 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-label={format(a().nextLevel, { n: lv.to - profile.xp })}
              aria-valuenow={Math.round(lv.progress * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-zar-bright transition-all"
                style={{ width: `${Math.round(lv.progress * 100)}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{format(a().nextLevel, { n: lv.to - profile.xp })}</p>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-2 text-center sm:w-80">
          <Stat icon={ZapIcon} tone="text-zar" value={profile.xp} label="XP" />
          <Stat icon={CoinsIcon} tone="text-zar" value={profile.coins} label={a().coins} />
          <Stat icon={FlameIcon} tone="text-warning" value={profile.streak} label={a().streak} />
          <Stat icon={CheckCircle2Icon} tone="text-firuza" value={solved} label={a().solvedShort} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t px-5 py-3">
        {badges.length === 0 ? (
          <p className="text-xs text-muted-foreground">{a().noBadges}</p>
        ) : (
          badges.map((key) => {
            const meta = badgeMeta(key);
            return meta ? (
              <span
                key={key}
                className="inline-flex items-center gap-1 rounded-full border bg-background px-2.5 py-1 text-xs"
                title={a().badgeDescs[meta.key]}
              >
                <span aria-hidden>{meta.icon}</span>
                {a().badgeTitles[meta.key]}
              </span>
            ) : null;
          })
        )}
        {profile.freezes > 0 ? (
          <span className="ml-auto inline-flex items-center gap-1 text-xs text-primary">
            <SnowflakeIcon className="size-3.5" /> {format(a().freezesHeld, { n: profile.freezes })}
          </span>
        ) : null}
      </div>
    </Card>
  );
}

function Stat({
  icon: Icon,
  value,
  label,
  tone,
}: {
  icon: typeof ZapIcon;
  value: number;
  label: string;
  tone: string;
}) {
  return (
    <div className="rounded-lg border bg-background/70 px-1 py-2">
      <Icon className={cn("mx-auto size-4", tone)} aria-hidden />
      <p className="mt-1 text-lg leading-none font-semibold tabular-nums">{value}</p>
      <p className="mt-1 truncate text-[11px] text-muted-foreground">{label}</p>
    </div>
  );
}

function ArenaTabs({ active }: { active: "home" | "shop" | "leaderboard" }) {
  const tabs = [
    { key: "home", href: "/student/arena", label: a().title, icon: SwordsIcon },
    { key: "shop", href: "/student/arena/shop", label: a().shop, icon: StoreIcon },
    { key: "leaderboard", href: "/student/arena/leaderboard", label: a().leaderboard, icon: TrophyIcon },
  ] as const;
  return (
    <nav className="flex gap-1 overflow-x-auto rounded-lg border bg-muted/40 p-1" aria-label={a().title}>
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={active === t.key ? "page" : undefined}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm whitespace-nowrap transition-colors",
            active === t.key ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <t.icon className="size-4" aria-hidden />
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

// ---------------------------------------------------------------------
// Bosqichlar: darslik -> test -> masalalar
// ---------------------------------------------------------------------
function Steps({
  gate,
  courseId,
  lessonId,
  quizId,
  passPercent,
  solved,
  total,
}: {
  gate: Gate;
  courseId: string;
  lessonId: string | null;
  quizId: string | null;
  passPercent: number;
  solved: number;
  total: number;
}) {
  const steps = [
    {
      done: gate.lessonDone,
      title: a().stepLesson,
      text: gate.lessonDone ? a().lessonDone : a().lessonTodo,
      href: lessonId ? `/student/courses/${courseId}/lessons/${lessonId}` : null,
      cta: a().openLesson,
      active: !gate.lessonDone,
    },
    {
      done: gate.quizPassed,
      title: a().stepQuiz,
      text:
        gate.quizBest !== null && gate.quizMax
          ? format(a().quizBest, { best: gate.quizBest, max: gate.quizMax, p: passPercent })
          : format(a().quizTodo, { p: passPercent }),
      href: quizId && gate.lessonDone ? `/student/assignments/${quizId}` : null,
      cta: a().openQuiz,
      active: gate.lessonDone && !gate.quizPassed,
    },
    {
      done: total > 0 && solved >= total,
      title: a().stepProblems,
      text: gate.problemsOpen ? format(a().progress, { solved, total }) : a().problemsLocked,
      href: null,
      cta: "",
      active: gate.problemsOpen,
    },
  ];
  return (
    <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {steps.map((s, i) => (
        <li
          key={s.title}
          className={cn(
            "flex gap-3 rounded-lg border p-3",
            s.done ? "border-firuza/40 bg-firuza/5" : s.active ? "border-primary/40 bg-primary/5" : "opacity-70",
          )}
        >
          <span
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
              s.done ? "bg-firuza text-primary-foreground" : s.active ? "bg-primary text-primary-foreground" : "bg-muted",
            )}
          >
            {s.done ? <CheckCircle2Icon className="size-4" /> : i + 1}
          </span>
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-medium">{s.title}</p>
            <p className="text-xs text-muted-foreground">{s.text}</p>
            {s.href && !s.done ? (
              <Button asChild size="sm" variant={s.active ? "default" : "outline"} className="mt-1 h-7">
                <Link href={s.href}>{s.cta}</Link>
              </Button>
            ) : s.href && s.done ? (
              <Link href={s.href} className="text-xs text-primary underline-offset-2 hover:underline">
                {s.cta}
              </Link>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

// ---------------------------------------------------------------------
// Arena bosh sahifasi
// ---------------------------------------------------------------------
export async function ArenaHomePage({ user }: { user: SessionUser }) {
  const [data, streak, weekly] = await Promise.all([getArenaOverview(), getLoginStreak(user.id), getWeeklyWinners()]);
  if (!data) redirect("/student");
  return (
    <div className="space-y-6">
      <PageHeader title={a().title} description={a().description} />
      <ArenaTabs active="home" />
      <ProfileCard user={user} profile={data.profile} solved={data.solvedTotal} badges={data.badges} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <LoginStreakCard streak={streak} />
        <WeeklyWinnersCard data={weekly} />
      </div>
      {data.activeSession ? (
        <Card className="flex-row items-center justify-between gap-3 border-warning/50 bg-warning/5 px-5 py-4">
          <p className="text-sm font-medium">{a().activeBanner}</p>
          <Button asChild>
            <Link href={`/arena/play/${data.activeSession.setId}`}>{a().continueArena}</Link>
          </Button>
        </Card>
      ) : null}
      {data.sets.length === 0 ? (
        <EmptyState icon={SwordsIcon} text={a().noSets} />
      ) : (
        <div className="space-y-4">
          <ArenaMapClient
            sets={data.sets.map((s) => ({
              id: s.id,
              title: s.title,
              solved: s.solved,
              total: s.total,
              state: s.total > 0 && s.solved >= s.total ? "done" : s.gate.problemsOpen ? "open" : "locked",
            }))}
            labels={{ progress: a().progress, locked: a().mapLocked, map: a().mapLabel }}
          />
          {data.sets.map((s) => (
            <Card key={s.id} className="gap-4 px-5 py-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">{s.courseTitle}</p>
                  <h2 className="font-display text-xl font-semibold">{s.title}</h2>
                  {s.description ? <p className="text-sm text-muted-foreground">{s.description}</p> : null}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm tabular-nums text-muted-foreground">
                    {format(a().progress, { solved: s.solved, total: s.total })}
                  </span>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/student/arena/${s.id}`}>{a().openSet}</Link>
                  </Button>
                </div>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-firuza"
                  style={{ width: `${s.total ? Math.round((s.solved / s.total) * 100) : 0}%` }}
                />
              </div>
              <Steps
                gate={s.gate}
                courseId={s.courseId}
                lessonId={s.lessonId}
                quizId={s.quizAssignmentId}
                passPercent={s.quizPassPercent}
                solved={s.solved}
                total={s.total}
              />
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Mavzu sahifasi: bosqichlar, qoidalar va masalalar xaritasi
// ---------------------------------------------------------------------
export async function ArenaSetPage({ setId }: { setId: string }) {
  const [view, overview] = await Promise.all([getArenaSetView(setId), getArenaOverview()]);
  if (!view || !overview) redirect("/student/arena");
  const solved = view.problems.filter((p) => p.solved).length;
  const total = view.problems.length;
  const otherSession = overview.activeSession && overview.activeSession.setId !== view.id;
  const done = total > 0 && solved === total;

  return (
    <div className="space-y-6">
      <BackLink href="/student/arena" label={a().title} />
      <PageHeader
        title={view.title}
        description={view.description ?? undefined}
        actions={
          view.session ? (
            <Button asChild>
              <Link href={`/arena/play/${view.id}`}>{a().continueArena}</Link>
            </Button>
          ) : view.gate.problemsOpen && !done && !otherSession ? (
            <StartArenaButton setId={view.id} />
          ) : null
        }
      />
      <Steps
        gate={view.gate}
        courseId={view.courseId}
        lessonId={view.lessonId}
        quizId={view.quizAssignmentId}
        passPercent={view.quizPassPercent}
        solved={solved}
        total={total}
      />
      {done ? (
        <Card className="items-center gap-2 border-firuza/40 bg-firuza/5 py-6 text-center">
          <TrophyIcon className="size-8 text-zar" />
          <p className="font-semibold">{a().setDone}</p>
        </Card>
      ) : null}
      {otherSession ? <p className="text-sm text-warning">{m.mutations.arenaOtherSession}</p> : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_20rem]">
        <Card className="gap-3 px-5 py-5">
          <h2 className="font-semibold">{format(a().problemMap, { solved, total })}</h2>
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-8 md:grid-cols-10">
            {view.problems.map((p) => (
              <div
                key={p.id}
                title={`${p.code} — ${p.title}`}
                className={cn(
                  "flex aspect-square flex-col items-center justify-center rounded-lg border text-xs font-semibold tabular-nums",
                  p.solved
                    ? "border-firuza/50 bg-firuza-soft text-firuza"
                    : p.open && view.gate.problemsOpen
                      ? "border-primary bg-primary/10 text-primary ring-2 ring-primary/30"
                      : "bg-muted/50 text-muted-foreground",
                )}
              >
                {p.solved ? (
                  <CheckCircle2Icon className="size-4" />
                ) : p.open && view.gate.problemsOpen ? (
                  <CircleIcon className="size-4" />
                ) : (
                  <LockIcon className="size-3.5" />
                )}
                <span className="mt-0.5">{p.position + 1}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card className="gap-3 px-5 py-5">
          <h2 className="flex items-center gap-2 font-semibold">
            <ShieldIcon className="size-4 text-primary" /> {a().rulesTitle}
          </h2>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
            <li>{a().rule1}</li>
            <li>{a().rule2}</li>
            <li>{format(a().rule3, { n: view.lockAfterViolations })}</li>
            <li>{format(a().rule4, { goal: view.sessionGoal })}</li>
            <li>{a().rule5}</li>
            <li>{a().rule6}</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Doʻkon
// ---------------------------------------------------------------------
export async function ArenaShopPage({ user }: { user: SessionUser }) {
  const shop = await getShop(user.id);
  const kinds = ["avatar", "frame", "color", "freeze"] as const;
  const equipped = new Set([shop.profile.avatar, shop.profile.frame, shop.profile.nameColor]);
  return (
    <div className="space-y-6">
      <PageHeader
        title={a().shop}
        description={a().shopDesc}
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-full border bg-zar-soft px-3 py-1.5 text-sm font-semibold text-warning">
            <CoinsIcon className="size-4" /> {shop.profile.coins}
          </span>
        }
      />
      <ArenaTabs active="shop" />
      {kinds.map((kind) => (
        <section key={kind} className="space-y-3">
          <h2 className="font-semibold">{a().kinds[kind]}</h2>
          {kind === "freeze" ? <p className="text-sm text-muted-foreground">{a().freezeDesc}</p> : null}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {shop.items
              .filter((i) => i.kind === kind)
              .map((item) => {
                const owned = item.price === 0 || shop.owned.has(item.key);
                const isOn = equipped.has(item.key);
                return (
                  <Card key={item.key} className={cn("items-center gap-2 px-3 py-4 text-center", isOn && "ring-2 ring-primary")}>
                    {kind === "avatar" ? (
                      <ArenaAvatar avatar={item.key} frame={shop.profile.frame} size="md" />
                    ) : kind === "frame" ? (
                      <ArenaAvatar avatar={shop.profile.avatar} frame={item.key} size="md" />
                    ) : kind === "color" ? (
                      <PlayerName name={user.fullName.split(" ")[0] ?? user.fullName} color={item.key} className="py-2.5" />
                    ) : (
                      <SnowflakeIcon className="size-11 text-primary" />
                    )}
                    <p className="text-xs text-muted-foreground">{a().itemNames[item.key as keyof ReturnType<typeof a>["itemNames"]] ?? item.key}</p>
                    <ShopButton
                      itemKey={item.key}
                      price={item.price}
                      state={
                        kind === "freeze"
                          ? shop.profile.freezes >= 2
                            ? "max"
                            : "buy"
                          : isOn
                            ? "equipped"
                            : owned
                              ? "owned"
                              : "buy"
                      }
                      affordable={shop.profile.coins >= item.price}
                    />
                  </Card>
                );
              })}
          </div>
        </section>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------
// Reyting
// ---------------------------------------------------------------------
const PERIODS = ["week", "month", "all"] as const;

export async function ArenaLeaderboardPage({ params }: { params: { course?: string; period?: string } }) {
  const overview = await getArenaOverview();
  if (!overview) redirect("/student");
  const courses = [...new Map(overview.sets.map((s) => [s.courseId, s.courseTitle])).entries()];
  const courseId = courses.find(([id]) => id === params.course)?.[0] ?? courses[0]?.[0];
  const period = (PERIODS as readonly string[]).includes(params.period ?? "") ? (params.period as (typeof PERIODS)[number]) : "week";
  const rows = courseId ? await getLeaderboard(courseId, period) : [];
  const query = (p: Record<string, string>) => `?${new URLSearchParams({ course: courseId ?? "", period, ...p })}`;

  return (
    <div className="space-y-6">
      <PageHeader title={a().leaderboard} description={a().leaderboardDesc} />
      <ArenaTabs active="leaderboard" />
      <div className="flex flex-wrap items-center gap-2">
        {courses.length > 1
          ? courses.map(([id, title]) => (
              <Button key={id} asChild size="sm" variant={id === courseId ? "default" : "outline"}>
                <Link href={query({ course: id })}>{title}</Link>
              </Button>
            ))
          : null}
        <div className="ml-auto flex gap-1">
          {PERIODS.map((p) => (
            <Button key={p} asChild size="sm" variant={p === period ? "secondary" : "ghost"}>
              <Link href={query({ period: p })}>{a().periods[p]}</Link>
            </Button>
          ))}
        </div>
      </div>
      {!rows || rows.length === 0 ? (
        <EmptyState icon={TrophyIcon} text={a().noRows} />
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">#</TableHead>
                <TableHead>{a().student}</TableHead>
                <TableHead className="text-right">XP</TableHead>
                <TableHead className="hidden text-right sm:table-cell">{a().solvedShort}</TableHead>
                <TableHead className="hidden text-right sm:table-cell">{a().streak}</TableHead>
                <TableHead className="hidden text-right md:table-cell">{a().level0}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r, i) => (
                <TableRow key={r.studentId} className={cn(r.me && "bg-primary/5")}>
                  <TableCell className="font-semibold tabular-nums">
                    {i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <ArenaAvatar avatar={r.avatar} frame={r.frame} size="sm" />
                      <PlayerName name={r.name} color={r.nameColor} />
                      {r.me ? <Badge variant="outline">{a().you}</Badge> : null}
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{r.xp}</TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">{r.solved}</TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">
                    {r.streak > 0 ? `🔥 ${r.streak}` : "—"}
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums md:table-cell">{levelInfo(r.totalXp).level}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      <Card className="gap-2 px-5 py-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <BookOpenIcon className="size-4" /> {a().badgesAll}
        </h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {BADGES.map((b) => (
            <div key={b.key} className="flex items-start gap-2 text-sm">
              <span className="text-lg leading-none" aria-hidden>
                {b.icon}
              </span>
              <div>
                <p className="font-medium">
                  {a().badgeTitles[b.key]} <span className="text-xs text-warning">+{b.coins}</span>
                </p>
                <p className="text-xs text-muted-foreground">{a().badgeDescs[b.key]}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function LoginStreakCard({ streak }: { streak: LoginStreak }) {
  const day = streak.streak > 0 ? ((streak.streak - 1) % 7) + 1 : 0;
  return (
    <Card className="gap-3 px-5 py-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">🔥 {a().streakTitle}</h2>
        <span className="text-sm tabular-nums text-muted-foreground">{format(a().streakText, { n: streak.streak })}</span>
      </div>
      <ol className="grid grid-cols-7 gap-1.5" aria-label={a().streakTitle}>
        {[1, 2, 3, 4, 5, 6, 7].map((d) => (
          <li
            key={d}
            className={cn(
              "flex flex-col items-center rounded-md border px-1 py-1.5 text-xs tabular-nums",
              d <= day ? "border-amber-500/50 bg-amber-500/15 font-semibold" : "text-muted-foreground",
            )}
          >
            <span>{d}</span>
            <span className="text-[10px]">+{d * 5}</span>
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted-foreground">{a().streakHint}</p>
    </Card>
  );
}

function WeeklyWinnersCard({ data }: { data: WeeklyWinners }) {
  const medal = ["🥇", "🥈", "🥉"];
  return (
    <Card className="gap-3 px-5 py-4">
      <div className="space-y-0.5">
        <h2 className="font-semibold">🏆 {a().weeklyTitle}</h2>
        {data.week ? (
          <p className="text-xs text-muted-foreground">{format(a().weeklyWeek, { date: data.week })}</p>
        ) : null}
      </div>
      {data.groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">{a().weeklyEmpty}</p>
      ) : (
        <div className="space-y-3">
          {data.groups.map((g) => (
            <div key={g.group}>
              <p className="text-xs font-medium text-muted-foreground">{g.group}</p>
              <ul className="space-y-0.5 text-sm">
                {g.winners.map((w) => (
                  <li key={w.rank} className={cn("flex items-center gap-2", w.me && "font-semibold text-primary")}>
                    <span aria-hidden>{medal[w.rank - 1]}</span>
                    <span className="min-w-0 flex-1 truncate">{w.name}</span>
                    <span className="tabular-nums text-muted-foreground">{w.xp} XP · +{w.coins}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">{a().weeklyHint}</p>
    </Card>
  );
}
