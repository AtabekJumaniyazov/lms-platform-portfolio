import { describe, expect, it } from "vitest";
import { decideRoute, safeNextPath, type SessionHints } from "./routing";

const as = (role: SessionHints["role"], mustChangePassword: boolean | null = false): SessionHints => ({
  role,
  mustChangePassword,
});

describe("decideRoute — mehmon (kirmagan)", () => {
  it("login va inactive sahifalari ochiq", () => {
    expect(decideRoute("/login", "", null)).toEqual({ type: "next" });
    expect(decideRoute("/inactive", "?reason=blocked", null)).toEqual({ type: "next" });
  });
  it("bosh sahifa -> /login", () => {
    expect(decideRoute("/", "", null)).toEqual({ type: "redirect", to: "/login" });
  });
  it("yopiq sahifa -> /login?next=...", () => {
    expect(decideRoute("/admin/users", "?q=ali", null)).toEqual({
      type: "redirect",
      to: "/login?next=%2Fadmin%2Fusers%3Fq%3Dali",
    });
  });
  it("Next.js ichki _rsc parametri qaytish manziliga qoʻshilmaydi", () => {
    expect(decideRoute("/teacher", "?_rsc=abc123", null)).toEqual({ type: "redirect", to: "/login?next=%2Fteacher" });
  });
  it("change-password ham kirishni talab qiladi", () => {
    expect(decideRoute("/change-password", "", null).type).toBe("redirect");
  });
});

describe("decideRoute — kirgan foydalanuvchi", () => {
  it("parolni almashtirish majburiy boʻlsa — faqat /change-password", () => {
    expect(decideRoute("/student", "", as("student", true))).toEqual({ type: "redirect", to: "/change-password" });
    expect(decideRoute("/profile", "", as("admin", true))).toEqual({ type: "redirect", to: "/change-password" });
    expect(decideRoute("/change-password", "", as("student", true))).toEqual({ type: "next" });
    expect(decideRoute("/auth/signout", "", as("student", true))).toEqual({ type: "next" });
  });
  it("login va bosh sahifa -> rol sahifasi", () => {
    expect(decideRoute("/login", "", as("teacher"))).toEqual({ type: "redirect", to: "/teacher" });
    expect(decideRoute("/", "", as("super_admin"))).toEqual({ type: "redirect", to: "/platform" });
  });
  it("boshqa rol boʻlimiga kirib boʻlmaydi", () => {
    expect(decideRoute("/admin", "", as("student"))).toEqual({ type: "redirect", to: "/student" });
    expect(decideRoute("/platform/settings", "", as("admin"))).toEqual({ type: "redirect", to: "/admin" });
    expect(decideRoute("/teacher/gradebook", "", as("teacher"))).toEqual({ type: "next" });
  });
  it("prefiks oʻxshashligi aldamaydi (/administrator != /admin)", () => {
    expect(decideRoute("/administrator", "", as("student"))).toEqual({ type: "next" });
  });
  it("umumiy sahifalar barcha rollarga ochiq", () => {
    expect(decideRoute("/profile", "", as("student"))).toEqual({ type: "next" });
  });
  it("rol nomaʼlum (hook yoqilmagan) — server tekshiradi", () => {
    expect(decideRoute("/", "", as(null, null))).toEqual({ type: "next" });
    expect(decideRoute("/login", "", as(null, null))).toEqual({ type: "redirect", to: "/" });
    expect(decideRoute("/admin", "", as(null, null))).toEqual({ type: "next" });
  });
});

describe("safeNextPath", () => {
  it("nisbiy yoʻllarni qabul qiladi", () => {
    expect(safeNextPath("/admin/users?q=1")).toBe("/admin/users?q=1");
  });
  it("tashqi va xavfli manzillarni rad etadi", () => {
    for (const bad of ["https://evil.uz", "//evil.uz", "/\\evil.uz", "javascript:alert(1)", "", "/login", "/auth/signout"]) {
      expect(safeNextPath(bad)).toBeNull();
    }
    expect(safeNextPath(undefined)).toBeNull();
    expect(safeNextPath(42)).toBeNull();
  });
});
