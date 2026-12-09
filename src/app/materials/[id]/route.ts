import { NextResponse } from "next/server";
import { signedDownloadUrl } from "@/lib/courses/storage";
import { createClient } from "@/lib/supabase/server";
import { idSchema } from "@/lib/validation/users";

/**
 * Dars materialini yuklab olish. Materialni koʻrish huquqini RLS tekshiradi
 * (oʻquvchi — faqat nashr qilingan darsda), keyin asl fayl nomi bilan
 * 60 soniyalik imzolangan havolaga yoʻnaltiriladi.
 */
export async function GET(_request: Request, { params }: RouteContext<"/materials/[id]">) {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) return notFound();

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lesson_materials")
    .select("kind, url, storage_path, file_name, title")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("materials download:", error.code, error.message);
    return new NextResponse(null, { status: 500 });
  }
  if (!data) return notFound();

  const target =
    data.kind === "link"
      ? data.url
      : data.storage_path
        ? await signedDownloadUrl(data.storage_path, data.file_name ?? data.title)
        : null;
  if (!target) return notFound();

  const response = NextResponse.redirect(target, 302);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

function notFound() {
  return new NextResponse(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
}
