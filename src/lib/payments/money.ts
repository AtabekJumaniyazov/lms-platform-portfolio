// Pul summalari (butun soʻm) va oylik hisob holati — sof funksiyalar (server va brauzerda bir xil).
import { getIntlLocale, m } from "@/i18n";
import { format } from "@/lib/utils";

export const MAX_AMOUNT = 100_000_000;

export const PAYMENT_METHODS = ["cash", "card", "transfer"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return typeof value === "string" && (PAYMENT_METHODS as readonly string[]).includes(value);
}

/** "1 250 000" / "1,250,000" kabi yozuvni songa aylantiradi; boʻsh yoki notoʻgʻri — null. */
export function parseMoney(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isSafeInteger(raw) ? raw : null;
  if (typeof raw !== "string") return null;
  const digits = raw.replace(/[\s  ,.'’_]/g, "");
  if (!/^\d{1,12}$/.test(digits)) return null;
  return Number(digits);
}

const numberFormats = new Map<string, Intl.NumberFormat>();

/** Raqamlar guruhlanadi: 1 250 000. */
export function formatNumber(amount: number): string {
  const locale = getIntlLocale();
  let formatter = numberFormats.get(locale);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
    numberFormats.set(locale, formatter);
  }
  return formatter.format(amount);
}

/** "1 250 000 soʻm" */
export function formatMoney(amount: number): string {
  return format(m.payments.currency, { amount: formatNumber(amount) });
}

export type ChargeStatus = "paid" | "partial" | "unpaid" | "upcoming";

/** Oylik hisob holati: kelajak oy — "kutilmoqda" (oldindan toʻlangan boʻlsa — toʻlangan). */
export function chargeStatus(input: { amount: number; paid: number; month: string; currentMonth: string }): ChargeStatus {
  if (input.amount <= 0 || input.paid >= input.amount) return "paid";
  if (input.month > input.currentMonth) return "upcoming";
  return input.paid > 0 ? "partial" : "unpaid";
}

/** Ulush (0..1) -> foiz, toʻliq oy boʻlsa null. */
export function sharePercent(share: number): number | null {
  return share >= 0.9999 ? null : Math.round(share * 100);
}
