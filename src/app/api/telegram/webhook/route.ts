import { handleUpdate, type TgUpdate } from "@/lib/telegram/bot";
import { safeEqual, webhookSecret } from "@/lib/telegram/config";
import { kickTelegram } from "@/lib/telegram/dispatch";

// Telegram webhook: faqat X-Telegram-Bot-Api-Secret-Token toʻgʻri boʻlsa qabul qilinadi.
// Xato boʻlsa ham 200 qaytariladi — aks holda Telegram bir xil yangilanishni qayta-qayta yuboradi.
export async function POST(request: Request) {
  const secret = webhookSecret();
  if (!secret || !safeEqual(request.headers.get("x-telegram-bot-api-secret-token"), secret)) {
    return new Response("forbidden", { status: 403 });
  }
  const text = await request.text();
  if (text.length > 100_000) return new Response("ok");
  let update: TgUpdate;
  try {
    update = JSON.parse(text) as TgUpdate;
  } catch {
    return new Response("ok");
  }
  try {
    await handleUpdate(update);
  } catch (error) {
    console.error("telegram webhook:", error instanceof Error ? error.message : error);
  }
  // Navbatda kutayotgan xabarlar boʻlsa — shu imkoniyatda yuboriladi
  kickTelegram();
  return new Response("ok");
}
