import "server-only";
import { getMessages, isLocale, type Locale } from "@/i18n";
import { createAdminClient } from "@/lib/supabase/admin";
import { format } from "@/lib/utils";
import { callTelegram, sendMessage, type InlineButton } from "./api";
import { categoriesFor, escapeHtml, type TelegramCategory } from "./render";

// Bot buyruqlari: /start <kod> — ulanish, /settings — xabar turlari, /lang — til, /stop — uzish.
// Faqat shaxsiy chatlar. Barcha yozuvlar server kaliti bilan, chat_id boʻyicha cheklangan RPC'lar orqali.

type TgUser = { username?: string; first_name?: string; last_name?: string; language_code?: string };
type TgChat = { id: number; type: string };
export type TgUpdate = {
  message?: { chat: TgChat; from?: TgUser; text?: string };
  callback_query?: { id: string; data?: string; from?: TgUser; message?: { chat: TgChat; message_id: number } };
};

type ChatLink = { id: string; kind: "self" | "parent"; full_name: string; role: string; muted: string[] };
type ChatInfo = { locale: string; links: ChatLink[] };

function tgLocale(code: string | undefined): Locale {
  const short = (code ?? "").slice(0, 2).toLowerCase();
  return isLocale(short) ? short : "uz";
}

async function chatInfo(chatId: number): Promise<ChatInfo> {
  const { data, error } = await createAdminClient().rpc("telegram_chat", { p_chat_id: chatId });
  if (error) throw new Error(error.message);
  const raw = (data ?? {}) as Partial<ChatInfo>;
  return { locale: isLocale(raw.locale) ? raw.locale : "uz", links: Array.isArray(raw.links) ? raw.links : [] };
}

function settingsKeyboard(info: ChatInfo, locale: Locale): InlineButton[][] {
  const t = getMessages(locale).telegram;
  const rows: InlineButton[][] = [];
  for (const link of info.links) {
    const who = link.kind === "parent" ? `👤 ${link.full_name}` : link.full_name;
    for (const category of categoriesFor(link.role, link.kind)) {
      const on = !link.muted.includes(category);
      rows.push([{ text: `${on ? "✅" : "🔕"} ${who} — ${t.categories[category]}`, callback_data: `t:${link.id}:${category}` }]);
    }
  }
  return rows;
}

function settingsText(info: ChatInfo, locale: Locale): string {
  const t = getMessages(locale).telegram.bot;
  return info.links.length === 0 ? t.noLinks : `<b>${t.settingsTitle}</b>\n${t.settingsHint}`;
}

const LANG_BUTTONS: InlineButton[][] = [
  [
    { text: "Oʻzbekcha", callback_data: "l:uz" },
    { text: "Русский", callback_data: "l:ru" },
    { text: "English", callback_data: "l:en" },
  ],
];

async function handleStart(chatId: number, from: TgUser | undefined, payload: string): Promise<void> {
  const supabase = createAdminClient();
  if (!payload) {
    const info = await chatInfo(chatId);
    const locale = info.links.length > 0 ? (info.locale as Locale) : tgLocale(from?.language_code);
    const t = getMessages(locale).telegram.bot;
    await sendMessage(chatId, info.links.length > 0 ? `${t.welcomeBack}\n\n${t.help}` : `${t.welcome}\n\n${t.help}`);
    return;
  }
  const name = [from?.first_name, from?.last_name].filter(Boolean).join(" ").slice(0, 200) || null;
  const { data, error } = await supabase.rpc("telegram_redeem", {
    p_code: payload,
    p_chat_id: chatId,
    p_username: from?.username ?? "",
    p_name: name ?? "",
    p_language: tgLocale(from?.language_code),
  });
  if (error) throw new Error(error.message);
  const result = (data ?? {}) as { ok?: boolean; reason?: string; kind?: string; full_name?: string; locale?: string };
  const locale = isLocale(result.locale) ? result.locale : tgLocale(from?.language_code);
  const t = getMessages(locale).telegram.bot;
  if (!result.ok) {
    await sendMessage(chatId, result.reason === "inactive" ? t.inactive : result.reason === "invalid" ? t.invalid : t.expired);
    return;
  }
  const fullName = escapeHtml(result.full_name ?? "");
  await sendMessage(
    chatId,
    `${format(result.kind === "parent" ? t.linkedParent : t.linkedSelf, { name: fullName })}\n\n${t.afterLink}`,
  );
}

