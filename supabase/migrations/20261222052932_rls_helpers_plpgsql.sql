-- =====================================================================
-- Stage 18 (load): the permission helpers used by every RLS policy become
-- plpgsql. An SQL function that cannot be inlined (security definer, set
-- search_path) is planned again in every query; plpgsql keeps the plan for
-- the whole connection. Who may see what does not change.
-- The role is checked first, so helpers for other roles return at once.
-- =====================================================================
create or replace function private.my_role()
returns public.user_role
language plpgsql stable security definer set search_path = ''
as $$
begin
  return (select p.role
            from public.profiles p
            left join public.organizations o on o.id = p.organization_id
           where p.id = auth.uid()
             and p.status = 'active'
             and not p.must_change_password
             and (p.role = 'super_admin' or o.status = 'active'));
end;
$$;

create or replace function private.my_org_id()
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
begin
  return (select p.organization_id from public.profiles p where p.id = auth.uid());
end;
$$;

create or replace function private.is_super_admin()
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
begin
  return coalesce(private.my_role() = 'super_admin', false);
end;
$$;

create or replace function private.admin_org_id()
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
begin
  if private.my_role() is distinct from 'admin' then
    return null;
  end if;
  return private.my_org_id();
end;
$$;

create or replace function private.my_editable_course_ids()
returns setof uuid
language plpgsql stable security definer set search_path = ''
as $$
begin
  if private.my_role() is distinct from 'teacher' then
    return;
  end if;
  return query
  select ct.course_id from public.course_teachers ct where ct.teacher_id = auth.uid();
end;
$$;

create or replace function private.my_teacher_course_ids()
returns setof uuid
language plpgsql stable security definer set search_path = ''
as $$
begin
  if private.my_role() is distinct from 'teacher' then
    return;
  end if;
  return query
  select ct.course_id from public.course_teachers ct where ct.teacher_id = auth.uid()
  union
  select cg.course_id
    from public.course_groups cg
    join public.group_members gm on gm.group_id = cg.group_id
   where gm.user_id = auth.uid() and gm.member_role = 'teacher';
end;
$$;

create or replace function private.my_teacher_group_ids()
returns setof uuid
language plpgsql stable security definer set search_path = ''
as $$
begin
  if private.my_role() is distinct from 'teacher' then
    return;
  end if;
  return query
  select gm.group_id from public.group_members gm
   where gm.user_id = auth.uid() and gm.member_role = 'teacher';
end;
$$;

create or replace function private.my_student_group_ids()
returns setof uuid
language plpgsql stable security definer set search_path = ''
as $$
begin
  if private.my_role() is distinct from 'student' then
    return;
  end if;
  return query
  select gm.group_id from public.group_members gm
   where gm.user_id = auth.uid() and gm.member_role = 'student';
end;
$$;

create or replace function private.my_student_course_ids()
returns setof uuid
language plpgsql stable security definer set search_path = ''
as $$
begin
  if private.my_role() is distinct from 'student' then
    return;
  end if;
  return query
  select distinct cg.course_id
    from public.group_members gm
    join public.course_groups cg on cg.group_id = gm.group_id
    join public.courses c on c.id = cg.course_id and c.status = 'published'
   where gm.user_id = auth.uid() and gm.member_role = 'student';
end;
$$;

create or replace function private.my_student_lesson_ids()
returns setof uuid
language plpgsql stable security definer set search_path = ''
as $$
begin
  if private.my_role() is distinct from 'student' then
    return;
  end if;
  return query
  select l.id from public.lessons l
   where l.is_published and l.course_id in (select private.my_student_course_ids());
end;
$$;

create or replace function private.my_supervised_pairs()
returns table (course_id uuid, student_id uuid)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  if private.my_role() is distinct from 'teacher' then
    return;
  end if;
  return query
  select distinct cg.course_id, gs.user_id
    from public.group_members gt
    join public.group_members gs on gs.group_id = gt.group_id and gs.member_role = 'student'
    join public.course_groups cg on cg.group_id = gt.group_id
   where gt.user_id = auth.uid() and gt.member_role = 'teacher';
end;
$$;

