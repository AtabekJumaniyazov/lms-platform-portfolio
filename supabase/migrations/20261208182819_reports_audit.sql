-- =====================================================================
-- 5-bosqich: hisobotlar, faollik statistikasi va audit jurnali qidiruvi
-- =====================================================================
-- Barcha funksiyalar SECURITY INVOKER: kim nimani ko'rishini mavjud RLS
-- siyosatlari hal qiladi (admin — o'z markazi, o'qituvchi — o'z guruhlari
-- o'quvchilari, super admin — hammasi). O'quvchi hisobot funksiyalaridan
-- foydalana olmaydi (rol tekshiruvi). Har biri bitta jsonb qaytaradi —
-- PostgREST qatorlar cheklovi (max-rows) ta'sir qilmaydi.

-- ---------------------------------------------------------------------
-- 1. Indekslar (sana oralig'i bo'yicha faollik va audit)
-- ---------------------------------------------------------------------
create index if not exists lesson_progress_first_viewed_idx on public.lesson_progress (first_viewed_at);
create index if not exists lesson_progress_completed_idx    on public.lesson_progress (completed_at) where completed_at is not null;
create index if not exists submissions_submitted_at_idx     on public.submissions (submitted_at);
create index if not exists grades_graded_at_idx             on public.grades (graded_at);
create index if not exists audit_logs_created_idx           on public.audit_logs (created_at desc);

-- ---------------------------------------------------------------------
-- 2. Guruh hisoboti: har bir o'quvchi bo'yicha darslar va topshiriqlar.
-- Hisobga olinadi: guruhga biriktirilgan nashr qilingan kurslardagi nashr
-- qilingan darslar va o'quvchilarga ochiq topshiriqlar.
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
               'last_submitted_at', w.last_submitted)
             order by st.full_name)
        from stu st
        left join prog pr on pr.student_id = st.id
        left join work w on w.student_id = st.id), '[]'::jsonb)
  ) end
$$;

comment on function public.group_report(uuid, uuid) is
  'Guruh hisoboti: o''quvchilar bo''yicha darslar o''zlashtirilishi, topshiriqlar va ballar (RLS doirasida).';

