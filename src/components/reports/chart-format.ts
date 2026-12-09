import { getLocale } from "@/i18n";

// Grafik yorliqlari uchun sof funksiyalar (server va brauzerda bir xil natija beradi).

/** Butun sonlarni guruhlab yozish (Intl'siz — server va brauzerda bir xil natija). */
export function formatCount(value: number, separator = getLocale() === "en" ? "," : "\u00a0"): string {
  const sign = value < 0 ? "-" : "";
  const digits = String(Math.round(Math.abs(value)));
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

/** 0 dan boshlanadigan "chiroyli" shkala: 1, 2, 5 × 10ⁿ qadam, 3–5 ta chiziq. */
export function niceTicks(max: number): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, ([1, 2, 5, 10].find((s) => s * magnitude >= raw) ?? 10) * magnitude);
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let value = 0; value <= top + step / 2; value += step) ticks.push(Math.round(value));
  return ticks;
}