create or replace function private.my_visible_profile_ids()
returns setof uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_role public.user_role := private.my_role();
begin
  if v_role = 'teacher' then
    return query
    select gm.user_id from public.group_members gm
     where gm.group_id in (select private.my_teacher_group_ids())
    union
    select ct.teacher_id from public.course_teachers ct
     where ct.course_id in (select private.my_editable_course_ids());
  elsif v_role = 'student' then
    return query
    select gm.user_id from public.group_members gm
     where gm.group_id in (select private.my_student_group_ids()) and gm.member_role = 'teacher'
    union
    select ct.teacher_id from public.course_teachers ct
     where ct.course_id in (select private.my_student_course_ids())
    union
    select g.graded_by from public.grades g
     where g.student_id = auth.uid() and g.graded_by is not null;
  end if;
end;
$$;

create or replace function private.can_edit_course(p_course_id uuid)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
begin
  return exists (
    select 1 from public.courses c
     where c.id = p_course_id
       and (private.is_super_admin()
            or c.organization_id = private.admin_org_id()
            or c.id in (select private.my_editable_course_ids())));
end;
$$;

create or replace function private.is_course_staff(p_course_id uuid)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
begin
  return private.my_role() in ('super_admin', 'admin', 'teacher') and (
    private.can_edit_course(p_course_id)
    or p_course_id in (select private.my_teacher_course_ids()));
end;
$$;

create or replace function private.can_supervise(p_course_id uuid, p_student_id uuid)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
begin
  return private.is_super_admin()
      or exists (select 1 from public.courses c
                  where c.id = p_course_id and c.organization_id = private.admin_org_id())
      or exists (select 1 from private.my_supervised_pairs() sp
                  where sp.course_id = p_course_id and sp.student_id = p_student_id);
end;
$$;

-- The schedule card on every dashboard: same query, cached plan
create or replace function public.schedule_sessions(
  p_from       date,
  p_to         date,
  p_group_id   uuid default null,
  p_room_id    uuid default null,
  p_teacher_id uuid default null)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  return (
      with ses as (
        select cs.*
          from public.class_sessions cs
         where (select private.my_role()) is not null
           and p_from is not null and p_to is not null and p_to >= p_from and p_to - p_from <= 62
           and cs.session_date between p_from and p_to
           and (p_group_id is null or cs.group_id = p_group_id)
           and (p_room_id is null or cs.room_id = p_room_id)
           and (p_teacher_id is null or exists (
                 select 1 from public.group_members gm
                  where gm.group_id = cs.group_id and gm.user_id = p_teacher_id and gm.member_role = 'teacher'))
      ), att as (
        select a.session_id,
               count(*) as marked,
               count(*) filter (where a.status in ('present', 'late')) as attended,
               count(*) filter (where a.status = 'absent') as absent,
               count(*) filter (where a.status = 'excused') as excused,
               max(a.status::text) filter (where a.student_id = (select auth.uid())) as my_status
          from public.attendance a
         where a.session_id in (select id from ses)
         group by a.session_id
      )
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', s.id,
               'group_id', s.group_id,
               'group_name', g.name,
               'date', s.session_date,
               'starts_at', to_char(s.starts_at, 'HH24:MI'),
               'ends_at', to_char(s.ends_at, 'HH24:MI'),
               'room_id', s.room_id,
               'room_name', r.name,
               'status', s.status,
               'is_extra', s.is_extra,
               'is_modified', s.is_modified,
               'cancel_reason', s.cancel_reason,
               'topic', s.topic,
               'teachers', coalesce((
                  select jsonb_agg(p.full_name order by p.full_name)
                    from public.group_members gm
                    join public.profiles p on p.id = gm.user_id
                   where gm.group_id = s.group_id and gm.member_role = 'teacher'), '[]'::jsonb),
               'students', (select count(*) from public.group_members gm
                             where gm.group_id = s.group_id and gm.member_role = 'student'),
               'marked', coalesce(ac.marked, 0),
               'attended', coalesce(ac.attended, 0),
               'absent', coalesce(ac.absent, 0),
               'excused', coalesce(ac.excused, 0),
               'my_status', ac.my_status)
             order by s.session_date, s.starts_at, g.name), '[]'::jsonb)
        from ses s
        join public.groups g on g.id = s.group_id
        left join public.rooms r on r.id = s.room_id
        left join att ac on ac.session_id = s.id);
end;
$$;
