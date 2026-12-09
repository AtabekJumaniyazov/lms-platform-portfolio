-- =====================================================================
-- LMS · 0700 · Kurs kontentini boshqarish (3-bosqich)
-- ---------------------------------------------------------------------
-- Barcha funksiyalar SECURITY INVOKER: chaqiruvchining RLS siyosatlari va
-- ustun grantlari to'liq amal qiladi. Ular yangi huquq bermaydi — faqat
-- bir nechta yozuvni bitta tranzaksiyada bajaradi yoki hisoblaydi.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Kurs yaratish: kurs + o'qituvchilar + guruhlar bitta tranzaksiyada.
-- Ruxsat: courses / course_teachers / course_groups INSERT siyosatlari
-- (markaz admini — o'z markazida, super admin — istalgan markazda).
-- ---------------------------------------------------------------------
create or replace function public.create_course(
  p_organization_id uuid,
  p_title           text,
  p_description     text   default null,
  p_teacher_ids     uuid[] default '{}',
  p_group_ids       uuid[] default '{}')
returns uuid
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_teachers uuid[] := coalesce(p_teacher_ids, '{}');
  v_groups   uuid[] := coalesce(p_group_ids, '{}');
  v_id       uuid;
begin
  if p_organization_id is null
     or cardinality(v_teachers) > 50 or cardinality(v_groups) > 200
     or array_position(v_teachers, null) is not null
     or array_position(v_groups, null) is not null then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;

  insert into public.courses (organization_id, title, description)
  values (p_organization_id, btrim(p_title), nullif(btrim(coalesce(p_description, '')), ''))
  returning id into v_id;

  insert into public.course_teachers (course_id, teacher_id, organization_id)
  select distinct v_id, t, p_organization_id from unnest(v_teachers) as t;

  insert into public.course_groups (course_id, group_id, organization_id)
  select distinct v_id, g, p_organization_id from unnest(v_groups) as g;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Kurs o'qituvchilari / guruhlarini berilgan ro'yxatga moslash:
-- ro'yxatda yo'qlari olib tashlanadi, yangilari qo'shiladi.
-- Faqat markaz admini va super admin (o'qituvchi biriktira olmaydi).
-- ---------------------------------------------------------------------
create or replace function private.managed_course_org(p_course_id uuid)
returns uuid
language sql
stable
security invoker
set search_path = ''
as $$
  select c.organization_id
    from public.courses c
   where c.id = p_course_id
     and ((select private.is_super_admin()) or c.organization_id = (select private.admin_org_id()))
$$;

create or replace function public.set_course_teachers(p_course_id uuid, p_teacher_ids uuid[])
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_org uuid;
begin
  if p_course_id is null or p_teacher_ids is null or cardinality(p_teacher_ids) > 50
     or array_position(p_teacher_ids, null) is not null then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  v_org := private.managed_course_org(p_course_id);
  if v_org is null then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;

  delete from public.course_teachers ct
   where ct.course_id = p_course_id
     and not (ct.teacher_id = any (p_teacher_ids));

  insert into public.course_teachers (course_id, teacher_id, organization_id)
  select distinct p_course_id, t, v_org from unnest(p_teacher_ids) as t
  on conflict (course_id, teacher_id) do nothing;
end;
$$;

create or replace function public.set_course_groups(p_course_id uuid, p_group_ids uuid[])
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_org uuid;
begin
  if p_course_id is null or p_group_ids is null or cardinality(p_group_ids) > 200
     or array_position(p_group_ids, null) is not null then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  v_org := private.managed_course_org(p_course_id);
  if v_org is null then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;

  delete from public.course_groups cg
   where cg.course_id = p_course_id
     and not (cg.group_id = any (p_group_ids));

  insert into public.course_groups (course_id, group_id, organization_id)
  select distinct p_course_id, g, v_org from unnest(p_group_ids) as g
  on conflict (course_id, group_id) do nothing;
end;
$$;

-- ---------------------------------------------------------------------
-- Mundarijaga element qo'shish (oxiriga): modul -> kurs, mavzu -> modul,
-- dars -> mavzu. Yangi dars doim qoralama (nashr qilinmagan).
-- ---------------------------------------------------------------------
create or replace function public.add_outline_item(
  p_kind        text,
  p_parent_id   uuid,
  p_title       text,
  p_description text default null)
returns uuid
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_id    uuid;
  v_pos   integer;
  v_title text := btrim(coalesce(p_title, ''));
  v_desc  text := nullif(btrim(coalesce(p_description, '')), '');
begin
  if p_parent_id is null then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;

  case p_kind
    when 'module' then
      select coalesce(max(x.position) + 1, 0) into v_pos from public.modules x where x.course_id = p_parent_id;
      insert into public.modules (course_id, title, description, position)
      values (p_parent_id, v_title, v_desc, v_pos)
      returning id into v_id;
    when 'topic' then
      select coalesce(max(x.position) + 1, 0) into v_pos from public.topics x where x.module_id = p_parent_id;
      insert into public.topics (module_id, title, description, position)
      values (p_parent_id, v_title, v_desc, v_pos)
      returning id into v_id;
    when 'lesson' then
      select coalesce(max(x.position) + 1, 0) into v_pos from public.lessons x where x.topic_id = p_parent_id;
      insert into public.lessons (topic_id, title, position)
      values (p_parent_id, v_title, v_pos)
      returning id into v_id;
    else
      raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end case;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Kurslar ro'yxati uchun hisoblagichlar (faqat chaqiruvchiga ko'rinadigan
-- yozuvlar sanaladi).
-- ---------------------------------------------------------------------
create or replace function public.course_content_counts()
returns table (
  course_id         uuid,
  modules           integer,
  topics            integer,
  lessons           integer,
  published_lessons integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select c.id,
         coalesce(m.n, 0),
         coalesce(t.n, 0),
         coalesce(l.n, 0),
         coalesce(l.published, 0)
    from public.courses c
    left join (select x.course_id, count(*)::integer as n
                 from public.modules x group by x.course_id) m on m.course_id = c.id
    left join (select x.course_id, count(*)::integer as n
                 from public.topics x group by x.course_id) t on t.course_id = c.id
    left join (select x.course_id, count(*)::integer as n,
                      (count(*) filter (where x.is_published))::integer as published
                 from public.lessons x group by x.course_id) l on l.course_id = c.id
$$;

-- ---------------------------------------------------------------------
-- O'quvchining kurslar bo'yicha progressi: nashr qilingan darslar soni,
-- tugatilganlari, mundarija tartibida keyingi tugatilmagan dars va oxirgi
-- faollik vaqti. Faqat chop etilgan kurslar.
-- ---------------------------------------------------------------------
create or replace function public.my_course_progress()
returns table (
  course_id         uuid,
  total_lessons     integer,
  completed_lessons integer,
  next_lesson_id    uuid,
  last_viewed_at    timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  with published as (
    select l.id, l.course_id,
           m.position as m_pos, m.created_at as m_created,
           t.position as t_pos, t.created_at as t_created,
           l.position as l_pos, l.created_at as l_created
      from public.lessons l
      join public.topics  t on t.id = l.topic_id
      join public.modules m on m.id = t.module_id
     where l.is_published
  ), mine as (
    select lp.lesson_id, lp.course_id, lp.completed_at, lp.last_viewed_at
      from public.lesson_progress lp
     where lp.student_id = (select auth.uid())
       and lp.lesson_id in (select p.id from published p)
  ), next_up as (
    select distinct on (p.course_id) p.course_id, p.id as lesson_id
      from published p
     where not exists (select 1 from mine x where x.lesson_id = p.id and x.completed_at is not null)
     order by p.course_id, p.m_pos, p.m_created, p.t_pos, p.t_created, p.l_pos, p.l_created
  )
  select c.id,
         coalesce(tot.n, 0),
         coalesce(done.n, 0),
         nu.lesson_id,
         seen.last_viewed_at
    from public.courses c
    left join (select p.course_id, count(*)::integer as n
                 from published p group by p.course_id) tot on tot.course_id = c.id
    left join (select x.course_id, count(*)::integer as n
                 from mine x where x.completed_at is not null group by x.course_id) done on done.course_id = c.id
    left join (select x.course_id, max(x.last_viewed_at) as last_viewed_at
                 from mine x group by x.course_id) seen on seen.course_id = c.id
    left join next_up nu on nu.course_id = c.id
   where c.status = 'published'
$$;

-- ---------------------------------------------------------------------
-- Ruxsatlar: anon hech birini chaqira olmaydi
-- ---------------------------------------------------------------------
revoke execute on function private.managed_course_org(uuid) from public, anon;
grant execute on function private.managed_course_org(uuid) to authenticated, service_role;

revoke execute on function
  public.create_course(uuid, text, text, uuid[], uuid[]),
  public.set_course_teachers(uuid, uuid[]),
  public.set_course_groups(uuid, uuid[]),
  public.add_outline_item(text, uuid, text, text),
  public.course_content_counts(),
  public.my_course_progress()
from public, anon;

grant execute on function
  public.create_course(uuid, text, text, uuid[], uuid[]),
  public.set_course_teachers(uuid, uuid[]),
  public.set_course_groups(uuid, uuid[]),
  public.add_outline_item(text, uuid, text, text),
  public.course_content_counts(),
  public.my_course_progress()
to authenticated, service_role;
