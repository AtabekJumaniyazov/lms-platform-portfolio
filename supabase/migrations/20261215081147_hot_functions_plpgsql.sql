-- Tez-tez chaqiriladigan oʻquvchi funksiyalari SQL'dan plpgsql'ga oʻtkazildi: SQL funksiya har
-- chaqiruvda qayta rejalashtiriladi (RLS siyosatlari bilan ~20–200 ms), plpgsql esa ulanish
-- ichida rejani keshlaydi. Natija va ruxsatlar oʻzgarmaydi (security invoker, RLS saqlanadi).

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
language plpgsql
stable
security invoker
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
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
            l.position, l.created_at, a.position, a.created_at;
end;
$$;

create or replace function public.my_course_progress()
returns table (
  course_id         uuid,
  total_lessons     integer,
  completed_lessons integer,
  next_lesson_id    uuid,
  last_viewed_at    timestamptz)
language plpgsql
stable
security invoker
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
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
   where c.status = 'published';
end;
$$;

create or replace function public.course_content_counts()
returns table (
  course_id         uuid,
  modules           integer,
  topics            integer,
  lessons           integer,
  published_lessons integer)
language plpgsql
stable
security invoker
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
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
                 from public.lessons x group by x.course_id) l on l.course_id = c.id;
end;
$$;
