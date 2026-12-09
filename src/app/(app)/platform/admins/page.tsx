import { ExportButton } from "@/components/export-button";
import { ListToolbar } from "@/components/list-toolbar";
import { PageHeader } from "@/components/page";
import { Pagination } from "@/components/pagination";
import { Card, CardContent } from "@/components/ui/card";
import { CreateUserButton } from "@/components/users/user-dialogs";
import { UsersTable } from "@/components/users/users-table";
import { requireRole } from "@/lib/auth/session";
import { STATUS_FILTERS, buildQuery, parseUserFilters } from "@/lib/data/filters";
import { getOrganizationOptions, listUsers } from "@/lib/data/users";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.users.adminsTitle }));

export default async function PlatformAdminsPage({ searchParams }: PageProps<"/platform/admins">) {
  await requireRole("super_admin");
  const filters = parseUserFilters(await searchParams);
  const [list, orgs] = await Promise.all([
    listUsers({ roles: ["admin"], organizationId: filters.org || undefined, filters }),
    getOrganizationOptions(),
  ]);
  const activeOrgs = orgs.filter((org) => org.status === "active").map(({ id, name }) => ({ id, name }));
  const u = m.users;
  const isFiltered = filters.q !== "" || filters.org !== "" || filters.status !== "current";
  const selectedOrg = orgs.find((org) => org.id === filters.org);

  return (
    <div className="space-y-6">
      <PageHeader
        title={u.adminsTitle}
        description={selectedOrg?.name ?? u.adminsSubtitle}
        actions={
          <>
            <ExportButton
              href={`/exports/users${buildQuery({ q: filters.q, org: filters.org, status: filters.status })}`}
            />
            <CreateUserButton
              variant="admin"
              organizations={activeOrgs}
              defaultOrganizationId={activeOrgs.some((org) => org.id === filters.org) ? filters.org : undefined}
            />
          </>
        }
      />

      <Card className="gap-3 py-4">
        <CardContent className="px-3 sm:px-4">
          <ListToolbar
            q={filters.q}
            placeholder={u.searchPlaceholder}
            selects={[
              {
                name: "org",
                label: u.organization,
                value: filters.org,
                options: [{ value: "", label: u.allOrganizations }, ...orgs.map((org) => ({ value: org.id, label: org.name }))],
              },
              {
                name: "status",
                label: u.status,
                value: filters.status,
                options: STATUS_FILTERS.map((status) => ({ value: status, label: u.statusFilter[status] })),
              },
            ]}
          />
        </CardContent>
        <CardContent className="px-2 sm:px-3">
          <UsersTable rows={list.rows} showOrganization emptyText={isFiltered ? u.emptyFiltered : u.emptyAdmins} />
          <Pagination
            pathname="/platform/admins"
            page={list.page}
            total={list.total}
            query={{ q: filters.q, org: filters.org, status: filters.status }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
