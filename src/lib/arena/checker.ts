// Chiqishni solishtirish: soʻzlar (tokenlar) boʻyicha; "float" rejimida sonlar
// berilgan aniqlik (eps) bilan solishtiriladi. Boʻsh joy va qatorlar farqi eʼtiborsiz.

export type CheckerKind = "exact" | "float" | "nocase";

const NUMBER = /^[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/;

export function tokens(text: string): string[] {
  const trimmed = text.trim();
  return trimmed === "" ? [] : trimmed.split(/\s+/);
}

export function outputsMatch(kind: CheckerKind, eps: number | null, got: string, expected: string): boolean {
  const a = tokens(got);
  const b = tokens(expected);
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    if (kind === "nocase" && a[i].toLowerCase() === b[i].toLowerCase()) continue;
    if (kind !== "float") return false;
    if (!NUMBER.test(a[i]) || !NUMBER.test(b[i])) return false;
    const x = Number(a[i]);
    const y = Number(b[i]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    // eps = 10^-k: "k xona aniqlik"; kichik zaxira yaxlitlash xatolari uchun
    const tol = (eps ?? 1e-6) * 1.0001 + 1e-12;
    if (Math.abs(x - y) > tol) return false;
  }
  return true;
}

/** Foydalanuvchiga koʻrsatish uchun qisqartirish. */
export function clip(text: string | null | undefined, max = 2000): string {
  const value = text ?? "";
  return value.length > max ? `${value.slice(0, max)}\n…` : value;
}
