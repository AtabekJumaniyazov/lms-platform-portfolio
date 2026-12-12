// Oʻyin mexanikasi: daraja, unvon, nishonlar va doʻkon koʻrinishi (server va brauzer uchun umumiy).

/** L-darajaga yetish uchun jami XP: 25·L·(L−1) — 0, 50, 150, 300, 500, … */
export function levelThreshold(level: number): number {
  return 25 * level * (level - 1);
}

export function levelInfo(xp: number) {
  let level = 1;
  while (levelThreshold(level + 1) <= xp && level < 200) level++;
  const from = levelThreshold(level);
  const to = levelThreshold(level + 1);
  return { level, from, to, progress: Math.min(1, (xp - from) / (to - from)) };
}

export const RANK_KEYS = [
  "novice",
  "explorer",
  "coder",
  "solver",
  "algorithmist",
  "master",
  "grandmaster",
  "legend",
] as const;
export type RankKey = (typeof RANK_KEYS)[number];

/** Unvon: har 3 darajada yangisi. */
export function rankFor(level: number): RankKey {
  return RANK_KEYS[Math.min(RANK_KEYS.length - 1, Math.floor((level - 1) / 3))];
}

export const BADGES = [
  { key: "first_solve", icon: "🎯", coins: 5 },
  { key: "solved_10", icon: "🔟", coins: 15 },
  { key: "solved_25", icon: "🥉", coins: 30 },
  { key: "solved_50", icon: "🥈", coins: 60 },
  { key: "solved_100", icon: "🥇", coins: 120 },
  { key: "sniper_10", icon: "🏹", coins: 25 },
  { key: "sniper_30", icon: "🎖️", coins: 60 },
  { key: "bilingual", icon: "🔤", coins: 15 },
  { key: "polyglot", icon: "🌐", coins: 50 },
  { key: "streak_3", icon: "🔥", coins: 10 },
  { key: "streak_7", icon: "⚡", coins: 25 },
  { key: "streak_30", icon: "☄️", coins: 100 },
  { key: "set_complete", icon: "🏆", coins: 50 },
] as const;
export type BadgeKey = (typeof BADGES)[number]["key"];

export function badgeMeta(key: string) {
  return BADGES.find((b) => b.key === key) ?? null;
}

export type ItemKind = "avatar" | "frame" | "color" | "freeze";

/** Ramka va ism rangining CSS klasslari (globals.css). */
export function frameClass(key: string | null | undefined): string {
  return key && key !== "frame-none" ? `arena-${key}` : "arena-frame-none";
}

export function colorClass(key: string | null | undefined): string {
  return key && key !== "color-default" ? `arena-${key}` : "";
}

export const HINT_PRICE = 15;
export const HINT_FREE_AFTER = 3;

/** Avatar kalitlari -> emoji (doʻkon katalogi bilan bir xil; migratsiyadagi arena_items). */
export const AVATAR_EMOJI: Record<string, string> = {
  "avatar-fox": "🦊",
  "avatar-cat": "🐱",
  "avatar-panda": "🐼",
  "avatar-owl": "🦉",
  "avatar-rocket": "🚀",
  "avatar-tiger": "🐯",
  "avatar-robot": "🤖",
  "avatar-dragon": "🐲",
  "avatar-brain": "🧠",
  "avatar-unicorn": "🦄",
  "avatar-alien": "👾",
  "avatar-crown": "👑",
};

export function avatarEmoji(key: string | null | undefined): string {
  return (key && AVATAR_EMOJI[key]) || "🦊";
}
