import type { Metadata } from "next";
import { connection } from "next/server";

/**
 * Sahifa metadata'si soʻrov vaqtida — foydalanuvchi tilida — hisoblanadi.
 * Modul darajasidagi `export const metadata` build paytida bir marta (standart tilda)
 * qotib qolardi. Foydalanish: `export const generateMetadata = localizedMetadata(() => ({ title: m.x.y }));`
 */
export function localizedMetadata(build: () => Metadata | Promise<Metadata>): () => Promise<Metadata> {
  return async () => {
    await connection();
    return build();
  };
}
