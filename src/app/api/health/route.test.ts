import { describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));

import { GET } from "./route";

describe("GET /api/health", () => {
  it("returns 200 with the version and is never cached", async () => {
    process.env.APP_VERSION = "9.9.9";
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toMatchObject({ ok: true, version: "9.9.9" });
  });
});
