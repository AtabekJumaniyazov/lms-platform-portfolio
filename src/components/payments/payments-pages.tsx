import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangleIcon,
  BanknoteIcon,
  CheckCircle2Icon,
  ReceiptIcon,
  UsersRoundIcon,
  WalletIcon,
} from "lucide-react";
import { BackLink } from "@/components/courses/lesson-reader";
import { ExportButton } from "@/components/export-button";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, StatCard, StatGrid, StatusBadge, formatDateTime } from "@/components/page";
import { MonthNav } from "@/components/schedule/week";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { buildQuery, uuidParam, type SearchParams } from "@/lib/data/filters";
import {
  getDebtors,
  getPayerOptions,
  getPaymentList,
  getReceipt,
  getStudentTuition,
  getTuitionMonth,
  getTuitionOverview,
  type ChargeRow,
  type StudentTuition,
} from "@/lib/data/payments";
import { chargeStatus, formatMoney, sharePercent, type ChargeStatus } from "@/lib/payments/money";
import { requestTime } from "@/lib/request";
import { monthOf, monthParamOr, monthRange, tashkentToday } from "@/lib/schedule/dates";
import { formatDay, formatMonth } from "@/lib/schedule/format";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { AdjustChargeButton, RecordPaymentButton, VoidPaymentButton } from "./payment-dialogs";
import { PrintButton } from "./print-button";

// Toʻlovlar sahifalari. Admin — oʻz markazi (RPC'lar tekshiradi), oʻquvchi — faqat oʻzi.

type Tab = "month" | "debtors" | "journal";
const TABS: Tab[] = ["month", "debtors", "journal"];
const HREFS: Record<Tab, string> = {
  month: "/admin/payments",
  debtors: "/admin/payments/debtors",
  journal: "/admin/payments/journal",
};

const STATUS_VARIANTS = {
  paid: "success",
  partial: "warning",
  unpaid: "destructive",
  upcoming: "outline",
} as const satisfies Record<ChargeStatus, string>;

export function ChargeStatusBadge({ status }: { status: ChargeStatus }) {
  return <Badge variant={STATUS_VARIANTS[status]}>{m.payments.status[status]}</Badge>;
}

/** Balans: qarz (qizil), oldindan toʻlov (yashil) yoki qarz yoʻq. */
export function BalanceText({ balance, className }: { balance: number; className?: string }) {
  const p = m.payments;
  if (balance < 0) {
    return <span className={cn("font-medium text-destructive", className)}>{format(p.balanceDebt, { amount: formatMoney(-balance) })}</span>;
  }
  if (balance > 0) {
    return <span className={cn("font-medium text-success", className)}>{format(p.balanceAdvance, { amount: formatMoney(balance) })}</span>;
  }
  return <span className={cn("text-muted-foreground", className)}>{p.balanceZero}</span>;
}

/** Hisob tafsilotlari: oy ulushi, chegirma, qoʻlda tuzatilgan. */
function ChargeNotes({ row }: { row: Pick<ChargeRow, "share" | "discountKind" | "discountValue" | "adjusted" | "computed" | "adjustReason"> }) {
  const p = m.payments;
  const share = sharePercent(row.share);
  const notes: React.ReactNode[] = [];
  if (row.adjusted) {
    notes.push(
      <Badge key="adj" variant="secondary" title={format(p.adjustedHint, { amount: formatMoney(row.computed), reason: row.adjustReason ?? "" })}>
        {p.adjusted}
      </Badge>,
    );
  }
  if (share !== null) notes.push(<span key="share">{format(p.share, { percent: share })}</span>);
  if (row.discountKind && row.discountValue > 0) {
    notes.push(
      <span key="disc">
        {row.discountKind === "percent"
          ? format(p.discountPercent, { value: row.discountValue })
          : format(p.discountFixed, { amount: formatMoney(row.discountValue) })}
      </span>,
    );
  }
  if (notes.length === 0) return null;
  return <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">{notes}</span>;
}

