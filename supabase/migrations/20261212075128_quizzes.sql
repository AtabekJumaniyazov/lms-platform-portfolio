-- =====================================================================
-- 8-bosqich: onlayn testlar. Test — topshiriqning turi (assignments.kind = 'quiz'):
-- savollar, urinishlar, server vaqt chegarasi, avtomatik va qo'lda baholash.
-- To'g'ri javoblar o'quvchiga hech qachon to'g'ridan-to'g'ri ko'rinmaydi —
-- faqat RPC'lar orqali va sozlamaga ko'ra natijadan keyin.
-- Har o'quvchi uchun bitta "submissions" qatori eng yaxshi natijani ifodalaydi —
-- baholar jurnali, hisobotlar va tekshirish navbati avvalgidek ishlaydi.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Topshiriq turi va test sozlamalari
-- ---------------------------------------------------------------------
alter table public.assignments
  add column kind               text     not null default 'task' check (kind in ('task', 'quiz')),
  add column time_limit_minutes integer  check (time_limit_minutes between 1 and 600),
  add column max_attempts       smallint not null default 1 check (max_attempts between 1 and 10),
  add column shuffle_questions  boolean  not null default false,
  add column shuffle_options    boolean  not null default false,
  add column opens_at           timestamptz,
  add column show_answers       text     not null default 'after_submit'
                                         check (show_answers in ('never', 'after_submit', 'after_close')),
  add constraint assignments_quiz_window check (opens_at is null or due_at is null or opens_at < due_at);

create type public.quiz_question_kind as enum ('single', 'multiple', 'short', 'open');
create type public.quiz_attempt_status as enum ('in_progress', 'submitted', 'graded');

create table public.quiz_questions (
  id              uuid primary key default gen_random_uuid(),
  assignment_id   uuid not null references public.assignments (id) on delete cascade,
  course_id       uuid not null,
  organization_id uuid not null,
  position        integer not null default 0 check (position >= 0),
  kind            public.quiz_question_kind not null,
  prompt          text not null check (char_length(btrim(prompt)) between 1 and 5000),
  points          numeric(6,2) not null check (points > 0 and points <= 100),
  options         jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array'),
  answer          jsonb,
  created_at      timestamptz not null default now()
);
comment on column public.quiz_questions.answer is 'To''g''ri javob: single/multiple — variant id''lari, short — qabul qilinadigan javoblar, open — null. O''quvchiga ko''rinmaydi.';
create index quiz_questions_assignment_idx on public.quiz_questions (assignment_id, position);

create table public.quiz_attempts (
  id              uuid primary key default gen_random_uuid(),
  assignment_id   uuid not null references public.assignments (id) on delete restrict,
  student_id      uuid not null references public.profiles (id) on delete cascade,
  course_id       uuid not null,
  organization_id uuid not null,
  attempt_no      smallint not null check (attempt_no between 1 and 100),
  status          public.quiz_attempt_status not null default 'in_progress',
  started_at      timestamptz not null default now(),
  deadline_at     timestamptz,
  submitted_at    timestamptz,
  question_ids    uuid[] not null,
  option_orders   jsonb not null default '{}'::jsonb,
  answers         jsonb not null default '{}'::jsonb,
  results         jsonb not null default '{}'::jsonb,
  score           numeric(7,2),
  needs_review    boolean not null default false,
  feedback        text check (char_length(feedback) <= 5000),
  graded_by       uuid references public.profiles (id) on delete set null,
  graded_at       timestamptz,
  voided_at       timestamptz,
  voided_by       uuid references public.profiles (id) on delete set null,
  void_reason     text check (char_length(void_reason) <= 200),
  unique (assignment_id, student_id, attempt_no),
  check ((voided_at is null) = (void_reason is null))
);
comment on column public.quiz_attempts.results is 'Savol bo''yicha olingan ball {question_id: ball}; ochiq savol tekshirilguncha — null.';
create unique index quiz_attempts_one_open on public.quiz_attempts (assignment_id, student_id)
  where status = 'in_progress' and voided_at is null;
