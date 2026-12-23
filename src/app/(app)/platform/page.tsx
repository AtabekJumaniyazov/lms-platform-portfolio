import Link from "next/link";
import { Building2Icon, CheckCircle2Icon, ChevronRightIcon, GraduationCapIcon, ShieldCheckIcon, UsersIcon, XCircleIcon } from "lucide-react";
import { EmptyState, PageHeader, StatCard, StatGrid, StatusBadge } from "@/components/page";
import { ActivityCard } from "@/components/reports/activity";
import { JudgeUsageCard } from "@/components/reports/judge-usage";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth/session";
import type { Role } from "@/lib/auth/roles";
import { getActivity, getPlatformStats } from "@/lib/data/reports";
import { requestTime } from "@/lib/request";
import { checkSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { format } from "@/lib/utils";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.dashboard.platformTitle }));

const STATS_DAYS = 30;

export default async function PlatformPage() {
  const user = await requireRole("super_admin");
  const supabase = await createClient();
  const countRole = (role: Role) =>
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", role);

  const now = await requestTime();
  // Statistika — qoʻshimcha maʼlumot: xato boʻlsa bosh sahifa (tizim holati) baribir ochiladi
  const optional = <T,>(promise: Promise<T>, label: string) =>
    promise.catch((error: unknown) => {
      console.error(`platform ${label}:`, error);
      return null;
    });
  const [orgsRes, adminsRes, teachersRes, studentsRes, keyStatus, stats, activity] = await Promise.all([
    supabase.from("organizations").select("id, status"),
    countRole("admin"),
    countRole("teacher"),
    countRole("student"),
    checkSecretKey(),
    optional(getPlatformStats(STATS_DAYS), "stats"),
    optional(getActivity({ period: STATS_DAYS, now }), "activity"),
  ]);
  if (orgsRes.error) throw new Error(orgsRes.error.message);

  const orgs = orgsRes.data;
  const activeOrgs = orgs.filter((o) => o.status === "active").length;
  const d = m.dashboard;
  const s = d.systemStatus;
  const p = d.platformStats;

  const keyCheck = {
    ok: { status: s.ok, hint: "" },
    missing: { status: s.missing, hint: s.secretKeyHint },
    invalid: { status: s.secretKeyInvalid, hint: s.secretKeyInvalidHint },
    error: { status: s.secretKeyError, hint: s.secretKeyErrorHint },
  }[keyStatus];

  const checks = [
    { label: s.database, ok: true, status: s.ok, hint: "" },
    {
      label: s.tokenHook,
      ok: user.tokenHasRole,
      status: user.tokenHasRole ? s.ok : s.missing,
      hint: user.tokenHasRole ? "" : s.tokenHookHint,
    },
    { label: s.secretKey, ok: keyStatus === "ok", ...keyCheck },
  ];

  return (
    <div className="space-y-8">
      <PageHeader title={format(d.greeting, { name: user.fullName })} description={d.platformSubtitle} />

      <StatGrid>
        <StatCard
          label={d.stats.organizations}
          value={orgs.length}
          icon={Building2Icon}
          hint={format(d.stats.activeOf, { active: activeOrgs })}
        />
        <StatCard label={d.stats.admins} value={adminsRes.count ?? 0} icon={ShieldCheckIcon} />
        <StatCard label={d.stats.teachers} value={teachersRes.count ?? 0} icon={UsersIcon} />
        <StatCard label={d.stats.students} value={studentsRes.count ?? 0} icon={GraduationCapIcon} />
      </StatGrid>

      <JudgeUsageCard />

      {activity ? <ActivityCard activity={activity} /> : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-start justify-between gap-2">
            <div className="space-y-1.5">
              <CardTitle>{p.title}</CardTitle>
              <CardDescription>{format(p.subtitle, { days: STATS_DAYS })}</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/platform/organizations">
                {d.viewAll} <ChevronRightIcon />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="px-2 sm:px-3">
            {!stats || stats.length === 0 ? (
              <EmptyState icon={Building2Icon} text={p.empty} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{p.name}</TableHead>
                    <TableHead className="text-right">{p.students}</TableHead>
                    <TableHead className="text-right">{p.activeUsers}</TableHead>
                    <TableHead className="text-right">{p.courses}</TableHead>
                    <TableHead className="text-right">{p.completions}</TableHead>
                    <TableHead className="text-right">{p.submissions}</TableHead>
                    <TableHead className="text-right">{p.grades}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stats.map((org) => (
                    <TableRow key={org.id}>
                      <TableCell className="max-w-[16rem]">
                        <Link href={`/platform/admins?org=${org.id}`} className="block truncate font-medium hover:underline">
                          {org.name}
                        </Link>
                        {org.status !== "active" ? <StatusBadge status={org.status} /> : null}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{org.students}</TableCell>
                      <TableCell className="text-right tabular-nums">{org.activeUsers7d}</TableCell>
                      <TableCell className="text-right tabular-nums">{org.coursesPublished}</TableCell>
                      <TableCell className="text-right tabular-nums">{org.lessonCompletions}</TableCell>
                      <TableCell className="text-right tabular-nums">{org.submissions}</TableCell>
                      <TableCell className="text-right tabular-nums">{org.grades}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{d.systemStatus.title}</CardTitle>
            <CardDescription>{d.systemStatus.subtitle}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-4">
              {checks.map((check) => (
                <li key={check.label} className="flex gap-3">
                  {check.ok ? (
                    <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                  ) : (
                    <XCircleIcon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                  )}
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-medium">{check.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {check.hint ? `${check.status}. ${check.hint}` : check.status}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
