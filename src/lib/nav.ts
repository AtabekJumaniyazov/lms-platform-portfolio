// Navigatsiya mantiqi — sof funksiyalar: faol boʻlim, boʻlim qidirish, sahifa raqamlari.

export type NavPath = {
  href: string;
  /** Shu boʻlimga tegishli boshqa yoʻllar (masalan jadval uchun mashgʻulot sahifalari). */
  also?: readonly string[];
};

/** Boʻlim shu sahifada faolmi. Boʻlim bosh sahifasi (/admin) faqat aynan oʻzida faol boʻladi. */
export function isActivePath(pathname: string, { href, also = [] }: NavPath): boolean {
  if (href.split("/").length === 2) return pathname === href;
  return [href, ...also].some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/** Joriy sahifaga mos boʻlim (hech biri mos kelmasa — null). */
export function activeHref(items: readonly NavPath[], pathname: string): string | null {
  return items.find((item) => isActivePath(pathname, item))?.href ?? null;
}

/**
 * Qidiruv uchun matn: kichik harf, urgʻu belgilarisiz va tutuq belgisisiz — "oʻquv", "o'quv"
 * va "oquv" bir xil topiladi (telefonda ʻ belgisini yozish qiyin).
 */
export function normalizeSearch(text: string): string {
  return text
    .toLocaleLowerCase("uz")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[ʻʼ‘’'`´]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Soʻrovning har bir soʻzi uchragan bandlar; nomi shu soʻz bilan boshlanganlari birinchi. */
export function searchItems<T extends { label: string; keywords?: string }>(items: readonly T[], query: string): T[] {
  const words = normalizeSearch(query).split(" ").filter(Boolean);
  if (words.length === 0) return [...items];
  return items
    .flatMap((item, index) => {
      const label = normalizeSearch(item.label);
      const haystack = `${label} ${normalizeSearch(item.keywords ?? "")}`;
      if (!words.every((word) => haystack.includes(word))) return [];
      const rank = label.startsWith(words[0]) ? 0 : label.split(" ").some((part) => part.startsWith(words[0])) ? 1 : 2;
      return [{ item, index, rank }];
    })
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((x) => x.item);
}

/** Sahifa raqamlari: 1 … 4 [5] 6 … 12. Bitta raqam yashirinadigan joyda "…" oʻrniga raqamning oʻzi turadi. */
export function pageWindow(page: number, pages: number): (number | "gap")[] {
  const wanted = new Set([1, pages, page - 1, page, page + 1]);
  const shown = [...wanted].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return shown.flatMap((n, i): (number | "gap")[] => {
    const missing = i === 0 ? 0 : n - shown[i - 1] - 1;
    if (missing === 0) return [n];
    return missing === 1 ? [n - 1, n] : ["gap", n];
  });
}
