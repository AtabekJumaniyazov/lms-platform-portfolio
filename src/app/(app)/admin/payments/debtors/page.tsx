import { DebtorsPage } from "@/components/payments/payments-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.payments.tabs.debtors }));

export default async function AdminDebtorsRoute({ searchParams }: PageProps<"/admin/payments/debtors">) {
  await requireRole("admin");
  return <DebtorsPage params={await searchParams} />;
}
