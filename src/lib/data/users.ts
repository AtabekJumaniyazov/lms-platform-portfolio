import "server-only";
import type { Role } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import type { Enums } from "@/types/database";
import { PAGE_SIZE, searchPatterns, statusesFor, type UserListFilters } from "./filters";

export type UserListRow = {
  id: string;
  username: string;
  fullName: string;
  role: Role;
  status: Enums<"user_status">;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  organization: { id: string; name: string } | null;
  groups: { id: string; name: string }[];
};

export type UserList = { rows: UserListRow[]; total: number; page: number };

type UserQueryOptions = { roles: Role[]; organizationId?: string; filters: UserListFilters };

const USER_COLUMNS =
  "id, username, full_name, role, status, must_change_password, last_login_at, created_at, organization:organizations!profiles_organization_id_fkey(id, name), memberships:group_members!group_members_user_id_fkey(group:groups(id, name))";

async function queryUsers(options: UserQueryOptions, from: number, to: number) {
  const supabase = await createClient();
  const { filters } = options;
  let query = supabase
    .from("profiles")
    .select(USER_COLUMNS, { count: "exact" })
    .in("role", options.roles)
    .order("full_name")
    .order("id")
    .range(from, to);
  if (options.organizationId) query = query.eq("organization_id", options.organizationId);
  const statuses = statusesFor(filters.status);
  if (statuses) query = query.in("status", statuses);
  for (const pattern of searchPatterns(filters.q)) {
    query = query.or(`full_name.ilike."${pattern}",username.ilike."${pattern}"`);
  }
  return query;
}

type UserRowRaw = NonNullable<Awaited<ReturnType<typeof queryUsers>>["data"]>[number];

function toUserRow(p: UserRowRaw): UserListRow {
  return {
    id: p.id,
    username: p.username,
    fullName: p.full_name,
    role: p.role,
    status: p.status,
    mustChangePassword: p.must_change_password,
    lastLoginAt: p.last_login_at,
    createdAt: p.created_at,
    organization: p.organization,
    groups: p.memberships
      .map((mem) => mem.group)
      .filter((g): g is { id: string; name: string } => g !== null)
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/**
 * Foydalanuvchilar roʻyxati (RLS: super admin — hammasi, admin — oʻz markazi).
 * Qidiruv ism va login boʻyicha, sahifalab.
 */
export async function listUsers(options: UserQueryOptions): Promise<UserList> {
  const run = (page: number) => queryUsers(options, (page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  let page = options.filters.page;
  let response = await run(page);
  // Sahifa raqami roʻyxatdan oshib ketsa (masalan oʻchirishdan keyin) — birinchi sahifa
  if (response.error?.code === "PGRST103" && page > 1) {
    page = 1;
    response = await run(page);
  }
  if (response.error) throw new Error(response.error.message);

  const rows = response.data.map(toUserRow);
  return { rows, total: response.count ?? rows.length, page };
}

/** Excel uchun: filtrga mos barcha foydalanuvchilar (PostgREST 1000 qator chegarasi — boʻlaklab). */
export async function listAllUsers(options: UserQueryOptions, limit = 20_000): Promise<UserListRow[]> {
  const CHUNK = 1000;
  const rows: UserListRow[] = [];
  for (let from = 0; from < limit; from += CHUNK) {
    const { data, error } = await queryUsers(options, from, Math.min(from + CHUNK, limit) - 1);
    if (error) throw new Error(error.message);
    rows.push(...data.map(toUserRow));
    if (data.length < CHUNK) break;
  }
  return rows;
}

export type OrganizationOption = { id: string; name: string; status: Enums<"org_status"> };

/** Markazlar roʻyxati (tanlash maydonlari uchun). RLS: super admin — hammasi. */
export async function getOrganizationOptions(): Promise<OrganizationOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("organizations").select("id, name, status").order("name");
  if (error) throw new Error(error.message);
  return data;
}

export type OrganizationRow = {
  id: string;
  name: string;
  code: string;
  status: Enums<"org_status">;
  createdAt: string;
  admins: number;
  teachers: number;
  students: number;
  totalUsers: number;
};

export async function listOrganizations(): Promise<OrganizationRow[]> {
  const supabase = await createClient();
  const [orgs, counts] = await Promise.all([
    supabase.from("organizations").select("id, name, code, status, created_at").order("name"),
    supabase.rpc("organization_member_counts"),
  ]);
  if (orgs.error) throw new Error(orgs.error.message);
  if (counts.error) throw new Error(counts.error.message);
  const byOrg = new Map(counts.data.map((c) => [c.organization_id, c]));
  return orgs.data.map((o) => {
    const c = byOrg.get(o.id);
    return {
      id: o.id,
      name: o.name,
      code: o.code,
      status: o.status,
      createdAt: o.created_at,
      admins: c?.admins ?? 0,
      teachers: c?.teachers ?? 0,
      students: c?.students ?? 0,
      totalUsers: c?.total_users ?? 0,
    };
  });
}
