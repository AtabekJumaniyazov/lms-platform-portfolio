import { strToU8, zipSync } from "fflate";

// Minimal XLSX (Office Open XML) yozuvchisi: jadval koʻrinishidagi eksportlar uchun.
// Matnlar "inline string" sifatida yoziladi — "=..." bilan boshlangan qiymat formula
// boʻlib qolmaydi (CSV/formula injection xavfi yoʻq). Sanalar — Toshkent vaqti bilan.

export type ColumnFormat = "text" | "number" | "percent" | "date" | "datetime";

export type Column = {
  header: string;
  format?: ColumnFormat;
  /** Belgilardagi kenglik; berilmasa — mazmunga qarab. */
  width?: number;
};

/** Hujayra: matn, son, sana (ISO satr yoki Date) yoki boʻsh. Foiz — 0..100 son. */
export type CellValue = string | number | Date | null | undefined;

export type Sheet = {
  name: string;
  columns: Column[];
  rows: CellValue[][];
};

const TASHKENT_OFFSET_MINUTES = 5 * 60;
const MAX_SAMPLE_ROWS = 500;

// Uslublar (styles.xml dagi cellXfs tartibi)
const STYLE = { default: 0, header: 1, date: 2, datetime: 3, percent: 4, text: 5 } as const;

export function buildWorkbook(sheets: Sheet[], options: { title?: string; creator?: string } = {}): Uint8Array {
  if (sheets.length === 0) throw new Error("xlsx: kamida bitta varaq kerak");
  const names = uniqueSheetNames(sheets.map((sheet) => sheet.name));
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(contentTypes(sheets.length)),
    "_rels/.rels": strToU8(rootRels()),
    "docProps/core.xml": strToU8(coreProps(options.title ?? names[0], options.creator ?? "LMS")),
    "xl/workbook.xml": strToU8(workbook(names, sheets)),
    "xl/_rels/workbook.xml.rels": strToU8(workbookRels(sheets.length)),
    "xl/styles.xml": strToU8(STYLES_XML),
  };
  sheets.forEach((sheet, index) => {
    files[`xl/worksheets/sheet${index + 1}.xml`] = strToU8(worksheet(sheet));
  });
  return zipSync(files, { level: 6 });
}

// ---------------------------------------------------------------------
// Varaq
// ---------------------------------------------------------------------
function worksheet(sheet: Sheet): string {
  const { columns, rows } = sheet;
  const lastColumn = columnName(Math.max(columns.length, 1) - 1);
  const lastRow = rows.length + 1;
  const widths = columns.map((column, index) => column.width ?? autoWidth(column, rows, index));

  const out: string[] = [];
  out.push('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>');
  out.push(
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
  );
  out.push(`<dimension ref="A1:${lastColumn}${lastRow}"/>`);
  out.push(
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>',
  );
  out.push('<sheetFormatPr defaultRowHeight="15"/>');
  if (columns.length > 0) {
    out.push("<cols>");
    widths.forEach((width, index) => {
      out.push(`<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`);
    });
    out.push("</cols>");
  }
  out.push("<sheetData>");
  out.push(
    `<row r="1">${columns.map((column, index) => stringCell(`${columnName(index)}1`, column.header, STYLE.header)).join("")}</row>`,
  );
  rows.forEach((row, rowIndex) => {
    const r = rowIndex + 2;
    const cells = columns.map((column, index) => cell(`${columnName(index)}${r}`, row[index], column.format ?? "text"));
    out.push(`<row r="${r}">${cells.join("")}</row>`);
  });
  out.push("</sheetData>");
  if (columns.length > 0) out.push(`<autoFilter ref="A1:${lastColumn}${lastRow}"/>`);
  out.push("</worksheet>");
  return out.join("");
}

function cell(ref: string, value: CellValue, format: ColumnFormat): string {
  if (value === null || value === undefined || value === "") return "";
  if (format === "date" || format === "datetime") {
    const date = value instanceof Date ? value : typeof value === "string" ? new Date(value) : null;
    if (date && !Number.isNaN(date.getTime())) {
      const serial = excelSerial(date);
      return `<c r="${ref}" s="${format === "date" ? STYLE.date : STYLE.datetime}"><v>${format === "date" ? Math.floor(serial) : serial}</v></c>`;
    }
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    if (format === "percent") return `<c r="${ref}" s="${STYLE.percent}"><v>${round(value / 100, 6)}</v></c>`;
    return `<c r="${ref}"><v>${round(value, 6)}</v></c>`;
  }
  return stringCell(ref, String(value), format === "text" ? STYLE.text : STYLE.default);
}

