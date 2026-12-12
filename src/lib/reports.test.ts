import { describe, expect, it } from "vitest";
import { formatCount, niceTicks } from "@/components/reports/chart-format";
import { auditActionLabel, auditActorLabel, auditChanges, formatAuditChange } from "@/lib/audit-format";
import { parseAuditFilters, parseReportFilters, tashkentDayStart } from "@/lib/data/report-filters";
import { parseExtensions, settingsSchema } from "@/lib/validation/settings";

describe("grafik shkalasi", () => {
  it("0 dan boshlanadigan chiroyli qadamlar", () => {
    expect(niceTicks(0)).toEqual([0, 1]);
    expect(niceTicks(1)).toEqual([0, 1]);
    expect(niceTicks(7)).toEqual([0, 2, 4, 6, 8]);
    expect(niceTicks(10)).toEqual([0, 5, 10]);
    expect(niceTicks(123)).toEqual([0, 50, 100, 150]);
    expect(niceTicks(4000)).toEqual([0, 1000, 2000, 3000, 4000]);
  });

  it("sonlar guruhlab yoziladi (Intl'siz)", () => {
    expect(formatCount(0, ",")).toBe("0");
    expect(formatCount(999, ",")).toBe("999");
    expect(formatCount(1234567, ",")).toBe("1,234,567");
    expect(formatCount(1234, " ")).toBe("1 234");
    expect(formatCount(-12345, ",")).toBe("-12,345");
  });
});

describe("audit yozuvlari", () => {
  it("amal nomi (nomaʼlum amal — oʻzicha)", () => {
    expect(auditActionLabel("profiles.update")).toBe("Foydalanuvchi oʻzgartirildi");
    expect(auditActionLabel("auth.password_reset")).toBe("Parol tiklandi");
    expect(auditActionLabel("something.odd")).toBe("something.odd");
  });

  it("UPDATE: faqat maʼnoli maydonlar, qiymatlar oʻqiladigan koʻrinishda", () => {
    const changes = auditChanges("profiles.update", {
      status: { old: "active", new: "blocked" },
      must_change_password: { old: false, new: true },
      updated_at: { old: "2026-01-01", new: "2026-01-02" },
      organization_id: { old: null, new: "00000000-0000-0000-0000-000000000000" },
    });
    expect(changes.map(formatAuditChange)).toEqual([
      "Holat: Faol → Bloklangan",
      "Parolni almashtirish talabi: yoʻq → ha",
    ]);
  });

  it("login almashuvi va INSERT", () => {
    expect(auditChanges("auth.username_changed", { from: "ali", to: "ali.v" }).map(formatAuditChange)).toEqual([
      "Login: ali → ali.v",
    ]);
    expect(auditChanges("profiles.insert", { status: "active" })).toEqual([]);
  });

  it("uzun qiymat qisqartiriladi, kim bajargani", () => {
    const [change] = auditChanges("grades.update", { feedback: { old: null, new: "x".repeat(200) } });
    expect(change.from).toBeNull();
    expect(change.to?.length).toBeLessThanOrEqual(80);
    expect(auditActorLabel({ actorName: "Ali Valiyev", actorUsername: "ali" })).toBe("Ali Valiyev (@ali)");
    expect(auditActorLabel({ actorName: null, actorUsername: null })).toBe("Tizim");
  });
});

describe("hisobot va audit filtrlari", () => {
  it("davr faqat ruxsat etilgan qiymatlardan", () => {
    expect(parseReportFilters({ period: "90" }).period).toBe(90);
    expect(parseReportFilters({ period: "45" }).period).toBe(30);
    expect(parseReportFilters({ group: "not-a-uuid", q: "  Ali  " })).toMatchObject({ group: "", q: "Ali" });
  });

  it("audit: toifa, sana va sahifa tekshiriladi", () => {
    const f = parseAuditFilters({ category: "grades", from: "2026-12-01", to: "2026-13-45", page: "3" });
    expect(f).toMatchObject({ category: "grades", from: "2026-12-01", to: "", page: 3 });
    expect(parseAuditFilters({ category: "hack" }).category).toBe("all");
    expect(tashkentDayStart("2026-12-08")).toBe("2026-12-08T00:00:00+05:00");
  });
});

describe("platforma sozlamalari", () => {
  const valid = {
    platformName: "  Nukus   IT  ",
    maxUploadMb: "50",
    maxVideoMb: "500",
    allowedExtensions: " .PDF, docx  py,pdf;zip ",
    videoCompletePercent: "90",
    loginMaxFailures: "5",
    loginLockMinutes: "15",
    loginIpMaxFailures: "50",
    attendanceEditDays: "3",
  };

  it("fayl turlari normallashtiriladi", () => {
    expect(parseExtensions(" .PDF, docx  py,pdf;zip ")).toEqual(["pdf", "docx", "py", "zip"]);
    expect(parseExtensions("  ")).toEqual([]);
  });

  it("toʻgʻri qiymatlar qabul qilinadi", () => {
    const parsed = settingsSchema.parse(valid);
    expect(parsed).toMatchObject({
      platformName: "Nukus IT",
      maxUploadMb: 50,
      allowedExtensions: ["pdf", "docx", "py", "zip"],
      videoCompletePercent: 90,
      attendanceEditDays: 3,
    });
    expect(settingsSchema.parse({ ...valid, attendanceEditDays: "0" }).attendanceEditDays).toBe(0);
  });

  it("chegaradan tashqari va notoʻgʻri qiymatlar rad etiladi", () => {
    const result = settingsSchema.safeParse({
      ...valid,
      platformName: " ",
      maxUploadMb: "0",
      videoCompletePercent: "49",
      loginMaxFailures: "2.5",
      allowedExtensions: "pdf, exe!",
      attendanceEditDays: "31",
    });
    expect(result.success).toBe(false);
    const fields = new Set(result.error?.issues.map((issue) => String(issue.path[0])));
    expect(fields).toEqual(
      new Set([
        "platformName",
        "maxUploadMb",
        "videoCompletePercent",
        "loginMaxFailures",
        "allowedExtensions",
        "attendanceEditDays",
      ]),
    );
  });
});
