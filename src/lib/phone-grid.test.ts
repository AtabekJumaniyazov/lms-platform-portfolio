import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Telefonda ustuni belgilanmagan grid ichidagi uzun matn kartani ekrandan chiqarib yuboradi:
// ustun kengligi "auto" boʻlib, matndan torayolmaydi. grid-cols-1 = minmax(0, 1fr) — torayadi.
describe("grids on phones", () => {
  it("every responsive grid also sets its phone column", () => {
    const root = join(process.cwd(), "src");
    const offenders = readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".tsx"))
      .flatMap((file) =>
        [...readFileSync(join(root, file), "utf8").matchAll(/"[^"\n]*"|`[^`\n]*`/g)]
          .map(([text]) => text.slice(1, -1).split(/\s+/))
          .filter(
            (classes) =>
              classes.includes("grid") &&
              classes.some((name) => /^(sm|md|lg|xl|2xl|min-\[.+\]):grid-cols-/.test(name)) &&
              !classes.some((name) => name.startsWith("grid-cols-")),
          )
          .map((classes) => `${file}: ${classes.join(" ")}`),
      );
    expect(offenders).toEqual([]);
  });
});
