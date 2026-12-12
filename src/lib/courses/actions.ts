"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { m } from "@/i18n";
import { homeForRole } from "@/lib/auth/roles";
import { requireRole, type SessionUser } from "@/lib/auth/session";
import { getUploadLimits } from "@/lib/data/courses";
import { dbErrorMessage, type DbErrorLike } from "@/lib/db-errors";
import { createClient } from "@/lib/supabase/server";
import { kickTelegram } from "@/lib/telegram/dispatch";
import { format } from "@/lib/utils";
import { fieldErrors } from "@/lib/validation/auth";
import {
  courseSchema,
  createCourseSchema,
  itemDescriptionSchema,
  itemTitleSchema,
  lessonContentSchema,
  lessonTitleSchema,
  linkUrlSchema,
  materialTitleSchema,
  outlineKindSchema,
  progressSchema,
  reorderSchema,
  uploadRequestSchema,
} from "@/lib/validation/courses";
import { idSchema } from "@/lib/validation/users";
import {
  BUCKETS,
  MB,
  VIDEO_EXTENSIONS,
  VIDEO_MIME_TYPES,
  fileExtension,
  isPathInLessonFolder,
  lessonObjectPath,
  type LessonRef,
} from "./files";
import { purgeLessonFolders, removeObjects } from "./storage";
import { parseYouTubeId } from "./youtube";

// Kurs kontentini boshqarish. Har bir amal:
//   1) requireRole — sessiya va rol (faqat qulaylik va aniq xabar uchun);
//   2) foydalanuvchi sessiyasi bilan bazaga yozish — haqiqiy ruxsatni RLS hal qiladi
//      (admin — oʻz markazi, oʻqituvchi — faqat oʻzi biriktirilgan kurs);
//   3) fayllarni tozalash — faqat bazadagi amal muvaffaqiyatli boʻlgandan keyin.

export type ActionResult = { ok: true } | { ok: false; error: string };
export type FormState = { ok?: boolean; id?: string; error?: string; fieldErrors?: Record<string, string> };
export type UploadTicket = { ok: true; path: string; signedUrl: string } | { ok: false; error: string };

const mu = m.mutations;
const STAFF = ["admin", "teacher"] as const;
type Supabase = Awaited<ReturnType<typeof createClient>>;

function refresh(user: SessionUser) {
  revalidatePath(homeForRole(user.role), "layout");
  // Davomat, baho, toʻlov, jadval va nashr hodisalari Telegram navbatiga tushgan boʻlsa — yuboriladi
  kickTelegram();
}

function fail(error: DbErrorLike): { ok: false; error: string } {
  return { ok: false, error: dbErrorMessage(error) };
}

// Funksiya: matn chaqirilgan paytdagi (foydalanuvchi) tilida olinadi
const invalid = () => ({ ok: false, error: mu.invalidValue }) as const;
const forbidden = () => ({ ok: false, error: mu.forbidden }) as const;
const notFound = () => ({ ok: false, error: mu.notFound }) as const;

function refOf(row: { id: string; course_id: string; organization_id: string }): LessonRef {
  return { organizationId: row.organization_id, courseId: row.course_id, lessonId: row.id };
}

function uniqueIds(values: FormDataEntryValue[]): string[] {
  return [...new Set(values.map(String).filter(Boolean))];
}

// =====================================================================
// Kurslar
// =====================================================================

export async function createCourseAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("admin");
  const parsed = createCourseSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description"),
    teacherIds: uniqueIds(formData.getAll("teacherIds")),
    groupIds: uniqueIds(formData.getAll("groupIds")),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_course", {
    p_organization_id: user.organizationId!,
    p_title: parsed.data.title,
    p_description: parsed.data.description ?? undefined,
    p_teacher_ids: parsed.data.teacherIds,
    p_group_ids: parsed.data.groupIds,
  });
  if (error) return { error: dbErrorMessage(error) };
  refresh(user);
  return { ok: true, id: data };
}

