import "server-only";
import { botToken } from "./config";

// Telegram Bot API chaqiruvlari. Token URL ichida — hech qachon logga yozilmaydi.

export type TelegramResult<T> =
  | { ok: true; result: T }
  | { ok: false; status: number; description: string; retryAfter: number | null; network?: boolean };

export async function callTelegram<T = unknown>(method: string, body: Record<string, unknown> = {}): Promise<TelegramResult<T>> {
  const token = botToken();
  if (!token) return { ok: false, status: 0, description: "not_configured", retryAfter: null };
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      result?: T;
      description?: string;
      parameters?: { retry_after?: number };
    } | null;
    if (data?.ok) return { ok: true, result: data.result as T };
    return {
      ok: false,
      status: response.status,
      description: (data?.description ?? response.statusText ?? "error").slice(0, 200),
      retryAfter: data?.parameters?.retry_after ?? null,
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      description: error instanceof Error ? error.name : "network",
      retryAfter: null,
      network: true,
    };
  }
}

export type InlineButton = { text: string; callback_data?: string; url?: string };

export function sendMessage(chatId: number, text: string, buttons?: InlineButton[][]) {
  return callTelegram("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}),
  });
}

let botInfo: { username: string; expires: number } | null = null;

/** Bot nomi (@...) — havola uchun; bir soat xotirada. */
export async function botUsername(): Promise<string | null> {
  if (botInfo && botInfo.expires > Date.now()) return botInfo.username;
  const me = await callTelegram<{ username?: string }>("getMe");
  if (!me.ok || !me.result.username) return null;
  botInfo = { username: me.result.username, expires: Date.now() + 3_600_000 };
  return botInfo.username;
}
