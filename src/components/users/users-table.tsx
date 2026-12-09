import Link from "next/link";
import { UsersIcon } from "lucide-react";
import { EmptyState, RoleBadge, StatusBadge, formatDateTime } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { UserListRow } from "@/lib/data/users";
import { m } from "@/i18n";
import { UserRowActions } from "./user-row-actions";

const u = m.users;

export function UsersTable({
  rows,
  emptyText,
  showRole = false,
  showGroups = false,
  showOrganization = false,
  groupHref,
}: {
  rows: UserListRow[];
  emptyText: string;
  showRole?: boolean;
  showGroups?: boolean;
  showOrganization?: boolean;
  /** Guruh nomini havolaga aylantirish uchun boʻlim yoʻli (masalan /admin/groups). */
  groupHref?: string;
}) {
  if (rows.length === 0) return <EmptyState icon={UsersIcon} text={emptyText} />;

  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>{u.fullName}</TableHead>
          {showRole ? <TableHead>{u.role}</TableHead> : null}
          {showOrganization ? <TableHead>{u.organization}</TableHead> : null}
          {showGroups ? <TableHead>{u.groups}</TableHead> : null}
          <TableHead>{u.status}</TableHead>
          <TableHead>{u.lastLogin}</TableHead>
          <TableHead className="w-12 text-right">
            <span className="sr-only">{m.common.actions}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id} className={row.status === "archived" ? "opacity-70" : undefined}>
            <TableCell className="max-w-[16rem]">
              <p className="truncate font-medium">{row.fullName}</p>
              <p className="truncate font-mono text-xs text-muted-foreground">{row.username}</p>
            </TableCell>
            {showRole ? (
              <TableCell>
                <RoleBadge role={row.role} />
              </TableCell>
            ) : null}
            {showOrganization ? (
              <TableCell className="max-w-[14rem] truncate text-muted-foreground">
                {row.organization?.name ?? m.common.none}
              </TableCell>
            ) : null}
            {showGroups ? (
              <TableCell className="max-w-[16rem]">
                {row.groups.length === 0 ? (
                  <span className="text-muted-foreground">{m.common.none}</span>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {row.groups.map((group) =>
                      groupHref ? (
                        <Badge key={group.id} variant="secondary" asChild>
                          <Link href={`${groupHref}/${group.id}`}>{group.name}</Link>
                        </Badge>
                      ) : (
                        <Badge key={group.id} variant="secondary">
                          {group.name}
                        </Badge>
                      ),
                    )}
                  </div>
                )}
              </TableCell>
            ) : null}
            <TableCell>
              <div className="flex flex-wrap items-center gap-1">
                <StatusBadge status={row.status} />
                {row.mustChangePassword && row.status === "active" ? (
                  <Badge variant="warning" title={u.newAccount}>
                    {u.newAccount}
                  </Badge>
                ) : null}
              </div>
            </TableCell>
            <TableCell className="text-muted-foreground tabular-nums">{formatDateTime(row.lastLoginAt)}</TableCell>
            <TableCell className="text-right">
              <UserRowActions
                user={{
                  id: row.id,
                  fullName: row.fullName,
                  username: row.username,
                  status: row.status,
                  lastLoginAt: row.lastLoginAt,
                }}
              />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
