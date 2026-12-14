// Nazoratlar: chorak boʻyicha Formativ (10), BSB (50), ChSB (40) — jami 100 ball.
// Har bir turdagi nazoratlar ballari qoʻshiladi va shu tur chegarasidan oshmaydi.

export const ASSESSMENT_CAPS = { formative: 10, bsb: 50, chsb: 40 } as const;
export type AssessmentKind = keyof typeof ASSESSMENT_CAPS;
export const ASSESSMENT_ORDER: AssessmentKind[] = ["formative", "bsb", "chsb"];

export type CategoryTotal = {
  /** Olingan ball (chegaradan oshmaydi). */
  earned: number;
  /** Shu turdagi eʼlon qilingan nazoratlarning maksimal yigʻindisi (chegaradan oshmaydi). */
  planned: number;
  cap: number;
  /** Baholanmagan (yoki topshirilmagan) nazoratlar bormi. */
  pending: boolean;
};

export type StudentTotals = Record<AssessmentKind, CategoryTotal> & { total: number; totalCap: number };

const round = (n: number) => Math.round(n * 100) / 100;

export function studentTotals(
  assessments: { id: string; assessment: AssessmentKind; maxScore: number }[],
  scores: Map<string, number | null>,
): StudentTotals {
  const out = {} as StudentTotals;
  let total = 0;
  for (const kind of ASSESSMENT_ORDER) {
    const cap = ASSESSMENT_CAPS[kind];
    const list = assessments.filter((a) => a.assessment === kind);
    let earned = 0;
    let planned = 0;
    let pending = false;
    for (const a of list) {
      planned += a.maxScore;
      const s = scores.get(a.id);
      if (s === null || s === undefined) pending = true;
      else earned += s;
    }
    const capped = round(Math.min(earned, cap));
    out[kind] = { earned: capped, planned: round(Math.min(planned, cap)), cap, pending };
    total += capped;
  }
  out.total = round(total);
  out.totalCap = ASSESSMENT_CAPS.formative + ASSESSMENT_CAPS.bsb + ASSESSMENT_CAPS.chsb;
  return out;
}