function PaymentsHeader({
  active,
  carry,
  exportHref,
  actions,
}: {
  active: Tab;
  carry: Record<string, string>;
  exportHref?: string;
  actions?: React.ReactNode;
}) {
  const p = m.payments;
  return (
    <div className="space-y-4">
      <PageHeader
        title={p.title}
        description={p.subtitle}
        actions={
          <>
            {exportHref ? <ExportButton href={exportHref} /> : null}
            {actions}
          </>
        }
      />
      <nav aria-label={p.tabsLabel} className="flex gap-1 overflow-x-auto border-b">
        {TABS.map((tab) => (
          <Link
            key={tab}
            href={`${HREFS[tab]}${buildQuery(carry)}`}
            aria-current={tab === active ? "page" : undefined}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              tab === active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {p.tabs[tab]}
          </Link>
        ))}
      </nav>
    </div>
  );
}

function StudentLink({ id, name, member }: { id: string; name: string; member: boolean }) {
  return (
    <span className="block max-w-[16rem]">
      <Link href={`/admin/payments/students/${id}`} className="block truncate font-medium hover:underline">
        {name}
      </Link>
      {!member ? <span className="text-xs text-muted-foreground">{m.payments.formerMember}</span> : null}
    </span>
  );
}

const STATUS_FILTERS: ChargeStatus[] = ["unpaid", "partial", "paid", "upcoming"];

