import "server-only";
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  PageBreak,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import type { AnswerSheetQuestion, AnswerSheetStudent, QuizAnswerSheets } from "@/lib/data/quizzes";
import type { Sheet } from "@/lib/xlsx";
import { formatDateTime } from "@/components/page";
import { formatScore } from "@/lib/assignments/status";
import { format } from "@/lib/utils";
import { m } from "@/i18n";

// Test javoblari: har bir oʻquvchi — alohida sahifa (Word) va bitta jadval (Excel).

const AUTO = new Set(["single", "multiple", "short"]);

/** Oʻquvchi javobi matn koʻrinishida (variantlar — matni bilan). */
export function answerText(q: AnswerSheetQuestion, given: AnswerSheetStudent["answers"][string] | undefined): string {
  if (given === null || given === undefined || given === "" || (Array.isArray(given) && given.length === 0)) return "";
  if (q.kind === "single" || q.kind === "multiple") {
    const ids = Array.isArray(given) ? given : [given];
    return ids.map((id) => q.options.find((o) => o.id === id)?.text ?? id).join("; ");
  }
  return Array.isArray(given) ? given.join("; ") : given;
}

function correctText(q: AnswerSheetQuestion): string {
  if (!q.answer || !AUTO.has(q.kind)) return "";
  if (q.kind === "short") return q.answer.join(" | ");
  return q.answer.map((id) => q.options.find((o) => o.id === id)?.text ?? id).join("; ");
}

function scoreLabel(s: AnswerSheetStudent, max: number): string {
  const t = m.exports.answers;
  if (s.needsReview || s.score === null) return t.pending;
  return `${formatScore(s.score)} / ${formatScore(max)}`;
}

// ---------------------------------------------------------------------
// Excel
// ---------------------------------------------------------------------
export function quizAnswerSheet(data: QuizAnswerSheets): Sheet {
  const t = m.exports.answers;
  const qs = data.questions;
  return {
    name: t.sheet,
    columns: [
      { header: t.student, width: 34 },
      { header: t.login, format: "text" },
      { header: t.group },
      { header: t.score, format: "number" },
      ...qs.flatMap((q, i) => [
        { header: format(t.questionN, { n: i + 1 }), width: 30 },
        { header: format(t.pointsN, { n: i + 1, max: formatScore(q.points) }), format: "number" as const },
      ]),
    ],
    rows: data.students.map((s) => [
      s.fullName,
      s.username,
      s.groups,
      s.needsReview ? null : s.score,
      ...qs.flatMap((q) => [answerText(q, s.answers[q.id]), s.results[q.id] ?? null]),
    ]),
  };
}

// ---------------------------------------------------------------------
// Word
// ---------------------------------------------------------------------
const FONT = "Arial";
const MONO = "Consolas";
const border = { style: BorderStyle.SINGLE, size: 4, color: "BBBBBB" };
const borders = { top: border, bottom: border, left: border, right: border };

function run(text: string, opts: { bold?: boolean; mono?: boolean; color?: string; size?: number; italics?: boolean } = {}) {
  return new TextRun({
    text,
    bold: opts.bold,
    italics: opts.italics,
    color: opts.color,
    font: opts.mono ? MONO : FONT,
    size: opts.size ?? (opts.mono ? 20 : 22),
  });
}

/** Savol matni (Markdown) → paragraflar: kod bloklari monospace, rasm — belgi bilan. */
function promptParagraphs(n: number, md: string): Paragraph[] {
  const out: Paragraph[] = [];
  const parts = md.split(/```[a-z]*\n?/);
  parts.forEach((part, i) => {
    const isCode = i % 2 === 1;
    const lines = part.replace(/\n+$/, "").split("\n");
    if (isCode) {
      for (const line of lines) {
        out.push(
          new Paragraph({
            children: [run(line || " ", { mono: true })],
            shading: { type: ShadingType.CLEAR, color: "auto", fill: "F2F2F2" },
            spacing: { after: 0 },
            indent: { left: 360 },
          }),
        );
      }
      return;
    }
    for (const raw of part.split(/\n{2,}/)) {
      let text = raw
        .replace(/!\[[^\]]*\]\([^)]*\)/g, `[${m.exports.answers.image}]`)
        .replace(/\*\*|__/g, "")
        .replace(/`/g, "")
        .replace(/^\*|\*$/g, "")
        .replace(/\s*\n\s*/g, " ")
        .trim();
      if (!text) continue;
      if (out.length === 0) text = text.replace(/^\d+\.\s*/, "");
      out.push(
        new Paragraph({
          children: out.length === 0 ? [run(`${n}. `, { bold: true }), run(text, { bold: true })] : [run(text)],
          spacing: { before: out.length === 0 ? 240 : 60, after: 60 },
          keepNext: true,
        }),
      );
    }
  });
  return out;
}

