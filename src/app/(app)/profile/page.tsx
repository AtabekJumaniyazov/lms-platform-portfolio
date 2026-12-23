import Link from "next/link";
import { KeyRoundIcon } from "lucide-react";
import { PageHeader, RoleBadge, StatusBadge, formatDateTime } from "@/components/page";
import { ProfileTelegramCard } from "@/components/telegram/telegram-pages";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { initials } from "@/lib/utils";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.profile.title }));

export default async function ProfilePage() {
  const user = await requireUser();
  const p = m.profile;
  const organization = user.role === "super_admin" ? p.platformOwner : (user.organizationName ?? m.common.none);

  const rows: Array<[string, React.ReactNode]> = [
    [p.fullName, user.fullName],
    [p.username, <span key="u" className="font-mono text-sm">{user.username}</span>],
    [p.role, <RoleBadge key="r" role={user.role} />],
    [p.organization, organization],
    [p.status, <StatusBadge key="s" status={user.status} />],
    [p.lastLogin, formatDateTime(user.lastLoginAt)],
  ];

  return (
    <div className="space-y-8">
      <PageHeader title={p.title} description={p.subtitle} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center gap-4">
            <Avatar className="size-12">
              <AvatarFallback className="text-base">{initials(user.fullName)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <CardTitle className="truncate text-lg">{user.fullName}</CardTitle>
              <CardDescription>{m.roles[user.role]}</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <dl className="divide-y">
              {rows.map(([label, value]) => (
                <div key={label} className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-3 sm:gap-4">
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="text-sm sm:col-span-2">{value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <div className="space-y-6">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>{p.security}</CardTitle>
            <CardDescription>{p.securityText}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline" className="w-full">
              <Link href="/change-password">
                <KeyRoundIcon /> {p.changePassword}
              </Link>
            </Button>
          </CardContent>
        </Card>
        {user.role === "super_admin" ? null : <ProfileTelegramCard user={user} />}
        </div>
      </div>
    </div>
  );
}
