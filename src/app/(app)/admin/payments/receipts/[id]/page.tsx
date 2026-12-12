import { notFound } from "next/navigation";
import { ReceiptPage } from "@/components/payments/payments-pages";
import { requireRole } from "@/lib/auth/session";
import { idSchema } from "@/lib/validation/users";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.payments.receipt }));

export default async function AdminReceiptRoute({ params }: PageProps<"/admin/payments/receipts/[id]">) {
  await requireRole("admin");
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  return <ReceiptPage paymentId={id} backHref="/admin/payments/journal" />;
}
