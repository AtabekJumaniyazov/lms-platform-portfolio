import type { NextRequest } from "next/server";
import { AUDIT_EXPORT_LIMIT, searchAudit } from "@/lib/data/audit";
import { parseAuditFilters } from "@/lib/data/report-filters";
import { exportUser, fileName, xlsxResponse } from "@/lib/exports/respond";
import { searchParamsOf } from "@/lib/exports/params";
import { auditSheet } from "@/lib/exports/sheets";
import { m } from "@/i18n";

// Audit jurnali: sahifadagi filtrlar bilan, eng koʻpi AUDIT_EXPORT_LIMIT ta yozuv (yangilari birinchi).
export async function GET(request: NextRequest) {
  const user = await exportUser("admin", "super_admin");
  if (user instanceof Response) return user;
  const filters = parseAuditFilters(searchParamsOf(request));
  if (user.role === "admin") filters.org = "";
  const { rows } = await searchAudit(filters, { limit: AUDIT_EXPORT_LIMIT, offset: 0 });
  return xlsxResponse(
    [auditSheet(rows, { organization: user.role === "super_admin" })],
    fileName(m.exports.files.audit),
    m.audit.title,
  );
}
