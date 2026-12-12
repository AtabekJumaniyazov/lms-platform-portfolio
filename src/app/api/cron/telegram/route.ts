import { createAdminClient } from "@/lib/supabase/admin";
import { cronSecret, safeEqual, telegramConfigured } from "@/lib/telegram/config";
import { dispatchOutbox } from "@/lib/telegram/dispatch";

// Vercel Cron (har kuni 08:00, Toshkent): muddat eslatmalari, oylik qarz (5-kuni),
// oʻqituvchi va admin uchun kunlik xabar; soʻng navbatni yuborish.
// Vercel soʻrovga "Authorization: Bearer <CRON_SECRET>" qoʻshadi.
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = cronSecret();
  if (!secret || !safeEqual(request.headers.get("authorization"), `Bearer ${secret}`)) {
    return new Response("forbidden", { status: 403 });
  }
  if (!telegramConfigured()) return Response.json({ ok: false, reason: "not_configured" });
  const { data, error } = await createAdminClient().rpc("telegram_daily", {});
  if (error) {
    console.error("telegram daily:", error.message);
    return Response.json({ ok: false }, { status: 500 });
  }
  const sent = await dispatchOutbox(45_000);
  return Response.json({ ok: true, daily: data, ...sent });
}