// ---------------------------------------------------------------------
// Oylik hisob
// ---------------------------------------------------------------------
export async function TuitionMonthPage({ params }: { params: SearchParams }) {
  const p = m.payments;
  const today = tashkentToday(await requestTime());
  const currentMonth = monthOf(today);
  const month = monthParamOr(params.month, today);
  const payers = await getPayerOptions();
  const groupParam = uuidParam(params, "group");
  const group = payers.some((g) => g.id === groupParam) ? groupParam : "";
  const statusParam = typeof params.status === "string" ? params.status : "";
  const status = (STATUS_FILTERS as string[]).includes(statusParam) ? (statusParam as ChargeStatus) : "";
  const [data, overview] = await Promise.all([getTuitionMonth(month, group || null), getTuitionOverview()]);
  const withStatus = data.rows.map((row) => ({
    row,
    status: chargeStatus({ amount: row.amount, paid: row.paid, month, currentMonth }),
  }));
  const rows = status ? withStatus.filter((x) => x.status === status) : withStatus;
  const monthQuery = month === currentMonth ? "" : month;

  return (
    <div className="space-y-6">
      <PaymentsHeader
        active="month"
        carry={{ group, month: monthQuery }}
        exportHref={`/exports/payments${buildQuery({ view: "month", group, month })}`}
        actions={<RecordPaymentButton groups={payers} today={today} defaultGroupId={group || undefined} />}
      />

      <StatGrid>
        <StatCard
          label={p.stats.charged}
          value={formatMoney(data.charged)}
          icon={ReceiptIcon}
          hint={format(p.stats.chargedHint, { count: data.rows.length })}
        />
        <StatCard label={p.stats.paid} value={formatMoney(data.paid)} icon={CheckCircle2Icon} hint={p.stats.paidHint} />
        <StatCard label={p.stats.collected} value={formatMoney(data.collected)} icon={BanknoteIcon} hint={p.stats.collectedHint} />
        <StatCard
          label={p.stats.debt}
          value={formatMoney(overview.debt)}
          icon={AlertTriangleIcon}
          hint={format(p.stats.debtHint, { count: overview.debtors })}
        />
      </StatGrid>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <ListToolbar
            keep={{ month: monthQuery }}
            selects={[
              {
                name: "group",
                label: p.filters.group,
                value: group,
                options: [{ value: "", label: p.filters.allGroups }, ...payers.map((g) => ({ value: g.id, label: g.name }))],
              },
              {
                name: "status",
                label: p.filters.status,
                value: status,
                options: [
                  { value: "", label: p.filters.allStatuses },
                  ...STATUS_FILTERS.map((s) => ({ value: s, label: p.status[s] })),
                ],
              },
            ]}
          />
          <MonthNav
            pathname="/admin/payments"
            month={month}
            currentMonth={currentMonth}
            query={{ group, status }}
            labels={{ prev: p.prevMonth, next: p.nextMonth, nav: p.month }}
          />
        </CardHeader>
        <CardContent className="px-2 sm:px-3">
          {data.rows.length === 0 ? (
            <EmptyState icon={WalletIcon} text={p.empty} />
          ) : rows.length === 0 ? (
            <EmptyState icon={WalletIcon} text={p.emptyFiltered} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{p.columns.student}</TableHead>
                  <TableHead>{p.columns.group}</TableHead>
                  <TableHead className="text-right">{p.columns.amount}</TableHead>
                  <TableHead className="text-right">{p.columns.paid}</TableHead>
                  <TableHead>{p.columns.status}</TableHead>
                  <TableHead className="text-right">{p.columns.balance}</TableHead>
                  <TableHead className="w-32">
                    <span className="sr-only">{m.common.actions}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(({ row, status: rowStatus }) => (
                  <TableRow key={`${row.groupId}:${row.studentId}`}>
                    <TableCell>
                      <StudentLink id={row.studentId} name={row.fullName} member={row.member} />
                    </TableCell>
                    <TableCell className="max-w-[12rem] truncate text-muted-foreground">{row.groupName}</TableCell>
                    <TableCell className="text-right whitespace-nowrap tabular-nums">
                      <span className="font-medium">{formatMoney(row.amount)}</span>
                      <span className="flex justify-end">
                        <ChargeNotes row={row} />
                      </span>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap tabular-nums">{formatMoney(row.paid)}</TableCell>
                    <TableCell>
                      <ChargeStatusBadge status={rowStatus} />
                    </TableCell>
                    <TableCell className="text-right text-sm whitespace-nowrap tabular-nums">
                      <BalanceText balance={row.balance} />
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <RecordPaymentButton
                          groups={payers}
                          today={today}
                          defaultGroupId={row.groupId}
                          defaultStudentId={row.studentId}
                          defaultAmount={row.balance < 0 ? -row.balance : row.amount}
                          size="sm"
                          variant="ghost"
                          label={p.payShort}
                        />
                        <AdjustChargeButton
                          target={{
                            groupId: row.groupId,
                            groupName: row.groupName,
                            studentId: row.studentId,
                            studentName: row.fullName,
                            month,
                            computed: row.computed,
                            amount: row.amount,
                            adjusted: row.adjusted,
                            reason: row.adjustReason,
                          }}
                        />
                      </div>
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

// ---------------------------------------------------------------------
// Qarzdorlar
// ---------------------------------------------------------------------
export async function DebtorsPage({ params }: { params: SearchParams }) {
  const p = m.payments;
  const today = tashkentToday(await requestTime());
  const payers = await getPayerOptions();
  const groupParam = uuidParam(params, "group");
  const group = payers.some((g) => g.id === groupParam) ? groupParam : "";
  const debtors = await getDebtors(group || null);

  return (
    <div className="space-y-6">
      <PaymentsHeader
        active="debtors"
        carry={{ group }}
        exportHref={`/exports/payments${buildQuery({ view: "debtors", group })}`}
        actions={<RecordPaymentButton groups={payers} today={today} defaultGroupId={group || undefined} />}
      />
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <ListToolbar
            selects={[
              {
                name: "group",
                label: p.filters.group,
                value: group,
                options: [{ value: "", label: p.filters.allGroups }, ...payers.map((g) => ({ value: g.id, label: g.name }))],
              },
            ]}
          />
          {debtors.total !== null ? (
            <p className="text-sm">
              {p.stats.debt}: <span className="font-semibold text-destructive tabular-nums">{formatMoney(debtors.total)}</span>
            </p>
          ) : null}
        </CardHeader>
        <CardContent className="px-2 sm:px-3">
          {debtors.rows.length === 0 ? (
            <EmptyState icon={CheckCircle2Icon} text={p.debtorsEmpty} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{p.columns.student}</TableHead>
                  <TableHead>{p.columns.group}</TableHead>
                  <TableHead className="text-right">{p.columns.debt}</TableHead>
                  <TableHead className="text-right">{p.columns.months}</TableHead>
                  <TableHead className="text-right">{p.columns.lastPaid}</TableHead>
                  <TableHead className="w-28">
                    <span className="sr-only">{m.common.actions}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {debtors.rows.map((row) => (
                  <TableRow key={`${row.groupId}:${row.studentId}`}>
                    <TableCell>
                      <StudentLink id={row.studentId} name={row.fullName} member={row.member} />
                      {row.status !== "active" ? <StatusBadge status={row.status} /> : null}
                    </TableCell>
                    <TableCell className="max-w-[12rem] truncate text-muted-foreground">{row.groupName}</TableCell>
                    <TableCell className="text-right font-semibold whitespace-nowrap text-destructive tabular-nums">
                      {formatMoney(row.debt ?? 0)}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap tabular-nums">
                      {format(p.monthsValue, { count: row.months })}
                    </TableCell>
                    <TableCell className="text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                      {row.lastPaidOn ? formatDay(row.lastPaidOn) : p.never}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end">
                        <RecordPaymentButton
                          groups={payers}
                          today={today}
                          defaultGroupId={row.groupId}
                          defaultStudentId={row.studentId}
                          defaultAmount={row.debt ?? undefined}
                          size="sm"
                          variant="ghost"
                          label={p.payShort}
                        />
                      </div>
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

// ---------------------------------------------------------------------
// Toʻlovlar jurnali
// ---------------------------------------------------------------------
export async function PaymentJournalPage({ params }: { params: SearchParams }) {
  const p = m.payments;
  const today = tashkentToday(await requestTime());
  const currentMonth = monthOf(today);
  const month = monthParamOr(params.month, today);
  const payers = await getPayerOptions();
  const groupParam = uuidParam(params, "group");
  const group = payers.some((g) => g.id === groupParam) ? groupParam : "";
  const range = monthRange(month);
  const payments = await getPaymentList(range.from, range.to, group || null);
  const total = payments.filter((x) => !x.voided).reduce((sum, x) => sum + x.amount, 0);
  const monthQuery = month === currentMonth ? "" : month;

  return (
    <div className="space-y-6">
      <PaymentsHeader
        active="journal"
        carry={{ group, month: monthQuery }}
        exportHref={`/exports/payments${buildQuery({ view: "journal", group, month })}`}
        actions={<RecordPaymentButton groups={payers} today={today} defaultGroupId={group || undefined} />}
      />
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <ListToolbar
            keep={{ month: monthQuery }}
            selects={[
              {
                name: "group",
                label: p.filters.group,
                value: group,
                options: [{ value: "", label: p.filters.allGroups }, ...payers.map((g) => ({ value: g.id, label: g.name }))],
              },
            ]}
          />
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm">
              {p.stats.collected}: <span className="font-semibold tabular-nums">{formatMoney(total)}</span>
            </p>
            <MonthNav
              pathname="/admin/payments/journal"
              month={month}
              currentMonth={currentMonth}
              query={{ group }}
              labels={{ prev: p.prevMonth, next: p.nextMonth, nav: p.month }}
            />
          </div>
        </CardHeader>
        <CardContent className="px-2 sm:px-3">
          {payments.length === 0 ? (
            <EmptyState icon={BanknoteIcon} text={p.journalEmpty} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{p.columns.number}</TableHead>
                  <TableHead>{p.columns.date}</TableHead>
                  <TableHead>{p.columns.student}</TableHead>
                  <TableHead className="text-right">{p.receiptFields.amount}</TableHead>
                  <TableHead>{p.columns.method}</TableHead>
                  <TableHead>{p.columns.createdBy}</TableHead>
                  <TableHead className="w-40">
                    <span className="sr-only">{m.common.actions}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.map((row) => (
                  <TableRow key={row.id} className={cn(row.voided && "text-muted-foreground")}>
                    <TableCell className="tabular-nums">{row.number}</TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">{formatDay(row.paidOn)}</TableCell>
                    <TableCell className="max-w-[16rem]">
                      <Link href={`/admin/payments/students/${row.studentId}`} className="block truncate font-medium hover:underline">
                        {row.fullName}
                      </Link>
                      <span className="block truncate text-xs text-muted-foreground">
                        {row.groupName}
                        {row.note ? ` · ${row.note}` : ""}
                      </span>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap tabular-nums">
                      <span className={cn("font-medium", row.voided && "line-through")}>{formatMoney(row.amount)}</span>
                      {row.voided ? (
                        <span className="block text-xs" title={row.voidReason ?? undefined}>
                          <Badge variant="destructive">{p.voided}</Badge>
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>{p.methods[row.method]}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      <span className="block">{row.createdBy ?? m.common.none}</span>
                      <span className="block tabular-nums">{formatDateTime(row.createdAt)}</span>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button asChild variant="ghost" size="sm">
                          <Link href={`/admin/payments/receipts/${row.id}`}>
                            <ReceiptIcon /> {p.receipt}
                          </Link>
                        </Button>
                        {!row.voided ? <VoidPaymentButton payment={{ id: row.id, number: row.number, amount: row.amount }} /> : null}
                      </div>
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

// ---------------------------------------------------------------------
// Toʻlov kartasi: admin (oʻquvchi sahifasi) va oʻquvchi (Toʻlovlarim)
// ---------------------------------------------------------------------
export async function StudentPaymentsPage({ studentId, audience }: { studentId: string; audience: "admin" | "student" }) {
  const p = m.payments;
  const s = p.student;
  const admin = audience === "admin";
  const today = tashkentToday(await requestTime());
  const currentMonth = monthOf(today);
  const [data, payers] = await Promise.all([getStudentTuition(studentId), admin ? getPayerOptions() : Promise.resolve([])]);
  if (!data) notFound();
  const charged = data.groups.reduce((sum, g) => sum + g.charged, 0);
  const paid = data.groups.reduce((sum, g) => sum + g.paid, 0);
  const receiptBase = admin ? "/admin/payments/receipts" : "/student/payments/receipts";

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        {admin ? <BackLink href="/admin/payments" label={s.back} /> : null}
        <PageHeader
          title={admin ? data.student.fullName : p.my.title}
          description={admin ? `@${data.student.username} · ${s.title}` : p.my.subtitle}
          actions={
            admin ? (
              <RecordPaymentButton
                groups={payers.map((g) => ({ ...g, students: g.students.filter((x) => x.id === studentId) })).filter((g) => g.students.length > 0)}
                today={today}
                defaultGroupId={data.groups[0]?.groupId}
              />
            ) : undefined
          }
        />
      </div>

      <StatGrid className="xl:grid-cols-3">
        <StatCard label={s.charged} value={formatMoney(charged)} icon={ReceiptIcon} />
        <StatCard label={s.paid} value={formatMoney(paid)} icon={BanknoteIcon} />
        <StatCard
          label={s.balance}
          value={paid - charged < 0 ? formatMoney(charged - paid) : formatMoney(paid - charged)}
          icon={paid - charged < 0 ? AlertTriangleIcon : CheckCircle2Icon}
          hint={paid - charged < 0 ? p.debt : paid - charged > 0 ? p.advance : p.balanceZero}
        />
      </StatGrid>

      {data.groups.length === 0 ? (
        <Card>
          <EmptyState icon={WalletIcon} text={admin ? s.empty : p.my.empty} />
        </Card>
      ) : (
        data.groups.map((group) => (
          <StudentGroupCard key={group.groupId} group={group} studentId={studentId} studentName={data.student.fullName} admin={admin} currentMonth={currentMonth} />
        ))
      )}

      <Card>
        <CardHeader>
          <CardTitle>{s.payments}</CardTitle>
        </CardHeader>
        <CardContent className="px-2 sm:px-3">
          {data.payments.length === 0 ? (
            <EmptyState icon={BanknoteIcon} text={s.noPayments} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{p.columns.number}</TableHead>
                  <TableHead>{p.columns.date}</TableHead>
                  <TableHead>{p.columns.group}</TableHead>
                  <TableHead className="text-right">{p.receiptFields.amount}</TableHead>
                  <TableHead>{p.columns.method}</TableHead>
                  <TableHead className="w-40">
                    <span className="sr-only">{m.common.actions}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.payments.map((row) => (
                  <TableRow key={row.id} className={cn(row.voided && "text-muted-foreground")}>
                    <TableCell className="tabular-nums">{row.number}</TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">{formatDay(row.paidOn)}</TableCell>
                    <TableCell className="max-w-[14rem]">
                      <span className="block truncate">{row.groupName}</span>
                      {row.note ? <span className="block truncate text-xs text-muted-foreground">{row.note}</span> : null}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap tabular-nums">
                      <span className={cn("font-medium", row.voided && "line-through")}>{formatMoney(row.amount)}</span>
                      {row.voided ? (
                        <span className="block text-xs">{format(p.voidedReason, { reason: row.voidReason ?? "" })}</span>
                      ) : null}
                    </TableCell>
                    <TableCell>{p.methods[row.method]}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        {!row.voided ? (
                          <Button asChild variant="ghost" size="sm">
                            <Link href={`${receiptBase}/${row.id}`}>
                              <ReceiptIcon /> {p.receipt}
                            </Link>
                          </Button>
                        ) : null}
                        {admin && !row.voided ? (
                          <VoidPaymentButton payment={{ id: row.id, number: row.number, amount: row.amount }} />
                        ) : null}
                      </div>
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

function StudentGroupCard({
  group,
  studentId,
  studentName,
  admin,
  currentMonth,
}: {
  group: StudentTuition["groups"][number];
  studentId: string;
  studentName: string;
  admin: boolean;
  currentMonth: string;
}) {
  const p = m.payments;
  const balance = group.paid - group.charged;
  const discount = group.discount
    ? group.discount.kind === "percent"
      ? format(p.discountPercent, { value: group.discount.value })
      : format(p.discountFixed, { amount: formatMoney(group.discount.value) })
    : null;
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div className="space-y-1.5">
          <CardTitle className="flex flex-wrap items-center gap-2">
            {group.groupName}
            {!group.member ? <Badge variant="outline">{p.formerMember}</Badge> : null}
          </CardTitle>
          <CardDescription>
            {format(p.student.feeLine, { amount: formatMoney(group.fee) })}
            {discount ? ` · ${p.columns.discount}: ${discount}` : ""}
            {group.discount?.reason ? ` (${group.discount.reason})` : ""}
          </CardDescription>
        </div>
        <BalanceText balance={balance} className="text-sm" />
      </CardHeader>
      <CardContent className="px-2 sm:px-3">
        {group.months.length === 0 ? (
          <p className="px-3 py-4 text-sm text-muted-foreground">{p.my.empty}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{p.columns.month}</TableHead>
                <TableHead className="text-right">{p.columns.amount}</TableHead>
                <TableHead className="text-right">{p.columns.paid}</TableHead>
                <TableHead>{p.columns.status}</TableHead>
                {admin ? (
                  <TableHead className="w-12">
                    <span className="sr-only">{m.common.actions}</span>
                  </TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {group.months.map((mo) => (
                <TableRow key={mo.month}>
                  <TableCell className="whitespace-nowrap">{formatMonth(mo.month)}</TableCell>
                  <TableCell className="text-right whitespace-nowrap tabular-nums">
                    <span className="font-medium">{formatMoney(mo.amount)}</span>
                    <span className="flex justify-end">
                      <ChargeNotes row={mo} />
                    </span>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap tabular-nums">{formatMoney(mo.paid)}</TableCell>
                  <TableCell>
                    <ChargeStatusBadge status={chargeStatus({ amount: mo.amount, paid: mo.paid, month: mo.month, currentMonth })} />
                  </TableCell>
                  {admin ? (
                    <TableCell>
                      <AdjustChargeButton
                        target={{
                          groupId: group.groupId,
                          groupName: group.groupName,
                          studentId,
                          studentName,
                          month: mo.month,
                          computed: mo.computed,
                          amount: mo.amount,
                          adjusted: mo.adjusted,
                          reason: mo.adjustReason,
                        }}
                      />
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

// ---------------------------------------------------------------------
// Kvitansiya
// ---------------------------------------------------------------------
export async function ReceiptPage({ paymentId, backHref }: { paymentId: string; backHref: string }) {
  const p = m.payments;
  const f = p.receiptFields;
  const receipt = await getReceipt(paymentId);
  if (!receipt) notFound();
  const rows: [string, string][] = [
    [f.organization, receipt.organizationName],
    [f.student, `${receipt.studentName} (@${receipt.studentUsername})`],
    [f.group, receipt.groupName],
    [f.paidOn, formatDay(receipt.paidOn)],
    [f.method, p.methods[receipt.method]],
    ...(receipt.note ? ([[f.note, receipt.note]] as [string, string][]) : []),
    [f.createdBy, receipt.createdBy ?? m.common.none],
    [f.createdAt, formatDateTime(receipt.createdAt)],
  ];

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex items-center justify-between gap-2 print:hidden">
        <BackLink href={backHref} label={m.common.back} />
        <PrintButton label={p.print} />
      </div>
      <Card className="print:border-0 print:shadow-none">
        <CardHeader className="text-center">
          <CardTitle className="text-xl">{format(p.receiptTitle, { number: receipt.number })}</CardTitle>
          {receipt.voided ? (
            <p className="text-sm font-semibold text-destructive">{format(p.voidedReason, { reason: receipt.voidReason ?? "" })}</p>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-6">
          <p className={cn("text-center text-3xl font-semibold tabular-nums", receipt.voided && "line-through")}>
            {formatMoney(receipt.amount)}
          </p>
          <dl className="divide-y rounded-lg border text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[10rem_1fr] gap-3 px-4 py-2">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex justify-end pt-6">
            <span className="w-48 border-t pt-1 text-center text-xs text-muted-foreground">{p.receiptSignature}</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------
// Oʻqituvchi: guruh qarzdorlari (summasiz)
// ---------------------------------------------------------------------
export async function TeacherDebtorsCard({ groupId }: { groupId: string }) {
  const p = m.payments;
  const debtors = await getDebtors(groupId).catch((error: unknown) => {
    console.error("teacher debtors:", error);
    return null;
  });
  if (!debtors) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{p.teacher.title}</CardTitle>
        <CardDescription>{p.teacher.description}</CardDescription>
      </CardHeader>
      <CardContent>
        {debtors.rows.length === 0 ? (
          <EmptyState icon={UsersRoundIcon} text={p.teacher.empty} className="py-6" />
        ) : (
          <ul className="-my-2 divide-y">
            {debtors.rows.map((row) => (
              <li key={row.studentId} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{row.fullName}</span>
                  <span className="block text-xs text-muted-foreground">@{row.username}</span>
                </span>
                <Badge variant="warning">{format(p.monthsValue, { count: row.months })}</Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
