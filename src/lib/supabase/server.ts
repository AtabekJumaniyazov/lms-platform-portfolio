import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { getPublicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Server Component, Server Action va Route Handler uchun Supabase klienti.
 * Foydalanuvchi sessiyasi bilan ishlaydi — barcha so'rovlar RLS orqali o'tadi.
 */
export async function createClient() {
  // Supabase token muddatini tekshirishda soatni o'qiydi (Date.now). io() bu kodni
  // prerender va prefetch'dan chiqaradi: u faqat haqiqiy so'rovda bajariladi.
  await io();
  const { url, key } = getPublicEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Component ichida cookie yozib bo'lmaydi — sessiyani proxy yangilaydi.
        }
      },
    },
  });
}
