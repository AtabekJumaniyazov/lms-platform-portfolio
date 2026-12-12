-- =====================================================================
-- Testda dasturlash tilini tanlash: savollar tillarga ajratiladi (python, cpp,
-- java, javascript; null — umumiy). Oʻquvchi test boshida tilni tanlaydi va
-- urinishga faqat shu til va umumiy savollar tushadi. Baza — 400 savolgacha.
-- Arena: katta-kichik harfni farqlamaydigan tekshiruvchi ('nocase').
-- =====================================================================
alter table public.quiz_questions
  add column language text check (language in ('python', 'cpp', 'java', 'javascript'));
alter table public.quiz_attempts
  add column language text check (language in ('python', 'cpp', 'java', 'javascript'));

alter table public.arena_problems drop constraint arena_problems_checker_check;
alter table public.arena_problems
  add constraint arena_problems_checker_check check (checker in ('exact', 'float', 'nocase'));

create or replace function public.save_quiz(p_assignment_id uuid, p_questions jsonb)
returns numeric
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a        public.assignments%rowtype;
  q        jsonb;
  v_kind   public.quiz_question_kind;
  v_opts   jsonb;
  v_ids    text[];
  v_answer jsonb;
  v_pos    integer := 0;
  v_total  numeric := 0;
  v_points numeric;
  v_first  numeric;
  v_lang   text;
  v_langs  integer;
