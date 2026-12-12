import { TuitionMonthPage } from "@/components/payments/payments-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.payments.title }));

export default async function AdminPaymentsRoute({ searchParams }: PageProps<"/admin/payments">) {
  await requireRole("admin");
  return <TuitionMonthPage params={await searchParams} />;
}
