-- Darslikni kamida N daqiqa oʻqish sharti va arena testining server tomonidagi darvozasi.
-- 1) lessons.min_read_minutes: darsni ochgandan (first_viewed_at) shuncha vaqt oʻtmaguncha
--    complete_lesson rad etadi. Arena darsliklari uchun standart — 20 daqiqa.
-- 2) start_quiz: arena mavzu testi darslik yakunlanmaguncha boshlanmaydi
--    (avval bu faqat interfeysda yashirilgan edi).

alter table public.lessons
  add column min_read_minutes smallint check (min_read_minutes between 1 and 180);

comment on column public.lessons.min_read_minutes is
  'Darsni "tugatdim" deb belgilashdan oldin ochilganidan beri oʻtishi kerak boʻlgan daqiqalar (NULL — cheklovsiz).';

update public.lessons l set min_read_minutes = 20
  from public.arena_sets s where s.lesson_id = l.id and l.min_read_minutes is null;

create or replace function private.tg_arena_set_lesson_min_read()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.lesson_id is not null then
    update public.lessons set min_read_minutes = 20
     where id = new.lesson_id and min_read_minutes is null;
  end if;
  return new;
end;
$$;

create trigger arena_sets_lesson_min_read after insert or update of lesson_id on public.arena_sets
  for each row execute function private.tg_arena_set_lesson_min_read();

create or replace function public.complete_lesson(p_lesson_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  l       public.lessons%rowtype;
  v_first timestamptz;
  v_done  timestamptz;
begin
  if private.my_role() is distinct from 'student' then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  select * into l from public.lessons where id = p_lesson_id;
  if not found or l.id not in (select private.my_student_lesson_ids()) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if l.video_provider <> 'none' then
    raise exception 'LMS:video_lesson_auto' using errcode = 'P0001';
  end if;

  if l.min_read_minutes is not null then
    -- Dars hali ochilmagan boʻlsa (qator yoʻq) v_first NULL boʻladi — rad etiladi;
    -- dars sahifasi ochilganda record_lesson_progress vaqtni boshlaydi.
    select lp.first_viewed_at, lp.completed_at into v_first, v_done from public.lesson_progress lp
     where lp.lesson_id = l.id and lp.student_id = v_uid;
    if v_done is null and (v_first is null or now() < v_first + make_interval(mins => l.min_read_minutes)) then
      raise exception 'LMS:lesson_min_time' using errcode = 'P0001';
    end if;
  end if;

  insert into public.lesson_progress as lp (lesson_id, student_id, completed_at)
  values (l.id, v_uid, now())
  on conflict (lesson_id, student_id) do update
     set completed_at   = coalesce(lp.completed_at, now()),
         last_viewed_at = now();
end;
$$;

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
  -- Arena: mavzu testi faqat darslik yakunlangandan keyin
  if exists (select 1 from public.arena_sets s
              where s.quiz_assignment_id = a.id and s.lesson_id is not null
                and not exists (select 1 from public.lesson_progress lp
                                 where lp.lesson_id = s.lesson_id and lp.student_id = v_uid
                                   and lp.completed_at is not null)) then
    raise exception 'LMS:quiz_lesson_first' using errcode = 'P0001';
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