-- ---------------------------------------------------------------------
-- 3. Kurs hisoboti: har bir dars va topshiriq bo'yicha natijalar.
-- O'quvchilar — kursga biriktirilgan guruhlardagi (arxivlanmagan) o'quvchilar.
-- ---------------------------------------------------------------------
create or replace function public.course_report(p_course_id uuid, p_group_id uuid default null)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with crs as (
    select c.id, c.title, c.status
      from public.courses c
     where c.id = p_course_id
       and (select private.my_role()) in ('super_admin', 'admin', 'teacher')
  ), grps_all as (
    select g.id, g.name
      from public.course_groups cg
      join public.groups g on g.id = cg.group_id
     where cg.course_id = (select id from crs)
  ), grps as (
    select * from grps_all where p_group_id is null or id = p_group_id
  ), stu as (
    select distinct p.id
      from public.group_members gm
      join public.profiles p on p.id = gm.user_id and p.status <> 'archived'
     where gm.group_id in (select id from grps) and gm.member_role = 'student'
  ), les as (
    select l.id, l.title, t.title as topic_title, m.title as module_title,
           row_number() over (order by m.position, m.created_at, t.position, t.created_at, l.position, l.created_at) as ord
      from public.lessons l
      join public.topics t  on t.id = l.topic_id
      join public.modules m on m.id = t.module_id
     where l.course_id = (select id from crs) and l.is_published
  ), lesson_stats as (
    select lp.lesson_id,
           count(*) as opened,
           count(*) filter (where lp.completed_at is not null) as completed
      from public.lesson_progress lp
     where lp.lesson_id in (select id from les) and lp.student_id in (select id from stu)
     group by lp.lesson_id
  ), per_student as (
    select st.id,
           count(lp.lesson_id) as opened,
           count(lp.lesson_id) filter (where lp.completed_at is not null) as completed
      from stu st
      left join public.lesson_progress lp on lp.student_id = st.id and lp.lesson_id in (select id from les)
     group by st.id
  ), asg as (
    select a.id, a.title, a.max_score, a.due_at, l.title as lesson_title,
           row_number() over (order by m.position, m.created_at, t.position, t.created_at,
                                       l.position, l.created_at, a.position, a.created_at) as ord
      from public.assignments a
      join public.lessons l on l.id = a.lesson_id and l.is_published
      join public.topics t  on t.id = l.topic_id
      join public.modules m on m.id = t.module_id
     where a.course_id = (select id from crs) and a.is_published
  ), latest as (
    select distinct on (s.assignment_id, s.student_id)
           s.id, s.assignment_id, s.student_id, s.status, s.is_late
      from public.submissions s
     where s.assignment_id in (select id from asg) and s.student_id in (select id from stu)
     order by s.assignment_id, s.student_id, s.attempt_no desc
  ), asg_stats as (
    select a.id,
           count(l.id) as submitted,
           count(l.id) filter (where l.status = 'graded') as graded,
           count(l.id) filter (where l.status = 'needs_revision') as needs_revision,
           count(l.id) filter (where l.is_late) as late,
           round(avg(g.score * 100.0 / nullif(a.max_score, 0))
                   filter (where l.status = 'graded' and g.score is not null), 1) as avg_percent
      from asg a
      left join latest l on l.assignment_id = a.id
      left join public.grades g on g.submission_id = l.id
     group by a.id
  ), totals as (
    select (select count(*) from stu) as students, (select count(*) from les) as lessons
  )
  select case when not exists (select 1 from crs) then null else jsonb_build_object(
    'course', (select jsonb_build_object('id', id, 'title', title, 'status', status) from crs),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name) from grps_all), '[]'::jsonb),
    'students', (select students from totals),
    'not_started', (select count(*) from per_student where opened = 0),
    'completed_all', (select count(*) from per_student, totals where totals.lessons > 0 and completed = totals.lessons),
    'avg_progress', (select round(avg(ps.completed * 100.0 / t.lessons)) from per_student ps, totals t where t.lessons > 0),
    'lessons', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', l.id, 'title', l.title, 'topic_title', l.topic_title, 'module_title', l.module_title,
               'opened', coalesce(s.opened, 0), 'completed', coalesce(s.completed, 0))
             order by l.ord)
        from les l left join lesson_stats s on s.lesson_id = l.id), '[]'::jsonb),
    'assignments', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'title', a.title, 'lesson_title', a.lesson_title, 'due_at', a.due_at,
               'max_score', a.max_score,
               'submitted', s.submitted, 'graded', s.graded, 'needs_revision', s.needs_revision,
               'late', s.late,
               'missing', case when a.due_at < now() then (select students from totals) - s.submitted else 0 end,
               'avg_percent', s.avg_percent)
             order by a.ord)
        from asg a join asg_stats s on s.id = a.id), '[]'::jsonb)
  ) end
$$;

comment on function public.course_report(uuid, uuid) is
  'Kurs hisoboti: darslar bo''yicha ochilgan/tugatilgan, topshiriqlar bo''yicha natijalar (RLS doirasida).';

-- ---------------------------------------------------------------------
-- 4. O'quvchi kartasi: barcha (ko'rinadigan) kurslar bo'yicha natijalar.
-- O'qituvchi o'quvchining faqat o'z guruhlaridagi kontekstini ko'radi.
-- ---------------------------------------------------------------------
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
  )
  select case when not exists (select 1 from stu) then null else jsonb_build_object(
    'student', (select jsonb_build_object(
                  'id', id, 'full_name', full_name, 'username', username, 'status', status,
                  'last_login_at', last_login_at, 'created_at', created_at) from stu),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name) from grps), '[]'::jsonb),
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

comment on function public.student_report(uuid) is
  'O''quvchi kartasi: kurslar bo''yicha darslar va topshiriqlar (RLS doirasida).';

