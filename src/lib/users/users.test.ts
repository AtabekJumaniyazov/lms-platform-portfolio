import { describe, expect, it } from "vitest";
import { isValidUsername } from "@/lib/auth/username";
import { dbErrorMessage, isEmailTakenError, violatedConstraint } from "@/lib/db-errors";
import { createUserSchema, groupSchema, orgSchema, parseBulkNames, updateUserSchema } from "@/lib/validation/users";
import { m } from "@/i18n";
import { generateTempPassword } from "./password";
import { nextAvailableUsername, suggestOrgCode, suggestUsername, transliterate } from "./username-suggest";

describe("login taklifi", () => {
  it("lotin, kirill va tutuq belgilarini ASCII'ga oʻgiradi", () => {
    expect(transliterate("Oʻgʻiloy Gʻaniyeva")).toBe("ogiloy ganiyeva");
    expect(transliterate("O'tkir G‘ulomov")).toBe("otkir gulomov");
    expect(transliterate("Шерзод Қодиров")).toBe("sherzod qodirov");
    expect(transliterate("Евгений Ёқубов")).toBe("yevgeniy yoqubov");
    expect(transliterate("Алиев Ўткир Ҳамидович")).toBe("aliyev otkir hamidovich");
    expect(transliterate("Şükrü Çelik")).toBe("shukru chelik");
  });

  it("birinchi ikki soʻzdan login tuzadi", () => {
    expect(suggestUsername("Valiyev Ali Akramovich")).toBe("valiyev.ali");
    expect(suggestUsername("  Aziza  ")).toBe("aziza");
    expect(suggestUsername("Вали Алиев")).toBe("vali.aliyev");
    expect(suggestUsername("Li")).toBe("li01");
    expect(suggestUsername("!!!")).toBe("");
    const long = suggestUsername("Abdurahmonbekovich-Qudratillayevich Muhammadaminxoja");
    expect(isValidUsername(long)).toBe(true);
    expect(long.length).toBeLessThanOrEqual(28);
  });

  it("band boʻlsa raqam qoʻshadi", () => {
    expect(nextAvailableUsername("ali.valiyev", [])).toBe("ali.valiyev");
    expect(nextAvailableUsername("ali.valiyev", ["ali.valiyev", "ali.valiyev2"])).toBe("ali.valiyev3");
    expect(nextAvailableUsername("oquvchi1", ["oquvchi1"])).toBe("oquvchi1.2");
    const base = "a".repeat(32);
    const next = nextAvailableUsername(base, [base]);
    expect(next.length).toBeLessThanOrEqual(32);
    expect(isValidUsername(next)).toBe(true);
  });

  it("markaz kodi", () => {
    expect(suggestOrgCode("Nukus IT markazi")).toBe("nukus-it-markazi");
    expect(suggestOrgCode("Xiva oʻquv markazi №2")).toBe("xiva-oquv-markazi-2");
    expect(orgSchema.safeParse({ name: "X Y", code: suggestOrgCode("Juda uzun nomli oʻquv markazi") }).success).toBe(true);
  });
});

describe("vaqtinchalik parol", () => {
  it("siyosatga mos va adashtiradigan belgilarsiz", () => {
    for (let i = 0; i < 200; i++) {
      const p = generateTempPassword();
      expect(p).toHaveLength(10);
      expect(p).toMatch(/[a-z]/);
      expect(p).toMatch(/[A-Z]/);
      expect(p).toMatch(/[2-9]/);
      expect(p).not.toMatch(/[0O1lIio]/);
    }
  });
  it("har safar boshqacha", () => {
    const set = new Set(Array.from({ length: 50 }, () => generateTempPassword()));
    expect(set.size).toBe(50);
  });
});

describe("baza xatolari", () => {
  it("LMS kodlari va cheklovlar", () => {
    expect(dbErrorMessage({ code: "42501", message: "LMS:cannot_manage_self" })).toBe(m.mutations.cannotManageSelf);
    expect(dbErrorMessage({ code: "P0001", message: "LMS:cross_org_link" })).toBe(m.mutations.crossOrg);
    const dup = { code: "23505", message: 'duplicate key value violates unique constraint "groups_org_name_key"' };
    expect(violatedConstraint(dup)).toBe("groups_org_name_key");
    expect(dbErrorMessage(dup)).toBe(m.mutations.groupNameTaken);
    expect(
      dbErrorMessage({
        code: "23503",
        message: 'update or delete on table "organizations" violates foreign key constraint "profiles_organization_id_fkey" on table "profiles"',
      }),
    ).toBe(m.mutations.orgHasUsers);
    expect(dbErrorMessage({ code: "XX000", message: "boshqa" })).toBe(m.mutations.unknown);
    expect(dbErrorMessage(null, "zaxira")).toBe("zaxira");
  });
  it("Auth: email band", () => {
    expect(isEmailTakenError({ code: "email_exists", status: 422 })).toBe(true);
    expect(isEmailTakenError({ message: "A user with this email address has already been registered" })).toBe(true);
    expect(isEmailTakenError({ code: "weak_password" })).toBe(false);
  });
});

describe("forma tekshiruvi", () => {
  it("foydalanuvchi yaratish", () => {
    const ok = createUserSchema.safeParse({
      fullName: "  Valiyev   Ali ",
      username: " Ali.Valiyev ",
      role: "student",
      organizationId: "a0000000-0000-4000-8000-000000000001",
      groupId: "",
    });
    expect(ok.success && ok.data).toMatchObject({ fullName: "Valiyev Ali", username: "ali.valiyev" });
    const bad = createUserSchema.safeParse({ fullName: "A", username: "a b", role: "super_admin", organizationId: "x" });
    expect(bad.success).toBe(false);
    expect(updateUserSchema.safeParse({ userId: "nope", fullName: "Ali Vali", username: "ali" }).success).toBe(false);
  });
  it("guruh va markaz", () => {
    expect(groupSchema.parse({ name: " Python-1 ", description: "  " })).toEqual({ name: "Python-1", description: null });
    expect(groupSchema.safeParse({ name: "P" }).success).toBe(false);
    expect(orgSchema.parse({ name: "Nukus markazi", code: " NUKUS " }).code).toBe("nukus");
    expect(orgSchema.safeParse({ name: "Nukus", code: "-nukus" }).success).toBe(false);
  });
  it("roʻyxat bilan qoʻshish", () => {
    expect(parseBulkNames("Valiyev\tAli\n\n  Karimova Aziza \r\n")).toEqual({
      names: ["Valiyev Ali", "Karimova Aziza"],
      errors: [],
    });
    expect(parseBulkNames("  \n ").errors).toEqual([m.validation.bulkEmpty]);
    expect(parseBulkNames("A\nAli Vali").errors[0]).toContain("1-qator");
    expect(parseBulkNames(Array.from({ length: 51 }, (_, i) => `Ism ${i}`).join("\n")).errors.length).toBe(1);
  });
});
