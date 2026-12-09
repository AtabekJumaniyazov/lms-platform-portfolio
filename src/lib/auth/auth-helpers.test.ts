import { describe, expect, it } from "vitest";
import { m } from "@/i18n";
import { changePasswordSchema, fieldErrors, newPasswordSchema } from "@/lib/validation/auth";
import { configErrorMessage, extractLmsCode, signInErrorMessage } from "./errors";
import { canAccessPath, homeForRole, isRole, requiredRolesForPath } from "./roles";
import { isValidUsername, normalizeUsername, usernameToEmail } from "./username";

describe("username", () => {
  it("normallashtiradi va email yasaydi", () => {
    expect(normalizeUsername("  Ali.Valiyev ")).toBe("ali.valiyev");
    expect(usernameToEmail("ali.valiyev")).toBe("ali.valiyev@lms.local");
  });
  it("bazadagi format bilan bir xil tekshiradi", () => {
    for (const ok of ["ali", "ali.valiyev", "demo.oquvchi1", "a-b_c", "user123"]) expect(isValidUsername(ok)).toBe(true);
    for (const bad of ["al", "ali..vali", ".ali", "ali.", "Ali", "ali vali", "ali@x", "a".repeat(33)]) {
      expect(isValidUsername(bad)).toBe(false);
    }
  });
});

describe("roles", () => {
  it("rol boʻlimlari", () => {
    expect(homeForRole("admin")).toBe("/admin");
    expect(requiredRolesForPath("/profile")).toBeNull();
    expect(canAccessPath("teacher", "/teacher/courses")).toBe(true);
    expect(canAccessPath("teacher", "/student")).toBe(false);
    expect(isRole("student")).toBe(true);
    expect(isRole("root")).toBe(false);
  });
});

describe("parol siyosati", () => {
  it("kuchsiz parollarni rad etadi", () => {
    expect(newPasswordSchema.safeParse("abc12").success).toBe(false);
    expect(newPasswordSchema.safeParse("abcdefgh").success).toBe(false);
    expect(newPasswordSchema.safeParse("12345678").success).toBe(false);
    expect(newPasswordSchema.safeParse("a1".repeat(37)).success).toBe(false);
    expect(newPasswordSchema.safeParse("Qalampir2026").success).toBe(true);
    expect(newPasswordSchema.safeParse("oʻzbek2026").success).toBe(true);
  });
  it("majburiy almashtirishda joriy parol soʻralmaydi", () => {
    const schema = changePasswordSchema({ username: "ali", requireCurrent: false });
    expect(schema.safeParse({ newPassword: "Yangi2026", confirmPassword: "Yangi2026" }).success).toBe(true);
  });
  it("mos kelmaslik, login bilan bir xillik va joriy parol talabi", () => {
    const schema = changePasswordSchema({ username: "ali.vali1", requireCurrent: true });
    const result = schema.safeParse({ newPassword: "Ali.Vali1", confirmPassword: "boshqa123" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = fieldErrors(result.error);
      expect(errors.currentPassword).toBe(m.auth.passwordErrors.currentRequired);
      expect(errors.confirmPassword).toBe(m.auth.passwordErrors.mismatch);
      expect(errors.newPassword).toBe(m.auth.passwordErrors.sameAsUsername);
    }
    const same = schema.safeParse({ currentPassword: "Eski2026x", newPassword: "Eski2026x", confirmPassword: "Eski2026x" });
    expect(same.success).toBe(false);
  });
});

describe("xatolar", () => {
  it("LMS kodini ajratadi", () => {
    expect(extractLmsCode('{"code":403,"msg":"LMS:account_blocked"}')).toBe("account_blocked");
    expect(extractLmsCode("oddiy xato")).toBeNull();
  });
  it("kirish xatolarini tushunarli matnga aylantiradi", () => {
    const e = m.auth.errors;
    expect(signInErrorMessage({ message: "LMS:account_blocked", status: 403 })).toBe(e.accountBlocked);
    expect(signInErrorMessage({ message: "Hook error: LMS:organization_suspended" })).toBe(e.organizationSuspended);
    expect(signInErrorMessage({ message: "Invalid login credentials", status: 400, code: "invalid_credentials" })).toBe(
      e.invalidCredentials,
    );
    expect(signInErrorMessage({ message: "too many", status: 429 })).toBe(e.rateLimited);
    expect(signInErrorMessage({ message: "boom", status: 500 })).toBe(e.unknown);
  });
  it("server kaliti yo'q va noto'g'ri holatlarini farqlaydi", () => {
    expect(configErrorMessage("SUPABASE_SECRET_KEY", "missing")).toContain("sozlanmagan");
    expect(configErrorMessage("SUPABASE_SECRET_KEY", "invalid")).toContain("kaliti notoʻgʻri");
    expect(configErrorMessage("SUPABASE_SECRET_KEY", "invalid")).toContain("SUPABASE_SECRET_KEY");
  });
});
