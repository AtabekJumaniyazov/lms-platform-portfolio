import { describe, expect, it } from "vitest";
import { dockForRole, navForRole, navGroups } from "@/components/app-shell/nav-config";
import type { Role } from "@/lib/auth/roles";
import { activeHref, isActivePath, normalizeSearch, pageWindow, searchItems } from "./nav";

const roles: Role[] = ["super_admin", "admin", "teacher", "student"];

describe("faol boʻlim", () => {
  it("boʻlim bosh sahifasi faqat aynan oʻzida faol", () => {
    expect(isActivePath("/admin", { href: "/admin" })).toBe(true);
    expect(isActivePath("/admin/users", { href: "/admin" })).toBe(false);
  });

  it("ichki sahifa va qoʻshimcha yoʻllar oʻz boʻlimini yoqadi", () => {
    const schedule = { href: "/teacher/schedule", also: ["/teacher/sessions"] };
    expect(isActivePath("/teacher/schedule/rooms", schedule)).toBe(true);
    expect(isActivePath("/teacher/sessions/42", schedule)).toBe(true);
    expect(isActivePath("/teacher/schedules", schedule)).toBe(false);
  });

  it.each(roles)("%s: har bir menyu havolasi faqat oʻzini yoqadi", (role) => {
    const items = navForRole(role);
    for (const item of items) expect(activeHref(items, item.href)).toBe(item.href);
    expect(activeHref(items, "/boshqa")).toBeNull();
  });
});

describe("menyu tuzilmasi", () => {
  it.each(roles)("%s: havolalar takrorlanmaydi, birinchi guruh sarlavhasiz", (role) => {
    const hrefs = navForRole(role).map((x) => x.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(navGroups(role)[0].label).toBeNull();
    expect(navGroups(role).slice(1).every((x) => x.label)).toBe(true);
  });

  it.each(roles)("%s: pastki menyuda aynan toʻrt boʻlim, hammasi asosiy menyuda bor", (role) => {
    const dock = dockForRole(role);
    expect(dock).toHaveLength(4);
    const hrefs = navForRole(role).map((x) => x.href);
    expect(dock.every((x) => hrefs.includes(x.href))).toBe(true);
    // Tor telefonda (360 px) beshta ustunga sigʻishi uchun
    expect(dock.every((x) => x.label.length <= 11)).toBe(true);
  });
});

describe("boʻlim qidirish", () => {
  const items = [
    { label: "Oʻquv markazlari" },
    { label: "Mening kurslarim", keywords: "Oʻqish" },
    { label: "Kurslar" },
    { label: "Toʻlovlar" },
  ];
  const labels = (query: string) => searchItems(items, query).map((x) => x.label);

  it("tutuq belgisi qanday yozilsa ham topadi", () => {
    for (const query of ["toʻlov", "to'lov", "to‘lov", "tolov", "TOLOV"]) expect(labels(query)).toEqual(["Toʻlovlar"]);
    expect(normalizeSearch("  Oʻquv   Markazi ")).toBe("oquv markazi");
  });

  it("nomi soʻrov bilan boshlangani birinchi turadi", () => {
    expect(labels("kurs")).toEqual(["Kurslar", "Mening kurslarim"]);
  });

  it("guruh nomi boʻyicha ham topadi; barcha soʻzlar mos kelishi shart", () => {
    expect(labels("oqish")).toEqual(["Mening kurslarim"]);
    expect(labels("kurs markaz")).toEqual([]);
    expect(labels("  ")).toHaveLength(4);
  });
});

describe("sahifa raqamlari", () => {
  it("chetlarda va oʻrtada", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(1, 3)).toEqual([1, 2, 3]);
    expect(pageWindow(1, 9)).toEqual([1, 2, "gap", 9]);
    expect(pageWindow(5, 9)).toEqual([1, "gap", 4, 5, 6, "gap", 9]);
    expect(pageWindow(9, 9)).toEqual([1, "gap", 8, 9]);
  });

  it("bitta raqam … ortiga yashirilmaydi", () => {
    expect(pageWindow(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});
