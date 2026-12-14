-- Imtihonni oʻqituvchi qoʻlda boshqaradi va topshiriq rasmlari himoyalanadi.
--   * exam_open(p_assignment_id, p_minutes) — nazoratni ochadi: nashr qilinadi, hozirdan N daqiqa
--     muddat qoʻyiladi (testda — vaqt cheklovi ham), kech topshirish oʻchiriladi;
--   * exam_close(p_assignment_id) — muddatni hozirga tenglaydi (natijalar koʻrinib qoladi);
--   * exam_hide(p_assignment_id) — qayta yashiradi (hali hech kim boshlamagan boʻlsa);
--   * can_view_assignment — topshiriq rasmlari faqat topshiriqni koʻra oladiganlarga beriladi
--     (Original rasmlari imtihon ochilmaguncha oʻquvchiga koʻrinmaydi).

create or replace function private.can_manage_assignment(p_assignment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.assignments a
                  where a.id = p_assignment_id and private.my_role() <> 'student'
                    and private.is_course_staff(a.course_id));
$$;
revoke all on function private.can_manage_assignment(uuid) from public, anon;
grant execute on function private.can_manage_assignment(uuid) to authenticated;

create or replace function public.exam_open(p_assignment_id uuid, p_minutes integer)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a     public.assignments%rowtype;
  v_due timestamptz;
begin
  if not private.can_manage_assignment(p_assignment_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 600 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  select * into a from public.assignments where id = p_assignment_id for update;
  v_due := now() + make_interval(mins => p_minutes);
  update public.assignments
     set is_published = true,
         due_at = v_due,
         allow_late_submissions = false,
         opens_at = case when kind = 'quiz' then now() - interval '1 second' else opens_at end,
         time_limit_minutes = case when kind = 'quiz' then p_minutes else time_limit_minutes end
   where id = a.id;
  -- Dars ham ochiq boʻlishi kerak (aks holda oʻquvchi topshiriqni koʻrmaydi)
  update public.lessons set is_published = true where id = a.lesson_id and not is_published;
  perform private.write_audit('assignments.exam_open', 'assignments', a.id::text, a.organization_id,
    jsonb_build_object('title', a.title, 'minutes', p_minutes, 'due_at', v_due));
  return v_due;
end;
$$;

create or replace function public.exam_close(p_assignment_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a public.assignments%rowtype;
begin
  if not private.can_manage_assignment(p_assignment_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  select * into a from public.assignments where id = p_assignment_id for update;
  update public.assignments
     set due_at = greatest(now(), coalesce(opens_at, now() - interval '1 second') + interval '1 second'),
         allow_late_submissions = false
   where id = a.id;
  perform private.write_audit('assignments.exam_close', 'assignments', a.id::text, a.organization_id,
    jsonb_build_object('title', a.title));
end;
$$;

create or replace function public.exam_hide(p_assignment_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a public.assignments%rowtype;
begin
  if not private.can_manage_assignment(p_assignment_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  select * into a from public.assignments where id = p_assignment_id for update;
  if exists (select 1 from public.submissions s where s.assignment_id = a.id)
     or exists (select 1 from public.quiz_attempts q where q.assignment_id = a.id) then
    raise exception 'LMS:exam_has_work' using errcode = 'P0001';
  end if;
  update public.assignments set is_published = false, due_at = null where id = a.id;
  perform private.write_audit('assignments.exam_hide', 'assignments', a.id::text, a.organization_id,
    jsonb_build_object('title', a.title));
end;
$$;

-- ---------------------------------------------------------------------
-- Topshiriq rasmlari (fayllar ilova ichida, maxfiy papkada) — kim koʻra oladi?
-- ---------------------------------------------------------------------
create or replace function public.can_view_assignment(p_assignment_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a public.assignments%rowtype;
begin
  select * into a from public.assignments where id = p_assignment_id;
  if not found then
    return false;
  end if;
  return coalesce(private.can_manage_assignment(a.id)
             or private.is_super_admin()
             or (a.organization_id = private.admin_org_id())
             or (private.my_role() = 'student' and a.is_published
                 and a.lesson_id in (select private.my_student_lesson_ids())), false);
end;
$$;

revoke execute on function public.exam_open(uuid, integer), public.exam_close(uuid), public.exam_hide(uuid),
  public.can_view_assignment(uuid) from public, anon;
grant execute on function public.exam_open(uuid, integer), public.exam_close(uuid), public.exam_hide(uuid),
  public.can_view_assignment(uuid) to authenticated;
