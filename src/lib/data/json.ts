import type { Json } from "@/types/database";

// RPC'lar qaytaradigan jsonb qiymatlarini xavfsiz oʻqish (kutilmagan tur kelsa — boʻsh qiymat).

export type Raw = Record<string, Json | undefined>;

export const num = (value: Json | undefined): number => (typeof value === "number" ? value : Number(value ?? 0) || 0);
export const str = (value: Json | undefined): string => (typeof value === "string" ? value : "");
export const optStr = (value: Json | undefined): string | null => (typeof value === "string" ? value : null);
export const optNum = (value: Json | undefined): number | null =>
  value === null || value === undefined ? null : Number.isFinite(Number(value)) ? Number(value) : null;
export const list = (value: Json | undefined): Raw[] => (Array.isArray(value) ? (value as Raw[]) : []);
export const obj = (value: Json | undefined): Raw =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {};
export const strings = (value: Json | undefined): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
