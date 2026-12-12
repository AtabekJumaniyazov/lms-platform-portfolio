-- =====================================================================
-- 6-bosqich (3/3): RLS siyosatlari, jadval ruxsatlari va davomat bilan
-- kengaytirilgan hisobotlar (guruh, o'quvchi kartasi, audit qidiruvi).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 9. RLS siyosatlari (RLS 1-qismda yoqilgan)
-- ---------------------------------------------------------------------
-- Xonalar: markazning barcha faol foydalanuvchilari o'qiydi (jadvalda xona nomi), admin boshqaradi
create policy rooms_select on public.rooms
  for select to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.active_org_id()));

create policy rooms_insert on public.rooms
  for insert to authenticated
  with check ((select private.is_super_admin()) or organization_id = (select private.admin_org_id()));

create policy rooms_update on public.rooms
  for update to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.admin_org_id()))
  with check ((select private.is_super_admin()) or organization_id = (select private.admin_org_id()));

create policy rooms_delete on public.rooms
  for delete to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.admin_org_id()));

-- Jadval va mashg'ulotlar: admin — markazi; o'qituvchi va o'quvchi — o'z guruhlari
create policy schedule_slots_select on public.schedule_slots
  for select to authenticated
  using (
    (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or group_id in (select private.my_teacher_group_ids())
    or group_id in (select private.my_student_group_ids())
  );

create policy class_sessions_select on public.class_sessions
  for select to authenticated
  using (
    (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or group_id in (select private.my_teacher_group_ids())
    or group_id in (select private.my_student_group_ids())
  );

-- Davomat: o'quvchi faqat o'zinikini ko'radi
create policy attendance_select on public.attendance
  for select to authenticated
  using (
    (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or group_id in (select private.my_teacher_group_ids())
    or (student_id = (select auth.uid()) and (select private.my_role()) = 'student')
  );

-- ---------------------------------------------------------------------
-- 10. Ruxsatlar
-- ---------------------------------------------------------------------
grant select on public.rooms, public.schedule_slots, public.class_sessions, public.attendance to authenticated;
grant insert, delete on public.rooms to authenticated;
grant update (name, capacity) on public.rooms to authenticated;
grant update (attendance_edit_days) on public.app_settings to authenticated;

-- ---------------------------------------------------------------------
-- 11. Hisobotlar va audit: davomat qo'shildi (5-bosqich funksiyalari
-- kengaytirilgan; imzo va avvalgi maydonlar o'zgarmagan)
-- ---------------------------------------------------------------------
create or replace function public.group_report(p_group_id uuid, p_course_id uuid default null)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with grp as (
    select g.id, g.name
      from public.groups g
     where g.id = p_group_id
       and (select private.my_role()) in ('super_admin', 'admin', 'teacher')
  ), crs_all as (
    select c.id, c.title
      from public.course_groups cg
      join public.courses c on c.id = cg.course_id and c.status = 'published'
     where cg.group_id = (select id from grp)
  ), crs as (
    select * from crs_all where p_course_id is null or id = p_course_id
  ), les as (
    select l.id, l.course_id
      from public.lessons l
     where l.course_id in (select id from crs) and l.is_published
  ), asg as (
    select a.id, a.course_id, a.max_score, a.due_at
      from public.assignments a
      join public.lessons l on l.id = a.lesson_id and l.is_published
     where a.course_id in (select id from crs) and a.is_published
  ), stu as (
    select p.id, p.full_name, p.username, p.status, p.last_login_at
      from public.group_members gm
      join public.profiles p on p.id = gm.user_id
     where gm.group_id = (select id from grp) and gm.member_role = 'student'
  ), prog as (
    select lp.student_id,
           count(*) filter (where lp.completed_at is not null) as completed,
           count(*) as opened,
           max(lp.last_viewed_at) as last_viewed
      from public.lesson_progress lp
     where lp.lesson_id in (select id from les) and lp.student_id in (select id from stu)
     group by lp.student_id
  ), latest as (
    select distinct on (s.assignment_id, s.student_id)
           s.id, s.assignment_id, s.student_id, s.status, s.submitted_at
      from public.submissions s
     where s.assignment_id in (select id from asg) and s.student_id in (select id from stu)
     order by s.assignment_id, s.student_id, s.attempt_no desc
  ), work as (
    select st.id as student_id,
           count(l.id) as submitted,
           count(l.id) filter (where l.status = 'graded') as graded,
           count(l.id) filter (where l.status = 'needs_revision') as needs_revision,
           count(a.id) filter (where l.id is null and a.due_at < now()) as missing,
           coalesce(sum(g.score) filter (where l.status = 'graded' and g.score is not null), 0) as earned,
           coalesce(sum(a.max_score) filter (where l.status = 'graded' and g.score is not null), 0) as possible,
           max(l.submitted_at) as last_submitted
      from stu st
      cross join asg a
      left join latest l on l.assignment_id = a.id and l.student_id = st.id
      left join public.grades g on g.submission_id = l.id
     group by st.id
  ), att as (
    select a.student_id,
           count(*) filter (where a.status = 'present') as present,
           count(*) filter (where a.status = 'late') as late,
           count(*) filter (where a.status = 'absent') as absent,
           count(*) filter (where a.status = 'excused') as excused
      from public.attendance a
      join public.class_sessions cs on cs.id = a.session_id and cs.status = 'scheduled'
     where a.group_id = (select id from grp) and a.student_id in (select id from stu)
     group by a.student_id
  )
  select case when not exists (select 1 from grp) then null else jsonb_build_object(
    'group', (select jsonb_build_object('id', id, 'name', name) from grp),
    'courses', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', c.id, 'title', c.title,
               'lessons', (select count(*) from les where les.course_id = c.id),
               'assignments', (select count(*) from asg where asg.course_id = c.id))
             order by c.title)
        from crs_all c), '[]'::jsonb),
    'lessons_total', (select count(*) from les),
    'assignments_total', (select count(*) from asg),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', st.id, 'full_name', st.full_name, 'username', st.username, 'status', st.status,
               'last_login_at', st.last_login_at,
               'lessons_completed', coalesce(pr.completed, 0),
               'lessons_opened', coalesce(pr.opened, 0),
               'last_viewed_at', pr.last_viewed,
               'submitted', coalesce(w.submitted, 0),
               'graded', coalesce(w.graded, 0),
               'needs_revision', coalesce(w.needs_revision, 0),
               'missing', coalesce(w.missing, 0),
               'earned', coalesce(w.earned, 0),
               'possible', coalesce(w.possible, 0),
               'last_submitted_at', w.last_submitted,
               'att_present', coalesce(ac.present, 0),
               'att_late', coalesce(ac.late, 0),
               'att_absent', coalesce(ac.absent, 0),
               'att_excused', coalesce(ac.excused, 0))
             order by st.full_name)
        from stu st
        left join prog pr on pr.student_id = st.id
        left join work w on w.student_id = st.id
        left join att ac on ac.student_id = st.id), '[]'::jsonb)
  ) end
