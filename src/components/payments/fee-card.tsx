import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { GroupMember } from "@/lib/data/groups";
import { getGroupFeeInfo, getTuitionMonth } from "@/lib/data/payments";
import { chargeStatus, formatMoney } from "@/lib/payments/money";
import { monthOf } from "@/lib/schedule/dates";
import { formatMonth } from "@/lib/schedule/format";
import { format } from "@/lib/utils";
import { m } from "@/i18n";
import { DiscountButton, RecordPaymentButton, SetFeeButton } from "./payment-dialogs";
import { ChargeStatusBadge } from "./payments-pages";

/** Admin guruh sahifasi: oylik narx, chegirmalar va joriy oy holati. */
export async function GroupFeeCard({
  group,
  today,
}: {
  group: { id: string; name: string; students: GroupMember[] };
  today: string;
}) {
  const p = m.payments;
  const f = p.fee;
  const currentMonth = monthOf(today);
  const [info, month] = await Promise.all([getGroupFeeInfo(group.id, currentMonth), getTuitionMonth(currentMonth, group.id)]);
  const charges = new Map(month.rows.map((row) => [row.studentId, row]));
  const payers = [
    {
      id: group.id,
      name: group.name,
      students: group.students.map((s) => ({ id: s.userId, fullName: s.fullName, username: s.username, member: true })),
    },
  ];

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div className="space-y-1.5">
          <CardTitle>{f.title}</CardTitle>
          <CardDescription>
            {info.current !== null ? (
              <>
                {f.current}: <span className="font-semibold text-foreground tabular-nums">{formatMoney(info.current)}</span>
              </>
            ) : (
              f.notSet
            )}
            {info.upcoming.map((u) => (
              <span key={u.month} className="block">
                {format(f.upcoming, { month: formatMonth(u.month), amount: formatMoney(u.amount) })}
              </span>
            ))}
          </CardDescription>
        </div>
        <SetFeeButton groupId={group.id} current={info.current} currentMonth={currentMonth} />
      </CardHeader>
      <CardContent className="px-2 sm:px-3">
        {group.students.length === 0 ? (
          <p className="px-3 py-4 text-sm text-muted-foreground">{f.noStudents}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{p.columns.student}</TableHead>
                <TableHead>{p.columns.discount}</TableHead>
                <TableHead>{formatMonth(currentMonth)}</TableHead>
                <TableHead className="w-48">
                  <span className="sr-only">{m.common.actions}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {group.students.map((student) => {
                const discount = info.discounts.get(student.userId) ?? null;
                const charge = charges.get(student.userId);
                return (
                  <TableRow key={student.userId}>
                    <TableCell className="max-w-[14rem]">
                      <Link href={`/admin/payments/students/${student.userId}`} className="block truncate font-medium hover:underline">
                        {student.fullName}
                      </Link>
                    </TableCell>
                    <TableCell className="text-sm">
                      {discount ? (
                        <Badge variant="secondary" title={discount.reason ?? undefined}>
                          {discount.kind === "percent"
                            ? format(p.discountPercent, { value: discount.value })
                            : format(p.discountFixed, { amount: formatMoney(discount.value) })}
                          {discount.fromMonth > currentMonth ? ` · ${formatMonth(discount.fromMonth)}` : ""}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">{p.discount.none}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap tabular-nums">
                      {charge ? (
                        <span className="flex flex-wrap items-center gap-2">
                          <ChargeStatusBadge
                            status={chargeStatus({ amount: charge.amount, paid: charge.paid, month: currentMonth, currentMonth })}
                          />
                          <span className="text-muted-foreground">
                            {formatMoney(charge.paid)} / {formatMoney(charge.amount)}
                          </span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">{m.common.none}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <DiscountButton
                          currentMonth={currentMonth}
                          target={{
                            groupId: group.id,
                            groupName: group.name,
                            studentId: student.userId,
                            studentName: student.fullName,
                            current: discount ? { kind: discount.kind, value: discount.value, reason: discount.reason } : null,
                          }}
                        />
                        <RecordPaymentButton
                          groups={payers}
                          today={today}
                          defaultGroupId={group.id}
                          defaultStudentId={student.userId}
                          defaultAmount={charge ? Math.max(charge.amount - charge.paid, 0) || undefined : undefined}
                          size="sm"
                          variant="ghost"
                          label={p.payShort}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
