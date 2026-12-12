"use server";

import { revalidatePath } from "next/cache";
import { m } from "@/i18n";
import { homeForRole } from "@/lib/auth/roles";
import { requireRole, requireUser } from "@/lib/auth/session";
import { dbErrorMessage } from "@/lib/db-errors";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation/auth";
import { announcementSchema, mutedSchema } from "@/lib/validation/telegram";
import { idSchema } from "@/lib/validation/users";
import { botUsername, callTelegram } from "./api";
import { registerCommands } from "./bot";
import { telegramConfigured, webhookSecret } from "./config";
import { kickTelegram } from "./dispatch";
import { webhookUrl } from "./url";

// Telegram: ulanish havolasi, xabar turlari, uzish, eʼlonlar va bot sozlash.
// Ruxsatlarni baza tekshiradi (create_telegram_code, set_telegram_muted, send_announcement...).

export type ActionResult = { ok: true } | { ok: false; error: string };
export type LinkResult = { ok: true; url: string; parent: boolean } | { ok: false; error: string };
export type FormState = { ok?: boolean; error?: string; message?: string; fieldErrors?: Record<string, string> };

const mu = m.mutations;

function refreshProfile(role: Parameters<typeof homeForRole>[0]) {
  revalidatePath("/profile");
  revalidatePath(homeForRole(role), "layout");
}

/** Bir martalik ulanish havolasi: oʻzi uchun yoki oʻquvchining ota-onasi uchun. */
export async function createTelegramLinkAction(kind: "self" | "parent", studentId?: string): Promise<LinkResult> {
  await requireUser();
  if (kind !== "self" && kind !== "parent") return { ok: false, error: mu.invalidValue };
  if (studentId !== undefined && !idSchema.safeParse(studentId).success) return { ok: false, error: mu.invalidValue };
  if (!telegramConfigured()) return { ok: false, error: m.telegram.web.notConfigured };
  const bot = await botUsername();
  if (!bot) return { ok: false, error: m.telegram.web.botUnavailable };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_telegram_code", {
    p_kind: kind,
    p_student_id: studentId,
  });
  if (error) return { ok: false, error: dbErrorMessage(error) };
  return { ok: true, url: `https://t.me/${bot}?start=${data}`, parent: kind === "parent" };
}

export async function setTelegramMutedAction(linkId: string, muted: string[]): Promise<ActionResult> {
  const user = await requireUser();
  const id = idSchema.safeParse(linkId);
  const parsed = mutedSchema.safeParse(muted);
  if (!id.success || !parsed.success) return { ok: false, error: mu.invalidValue };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_telegram_muted", { p_link_id: id.data, p_muted: parsed.data });
  if (error) return { ok: false, error: dbErrorMessage(error) };
  refreshProfile(user.role);
  return { ok: true };
}

export async function deleteTelegramLinkAction(linkId: string): Promise<ActionResult> {
  const user = await requireUser();
  const id = idSchema.safeParse(linkId);
  if (!id.success) return { ok: false, error: mu.invalidValue };
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_telegram_link", { p_link_id: id.data });
  if (error) return { ok: false, error: dbErrorMessage(error) };
  refreshProfile(user.role);
  revalidatePath("/admin/telegram");
  return { ok: true };
}

export async function sendAnnouncementAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  const parsed = announcementSchema.safeParse({
    body: formData.get("body"),
    groupIds: formData.getAll("groupIds").map(String),
    audience: formData.getAll("audience").map(String),
    scope: formData.get("scope"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("send_announcement", {
    p_body: v.body,
    p_group_ids: v.scope === "groups" ? v.groupIds : [],
    p_audience: v.audience,
  });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/admin/telegram");
  kickTelegram();
  const recipients = Number((data as { recipients?: number } | null)?.recipients ?? 0);
  return { ok: true, message: String(recipients) };
}

/** Super admin: webhookni shu saytga ulash va bot buyruqlarini roʻyxatdan oʻtkazish. */
export async function setupTelegramWebhookAction(): Promise<ActionResult> {
  await requireRole("super_admin");
  const secret = webhookSecret();
  if (!secret) return { ok: false, error: m.telegram.web.notConfigured };
  const url = await webhookUrl();
  const result = await callTelegram("setWebhook", {
    url,
    secret_token: secret,
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: false,
    max_connections: 20,
  });
  if (!result.ok) return { ok: false, error: `${m.telegram.web.setupFailed}: ${result.description}` };
  await registerCommands();
  revalidatePath("/platform/settings");
  return { ok: true };
}
