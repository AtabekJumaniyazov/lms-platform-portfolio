import "server-only";
import { createClient } from "@supabase/supabase-js";
import { ConfigError, getPublicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Maxfiy kalitni o'qiydi. Nusxalashda qo'shilib qolgan bo'sh joy va qo'shtirnoqlar
 * olib tashlanadi. Yashirin ko'rinishdagi (••••) yoki bo'sh joyli qiymat — noto'g'ri.
 */
function readSecretKey(): string {
  const raw = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  const key = raw?.trim().replace(/^["']+|["']+$/g, "") ?? "";
  if (!key) throw new ConfigError("SUPABASE_SECRET_KEY", "missing");
  if (!/^[\x21-\x7e]+$/.test(key)) throw new ConfigError("SUPABASE_SECRET_KEY", "invalid");
  return key;
}

/**
 * Secret key bilan ishlaydigan klient — RLS'ni chetlab o'tadi.
 * FAQAT serverda va faqat quyidagilar uchun: login cheklovi, Auth Admin API
 * (foydalanuvchi yaratish, parol, ban). Ruxsat tekshiruvi avval foydalanuvchi
 * sessiyasi bilan bazada bajariladi.
 */
export function createAdminClient() {
  const { url } = getPublicEnv();
  return createClient<Database>(url, readSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** Supabase kalitni tanimadi (noto'g'ri, boshqa loyihaniki yoki to'liq nusxalanmagan). */
export function isInvalidKeyError(error: { message?: string } | null | undefined): boolean {
  return /invalid api key|bytestring/i.test(error?.message ?? "");
}

export type SecretKeyStatus = "ok" | "missing" | "invalid" | "error";

/** Tizim holati uchun: kalit bormi va Supabase uni qabul qiladimi. Kalitning o'zi qaytarilmaydi. */
export async function checkSecretKey(): Promise<SecretKeyStatus> {
  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch (error) {
    if (error instanceof ConfigError) return error.reason;
    throw error;
  }
  const { error } = await admin.rpc("login_guard", { p_username: "__health_check__", p_ip: null });
  if (!error) return "ok";
  return isInvalidKeyError(error) ? "invalid" : "error";
}

/** Sessiya saqlamaydigan oddiy klient — joriy parolni tekshirish uchun. */
export function createStatelessClient() {
  const { url, key } = getPublicEnv();
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