export async function updateCourseAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(...STAFF);
  const id = idSchema.safeParse(formData.get("courseId"));
  if (!id.success) return { error: mu.invalidValue };
  const parsed = courseSchema.safeParse({ title: formData.get("title"), description: formData.get("description") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase.from("courses").update(parsed.data).eq("id", id.data).select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (data.length === 0) return { error: mu.forbidden };
  refresh(user);
  return { ok: true, id: id.data };
}

/** Nashr qilish / nashrdan olish: admin va kurs oʻqituvchisi (RLS). */
export async function setCourseStatusAction(courseId: string, status: string): Promise<ActionResult> {
  const user = await requireRole(...STAFF);
  const id = idSchema.safeParse(courseId);
  const next = z.enum(["draft", "published"]).safeParse(status);
  if (!id.success || !next.success) return invalid();

  const supabase = await createClient();
  const { data, error } = await supabase.from("courses").update({ status: next.data }).eq("id", id.data).select("id");
  if (error) return fail(error);
  if (data.length === 0) return forbidden();
  refresh(user);
  return { ok: true };
}

/**
 * Kursni oʻchirish (faqat admin). Oʻchirilgan kurs sahifasi qayta chizilmasligi uchun
 * kesh yangilanmaydi — mijoz kurslar roʻyxatiga oʻtadi.
 */
export async function deleteCourseAction(courseId: string): Promise<ActionResult> {
  await requireRole("admin");
  const id = idSchema.safeParse(courseId);
  if (!id.success) return invalid();

  const supabase = await createClient();
  const { data: lessons, error: lessonsError } = await supabase
    .from("lessons")
    .select("id, course_id, organization_id")
    .eq("course_id", id.data);
  if (lessonsError) return fail(lessonsError);

  const { data, error } = await supabase.from("courses").delete().eq("id", id.data).select("id");
  if (error) return fail(error);
  if (data.length === 0) return notFound();

  const refs = lessons.map(refOf);
  after(() => purgeLessonFolders(refs));
  return { ok: true };
}

const assignSchema = z.object({ courseId: idSchema, ids: z.array(idSchema).max(200) });

export async function setCourseTeachersAction(courseId: string, teacherIds: string[]): Promise<ActionResult> {
  const user = await requireRole("admin");
  const parsed = assignSchema.safeParse({ courseId, ids: [...new Set(teacherIds)] });
  if (!parsed.success) return invalid();
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_course_teachers", {
    p_course_id: parsed.data.courseId,
    p_teacher_ids: parsed.data.ids,
  });
  if (error) return fail(error);
  refresh(user);
  return { ok: true };
}

export async function setCourseGroupsAction(courseId: string, groupIds: string[]): Promise<ActionResult> {
  const user = await requireRole("admin");
  const parsed = assignSchema.safeParse({ courseId, ids: [...new Set(groupIds)] });
  if (!parsed.success) return invalid();
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_course_groups", {
    p_course_id: parsed.data.courseId,
    p_group_ids: parsed.data.ids,
  });
  if (error) return fail(error);
  refresh(user);
  return { ok: true };
}

// =====================================================================
// Mundarija: modul, mavzu, dars
// =====================================================================

/** Qoʻshish (mode=add, targetId = ota) yoki nomini oʻzgartirish (mode=edit, targetId = element). */
export async function saveOutlineItemAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(...STAFF);
  const kind = outlineKindSchema.safeParse(formData.get("kind"));
  const target = idSchema.safeParse(formData.get("targetId"));
  if (!kind.success || !target.success) return { error: mu.invalidValue };
  const editing = formData.get("mode") === "edit";

  const title = (kind.data === "lesson" ? lessonTitleSchema : itemTitleSchema).safeParse(formData.get("title"));
  const description = itemDescriptionSchema.safeParse(kind.data === "lesson" ? null : formData.get("description"));
  if (!title.success || !description.success) {
    return {
      fieldErrors: {
        ...(title.success ? {} : { title: title.error.issues[0].message }),
        ...(description.success ? {} : { description: description.error.issues[0].message }),
      },
    };
  }

  const supabase = await createClient();
  if (!editing) {
    const { data, error } = await supabase.rpc("add_outline_item", {
      p_kind: kind.data,
      p_parent_id: target.data,
      p_title: title.data,
      p_description: description.data ?? undefined,
    });
    if (error) return { error: dbErrorMessage(error) };
    refresh(user);
    return { ok: true, id: data };
  }

  const values = { title: title.data, description: description.data };
  const result =
    kind.data === "module"
      ? await supabase.from("modules").update(values).eq("id", target.data).select("id")
      : kind.data === "topic"
        ? await supabase.from("topics").update(values).eq("id", target.data).select("id")
        : await supabase.from("lessons").update({ title: title.data }).eq("id", target.data).select("id");
  if (result.error) return { error: dbErrorMessage(result.error) };
  if (result.data.length === 0) return { error: mu.forbidden };
  refresh(user);
  return { ok: true, id: target.data };
}

