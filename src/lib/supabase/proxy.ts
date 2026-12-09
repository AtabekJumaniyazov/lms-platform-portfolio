import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { decideRoute, type SessionHints } from "@/lib/auth/routing";
import { isRole } from "@/lib/auth/roles";
import type { Database } from "@/types/database";

/**
 * Har bir soʻrovda: sessiya tokenini yangilaydi (cookie'lar orqali) va
 * JWT claim'lari asosida tezkor yoʻnaltirishni bajaradi.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response; // sahifalar sozlama xatosini oʻzi koʻrsatadi

  let cacheHeaders: Record<string, string> = {};
  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        cacheHeaders = headers;
        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  // Muhim: createServerClient va getClaims orasida hech qanday kod boʻlmasin.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims ?? null;

  const session: SessionHints | null = claims
    ? {
        role: isRole(claims.user_role) ? claims.user_role : null,
        mustChangePassword:
          typeof claims.must_change_password === "boolean" ? claims.must_change_password : null,
      }
    : null;

  const decision = decideRoute(request.nextUrl.pathname, request.nextUrl.search, session);
  if (decision.type === "next") return response;

  // Yoʻnaltirishda yangilangan sessiya cookie'lari yoʻqolmasligi kerak.
  const redirect = NextResponse.redirect(new URL(decision.to, request.url));
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  Object.entries(cacheHeaders).forEach(([name, value]) => redirect.headers.set(name, value));
  return redirect;
}
