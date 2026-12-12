import "server-only";
import { headers } from "next/headers";

/** Webhook manzili: Vercel'dagi asosiy domen, boʻlmasa — joriy soʻrov hosti. */
export async function webhookUrl(): Promise<string> {
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (production) return `https://${production}/api/telegram/webhook`;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}/api/telegram/webhook`;
}
