import { StaffSetPage } from "@/components/arena/staff-pages";
import { requireRole } from "@/lib/auth/session";
import { m } from "@/i18n";
import { localizedMetadata } from "@/i18n/metadata";

export const generateMetadata = localizedMetadata(() => ({ title: m.arena.title }));

export default async function TeacherArenaSetRoute({ params, searchParams }: PageProps<"/teacher/arena/[setId]">) {
  const user = await requireRole("teacher");
  const { setId } = await params;
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const uuid = (v: string | undefined) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined);
  return (
    <StaffSetPage
      user={user}
      base="/teacher"
      setId={setId}
      params={{ group: uuid(one(sp.group)), student: uuid(one(sp.student)) }}
    />
  );
}
