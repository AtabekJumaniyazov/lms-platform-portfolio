import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { homeForRole, isRole, type Role } from "./roles";
import type { Enums } from "@/types/database";

export type SessionUser = {
  id: string;
  username: string;
  fullName: string;
  role: Role;
  status: Enums<"user_status">;
  mustChangePassword: boolean;
  organizationId: string | null;
  organizationName: string | null;
  /** Super admin uchun doim true. */
  organizationActive: boolean;
  lastLoginAt: string | null;
  /** JWT'da rol bor-yoʻqligi — Custom Access Token Hook yoqilganini bildiradi. */
  tokenHasRole: boolean;
};

export type Session =
  | { kind: "anonymous" }
  /** Token bor, lekin profil topilmadi (oʻchirilgan foydalanuvchi). */
  | { kind: "orphan" }
  | { kind: "user"; user: SessionUser };

/**
 * Data Access Layer: joriy foydalanuvchini bir soʻrov davomida bir marta oʻqiydi.
 * JWT imzosi tekshiriladi (getClaims), profil esa bazadan RLS orqali olinadi —
 * holat va rol uchun yagona ishonchli manba shu.
 */
export const getSession = cache(async (): Promise<Session> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return { kind: "anonymous" };

  // profiles <-> organizations orasida ikki bog'lanish bor (a'zolik va created_by),
  // shuning uchun FK nomi aniq ko'rsatiladi.
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select(
      "id, username, full_name, role, status, must_change_password, organization_id, last_login_at, organization:organizations!profiles_organization_id_fkey(name, status)",
    )
    .eq("id", claims.sub)
    .maybeSingle();
  if (profileError) {
    // So'rov xatosi "hisob topilmadi" emas — jim o'tkazib yubormaymiz
    console.error("getSession profile:", profileError.code, profileError.message);
    throw new Error(`Profilni o'qib bo'lmadi (${profileError.code ?? "unknown"})`);
  }
  if (!profile || !isRole(profile.role)) return { kind: "orphan" };

  const org = profile.organization;
  return {
    kind: "user",
    user: {
      id: profile.id,
      username: profile.username,
      fullName: profile.full_name,
      role: profile.role,
      status: profile.status,
      mustChangePassword: profile.must_change_password,
      organizationId: profile.organization_id,
      organizationName: org?.name ?? null,
      organizationActive: profile.role === "super_admin" || org?.status === "active",
      lastLoginAt: profile.last_login_at,
      tokenHasRole: isRole(claims.user_role),
    },
  };
});

function inactiveReason(user: SessionUser): string {
  if (user.status !== "active") return user.status;
  return "suspended";
}

/** Faol, parolini almashtirgan foydalanuvchi. Aks holda tegishli sahifaga yoʻnaltiradi. */
export async function requireUser(): Promise<SessionUser> {
  const session = await getSession();
  if (session.kind === "anonymous") redirect("/login");
  if (session.kind === "orphan") redirect("/inactive");
  const { user } = session;
  if (user.mustChangePassword) redirect("/change-password");
  if (user.status !== "active" || !user.organizationActive) {
    redirect(`/inactive?reason=${inactiveReason(user)}`);
  }
  return user;
}

export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect(homeForRole(user.role));
  return user;
}
