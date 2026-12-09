import { describe, expect, it } from "vitest";
import { dbErrorMessage } from "@/lib/db-errors";
import { courseSchema, linkUrlSchema, lessonContentSchema, reorderSchema } from "@/lib/validation/courses";
import { m } from "@/i18n";
import {
  fileExtension,
  formatBytes,
  isPathInLessonFolder,
  lessonObjectPath,
  storageSafeName,
  type LessonRef,
} from "./files";
import { parseYouTubeId } from "./youtube";

const ID = "dQw4w9WgXcQ";

describe("YouTube havolasi", () => {
  it.each([
    ID,
    `https://youtu.be/${ID}`,
    `https://youtu.be/${ID}?si=abc&t=42`,
    `youtu.be/${ID}`,
    `https://www.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/watch?feature=share&v=${ID}&t=1m5s`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://youtube.com/shorts/${ID}?feature=share`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube-nocookie.com/embed/${ID}?rel=0`,
    `https://www.youtube.com/live/${ID}`,
    `  https://youtu.be/${ID}  `,
  ])("%s -> ID", (input) => {
    expect(parseYouTubeId(input)).toBe(ID);
  });

  it.each([
    "",
    "salom",
    "https://youtu.be/",
    "https://youtu.be/short",
    `https://vimeo.com/${ID}`,
    `https://evil.com/watch?v=${ID}`,
    `https://youtube.com.evil.com/watch?v=${ID}`,
    `javascript:alert(1)//${ID}`,
    "https://www.youtube.com/watch?v=dQw4w9WgXc",
    "https://www.youtube.com/channel/UC1234567890",
  ])("%s -> null", (input) => {
    expect(parseYouTubeId(input)).toBeNull();
  });
});

describe("fayl nomlari va yoʻllar", () => {
  const ref: LessonRef = {
    organizationId: "a0000000-0000-4000-8000-000000000001",
    courseId: "20000000-0000-4000-8000-000000000001",
    lessonId: "32000000-0000-4000-8000-000000000001",
  };

  it("kengaytmani ajratadi", () => {
    expect(fileExtension("Dars 1.PDF")).toBe("pdf");
    expect(fileExtension("arxiv.tar.gz")).toBe("gz");
    expect(fileExtension(".env")).toBe("");
    expect(fileExtension("README")).toBe("");
    expect(fileExtension("C:\\fakepath\\kod.py")).toBe("py");
  });

  it("Storage uchun xavfsiz nom yasaydi", () => {
    expect(storageSafeName("Oʻzgaruvchilar va turlar.pptx")).toBe("O-zgaruvchilar-va-turlar.pptx");
    expect(storageSafeName("Дарс режаси.docx")).toBe("fayl.docx");
    expect(storageSafeName("café crème.PDF")).toBe("cafe-creme.pdf");
    expect(storageSafeName("../../etc/passwd")).toBe("passwd");
    expect(storageSafeName("...")).toBe("fayl");
    expect(storageSafeName("a".repeat(200) + ".mp4")).toBe("a".repeat(60) + ".mp4");
  });

  it("yoʻl dars papkasida boʻladi va tekshiruvdan oʻtadi", () => {
    const path = lessonObjectPath(ref, "video dars.mp4", "11111111-2222-4333-8444-555555555555");
    expect(path).toBe(
      `${ref.organizationId}/${ref.courseId}/${ref.lessonId}/11111111-2222-4333-8444-555555555555-video-dars.mp4`,
    );
    expect(isPathInLessonFolder(path, ref)).toBe(true);
    expect(isPathInLessonFolder(`${ref.organizationId}/${ref.courseId}/${ref.lessonId}/`, ref)).toBe(false);
    expect(isPathInLessonFolder(`${ref.organizationId}/${ref.courseId}/${ref.lessonId}/a/b.mp4`, ref)).toBe(false);
    expect(isPathInLessonFolder(`${ref.organizationId}/${ref.courseId}/boshqa/x.mp4`, ref)).toBe(false);
    expect(isPathInLessonFolder(`${ref.organizationId}/${ref.courseId}/${ref.lessonId}/..x.mp4`, ref)).toBe(false);
  });

  it("hajmni oʻqiladigan koʻrinishda yozadi", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toMatch(/^1[.,]5 KB$/);
    expect(formatBytes(50 * 1024 * 1024)).toBe("50 MB");
  });
});

describe("kurs validatsiyasi", () => {
  it("kurs nomi va tavsifini tozalaydi", () => {
    const parsed = courseSchema.parse({ title: "  Python   asoslari ", description: "  1-qator\r\n2-qator  " });
    expect(parsed).toEqual({ title: "Python asoslari", description: "1-qator\n2-qator" });
    expect(courseSchema.parse({ title: "Ab", description: null }).description).toBeNull();
    expect(courseSchema.safeParse({ title: "A" }).success).toBe(false);
  });

  it("dars matni ixtiyoriy, lekin juda uzun boʻlmasin", () => {
    const lessonId = "32000000-0000-4000-8000-000000000001";
    expect(lessonContentSchema.parse({ lessonId, title: "Kirish", body: "" }).body).toBeNull();
    expect(lessonContentSchema.safeParse({ lessonId, title: "Kirish", body: "x".repeat(100_001) }).success).toBe(false);
  });

  it("faqat http(s) havolalar qabul qilinadi", () => {
    expect(linkUrlSchema.safeParse("https://docs.python.org/3/").success).toBe(true);
    expect(linkUrlSchema.safeParse("javascript:alert(1)").success).toBe(false);
    expect(linkUrlSchema.safeParse("ftp://example.com").success).toBe(false);
    expect(linkUrlSchema.safeParse("https://example.com/a b").success).toBe(false);
  });

  it("tartiblash roʻyxati tekshiriladi", () => {
    const id = "32000000-0000-4000-8000-000000000001";
    expect(reorderSchema.safeParse({ kind: "lesson", parentId: id, ids: [id] }).success).toBe(true);
    expect(reorderSchema.safeParse({ kind: "course", parentId: id, ids: [id] }).success).toBe(false);
    expect(reorderSchema.safeParse({ kind: "lesson", parentId: id, ids: [] }).success).toBe(false);
  });
});

describe("kontent xatolari", () => {
  it("baza xatolarini tushunarli matnga aylantiradi", () => {
    expect(dbErrorMessage({ message: "LMS:cross_course_move" })).toBe(m.mutations.crossCourse);
    expect(dbErrorMessage({ message: "LMS:not_a_teacher" })).toBe(m.mutations.notATeacher);
    expect(
      dbErrorMessage({
        code: "23503",
        message: 'update or delete on table "assignments" violates foreign key constraint "submissions_assignment_id_fkey"',
      }),
    ).toBe(m.mutations.hasSubmissions);
  });
});
