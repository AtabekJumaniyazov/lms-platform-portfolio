import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { idSchema } from "@/lib/validation/users";

// Topshiriq matnidagi rasm. Fayllar ilova ichidagi maxfiy papkada (public emas) turadi,
// ruxsat esa bazada tekshiriladi (can_view_assignment): yopiq Original imtihon
// rasmlari oʻquvchiga imtihon ochilmaguncha berilmaydi.
const ROOT = path.join(process.cwd(), "content", "assignment-images");

export async function GET(_req: Request, ctx: RouteContext<"/api/assignment-image/[assignmentId]/[name]">) {
  const { assignmentId, name } = await ctx.params;
  if (!idSchema.safeParse(assignmentId).success || !/^[a-z0-9_-]{1,40}$/.test(name)) {
    return new NextResponse(null, { status: 404 });
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("can_view_assignment", { p_assignment_id: assignmentId });
  if (error || data !== true) return new NextResponse(null, { status: 404 });
  let bytes: Buffer;
  try {
    bytes = await readFile(path.join(ROOT, assignmentId, `${name}.webp`));
  } catch {
    return new NextResponse(null, { status: 404 });
  }
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, max-age=600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
