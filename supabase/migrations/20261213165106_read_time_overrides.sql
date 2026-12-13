-- Darslikni oʻqish vaqtini super admin qoʻlda sozlashi:
--   * dars boʻyicha standart (lessons.min_read_minutes);
--   * alohida oʻquvchi uchun: hamma cheklovli darslar yoki bitta dars boʻyicha.
-- Ustuvorlik: oʻquvchi+dars > oʻquvchi (umumiy, faqat cheklovli darslarga) > dars standarti.
-- 0 daqiqa — cheklovsiz.

create table public.lesson_read_overrides (
  id               uuid primary key default gen_random_uuid(),
  student_id       uuid not null references public.profiles (id) on delete cascade,
  lesson_id        uuid references public.lessons (id) on delete cascade,
  minutes          smallint not null check (minutes between 0 and 180),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  set_by           uuid references public.profiles (id) on delete set null,
  set_at           timestamptz not null default now(),
  unique nulls not distinct (student_id, lesson_id)
);
create index lesson_read_overrides_lesson_idx on public.lesson_read_overrides (lesson_id);

comment on table public.lesson_read_overrides is
  'Oʻquvchi uchun darslikni oʻqish vaqti (lesson_id NULL — barcha cheklovli darslar). Faqat super admin, RPC orqali.';

alter table public.lesson_read_overrides enable row level security;
revoke all on public.lesson_read_overrides from anon, authenticated;
grant all on public.lesson_read_overrides to service_role;

-- Amaldagi daqiqalar (NULL — cheklovsiz)
create or replace function private.read_minutes(p_lesson_id uuid, p_student_id uuid)
returns smallint
language sql
stable
security definer
set search_path = ''
as $$
  select nullif(coalesce(
           (select o.minutes from public.lesson_read_overrides o
             where o.student_id = p_student_id and o.lesson_id = p_lesson_id),
           case when l.min_read_minutes is not null then
             (select o.minutes from public.lesson_read_overrides o
               where o.student_id = p_student_id and o.lesson_id is null)
           end,
           l.min_read_minutes), 0)::smallint
    from public.lessons l where l.id = p_lesson_id;
$$;
revoke all on function private.read_minutes(uuid, uuid) from public, anon;

-- Oʻquvchining oʻzi uchun (dars sahifasidagi taymer)
create or replace function public.my_lesson_read_minutes(p_lesson_id uuid)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if private.my_role() is distinct from 'student'
     or p_lesson_id not in (select private.my_student_lesson_ids()) then
    return null;
  end if;
  return private.read_minutes(p_lesson_id, auth.uid());
end;
$$;

create or replace function public.complete_lesson(p_lesson_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  l       public.lessons%rowtype;
  v_min   smallint;
  v_first timestamptz;
  v_done  timestamptz;
begin
  if private.my_role() is distinct from 'student' then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  select * into l from public.lessons where id = p_lesson_id;
  if not found or l.id not in (select private.my_student_lesson_ids()) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if l.video_provider <> 'none' then
    raise exception 'LMS:video_lesson_auto' using errcode = 'P0001';
  end if;

  v_min := private.read_minutes(l.id, v_uid);
  if v_min is not null then
    -- Dars hali ochilmagan boʻlsa (qator yoʻq) v_first NULL — rad etiladi;
    -- dars sahifasi ochilganda record_lesson_progress vaqtni boshlaydi.
    select lp.first_viewed_at, lp.completed_at into v_first, v_done from public.lesson_progress lp
     where lp.lesson_id = l.id and lp.student_id = v_uid;
    if v_done is null and (v_first is null or now() < v_first + make_interval(mins => v_min)) then
      raise exception 'LMS:lesson_min_time' using errcode = 'P0001';
    end if;
  end if;

  insert into public.lesson_progress as lp (lesson_id, student_id, completed_at)
  values (l.id, v_uid, now())
  on conflict (lesson_id, student_id) do update
     set completed_at   = coalesce(lp.completed_at, now()),
         last_viewed_at = now();
end;
$$;

-- ---------------------------------------------------------------------
-- Super admin: darslar roʻyxati va standart vaqt
-- ---------------------------------------------------------------------
create or replace function public.read_time_lessons()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_super_admin() then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', l.id, 'title', l.title, 'course', c.title, 'organization', o.name,
             'minutes', l.min_read_minutes, 'published', l.is_published,
             'video', l.video_provider <> 'none',
             'overrides', (select count(*) from public.lesson_read_overrides r where r.lesson_id = l.id))
           order by o.name, c.title, m.position, t.position, l.position)
      from public.lessons l
      join public.topics t on t.id = l.topic_id
      join public.modules m on m.id = t.module_id
      join public.courses c on c.id = l.course_id
      join public.organizations o on o.id = l.organization_id), '[]'::jsonb);