create index quiz_attempts_student_idx on public.quiz_attempts (student_id, assignment_id);
create index quiz_attempts_course_idx on public.quiz_attempts (course_id, status);

-- ---------------------------------------------------------------------
-- 2. Himoya triggerlari
-- ---------------------------------------------------------------------
-- Test natijasini faqat test funksiyalari yozadi (submit_assignment / grade_submission emas)
create or replace function private.quiz_sync_on()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(current_setting('lms.quiz_sync', true), '') = 'on'
$$;

create or replace function private.tg_quiz_submission_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.quiz_sync_on()
     and exists (select 1 from public.assignments a where a.id = new.assignment_id and a.kind = 'quiz') then
    raise exception 'LMS:quiz_use_attempts' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger submissions_quiz_guard before insert or update on public.submissions
  for each row execute function private.tg_quiz_submission_guard();
create trigger grades_quiz_guard before insert or update on public.grades
  for each row execute function private.tg_quiz_submission_guard();

-- Turini o'zgartirish (ishlar bor bo'lsa) va test balini qo'lda o'zgartirish yopiq
create or replace function private.tg_assignments_quiz_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.kind is distinct from old.kind
     and (exists (select 1 from public.submissions s where s.assignment_id = old.id)
          or exists (select 1 from public.quiz_attempts q where q.assignment_id = old.id)) then
    raise exception 'LMS:quiz_kind_locked' using errcode = 'P0001';
  end if;
  if new.kind = 'quiz' then
    new.allow_late_submissions := false;
    -- Test bali = savollar ballari yig'indisi (faqat save_quiz yozadi)
    if tg_op = 'UPDATE' and not private.quiz_sync_on() then
      new.max_score := old.max_score;
    end if;
  else
    new.time_limit_minutes := null;
    new.opens_at := null;
  end if;
  return new;
end;
$$;

create trigger assignments_quiz_guard before insert or update on public.assignments
  for each row execute function private.tg_assignments_quiz_guard();

