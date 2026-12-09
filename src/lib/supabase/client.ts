import { createBrowserClient } from "@supabase/ssr";
import { getPublicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/** Brauzer uchun klient (keyingi bosqichlarda: fayl yuklash, video progress). */
export function createClient() {
  const { url, key } = getPublicEnv();
  return createBrowserClient<Database>(url, key);
}