async function handleCommand(chatId: number, from: TgUser | undefined, text: string): Promise<void> {
  const [rawCommand, ...rest] = text.trim().split(/\s+/);
  const command = rawCommand.toLowerCase().replace(/@.*$/, "");
  const arg = rest.join(" ").trim();

  if (command === "/start") return handleStart(chatId, from, arg);

  const info = await chatInfo(chatId);
  const locale = info.links.length > 0 ? (info.locale as Locale) : tgLocale(from?.language_code);
  const t = getMessages(locale).telegram.bot;

  if (command === "/settings" || command === "/sozlamalar") {
    const keyboard = settingsKeyboard(info, locale);
    await sendMessage(chatId, settingsText(info, locale), keyboard.length > 0 ? keyboard : undefined);
    return;
  }
  if (command === "/lang" || command === "/til") {
    await sendMessage(chatId, t.langPick, LANG_BUTTONS);
    return;
  }
  if (command === "/stop") {
    const { data, error } = await createAdminClient().rpc("telegram_unlink_chat", { p_chat_id: chatId });
    if (error) throw new Error(error.message);
    await sendMessage(chatId, Number(data) > 0 ? format(t.stopped, { count: Number(data) }) : t.stopNone);
    return;
  }
  await sendMessage(chatId, t.help);
}

async function handleCallback(query: NonNullable<TgUpdate["callback_query"]>): Promise<void> {
  const chat = query.message?.chat;
  const data = query.data ?? "";
  if (!chat || chat.type !== "private") {
    await callTelegram("answerCallbackQuery", { callback_query_id: query.id });
    return;
  }
  const supabase = createAdminClient();

  const lang = /^l:(uz|ru|en)$/.exec(data);
  if (lang) {
    const locale = lang[1] as Locale;
    await supabase.rpc("telegram_set_language", { p_chat_id: chat.id, p_language: locale });
    const t = getMessages(locale).telegram.bot;
    await callTelegram("answerCallbackQuery", { callback_query_id: query.id, text: t.langChanged });
    await sendMessage(chat.id, t.langChangedNote);
    return;
  }

  const toggle = /^t:([0-9a-f-]{36}):([a-z]+)$/.exec(data);
  if (toggle) {
    const { data: enabled, error } = await supabase.rpc("telegram_toggle", {
      p_chat_id: chat.id,
      p_link_id: toggle[1],
      p_category: toggle[2] as TelegramCategory,
    });
    if (error) throw new Error(error.message);
    const info = await chatInfo(chat.id);
    const locale = info.locale as Locale;
    const t = getMessages(locale).telegram.bot;
    await callTelegram("answerCallbackQuery", {
      callback_query_id: query.id,
      text: enabled === null ? t.expiredButton : enabled ? t.turnedOn : t.turnedOff,
    });
    if (query.message) {
      await callTelegram("editMessageText", {
        chat_id: chat.id,
        message_id: query.message.message_id,
        text: settingsText(info, locale),
        parse_mode: "HTML",
        reply_markup: { inline_keyboard: settingsKeyboard(info, locale) },
      });
    }
    return;
  }
  await callTelegram("answerCallbackQuery", { callback_query_id: query.id });
}

export async function handleUpdate(update: TgUpdate): Promise<void> {
  if (update.callback_query) return handleCallback(update.callback_query);
  const message = update.message;
  if (!message || message.chat.type !== "private" || typeof message.text !== "string") return;
  await handleCommand(message.chat.id, message.from, message.text);
}

/** Bot menyusidagi buyruqlar (har til uchun). */
export async function registerCommands(): Promise<boolean> {
  const results = await Promise.all(
    (["uz", "ru", "en"] as const).map((locale) => {
      const c = getMessages(locale).telegram.commands;
      return callTelegram("setMyCommands", {
        commands: [
          { command: "settings", description: c.settings },
          { command: "lang", description: c.lang },
          { command: "stop", description: c.stop },
          { command: "start", description: c.start },
        ],
        ...(locale === "uz" ? {} : { language_code: locale }),
      });
    }),
  );
  return results.every((r) => r.ok);
}
