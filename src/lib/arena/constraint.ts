import type { ArenaLanguage } from "./languages";

// Masala cheklovi (masalan "if ishlatmang"): izoh va satrlar olib tashlangandan keyin
// taqiqlangan soʻz yoki belgilar qidiriladi. Tekshiruv serverda, Judge0'dan oldin.

export type ConstraintRule = {
  forbid_words?: string[];
  forbid_chars?: string;
  /** Koʻp belgili ketma-ketliklar, masalan Python'dagi daraja `**` */
  forbid_seq?: string[];
  message?: string;
};

export function stripCommentsAndStrings(code: string, lang: ArenaLanguage): string {
  let s = code;
  if (lang === "python") {
    s = s.replace(/'''[\s\S]*?'''|"""[\s\S]*?"""/g, '""');
    s = s.replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g, '""');
    s = s.replace(/#[^\n]*/g, "");
  } else {
    s = s.replace(/\/\*[\s\S]*?\*\//g, "");
    s = s.replace(/\/\/[^\n]*/g, "");
    s = s.replace(/`(?:\\.|[^`\\])*`|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g, '""');
    // Kutubxona ulash qatorlari amal emas: #include <bits/stdc++.h>, import java.util.*;
    if (lang === "cpp") s = s.replace(/^[ \t]*#[^\n]*/gm, "");
    if (lang === "java") s = s.replace(/^[ \t]*(?:import|package)\s[^;\n]*;/gm, "");
    // JS regex literal (masalan split(/\s+/)) boʻlish amali emas
    if (lang === "javascript") s = s.replace(/([(,=:]\s*)\/(?![/*])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[dgimsuy]*/g, "$1RE");
  }
  return s;
}

function escapeRegex(word: string): string {
  return word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Buzilgan boʻlsa — topilgan taqiqlangan element; aks holda null. */
export function findViolation(rule: ConstraintRule | null | undefined, code: string, lang: ArenaLanguage): string | null {
  if (!rule) return null;
  let clean = stripCommentsAndStrings(code, lang);
  if (lang === "java") {
    // Standart main imzosi (String[] args) taqiq emas
    clean = clean.replace(/String\s*\[\s*\]\s*\w+/g, "ARGS").replace(/String\s+\w+\s*\[\s*\]/g, "ARGS");
  }
  for (const word of rule.forbid_words ?? []) {
    if (new RegExp(`\\b${escapeRegex(word)}\\b`).test(clean)) return word;
  }
  for (const seq of rule.forbid_seq ?? []) {
    if (seq && clean.includes(seq)) return seq;
  }
  for (const ch of rule.forbid_chars ?? "") {
    if (clean.includes(ch)) return ch;
  }
  return null;
}