-- ---------------------------------------------------------------------
-- 3. Baholash yordamchilari
-- ---------------------------------------------------------------------
-- Qisqa javobni solishtirish: kichik harf, ortiqcha bo'sh joysiz; son bo'lsa — son sifatida
create or replace function private.quiz_norm(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
           when btrim(coalesce(p_text, '')) ~ '^[-+]?\d+([.,]\d+)?$'
             then trim_scale(replace(btrim(p_text), ',', '.')::numeric)::text
           else lower(regexp_replace(btrim(coalesce(p_text, '')), '\s+', ' ', 'g'))
         end
$$;

-- Bitta javob uchun ball (ochiq savol — null)
create or replace function private.quiz_score(p_kind public.quiz_question_kind, p_points numeric, p_answer jsonb, p_given jsonb)
returns numeric
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_given text[];
  v_right text[];
begin
  if p_kind = 'open' then
    return null;
  end if;
  if p_given is null or p_given = 'null'::jsonb then
    return 0;
  end if;
  if p_kind = 'single' then
    return case when jsonb_typeof(p_given) = 'string' and p_answer ? (p_given #>> '{}') then p_points else 0 end;
  end if;
  if p_kind = 'multiple' then
    if jsonb_typeof(p_given) <> 'array' then
      return 0;
    end if;
    select coalesce(array_agg(distinct x order by x), '{}') into v_given from jsonb_array_elements_text(p_given) x;
    select coalesce(array_agg(distinct x order by x), '{}') into v_right from jsonb_array_elements_text(p_answer) x;
    return case when v_given = v_right then p_points else 0 end;
  end if;
  -- short
  if jsonb_typeof(p_given) <> 'string' or btrim(p_given #>> '{}') = '' then
    return 0;
  end if;
  return case when exists (select 1 from jsonb_array_elements_text(p_answer) a
                            where private.quiz_norm(a) = private.quiz_norm(p_given #>> '{}'))
              then p_points else 0 end;
end;
$$;

-- O'quvchining test natijasini submissions/grades'ga yozadi: eng yaxshi baholangan urinish;
-- tekshirilmagan urinish bo'lsa — "tekshirilishi kerak". Urinish qolmasa — natija o'chadi.
create or replace function private.sync_quiz_result(p_assignment_id uuid, p_student_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_best    numeric;
  v_pending boolean;
  v_last    timestamptz;
  v_sub     uuid;
begin
  perform set_config('lms.quiz_sync', 'on', true);
  select max(q.score) filter (where q.status = 'graded'),
         bool_or(q.status = 'submitted'),
         max(q.submitted_at)
    into v_best, v_pending, v_last
    from public.quiz_attempts q
   where q.assignment_id = p_assignment_id and q.student_id = p_student_id
     and q.voided_at is null and q.status <> 'in_progress';

  select s.id into v_sub from public.submissions s
   where s.assignment_id = p_assignment_id and s.student_id = p_student_id
   order by s.attempt_no limit 1;

  if v_last is null then
    if v_sub is not null then
      delete from public.submissions where id = v_sub;
    end if;
    perform set_config('lms.quiz_sync', '', true);
    return;
  end if;

  if v_sub is null then
    insert into public.submissions (assignment_id, student_id, attempt_no, status, is_late, submitted_at)
    values (p_assignment_id, p_student_id, 1, 'submitted', false, v_last)
    returning id into v_sub;
  else
    update public.submissions set submitted_at = v_last where id = v_sub;
  end if;

  if v_best is not null then
    insert into public.grades (submission_id, decision, score, graded_by, graded_at)
    values (v_sub, 'graded', v_best, auth.uid(), now())
    on conflict (submission_id) do update
       set score = excluded.score, decision = 'graded', graded_at = now()
     where public.grades.score is distinct from excluded.score;
  else
    delete from public.grades where submission_id = v_sub;
  end if;
  update public.submissions
     set status = (case when coalesce(v_pending, false) or v_best is null then 'submitted' else 'graded' end)::public.submission_status
   where id = v_sub;
  perform set_config('lms.quiz_sync', '', true);
end;
$$;

-- Urinishni yakunlash: avtomatik ballar; ochiq savol bo'lsa — tekshirishga
create or replace function private.finish_quiz_attempt(p_attempt_id uuid, p_at timestamptz)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v       public.quiz_attempts%rowtype;
  v_res   jsonb;
  v_open  boolean;
begin
  select * into v from public.quiz_attempts where id = p_attempt_id for update;
  if not found or v.status <> 'in_progress' then
    return;
  end if;
  select coalesce(jsonb_object_agg(q.id::text,
           to_jsonb(private.quiz_score(q.kind, q.points, q.answer, v.answers -> q.id::text))), '{}'::jsonb),
         coalesce(bool_or(q.kind = 'open'), false)
    into v_res, v_open
    from public.quiz_questions q
   where q.id = any (v.question_ids);
  update public.quiz_attempts
     set status = case when v_open then 'submitted' else 'graded' end::public.quiz_attempt_status,
         submitted_at = p_at,
         results = v_res,
         needs_review = v_open,
         score = case when v_open then null
                      else (select coalesce(sum(value::numeric), 0) from jsonb_each_text(v_res)) end,
         graded_at = case when v_open then null else now() end
   where id = v.id;
  perform private.sync_quiz_result(v.assignment_id, v.student_id);
end;
$$;

-- Vaqti o'tgan urinishlarni yakunlash (30 soniya tarmoq kechikishi uchun)
create or replace function private.finish_expired_attempts(p_assignment_id uuid, p_student_id uuid default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in
    select q.id, q.deadline_at from public.quiz_attempts q
     where q.assignment_id = p_assignment_id
       and (p_student_id is null or q.student_id = p_student_id)
       and q.status = 'in_progress' and q.voided_at is null
       and q.deadline_at is not null and q.deadline_at + interval '30 seconds' < now()
  loop
    perform private.finish_quiz_attempt(r.id, r.deadline_at);
  end loop;
end;
$$;

-- O'quvchiga to'g'ri javoblarni ko'rsatish mumkinmi
create or replace function private.quiz_reveal(a public.assignments)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case a.show_answers
           when 'after_submit' then true
           when 'after_close' then a.due_at is not null and now() > a.due_at
           else false
         end
$$;

-- ---------------------------------------------------------------------
-- 4. O'qituvchi: savollarni saqlash va nusxa olish
-- ---------------------------------------------------------------------
-- p_questions: [{kind, prompt, points, options: [{id, text}], answer}] — hammasi almashtiriladi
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
begin
  select * into a from public.assignments where id = p_assignment_id for update;
  if not found or a.kind <> 'quiz' or not private.can_edit_course(a.course_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.quiz_attempts t where t.assignment_id = a.id) then
    raise exception 'LMS:quiz_locked' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) not between 1 and 100 then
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
    insert into public.quiz_questions (assignment_id, course_id, organization_id, position, kind, prompt, points, options, answer)
    values (a.id, a.course_id, a.organization_id, v_pos, v_kind, btrim(q ->> 'prompt'), v_points, v_opts, v_answer);
    v_pos := v_pos + 1;
    v_total := v_total + v_points;
  end loop;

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
                                  max_attempts, shuffle_questions, shuffle_options, opens_at, show_answers)
  values (a.lesson_id, a.course_id, a.organization_id, left(a.title, 190) || ' (2)', a.description, null, a.max_score,
          false, false, a.position + 1, 'quiz', a.time_limit_minutes,
          a.max_attempts, a.shuffle_questions, a.shuffle_options, null, a.show_answers)
  returning id into v_new;
  perform set_config('lms.quiz_sync', '', true);
  insert into public.quiz_questions (assignment_id, course_id, organization_id, position, kind, prompt, points, options, answer)
  select v_new, q.course_id, q.organization_id, q.position, q.kind, q.prompt, q.points, q.options, q.answer
    from public.quiz_questions q where q.assignment_id = a.id;
  return v_new;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. O'quvchi: test holati, boshlash, javoblar, topshirish
-- ---------------------------------------------------------------------
create or replace function private.student_quiz(p_assignment_id uuid)
returns public.assignments
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a public.assignments%rowtype;
begin
  if private.my_role() is distinct from 'student' then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  select * into a from public.assignments where id = p_assignment_id;
  if not found or a.kind <> 'quiz' or not a.is_published
     or a.lesson_id not in (select private.my_student_lesson_ids()) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  return a;
end;
$$;

-- Test sahifasi: sozlamalar, urinishlar va boshlash mumkinligi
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
begin
  a := private.student_quiz(p_assignment_id);
  perform private.finish_expired_attempts(a.id, v_uid);
  select count(*) into v_used from public.quiz_attempts q
   where q.assignment_id = a.id and q.student_id = v_uid and q.voided_at is null;
  select q.id into v_open from public.quiz_attempts q
   where q.assignment_id = a.id and q.student_id = v_uid and q.status = 'in_progress' and q.voided_at is null;
  select count(*) into v_count from public.quiz_questions q where q.assignment_id = a.id;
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
    'questions', v_count, 'used', v_used, 'open_attempt', v_open,
    'can_start', v_reason is null and v_open is null, 'blocked', v_reason,
    'reveal', private.quiz_reveal(a),
    'best', (select max(q.score) from public.quiz_attempts q
              where q.assignment_id = a.id and q.student_id = v_uid and q.voided_at is null and q.status = 'graded'),
    'attempts', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', q.id, 'attempt_no', q.attempt_no, 'status', q.status, 'started_at', q.started_at,
               'submitted_at', q.submitted_at, 'score', q.score, 'voided', q.voided_at is not null)
             order by q.attempt_no)
        from public.quiz_attempts q where q.assignment_id = a.id and q.student_id = v_uid), '[]'::jsonb));