begin
  select * into a from public.assignments where id = p_assignment_id for update;
  if not found or a.kind <> 'quiz' or not private.can_edit_course(a.course_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.quiz_attempts t where t.assignment_id = a.id) then
    raise exception 'LMS:quiz_locked' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) not between 1 and 400 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;

  delete from public.quiz_questions where assignment_id = a.id;
  for q in select * from jsonb_array_elements(p_questions)
  loop
    begin
      v_kind := (q ->> 'kind')::public.quiz_question_kind;
      v_points := round((q ->> 'points')::numeric, 2);
    exception when others then
      raise exception 'LMS:invalid_input' using errcode = 'P0001';
    end;
    if v_kind is null or v_points is null or v_points <= 0 or v_points > 100
       or char_length(btrim(coalesce(q ->> 'prompt', ''))) not between 1 and 5000 then
      raise exception 'LMS:invalid_input' using errcode = 'P0001';
    end if;
    -- Tasodifiy tanlovda barcha savollar bali teng bo'lishi kerak
    v_first := coalesce(v_first, v_points);
    if a.questions_per_attempt is not null and v_points <> v_first then
      raise exception 'LMS:quiz_pool_points' using errcode = 'P0001';
    end if;
    v_lang := nullif(btrim(coalesce(q ->> 'language', '')), '');
    if v_lang is not null and v_lang not in ('python', 'cpp', 'java', 'javascript') then
      raise exception 'LMS:invalid_input' using errcode = 'P0001';
    end if;
    v_opts := '[]'::jsonb;
    v_answer := null;
    if v_kind in ('single', 'multiple') then
      v_opts := q -> 'options';
      if jsonb_typeof(v_opts) <> 'array' or jsonb_array_length(v_opts) not between 2 and 10
         or exists (select 1 from jsonb_array_elements(v_opts) o
                     where jsonb_typeof(o -> 'id') <> 'string' or char_length(o ->> 'id') not between 1 and 40
                        or char_length(btrim(coalesce(o ->> 'text', ''))) not between 1 and 1000) then
        raise exception 'LMS:invalid_input' using errcode = 'P0001';
      end if;
      select array_agg(o ->> 'id') into v_ids from jsonb_array_elements(v_opts) o;
      if (select count(distinct x) from unnest(v_ids) x) <> cardinality(v_ids) then
        raise exception 'LMS:invalid_input' using errcode = 'P0001';
      end if;
      v_answer := q -> 'answer';
      if jsonb_typeof(v_answer) <> 'array' or jsonb_array_length(v_answer) < 1
         or (v_kind = 'single' and jsonb_array_length(v_answer) <> 1)
         or exists (select 1 from jsonb_array_elements_text(v_answer) x where not (x = any (v_ids))) then
        raise exception 'LMS:invalid_input' using errcode = 'P0001';
      end if;
      select jsonb_agg(jsonb_build_object('id', o ->> 'id', 'text', btrim(o ->> 'text'))) into v_opts
        from jsonb_array_elements(v_opts) o;
    elsif v_kind = 'short' then
      v_answer := q -> 'answer';
      if jsonb_typeof(v_answer) <> 'array' or jsonb_array_length(v_answer) not between 1 and 10
         or exists (select 1 from jsonb_array_elements(v_answer) x
                     where jsonb_typeof(x) <> 'string' or char_length(btrim(x #>> '{}')) not between 1 and 200) then
        raise exception 'LMS:invalid_input' using errcode = 'P0001';
      end if;
      select jsonb_agg(btrim(x)) into v_answer from jsonb_array_elements_text(v_answer) x;
    end if;
    insert into public.quiz_questions (assignment_id, course_id, organization_id, position, kind, prompt, points, options, answer, language)
    values (a.id, a.course_id, a.organization_id, v_pos, v_kind, btrim(q ->> 'prompt'), v_points, v_opts, v_answer, v_lang);
    v_pos := v_pos + 1;
    v_total := v_total + v_points;
  end loop;

  -- Tillarga ajratilgan bazada bir urinish — bitta til savollari (umumiy + shu til)
  select count(distinct language) into v_langs from public.quiz_questions where assignment_id = a.id and language is not null;
  if v_langs > 0 and a.questions_per_attempt is null then
    raise exception 'LMS:quiz_pool_points' using errcode = 'P0001';
  end if;
  if a.questions_per_attempt is not null and (v_langs > 0 or a.questions_per_attempt < v_pos) then
    v_total := a.questions_per_attempt * v_first;
  end if;
  if v_total > 1000 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  perform set_config('lms.quiz_sync', 'on', true);
  update public.assignments set max_score = v_total where id = a.id;
  perform set_config('lms.quiz_sync', '', true);
  return v_total;
end;
$$;

create or replace function public.duplicate_quiz(p_assignment_id uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a     public.assignments%rowtype;
  v_new uuid;
begin
  select * into a from public.assignments where id = p_assignment_id;
  if not found or a.kind <> 'quiz' or not private.can_edit_course(a.course_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  perform set_config('lms.quiz_sync', 'on', true);
  insert into public.assignments (lesson_id, course_id, organization_id, title, description, due_at, max_score,
                                  allow_late_submissions, is_published, position, kind, time_limit_minutes,
                                  max_attempts, shuffle_questions, shuffle_options, opens_at, show_answers, questions_per_attempt)
  values (a.lesson_id, a.course_id, a.organization_id, left(a.title, 190) || ' (2)', a.description, null, a.max_score,
          false, false, a.position + 1, 'quiz', a.time_limit_minutes,
          a.max_attempts, a.shuffle_questions, a.shuffle_options, null, a.show_answers, a.questions_per_attempt)
  returning id into v_new;
  perform set_config('lms.quiz_sync', '', true);
  insert into public.quiz_questions (assignment_id, course_id, organization_id, position, kind, prompt, points, options, answer, language)
  select v_new, q.course_id, q.organization_id, q.position, q.kind, q.prompt, q.points, q.options, q.answer, q.language
    from public.quiz_questions q where q.assignment_id = a.id;
  return v_new;
end;
$$;

create or replace function public.my_quiz(p_assignment_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a        public.assignments;
  v_uid    uuid := auth.uid();
  v_used   integer;
  v_open   uuid;
  v_count  integer;
  v_reason text;
  v_langs  jsonb;
begin
  a := private.student_quiz(p_assignment_id);
  perform private.finish_expired_attempts(a.id, v_uid);
  select count(*) into v_used from public.quiz_attempts q
   where q.assignment_id = a.id and q.student_id = v_uid and q.voided_at is null;
  select q.id into v_open from public.quiz_attempts q
   where q.assignment_id = a.id and q.student_id = v_uid and q.status = 'in_progress' and q.voided_at is null;
  select count(*) into v_count from public.quiz_questions q where q.assignment_id = a.id;
  select jsonb_agg(distinct q.language) into v_langs from public.quiz_questions q
   where q.assignment_id = a.id and q.language is not null;
  -- Savollar bazasidan tasodifiy tanlov: urinishdagi savollar soni
  if a.questions_per_attempt is not null then
    v_count := least(v_count, a.questions_per_attempt);
  end if;
  v_reason := case
    when v_open is not null then null
    when v_count = 0 then 'no_questions'
    when a.opens_at is not null and now() < a.opens_at then 'not_open'
    when a.due_at is not null and now() >= a.due_at then 'closed'
    when v_used >= a.max_attempts then 'no_attempts'
  end;
  return jsonb_build_object(
    'id', a.id, 'title', a.title, 'description', a.description, 'max_score', a.max_score,
    'time_limit_minutes', a.time_limit_minutes, 'max_attempts', a.max_attempts,
    'opens_at', a.opens_at, 'due_at', a.due_at, 'show_answers', a.show_answers,
    'questions', v_count, 'languages', coalesce(v_langs, '[]'::jsonb), 'used', v_used, 'open_attempt', v_open,
    'can_start', v_reason is null and v_open is null, 'blocked', v_reason,
    'reveal', private.quiz_reveal(a),
    'best', (select max(q.score) from public.quiz_attempts q
              where q.assignment_id = a.id and q.student_id = v_uid and q.voided_at is null and q.status = 'graded'),
    'attempts', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', q.id, 'attempt_no', q.attempt_no, 'status', q.status, 'started_at', q.started_at,
               'submitted_at', q.submitted_at, 'score', q.score, 'voided', q.voided_at is not null, 'language', q.language)
             order by q.attempt_no)
        from public.quiz_attempts q where q.assignment_id = a.id and q.student_id = v_uid), '[]'::jsonb));
end;
$$;

drop function public.start_quiz(uuid);
create or replace function public.start_quiz(p_assignment_id uuid, p_language text default null)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a        public.assignments;
  v_uid    uuid := auth.uid();
  v_id     uuid;
  v_no     smallint;
  v_qs     uuid[];
  v_orders jsonb;
  v_langs  text[];
  v_lang   text := nullif(btrim(coalesce(p_language, '')), '');
begin
  a := private.student_quiz(p_assignment_id);
  -- Bir vaqtdagi ikki so'rovdan himoya
  perform 1 from public.assignments where id = a.id for update;
  perform private.finish_expired_attempts(a.id, v_uid);
  select q.id into v_id from public.quiz_attempts q
   where q.assignment_id = a.id and q.student_id = v_uid and q.status = 'in_progress' and q.voided_at is null;
  if v_id is not null then
    return v_id;
  end if;
  if a.opens_at is not null and now() < a.opens_at then
    raise exception 'LMS:quiz_not_open' using errcode = 'P0001';
  end if;
  if a.due_at is not null and now() >= a.due_at then
    raise exception 'LMS:quiz_closed' using errcode = 'P0001';
  end if;
  if (select count(*) from public.quiz_attempts q
       where q.assignment_id = a.id and q.student_id = v_uid and q.voided_at is null) >= a.max_attempts then
    raise exception 'LMS:quiz_no_attempts' using errcode = 'P0001';
  end if;

  select array_agg(distinct q.language) into v_langs from public.quiz_questions q
   where q.assignment_id = a.id and q.language is not null;
  if v_langs is not null and (v_lang is null or not (v_lang = any (v_langs))) then
    raise exception 'LMS:quiz_language' using errcode = 'P0001';
  end if;
  if v_langs is null then
    v_lang := null;
  end if;

  if a.questions_per_attempt is not null then
    -- Savollar bazasidan tasodifiy N ta (tanlangan til + umumiy savollar)
    select array_agg(x.id) into v_qs from (
      select q.id from public.quiz_questions q
       where q.assignment_id = a.id and (v_lang is null or q.language is null or q.language = v_lang)
       order by random() limit a.questions_per_attempt) x;
  else
    select array_agg(q.id order by case when a.shuffle_questions then random() else q.position end)
      into v_qs from public.quiz_questions q where q.assignment_id = a.id;
  end if;
  if v_qs is null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  select coalesce(jsonb_object_agg(q.id::text, (
           select jsonb_agg(o ->> 'id' order by case when a.shuffle_options then random() else ord end)
             from jsonb_array_elements(q.options) with ordinality as x(o, ord))), '{}'::jsonb)
    into v_orders
    from public.quiz_questions q where q.id = any (v_qs) and q.kind in ('single', 'multiple');
  select coalesce(max(q.attempt_no), 0) + 1 into v_no from public.quiz_attempts q
   where q.assignment_id = a.id and q.student_id = v_uid;

  insert into public.quiz_attempts (assignment_id, student_id, course_id, organization_id, attempt_no,
                                    deadline_at, question_ids, option_orders, language)
  values (a.id, v_uid, a.course_id, a.organization_id, v_no,
          case when a.time_limit_minutes is not null or a.due_at is not null then
            least(coalesce(now() + make_interval(mins => a.time_limit_minutes), a.due_at), coalesce(a.due_at, 'infinity'))
          end,
          v_qs, v_orders, v_lang)
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.start_quiz(uuid, text) from public, anon;
grant execute on function public.start_quiz(uuid, text) to authenticated;
