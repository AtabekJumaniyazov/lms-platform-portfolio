// Ism-familiyadan login taklif qilish (mijoz va serverda ishlaydi).
// "Valiyev Ali" -> "valiyev.ali", "Вали Алиев" -> "vali.aliyev", "Oʻgʻiloy" -> "ogiloy".

import { USERNAME_PATTERN } from "@/lib/auth/username";

const MAX_LENGTH = 32;

const CYRILLIC: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", ё: "yo", ж: "j", з: "z", и: "i", й: "y",
  к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u",
  ф: "f", х: "x", ц: "ts", ч: "ch", ш: "sh", щ: "sh", ъ: "", ы: "i", ь: "", э: "e",
  ю: "yu", я: "ya", ў: "o", қ: "q", ғ: "g", ҳ: "h",
};
const CYRILLIC_VOWELS = new Set("аеёиоуыэюяў");

// Lotin yozuvidagi tutuq belgisi va oʻ/gʻ belgilari loginda tushirib qoldiriladi
const APOSTROPHES = /['ʻʼ‘’`´ʹ]/g;
const SPECIAL_LATIN: Record<string, string> = { ş: "sh", ç: "ch", ğ: "g", ı: "i", ß: "ss", æ: "ae", ø: "o" };

/** Matnni ASCII lotin harflariga o'giradi (kichik harflarda). */
export function transliterate(text: string): string {
  const lower = text.toLowerCase();
  let out = "";
  for (let i = 0; i < lower.length; i++) {
    const ch = lower[i];
    if (ch === "е") {
      // So'z boshida va unlidan keyin "ye": Ergash -> Эргаш, lekin Евгений -> yevgeniy
      const prev = i > 0 ? lower[i - 1] : "";
      out += prev === "" || !/\p{L}/u.test(prev) || CYRILLIC_VOWELS.has(prev) || prev === "ъ" || prev === "ь" ? "ye" : "e";
    } else if (ch in CYRILLIC) {
      out += CYRILLIC[ch];
    } else if (ch in SPECIAL_LATIN) {
      out += SPECIAL_LATIN[ch];
    } else {
      out += ch;
    }
  }
  return out
    .replace(APOSTROPHES, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

function trimSeparators(value: string): string {
  return value.replace(/^[._-]+|[._-]+$/g, "");
}

/**
 * Ism-familiyadan login asosi: birinchi ikki so'z nuqta bilan.
 * Natija bo'sh bo'lishi mumkin (masalan, faqat belgilar kiritilgan bo'lsa).
 */
export function suggestUsername(fullName: string): string {
  const words = transliterate(fullName)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  let base = words.slice(0, 2).join(".");
  base = trimSeparators(base.slice(0, MAX_LENGTH - 4));
  if (!base) return "";
  if (base.length < 3) base = `${base}01`;
  return USERNAME_PATTERN.test(base) ? base : "";
}

/** Markaz nomidan qisqa kod: "Nukus IT markazi" -> "nukus-it-markazi" (2–20 belgi). */
export function suggestOrgCode(name: string): string {
  const code = transliterate(name)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join("-")
    .slice(0, 20)
    .replace(/-+$/g, "");
  return code.length >= 2 ? code : "";
}

/** base band bo'lsa: base2, base3, ... (raqam bilan tugasa: base.2). */
export function nextAvailableUsername(base: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  const separator = /\d$/.test(base) ? "." : "";
  for (let n = 2; n < 10_000; n++) {
    const suffix = `${separator}${n}`;
    const candidate = `${trimSeparators(base.slice(0, MAX_LENGTH - suffix.length))}${suffix}`;
    if (!used.has(candidate)) return candidate;
  }
  throw new Error("Bo'sh login topilmadi");
}