end;
$$;

create or replace function public.start_quiz(p_assignment_id uuid)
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

  select array_agg(q.id order by case when a.shuffle_questions then random() else q.position end)
    into v_qs from public.quiz_questions q where q.assignment_id = a.id;
  if v_qs is null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  select coalesce(jsonb_object_agg(q.id::text, (
           select jsonb_agg(o ->> 'id' order by case when a.shuffle_options then random() else ord end)
             from jsonb_array_elements(q.options) with ordinality as x(o, ord))), '{}'::jsonb)
    into v_orders
    from public.quiz_questions q where q.assignment_id = a.id and q.kind in ('single', 'multiple');
  select coalesce(max(q.attempt_no), 0) + 1 into v_no from public.quiz_attempts q
   where q.assignment_id = a.id and q.student_id = v_uid;

  insert into public.quiz_attempts (assignment_id, student_id, course_id, organization_id, attempt_no,
                                    deadline_at, question_ids, option_orders)
  values (a.id, v_uid, a.course_id, a.organization_id, v_no,
          case when a.time_limit_minutes is not null or a.due_at is not null then
            least(coalesce(now() + make_interval(mins => a.time_limit_minutes), a.due_at), coalesce(a.due_at, 'infinity'))
          end,
          v_qs, v_orders)
  returning id into v_id;
  return v_id;
