import Link from "next/link";
import { Building2Icon } from "lucide-react";
import { CreateOrganizationButton, OrganizationRowActions } from "@/components/organizations/org-dialogs";
import { EmptyState, PageHeader, StatusBadge, formatDate } from "@/components/page";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth/session";
import { listOrganizations } from "@/lib/data/users";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.orgs.title }));

export default async function OrganizationsPage() {
  await requireRole("super_admin");
  const orgs = await listOrganizations();
  const o = m.orgs;

  return (
    <div className="space-y-6">
      <PageHeader title={o.title} description={o.subtitle} actions={<CreateOrganizationButton />} />

      <Card className="py-3">
        <CardContent className="px-2 sm:px-3">
          {orgs.length === 0 ? (
            <EmptyState icon={Building2Icon} text={o.empty} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{o.name}</TableHead>
                  <TableHead>{o.status}</TableHead>
                  <TableHead className="text-right">{o.admins}</TableHead>
                  <TableHead className="text-right">{o.teachers}</TableHead>
                  <TableHead className="text-right">{o.students}</TableHead>
                  <TableHead className="text-right">{o.created}</TableHead>
                  <TableHead className="w-12">
                    <span className="sr-only">{m.common.actions}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orgs.map((org) => (
                  <TableRow key={org.id}>
                    <TableCell className="max-w-[18rem]">
                      <Link href={`/platform/admins?org=${org.id}`} className="block truncate font-medium hover:underline">
                        {org.name}
                      </Link>
                      <p className="font-mono text-xs text-muted-foreground">{org.code}</p>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={org.status} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{org.admins}</TableCell>
                    <TableCell className="text-right tabular-nums">{org.teachers}</TableCell>
                    <TableCell className="text-right tabular-nums">{org.students}</TableCell>
                    <TableCell className="text-right text-muted-foreground tabular-nums">{formatDate(org.createdAt)}</TableCell>
                    <TableCell className="text-right">
                      <OrganizationRowActions
                        org={{ id: org.id, name: org.name, code: org.code, status: org.status, totalUsers: org.totalUsers }}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
