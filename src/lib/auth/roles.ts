import type { Enums } from "@/types/database";

export type Role = Enums<"user_role">;

export const ROLES: readonly Role[] = ["super_admin", "admin", "teacher", "student"];

export const ROLE_HOME: Record<Role, string> = {
  super_admin: "/platform",
  admin: "/admin",
  teacher: "/teacher",
  student: "/student",
};

/** Har bir boʻlimga kirish huquqi bor rollar. */
const SECTION_ROLES: ReadonlyArray<readonly [prefix: string, roles: readonly Role[]]> = [
  ["/platform", ["super_admin"]],
  ["/admin", ["admin"]],
  ["/teacher", ["teacher"]],
  ["/student", ["student"]],
];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function homeForRole(role: Role): string {
  return ROLE_HOME[role];
}

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** Yoʻl uchun talab qilinadigan rollar; null — rolga bogʻliq emas (masalan /profile). */
export function requiredRolesForPath(pathname: string): readonly Role[] | null {
  const section = SECTION_ROLES.find(([prefix]) => matchesPrefix(pathname, prefix));
  return section ? section[1] : null;
}

export function canAccessPath(role: Role, pathname: string): boolean {
  const roles = requiredRolesForPath(pathname);
  return roles === null || roles.includes(role);
}