end;
$$;

-- Urinish sahifasi (o'quvchi — o'zi; o'qituvchi/admin — nazoratidagi o'quvchi).
-- To'g'ri javoblar o'quvchiga faqat urinish tugagach va sozlama ruxsat bersa qaytadi.
create or replace function public.quiz_attempt_view(p_attempt_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  t        public.quiz_attempts%rowtype;
  a        public.assignments%rowtype;
  v_staff  boolean;
  v_reveal boolean;
  v_done   boolean;
begin
  select * into t from public.quiz_attempts where id = p_attempt_id;
  if not found then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  v_staff := private.my_role() <> 'student' and private.can_supervise(t.course_id, t.student_id);
  if not (v_staff or (private.my_role() = 'student' and t.student_id = auth.uid())) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if t.status = 'in_progress' and t.deadline_at is not null and t.deadline_at + interval '30 seconds' < now() then
    perform private.finish_quiz_attempt(t.id, t.deadline_at);
    select * into t from public.quiz_attempts where id = p_attempt_id;
  end if;
  select * into a from public.assignments where id = t.assignment_id;
  v_done := t.status <> 'in_progress';
  v_reveal := v_staff or (v_done and t.voided_at is null and private.quiz_reveal(a));

  return jsonb_build_object(
    'id', t.id, 'assignment_id', a.id, 'title', a.title, 'attempt_no', t.attempt_no, 'status', t.status,
    'student_id', t.student_id,
    'student_name', (select p.full_name from public.profiles p where p.id = t.student_id),
    'started_at', t.started_at, 'deadline_at', t.deadline_at, 'submitted_at', t.submitted_at,
    'now', now(), 'max_score', a.max_score, 'score', t.score, 'needs_review', t.needs_review,
    'feedback', t.feedback, 'voided', t.voided_at is not null, 'void_reason', t.void_reason,
    'show_answers', a.show_answers, 'reveal', v_reveal, 'staff', v_staff,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', q.id, 'kind', q.kind, 'prompt', q.prompt, 'points', q.points,
               'options', coalesce((
                 select jsonb_agg(o order by array_position(
                          array(select jsonb_array_elements_text(t.option_orders -> q.id::text)), o ->> 'id'))
                   from jsonb_array_elements(q.options) o), '[]'::jsonb),
               'given', t.answers -> q.id::text,
               'earned', case when v_done and (v_reveal or a.show_answers <> 'never') then t.results -> q.id::text end,
               'answer', case when v_reveal then q.answer end)
             order by array_position(t.question_ids, q.id))
        from public.quiz_questions q where q.id = any (t.question_ids)), '[]'::jsonb));
end;
$$;

