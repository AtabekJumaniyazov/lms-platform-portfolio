import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";
import { en } from "./en";
import { ru } from "./ru";
import { uz, type Messages } from "./uz";

export const locales = ["uz", "ru", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "uz";

/** Tanlangan til saqlanadigan cookie. Brauzer ham oʻqiydi, shuning uchun httpOnly emas. */
export const LOCALE_COOKIE = "lms_locale";

/** Til nomi — har biri oʻz tilida (til almashtirgich uchun). */
export const localeNames: Record<Locale, string> = { uz: "Oʻzbekcha", ru: "Русский", en: "English" };

/** Sana, son va koʻplik shakllari uchun Intl lokali. */
const intlLocales: Record<Locale, string> = { uz: "uz-UZ", ru: "ru-RU", en: "en-GB" };

const dictionaries: Record<Locale, Messages> = { uz, ru, en };

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------
// Joriy tilni aniqlash
// ---------------------------------------------------------------------
let browserLocale: Locale | null = null;

/** Brauzerda: cookie bir marta oʻqiladi (til almashtirilganda sahifa qayta yuklanadi). */
function browserCookieLocale(): Locale {
  if (browserLocale === null) {
    const match = new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE}=([a-z]{2})(?:;|$)`).exec(document.cookie);
    browserLocale = isLocale(match?.[1]) ? match[1] : defaultLocale;
  }
  return browserLocale;
}

type CookieReader = { get(name: string): { value: string } | undefined };
const requestLocales = new WeakMap<object, Locale>();

/**
 * Serverda: joriy soʻrov cookie'si. Next.js soʻrov konteksti (RSC, klient komponentlarining
 * SSR'i, server action, route handler) AsyncLocalStorage orqali sinxron oʻqiladi — `cookies()`
 * ham aynan shu omborga tayanadi. Build paytidagi prerender va modul yuklanishida soʻrov
 * yoʻq — standart til. Matnli qismlar shu sababli soʻrov vaqtida chiziladi.
 */
function serverRequestLocale(): Locale {
  const store = workUnitAsyncStorage.getStore() as object | undefined;
  if (!store) return defaultLocale;
  const cached = requestLocales.get(store);
  if (cached) return cached;
  let locale: Locale = defaultLocale;
  if ("cookies" in store) {
    try {
      const value = (store.cookies as CookieReader | undefined)?.get(LOCALE_COOKIE)?.value;
      if (isLocale(value)) locale = value;
    } catch {
      // cookie'larni oʻqib boʻlmaydigan kontekst — standart til
    }
  }
  requestLocales.set(store, locale);
  return locale;
}

/** Joriy til: brauzerda — cookie, serverda — joriy soʻrov cookie'si. */
export function getLocale(): Locale {
  return typeof window === "undefined" ? serverRequestLocale() : browserCookieLocale();
}

export function getMessages(locale: Locale = getLocale()): Messages {
  return dictionaries[locale];
}

/** Joriy til uchun Intl lokali (masalan "ru-RU"). */
export function getIntlLocale(locale: Locale = getLocale()): string {
  return intlLocales[locale];
}

// ---------------------------------------------------------------------
// `m` — joriy til matnlari
// ---------------------------------------------------------------------
type Branch = Record<string, unknown>;

function isBranch(value: unknown): value is Branch {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function lookup(dictionary: Messages, path: readonly string[]): unknown {
  let node: unknown = dictionary;
  for (const key of path) {
    if (!isBranch(node)) return undefined;
    node = node[key];
  }
  return node;
}

/** Tarjimada kalit boʻlmasa — oʻzbekcha matn (TypeScript buni oldindan tekshiradi). */
function resolve(path: readonly string[], getCurrent: () => Messages): unknown {
  const value = lookup(getCurrent(), path);
  return value === undefined ? lookup(uz, path) : value;
}

/**
 * Lug'at boʻlimi uchun "dangasa" Proxy: qiymat murojaat paytida joriy tildan olinadi.
 * Shuning uchun `const a = m.assignments` modul darajasida yozilishi mumkin, lekin
 * matnning oʻzini (masalan `a.title`) modul darajasida oʻqish mumkin emas — u build
 * vaqtida standart tilda qotib qoladi.
 */
export function createMessages(getCurrent: () => Messages): Messages {
  const cache = new Map<string, Branch>();

  function branch(path: readonly string[]): Branch {
    const key = path.join("\u0000");
    const existing = cache.get(key);
    if (existing) return existing;
    const proxy = new Proxy<Branch>(
      {},
      {
        get(target, prop, receiver) {
          if (typeof prop !== "string") return Reflect.get(target, prop, receiver);
          const value = resolve([...path, prop], getCurrent);
          if (value === undefined) return Reflect.get(target, prop, receiver);
          return isBranch(value) ? branch([...path, prop]) : value;
        },
        has(_target, prop) {
          const node = resolve(path, getCurrent);
          return typeof prop === "string" && isBranch(node) && prop in node;
        },
        ownKeys() {
          const node = resolve(path, getCurrent);
          return isBranch(node) ? Reflect.ownKeys(node) : [];
        },
        getOwnPropertyDescriptor(_target, prop) {
          if (typeof prop !== "string") return undefined;
          const node = resolve(path, getCurrent);
          if (!isBranch(node) || !(prop in node)) return undefined;
          const value = node[prop];
          return {
            configurable: true,
            enumerable: true,
            writable: false,
            value: isBranch(value) ? branch([...path, prop]) : value,
          };
        },
        set: () => false,
        defineProperty: () => false,
        deleteProperty: () => false,
      },
    );
    cache.set(key, proxy);
    return proxy;
  }

  return branch([]) as unknown as Messages;
}

/** Joriy til matnlari. Har bir murojaat oʻsha paytdagi tilni oladi (soʻrov yoki brauzer). */
export const m: Messages = createMessages(() => getMessages());

export type { Messages };