end;
$$;

create or replace function public.set_lesson_read_minutes(p_lesson_id uuid, p_minutes integer)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  l public.lessons%rowtype;
begin
  if not private.is_super_admin() then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  if p_minutes is not null and (p_minutes < 1 or p_minutes > 180) then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  select * into l from public.lessons where id = p_lesson_id;
  if not found then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  update public.lessons set min_read_minutes = p_minutes where id = l.id;
  perform private.write_audit('lesson.read_time', 'lessons', l.id::text, l.organization_id,
    jsonb_build_object('title', l.title, 'from', l.min_read_minutes, 'to', p_minutes));
end;
$$;

-- ---------------------------------------------------------------------
-- Super admin: alohida oʻquvchi
-- ---------------------------------------------------------------------
create or replace function public.student_read_times(p_student_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.profiles%rowtype;
begin
  if not private.is_super_admin() then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  select * into s from public.profiles where id = p_student_id and role = 'student';
  if not found then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'student', jsonb_build_object('id', s.id, 'full_name', s.full_name, 'username', s.username,
      'organization', (select o.name from public.organizations o where o.id = s.organization_id)),
    'general', (select o.minutes from public.lesson_read_overrides o
                 where o.student_id = s.id and o.lesson_id is null),
    'lessons', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', l.id, 'title', l.title, 'course', c.title,
               'default', l.min_read_minutes,
               'override', (select o.minutes from public.lesson_read_overrides o
                             where o.student_id = s.id and o.lesson_id = l.id),
               'effective', private.read_minutes(l.id, s.id),
               'completed', exists (select 1 from public.lesson_progress lp
                                     where lp.lesson_id = l.id and lp.student_id = s.id
                                       and lp.completed_at is not null))
             order by c.title, m.position, t.position, l.position)
        from public.lessons l
        join public.topics t on t.id = l.topic_id
        join public.modules m on m.id = t.module_id
        join public.courses c on c.id = l.course_id
       where l.video_provider = 'none'
         and l.course_id in (select cg.course_id from public.course_groups cg
                               join public.group_members gm on gm.group_id = cg.group_id
                              where gm.user_id = s.id and gm.member_role = 'student')), '[]'::jsonb));
end;
$$;

-- p_lesson_id NULL — barcha cheklovli darslar; p_minutes NULL — sozlamani olib tashlash
create or replace function public.set_student_read_minutes(p_student_id uuid, p_lesson_id uuid, p_minutes integer)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.profiles%rowtype;
begin
  if not private.is_super_admin() then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  if p_minutes is not null and (p_minutes < 0 or p_minutes > 180) then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  select * into s from public.profiles where id = p_student_id and role = 'student';
  if not found then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if p_lesson_id is not null and not exists (select 1 from public.lessons where id = p_lesson_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;

  if p_minutes is null then
    delete from public.lesson_read_overrides
     where student_id = s.id and lesson_id is not distinct from p_lesson_id;
  else
    insert into public.lesson_read_overrides (student_id, lesson_id, minutes, organization_id, set_by)
    values (s.id, p_lesson_id, p_minutes, s.organization_id, auth.uid())
    on conflict (student_id, lesson_id) do update
       set minutes = excluded.minutes, set_by = excluded.set_by, set_at = now();
  end if;
  perform private.write_audit('student.read_time', 'profiles', s.id::text, s.organization_id,
    jsonb_build_object('student', s.full_name, 'lesson_id', p_lesson_id, 'minutes', p_minutes));
end;
$$;

revoke execute on function public.my_lesson_read_minutes(uuid), public.read_time_lessons(),
  public.set_lesson_read_minutes(uuid, integer), public.student_read_times(uuid),
  public.set_student_read_minutes(uuid, uuid, integer) from public, anon;
grant execute on function public.my_lesson_read_minutes(uuid), public.read_time_lessons(),
  public.set_lesson_read_minutes(uuid, integer), public.student_read_times(uuid),
  public.set_student_read_minutes(uuid, uuid, integer) to authenticated;
