import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";
import { addDays } from "./reports";
import { searchPatterns } from "./filters";
import { tashkentDayStart, type AuditFilters } from "./report-filters";

export const AUDIT_PAGE_SIZE = 50;
export const AUDIT_EXPORT_LIMIT = 10_000;

export type AuditRow = {
  id: number;
  createdAt: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  actorId: string | null;
  actorRole: string | null;
  actorUsername: string | null;
  actorName: string | null;
  organizationId: string | null;
  organizationName: string | null;
  targetLabel: string | null;
  details: Json;
  ip: string | null;
};

type RawRow = Record<string, Json | undefined>;
const s = (value: Json | undefined): string | null => (typeof value === "string" && value !== "" ? value : null);

/** Audit jurnali (RLS: super admin — hammasi, admin — oʻz markazi). */
export async function searchAudit(
  filters: AuditFilters,
  page: { limit: number; offset: number },
): Promise<{ total: number; rows: AuditRow[] }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("audit_log_search", {
    p_from: filters.from ? tashkentDayStart(filters.from) : undefined,
    p_to: filters.to ? tashkentDayStart(addDays(filters.to, 1)) : undefined,
    p_category: filters.category,
    p_search: searchPatterns(filters.q),
    p_organization_id: filters.org || undefined,
    p_limit: page.limit,
    p_offset: page.offset,
  });
  if (error) throw new Error(error.message);
  const raw = (data ?? {}) as { total?: number; rows?: RawRow[] };
  return {
    total: Number(raw.total ?? 0),
    rows: (raw.rows ?? []).map((r) => ({
      id: Number(r.id),
      createdAt: String(r.created_at),
      action: String(r.action),
      entityType: s(r.entity_type),
      entityId: s(r.entity_id),
      actorId: s(r.actor_id),
      actorRole: s(r.actor_role),
      actorUsername: s(r.actor_username),
      actorName: s(r.actor_name),
      organizationId: s(r.organization_id),
      organizationName: s(r.organization_name),
      targetLabel: s(r.target_label),
      details: r.details ?? null,
      ip: s(r.ip),
    })),
  };
}
