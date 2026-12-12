import "server-only";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendMessage } from "./api";
import { telegramConfigured } from "./config";
import { renderTelegram, type Payload } from "./render";

// Navbatdagi xabarlarni yuborish. Navbatni baza toʻldiradi (triggerlar); bu yerda —
// olish (qulflab), chizish, yuborish va natijani qaytarish. Xatolar qayta urinishga qoladi.

type Claimed = { id: number; chat_id: number; event: string; payload: Payload; kind: "self" | "parent"; locale: string };
type Failed = { id: number; error: string; permanent?: boolean; retry_after?: number };

const BATCH = 50;
const PARALLEL = 5;

export type DispatchResult = { sent: number; failed: number; blocked: number };

/** Bir nechta partiya; vaqt chegarasi (ms) tugasa — qolgani keyingi safar. */
export async function dispatchOutbox(budgetMs = 20_000): Promise<DispatchResult> {
  const total: DispatchResult = { sent: 0, failed: 0, blocked: 0 };
  if (!telegramConfigured()) return total;
  const supabase = createAdminClient();
  const started = Date.now();

  while (Date.now() - started < budgetMs) {
    const { data, error } = await supabase.rpc("telegram_claim", { p_limit: BATCH });
    if (error) {
      console.error("telegram claim:", error.message);
      break;
    }
    const items = (Array.isArray(data) ? data : []) as unknown as Claimed[];
    if (items.length === 0) break;

    const sent: number[] = [];
    const failed: Failed[] = [];
    const blocked = new Set<number>();

    for (let i = 0; i < items.length; i += PARALLEL) {
      await Promise.all(
        items.slice(i, i + PARALLEL).map(async (item) => {
          const text = renderTelegram(item.event, item.payload ?? {}, item.locale, item.kind);
          if (!text) {
            failed.push({ id: item.id, error: `unknown event ${item.event}`, permanent: true });
            return;
          }
          if (blocked.has(item.chat_id)) {
            failed.push({ id: item.id, error: "blocked", permanent: true });
            return;
          }
          const result = await sendMessage(item.chat_id, text);
          if (result.ok) {
            sent.push(item.id);
          } else if (result.status === 403 || (result.status === 400 && /chat not found/i.test(result.description))) {
            // Bot bloklangan yoki chat yoʻq — ulanish uziladi
            blocked.add(item.chat_id);
            failed.push({ id: item.id, error: result.description, permanent: true });
          } else {
            failed.push({
              id: item.id,
              error: result.description,
              permanent: result.status === 400,
              retry_after: result.retryAfter ?? undefined,
            });
          }
        }),
      );
    }

    const report = await supabase.rpc("telegram_report", {
      p_sent: sent,
      p_failed: failed,
      p_blocked: [...blocked],
    });
    if (report.error) console.error("telegram report:", report.error.message);
    total.sent += sent.length;
    total.failed += failed.length;
    total.blocked += blocked.size;
    if (items.length < BATCH) break;
  }
  return total;
}

/**
 * Amaldan keyin (javob qaytgach) navbatni yuborish. Hodisa yozilmagan boʻlsa ham arzon:
 * navbat boʻsh — bitta soʻrov. Bot sozlanmagan boʻlsa — hech narsa qilmaydi.
 */
export function kickTelegram(): void {
  if (!telegramConfigured()) return;
  try {
    after(async () => {
      try {
        await dispatchOutbox(15_000);
      } catch (error) {
        console.error("telegram dispatch:", error instanceof Error ? error.message : error);
      }
    });
  } catch {
    // soʻrov kontekstidan tashqarida (testlar) — kunlik ish yuboradi
  }
}
