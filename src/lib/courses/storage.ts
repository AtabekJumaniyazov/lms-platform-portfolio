import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { BUCKETS, lessonFolder, type LessonRef } from "./files";

/** Video havolasi bir dars davomida yetarli boʻlsin (sahifa uzoq ochiq qolishi mumkin). */
const VIDEO_URL_TTL_SECONDS = 4 * 60 * 60;
/** Yuklab olish havolasi darhol ishlatiladi. */
const DOWNLOAD_URL_TTL_SECONDS = 60;

/**
 * Yopiq bucket'dagi video uchun vaqtinchalik havola. Foydalanuvchi sessiyasi bilan
 * yaratiladi — Storage siyosati (nashr qilingan dars, oʻz kursi) shu yerda tekshiriladi.
 */
export async function signedVideoUrl(path: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(BUCKETS.videos).createSignedUrl(path, VIDEO_URL_TTL_SECONDS);
  if (error) {
    console.error("signedVideoUrl:", error.message);
    return null;
  }
  return data.signedUrl;
}

/** Material faylini asl nomi bilan yuklab olish uchun qisqa muddatli havola. */
export async function signedDownloadUrl(path: string, fileName: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from(BUCKETS.files)
    .createSignedUrl(path, DOWNLOAD_URL_TTL_SECONDS, { download: fileName });
  if (error) {
    console.error("signedDownloadUrl:", error.message);
    return null;
  }
  return data.signedUrl;
}

function adminClientOrNull() {
  try {
    return createAdminClient();
  } catch (error) {
    console.error("storage cleanup: admin client unavailable:", error instanceof Error ? error.message : error);
    return null;
  }
}

/**
 * Fayllarni oʻchirish (faqat serverda, javob yuborilgandan keyin).
 * Chaqiruvchi avval bazadagi oʻzgarish foydalanuvchi sessiyasi bilan (RLS orqali)
 * muvaffaqiyatli boʻlganini tekshirgan boʻlishi shart.
 */
export async function removeObjects(bucket: string, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const admin = adminClientOrNull();
  if (!admin) return;
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await admin.storage.from(bucket).remove(paths.slice(i, i + 100));
    if (error) console.error("removeObjects:", bucket, error.message);
  }
}

/**
 * Oʻchirilgan darslarning papkalarini ikkala bucket'da toʻliq tozalaydi — biriktirilmay
 * qolgan (masalan, yuklangandan keyin saqlanmagan) fayllar ham ketadi.
 * Bazadagi oʻchirish muvaffaqiyatli boʻlgandan keyingina chaqiriladi.
 */
export async function purgeLessonFolders(refs: LessonRef[]): Promise<void> {
  if (refs.length === 0) return;
  const admin = adminClientOrNull();
  if (!admin) return;

  const jobs = refs.flatMap((ref) =>
    Object.values(BUCKETS).map((bucket) => ({ bucket, folder: lessonFolder(ref).slice(0, -1) })),
  );
  // Storage API'ni bir vaqtda koʻp soʻrov bilan band qilmaslik uchun 8 tadan
  for (let i = 0; i < jobs.length; i += 8) {
    await Promise.all(
      jobs.slice(i, i + 8).map(async ({ bucket, folder }) => {
        const { data, error } = await admin.storage.from(bucket).list(folder, { limit: 1000 });
        if (error) {
          console.error("purgeLessonFolders list:", bucket, error.message);
          return;
        }
        const paths = data.filter((item) => item.id !== null).map((item) => `${folder}/${item.name}`);
        if (paths.length === 0) return;
        const { error: removeError } = await admin.storage.from(bucket).remove(paths);
        if (removeError) console.error("purgeLessonFolders remove:", bucket, removeError.message);
      }),
    );
  }
}
