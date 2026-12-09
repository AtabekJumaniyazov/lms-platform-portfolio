import { ExportButton } from "@/components/export-button";
import { ListToolbar } from "@/components/list-toolbar";
import { PageHeader } from "@/components/page";
import { Pagination } from "@/components/pagination";
import { Card, CardContent } from "@/components/ui/card";
import { BulkCreateButton, CreateUserButton } from "@/components/users/user-dialogs";
import { UsersTable } from "@/components/users/users-table";
import type { Role } from "@/lib/auth/roles";
import { requireRole } from "@/lib/auth/session";
import { STATUS_FILTERS, buildQuery, parseUserFilters } from "@/lib/data/filters";
import { getGroupOptions } from "@/lib/data/groups";
import { listUsers } from "@/lib/data/users";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.users.title }));

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  const user = await requireRole("admin");
  const filters = parseUserFilters(await searchParams);
  const roles: Role[] = filters.role ? [filters.role] : ["teacher", "student"];
  const [list, groups] = await Promise.all([
    listUsers({ roles, organizationId: user.organizationId!, filters }),
    getGroupOptions(),
  ]);
  const u = m.users;
  const isFiltered = filters.q !== "" || filters.role !== "" || filters.status !== "current";

  return (
    <div className="space-y-6">
      <PageHeader
        title={u.title}
        description={user.organizationName ?? u.subtitle}
        actions={
          <>
            <ExportButton
              href={`/exports/users${buildQuery({ q: filters.q, role: filters.role, status: filters.status })}`}
            />
            <BulkCreateButton groups={groups} />
            <CreateUserButton variant="member" groups={groups} />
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
                name: "role",
                label: u.role,
                value: filters.role,
                options: [
                  { value: "", label: u.allRoles },
                  { value: "teacher", label: m.roles.teacher },
                  { value: "student", label: m.roles.student },
                ],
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
          <UsersTable
            rows={list.rows}
            showRole
            showGroups
            groupHref="/admin/groups"
            emptyText={isFiltered ? u.emptyFiltered : u.empty}
          />
          <Pagination
            pathname="/admin/users"
            page={list.page}
            total={list.total}
            query={{ q: filters.q, role: filters.role, status: filters.status }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
