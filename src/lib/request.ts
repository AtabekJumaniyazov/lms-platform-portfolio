import "server-only";
import { isIP } from "node:net";
import { headers } from "next/headers";
import { connection } from "next/server";

/**
 * Mijoz IP manzili. Vercel x-real-ip / x-forwarded-for sarlavhalarini oʻzi
 * qoʻyadi (mijoz yuborganini almashtiradi), shuning uchun ularga ishonish mumkin.
 */
export async function getClientIp(): Promise<string | null> {
  const h = await headers();
  const candidates = [h.get("x-real-ip"), h.get("x-forwarded-for")?.split(",")[0]];
  for (const raw of candidates) {
    const ip = raw?.trim();
    if (ip && isIP(ip)) return ip;
  }
  return null;
}

export async function getUserAgent(): Promise<string | null> {
  const ua = (await headers()).get("user-agent");
  return ua ? ua.slice(0, 500) : null;
}

/**
 * Soʻrov vaqti (ms). Server komponentlari har soʻrovda bir marta chiziladi: muddat holati
 * shu qiymat bilan hisoblanadi va mijoz komponentlariga prop sifatida uzatiladi —
 * hydration paytida server va brauzer bir xil vaqtni koʻradi.
 */
export async function requestTime(): Promise<number> {
  await connection(); // oldindan chizishda (prerender) emas, soʻrov kelganda hisoblanadi
  return Date.now();
}
