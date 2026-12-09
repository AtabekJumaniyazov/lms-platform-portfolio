-- =====================================================================
-- LMS · 0800 · Topshiriqlar va baholash (4-bosqich)
-- ---------------------------------------------------------------------
-- Yozish yo'llari avvaldan bor: assignments jadvali (RLS + trigger),
-- submit_assignment va grade_submission (0400). Bu fayl faqat o'qish
-- uchun yig'ma funksiyalar qo'shadi. Hammasi SECURITY INVOKER: har kim
-- faqat RLS ko'rsatgan qatorlarni ko'radi va hisoblaydi —
--   o'quvchi   — o'zinikini;
--   o'qituvchi — o'z guruhidagi o'quvchilarnikini;
--   admin      — o'z markazinikini.
-- Har bir o'quvchi-topshiriq juftligi uchun OXIRGI urinish hisobga olinadi
-- ("qayta ishlash kerak" dan keyin yuborilgan yangi urinish eskisini almashtiradi).
-- =====================================================================

-- ---------------------------------------------------------------------
-- O'quvchining topshiriqlari: ochiq (nashr qilingan) topshiriqlar, oxirgi
-- urinish holati va bahosi. Mundarija tartibida.
-- ---------------------------------------------------------------------
create or replace function public.my_assignments()
returns table (
  assignment_id          uuid,
  title                  text,
  due_at                 timestamptz,
  max_score              numeric,
  allow_late_submissions boolean,
  course_id              uuid,
  course_title           text,
  lesson_id              uuid,
  lesson_title           text,
  submission_id          uuid,
  attempt_no             smallint,
  status                 public.submission_status,
  is_late                boolean,
  submitted_at           timestamptz,
  score                  numeric,
  graded_at              timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select a.id, a.title, a.due_at, a.max_score, a.allow_late_submissions,
         a.course_id, c.title, a.lesson_id, l.title,
         s.id, s.attempt_no, s.status, s.is_late, s.submitted_at,
         g.score, g.graded_at
    from public.assignments a
    join public.lessons l on l.id = a.lesson_id
    join public.topics  t on t.id = l.topic_id
    join public.modules m on m.id = t.module_id
    join public.courses c on c.id = a.course_id
    left join lateral (
      select x.id, x.attempt_no, x.status, x.is_late, x.submitted_at
        from public.submissions x
       where x.assignment_id = a.id
         and x.student_id = (select auth.uid())
       order by x.attempt_no desc
       limit 1) s on true
    left join public.grades g on g.submission_id = s.id
   where a.is_published
     and (select private.my_role()) = 'student'
   order by c.title, c.id, m.position, m.created_at, t.position, t.created_at,
            l.position, l.created_at, a.position, a.created_at
$$;

-- ---------------------------------------------------------------------
-- Kurs topshiriqlari bo'yicha qisqa statistika (dars muharriri uchun):
-- nechta o'quvchi topshirgan, nechtasi tekshirilmagan, qaytarilgan,
-- baholangan va o'rtacha ball.
-- ---------------------------------------------------------------------
create or replace function public.assignment_stats(p_course_id uuid)
returns table (
  assignment_id  uuid,
  students       integer,
  pending        integer,
  needs_revision integer,
  graded         integer,
  average_score  numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  with latest as (
    select distinct on (s.assignment_id, s.student_id) s.id, s.assignment_id, s.status
      from public.submissions s
     where s.course_id = p_course_id
     order by s.assignment_id, s.student_id, s.attempt_no desc
  )
  select l.assignment_id,
         count(*)::integer,
         (count(*) filter (where l.status = 'submitted'))::integer,
         (count(*) filter (where l.status = 'needs_revision'))::integer,
         (count(*) filter (where l.status = 'graded'))::integer,
         round(avg(g.score) filter (where l.status = 'graded'), 2)
    from latest l
    left join public.grades g on g.submission_id = l.id
   group by l.assignment_id
$$;

-- ---------------------------------------------------------------------
-- Tekshirish ro'yxati (o'qituvchi / admin).
--   p_status: submitted (tekshirilishi kerak) | needs_revision | graded | all
--   p_search: ILIKE naqshlari — har biri ism-familiya yoki loginga mos kelishi kerak
-- Tartib: tekshirilishi kerak bo'lganlar — eng eskisi birinchi (navbat),
-- qolganlari — eng yangisi birinchi. total_count — sahifalashdan oldingi jami son.
-- ---------------------------------------------------------------------
create or replace function public.submission_inbox(
  p_status        text    default 'submitted',
  p_course_id     uuid    default null,
  p_assignment_id uuid    default null,
  p_search        text[]  default '{}',
  p_limit         integer default 25,
  p_offset        integer default 0)
returns table (
  submission_id    uuid,
  assignment_id    uuid,
  assignment_title text,
  max_score        numeric,
  due_at           timestamptz,
  course_id        uuid,
  course_title     text,
  lesson_title     text,
  student_id       uuid,
  student_name     text,
  student_username text,
  attempt_no       smallint,
  status           public.submission_status,
  is_late          boolean,
  submitted_at     timestamptz,
  score            numeric,
  graded_at        timestamptz,
  total_count      bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  with latest as (
    select distinct on (s.assignment_id, s.student_id)
           s.id, s.assignment_id, s.student_id, s.course_id, s.attempt_no, s.status, s.is_late, s.submitted_at
      from public.submissions s
     where (p_course_id is null or s.course_id = p_course_id)
       and (p_assignment_id is null or s.assignment_id = p_assignment_id)
     order by s.assignment_id, s.student_id, s.attempt_no desc
  )
  select l.id, l.assignment_id, a.title, a.max_score, a.due_at,
         l.course_id, c.title, le.title,
         l.student_id, p.full_name, p.username,
         l.attempt_no, l.status, l.is_late, l.submitted_at,
         g.score, g.graded_at,
         count(*) over ()
    from latest l
    join public.assignments a on a.id = l.assignment_id
    join public.lessons le    on le.id = a.lesson_id
    join public.courses c     on c.id = l.course_id
    join public.profiles p    on p.id = l.student_id
    left join public.grades g on g.submission_id = l.id
   where (coalesce(p_status, 'submitted') = 'all' or l.status::text = coalesce(p_status, 'submitted'))
     and (select bool_and(p.full_name ilike x or p.username ilike x)
            from unnest(coalesce(p_search, '{}'::text[])) as x) is not false
   order by case when coalesce(p_status, 'submitted') = 'submitted' then l.submitted_at end asc,
            l.submitted_at desc,
            l.id
   limit least(greatest(coalesce(p_limit, 25), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0)
$$;

-- ---------------------------------------------------------------------
-- Baholar jurnali: kurs o'quvchilari × topshiriqlar (oxirgi urinishlar).
-- Ustunlar — o'quvchilarga ochiq topshiriqlar (topshiriq va dars nashr
-- qilingan) hamda yashirilgan bo'lsa ham ishlari bor topshiriqlar.
-- Bitta jsonb qaytaradi — PostgREST qatorlar cheklovi (max-rows) ta'sir qilmaydi.
-- ---------------------------------------------------------------------
create or replace function public.course_gradebook(p_course_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with asg as (
    select a.id, a.title, a.max_score, a.due_at, (a.is_published and l.is_published) as is_open,
           l.title as lesson_title,
           m.position as m_pos, m.created_at as m_created,
           t.position as t_pos, t.created_at as t_created,
           l.position as l_pos, l.created_at as l_created,
           a.position as a_pos, a.created_at as a_created
      from public.assignments a
      join public.lessons l on l.id = a.lesson_id
      join public.topics  t on t.id = l.topic_id
      join public.modules m on m.id = t.module_id
     where a.course_id = p_course_id
       and ((a.is_published and l.is_published)
            or exists (select 1 from public.submissions s where s.assignment_id = a.id))
  ), stu as (
    select p.id, p.full_name, p.username, p.status,
           array_agg(distinct g.name order by g.name) as group_names,
           array_agg(distinct g.id) as group_ids
      from public.course_groups cg
      join public.groups g         on g.id = cg.group_id
      join public.group_members gm on gm.group_id = cg.group_id and gm.member_role = 'student'
      join public.profiles p       on p.id = gm.user_id
     where cg.course_id = p_course_id
     group by p.id, p.full_name, p.username, p.status
  ), latest as (
    select distinct on (s.assignment_id, s.student_id)
           s.id, s.assignment_id, s.student_id, s.attempt_no, s.status, s.is_late, s.submitted_at
      from public.submissions s
     where s.course_id = p_course_id
     order by s.assignment_id, s.student_id, s.attempt_no desc
  )
  select jsonb_build_object(
    'assignments', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', x.id, 'title', x.title, 'max_score', x.max_score, 'due_at', x.due_at,
               'is_open', x.is_open, 'lesson_title', x.lesson_title)
             order by x.m_pos, x.m_created, x.t_pos, x.t_created, x.l_pos, x.l_created, x.a_pos, x.a_created)
        from asg x), '[]'::jsonb),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', x.id, 'full_name', x.full_name, 'username', x.username, 'status', x.status,
               'groups', to_jsonb(x.group_names), 'group_ids', to_jsonb(x.group_ids))
             order by x.full_name, x.username)
        from stu x), '[]'::jsonb),
    'cells', coalesce((
      select jsonb_agg(jsonb_build_object(
               'assignment_id', l.assignment_id, 'student_id', l.student_id, 'submission_id', l.id,
               'attempt_no', l.attempt_no, 'status', l.status, 'is_late', l.is_late,
               'submitted_at', l.submitted_at, 'score', g.score))
        from latest l
        left join public.grades g on g.submission_id = l.id
       where l.assignment_id in (select x.id from asg x)
         and l.student_id in (select x.id from stu x)), '[]'::jsonb))
$$;

-- ---------------------------------------------------------------------
-- Ruxsatlar: anon hech birini chaqira olmaydi
-- ---------------------------------------------------------------------
revoke execute on function
  public.my_assignments(),
  public.assignment_stats(uuid),
  public.submission_inbox(text, uuid, uuid, text[], integer, integer),
  public.course_gradebook(uuid)
from public, anon;

grant execute on function
  public.my_assignments(),
  public.assignment_stats(uuid),
  public.submission_inbox(text, uuid, uuid, text[], integer, integer),
  public.course_gradebook(uuid)
to authenticated, service_role;
