import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { getIntlLocale } from "@/i18n";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** "Aziz Karimov" -> "AK" */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts;
  return letters.map((p) => p.charAt(0).toLocaleUpperCase("uz")).join("") || "?";
}

/**
 * Shablondagi {name} oʻrinlarini qiymatlar bilan almashtiradi. Koʻplik shakllari ICU uslubida:
 * "{count, plural, one {# lesson} other {# lessons}}" — joriy til qoidalari (Intl.PluralRules)
 * boʻyicha tanlanadi, "#" oʻrniga son qoʻyiladi; "=0 {...}" — aniq qiymat varianti.
 */
export function format(
  template: string,
  values: Record<string, string | number>,
  intlLocale: string = getIntlLocale(),
): string {
  let out = "";
  let i = 0;
  while (i < template.length) {
    const start = template.indexOf("{", i);
    if (start < 0) {
      out += template.slice(i);
      break;
    }
    out += template.slice(i, start);
    const end = matchingBrace(template, start);
    if (end < 0) {
      out += template.slice(start);
      break;
    }
    out += expand(template.slice(start + 1, end), template.slice(start, end + 1), values, intlLocale);
    i = end + 1;
  }
  return out;
}

function matchingBrace(text: string, start: number): number {
  let depth = 0;
  for (let j = start; j < text.length; j++) {
    if (text[j] === "{") depth++;
    else if (text[j] === "}" && --depth === 0) return j;
  }
  return -1;
}

const pluralRules = new Map<string, Intl.PluralRules>();

function expand(body: string, raw: string, values: Record<string, string | number>, intlLocale: string): string {
  const plural = /^\s*(\w+)\s*,\s*plural\s*,([\s\S]*)$/.exec(body);
  if (!plural) {
    const key = body.trim();
    return /^\w+$/.test(key) && key in values ? String(values[key]) : raw;
  }
  const [, key, rest] = plural;
  if (!(key in values)) return raw;
  const count = Number(values[key]);
  const options = pluralOptions(rest);
  let rules = pluralRules.get(intlLocale);
  if (!rules) {
    rules = new Intl.PluralRules(intlLocale);
    pluralRules.set(intlLocale, rules);
  }
  const chosen = options.get(`=${count}`) ?? options.get(rules.select(count)) ?? options.get("other") ?? "";
  return format(chosen.replace(/#/g, String(values[key])), values, intlLocale);
}

function pluralOptions(text: string): Map<string, string> {
  const options = new Map<string, string>();
  let i = 0;
  while (i < text.length) {
    while (i < text.length && /\s/.test(text[i])) i++;
    let selector = "";
    while (i < text.length && !/[\s{]/.test(text[i])) selector += text[i++];
    while (i < text.length && /\s/.test(text[i])) i++;
    if (text[i] !== "{") break;
    const end = matchingBrace(text, i);
    if (end < 0) break;
    options.set(selector, text.slice(i + 1, end));
    i = end + 1;
  }
  return options;
}
