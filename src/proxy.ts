import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Statik fayllar va rasmlardan tashqari barcha yoʻllar. Telegram webhook, Vercel Cron va /api/health
    // sessiyasiz keladi — ular oʻz maxfiy kaliti bilan tekshiriladi (login'ga yoʻnaltirilmaydi).
    "/((?!_next/static|_next/image|api/telegram/|api/cron/|api/health|favicon.ico|icon.svg|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