-- ---------------------------------------------------------------------
-- 5. Faollik: kunlar bo'yicha ochilgan va tugatilgan darslar, topshirilgan
-- va baholangan ishlar, faol o'quvchilar. Kunlar Toshkent vaqti bilan.
-- Oraliq 366 kundan oshmaydi.
-- ---------------------------------------------------------------------
create or replace function public.activity_report(
  p_from date,
  p_to date,
  p_group_id uuid default null,
  p_course_id uuid default null,
  p_student_id uuid default null
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select greatest(least(p_from, p_to), p_to - 365) as d_from, p_to as d_to,
           'Asia/Tashkent'::text as tz
     where (select private.my_role()) in ('super_admin', 'admin', 'teacher')
       and p_from is not null and p_to is not null
  ), bounds as (
    select d_from, d_to, tz,
           (d_from::timestamp at time zone tz) as t_from,
           ((d_to + 1)::timestamp at time zone tz) as t_to
      from params
  ), scope as (
    select gm.user_id
      from public.group_members gm
     where p_group_id is not null and gm.group_id = p_group_id and gm.member_role = 'student'
  ), events as (
    select (lp.first_viewed_at at time zone b.tz)::date as day, lp.student_id, 'open'::text as kind
      from public.lesson_progress lp, bounds b
     where lp.first_viewed_at >= b.t_from and lp.first_viewed_at < b.t_to
       and (p_course_id is null or lp.course_id = p_course_id)
       and (p_student_id is null or lp.student_id = p_student_id)
       and (p_group_id is null or lp.student_id in (select user_id from scope))
    union all
    select (lp.completed_at at time zone b.tz)::date, lp.student_id, 'complete'
      from public.lesson_progress lp, bounds b
     where lp.completed_at >= b.t_from and lp.completed_at < b.t_to
       and (p_course_id is null or lp.course_id = p_course_id)
       and (p_student_id is null or lp.student_id = p_student_id)
       and (p_group_id is null or lp.student_id in (select user_id from scope))
    union all
    select (s.submitted_at at time zone b.tz)::date, s.student_id, 'submit'
      from public.submissions s, bounds b
     where s.submitted_at >= b.t_from and s.submitted_at < b.t_to
       and (p_course_id is null or s.course_id = p_course_id)
       and (p_student_id is null or s.student_id = p_student_id)
       and (p_group_id is null or s.student_id in (select user_id from scope))
    union all
    select (g.graded_at at time zone b.tz)::date, g.student_id, 'grade'
      from public.grades g, bounds b
     where g.graded_at >= b.t_from and g.graded_at < b.t_to
       and g.decision = 'graded'
       and (p_course_id is null or g.course_id = p_course_id)
       and (p_student_id is null or g.student_id = p_student_id)
       and (p_group_id is null or g.student_id in (select user_id from scope))
  ), agg as (
    select day,
           count(*) filter (where kind = 'open') as lesson_opens,
           count(*) filter (where kind = 'complete') as lesson_completions,
           count(*) filter (where kind = 'submit') as submissions,
           count(*) filter (where kind = 'grade') as grades,
           count(distinct student_id) filter (where kind <> 'grade') as active_students
      from events
     group by day
  )
  select case when not exists (select 1 from bounds) then null else jsonb_build_object(
    'from', (select d_from from bounds),
    'to', (select d_to from bounds),
    'active_students_total', (select count(distinct student_id) from events where kind <> 'grade'),
    -- Uzun davr grafigi uchun: 'to' dan orqaga 7 kunlik bo'laklar (oxirgi kuni bo'yicha) —
    -- noyob o'quvchilarni kunlik sonlardan qo'shib bo'lmaydi, shuning uchun shu yerda sanaladi
    'weeks', coalesce((
      select jsonb_agg(jsonb_build_object('end', w.week_end, 'active_students', w.active) order by w.week_end)
        from (select b.d_to - ((b.d_to - e.day) / 7) * 7 as week_end,
                     count(distinct e.student_id) as active
                from events e, bounds b
               where e.kind <> 'grade'
               group by 1) w), '[]'::jsonb),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object(
               'day', d.day,
               'lesson_opens', coalesce(a.lesson_opens, 0),
               'lesson_completions', coalesce(a.lesson_completions, 0),
               'submissions', coalesce(a.submissions, 0),
               'grades', coalesce(a.grades, 0),
               'active_students', coalesce(a.active_students, 0))
             order by d.day)
        from (select generate_series(b.d_from, b.d_to, interval '1 day')::date as day from bounds b) d
        left join agg a on a.day = d.day), '[]'::jsonb)
  ) end
