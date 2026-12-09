import Link from "next/link";
import { ChevronRightIcon, UsersRoundIcon } from "lucide-react";
import { EmptyState, formatDate } from "@/components/page";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { m } from "@/i18n";

export type GroupRow = {
  id: string;
  name: string;
  description: string | null;
  createdAt: string | null;
  teachers: string[];
  studentIds: string[];
  studentCount: number;
};

type MemberRow = { user_id: string; member_role: "teacher" | "student"; profile: { full_name: string } | null };

/** Supabase javobini jadval qatorlariga aylantiradi. */
export function toGroupRows(
  groups: Array<{ id: string; name: string; description: string | null; created_at?: string; members: MemberRow[] }>,
): GroupRow[] {
  return groups.map((g) => {
    const studentIds = g.members.filter((mem) => mem.member_role === "student").map((mem) => mem.user_id);
    return {
      id: g.id,
      name: g.name,
      description: g.description,
      createdAt: g.created_at ?? null,
      teachers: g.members
        .filter((mem) => mem.member_role === "teacher" && mem.profile)
        .map((mem) => mem.profile!.full_name),
      studentIds,
      studentCount: studentIds.length,
    };
  });
}

export function GroupsTable({
  rows,
  emptyText,
  showStudents = true,
  showCreated = false,
  hrefBase,
}: {
  rows: GroupRow[];
  emptyText: string;
  showStudents?: boolean;
  showCreated?: boolean;
  /** Berilsa, guruh nomi batafsil sahifaga havola boʻladi: `${hrefBase}/${id}`. */
  hrefBase?: string;
}) {
  const t = m.dashboard.groupsTable;
  if (rows.length === 0) return <EmptyState icon={UsersRoundIcon} text={emptyText} />;
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>{t.name}</TableHead>
          <TableHead>{t.teachers}</TableHead>
          {showStudents ? <TableHead className="text-right">{t.students}</TableHead> : null}
          {showCreated ? <TableHead className="text-right">{m.groups.created}</TableHead> : null}
          {hrefBase ? (
            <TableHead className="w-10">
              <span className="sr-only">{m.common.view}</span>
            </TableHead>
          ) : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id} className={hrefBase ? "relative" : undefined}>
            <TableCell className="max-w-[18rem]">
              {hrefBase ? (
                <Link
                  href={`${hrefBase}/${row.id}`}
                  className="block truncate font-medium after:absolute after:inset-0 hover:underline focus-visible:outline-none"
                >
                  {row.name}
                </Link>
              ) : (
                <p className="truncate font-medium">{row.name}</p>
              )}
              {row.description ? <p className="truncate text-xs text-muted-foreground">{row.description}</p> : null}
            </TableCell>
            <TableCell className="max-w-[16rem] truncate text-muted-foreground">
              {row.teachers.length > 0 ? row.teachers.join(", ") : m.common.none}
            </TableCell>
            {showStudents ? <TableCell className="text-right tabular-nums">{row.studentCount}</TableCell> : null}
            {showCreated ? (
              <TableCell className="text-right text-muted-foreground tabular-nums">{formatDate(row.createdAt)}</TableCell>
            ) : null}
            {hrefBase ? (
              <TableCell className="text-right text-muted-foreground">
                <ChevronRightIcon className="ml-auto size-4" aria-hidden />
              </TableCell>
            ) : null}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function GroupsCard({
  title = m.dashboard.groupsTable.title,
  rows,
  emptyText,
  showStudents = true,
  hrefBase,
  action,
}: {
  title?: string;
  rows: GroupRow[];
  emptyText: string;
  showStudents?: boolean;
  hrefBase?: string;
  action?: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle>{title}</CardTitle>
        {action}
      </CardHeader>
      <CardContent className="px-2 sm:px-3">
        <GroupsTable rows={rows} emptyText={emptyText} showStudents={showStudents} hrefBase={hrefBase} />
      </CardContent>
    </Card>
  );
}
