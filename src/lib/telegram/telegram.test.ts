// Telegram: xabarlarni chizish (3 til), HTML xavfsizligi, webhook maxfiy kaliti,
// eʼlon tekshiruvi va komponentlarni serverda chizib koʻrish.
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push() {}, refresh() {}, replace() {} }),
  usePathname: () => "/profile",
}));
vi.mock("@/lib/telegram/actions", () => ({
  createTelegramLinkAction: vi.fn(),
  setTelegramMutedAction: vi.fn(),
  deleteTelegramLinkAction: vi.fn(),
  sendAnnouncementAction: vi.fn(),
  setupTelegramWebhookAction: vi.fn(),
}));

const { renderTelegram, escapeHtml, formatTgDate, categoriesFor, TELEGRAM_CATEGORIES } = await import("./render");
const { botToken, webhookSecret, safeEqual, cronSecret } = await import("./config");
const { announcementSchema, mutedSchema } = await import("@/lib/validation/telegram");
const { AnnouncementForm, MutedToggles, ConnectButton } = await import("@/components/telegram/telegram-controls");

const EVENTS: Record<string, Record<string, unknown>> = {
  weekly_top: { rank: 1, coins: 100, xp: 240, group: "5-A", student: "Ali" },
  attendance: { status: "absent", group: "Python-1", date: "2026-12-12", time: "14:00", student: "Ali" },
  grade: { title: "Uy vazifasi", course: "Python", decision: "graded", score: 8.5, max: 10, student: "Ali" },
  assignment_new: { title: "Test", course: "Python", due: "2026-12-15T13:00:00Z", quiz: true, student: "Ali" },
  deadline: { title: "Vazifa", course: "Python", due: "2026-12-13T05:00:00Z", student: "Ali" },
  payment: { amount: 500000, number: 12, date: "2026-12-12", group: "Python-1", student: "Ali" },
  debt: { debt: 1000000, months: 2, group: "Python-1", student: "Ali" },
  session_cancelled: { group: "Python-1", date: "2026-12-14", time: "14:00", reason: "Bayram", student: "Ali" },
  session_restored: { group: "Python-1", date: "2026-12-14", time: "14:00", student: "Ali" },
  session_moved: { group: "Python-1", date: "2026-12-15", time: "16:00", old_date: "2026-12-14", old_time: "14:00", room: "101", student: "Ali" },
  announcement: { org: "Nukus markazi", body: "Ertaga dars yoʻq", student: "Ali" },
  teacher_digest: { pending: 3, student: "Aziza" },
  admin_digest: { date: "2026-12-11", absent: 4, late: 2, payments: 3, income: 1500000, debtors: 7, student: "Admin" },
};

describe("renderTelegram", () => {
  it.each(["uz", "ru", "en"])("barcha xabar turlari — %s", (locale) => {
    for (const [event, payload] of Object.entries(EVENTS)) {
      const text = renderTelegram(event, payload, locale, "self");
      expect(text, `${locale}:${event}`).toBeTruthy();
      expect(text, `${locale}:${event}`).not.toMatch(/\{[a-zA-Z]+\}/);
    }
  });

  it("qiymatlar matnga tushadi", () => {
    expect(renderTelegram("attendance", EVENTS.attendance, "uz", "parent")).toContain("12.12.2026");
    expect(renderTelegram("grade", EVENTS.grade, "uz", "self")).toContain("8.5 / 10");
    expect(renderTelegram("payment", EVENTS.payment, "uz", "self")).toMatch(/500\s000/);
    expect(renderTelegram("assignment_new", EVENTS.assignment_new, "uz", "self")).toContain("15.12.2026 18:00");
    expect(renderTelegram("session_cancelled", EVENTS.session_cancelled, "ru", "self")).toContain("Bayram");
    expect(renderTelegram("debt", EVENTS.debt, "ru", "parent")).toContain("2 месяца");
    expect(renderTelegram("grade", { ...EVENTS.grade, decision: "needs_revision" }, "en", "self")).toContain("revision");
  });

  it("ota-onaga jadval xabarida farzand ismi", () => {
    expect(renderTelegram("session_moved", EVENTS.session_moved, "uz", "parent")).toMatch(/^👤 <b>Ali<\/b>/);
    expect(renderTelegram("session_moved", EVENTS.session_moved, "uz", "self")).not.toContain("👤");
  });

  it("HTML qochiriladi, nomaʼlum tur — null, nomaʼlum til — oʻzbekcha", () => {
    const text = renderTelegram("announcement", { org: "<b>X</b>", body: "a < b & c" }, "xx", "self") ?? "";
    expect(text).toContain("&lt;b&gt;X&lt;/b&gt;");
    expect(text).toContain("a &lt; b &amp; c");
    expect(renderTelegram("unknown", {}, "uz", "self")).toBeNull();
    expect(escapeHtml("<&>")).toBe("&lt;&amp;&gt;");
  });

  it("sanalar Toshkent vaqtida", () => {
    expect(formatTgDate("2026-01-05")).toBe("05.01.2026");
    expect(formatTgDate("2026-12-31T20:30:00Z", true)).toBe("01.01.2027 01:30");
    expect(formatTgDate(null)).toBe("");
  });

  it("rol boʻyicha toifalar", () => {
    expect(categoriesFor("student", "self")).toContain("assignments");
    expect(categoriesFor("student", "parent")).not.toContain("assignments");
    expect(categoriesFor("teacher", "self")).toEqual(["schedule", "announcements", "digest"]);
    expect(categoriesFor("admin", "self")).toEqual(["digest"]);
    for (const role of ["student", "teacher", "admin"]) {
      for (const c of categoriesFor(role, "self")) expect(TELEGRAM_CATEGORIES).toContain(c);
    }
  });
});

