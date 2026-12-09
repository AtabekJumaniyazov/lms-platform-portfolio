// Vaqtinchalik parol: kriptografik tasodifiy, oʻqishda adashtiriladigan
// belgilarsiz (0/O, 1/l/I), kamida bitta kichik, katta harf va raqam bilan.
// Parol siyosatiga (8–72 belgi, harf + raqam) doim mos keladi.

const LOWER = "abcdefghjkmnpqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const ALL = LOWER + UPPER + DIGITS;

/** [0, max) oraliqda tekis taqsimlangan tasodifiy son (modulo siljishisiz). */
function randomIndex(max: number): number {
  const limit = Math.floor(0x1_0000_0000 / max) * max;
  const buffer = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buffer);
    if (buffer[0] < limit) return buffer[0] % max;
  }
}

function pick(alphabet: string): string {
  return alphabet[randomIndex(alphabet.length)];
}

export function generateTempPassword(length = 10): string {
  if (length < 8 || length > 72) throw new RangeError("Parol uzunligi 8–72 boʻlishi kerak");
  const chars = [pick(LOWER), pick(UPPER), pick(DIGITS)];
  while (chars.length < length) chars.push(pick(ALL));
  // Fisher–Yates aralashtirish: majburiy belgilar doim boshida turmasin
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