function deleteOutlineRow(supabase: Supabase, kind: "module" | "topic" | "lesson", id: string) {
  switch (kind) {
    case "module":
      return supabase.from("modules").delete().eq("id", id).select("id");
    case "topic":
      return supabase.from("topics").delete().eq("id", id).select("id");
    case "lesson":
      return supabase.from("lessons").delete().eq("id", id).select("id");
  }
}

/**
 * Modul / mavzu / darsni ichidagilari bilan oʻchiradi. Darslarning video va fayllari
 * javobdan keyin Storage'dan tozalanadi. Dars sahifasidan oʻchirilganda revalidate=false —
 * mijoz kurs sahifasiga oʻtadi (oʻchgan dars qayta chizilmaydi).
 */
export async function deleteOutlineItemAction(
  kind: string,
  itemId: string,
  options: { revalidate?: boolean } = {},
): Promise<ActionResult> {
  const user = await requireRole(...STAFF);
  const k = outlineKindSchema.safeParse(kind);
  const id = idSchema.safeParse(itemId);
  if (!k.success || !id.success) return invalid();
  const supabase = await createClient();

  let topicIds: string[] = [];
  if (k.data === "module") {
    const { data, error } = await supabase.from("topics").select("id").eq("module_id", id.data);
    if (error) return fail(error);
    topicIds = data.map((t) => t.id);
  }
  const lessonsQuery = supabase.from("lessons").select("id, course_id, organization_id");
  const { data: lessons, error: lessonsError } =
    k.data === "lesson"
      ? await lessonsQuery.eq("id", id.data)
      : k.data === "topic"
        ? await lessonsQuery.eq("topic_id", id.data)
        : await lessonsQuery.in("topic_id", topicIds);
  if (lessonsError) return fail(lessonsError);

  const { data, error } = await deleteOutlineRow(supabase, k.data, id.data);
  if (error) return fail(error);
  if (data.length === 0) return forbidden();

  const refs = lessons.map(refOf);
  after(() => purgeLessonFolders(refs));
  if (options.revalidate !== false) refresh(user);
  return { ok: true };
}

/** Qoʻshni elementlar tartibi (yuqoriga / pastga). ids — otaning BARCHA elementlari yangi tartibda. */
export async function reorderAction(kind: string, parentId: string, ids: string[]): Promise<ActionResult> {
  const user = await requireRole(...STAFF);
  const parsed = reorderSchema.safeParse({ kind, parentId, ids });
  if (!parsed.success) return invalid();
  const supabase = await createClient();
  const { error } = await supabase.rpc("reorder_items", {
    p_kind: parsed.data.kind,
    p_parent_id: parsed.data.parentId,
    p_ids: parsed.data.ids,
  });
  if (error) return fail(error);
  refresh(user);
  return { ok: true };
}

/** Mavzuni boshqa modulga yoki darsni boshqa mavzuga (shu kurs ichida) — oxiriga koʻchiradi. */
export async function moveOutlineItemAction(kind: string, itemId: string, targetParentId: string): Promise<ActionResult> {
  const user = await requireRole(...STAFF);
  const k = z.enum(["topic", "lesson"]).safeParse(kind);
  const id = idSchema.safeParse(itemId);
  const target = idSchema.safeParse(targetParentId);
  if (!k.success || !id.success || !target.success) return invalid();

  const supabase = await createClient();
  const siblings =
    k.data === "topic"
      ? await supabase.from("topics").select("id").eq("module_id", target.data).order("position").order("created_at")
      : await supabase.from("lessons").select("id").eq("topic_id", target.data).order("position").order("created_at");
  if (siblings.error) return fail(siblings.error);
  const ids = [...siblings.data.map((row) => row.id).filter((x) => x !== id.data), id.data];

  const { error } = await supabase.rpc("reorder_items", { p_kind: k.data, p_parent_id: target.data, p_ids: ids });
  if (error) return fail(error);
  refresh(user);
  return { ok: true };
}

export async function setLessonPublishedAction(lessonId: string, published: boolean): Promise<ActionResult> {
  const user = await requireRole(...STAFF);
  const id = idSchema.safeParse(lessonId);
  if (!id.success || typeof published !== "boolean") return invalid();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lessons")
    .update({ is_published: published })
    .eq("id", id.data)
    .select("id");
  if (error) return fail(error);
  if (data.length === 0) return forbidden();
  refresh(user);
  return { ok: true };
}

// =====================================================================
// Dars muharriri: matn va video
// =====================================================================

