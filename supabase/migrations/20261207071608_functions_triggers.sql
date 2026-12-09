-- =====================================================================
-- LMS · 0200 · Yordamchi funksiyalar, yaxlitlik triggerlari, auth,
--              audit va login cheklovi
-- ---------------------------------------------------------------------
-- Qoidalar:
--   * private.* funksiyalar API orqali chaqirilmaydi (private sxema
--     Data API'da ochilmagan), lekin RLS siyosatlari ularni ishlatadi.
--   * Barcha SECURITY DEFINER funksiyalarda search_path = '' va to'liq
--     nomlar (public.x, auth.uid()).
--   * Biznes-qoida xatolari 'LMS:<kalit>' ko'rinishida — frontend uni
--     i18n xabariga aylantiradi. Ruxsat xatolari errcode 42501 bilan.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Umumiy yordamchilar
-- ---------------------------------------------------------------------
create or replace function private.tg_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function private.try_uuid(p_value text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p_value::uuid;
exception when others then
  return null;
end;
$$;

-- Yo'l (path) aynan shu papka ichidagi bitta fayl ekanini tekshiradi.
create or replace function private.path_in_folder(p_path text, p_folder text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_path is not null
     and left(p_path, length(p_folder)) = p_folder
     and length(p_path) > length(p_folder)
     and position('/' in substr(p_path, length(p_folder) + 1)) = 0
     and position('..' in p_path) = 0
$$;

-- Fayl nomini ko'rsatish uchun tozalash (yo'l belgilarini va boshqaruv
-- belgilarini olib tashlaydi, uzunlikni cheklaydi; kirill/lotin harflar qoladi).
create or replace function private.sanitize_filename(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    nullif(
      left(
        regexp_replace(
          regexp_replace(btrim(coalesce(p_name, '')), '[[:cntrl:]/\\:*?"<>|]+', '_', 'g'),
          '^[.\s_]+', ''),
        200),
      ''),
    'fayl')
$$;

-- ---------------------------------------------------------------------
-- 2. Joriy foydalanuvchi konteksti (RLS uchun)
-- ---------------------------------------------------------------------
-- Rol faqat: profil faol, parol almashtirilgan va markazi faol bo'lsa
-- qaytadi. Aks holda NULL => RLS hech narsa ko'rsatmaydi.
create or replace function private.my_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  left join public.organizations o on o.id = p.organization_id
  where p.id = auth.uid()
    and p.status = 'active'
    and not p.must_change_password
    and (p.role = 'super_admin' or o.status = 'active')
$$;

create or replace function private.my_org_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.organization_id from public.profiles p where p.id = auth.uid()
$$;

create or replace function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.my_role() = 'super_admin', false)
$$;

-- Faol markaz admini bo'lsa — uning markazi, aks holda NULL.
create or replace function private.admin_org_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.my_role() = 'admin' then private.my_org_id() end
$$;

-- Istalgan faol foydalanuvchining markazi (super admin uchun NULL).
create or replace function private.active_org_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.my_role() is not null then private.my_org_id() end
$$;

-- O'qituvchi a'zo bo'lgan guruhlar
create or replace function private.my_teacher_group_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select gm.group_id
  from public.group_members gm
  where gm.user_id = auth.uid()
    and gm.member_role = 'teacher'
    and private.my_role() = 'teacher'
$$;

-- O'quvchi a'zo bo'lgan guruhlar
create or replace function private.my_student_group_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select gm.group_id
  from public.group_members gm
  where gm.user_id = auth.uid()
    and gm.member_role = 'student'
    and private.my_role() = 'student'
$$;

-- O'qituvchi TAHRIRLAY oladigan kurslar (course_teachers)
create or replace function private.my_editable_course_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select ct.course_id
  from public.course_teachers ct
  where ct.teacher_id = auth.uid()
    and private.my_role() = 'teacher'
$$;

-- O'qituvchi KO'RA oladigan kurslar: tahrirlaydiganlari + o'z guruhlariga biriktirilganlar
create or replace function private.my_teacher_course_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select ct.course_id
  from public.course_teachers ct
  where ct.teacher_id = auth.uid()
    and private.my_role() = 'teacher'
  union
  select cg.course_id
  from public.course_groups cg
  join public.group_members gm on gm.group_id = cg.group_id
  where gm.user_id = auth.uid()
    and gm.member_role = 'teacher'
    and private.my_role() = 'teacher'
$$;

-- O'quvchiga ochiq kurslar: o'z guruhiga biriktirilgan VA chop etilgan
create or replace function private.my_student_course_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select distinct cg.course_id
  from public.group_members gm
  join public.course_groups cg on cg.group_id = gm.group_id
  join public.courses c on c.id = cg.course_id and c.status = 'published'
  where gm.user_id = auth.uid()
    and gm.member_role = 'student'
    and private.my_role() = 'student'
$$;

-- O'quvchiga ochiq darslar: ochiq kursdagi nashr qilingan darslar
create or replace function private.my_student_lesson_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select l.id
  from public.lessons l
  where l.is_published
    and l.course_id in (select private.my_student_course_ids())
$$;

-- O'qituvchi kuzatadigan (kurs, o'quvchi) juftliklari:
-- o'qituvchi a'zo bo'lgan guruhdagi o'quvchilar × shu guruhga biriktirilgan kurslar.
-- (Sizning qaroringiz: o'qituvchi faqat o'z guruhidagilarni ko'radi.)
create or replace function private.my_supervised_pairs()
returns table (course_id uuid, student_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct cg.course_id, gs.user_id
  from public.group_members gt
  join public.group_members gs on gs.group_id = gt.group_id and gs.member_role = 'student'
  join public.course_groups cg on cg.group_id = gt.group_id
  where gt.user_id = auth.uid()
    and gt.member_role = 'teacher'
    and private.my_role() = 'teacher'
$$;

-- O'qituvchi/o'quvchiga ko'rinadigan boshqa profillar
create or replace function private.my_visible_profile_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  -- o'qituvchi: o'z guruhlaridagi barcha a'zolar
  select gm.user_id from public.group_members gm
  where gm.group_id in (select private.my_teacher_group_ids())
  union
  -- o'qituvchi: o'zi tahrirlaydigan kurslardagi hamkasblar
  select ct.teacher_id from public.course_teachers ct
  where ct.course_id in (select private.my_editable_course_ids())
  union
  -- o'quvchi: o'z guruhlarining o'qituvchilari
  select gm.user_id from public.group_members gm
  where gm.group_id in (select private.my_student_group_ids())
    and gm.member_role = 'teacher'
  union
  -- o'quvchi: o'z kurslarining o'qituvchilari
  select ct.teacher_id from public.course_teachers ct
  where ct.course_id in (select private.my_student_course_ids())
  union
  -- o'quvchi: uning ishini baholaganlar
  select g.graded_by from public.grades g
  where g.student_id = auth.uid()
    and g.graded_by is not null
    and private.my_role() = 'student'
$$;

-- Kursni tahrirlash huquqi (super admin, markaz admini, kurs o'qituvchisi)
create or replace function private.can_edit_course(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.courses c
    where c.id = p_course_id
      and (
        private.is_super_admin()
        or c.organization_id = private.admin_org_id()
        or c.id in (select private.my_editable_course_ids())
      )
  )
$$;

-- O'quvchi ishini ko'rish/baholash huquqi
create or replace function private.can_supervise(p_course_id uuid, p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_super_admin()
      or exists (
        select 1 from public.courses c
        where c.id = p_course_id
          and c.organization_id = private.admin_org_id()
      )
      or exists (
        select 1 from private.my_supervised_pairs() sp
        where sp.course_id = p_course_id
          and sp.student_id = p_student_id
      )
$$;

-- Foydalanuvchilarni boshqarish huquqi:
--   super admin -> istalgan markazdagi admin/o'qituvchi/o'quvchi;
--   admin       -> faqat o'z markazidagi o'qituvchi/o'quvchi;
--   super admin rolini hech kim boshqarmaydi (faqat skript orqali).
create or replace function private.can_manage(p_org uuid, p_role public.user_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_role = 'super_admin' then false
    when private.is_super_admin() then p_org is not null
    when private.admin_org_id() is not null
      then p_role in ('teacher', 'student') and p_org = private.admin_org_id()
    else false
  end
$$;

-- ---------------------------------------------------------------------
-- 3. Yaxlitlik triggerlari (hosila ustunlar + markazlararo himoya)
-- ---------------------------------------------------------------------
create or replace function private.tg_profiles_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.organization_id is distinct from old.organization_id then
    raise exception 'LMS:organization_immutable' using errcode = 'P0001';
  end if;
  if new.role is distinct from old.role then
    raise exception 'LMS:role_immutable' using errcode = 'P0001';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function private.tg_org_owned_fill()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.created_by := auth.uid();
    end if;
  elsif new.organization_id is distinct from old.organization_id then
    raise exception 'LMS:organization_immutable' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create or replace function private.tg_courses_fill()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.created_by := auth.uid();
    end if;
  elsif new.organization_id is distinct from old.organization_id then
    raise exception 'LMS:organization_immutable' using errcode = 'P0001';
  end if;

  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    new.published_at := now();
  end if;

  if new.cover_path is not null
     and not private.path_in_folder(new.cover_path, new.organization_id::text || '/' || new.id::text || '/') then
    raise exception 'LMS:invalid_file_path' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create or replace function private.tg_organizations_fill()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  new.code := lower(btrim(new.code));
  return new;
end;
$$;

create or replace function private.tg_app_settings_fill()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select coalesce(array_agg(distinct lower(btrim(e))), '{}')
    into new.allowed_extensions
    from unnest(new.allowed_extensions) as e
   where btrim(e) ~ '^[A-Za-z0-9]{1,10}$';
  if cardinality(new.allowed_extensions) = 0 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  new.updated_at := now();
  return new;
end;
$$;

create or replace function private.tg_group_members_fill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group_org uuid;
  v_user_org  uuid;
  v_user_role public.user_role;
begin
  select g.organization_id into v_group_org from public.groups g where g.id = new.group_id;
  select p.organization_id, p.role into v_user_org, v_user_role
    from public.profiles p where p.id = new.user_id;
  if v_group_org is null or v_user_role is null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if v_user_org is distinct from v_group_org then
    raise exception 'LMS:cross_org_link' using errcode = 'P0001';
  end if;
  if v_user_role not in ('teacher', 'student') then
    raise exception 'LMS:invalid_member_role' using errcode = 'P0001';
  end if;
  new.organization_id := v_group_org;
  new.member_role := v_user_role::text::public.group_member_role;
  if tg_op = 'INSERT' then
    new.added_by := coalesce(auth.uid(), new.added_by);
  end if;
  return new;
end;
$$;

create or replace function private.tg_course_groups_fill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_course_org uuid;
  v_group_org  uuid;
begin
  select c.organization_id into v_course_org from public.courses c where c.id = new.course_id;
  select g.organization_id into v_group_org  from public.groups g  where g.id = new.group_id;
  if v_course_org is null or v_group_org is null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if v_course_org <> v_group_org then
    raise exception 'LMS:cross_org_link' using errcode = 'P0001';
  end if;
  new.organization_id := v_course_org;
  if tg_op = 'INSERT' then
    new.added_by := coalesce(auth.uid(), new.added_by);
  end if;
  return new;
end;
$$;

create or replace function private.tg_course_teachers_fill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_course_org uuid;
  v_user_org   uuid;
  v_user_role  public.user_role;
begin
  select c.organization_id into v_course_org from public.courses c where c.id = new.course_id;
  select p.organization_id, p.role into v_user_org, v_user_role
    from public.profiles p where p.id = new.teacher_id;
  if v_course_org is null or v_user_role is null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if v_user_org is distinct from v_course_org then
    raise exception 'LMS:cross_org_link' using errcode = 'P0001';
  end if;
  if v_user_role <> 'teacher' then
    raise exception 'LMS:not_a_teacher' using errcode = 'P0001';
  end if;
  new.organization_id := v_course_org;
  if tg_op = 'INSERT' then
    new.added_by := coalesce(auth.uid(), new.added_by);
  end if;
  return new;
end;
$$;

create or replace function private.tg_modules_fill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  if tg_op = 'UPDATE' and new.course_id is distinct from old.course_id then
    raise exception 'LMS:cross_course_move' using errcode = 'P0001';
  end if;
  select c.organization_id into v_org from public.courses c where c.id = new.course_id;
  if v_org is null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  new.organization_id := v_org;
  return new;
end;
$$;

create or replace function private.tg_topics_fill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_course uuid;
  v_org    uuid;
begin
  select m.course_id, m.organization_id into v_course, v_org
    from public.modules m where m.id = new.module_id;
  if v_course is null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and v_course is distinct from old.course_id then
    raise exception 'LMS:cross_course_move' using errcode = 'P0001';
  end if;
  new.course_id := v_course;
  new.organization_id := v_org;
  return new;
end;
$$;

create or replace function private.tg_lessons_fill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_course uuid;
  v_org    uuid;
begin
  select t.course_id, t.organization_id into v_course, v_org
    from public.topics t where t.id = new.topic_id;
  if v_course is null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and v_course is distinct from old.course_id then
    raise exception 'LMS:cross_course_move' using errcode = 'P0001';
  end if;
  new.course_id := v_course;
  new.organization_id := v_org;
  if tg_op = 'INSERT' and auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  if new.video_path is not null
     and not private.path_in_folder(
           new.video_path, v_org::text || '/' || v_course::text || '/' || new.id::text || '/') then
    raise exception 'LMS:invalid_file_path' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create or replace function private.tg_lesson_materials_fill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_course uuid;
  v_org    uuid;
begin
  select l.course_id, l.organization_id into v_course, v_org
    from public.lessons l where l.id = new.lesson_id;
  if v_course is null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and v_course is distinct from old.course_id then
    raise exception 'LMS:cross_course_move' using errcode = 'P0001';
  end if;
  new.course_id := v_course;
  new.organization_id := v_org;
  if tg_op = 'INSERT' and auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  if new.kind = 'file'
     and not private.path_in_folder(
           new.storage_path, v_org::text || '/' || v_course::text || '/' || new.lesson_id::text || '/') then
    raise exception 'LMS:invalid_file_path' using errcode = 'P0001';
  end if;
  if new.file_name is not null then
    new.file_name := private.sanitize_filename(new.file_name);
  end if;
  return new;
end;
$$;

create or replace function private.tg_assignments_fill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_course uuid;
  v_org    uuid;
  s        public.app_settings%rowtype;
begin
  select l.course_id, l.organization_id into v_course, v_org
    from public.lessons l where l.id = new.lesson_id;
  if v_course is null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and v_course is distinct from old.course_id then
    raise exception 'LMS:cross_course_move' using errcode = 'P0001';
  end if;
  new.course_id := v_course;
  new.organization_id := v_org;
  if tg_op = 'INSERT' and auth.uid() is not null then
    new.created_by := auth.uid();
  end if;

  -- Fayl turlari: kichik harf, takrorsiz, platforma ro'yxatining ichida
  select coalesce(array_agg(distinct lower(btrim(e))), '{}')
    into new.allowed_extensions
    from unnest(new.allowed_extensions) as e
   where btrim(e) <> '';
  select * into s from public.app_settings where id;
  if not (new.allowed_extensions <@ s.allowed_extensions) then
    raise exception 'LMS:extension_not_allowed' using errcode = 'P0001';
  end if;
  if new.max_file_size_mb > s.max_upload_mb then
    raise exception 'LMS:file_size_limit_exceeded' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create or replace function private.tg_lesson_progress_fill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select l.course_id, l.organization_id into new.course_id, new.organization_id
    from public.lessons l where l.id = new.lesson_id;
  if new.course_id is null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create or replace function private.tg_submissions_fill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select a.course_id, a.organization_id into new.course_id, new.organization_id
    from public.assignments a where a.id = new.assignment_id;
  if new.course_id is null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create or replace function private.tg_submission_files_fill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select s.assignment_id, s.student_id, s.course_id, s.organization_id
    into new.assignment_id, new.student_id, new.course_id, new.organization_id
    from public.submissions s where s.id = new.submission_id;
  if new.assignment_id is null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if not private.path_in_folder(
           new.storage_path,
           new.organization_id::text || '/' || new.student_id::text || '/' || new.assignment_id::text || '/') then
    raise exception 'LMS:invalid_file_path' using errcode = 'P0001';
  end if;
  new.file_name := private.sanitize_filename(new.file_name);
  return new;
end;
$$;

create or replace function private.tg_grades_fill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max numeric;
begin
  select s.assignment_id, s.student_id, s.course_id, s.organization_id
    into new.assignment_id, new.student_id, new.course_id, new.organization_id
    from public.submissions s where s.id = new.submission_id;
  if new.assignment_id is null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  select a.max_score into v_max from public.assignments a where a.id = new.assignment_id;
  if new.score is not null and new.score > v_max then
    raise exception 'LMS:score_out_of_range' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

-- Baho qo'yilganda topshirish holatini sinxronlash
create or replace function private.tg_grades_sync_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.submissions
     set status = new.decision::text::public.submission_status
   where id = new.submission_id
     and status is distinct from new.decision::text::public.submission_status;
  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Supabase Auth bilan bog'lanish
-- ---------------------------------------------------------------------
-- Auth foydalanuvchisi yaratilganda profil avtomatik yaratiladi.
-- Rol va markaz faqat app_metadata'dan olinadi (uni faqat server —
-- secret key bilan — yozadi; foydalanuvchi o'zgartira olmaydi).
-- app_metadata: { lms_role, organization_id, full_name, created_by, must_change_password }
create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta       jsonb := coalesce(new.raw_app_meta_data, '{}'::jsonb);
  v_role       public.user_role;
  v_org        uuid;
  v_username   text := lower(split_part(new.email, '@', 1));
  v_full_name  text;
begin
  if not (v_meta ? 'lms_role') then
    raise exception 'LMS:missing_role_metadata' using errcode = 'P0001';
  end if;
  v_role := (v_meta ->> 'lms_role')::public.user_role;
  v_org := private.try_uuid(v_meta ->> 'organization_id');
  v_full_name := coalesce(nullif(btrim(v_meta ->> 'full_name'), ''), v_username);

  if v_role = 'super_admin' then
    v_org := null;
  elsif v_org is null
     or not exists (select 1 from public.organizations o where o.id = v_org and o.status = 'active') then
    raise exception 'LMS:organization_required' using errcode = 'P0001';
  end if;

  insert into public.profiles (id, organization_id, username, full_name, role, must_change_password, created_by)
  values (
    new.id, v_org, v_username, v_full_name, v_role,
    coalesce((v_meta ->> 'must_change_password')::boolean, true),
    private.try_uuid(v_meta ->> 'created_by'));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_auth_user();

-- Login (username) o'zgartirilganda server auth email'ni yangilaydi,
-- bu trigger esa profildagi username'ni moslashtiradi.
create or replace function private.handle_auth_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email and new.email is not null then
    update public.profiles
       set username = lower(split_part(new.email, '@', 1))
     where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function private.handle_auth_user_email_change();

-- Parol haqiqatan o'zgarganda (foydalanuvchi o'zi yoki Auth Admin API orqali)
-- "parolni almashtirish shart" belgisi olib tashlanadi. Foydalanuvchi bu
-- belgini parolni almashtirmasdan olib tashlay olmaydi.
-- Admin parolni tiklaganda tartib: avval yangi vaqtinchalik parol
-- o'rnatiladi, KEYIN public.admin_flag_password_reset() belgini qo'yadi.
create or replace function private.handle_auth_user_password_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    update public.profiles
       set must_change_password = false
     where id = new.id
       and must_change_password;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_password_changed
  after update of encrypted_password on auth.users
  for each row execute function private.handle_auth_user_password_change();

-- Custom Access Token Hook: JWT'ga user_role, org_id, must_change_password
-- qo'shadi va bloklangan / arxivlangan / markazi to'xtatilgan foydalanuvchiga
-- token bermaydi (kirish va tokenni yangilash ikkalasi ham to'xtaydi).
-- Dashboard: Authentication -> Hooks -> Custom Access Token -> shu funksiya.
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_claims      jsonb := coalesce(event -> 'claims', '{}'::jsonb);
  v_role        public.user_role;
  v_status      public.user_status;
  v_must_change boolean;
  v_org         uuid;
  v_org_status  public.org_status;
begin
  select p.role, p.status, p.must_change_password, p.organization_id, o.status
    into v_role, v_status, v_must_change, v_org, v_org_status
    from public.profiles p
    left join public.organizations o on o.id = p.organization_id
   where p.id = private.try_uuid(event ->> 'user_id');

  if v_role is null then
    return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'LMS:no_profile'));
  end if;
  if v_status <> 'active' then
    return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'LMS:account_' || v_status::text));
  end if;
  if v_role <> 'super_admin' and v_org_status is distinct from 'active' then
    return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'LMS:organization_suspended'));
  end if;

  v_claims := v_claims || jsonb_build_object(
    'user_role', v_role,
    'org_id', v_org,
    'must_change_password', v_must_change);
  return jsonb_set(event, '{claims}', v_claims);
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Audit log
-- ---------------------------------------------------------------------
create or replace function private.write_audit(
  p_action      text,
  p_entity_type text,
  p_entity_id   text,
  p_org_id      uuid,
  p_details     jsonb,
  p_actor_id    uuid default null,
  p_ip          inet default null,
  p_user_agent  text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor    uuid := coalesce(p_actor_id, auth.uid());
  v_username text;
  v_role     public.user_role;
begin
  if v_actor is not null then
    select p.username, p.role into v_username, v_role from public.profiles p where p.id = v_actor;
    if v_username is null then
      v_actor := null;
    end if;
  end if;
  insert into public.audit_logs
    (organization_id, actor_id, actor_username, actor_role, action, entity_type, entity_id, details, ip, user_agent)
  values
    (p_org_id, v_actor, v_username, v_role, p_action, p_entity_type, left(p_entity_id, 200),
     coalesce(p_details, '{}'::jsonb), p_ip, left(p_user_agent, 500));
end;
$$;

-- Umumiy audit trigger: INSERT/DELETE — butun qator, UPDATE — faqat
-- o'zgargan maydonlar (eski/yangi). Trigger argumentlari — e'tiborsiz
-- qoldiriladigan ustunlar.
create or replace function private.tg_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ignore  text[] := array['updated_at', 'created_at'] || coalesce(tg_argv::text[], '{}'::text[]);
  v_old     jsonb;
  v_new     jsonb;
  v_row     jsonb;
  v_changes jsonb;
  v_entity  text;
  v_org     uuid;
  v_actor   uuid := auth.uid();
begin
  if tg_op in ('UPDATE', 'DELETE') then
    v_old := to_jsonb(old) - v_ignore;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    v_new := to_jsonb(new) - v_ignore;
  end if;
  v_row := coalesce(v_new, v_old);

  if tg_op = 'UPDATE' then
    select jsonb_object_agg(n.key, jsonb_build_object('old', v_old -> n.key, 'new', n.value))
      into v_changes
      from jsonb_each(v_new) as n
     where (v_old -> n.key) is distinct from n.value;
    if v_changes is null then
      return null;   -- ahamiyatli o'zgarish yo'q
    end if;
  else
    v_changes := v_row;
  end if;

  v_entity := coalesce(
    v_row ->> 'id',
    concat_ws(':', v_row ->> 'group_id', v_row ->> 'course_id', v_row ->> 'user_id', v_row ->> 'teacher_id'));
  v_org := case
    when tg_table_name = 'organizations' then private.try_uuid(v_row ->> 'id')
    else private.try_uuid(v_row ->> 'organization_id')
  end;
  -- Profil server (secret key) orqali yaratilganda aktor — uni yaratgan admin
  if v_actor is null and tg_table_name = 'profiles' and tg_op = 'INSERT' then
    v_actor := private.try_uuid(v_row ->> 'created_by');
  end if;

  perform private.write_audit(
    tg_table_name || '.' || lower(tg_op), tg_table_name, v_entity, v_org, v_changes, v_actor);
  return null;
end;
$$;

-- Server (secret key) bajaradigan amallar uchun: login, parol tiklash,
-- foydalanuvchini o'chirish va h.k. Faqat service_role chaqira oladi.
create or replace function public.log_audit_event(
  p_actor_id        uuid,
  p_action          text,
  p_entity_type     text,
  p_entity_id       text,
  p_organization_id uuid,
  p_details         jsonb default '{}'::jsonb,
  p_ip              inet default null,
  p_user_agent      text default null)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  select private.write_audit(
    p_action, p_entity_type, p_entity_id, p_organization_id, p_details, p_actor_id, p_ip, p_user_agent)
$$;

-- ---------------------------------------------------------------------
-- 6. Login urinishlarini cheklash (server login action'i chaqiradi)
-- ---------------------------------------------------------------------
-- Qaytaradi: necha soniya kutish kerak (0 = kirishga ruxsat).
--   * login bo'yicha: oxirgi muvaffaqiyatdan keyin N ta xato -> M daqiqa blok;
--   * IP bo'yicha: 15 daqiqada K ta xato -> vaqtincha blok (maktab NAT'i
--     hisobga olingan holda K katta).
create or replace function public.login_guard(p_username text, p_ip inet)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s              public.app_settings%rowtype;
  v_username     text := left(lower(btrim(coalesce(p_username, ''))), 64);
  v_last_success timestamptz;
  v_fail_count   integer;
  v_last_fail    timestamptz;
  v_wait         integer := 0;
begin
  select * into s from public.app_settings where id;

  select max(la.created_at) into v_last_success
    from private.login_attempts la
   where la.username = v_username and la.success;

  select count(*), max(la.created_at) into v_fail_count, v_last_fail
    from private.login_attempts la
   where la.username = v_username
     and not la.success
     and la.created_at > greatest(coalesce(v_last_success, '-infinity'::timestamptz),
                                  now() - make_interval(mins => s.login_lock_minutes));
  if v_fail_count >= s.login_max_failures then
    v_wait := greatest(v_wait, ceil(extract(epoch from
      (v_last_fail + make_interval(mins => s.login_lock_minutes) - now())))::integer);
  end if;

  if p_ip is not null then
    select count(*), max(la.created_at) into v_fail_count, v_last_fail
      from private.login_attempts la
     where la.ip = p_ip
       and not la.success
       and la.created_at > now() - interval '15 minutes';
    if v_fail_count >= s.login_ip_max_failures then
      v_wait := greatest(v_wait, ceil(extract(epoch from
        (v_last_fail + interval '15 minutes' - now())))::integer);
    end if;
  end if;

  return greatest(v_wait, 0);
end;
$$;

create or replace function public.login_record(p_username text, p_ip inet, p_success boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_username text := left(lower(btrim(coalesce(p_username, ''))), 64);
begin
  insert into private.login_attempts (username, ip, success) values (v_username, p_ip, p_success);
  if p_success then
    update public.profiles set last_login_at = now() where username = v_username;
  end if;
  -- eski yozuvlarni vaqti-vaqti bilan tozalash
  if random() < 0.02 then
    delete from private.login_attempts where created_at < now() - interval '7 days';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 7. Triggerlarni ulash
-- ---------------------------------------------------------------------
create trigger organizations_fill before insert or update on public.organizations
  for each row execute function private.tg_organizations_fill();
create trigger organizations_updated_at before update on public.organizations
  for each row execute function private.tg_set_updated_at();

create trigger app_settings_fill before insert or update on public.app_settings
  for each row execute function private.tg_app_settings_fill();

create trigger profiles_guard before update on public.profiles
  for each row execute function private.tg_profiles_guard();

create trigger groups_fill before insert or update on public.groups
  for each row execute function private.tg_org_owned_fill();
create trigger groups_updated_at before update on public.groups
  for each row execute function private.tg_set_updated_at();

create trigger group_members_fill before insert or update on public.group_members
  for each row execute function private.tg_group_members_fill();

create trigger courses_fill before insert or update on public.courses
  for each row execute function private.tg_courses_fill();
create trigger courses_updated_at before update on public.courses
  for each row execute function private.tg_set_updated_at();

create trigger course_groups_fill before insert or update on public.course_groups
  for each row execute function private.tg_course_groups_fill();
create trigger course_teachers_fill before insert or update on public.course_teachers
  for each row execute function private.tg_course_teachers_fill();

create trigger modules_fill before insert or update on public.modules
  for each row execute function private.tg_modules_fill();
create trigger modules_updated_at before update on public.modules
  for each row execute function private.tg_set_updated_at();

create trigger topics_fill before insert or update on public.topics
  for each row execute function private.tg_topics_fill();
create trigger topics_updated_at before update on public.topics
  for each row execute function private.tg_set_updated_at();

create trigger lessons_fill before insert or update on public.lessons
  for each row execute function private.tg_lessons_fill();
create trigger lessons_updated_at before update on public.lessons
  for each row execute function private.tg_set_updated_at();

create trigger lesson_materials_fill before insert or update on public.lesson_materials
  for each row execute function private.tg_lesson_materials_fill();
create trigger lesson_materials_updated_at before update on public.lesson_materials
  for each row execute function private.tg_set_updated_at();

create trigger assignments_fill before insert or update on public.assignments
  for each row execute function private.tg_assignments_fill();
create trigger assignments_updated_at before update on public.assignments
  for each row execute function private.tg_set_updated_at();

create trigger lesson_progress_fill before insert or update on public.lesson_progress
  for each row execute function private.tg_lesson_progress_fill();

create trigger submissions_fill before insert or update on public.submissions
  for each row execute function private.tg_submissions_fill();

create trigger submission_files_fill before insert or update on public.submission_files
  for each row execute function private.tg_submission_files_fill();

create trigger grades_fill before insert or update on public.grades
  for each row execute function private.tg_grades_fill();
create trigger grades_sync_status after insert or update of decision on public.grades
  for each row execute function private.tg_grades_sync_status();

-- Audit: xavfsizlik va boshqaruv uchun muhim jadvallar
create trigger audit_organizations after insert or update or delete on public.organizations
  for each row execute function private.tg_audit();
create trigger audit_profiles after insert or update or delete on public.profiles
  for each row execute function private.tg_audit('locale', 'last_login_at');
create trigger audit_groups after insert or update or delete on public.groups
  for each row execute function private.tg_audit();
create trigger audit_group_members after insert or delete on public.group_members
  for each row execute function private.tg_audit();
create trigger audit_courses after insert or update or delete on public.courses
  for each row execute function private.tg_audit('description');
create trigger audit_course_groups after insert or delete on public.course_groups
  for each row execute function private.tg_audit();
create trigger audit_course_teachers after insert or delete on public.course_teachers
  for each row execute function private.tg_audit();
create trigger audit_grades after insert or update or delete on public.grades
  for each row execute function private.tg_audit();
create trigger audit_app_settings after update on public.app_settings
  for each row execute function private.tg_audit('updated_by');

-- ---------------------------------------------------------------------
-- 8. Funksiyalarga ruxsatlar
-- ---------------------------------------------------------------------
-- PostgreSQL har bir yangi funksiyaga EXECUTE TO PUBLIC beradi — avval
-- hammasini yopamiz, keyin kerakli rollarga aniq ochamiz.
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;
revoke execute on all functions in schema private from public, anon, authenticated;
-- RLS va Storage siyosatlari chaqiradigan yordamchilargina authenticated'ga ochiq
grant execute on function
  private.try_uuid(text),
  private.path_in_folder(text, text),
  private.my_role(),
  private.my_org_id(),
  private.is_super_admin(),
  private.admin_org_id(),
  private.active_org_id(),
  private.my_teacher_group_ids(),
  private.my_student_group_ids(),
  private.my_editable_course_ids(),
  private.my_teacher_course_ids(),
  private.my_student_course_ids(),
  private.my_student_lesson_ids(),
  private.my_supervised_pairs(),
  private.my_visible_profile_ids(),
  private.can_edit_course(uuid),
  private.can_supervise(uuid, uuid),
  private.can_manage(uuid, public.user_role)
to authenticated;
grant execute on all functions in schema private to service_role;

revoke execute on function public.custom_access_token_hook(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;

revoke execute on function public.log_audit_event(uuid, text, text, text, uuid, jsonb, inet, text) from public, anon, authenticated;
revoke execute on function public.login_guard(text, inet) from public, anon, authenticated;
revoke execute on function public.login_record(text, inet, boolean) from public, anon, authenticated;
grant execute on function public.log_audit_event(uuid, text, text, text, uuid, jsonb, inet, text) to service_role;
grant execute on function public.login_guard(text, inet) to service_role;
grant execute on function public.login_record(text, inet, boolean) to service_role;
