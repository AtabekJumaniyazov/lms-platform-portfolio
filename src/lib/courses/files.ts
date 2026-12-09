// Fayl nomlari va Storage yoʻllari. Server va brauzerda bir xil ishlaydi.

export const VIDEO_MIME_TYPES = ["video/mp4", "video/webm"] as const;
export const VIDEO_EXTENSIONS = ["mp4", "webm"] as const;

export const BUCKETS = { videos: "lesson-videos", files: "lesson-files" } as const;

/** "Dars 1.PDF" -> "pdf"; kengaytmasiz yoki ".env" kabi nom -> "". */
export function fileExtension(name: string): string {
  const base = name.trim().split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  return dot > 0 && dot < base.length - 1 ? base.slice(dot + 1).toLowerCase() : "";
}

/**
 * Storage kaliti uchun xavfsiz nom. Supabase Storage kalitida faqat lotin harflari,
 * raqamlar va bir nechta belgilar ruxsat etilgan, shuning uchun kirill, oʻ/gʻ va
 * boʻsh joylar chiziqchaga aylanadi. Asl nom bazada alohida (file_name) saqlanadi.
 */
export function storageSafeName(name: string): string {
  const base = (name.trim().split(/[\\/]/).pop() ?? "").trim();
  const ext = fileExtension(base).replace(/[^a-z0-9]/g, "").slice(0, 10);
  const stem = ext ? base.slice(0, base.length - fileExtension(base).length - 1) : base;
  const slug =
    stem
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .replace(/[^A-Za-z0-9._-]+/g, "-")
      .replace(/-{2,}/g, "-")
      .replace(/^[-._]+|[-._]+$/g, "")
      .slice(0, 60) || "fayl";
  return ext ? `${slug}.${ext}` : slug;
}

export type LessonRef = { organizationId: string; courseId: string; lessonId: string };

/** Dars fayllari papkasi: {markaz}/{kurs}/{dars}/ — Storage siyosati va baza triggeri shuni talab qiladi. */
export function lessonFolder(ref: LessonRef): string {
  return `${ref.organizationId}/${ref.courseId}/${ref.lessonId}/`;
}

export function lessonObjectPath(ref: LessonRef, fileName: string, uuid: string): string {
  return `${lessonFolder(ref)}${uuid}-${storageSafeName(fileName)}`;
}

/** Yoʻl aynan shu dars papkasidagi bitta fayl ekanini tekshiradi (baza triggeri bilan bir xil qoida). */
export function isPathInLessonFolder(path: string, ref: LessonRef): boolean {
  const folder = lessonFolder(ref);
  const rest = path.startsWith(folder) ? path.slice(folder.length) : "";
  return rest.length > 0 && !rest.includes("/") && !path.includes("..");
}

const sizeFormatter = new Intl.NumberFormat("uz-UZ", { maximumFractionDigits: 1 });

/** 1536 -> "1,5 KB" */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes || 0))} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${sizeFormatter.format(value)} ${units[unit]}`;
}

export const MB = 1024 * 1024;