function infoTable(rows: [string, string][]): Table {
  return new Table({
    width: { size: 9360, type: WidthType.DXA },
    columnWidths: [2800, 6560],
    rows: rows.map(
      ([k, v]) =>
        new TableRow({
          children: [
            new TableCell({
              borders,
              width: { size: 2800, type: WidthType.DXA },
              shading: { type: ShadingType.CLEAR, color: "auto", fill: "EEF2F8" },
              margins: { top: 60, bottom: 60, left: 120, right: 120 },
              children: [new Paragraph({ children: [run(k, { bold: true })] })],
            }),
            new TableCell({
              borders,
              width: { size: 6560, type: WidthType.DXA },
              margins: { top: 60, bottom: 60, left: 120, right: 120 },
              children: [new Paragraph({ children: [run(v)] })],
            }),
          ],
        }),
    ),
  });
}

function summaryTable(data: QuizAnswerSheets): Table {
  const t = m.exports.answers;
  const widths = [600, 4200, 2160, 2400];
  const cell = (text: string, w: number, header = false) =>
    new TableCell({
      borders,
      width: { size: w, type: WidthType.DXA },
      shading: header ? { type: ShadingType.CLEAR, color: "auto", fill: "1C4C9C" } : undefined,
      margins: { top: 50, bottom: 50, left: 100, right: 100 },
      children: [new Paragraph({ children: [run(text, { bold: header, color: header ? "FFFFFF" : undefined })] })],
    });
  return new Table({
    width: { size: 9360, type: WidthType.DXA },
    columnWidths: widths,
    rows: [
      new TableRow({ tableHeader: true, children: ["№", t.student, t.group, t.score].map((h, i) => cell(h, widths[i], true)) }),
      ...data.students.map(
        (s, i) =>
          new TableRow({
            children: [String(i + 1), s.fullName, s.groups, scoreLabel(s, data.assignment.maxScore)].map((v, j) => cell(v, widths[j])),
          }),
      ),
    ],
  });
}

function studentSection(data: QuizAnswerSheets, s: AnswerSheetStudent): (Paragraph | Table)[] {
  const t = m.exports.answers;
  const out: (Paragraph | Table)[] = [
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      children: [run(s.fullName, { bold: true, size: 30 })],
      spacing: { after: 120 },
    }),
    infoTable([
      [t.course, `${data.assignment.course} — ${data.assignment.title}`],
      [t.login, s.username],
      [t.group, s.groups || "—"],
      [t.score, scoreLabel(s, data.assignment.maxScore)],
      [t.submitted, s.submittedAt ? formatDateTime(s.submittedAt) : "—"],
      [t.attempt, String(s.attemptNo)],
      [t.violations, String(s.violations)],
    ]),
  ];
  data.questions.forEach((q, i) => {
    out.push(...promptParagraphs(i + 1, q.prompt));
    const given = answerText(q, s.answers[q.id]);
    const earned = s.results[q.id];
    const full = earned !== null && earned !== undefined && earned >= q.points;
    const auto = AUTO.has(q.kind);
    out.push(
      new Paragraph({ children: [run(`${t.given}:`, { bold: true, color: "1C4C9C" })], spacing: { before: 60, after: 20 }, keepNext: true }),
    );
    const lines = given ? given.split("\n") : [t.notAnswered];
    for (const line of lines) {
      out.push(
        new Paragraph({
          children: [run(line || " ", { mono: q.kind === "open" || q.kind === "short", italics: !given, color: given ? undefined : "888888" })],
          indent: { left: 360 },
          spacing: { after: 0 },
          border: { left: { style: BorderStyle.SINGLE, size: 12, color: "1C4C9C", space: 8 } },
        }),
      );
    }
    const scoreText =
      earned === null || earned === undefined
        ? t.notGraded
        : `${formatScore(earned)} / ${formatScore(q.points)}`;
    const tail: TextRun[] = [run(`${t.earned}: `, { bold: true }), run(scoreText, { color: earned === null || earned === undefined ? "B26B00" : full ? "1E7B34" : "B3261E", bold: true })];
    if (auto && q.answer) tail.push(run(`   ${t.correct}: `, { bold: true }), run(correctText(q)));
    out.push(new Paragraph({ children: tail, spacing: { before: 60, after: 120 } }));
  });
  if (s.feedback) {
    out.push(new Paragraph({ children: [run(`${t.feedback}: `, { bold: true }), run(s.feedback)], spacing: { before: 200 } }));
  }
  return out;
}

export async function quizAnswersDocx(data: QuizAnswerSheets): Promise<Uint8Array> {
  const t = m.exports.answers;
  const doc = new Document({
    creator: m.common.appName,
    title: data.assignment.title,
    styles: { default: { document: { run: { font: FONT, size: 22 } } } },
    sections: [
      {
        properties: {
          page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } },
        },
        children: [
          new Paragraph({
            heading: HeadingLevel.TITLE,
            alignment: AlignmentType.LEFT,
            children: [run(data.assignment.title, { bold: true, size: 36 })],
          }),
          new Paragraph({
            children: [run(`${data.assignment.course} · ${format(t.studentsN, { n: data.students.length })}`, { color: "555555" })],
            spacing: { after: 240 },
          }),
          data.students.length > 0
            ? summaryTable(data)
            : new Paragraph({ children: [run(t.empty, { italics: true })] }),
          ...data.students.flatMap((s) => studentSection(data, s)),
        ],
      },
    ],
  });
  return new Uint8Array(await Packer.toBuffer(doc));
}