$$;

comment on function public.activity_report(date, date, uuid, uuid, uuid) is
  'Kunlik faollik (Toshkent vaqti): ochilgan/tugatilgan darslar, topshirilgan/baholangan ishlar, faol o''quvchilar (kunlik va 7 kunlik).';

-- ---------------------------------------------------------------------
-- 6. Platforma statistikasi (faqat super admin): markazlar bo'yicha faollik.
-- ---------------------------------------------------------------------
create or replace function public.platform_stats(p_days integer default 30)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 366)) as since
     where (select private.is_super_admin())
  )
  select case when not exists (select 1 from params) then null else jsonb_build_object(
    'days', least(greatest(coalesce(p_days, 30), 1), 366),
    'organizations', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', o.id, 'name', o.name, 'status', o.status,
               'students', (select count(*) from public.profiles p
                             where p.organization_id = o.id and p.role = 'student' and p.status = 'active'),
               'active_users_7d', (select count(*) from public.profiles p
                                    where p.organization_id = o.id and p.last_login_at > now() - interval '7 days'),
               'courses_published', (select count(*) from public.courses c
                                      where c.organization_id = o.id and c.status = 'published'),
               'lesson_completions', (select count(*) from public.lesson_progress lp, params
                                       where lp.organization_id = o.id and lp.completed_at >= params.since),
               'submissions', (select count(*) from public.submissions s, params
                                where s.organization_id = o.id and s.submitted_at >= params.since),
               'grades', (select count(*) from public.grades g, params
                           where g.organization_id = o.id and g.graded_at >= params.since and g.decision = 'graded'))
             order by o.name)
        from public.organizations o), '[]'::jsonb)
  ) end
$$;

comment on function public.platform_stats(integer) is
  'Super admin: markazlar bo''yicha o''quvchilar, faol foydalanuvchilar va so''nggi kunlardagi faollik.';

-- ---------------------------------------------------------------------
-- 7. Audit jurnali qidiruvi: filtrlar, sahifalash va o'qiladigan nomlar.
-- RLS: super admin — hammasi, admin — o'z markazi; boshqalar — hech narsa.
-- Toifa — amal prefiksi bo'yicha (profiles.*, auth.* -> users va h.k.).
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

comment on function public.audit_log_search(timestamptz, timestamptz, text, text[], uuid, integer, integer) is
  'Audit jurnali: sana, toifa, markaz va matn bo''yicha qidiruv (RLS doirasida), sahifalash bilan.';

-- ---------------------------------------------------------------------
-- 8. Ruxsatlar: anon hech birini chaqira olmaydi
-- ---------------------------------------------------------------------
revoke execute on function
  public.group_report(uuid, uuid),
  public.course_report(uuid, uuid),
  public.student_report(uuid),
  public.activity_report(date, date, uuid, uuid, uuid),
  public.platform_stats(integer),
  public.audit_log_search(timestamptz, timestamptz, text, text[], uuid, integer, integer)
from public, anon;

grant execute on function
  public.group_report(uuid, uuid),
  public.course_report(uuid, uuid),
  public.student_report(uuid),
  public.activity_report(date, date, uuid, uuid, uuid),
  public.platform_stats(integer),
  public.audit_log_search(timestamptz, timestamptz, text, text[], uuid, integer, integer)
to authenticated, service_role;
