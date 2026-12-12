import { PaymentJournalPage } from "@/components/payments/payments-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.payments.tabs.journal }));

export default async function AdminPaymentJournalRoute({ searchParams }: PageProps<"/admin/payments/journal">) {
  await requireRole("admin");
  return <PaymentJournalPage params={await searchParams} />;
}
