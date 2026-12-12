// Arena tillari: tahrirlovchi rejimi, boshlangʻich kod va Judge0 CE til raqamlari.
// Raqamlarni muhit oʻzgaruvchisi bilan almashtirish mumkin (Judge0 versiyasiga qarab).

export const ARENA_LANGUAGES = ["python", "cpp", "java", "javascript"] as const;
export type ArenaLanguage = (typeof ARENA_LANGUAGES)[number];

export function isArenaLanguage(value: unknown): value is ArenaLanguage {
  return typeof value === "string" && (ARENA_LANGUAGES as readonly string[]).includes(value);
}

export const LANGUAGE_LABELS: Record<ArenaLanguage, string> = {
  python: "Python 3",
  cpp: "C++ 17",
  java: "Java",
  javascript: "JavaScript (Node.js)",
};

/** Judge0 CE 1.13 standart til raqamlari. */
export const DEFAULT_JUDGE0_IDS: Record<ArenaLanguage, number> = {
  python: 71,
  cpp: 54,
  java: 62,
  javascript: 63,
};

export const STARTERS: Record<ArenaLanguage, string> = {
  python: "# Kirishni oʻqing, natijani chiqaring\nn = int(input())\nprint(n)\n",
  cpp: "#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    long long n;\n    cin >> n;\n    cout << n << endl;\n    return 0;\n}\n",
  java: "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        long n = sc.nextLong();\n        System.out.println(n);\n    }\n}\n",
  javascript:
    "const data = require('fs').readFileSync(0, 'utf8').trim().split(/\\s+/);\nconst n = Number(data.shift());\nconsole.log(n);\n",
};

/** Til boʻyicha vaqt chegarasi koeffitsiyenti (JVM va interpretatorlar sekinroq ishga tushadi). */
export const TIME_FACTOR: Record<ArenaLanguage, { mul: number; add: number }> = {
  cpp: { mul: 1, add: 0 },
  python: { mul: 2, add: 0.5 },
  java: { mul: 2, add: 1 },
  javascript: { mul: 1.5, add: 0.5 },
};
