import "server-only";
import { getSession, type SessionUser } from "@/lib/auth/session";
import type { Role } from "@/lib/auth/roles";
import { tashkentDate } from "@/lib/data/reports";
import { buildWorkbook, type Sheet } from "@/lib/xlsx";
import { m } from "@/i18n";

// Eksport route'lari uchun umumiy: ruxsat tekshiruvi va .xlsx javobi.
// Maʼlumotlarni har doim foydalanuvchi sessiyasi bilan oʻqiymiz — doirani RLS belgilaydi.

function textResponse(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/** Faol, parolini almashtirgan va kerakli roldagi foydalanuvchi; aks holda 401/403 javob. */
export async function exportUser(...roles: Role[]): Promise<SessionUser | Response> {
  const session = await getSession();
  if (session.kind !== "user") return textResponse(m.exports.notFound, 401);
  const { user } = session;
  if (user.mustChangePassword || user.status !== "active" || !user.organizationActive || !roles.includes(user.role)) {
    return textResponse(m.errors.forbidden, 403);
  }
  return user;
}

export function notFoundResponse(): Response {
  return textResponse(m.exports.notFound, 404);
}

/** Fayl nomi: lotin harflari, raqam va chiziqcha ("baholar-jurnali-python-2026-12-08.xlsx"). */
export function fileName(...parts: string[]): string {
  const slug = parts
    .map((part) =>
      part
        .normalize("NFKD")
        .replace(/[ʻʼ‘’'`]/g, "")
        .replace(/[^\p{L}\p{N}]+/gu, "-")
        .replace(/^-+|-+$/g, "")
        .toLowerCase(),
    )
    .filter(Boolean)
    .join("-")
    .slice(0, 80);
  return `${slug || "export"}-${tashkentDate(Date.now())}.xlsx`;
}

export function xlsxResponse(sheets: Sheet[], name: string, title?: string): Response {
  const bytes = buildWorkbook(sheets, { title, creator: m.common.appName });
  // ASCII nusxa eski brauzerlar uchun, filename* — toʻliq (UTF-8) nom
  const ascii = name.replace(/[^\x20-\x7e]/g, "").replace(/["\\]/g, "") || "export.xlsx";
  return new Response(bytes as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
