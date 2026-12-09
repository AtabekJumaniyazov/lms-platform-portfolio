import type { NextRequest } from "next/server";
import { parseUserFilters } from "@/lib/data/filters";
import { listAllUsers } from "@/lib/data/users";
import { exportUser, fileName, xlsxResponse } from "@/lib/exports/respond";
import { searchParamsOf } from "@/lib/exports/params";
import { usersSheet } from "@/lib/exports/sheets";
import { m } from "@/i18n";

// Foydalanuvchilar roʻyxati (parollarsiz): admin — oʻz markazidagi oʻqituvchi va oʻquvchilar,
// super admin — administratorlar. Filtrlar sahifadagi bilan bir xil.
export async function GET(request: NextRequest) {
  const user = await exportUser("admin", "super_admin");
  if (user instanceof Response) return user;
  const filters = parseUserFilters(searchParamsOf(request));

  if (user.role === "admin") {
    const rows = await listAllUsers({
      roles: filters.role ? [filters.role] : ["teacher", "student"],
      organizationId: user.organizationId!,
      filters,
    });
    return xlsxResponse(
      [usersSheet(rows, { organization: false, groups: true })],
      fileName(m.exports.files.users),
      m.users.title,
    );
  }

  const rows = await listAllUsers({ roles: ["admin"], organizationId: filters.org || undefined, filters });
  return xlsxResponse(
    [usersSheet(rows, { organization: true, groups: false })],
    fileName(m.exports.files.admins),
    m.users.adminsTitle,
  );
}
