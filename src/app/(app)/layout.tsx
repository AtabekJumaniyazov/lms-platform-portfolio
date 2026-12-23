import { Suspense } from "react";
import { redirect } from "next/navigation";
import { DailyCheckin } from "@/components/arena/daily-checkin";
import { AppFrame, AppFrameSkeleton } from "@/components/app-shell/app-frame";
import { PageSkeleton } from "@/components/page";
import { requireUser } from "@/lib/auth/session";
import { getActiveArenaSession } from "@/lib/data/arena";
import { getPlatformName } from "@/lib/settings/data";
import { m } from "@/i18n";

/**
 * Ilova qobigʻi. Sessiyani oʻqish soʻrov vaqtida boʻladi, shuning uchun u
 * <Suspense> ichida: skelet darhol koʻrinadi, menyu va sahifa keyin oqib keladi.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AppFrameSkeleton />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: React.ReactNode }) {
  const [user, platformName] = await Promise.all([requireUser(), getPlatformName()]);
  // Ochiq arena sessiyasi boʻlsa — oʻquvchi faqat arenada boʻla oladi
  if (user.role === "student") {
    const active = await getActiveArenaSession(user.id);
    if (active) redirect(`/arena/play/${active.set_id}`);
  }

  return (
    <AppFrame
      role={user.role}
      fullName={user.fullName}
      username={user.username}
      orgLabel={user.role === "super_admin" ? m.profile.platformOwner : user.organizationName}
      platformName={platformName}
    >
      {user.role === "student" ? <DailyCheckin userId={user.id} /> : null}
      <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
    </AppFrame>
  );
}
