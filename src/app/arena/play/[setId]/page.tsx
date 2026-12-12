import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ArenaPlayClient } from "@/components/arena/arena-play-client";
import { requireRole } from "@/lib/auth/session";
import { getArenaOverview, getArenaSetView } from "@/lib/data/arena";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

// Kod tekshiruvi (Judge0) bir necha soniya davom etishi mumkin
export const maxDuration = 60;

export const generateMetadata = localizedMetadata(() => ({ title: m.arena.title }));

/** Arena: ilova qobigʻisiz, toʻliq ekranda ishlaydigan sahifa. */
export default function ArenaPlayRoute({ params }: PageProps<"/arena/play/[setId]">) {
  return (
    <Suspense fallback={<div className="h-dvh animate-pulse bg-muted/30" />}>
      <ArenaPlayLoader params={params} />
    </Suspense>
  );
}

async function ArenaPlayLoader({ params }: { params: Promise<{ setId: string }> }) {
  const user = await requireRole("student");
  const { setId } = await params;
  const [view, overview] = await Promise.all([getArenaSetView(setId), getArenaOverview()]);
  if (!view || !overview) redirect("/student/arena");
  if (!view.session) {
    // Boshqa mavzuda ochiq sessiya boʻlsa — oʻsha yerga
    if (overview.activeSession) redirect(`/arena/play/${overview.activeSession.setId}`);
    redirect(`/student/arena/${setId}`);
  }
  return <ArenaPlayClient view={view} profile={overview.profile} playerName={user.fullName} />;
}