-- Javoblarni saqlash (avtomatik saqlash): faqat o'z, tugamagan va vaqti o'tmagan urinish
create or replace function public.save_quiz_answers(p_attempt_id uuid, p_answers jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  t   public.quiz_attempts%rowtype;
  v   jsonb := '{}'::jsonb;
  k   text;
  val jsonb;
begin
  select * into t from public.quiz_attempts where id = p_attempt_id for update;
  if not found or t.student_id is distinct from auth.uid() or private.my_role() is distinct from 'student'
     or t.voided_at is not null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if t.status <> 'in_progress' then
    raise exception 'LMS:quiz_finished' using errcode = 'P0001';
  end if;
  -- Vaqt tugagan: urinish saqlangan javoblar bilan yakunlanadi (xato emas — mijoz natijaga o'tadi)
  if t.deadline_at is not null and now() > t.deadline_at + interval '30 seconds' then
    perform private.finish_quiz_attempt(t.id, t.deadline_at);
    return jsonb_build_object('status', 'finished');
  end if;
  if jsonb_typeof(p_answers) <> 'object' then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  for k, val in select * from jsonb_each(p_answers)
  loop
    if private.try_uuid(k) is null or not (private.try_uuid(k) = any (t.question_ids)) then
      continue;
    end if;
    if val is null or val = 'null'::jsonb then
      v := v || jsonb_build_object(k, null);
    elsif jsonb_typeof(val) = 'string' and char_length(val #>> '{}') <= 10000 then
      v := v || jsonb_build_object(k, val);
    elsif jsonb_typeof(val) = 'array' and jsonb_array_length(val) <= 10
          and not exists (select 1 from jsonb_array_elements(val) x where jsonb_typeof(x) <> 'string') then
      v := v || jsonb_build_object(k, val);
    else
      raise exception 'LMS:invalid_input' using errcode = 'P0001';
    end if;
  end loop;
  update public.quiz_attempts set answers = answers || v where id = t.id;
  return jsonb_build_object('status', 'in_progress', 'saved_at', now());
end;
$$;

create or replace function public.submit_quiz(p_attempt_id uuid, p_answers jsonb default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  t public.quiz_attempts%rowtype;
begin
  select * into t from public.quiz_attempts where id = p_attempt_id;
  if not found or t.student_id is distinct from auth.uid() or private.my_role() is distinct from 'student'
     or t.voided_at is not null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if t.status = 'in_progress' then
    if p_answers is not null and (t.deadline_at is null or now() <= t.deadline_at + interval '30 seconds') then
      perform public.save_quiz_answers(t.id, p_answers);
    end if;
    perform private.finish_quiz_attempt(t.id, least(now(), coalesce(t.deadline_at, now())));
  end if;
  select * into t from public.quiz_attempts where id = p_attempt_id;
  return jsonb_build_object('status', t.status, 'score', t.score);
end;
$$;

-- ---------------------------------------------------------------------
-- 6. O'qituvchi: ochiq savollarni baholash, urinishni bekor qilish, natijalar
-- ---------------------------------------------------------------------
-- p_scores: {question_id: ball} — faqat ochiq savollar uchun
create or replace function public.grade_quiz_attempt(p_attempt_id uuid, p_scores jsonb, p_feedback text default null)
returns numeric
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  t          public.quiz_attempts%rowtype;
  v_res      jsonb;
  v_feedback text := nullif(btrim(coalesce(p_feedback, '')), '');
  q          record;
  v_score    numeric;
begin
  select * into t from public.quiz_attempts where id = p_attempt_id for update;
  if not found or private.my_role() = 'student' or not private.can_supervise(t.course_id, t.student_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if t.status = 'in_progress' or t.voided_at is not null then
    raise exception 'LMS:quiz_not_gradable' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_scores) <> 'object' or char_length(v_feedback) > 5000 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  v_res := t.results;
  for q in select qq.id, qq.points from public.quiz_questions qq
            where qq.id = any (t.question_ids) and qq.kind = 'open'
  loop
    begin
      v_score := round((p_scores ->> q.id::text)::numeric, 2);
    exception when others then
      raise exception 'LMS:invalid_input' using errcode = 'P0001';
    end;
    if v_score is null then
      raise exception 'LMS:score_required' using errcode = 'P0001';
    end if;
    if v_score < 0 or v_score > q.points then
      raise exception 'LMS:score_out_of_range' using errcode = 'P0001';
    end if;
    v_res := v_res || jsonb_build_object(q.id::text, v_score);
  end loop;
  select coalesce(sum(value::numeric), 0) into v_score from jsonb_each_text(v_res);
  update public.quiz_attempts
     set results = v_res, score = v_score, status = 'graded', needs_review = false,
         feedback = v_feedback, graded_by = auth.uid(), graded_at = now()
   where id = t.id;
  perform private.sync_quiz_result(t.assignment_id, t.student_id);
  return v_score;
end;
$$;

create or replace function public.void_quiz_attempt(p_attempt_id uuid, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  t        public.quiz_attempts%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_title  text;
begin
  select * into t from public.quiz_attempts where id = p_attempt_id for update;
  if not found or private.my_role() = 'student' or not private.can_supervise(t.course_id, t.student_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if v_reason is null or char_length(v_reason) > 200 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  if t.voided_at is not null then
    raise exception 'LMS:quiz_attempt_voided' using errcode = 'P0001';
  end if;
  update public.quiz_attempts
     set voided_at = now(), voided_by = auth.uid(), void_reason = v_reason,
         status = case when status = 'in_progress' then 'submitted'::public.quiz_attempt_status else status end,
         submitted_at = coalesce(submitted_at, now())
   where id = t.id;
  perform private.sync_quiz_result(t.assignment_id, t.student_id);
  select p.full_name || ' — ' || a.title into v_title
    from public.profiles p, public.assignments a where p.id = t.student_id and a.id = t.assignment_id;
  perform private.write_audit('quiz_attempts.void', 'quiz_attempts', t.id::text, t.organization_id,
    jsonb_build_object('title', v_title, 'attempt_no', t.attempt_no, 'score', t.score, 'reason', v_reason));
end;
$$;

-- Natijalar: o'quvchilar (urinishlar, eng yaxshi ball) va savollar statistikasi
create or replace function public.quiz_results(p_assignment_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a public.assignments%rowtype;
begin
  select * into a from public.assignments where id = p_assignment_id;
  if not found or a.kind <> 'quiz' or private.my_role() = 'student'
     or not (private.can_edit_course(a.course_id)
             or exists (select 1 from private.my_supervised_pairs() sp where sp.course_id = a.course_id)) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  perform private.finish_expired_attempts(a.id, null);

  return (
    with att as (
      select t.* from public.quiz_attempts t
       where t.assignment_id = a.id and private.can_supervise(t.course_id, t.student_id)
    ), stu as (
      select distinct p.id, p.full_name, p.username, p.status
        from public.course_groups cg
        join public.group_members gm on gm.group_id = cg.group_id and gm.member_role = 'student'
        join public.profiles p on p.id = gm.user_id
       where cg.course_id = a.course_id and private.can_supervise(a.course_id, p.id)
      union
      select p.id, p.full_name, p.username, p.status
        from public.profiles p where p.id in (select student_id from att)
    )
    select jsonb_build_object(
      'assignment', jsonb_build_object('id', a.id, 'title', a.title, 'course_id', a.course_id, 'lesson_id', a.lesson_id,
                                       'max_score', a.max_score, 'max_attempts', a.max_attempts,
                                       'time_limit_minutes', a.time_limit_minutes, 'opens_at', a.opens_at,
                                       'due_at', a.due_at, 'is_published', a.is_published),
      'students', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', s.id, 'full_name', s.full_name, 'username', s.username, 'status', s.status,
                 'best', (select max(t.score) from att t where t.student_id = s.id and t.voided_at is null and t.status = 'graded'),
                 'attempts', coalesce((
                   select jsonb_agg(jsonb_build_object(
                            'id', t.id, 'attempt_no', t.attempt_no, 'status', t.status, 'score', t.score,
                            'started_at', t.started_at, 'submitted_at', t.submitted_at,
                            'needs_review', t.needs_review and t.voided_at is null,
                            'voided', t.voided_at is not null, 'void_reason', t.void_reason)
                          order by t.attempt_no)
                     from att t where t.student_id = s.id), '[]'::jsonb))
               order by s.full_name, s.username)
          from stu s), '[]'::jsonb),
      'questions', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', q.id, 'position', q.position, 'kind', q.kind, 'prompt', q.prompt, 'points', q.points,
                 'answered', (select count(*) from att t
                               where t.voided_at is null and t.status <> 'in_progress'
                                 and t.results ? q.id::text and t.results ->> q.id::text is not null),
                 'full', (select count(*) from att t
                           where t.voided_at is null and t.status <> 'in_progress'
                             and (t.results ->> q.id::text)::numeric >= q.points),
                 'average', (select round(avg((t.results ->> q.id::text)::numeric), 2) from att t
                              where t.voided_at is null and t.status <> 'in_progress'
                                and t.results ->> q.id::text is not null))
               order by q.position)
          from public.quiz_questions q where q.assignment_id = a.id), '[]'::jsonb),
      'pending', (select count(*) from att t where t.status = 'submitted' and t.voided_at is null))
  );
