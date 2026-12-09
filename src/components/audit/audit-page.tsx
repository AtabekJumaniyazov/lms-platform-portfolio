import { ScrollTextIcon } from "lucide-react";
import { ExportButton } from "@/components/export-button";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, formatDateTime } from "@/components/page";
import { Pagination } from "@/components/pagination";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  auditActionLabel,
  auditActorLabel,
  auditChanges,
  auditRoleLabel,
  formatAuditChange,
  moreChangesLabel,
} from "@/lib/audit-format";
import type { SessionUser } from "@/lib/auth/session";
import { AUDIT_PAGE_SIZE, searchAudit } from "@/lib/data/audit";
import { buildQuery, type SearchParams } from "@/lib/data/filters";
import { AUDIT_CATEGORIES, parseAuditFilters } from "@/lib/data/report-filters";
import { getOrganizationOptions } from "@/lib/data/users";
import { m } from "@/i18n";

const VISIBLE_CHANGES = 3;

/**
 * Audit jurnali: admin — oʻz markazi (RLS), super admin — butun platforma.
 * Filtrlar URL'da: qidiruv, toifa, markaz (super admin), sana oraligʻi (Toshkent sanasi).
 */
export async function AuditPage({ user, params, pathname }: { user: SessionUser; params: SearchParams; pathname: string }) {
  const a = m.audit;
  const isPlatform = user.role === "super_admin";
  const filters = parseAuditFilters(params);
  if (!isPlatform) filters.org = "";

  const [first, orgs] = await Promise.all([
    searchAudit(filters, { limit: AUDIT_PAGE_SIZE, offset: (filters.page - 1) * AUDIT_PAGE_SIZE }),
    isPlatform ? getOrganizationOptions() : Promise.resolve([]),
  ]);
  // Sahifa raqami natijalardan oshib ketsa — birinchi sahifa
  let result = first;
  let page = filters.page;
  if (result.rows.length === 0 && result.total > 0 && page > 1) {
    page = 1;
    result = await searchAudit(filters, { limit: AUDIT_PAGE_SIZE, offset: 0 });
  }

  const categories = AUDIT_CATEGORIES.filter((category) => isPlatform || category !== "settings");
  const query = {
    q: filters.q,
    category: filters.category === "all" ? "" : filters.category,
    org: filters.org,
    from: filters.from,
    to: filters.to,
  };
  const isFiltered = Object.values(query).some((value) => value !== "");

  return (
    <div className="space-y-6">
      <PageHeader
        title={a.title}
        description={isPlatform ? a.subtitlePlatform : a.subtitleAdmin}
        actions={
          result.total > 0 ? <ExportButton href={`/exports/audit${buildQuery(query)}`} /> : undefined
        }
      />

      <Card className="gap-3 py-4">
        <CardContent className="px-3 sm:px-4">
          <ListToolbar
            q={filters.q}
            placeholder={a.searchPlaceholder}
            selects={[
              {
                name: "category",
                label: a.category,
                value: query.category,
                options: categories.map((category) => ({
                  value: category === "all" ? "" : category,
                  label: a.categories[category],
                })),
              },
              ...(isPlatform
                ? [
                    {
                      name: "org",
                      label: a.organization,
                      value: filters.org,
                      options: [
                        { value: "", label: a.allOrganizations },
                        ...orgs.map((org) => ({ value: org.id, label: org.name })),
                      ],
                    },
                  ]
                : []),
            ]}
            dates={[
              { name: "from", label: a.from, value: filters.from },
              { name: "to", label: a.to, value: filters.to },
            ]}
          />
        </CardContent>
        <CardContent className="px-2 sm:px-3">
          {result.rows.length === 0 ? (
            <EmptyState icon={ScrollTextIcon} text={isFiltered ? a.emptyFiltered : a.empty} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{a.time}</TableHead>
                  <TableHead>{a.actor}</TableHead>
                  <TableHead>{a.action}</TableHead>
                  <TableHead>{a.target}</TableHead>
                  {isPlatform ? <TableHead>{a.organization}</TableHead> : null}
                  <TableHead>{a.changes}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.rows.map((row) => {
                  const changes = auditChanges(row.action, row.details);
                  return (
                    <TableRow key={row.id} className="align-top">
                      <TableCell className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                        {formatDateTime(row.createdAt)}
                      </TableCell>
                      <TableCell className="max-w-[14rem]">
                        <span className="block truncate">{auditActorLabel(row)}</span>
                        <span className="block text-xs text-muted-foreground">{auditRoleLabel(row.actorRole)}</span>
                      </TableCell>
                      <TableCell className="max-w-[14rem] font-medium">{auditActionLabel(row.action)}</TableCell>
                      <TableCell className="max-w-[16rem] break-words">{row.targetLabel ?? m.common.none}</TableCell>
                      {isPlatform ? (
                        <TableCell className="max-w-[12rem] truncate text-muted-foreground">
                          {row.organizationName ?? m.common.none}
                        </TableCell>
                      ) : null}
                      <TableCell className="max-w-[22rem] text-xs text-muted-foreground">
                        {changes.length === 0 ? (
                          m.common.none
                        ) : (
                          <ul className="space-y-0.5">
                            {changes.slice(0, VISIBLE_CHANGES).map((change, index) => (
                              <li key={index} className="break-words">
                                {formatAuditChange(change)}
                              </li>
                            ))}
                            {changes.length > VISIBLE_CHANGES ? (
                              <li>{moreChangesLabel(changes.length - VISIBLE_CHANGES)}</li>
                            ) : null}
                          </ul>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          <Pagination pathname={pathname} page={page} total={result.total} query={query} pageSize={AUDIT_PAGE_SIZE} />
        </CardContent>
      </Card>
    </div>
  );
}
