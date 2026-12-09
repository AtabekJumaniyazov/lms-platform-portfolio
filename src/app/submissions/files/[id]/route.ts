import { NextResponse } from "next/server";
import { SUBMISSIONS_BUCKET } from "@/lib/assignments/files";
import { createClient } from "@/lib/supabase/server";
import { idSchema } from "@/lib/validation/users";

/** Yuklab olish havolasi darhol ishlatiladi. */
const DOWNLOAD_URL_TTL_SECONDS = 60;

/**
 * Oʻquvchi ishiga biriktirilgan faylni yuklab olish. Kim koʻra olishini RLS va Storage
 * siyosati hal qiladi (oʻquvchining oʻzi, uni kuzatuvchi oʻqituvchi, markaz admini);
 * keyin asl fayl nomi bilan 60 soniyalik imzolangan havolaga yoʻnaltiriladi.
 */
export async function GET(_request: Request, { params }: RouteContext<"/submissions/files/[id]">) {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) return notFound();

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("submission_files")
    .select("storage_path, file_name")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("submission file download:", error.code, error.message);
    return new NextResponse(null, { status: 500 });
  }
  if (!data) return notFound();

  const { data: signed, error: signError } = await supabase.storage
    .from(SUBMISSIONS_BUCKET)
    .createSignedUrl(data.storage_path, DOWNLOAD_URL_TTL_SECONDS, { download: data.file_name });
  if (signError || !signed) {
    if (signError) console.error("submission file signed url:", signError.message);
    return notFound();
  }

  const response = NextResponse.redirect(signed.signedUrl, 302);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

function notFound() {
  return new NextResponse(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
}