$$;

create or replace function public.student_report(p_student_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with stu as (
    select p.id, p.full_name, p.username, p.status, p.last_login_at, p.created_at
      from public.profiles p
     where p.id = p_student_id and p.role = 'student'
       and (select private.my_role()) in ('super_admin', 'admin', 'teacher')
  ), grps as (
    select g.id, g.name
      from public.group_members gm
      join public.groups g on g.id = gm.group_id
     where gm.user_id = (select id from stu) and gm.member_role = 'student'
  ), crs as (
    select distinct c.id, c.title
      from public.course_groups cg
      join public.courses c on c.id = cg.course_id and c.status = 'published'
     where cg.group_id in (select id from grps)
  ), les as (
    select l.id, l.course_id, l.title
      from public.lessons l
     where l.course_id in (select id from crs) and l.is_published
  ), prog as (
    select lp.lesson_id, lp.course_id, lp.completed_at, lp.last_viewed_at
      from public.lesson_progress lp
     where lp.student_id = (select id from stu) and lp.lesson_id in (select id from les)
  ), asg as (
    select a.id, a.course_id, a.title, a.max_score, a.due_at, l.title as lesson_title,
           row_number() over (order by m.position, m.created_at, t.position, t.created_at,
                                       l.position, l.created_at, a.position, a.created_at) as ord
      from public.assignments a
      join public.lessons l on l.id = a.lesson_id and l.is_published
      join public.topics t  on t.id = l.topic_id
      join public.modules m on m.id = t.module_id
     where a.course_id in (select id from crs) and a.is_published
  ), latest as (
    select distinct on (s.assignment_id)
           s.id, s.assignment_id, s.status, s.is_late, s.submitted_at, s.attempt_no
      from public.submissions s
     where s.student_id = (select id from stu) and s.assignment_id in (select id from asg)
     order by s.assignment_id, s.attempt_no desc
  ), att as (
    select a.group_id,
           count(*) filter (where a.status = 'present') as present,
           count(*) filter (where a.status = 'late') as late,
           count(*) filter (where a.status = 'absent') as absent,
           count(*) filter (where a.status = 'excused') as excused
      from public.attendance a
      join public.class_sessions cs on cs.id = a.session_id and cs.status = 'scheduled'
     where a.student_id = (select id from stu)
     group by a.group_id
  )
  select case when not exists (select 1 from stu) then null else jsonb_build_object(
    'student', (select jsonb_build_object(
                  'id', id, 'full_name', full_name, 'username', username, 'status', status,
                  'last_login_at', last_login_at, 'created_at', created_at) from stu),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name) from grps), '[]'::jsonb),
    'attendance', coalesce((
      select jsonb_agg(jsonb_build_object(
               'group_id', g.id, 'group_name', g.name,
               'present', coalesce(ac.present, 0), 'late', coalesce(ac.late, 0),
               'absent', coalesce(ac.absent, 0), 'excused', coalesce(ac.excused, 0))
             order by g.name)
        from grps g
        left join att ac on ac.group_id = g.id), '[]'::jsonb),
    'courses', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', c.id, 'title', c.title,
               'lessons_total', (select count(*) from les where les.course_id = c.id),
               'lessons_completed', (select count(*) from prog where prog.course_id = c.id and prog.completed_at is not null),
               'lessons_opened', (select count(*) from prog where prog.course_id = c.id),
               'last_viewed_at', (select max(last_viewed_at) from prog where prog.course_id = c.id),
               'last_lesson_title', (select l.title from prog p join les l on l.id = p.lesson_id
                                      where p.course_id = c.id order by p.last_viewed_at desc limit 1))
             order by c.title)
        from crs c), '[]'::jsonb),
    'assignments', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'course_id', a.course_id, 'title', a.title, 'lesson_title', a.lesson_title,
               'due_at', a.due_at, 'max_score', a.max_score,
               'submission_id', l.id, 'status', l.status, 'attempt_no', l.attempt_no,
               'is_late', l.is_late, 'submitted_at', l.submitted_at,
               'score', g.score, 'graded_at', g.graded_at)
             order by a.ord)
        from asg a
        left join latest l on l.assignment_id = a.id
        left join public.grades g on g.submission_id = l.id), '[]'::jsonb)
  ) end
$$;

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
