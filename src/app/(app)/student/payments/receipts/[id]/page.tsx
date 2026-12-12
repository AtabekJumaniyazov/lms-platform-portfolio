import { notFound } from "next/navigation";
import { ReceiptPage } from "@/components/payments/payments-pages";
import { requireRole } from "@/lib/auth/session";
import { idSchema } from "@/lib/validation/users";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.payments.receipt }));

/** Oʻquvchi faqat oʻz (bekor qilinmagan) toʻlovi kvitansiyasini ochadi — payment_receipt tekshiradi. */
export default async function StudentReceiptRoute({ params }: PageProps<"/student/payments/receipts/[id]">) {
  await requireRole("student");
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  return <ReceiptPage paymentId={id} backHref="/student/payments" />;
}
