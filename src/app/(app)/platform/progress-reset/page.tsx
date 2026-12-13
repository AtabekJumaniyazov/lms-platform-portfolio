import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { ProgressResetPanel } from "@/components/arena/progress-reset";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader } from "@/components/page";
import { Pagination } from "@/components/pagination";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireRole } from "@/lib/auth/session";
import { parseUserFilters } from "@/lib/data/filters";
import { getResetScope } from "@/lib/data/progress-reset";
import { getOrganizationOptions, listUsers } from "@/lib/data/users";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";
import { UsersRoundIcon } from "lucide-react";

export const generateMetadata = localizedMetadata(() => ({
  title: m.progressReset.title,
}));

export default async function ProgressResetPage({
  searchParams,
}: PageProps<"/platform/progress-reset">) {
  await requireRole("super_admin");
  const params = await searchParams;
  const t = m.progressReset;
  const studentId = typeof params.student === "string" ? params.student : "";

  if (studentId) {
    const scope = await getResetScope(studentId);
    if (!scope) notFound();
    return (
      <div className="space-y-6">
        <PageHeader
          title={scope.student.fullName}
          description={`${scope.student.username} · ${scope.student.organization}`}
          actions={
            <Button asChild variant="outline">
              <Link href="/platform/progress-reset">
                <ArrowLeftIcon aria-hidden />
                {t.otherStudent}
              </Link>
            </Button>
          }
        />
        <ProgressResetPanel scope={scope} />
      </div>
    );
  }

  const filters = { ...parseUserFilters(params), status: "current" as const };
  const [list, orgs] = await Promise.all([
    listUsers({
      roles: ["student"],
      organizationId: filters.org || undefined,
      filters,
    }),
    getOrganizationOptions(),
  ]);
  const u = m.users;

  return (
    <div className="space-y-6">
      <PageHeader title={t.title} description={t.subtitle} />
      <Card className="gap-3 py-4">
        <CardContent className="px-3 sm:px-4">
          <ListToolbar
            q={filters.q}
            placeholder={t.searchPlaceholder}
            selects={[
              {
                name: "org",
                label: u.organization,
                value: filters.org,
                options: [
                  { value: "", label: u.allOrganizations },
                  ...orgs.map((org) => ({ value: org.id, label: org.name })),
                ],
              },
            ]}
          />
        </CardContent>
        <CardContent className="px-2 sm:px-3">
          {list.rows.length === 0 ? (
            <EmptyState icon={UsersRoundIcon} text={t.empty} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.student}</TableHead>
                  <TableHead className="hidden sm:table-cell">
                    {u.organization}
                  </TableHead>
                  <TableHead className="w-28" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <span className="block font-medium">{row.fullName}</span>
                      <span className="block text-xs text-muted-foreground">
                        {row.username}
                        {row.groups.length
                          ? ` · ${row.groups.map((g) => g.name).join(", ")}`
                          : ""}
                      </span>
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground sm:table-cell">
                      {row.organization?.name ?? "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild size="sm" variant="outline">
                        <Link
                          href={`/platform/progress-reset?student=${row.id}`}
                        >
                          {t.pick}
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <Pagination
            pathname="/platform/progress-reset"
            page={list.page}
            total={list.total}
            query={{ q: filters.q, org: filters.org }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
