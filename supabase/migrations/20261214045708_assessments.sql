-- Nazoratlar: Formativ (10), BSB (50), ChSB (40) — chorak boʻyicha jami 100 ball.
--   * assignments.assessment / quarter — topshiriq yoki test qaysi nazoratga tegishli;
--   * assignments.rubric — baholash bandlari [{id, task, label, text, points}];
--   * grades.rubric_checks — oʻqituvchi belgilagan bandlar (ball serverda hisoblanadi);
--   * assignment_topics — oʻquvchiga biriktirilgan loyiha mavzusi;
--   * assessment_journal — nazorat jurnali (xodim — guruh, oʻquvchi — faqat oʻzi; RLS orqali);
--   * assignment_duplicate_files — bir xil fayl topshirgan oʻquvchilar (koʻchirishdan himoya).

alter table public.assignments
  add column assessment text check (assessment in ('formative', 'bsb', 'chsb')),
  add column quarter    smallint check (quarter between 1 and 4),
  add column rubric     jsonb,
  add constraint assignments_assessment_quarter check ((assessment is null) = (quarter is null));

create or replace function private.valid_rubric(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is null or (
    jsonb_typeof(p) = 'array' and jsonb_array_length(p) between 1 and 60
    and not exists (
      select 1 from jsonb_array_elements(p) e
       where jsonb_typeof(e) <> 'object'
          or coalesce(e ->> 'id', '') !~ '^[a-z0-9_-]{1,20}$'
          or char_length(coalesce(e ->> 'text', '')) not between 1 and 500
          or jsonb_typeof(e -> 'points') <> 'number'
          or (e ->> 'points')::numeric <= 0 or (e ->> 'points')::numeric > 1000)
    and (select count(distinct e ->> 'id') from jsonb_array_elements(p) e) = jsonb_array_length(p));
$$;
alter table public.assignments add constraint assignments_rubric_valid check (private.valid_rubric(rubric));

grant update (assessment, quarter, rubric, proctored) on public.assignments to authenticated;

alter table public.grades add column rubric_checks text[];

-- ---------------------------------------------------------------------
-- Loyiha mavzulari
-- ---------------------------------------------------------------------
create table public.assignment_topics (
  assignment_id    uuid not null references public.assignments (id) on delete cascade,
  student_id       uuid not null references public.profiles (id) on delete cascade,
  course_id        uuid not null,
  organization_id  uuid not null,
  topic            text not null check (char_length(btrim(topic)) between 1 and 200),
  set_by           uuid references public.profiles (id) on delete set null,
  set_at           timestamptz not null default now(),
  primary key (assignment_id, student_id)
);
create index assignment_topics_student_idx on public.assignment_topics (student_id);

alter table public.assignment_topics enable row level security;
revoke all on public.assignment_topics from anon, authenticated;
grant select on public.assignment_topics to authenticated;
grant all on public.assignment_topics to service_role;
create policy assignment_topics_select on public.assignment_topics for select to authenticated
  using (student_id = (select auth.uid()) or private.can_supervise(course_id, student_id));

create or replace function public.set_assignment_topic(p_assignment_id uuid, p_student_id uuid, p_topic text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a public.assignments%rowtype;
  v_topic text := nullif(btrim(coalesce(p_topic, '')), '');
begin
  select * into a from public.assignments where id = p_assignment_id;
  if not found or private.my_role() = 'student' or not private.can_supervise(a.course_id, p_student_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if v_topic is null then
    delete from public.assignment_topics where assignment_id = a.id and student_id = p_student_id;
    return;
  end if;
  if char_length(v_topic) > 200 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  insert into public.assignment_topics (assignment_id, student_id, course_id, organization_id, topic, set_by)
  values (a.id, p_student_id, a.course_id, a.organization_id, v_topic, auth.uid())
  on conflict (assignment_id, student_id) do update
     set topic = excluded.topic, set_by = excluded.set_by, set_at = now();
end;
$$;

-- ---------------------------------------------------------------------
-- Rubrika bilan baholash: ball belgilangan bandlar yigʻindisi (serverda)
-- ---------------------------------------------------------------------
create or replace function public.grade_with_rubric(p_submission_id uuid, p_checks text[], p_feedback text default null)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sub    public.submissions%rowtype;
  v_rubric jsonb;
  v_checks text[] := coalesce(p_checks, '{}');
  v_score  numeric;
  v_id     uuid;
begin
  select * into v_sub from public.submissions where id = p_submission_id;
  if not found or private.my_role() = 'student' or not private.can_supervise(v_sub.course_id, v_sub.student_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  select a.rubric into v_rubric from public.assignments a where a.id = v_sub.assignment_id;
  if v_rubric is null then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  if exists (select 1 from unnest(v_checks) c
              where not exists (select 1 from jsonb_array_elements(v_rubric) e where e ->> 'id' = c)) then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  select coalesce(sum((e ->> 'points')::numeric), 0) into v_score
    from jsonb_array_elements(v_rubric) e where e ->> 'id' = any (v_checks);
  v_id := public.grade_submission(v_sub.id, 'graded', v_score, p_feedback);
  update public.grades set rubric_checks = (select array_agg(distinct c order by c) from unnest(v_checks) c)
   where id = v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Nazorat jurnali: xodim — oʻzi kuzatadigan oʻquvchilar, oʻquvchi — faqat oʻzi
-- ---------------------------------------------------------------------
create or replace function public.assessment_journal(p_course_id uuid, p_quarter smallint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with asg as (
    select a.id, a.title, a.assessment, a.kind, a.max_score, a.due_at, a.position, a.created_at
      from public.assignments a
     where a.course_id = p_course_id and a.quarter = p_quarter and a.assessment is not null and a.is_published
       and (private.is_course_staff(p_course_id) or p_course_id in (select private.my_student_course_ids()))
  ), stu as (
    select p.id, p.full_name, p.username,
           array_agg(distinct g.name order by g.name) as group_names,
           array_agg(distinct g.id) as group_ids
      from public.course_groups cg
      join public.groups g         on g.id = cg.group_id
      join public.group_members gm on gm.group_id = cg.group_id and gm.member_role = 'student'
      join public.profiles p       on p.id = gm.user_id and p.status = 'active'
     where cg.course_id = p_course_id
       and case when private.my_role() = 'student' then p.id = auth.uid()
                else private.can_supervise(p_course_id, p.id) end
     group by p.id, p.full_name, p.username
  ), task_scores as (
    select distinct on (s.assignment_id, s.student_id)
           s.assignment_id, s.student_id, s.status::text as status, s.is_late, g.score
      from public.submissions s
      left join public.grades g on g.submission_id = s.id and g.decision = 'graded'
     where s.assignment_id in (select id from asg where kind = 'task')
     order by s.assignment_id, s.student_id, s.attempt_no desc
  ), quiz_scores as (
    select q.assignment_id, q.student_id,
           case when bool_or(q.status = 'in_progress') then 'in_progress' else 'done' end as status,
           max(q.score) filter (where q.status <> 'in_progress') as score
      from public.quiz_attempts q
     where q.assignment_id in (select id from asg where kind = 'quiz') and q.voided_at is null
     group by q.assignment_id, q.student_id
  )
  select jsonb_build_object(
    'assessments', coalesce((select jsonb_agg(jsonb_build_object(
                     'id', x.id, 'title', x.title, 'assessment', x.assessment, 'kind', x.kind,
                     'max_score', x.max_score, 'due_at', x.due_at)
                   order by case x.assessment when 'formative' then 1 when 'bsb' then 2 else 3 end,
                            x.due_at nulls last, x.position, x.created_at) from asg x), '[]'::jsonb),
    'students', coalesce((select jsonb_agg(jsonb_build_object(
                  'id', x.id, 'full_name', x.full_name, 'username', x.username,
                  'groups', to_jsonb(x.group_names), 'group_ids', to_jsonb(x.group_ids))
                order by x.full_name) from stu x), '[]'::jsonb),
    'cells', coalesce((
      select jsonb_agg(c) from (
        select jsonb_build_object('assignment_id', t.assignment_id, 'student_id', t.student_id,
                                  'status', t.status, 'late', t.is_late, 'score', t.score) as c
          from task_scores t where t.student_id in (select id from stu)
        union all
        select jsonb_build_object('assignment_id', q.assignment_id, 'student_id', q.student_id,
                                  'status', q.status, 'late', false, 'score', q.score)
          from quiz_scores q where q.student_id in (select id from stu)) z), '[]'::jsonb));
$$;

-- ---------------------------------------------------------------------
-- Bir xil fayllar (Storage eTag = fayl mazmunining xeshi)
-- ---------------------------------------------------------------------
create or replace function public.assignment_duplicate_files(p_assignment_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a public.assignments%rowtype;
begin
  select * into a from public.assignments where id = p_assignment_id;
  if not found or private.my_role() = 'student' or not private.is_course_staff(a.course_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('file_name', d.file_name, 'students', d.students))
      from (
        select min(sf.file_name) as file_name,
               jsonb_agg(distinct p.full_name) as students
          from public.submission_files sf
          join storage.objects o on o.bucket_id = 'submissions' and o.name = sf.storage_path
          join public.profiles p on p.id = sf.student_id
         where sf.assignment_id = a.id and o.metadata ->> 'eTag' is not null
         group by o.metadata ->> 'eTag'
        having count(distinct sf.student_id) > 1) d), '[]'::jsonb);
end;
$$;

revoke execute on function public.set_assignment_topic(uuid, uuid, text), public.grade_with_rubric(uuid, text[], text),
  public.assessment_journal(uuid, smallint), public.assignment_duplicate_files(uuid) from public, anon;
grant execute on function public.set_assignment_topic(uuid, uuid, text), public.grade_with_rubric(uuid, text[], text),
  public.assessment_journal(uuid, smallint), public.assignment_duplicate_files(uuid) to authenticated;
revoke all on function private.valid_rubric(jsonb) from public, anon;
grant execute on function private.valid_rubric(jsonb) to authenticated, service_role;
