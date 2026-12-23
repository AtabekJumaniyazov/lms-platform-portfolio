import { canAccessPath, homeForRole, isRole, type Role } from "./roles";

/** Kirish talab qilinmaydigan sahifalar. */
const PUBLIC_PATHS = new Set(["/login", "/inactive"]);
/** Parolni almashtirish majburiy boʻlsa ham ochiq qoladigan yoʻllar. */
const ALWAYS_ALLOWED_WHEN_SIGNED_IN = new Set(["/change-password", "/inactive", "/auth/signout"]);

export type SessionHints = {
  /** JWT'dagi rol (Custom Access Token Hook yoqilmagan boʻlsa — null). */
  role: Role | null;
  mustChangePassword: boolean | null;
};

export type RouteDecision = { type: "next" } | { type: "redirect"; to: string };

/** JWT claim'laridan yoʻnaltirish uchun kerakli ikki qiymat. */
export function sessionHints(claims: Record<string, unknown>): SessionHints {
  return {
    role: isRole(claims.user_role) ? claims.user_role : null,
    mustChangePassword: typeof claims.must_change_password === "boolean" ? claims.must_change_password : null,
  };
}

/**
 * Proxy uchun tezkor (optimistik) yoʻnaltirish qarori — faqat JWT claim'lariga
 * asoslanadi. Haqiqiy ruxsat tekshiruvi server komponentlarida va RLS'da.
 */
export function decideRoute(pathname: string, search: string, session: SessionHints | null): RouteDecision {
  if (!session) {
    if (PUBLIC_PATHS.has(pathname) || pathname === "/auth/signout") return { type: "next" };
    if (pathname === "/") return { type: "redirect", to: "/login" };
    const params = new URLSearchParams(search);
    params.delete("_rsc"); // Next.js ichki parametri — qaytish manziliga kerak emas
    const query = params.toString();
    const next = encodeURIComponent(`${pathname}${query ? `?${query}` : ""}`);
    return { type: "redirect", to: `/login?next=${next}` };
  }

  if (ALWAYS_ALLOWED_WHEN_SIGNED_IN.has(pathname)) return { type: "next" };

  if (session.mustChangePassword) return { type: "redirect", to: "/change-password" };

  const { role } = session;
  // Rol nomaʼlum boʻlsa (hook yoqilmagan), "/" sahifasi profilni bazadan oʻqib yoʻnaltiradi.
  if (pathname === "/login") return { type: "redirect", to: role ? homeForRole(role) : "/" };
  if (pathname === "/") return role ? { type: "redirect", to: homeForRole(role) } : { type: "next" };
  if (role && !canAccessPath(role, pathname)) {
    return { type: "redirect", to: homeForRole(role) };
  }
  return { type: "next" };
}

/**
 * Kirgandan keyingi yakuniy manzil. "/" orqali yoʻnaltirilsa brauzer manzili "/" boʻlib qoladi va menyuda
 * hech bir boʻlim faol koʻrinmaydi, shuning uchun proxy beradigan qaror shu yerda oldindan hisoblanadi.
 */
export function landingPath(next: string | null, session: SessionHints): string {
  const target = next ?? "/";
  const url = new URL(target, "http://localhost");
  const decision = decideRoute(url.pathname, url.search, session);
  return decision.type === "redirect" ? decision.to : target;
}

/** Login'dan keyin qaytish manzili: faqat shu saytdagi nisbiy yoʻl (open redirect'dan himoya). */
export function safeNextPath(next: unknown): string | null {
  if (typeof next !== "string" || next.length === 0 || next.length > 512) return null;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  try {
    const url = new URL(next, "http://localhost");
    if (url.origin !== "http://localhost") return null;
    if (url.pathname === "/login" || url.pathname.startsWith("/auth/")) return null;
    return `${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}
