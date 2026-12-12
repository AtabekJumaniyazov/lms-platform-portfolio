import "server-only";
import robocontest1 from "./robocontest-1.json";

// Ilova bilan keladigan arena mazmun paketlari (darslik, test bazasi, masalalar, yashirin testlar).
// Paket fayllari maxsus skript bilan tayyorlanadi va har bir namuna yechimi tekshirilgan.

type Pack = {
  key: string;
  version: number;
  course: { title: string; description: string };
  sets: Array<{ slug: string; title: string; problems: unknown[]; quiz: { questions: Array<{ language?: string | null }> } }>;
};

const PACKS: Record<string, Pack> = {
  [robocontest1.key]: robocontest1 as Pack,
};

export function listPacks() {
  return Object.values(PACKS).map((p) => ({
    key: p.key,
    version: p.version,
    courseTitle: p.course.title,
    sets: p.sets.map((s) => ({ slug: s.slug, title: s.title, problems: s.problems.length, questions: s.quiz.questions.filter((q) => !q.language || q.language === "python").length })),
  }));
}

export function getPack(key: string): Pack | null {
  return PACKS[key] ?? null;
}
