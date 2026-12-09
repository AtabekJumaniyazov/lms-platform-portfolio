import type { LucideIcon } from "lucide-react";
import { EmptyState, StatusBadge, formatDateTime } from "@/components/page";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { GroupMember } from "@/lib/data/groups";
import { m } from "@/i18n";
import { RemoveMemberButton } from "./group-dialogs";

/** Guruh aʼzolari jadvali. manage berilsa — "guruhdan chiqarish" tugmasi koʻrinadi (faqat admin). */
export function GroupMembersCard({
  title,
  icon,
  members,
  emptyText,
  manage,
}: {
  title: string;
  icon: LucideIcon;
  members: GroupMember[];
  emptyText: string;
  manage?: { groupId: string; groupName: string };
}) {
  const u = m.users;
  return (
    <Card className="gap-3">
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>
          {title} <span className="ml-1 text-sm font-normal text-muted-foreground tabular-nums">{members.length}</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="px-2 sm:px-3">
        {members.length === 0 ? (
          <EmptyState icon={icon} text={emptyText} className="py-6" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{u.fullName}</TableHead>
                <TableHead>{u.status}</TableHead>
                <TableHead>{u.lastLogin}</TableHead>
                {manage ? (
                  <TableHead className="w-12">
                    <span className="sr-only">{m.common.actions}</span>
                  </TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((member) => (
                <TableRow key={member.userId}>
                  <TableCell className="max-w-[16rem]">
                    <p className="truncate font-medium">{member.fullName}</p>
                    <p className="truncate font-mono text-xs text-muted-foreground">{member.username}</p>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={member.status} />
                  </TableCell>
                  <TableCell className="text-muted-foreground tabular-nums">{formatDateTime(member.lastLoginAt)}</TableCell>
                  {manage ? (
                    <TableCell className="text-right">
                      <RemoveMemberButton groupId={manage.groupId} groupName={manage.groupName} member={member} />
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