end;
$$;

-- ---------------------------------------------------------------------
-- 7. RLS va ruxsatlar
-- ---------------------------------------------------------------------
alter table public.quiz_questions enable row level security;
alter table public.quiz_attempts  enable row level security;

create policy quiz_questions_select on public.quiz_questions
  for select to authenticated using ((select private.can_edit_course(course_id)));
create policy quiz_attempts_select on public.quiz_attempts
  for select to authenticated using (
    (student_id = (select auth.uid()) and (select private.my_role()) = 'student')
    or ((select private.my_role()) <> 'student' and (select private.can_supervise(course_id, student_id))));

revoke all on public.quiz_questions, public.quiz_attempts from anon, authenticated;
grant all on public.quiz_questions, public.quiz_attempts to service_role;
-- Test sozlamalari (turi faqat yaratishda belgilanadi)
grant update (time_limit_minutes, max_attempts, shuffle_questions, shuffle_options, opens_at, show_answers)
  on public.assignments to authenticated;
grant select on public.quiz_questions, public.quiz_attempts to authenticated;

revoke execute on function
  private.quiz_sync_on(),
  private.tg_quiz_submission_guard(),
  private.tg_assignments_quiz_guard(),
  private.quiz_norm(text),
  private.quiz_score(public.quiz_question_kind, numeric, jsonb, jsonb),
  private.sync_quiz_result(uuid, uuid),
  private.finish_quiz_attempt(uuid, timestamptz),
  private.finish_expired_attempts(uuid, uuid),
  private.quiz_reveal(public.assignments),
  private.student_quiz(uuid)
from public, anon, authenticated;

revoke execute on function
  public.save_quiz(uuid, jsonb),
  public.duplicate_quiz(uuid),
  public.my_quiz(uuid),
  public.start_quiz(uuid),
  public.quiz_attempt_view(uuid),
  public.save_quiz_answers(uuid, jsonb),
  public.submit_quiz(uuid, jsonb),
  public.grade_quiz_attempt(uuid, jsonb, text),
  public.void_quiz_attempt(uuid, text),
  public.quiz_results(uuid)
from public, anon;
grant execute on function
  public.save_quiz(uuid, jsonb),
  public.duplicate_quiz(uuid),
  public.my_quiz(uuid),
  public.start_quiz(uuid),
  public.quiz_attempt_view(uuid),
  public.save_quiz_answers(uuid, jsonb),
  public.submit_quiz(uuid, jsonb),
  public.grade_quiz_attempt(uuid, jsonb, text),
  public.void_quiz_attempt(uuid, text),
  public.quiz_results(uuid)
to authenticated, service_role;
