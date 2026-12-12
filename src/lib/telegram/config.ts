import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

// Telegram bot sozlamalari — faqat serverda, faqat muhit oʻzgaruvchilaridan (.env / Vercel).
// TELEGRAM_BOT_TOKEN — @BotFather bergan token. CRON_SECRET — Vercel Cron soʻrovini tasdiqlash.
// Webhook maxfiy kaliti alohida saqlanmaydi: tokendan HMAC bilan hosil qilinadi.

function clean(value: string | undefined): string {
  return (value ?? "").trim().replace(/^["']+|["']+$/g, "");
}

/** Token formati: 123456789:AA... */
export function botToken(): string | null {
  const token = clean(process.env.TELEGRAM_BOT_TOKEN);
  return /^\d{5,15}:[A-Za-z0-9_-]{30,60}$/.test(token) ? token : null;
}

export function telegramConfigured(): boolean {
  return botToken() !== null;
}

/** Telegram webhook soʻrovlaridagi X-Telegram-Bot-Api-Secret-Token qiymati. */
export function webhookSecret(): string | null {
  const token = botToken();
  if (!token) return null;
  return createHmac("sha256", token).update("lms-telegram-webhook").digest("hex").slice(0, 48);
}

export function cronSecret(): string | null {
  const secret = clean(process.env.CRON_SECRET);
  return secret.length >= 16 ? secret : null;
}

/** Vaqtga bogʻliq boʻlmagan solishtirish. */
export function safeEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