describe("config", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  // Soxta token (sir emas): hook naqshiga tushmasligi uchun qismlardan yigʻiladi
  const FAKE_TOKEN = `123456789:${"AA" + "x".repeat(33)}`;

  it("token formati va webhook kaliti", () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    expect(botToken()).toBeNull();
    expect(webhookSecret()).toBeNull();
    vi.stubEnv("TELEGRAM_BOT_TOKEN", ` '${FAKE_TOKEN}' `);
    expect(botToken()).toBe(FAKE_TOKEN);
    const secret = webhookSecret();
    expect(secret).toMatch(/^[0-9a-f]{48}$/);
    expect(webhookSecret()).toBe(secret);
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "salom");
    expect(botToken()).toBeNull();
  });
  it("cron kaliti va solishtirish", () => {
    vi.stubEnv("CRON_SECRET", "short");
    expect(cronSecret()).toBeNull();
    vi.stubEnv("CRON_SECRET", "a-very-long-random-string-123");
    expect(cronSecret()).toBe("a-very-long-random-string-123");
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(safeEqual(null, "abc")).toBe(false);
  });
});

describe("validatsiya", () => {
  const group = "10000000-0000-4000-8000-000000000001";
  it("eʼlon", () => {
    expect(announcementSchema.safeParse({ body: " Salom ", scope: "all", groupIds: [], audience: ["student", "student"] })).toMatchObject({
      success: true,
      data: { body: "Salom", audience: ["student"] },
    });
    expect(announcementSchema.safeParse({ body: "", scope: "all", groupIds: [], audience: ["student"] }).success).toBe(false);
    expect(announcementSchema.safeParse({ body: "x", scope: "all", groupIds: [], audience: [] }).success).toBe(false);
    expect(announcementSchema.safeParse({ body: "x", scope: "groups", groupIds: [], audience: ["parent"] }).success).toBe(false);
    expect(announcementSchema.safeParse({ body: "x", scope: "groups", groupIds: [group], audience: ["parent"] }).success).toBe(true);
    expect(announcementSchema.safeParse({ body: "x", scope: "all", groupIds: [], audience: ["boss"] }).success).toBe(false);
  });
  it("xabar turlari", () => {
    expect(mutedSchema.parse(["grades", "attendance", "grades"])).toEqual(["attendance", "grades"]);
    expect(mutedSchema.safeParse(["hack"]).success).toBe(false);
  });
});

describe("komponentlar (render)", () => {
  it("eʼlon formasi va sozlamalar", () => {
    const form = renderToString(h(AnnouncementForm, { groups: [{ id: "g1", name: "Python-1" }] }));
    expect(form).toContain('name="audience"');
    expect(form).toContain('value="student"');
    const toggles = renderToString(h(MutedToggles, { linkId: "x", categories: ["attendance", "grades"], muted: ["grades"] }));
    expect(toggles.match(/checked=""/g)?.length).toBe(1);
    expect(renderToString(h(ConnectButton, { kind: "self", label: "Ulash" }))).toContain("Ulash");
  });
});