export async function saveLessonContentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(...STAFF);
  const parsed = lessonContentSchema.safeParse({
    lessonId: formData.get("lessonId"),
    title: formData.get("title"),
    body: formData.get("body"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lessons")
    .update({ title: parsed.data.title, body: parsed.data.body })
    .eq("id", parsed.data.lessonId)
    .select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (data.length === 0) return { error: mu.forbidden };
  refresh(user);
  return { ok: true, id: parsed.data.lessonId };
}

type VideoUpdate = { video_provider: "none" | "youtube" | "upload"; youtube_video_id: string | null; video_path: string | null };

/** Dars videosini almashtiradi; avvalgi yuklangan fayl boʻlsa, javobdan keyin oʻchiriladi. */
async function replaceVideo(supabase: Supabase, lessonId: string, next: VideoUpdate): Promise<ActionResult> {
  const { data: lesson, error: loadError } = await supabase
    .from("lessons")
    .select("video_path")
    .eq("id", lessonId)
    .maybeSingle();
  if (loadError) return fail(loadError);
  if (!lesson) return notFound();

  const { data, error } = await supabase.from("lessons").update(next).eq("id", lessonId).select("id");
  if (error) return fail(error);
  if (data.length === 0) return forbidden();

  const previous = lesson.video_path;
  if (previous && previous !== next.video_path) after(() => removeObjects(BUCKETS.videos, [previous]));
  return { ok: true };
}

export async function setYoutubeVideoAction(lessonId: string, input: string): Promise<ActionResult> {
  const user = await requireRole(...STAFF);
  const id = idSchema.safeParse(lessonId);
  if (!id.success) return invalid();
  const videoId = parseYouTubeId(String(input ?? "").slice(0, 500));
  if (!videoId) return { ok: false, error: m.lesson.youtubeInvalid };

  const supabase = await createClient();
  const result = await replaceVideo(supabase, id.data, {
    video_provider: "youtube",
    youtube_video_id: videoId,
    video_path: null,
  });
  if (result.ok) refresh(user);
  return result;
}

export async function removeVideoAction(lessonId: string): Promise<ActionResult> {
  const user = await requireRole(...STAFF);
  const id = idSchema.safeParse(lessonId);
  if (!id.success) return invalid();
  const supabase = await createClient();
  const result = await replaceVideo(supabase, id.data, {
    video_provider: "none",
    youtube_video_id: null,
    video_path: null,
  });
  if (result.ok) refresh(user);
  return result;
}

/**
 * Fayl yuklash uchun ruxsatnoma: brauzer faylni toʻgʻridan-toʻgʻri Storage'ga yuklaydi
 * (Vercel soʻrov hajmi cheklovini chetlab). Imzolangan havola foydalanuvchi sessiyasi
 * bilan yaratiladi — Storage siyosati faqat kursni tahrirlay oladiganga ruxsat beradi.
 */
export async function createUploadAction(request: {
  lessonId: string;
  purpose: "video" | "material";
  fileName: string;
  size: number;
  contentType: string;
}): Promise<UploadTicket> {
  await requireRole(...STAFF);
  const parsed = uploadRequestSchema.safeParse(request);
  if (!parsed.success) return invalid();
  const { lessonId, purpose, fileName, size, contentType } = parsed.data;

  const supabase = await createClient();
  const [{ data: lesson, error }, limits] = await Promise.all([
    supabase.from("lessons").select("id, course_id, organization_id").eq("id", lessonId).maybeSingle(),
    getUploadLimits(),
  ]);
  if (error) return fail(error);
  if (!lesson) return notFound();

  const ext = fileExtension(fileName);
  if (purpose === "video") {
    const typeOk = contentType === "" || (VIDEO_MIME_TYPES as readonly string[]).includes(contentType);
    if (!(VIDEO_EXTENSIONS as readonly string[]).includes(ext) || !typeOk) {
      return { ok: false, error: m.lesson.videoTypeInvalid };
    }
    if (size > limits.maxVideoMb * MB) {
      return { ok: false, error: format(m.lesson.fileTooLarge, { max: limits.maxVideoMb }) };
    }
  } else {
    if (!ext || !limits.allowedExtensions.includes(ext)) {
      return { ok: false, error: format(m.lesson.extensionNotAllowed, { ext: ext || "?" }) };
    }
    if (size > limits.maxUploadMb * MB) {
      return { ok: false, error: format(m.lesson.fileTooLarge, { max: limits.maxUploadMb }) };
    }
  }

  const path = lessonObjectPath(refOf(lesson), fileName, randomUUID());
  const bucket = purpose === "video" ? BUCKETS.videos : BUCKETS.files;
  const { data, error: signError } = await supabase.storage.from(bucket).createSignedUploadUrl(path);
  if (signError) {
    console.error("createUploadAction:", signError.message);
    return forbidden();
  }
  return { ok: true, path: data.path, signedUrl: data.signedUrl };
}

/** Yuklangan faylning darsga tegishli va Storage'da mavjudligini tekshiradi. */
async function verifyUploaded(
  supabase: Supabase,
  bucket: string,
  lessonId: string,
  path: string,
): Promise<
  | { ok: true; lesson: { id: string; course_id: string; organization_id: string }; size?: number; contentType?: string }
  | { ok: false; error: string }
> {
  if (typeof path !== "string" || path.length > 500) return invalid();
  const { data: lesson, error } = await supabase
    .from("lessons")
    .select("id, course_id, organization_id")
    .eq("id", lessonId)
    .maybeSingle();
  if (error) return fail(error);
  if (!lesson) return notFound();
  if (!isPathInLessonFolder(path, refOf(lesson))) return { ok: false, error: mu.invalidPath };

  const info = await objectInfo(supabase, bucket, path);
  if (!info) return { ok: false, error: m.lesson.fileMissing };
  return { ok: true, lesson, size: info.size, contentType: info.contentType };
}

/** Storage'dagi faylning hajmi va turi (foydalanuvchi sessiyasi bilan); topilmasa — null. */
async function objectInfo(
  supabase: Supabase,
  bucket: string,
  path: string,
): Promise<{ size?: number; contentType?: string } | null> {
  const { data, error } = await supabase.storage.from(bucket).info(path);
  if (!error && data) return { size: data.size, contentType: data.contentType };

  // Zaxira yoʻl: papka ichidan nom boʻyicha qidirish
  const slash = path.lastIndexOf("/");
  const name = path.slice(slash + 1);
  const { data: items, error: listError } = await supabase.storage
    .from(bucket)
    .list(path.slice(0, slash), { search: name, limit: 10 });
  if (listError) return null;
  const found = items.find((item) => item.name === name && item.id !== null);
  if (!found) return null;
  const meta = (found.metadata ?? {}) as { size?: number; mimetype?: string };
  return { size: meta.size, contentType: meta.mimetype };
}

export async function attachVideoAction(lessonId: string, path: string): Promise<ActionResult> {
  const user = await requireRole(...STAFF);
  const id = idSchema.safeParse(lessonId);
  if (!id.success) return invalid();
  const supabase = await createClient();
  const checked = await verifyUploaded(supabase, BUCKETS.videos, id.data, path);
  if (!checked.ok) return checked;

  const result = await replaceVideo(supabase, id.data, {
    video_provider: "upload",
    youtube_video_id: null,
    video_path: path,
  });
  if (result.ok) refresh(user);
  else after(() => removeObjects(BUCKETS.videos, [path]));
  return result;
}

// =====================================================================
// Materiallar
// =====================================================================

async function nextMaterialPosition(supabase: Supabase, lessonId: string): Promise<number> {
  const { data } = await supabase
    .from("lesson_materials")
    .select("position")
    .eq("lesson_id", lessonId)
    .order("position", { ascending: false })
    .limit(1);
  return data && data.length > 0 ? data[0].position + 1 : 0;
}

export async function addMaterialLinkAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(...STAFF);
  const lessonId = idSchema.safeParse(formData.get("lessonId"));
  if (!lessonId.success) return { error: mu.invalidValue };
  const title = materialTitleSchema.safeParse(formData.get("title"));
  const url = linkUrlSchema.safeParse(formData.get("url"));
  if (!title.success || !url.success) {
    return {
      fieldErrors: {
        ...(title.success ? {} : { title: title.error.issues[0].message }),
        ...(url.success ? {} : { url: url.error.issues[0].message }),
      },
    };
  }

  const supabase = await createClient();
  const { data: lesson, error: loadError } = await supabase
    .from("lessons")
    .select("id, course_id, organization_id")
    .eq("id", lessonId.data)
    .maybeSingle();
  if (loadError) return { error: dbErrorMessage(loadError) };
  if (!lesson) return { error: mu.notFound };

  const { error } = await supabase.from("lesson_materials").insert({
    lesson_id: lesson.id,
    // course_id va organization_id'ni baza triggeri darsdan qayta hisoblaydi
    course_id: lesson.course_id,
    organization_id: lesson.organization_id,
    kind: "link",
    title: title.data,
    url: url.data,
    position: await nextMaterialPosition(supabase, lesson.id),
  });
  if (error) return { error: dbErrorMessage(error) };
  refresh(user);
  return { ok: true };
}

export async function addMaterialFileAction(input: {
  lessonId: string;
  path: string;
  title: string;
  fileName: string;
  size: number;
}): Promise<ActionResult> {
  const user = await requireRole(...STAFF);
  const id = idSchema.safeParse(input?.lessonId);
  const title = materialTitleSchema.safeParse(input?.title);
  if (!id.success || !title.success) return invalid();

  const supabase = await createClient();
  const checked = await verifyUploaded(supabase, BUCKETS.files, id.data, input.path);
  if (!checked.ok) return checked;

  const { error } = await supabase.from("lesson_materials").insert({
    lesson_id: checked.lesson.id,
    course_id: checked.lesson.course_id,
    organization_id: checked.lesson.organization_id,
    kind: "file",
    title: title.data,
    storage_path: input.path,
    file_name: String(input.fileName ?? "").slice(0, 255) || title.data,
    mime_type: checked.contentType?.slice(0, 200) ?? null,
    size_bytes: Math.max(1, Math.round(checked.size ?? input.size ?? 1)),
    position: await nextMaterialPosition(supabase, checked.lesson.id),
  });
  if (error) {
    after(() => removeObjects(BUCKETS.files, [input.path]));
    return fail(error);
  }
  refresh(user);
  return { ok: true };
}

export async function updateMaterialAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(...STAFF);
  const id = idSchema.safeParse(formData.get("materialId"));
  if (!id.success) return { error: mu.invalidValue };
  const title = materialTitleSchema.safeParse(formData.get("title"));
  const rawUrl = formData.get("url");
  const url = rawUrl === null ? null : linkUrlSchema.safeParse(rawUrl);
  if (!title.success || (url && !url.success)) {
    return {
      fieldErrors: {
        ...(title.success ? {} : { title: title.error.issues[0].message }),
        ...(url && !url.success ? { url: url.error.issues[0].message } : {}),
      },
    };
  }

  const supabase = await createClient();
  const values = url?.success ? { title: title.data, url: url.data } : { title: title.data };
  const { data, error } = await supabase.from("lesson_materials").update(values).eq("id", id.data).select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (data.length === 0) return { error: mu.forbidden };
  refresh(user);
  return { ok: true };
}