function stringCell(ref: string, text: string, style: number): string {
  const clean = escapeXml(text);
  const space = /^\s|\s$/.test(text) ? ' xml:space="preserve"' : "";
  return `<c r="${ref}" t="inlineStr"${style ? ` s="${style}"` : ""}><is><t${space}>${clean}</t></is></c>`;
}

function autoWidth(column: Column, rows: CellValue[][], index: number): number {
  if (column.format === "datetime") return 17;
  if (column.format === "date") return 12;
  let longest = column.header.length;
  for (const row of rows.slice(0, MAX_SAMPLE_ROWS)) {
    const value = row[index];
    if (value === null || value === undefined) continue;
    const length = String(value).split("\n").reduce((max, line) => Math.max(max, line.length), 0);
    if (length > longest) longest = length;
  }
  return Math.min(Math.max(longest + 2, 8), 60);
}

/** 1900 sana tizimidagi Excel seriya raqami, Toshkent mahalliy vaqti bilan. */
export function excelSerial(date: Date): number {
  const local = date.getTime() + TASHKENT_OFFSET_MINUTES * 60_000;
  return round(local / 86_400_000 + 25_569, 8);
}

/** 0 -> A, 25 -> Z, 26 -> AA */
export function columnName(index: number): string {
  let name = "";
  let n = index + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** XML maxsus belgilari va XML'da ruxsat etilmagan boshqaruv belgilari. */
export function escapeXml(text: string): string {
  return text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Excel varaq nomi: 31 belgigacha, []:*?/\ belgilarsiz, takrorlanmas. */
export function uniqueSheetNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((raw, index) => {
    const base = raw.replace(/[[\]:*?/\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 31) || `Sheet${index + 1}`;
    let name = base;
    let n = 2;
    while (used.has(name.toLowerCase())) {
      const suffix = ` (${n++})`;
      name = base.slice(0, 31 - suffix.length) + suffix;
    }
    used.add(name.toLowerCase());
    return name;
  });
}

// ---------------------------------------------------------------------
// Kitob tuzilmasi
// ---------------------------------------------------------------------
function contentTypes(count: number): string {
  const sheets = Array.from(
    { length: count },
    (_, i) =>
      `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
  ).join("");
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    sheets +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
    "</Types>"
  );
}

function rootRels(): string {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
    "</Relationships>"
  );
}

function coreProps(title: string, creator: string): string {
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    `<dc:title>${escapeXml(title)}</dc:title><dc:creator>${escapeXml(creator)}</dc:creator>` +
    `<dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created>` +
    "</cp:coreProperties>"
  );
}

function workbook(names: string[], sheets: Sheet[]): string {
  const sheetTags = names.map((name, i) => `<sheet name="${escapeXml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("");
  const filters = names
    .map((name, i) => {
      const columns = sheets[i].columns.length;
      if (columns === 0) return "";
      const ref = `'${name.replace(/'/g, "''")}'!$A$1:$${columnName(columns - 1)}$${sheets[i].rows.length + 1}`;
      return `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${escapeXml(ref)}</definedName>`;
    })
    .join("");
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<sheets>${sheetTags}</sheets>` +
    (filters ? `<definedNames>${filters}</definedNames>` : "") +
    "</workbook>"
  );
}

function workbookRels(count: number): string {
  const sheets = Array.from(
    { length: count },
    (_, i) =>
      `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
  ).join("");
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    sheets +
    `<Relationship Id="rId${count + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    "</Relationships>"
  );
}

const STYLES_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<numFmts count="2"><numFmt numFmtId="164" formatCode="dd.mm.yyyy"/><numFmt numFmtId="165" formatCode="dd.mm.yyyy hh:mm"/></numFmts>' +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font>' +
  '<font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts>' +
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FFE8EBF3"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
  '<border><left/><right/><top/><bottom style="thin"><color rgb="FFB4BCCC"/></bottom><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="6">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center" wrapText="1"/></xf>' +
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="9" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  "</cellXfs>" +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
  "</styleSheet>";
