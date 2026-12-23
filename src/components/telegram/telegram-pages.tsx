import Link from "next/link";
import { BellRingIcon, CheckCircle2Icon, CircleAlertIcon, MegaphoneIcon, SendIcon, UsersIcon, UserRoundCheckIcon } from "lucide-react";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, RoleBadge, StatCard, StatGrid, formatDateTime } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { isRole } from "@/lib/auth/roles";
import type { SessionUser } from "@/lib/auth/session";
import { getGroupOptions } from "@/lib/data/groups";
import { getAnnouncements, getMyTelegram, getTelegramOverview, getTelegramStatus } from "@/lib/data/telegram";
import { categoriesFor } from "@/lib/telegram/render";
import { webhookUrl } from "@/lib/telegram/url";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { ParentInvites } from "./parent-invites";
import {
  AnnouncementForm,
  ConnectButton,
  LinkBadge,
  MutedToggles,
  ParentLinkDialog,
  SetupWebhookButton,
  UnlinkButton,
} from "./telegram-controls";

const t = m.telegram.web;

// =====================================================================
// Profil: Telegram kartasi
// =====================================================================
export async function ProfileTelegramCard({ user }: { user: SessionUser }) {
  const data = await getMyTelegram(user);
  const student = user.role === "student";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <SendIcon className="size-4 text-muted-foreground" aria-hidden /> {t.title}
        </CardTitle>
        <CardDescription>{student ? t.descriptionStudent : t.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {!data.configured ? (
          <p className="rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">{t.notConfiguredUser}</p>
        ) : data.self ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm">
                <CheckCircle2Icon className="size-4 text-success" aria-hidden />
                {t.connectedAs} <LinkBadge username={data.self.tgUsername} name={data.self.tgName} />
              </div>
              <UnlinkButton linkId={data.self.id} name={data.self.tgUsername ? `@${data.self.tgUsername}` : t.title} />
            </div>
            <MutedToggles
              linkId={data.self.id}
              categories={categoriesFor(user.role, "self")}
              muted={data.self.muted}
            />
            <p className="text-xs text-muted-foreground">{t.botCommandsHint}</p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{t.notConnected}</p>
            <ConnectButton kind="self" label={t.connect} />
          </div>
        )}

        {student && data.configured ? (
          <div className="space-y-3 border-t pt-5">
            <div>
              <h3 className="text-sm font-medium">{t.parentsTitle}</h3>
              <p className="text-xs text-muted-foreground">{t.parentsHint}</p>
            </div>
            {data.parents.length > 0 ? (
              <ul className="divide-y rounded-lg border text-sm">
                {data.parents.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <LinkBadge username={p.tgUsername} name={p.tgName} />
                    <span className="text-xs text-muted-foreground">{formatDateTime(p.createdAt)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            <ConnectButton kind="parent" label={t.createParentLink} variant="outline" size="sm" />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

// =====================================================================
// Admin: Telegram (eʼlonlar va ulanishlar)
// =====================================================================
type Tab = "announcements" | "links" | "invites";

export async function AdminTelegramPage({ tab, q }: { tab: Tab; q: string }) {
  const tabs: Tab[] = ["announcements", "invites", "links"];
  return (
    <div className="space-y-6">
      <PageHeader title={t.adminTitle} description={t.adminSubtitle} />
      <nav className="flex flex-wrap gap-2 print:hidden" aria-label={t.adminTitle}>
        {tabs.map((value) => (
          <Link
            key={value}
            href={value === "announcements" ? "/admin/telegram" : `/admin/telegram?tab=${value}`}
            aria-current={value === tab ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors",
              value === tab ? "border-primary bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted",
            )}
          >
            {t.tabs[value]}
          </Link>
        ))}
      </nav>
      {tab === "links" ? <LinksTab q={q} /> : tab === "invites" ? <InvitesTab /> : <AnnouncementsTab />}
    </div>
  );
}

async function InvitesTab() {
  const groups = await getGroupOptions();
  return <ParentInvites groups={groups} />;
}

async function AnnouncementsTab() {
  const [groups, items] = await Promise.all([getGroupOptions(), getAnnouncements()]);
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MegaphoneIcon className="size-4 text-muted-foreground" aria-hidden /> {t.newAnnouncement}
          </CardTitle>
          <CardDescription>{t.announcementHint}</CardDescription>
        </CardHeader>
        <CardContent>
          <AnnouncementForm groups={groups} />
        </CardContent>
      </Card>
      <Card className="gap-0 py-0">
        <CardHeader className="py-4">
          <CardTitle className="text-base">{t.history}</CardTitle>
        </CardHeader>
        {items.length === 0 ? (
          <EmptyState icon={MegaphoneIcon} text={t.noAnnouncements} />
        ) : (
          <ul className="divide-y border-t">
            {items.map((a) => (
              <li key={a.id} className="space-y-2 px-5 py-3">
                <p className="line-clamp-4 text-sm break-words whitespace-pre-wrap">{a.body}</p>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <span>{formatDateTime(a.createdAt)}</span>
                  {a.author ? <span>· {a.author}</span> : null}
                  <span>·</span>
                  {a.audience.map((x) => (
                    <Badge key={x} variant="outline">
                      {t.audiences[x as "student" | "parent" | "teacher"] ?? x}
                    </Badge>
                  ))}
                  <Badge variant="secondary">{a.groups.length > 0 ? a.groups.join(", ") : t.scopes.all}</Badge>
                </div>
                <p className="text-xs">
                  {format(t.deliveryLine, { delivered: a.delivered, recipients: a.recipients })}
                  {a.failed > 0 ? <span className="text-destructive"> · {format(t.failedLine, { count: a.failed })}</span> : null}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

async function LinksTab({ q }: { q: string }) {
  const overview = await getTelegramOverview(q);
  const { totals } = overview;
  const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—");
  return (
    <div className="space-y-6">
      <StatGrid className="xl:grid-cols-3">
        <StatCard
          label={t.statStudents}
          value={`${totals.studentsLinked} / ${totals.students}`}
          hint={pct(totals.studentsLinked, totals.students)}
          icon={UserRoundCheckIcon}
        />
        <StatCard
          label={t.statParents}
          value={`${totals.parentsLinked} / ${totals.students}`}
          hint={pct(totals.parentsLinked, totals.students)}
          icon={UsersIcon}
        />
        <StatCard label={t.statStaff} value={`${totals.staffLinked} / ${totals.staff}`} icon={BellRingIcon} />
      </StatGrid>
      <ListToolbar q={q} placeholder={m.review.searchPlaceholder} keep={{ tab: "links" }} />
      <Card className="py-0">
        {overview.rows.length === 0 ? (
          <EmptyState icon={UsersIcon} text={m.common.noResults} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.colUser}</TableHead>
                <TableHead>{t.colSelf}</TableHead>
                <TableHead>{t.colParents}</TableHead>
                <TableHead className="w-0" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {overview.rows.map((row) => {
                const self = row.links.find((l) => l.kind === "self");
                const parents = row.links.filter((l) => l.kind === "parent");
                return (
                  <TableRow key={row.id} className="align-top">
                    <TableCell>
                      <div className="font-medium">{row.fullName}</div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        {row.username} {isRole(row.role) ? <RoleBadge role={row.role} /> : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      {self ? (
                        <span className="inline-flex items-center gap-1">
                          <LinkBadge username={self.tgUsername} name={self.tgName} />
                          <UnlinkButton linkId={self.id} name={row.fullName} size="icon" />
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">{t.notLinked}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {row.role !== "student" ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : parents.length === 0 ? (
                        <span className="text-xs text-muted-foreground">{t.notLinked}</span>
                      ) : (
                        <ul className="flex flex-wrap gap-1">
                          {parents.map((p) => (
                            <li key={p.id} className="inline-flex items-center gap-1">
                              <LinkBadge username={p.tgUsername} name={p.tgName} />
                              <UnlinkButton linkId={p.id} name={`${row.fullName} — ${p.tgUsername ? `@${p.tgUsername}` : (p.tgName ?? "")}`} size="icon" />
                            </li>
                          ))}
                        </ul>
                      )}
                    </TableCell>
                    <TableCell>
                      {row.role === "student" ? <ParentLinkDialog studentId={row.id} studentName={row.fullName} /> : null}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}

// =====================================================================
// Super admin: bot holati
// =====================================================================
function StatusRow({ ok, label, value }: { ok: boolean; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 text-sm">
      <span className="flex items-center gap-2">
        {ok ? (
          <CheckCircle2Icon className="size-4 text-success" aria-hidden />
        ) : (
          <CircleAlertIcon className="size-4 text-warning" aria-hidden />
        )}
        {label}
      </span>
      <span className="text-right text-muted-foreground">{value}</span>
    </div>
  );
}

export async function TelegramStatusCard() {
  const url = await webhookUrl();
  const status = await getTelegramStatus(url);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <SendIcon className="size-4 text-muted-foreground" aria-hidden /> {t.statusTitle}
        </CardTitle>
        <CardDescription>{t.statusHint}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="divide-y">
          <StatusRow ok={status.configured} label={t.statusToken} value={status.configured ? t.yes : t.statusTokenMissing} />
          <StatusRow ok={status.bot !== null} label={t.statusBot} value={status.bot ? `@${status.bot}` : "—"} />
          <StatusRow
            ok={status.webhookOk}
            label={t.statusWebhook}
            value={<span className="font-mono text-xs break-all">{status.webhookUrl ?? t.statusWebhookNone}</span>}
          />
          <StatusRow ok={status.cron} label={t.statusCron} value={status.cron ? t.yes : t.statusCronMissing} />
          {status.lastError ? (
            <StatusRow ok={false} label={t.statusLastError} value={<span className="text-xs">{status.lastError}</span>} />
          ) : null}
        </div>
        {status.configured ? (
          <SetupWebhookButton label={status.webhookOk ? t.resetupWebhook : t.setupWebhook} />
        ) : (
          <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">{t.setupSteps}</p>
        )}
      </CardContent>
    </Card>
  );
}
