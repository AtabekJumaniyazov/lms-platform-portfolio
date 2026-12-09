import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { buildWorkbook, columnName, escapeXml, excelSerial, uniqueSheetNames } from "./xlsx";

describe("xlsx yordamchilari", () => {
  it("ustun nomlari", () => {
    expect([0, 25, 26, 51, 701, 702].map(columnName)).toEqual(["A", "Z", "AA", "AZ", "ZZ", "AAA"]);
  });

  it("XML belgilari ekranlanadi, ruxsatsiz boshqaruv belgilari olib tashlanadi", () => {
    expect(escapeXml(`<b>"Ali" & 'Vali'</b>\u0001`)).toBe("&lt;b&gt;&quot;Ali&quot; &amp; 'Vali'&lt;/b&gt;");
  });

  it("varaq nomlari: taqiqlangan belgilarsiz, 31 belgigacha, takrorlanmas", () => {
    expect(uniqueSheetNames(["A/B:C", "a/b:c", "x".repeat(40), ""])).toEqual([
      "A B C",
      "a b c (2)",
      "x".repeat(31),
      "Sheet4",
    ]);
  });

  it("sana Toshkent vaqti bilan Excel seriyasiga aylanadi", () => {
    expect(excelSerial(new Date(0))).toBeCloseTo(25569 + 5 / 24, 6);
  });
});

describe("buildWorkbook", () => {
  const bytes = buildWorkbook(
    [
      {
        name: "Natijalar",
        columns: [
          { header: "Ism" },
          { header: "Ball", format: "number" },
          { header: "Foiz", format: "percent" },
          { header: "Sana", format: "datetime" },
        ],
        rows: [
          ["=SUM(A1)", 88.5, 75, "2026-12-08T10:00:00Z"],
          ["<Ali> & Co", null, undefined, null],
        ],
      },
      { name: "Natijalar", columns: [{ header: "Izoh" }], rows: [["  bo'sh joy  "]] },
    ],
    { title: "Sinov" },
  );
  const files = unzipSync(bytes);

  it("zarur fayllar bor", () => {
    expect(Object.keys(files).sort()).toEqual(
      [
        "[Content_Types].xml",
        "_rels/.rels",
        "docProps/core.xml",
        "xl/_rels/workbook.xml.rels",
        "xl/styles.xml",
        "xl/workbook.xml",
        "xl/worksheets/sheet1.xml",
        "xl/worksheets/sheet2.xml",
      ].sort(),
    );
  });

  it("matn formula boʻlib qolmaydi, qiymatlar va formatlar toʻgʻri", () => {
    const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]);
    expect(sheet).toContain('<c r="A2" t="inlineStr" s="5"><is><t>=SUM(A1)</t></is></c>');
    expect(sheet).not.toContain("<f>");
    expect(sheet).toContain('<c r="B2"><v>88.5</v></c>');
    expect(sheet).toContain('<c r="C2" s="4"><v>0.75</v></c>');
    expect(sheet).toContain('<c r="D2" s="3"><v>');
    expect(sheet).toContain("&lt;Ali&gt; &amp; Co");
    expect(sheet).toContain('<autoFilter ref="A1:D3"/>');
  });

  it("takroriy varaq nomi va boʻsh joylar saqlanadi", () => {
    expect(strFromU8(files["xl/workbook.xml"])).toContain('name="Natijalar (2)"');
    expect(strFromU8(files["xl/worksheets/sheet2.xml"])).toContain('<t xml:space="preserve">  bo&#x27;sh joy  </t>'.replace("&#x27;", "'"));
  });
});