export async function deleteMaterialAction(materialId: string): Promise<ActionResult> {
  const user = await requireRole(...STAFF);
  const id = idSchema.safeParse(materialId);
  if (!id.success) return invalid();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lesson_materials")
    .delete()
    .eq("id", id.data)
    .select("storage_path");
  if (error) return fail(error);
  if (data.length === 0) return forbidden();

  const paths = data.map((row) => row.storage_path).filter((p): p is string => Boolean(p));
  after(() => removeObjects(BUCKETS.files, paths));
  refresh(user);
  return { ok: true };
}

// =====================================================================
// Oʻquvchi: progress
// =====================================================================

/**
 * Video pleyer har ~15 soniyada chaqiradi. Sessiya, rol va dars ochiqligini
 * record_lesson_progress RPC'ning oʻzi tekshiradi (faqat faol oʻquvchi, faqat unga
 * ochiq nashr qilingan dars) — shu sabab bu yerda qoʻshimcha soʻrov qilinmaydi.
 */
export async function recordProgressAction(
  lessonId: string,
  position: number | null,
  duration: number | null,
): Promise<{ ok: true; completed: boolean } | { ok: false }> {
  const parsed = progressSchema.safeParse({ lessonId, position, duration });
  if (!parsed.success) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_lesson_progress", {
    p_lesson_id: parsed.data.lessonId,
    p_position_seconds: parsed.data.position ?? undefined,
    p_duration_seconds: parsed.data.duration ?? undefined,
  });
  if (error) return { ok: false };
  const result = (data ?? {}) as { completed?: boolean };
  return { ok: true, completed: result.completed === true };
}

/** Videosiz darsni "Tugatdim" tugmasi bilan yakunlash. */
export async function completeLessonAction(lessonId: string): Promise<ActionResult> {
  const user = await requireRole("student");
  const id = idSchema.safeParse(lessonId);
  if (!id.success) return invalid();
  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_lesson", { p_lesson_id: id.data });
  if (error) return fail(error);
  refresh(user);
  return { ok: true };
}
