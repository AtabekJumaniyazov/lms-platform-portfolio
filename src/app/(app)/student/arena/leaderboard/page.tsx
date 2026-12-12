import { ArenaLeaderboardPage } from "@/components/arena/student-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.arena.leaderboard }));

export default async function StudentArenaLeaderboardRoute({ searchParams }: PageProps<"/student/arena/leaderboard">) {
  await requireRole("student");
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return <ArenaLeaderboardPage params={{ course: one(sp.course), period: one(sp.period) }} />;
}
