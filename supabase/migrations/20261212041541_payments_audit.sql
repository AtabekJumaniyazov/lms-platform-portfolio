-- 7-bosqich: audit jurnalida "To'lovlar" toifasi
-- ---------------------------------------------------------------------
-- 8. Audit jurnali: "To'lovlar" toifasi
-- ---------------------------------------------------------------------
create or replace function public.audit_log_search(
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_category text default 'all',
  p_search text[] default '{}',
  p_organization_id uuid default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with base as (
    select a.*
      from public.audit_logs a
     where (select private.my_role()) in ('super_admin', 'admin')
       and (p_from is null or a.created_at >= p_from)
       and (p_to is null or a.created_at < p_to)
       and (p_organization_id is null or a.organization_id = p_organization_id)
       and (coalesce(p_category, 'all') = 'all' or split_part(a.action, '.', 1) = any (
             case p_category
               when 'users'         then array['profiles', 'auth']
               when 'groups'        then array['groups', 'group_members']
               when 'courses'       then array['courses', 'course_groups', 'course_teachers']
               when 'grades'        then array['grades']
               when 'organizations' then array['organizations']
               when 'settings'      then array['app_settings']
               when 'schedule'      then array['rooms', 'schedule_slots', 'class_sessions', 'attendance']
               when 'payments'      then array['group_fees', 'student_discounts', 'charge_adjustments', 'payments']
               else array[]::text[]
             end))
  ), labeled as (
    select b.id, b.created_at, b.action, b.entity_type, b.entity_id, b.actor_id, b.actor_role,
           b.actor_username, actor.full_name as actor_name, b.organization_id, org.name as organization_name,
           b.details, host(b.ip) as ip,
           coalesce(
             case b.entity_type
               when 'profiles' then (select p.full_name || ' (' || p.username || ')'
                                       from public.profiles p where p.id = private.try_uuid(b.entity_id))
               when 'organizations' then (select o.name from public.organizations o where o.id = private.try_uuid(b.entity_id))
               when 'groups' then (select g.name from public.groups g where g.id = private.try_uuid(b.entity_id))
               when 'courses' then (select c.title from public.courses c where c.id = private.try_uuid(b.entity_id))
               when 'rooms' then (select r.name from public.rooms r where r.id = private.try_uuid(b.entity_id))
               when 'schedule_slots' then (select g.name from public.schedule_slots s
                                             join public.groups g on g.id = s.group_id
                                            where s.id = private.try_uuid(b.entity_id))
               when 'class_sessions' then (select concat_ws(' — ', g.name,
                                                    to_char(cs.session_date, 'DD.MM.YYYY') || ' ' || to_char(cs.starts_at, 'HH24:MI'))
                                             from public.class_sessions cs
                                             join public.groups g on g.id = cs.group_id
                                            where cs.id = private.try_uuid(b.entity_id))
               when 'grades' then (select st.full_name || ' — ' || asg.title
                                     from public.grades gr
                                     join public.profiles st on st.id = gr.student_id
                                     join public.assignments asg on asg.id = gr.assignment_id
                                    where gr.id = private.try_uuid(b.entity_id))
               when 'group_members' then concat_ws(' — ',
                 (select g.name from public.groups g where g.id = private.try_uuid(b.details ->> 'group_id')),
                 (select p.full_name from public.profiles p where p.id = private.try_uuid(b.details ->> 'user_id')))
               when 'course_groups' then concat_ws(' — ',
                 (select c.title from public.courses c where c.id = private.try_uuid(b.details ->> 'course_id')),
                 (select g.name from public.groups g where g.id = private.try_uuid(b.details ->> 'group_id')))
               when 'course_teachers' then concat_ws(' — ',
                 (select c.title from public.courses c where c.id = private.try_uuid(b.details ->> 'course_id')),
                 (select p.full_name from public.profiles p where p.id = private.try_uuid(b.details ->> 'teacher_id')))
             end,
             -- o'chirilgan yozuv: jurnaldagi nusxadan
             nullif(concat_ws(' ', b.details ->> 'full_name', '(' || (b.details ->> 'username') || ')'), ''),
             b.details ->> 'name',
             b.details ->> 'title'
           ) as target_label
      from base b
      left join public.profiles actor    on actor.id = b.actor_id
      left join public.organizations org on org.id = b.organization_id
  ), filtered as (
    select l.*
      from labeled l
     where (select bool_and(coalesce(l.actor_username, '') ilike x
                            or coalesce(l.actor_name, '') ilike x
                            or coalesce(l.target_label, '') ilike x)
              from unnest(coalesce(p_search, '{}')) as x) is not false
  )
  select jsonb_build_object(
    'total', (select count(*) from filtered),
    'rows', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at desc, r.id desc)
        from (select * from filtered
               order by created_at desc, id desc
               limit least(greatest(coalesce(p_limit, 50), 1), 10000)
              offset greatest(coalesce(p_offset, 0), 0)) r), '[]'::jsonb))
$$;
