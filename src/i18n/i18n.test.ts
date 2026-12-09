import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";
import { describe, expect, it } from "vitest";
import { format } from "@/lib/utils";
import { en } from "./en";
import * as i18n from "./index";
import { ru } from "./ru";
import { uz } from "./uz";

// Server tilini aniqlash Next.js soʻrov kontekstidan (AsyncLocalStorage) oʻqiladi —
// global AsyncLocalStorage vitest.setup.ts da oʻrnatiladi.

type Tree = { [key: string]: Tree | string | string[] };

function leaves(tree: Tree, prefix = ""): Map<string, string | string[]> {
  const out = new Map<string, string | string[]>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string" || Array.isArray(value)) out.set(path, value);
    else for (const [p, v] of leaves(value, path)) out.set(p, v);
  }
  return out;
}

/** Shablondagi oʻrinbosarlar nomlari (koʻplik shakllari ichidagilari ham). */
function placeholders(template: string): string[] {
  const names = new Set<string>();
  let depth = 0;
  let start = -1;
  for (let i = 0; i < template.length; i++) {
    if (template[i] === "{") {
      if (depth === 0) start = i;
      depth++;
    } else if (template[i] === "}" && depth > 0 && --depth === 0) {
      const body = template.slice(start + 1, i);
      const plural = /^\s*(\w+)\s*,\s*plural\s*,([\s\S]*)$/.exec(body);
      if (plural) {
        names.add(plural[1]);
        // Variantlar ichidagi oddiy oʻrinbosarlar
        for (const match of plural[2].matchAll(/\{([^{}]*)\}/g)) {
          for (const inner of placeholders(match[1])) names.add(inner);
        }
      } else if (/^\w+$/.test(body.trim())) {
        names.add(body.trim());
      }
    }
  }
  return [...names].sort();
}

const base = leaves(uz as unknown as Tree);
const translations = { ru: leaves(ru as unknown as Tree), en: leaves(en as unknown as Tree) };

describe("lugʻatlar", () => {
  for (const [name, dict] of Object.entries(translations)) {
    it(`${name}: kalitlar uz bilan bir xil`, () => {
      expect([...dict.keys()].sort()).toEqual([...base.keys()].sort());
    });

    it(`${name}: oʻrinbosarlar uz bilan bir xil`, () => {
      const mismatches: string[] = [];
      for (const [path, value] of base) {
        const other = dict.get(path);
        if (typeof value !== "string" || typeof other !== "string") continue;
        if (placeholders(value).join(",") !== placeholders(other).join(",")) {
          mismatches.push(`${path}: [${placeholders(value)}] ≠ [${placeholders(other)}]`);
        }
      }
      expect(mismatches).toEqual([]);
    });

    it(`${name}: roʻyxatlar uzunligi bir xil`, () => {
      for (const [path, value] of base) {
        if (Array.isArray(value)) expect((dict.get(path) as string[]).length, path).toBe(value.length);
      }
    });

    it(`${name}: koʻplik shakllari toʻliq ochiladi`, () => {
      const intl = name === "ru" ? "ru-RU" : "en-GB";
      for (const [path, value] of dict) {
        if (typeof value !== "string" || !value.includes("plural")) continue;
        const names = placeholders(value);
        for (const n of [0, 1, 2, 5, 21, 1.5]) {
          const values = Object.fromEntries(names.map((key) => [key, n]));
          const out = format(value, values, intl);
          expect(out, `${path} (${n})`).not.toMatch(/[{}#]/);
        }
      }
    });
  }

  it("uz: bir xil matnli boʻsh qiymatlar yoʻq", () => {
    for (const [path, value] of base) {
      if (typeof value === "string") expect(value.trim(), path).not.toBe("");
    }
  });
});

describe("format — koʻplik shakllari", () => {
  const ruLessons = "{count, plural, one {# урок} few {# урока} many {# уроков} other {# урока}}";

  it("rus tili: one / few / many", () => {
    expect(format(ruLessons, { count: 1 }, "ru-RU")).toBe("1 урок");
    expect(format(ruLessons, { count: 3 }, "ru-RU")).toBe("3 урока");
    expect(format(ruLessons, { count: 5 }, "ru-RU")).toBe("5 уроков");
    expect(format(ruLessons, { count: 21 }, "ru-RU")).toBe("21 урок");
    expect(format(ruLessons, { count: 12 }, "ru-RU")).toBe("12 уроков");
  });

  it("ingliz tili va aniq qiymat (=0)", () => {
    const template = "{count, plural, =0 {no lessons} one {# lesson} other {# lessons}}";
    expect(format(template, { count: 0 }, "en-GB")).toBe("no lessons");
    expect(format(template, { count: 1 }, "en-GB")).toBe("1 lesson");
    expect(format(template, { count: 7 }, "en-GB")).toBe("7 lessons");
  });

  it("koʻplik ichida boshqa oʻrinbosarlar va oddiy oʻrinbosarlar", () => {
    expect(format("{n, plural, one {# ta {what}} other {# ta {what}}} · {x}", { n: 2, what: "dars", x: "ok" }, "uz-UZ")).toBe(
      "2 ta dars · ok",
    );
    expect(format("{missing} {name}", { name: "Ali" })).toBe("{missing} Ali");
  });
});

describe("m — joriy soʻrov tili", () => {
  const withLocale = <T,>(locale: string | undefined, fn: () => T): T =>
    workUnitAsyncStorage.run(
      { cookies: { get: (name: string) => (name === "lms_locale" && locale ? { value: locale } : undefined) } } as never,
      fn,
    );

  it("cookie boʻyicha til tanlanadi, notoʻgʻri qiymat — oʻzbekcha", () => {
    expect(withLocale("ru", () => i18n.m.common.save)).toBe("Сохранить");
    expect(withLocale("en", () => i18n.m.common.save)).toBe("Save");
    expect(withLocale("uz", () => i18n.m.common.save)).toBe("Saqlash");
    expect(withLocale("de", () => i18n.m.common.save)).toBe("Saqlash");
    expect(withLocale(undefined, () => i18n.getIntlLocale())).toBe("uz-UZ");
    // Soʻrovdan tashqarida (build, modul yuklanishi) — standart til
    expect(i18n.m.common.save).toBe("Saqlash");
  });

  it("modul darajasida olingan boʻlim ham har soʻrovda oʻz tilida", () => {
    const reports = i18n.m.reports;
    expect(withLocale("ru", () => reports.tabs.activity)).toBe("Активность");
    expect(withLocale("en", () => reports.tabs.activity)).toBe("Activity");
    expect(withLocale("ru", () => i18n.getIntlLocale())).toBe("ru-RU");
  });

  it("koʻplik shakli joriy tilda tanlanadi", () => {
    const text = withLocale("ru", () => format(i18n.m.groups.studentCount, { count: 3 }));
    expect(text).toBe("3 ученика");
    expect(withLocale("en", () => format(i18n.m.groups.studentCount, { count: 1 }))).toBe("1 student");
  });
});
