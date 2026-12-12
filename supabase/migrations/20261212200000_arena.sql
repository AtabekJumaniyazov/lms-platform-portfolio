-- =====================================================================
-- 10-bosqich: Dasturlash arenasi.
-- Mavzu (arena_sets) = darslik (dars) -> test (quiz) -> ketma-ket ochiladigan masalalar.
-- Yashirin testlar (arena_tests) hech kimga REST orqali ko'rinmaydi — faqat
-- service_role tekshiruv uchun oladi. Kod Judge0 serverida tekshiriladi,
-- natija faqat service_role RPC orqali yoziladi (XP, tanga, streak, nishonlar).
-- Arena sessiyasi: to'liq ekran, qoidabuzarliklar jurnali, chiqish — 5 ta masala
-- yoki o'qituvchi kodi (kod bcrypt xesh ko'rinishida saqlanadi).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Test: 100 tadan tasodifiy N ta savol
-- ---------------------------------------------------------------------
alter table public.assignments
  add column questions_per_attempt smallint check (questions_per_attempt between 1 and 100);
comment on column public.assignments.questions_per_attempt is
  'Har urinishda savollar bazasidan tasodifiy tanlanadigan savollar soni (null — hammasi). Bunda barcha savollar bali teng bo''lishi shart.';

-- ---------------------------------------------------------------------
-- 1. Jadvallar
-- ---------------------------------------------------------------------
create table public.arena_sets (
  id                    uuid primary key default gen_random_uuid(),
  organization_id       uuid not null references public.organizations (id) on delete cascade,
  course_id             uuid not null references public.courses (id) on delete cascade,
  lesson_id             uuid references public.lessons (id) on delete set null,
  quiz_assignment_id    uuid references public.assignments (id) on delete set null,
  quiz_pass_percent     smallint not null default 60 check (quiz_pass_percent between 0 and 100),
  slug                  text not null check (slug ~ '^[a-z0-9-]{2,40}$'),
  title                 text not null check (char_length(btrim(title)) between 2 and 150),
  description           text check (char_length(description) <= 2000),
  position              integer not null default 0 check (position >= 0),
  session_goal          smallint not null default 5 check (session_goal between 1 and 50),
  lock_after_violations smallint not null default 3 check (lock_after_violations between 1 and 20),
  is_published          boolean not null default false,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (course_id, slug)
);
create index arena_sets_course_idx on public.arena_sets (course_id, position);

create table public.arena_problems (
  id               uuid primary key default gen_random_uuid(),
  set_id           uuid not null references public.arena_sets (id) on delete cascade,
  course_id        uuid not null,
  organization_id  uuid not null,
  position         integer not null check (position >= 0),
  code             text not null check (char_length(code) between 1 and 40),
  title            text not null check (char_length(btrim(title)) between 1 and 150),
  statement        text not null check (char_length(statement) between 1 and 20000),
  input_spec       text check (char_length(input_spec) <= 5000),
  output_spec      text check (char_length(output_spec) <= 5000),
  note             text check (char_length(note) <= 2000),
  samples          jsonb not null default '[]'::jsonb check (jsonb_typeof(samples) = 'array'),
  checker          text not null default 'exact' check (checker in ('exact', 'float')),
  eps              numeric(12,10) check (eps is null or eps > 0),
  time_limit_ms    integer not null default 2000 check (time_limit_ms between 200 and 10000),
  memory_kb        integer not null default 262144 check (memory_kb between 16384 and 524288),
  constraint_rule  jsonb check (constraint_rule is null or jsonb_typeof(constraint_rule) = 'object'),
  hint             text check (char_length(hint) <= 5000),
  xp               smallint not null default 10 check (xp between 1 and 500),
  coins            smallint not null default 5 check (coins between 0 and 200),
  author           text check (char_length(author) <= 200),
  source           text check (char_length(source) <= 300),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (set_id, position),
  unique (set_id, code)
);
comment on column public.arena_problems.hint is 'Maslahat — o''quvchiga faqat ochilgandan keyin (3 xato urinish yoki tanga evaziga) RPC orqali qaytadi.';

create table public.arena_tests (
  id          uuid primary key default gen_random_uuid(),
  problem_id  uuid not null references public.arena_problems (id) on delete cascade,
  position    integer not null check (position >= 0),
  input       text not null check (char_length(input) <= 200000),
  output      text not null check (char_length(output) <= 200000),
  unique (problem_id, position)
);
comment on table public.arena_tests is 'Yashirin testlar. Faqat service_role (tekshiruv serveri) o''qiydi.';

create table public.arena_sessions (
  id               uuid primary key default gen_random_uuid(),
  set_id           uuid not null references public.arena_sets (id) on delete cascade,
  student_id       uuid not null references public.profiles (id) on delete cascade,
  course_id        uuid not null,
  organization_id  uuid not null,
  goal             smallint not null check (goal between 0 and 50),
  solved_count     smallint not null default 0,
  violations       smallint not null default 0,
  strikes          smallint not null default 0,
  locked_at        timestamptz,
  code_fails       smallint not null default 0,
  code_fail_at     timestamptz,
  started_at       timestamptz not null default now(),
  last_seen_at     timestamptz not null default now(),
  ended_at         timestamptz,
  exit_reason      text check (exit_reason in ('goal', 'teacher_code', 'staff', 'set_done')),
  ended_by         uuid references public.profiles (id) on delete set null
);
create unique index arena_sessions_active_key on public.arena_sessions (student_id) where ended_at is null;
create index arena_sessions_set_idx on public.arena_sessions (set_id, started_at desc);

create table public.arena_violations (
  id          bigint generated always as identity primary key,
  session_id  uuid not null references public.arena_sessions (id) on delete cascade,
  student_id  uuid not null,
  course_id   uuid not null,
  kind        text not null check (kind in ('fullscreen_exit', 'blur', 'hidden', 'blocked_key', 'paste', 'copy', 'context_menu', 'devtools', 'reload')),
  locked      boolean not null default false,
  created_at  timestamptz not null default now()
);
create index arena_violations_session_idx on public.arena_violations (session_id, created_at);

create table public.arena_submissions (
  id               uuid primary key default gen_random_uuid(),
  problem_id       uuid not null references public.arena_problems (id) on delete cascade,
  set_id           uuid not null,
  student_id       uuid not null references public.profiles (id) on delete cascade,
  course_id        uuid not null,
  organization_id  uuid not null,
  session_id       uuid references public.arena_sessions (id) on delete set null,
  language         text not null check (language in ('python', 'cpp', 'java', 'javascript')),
  source           text not null check (char_length(source) between 1 and 65536),
  status           text not null default 'pending'
                   check (status in ('pending', 'accepted', 'wrong_answer', 'time_limit', 'memory_limit',
                                     'runtime_error', 'compile_error', 'constraint', 'judge_error')),
  passed           smallint,
  total            smallint,
  failed_test      smallint,
  time_ms          integer,
  memory_kb        integer,
  message          text check (char_length(message) <= 4000),
  xp_awarded       smallint not null default 0,
  coins_awarded    smallint not null default 0,
  created_at       timestamptz not null default now(),
  judged_at        timestamptz
);
create index arena_submissions_student_idx on public.arena_submissions (student_id, created_at desc);
create index arena_submissions_problem_idx on public.arena_submissions (problem_id, student_id, created_at desc);
create index arena_submissions_set_idx on public.arena_submissions (set_id, created_at desc);

create table public.arena_progress (
  problem_id        uuid not null references public.arena_problems (id) on delete cascade,
  student_id        uuid not null references public.profiles (id) on delete cascade,
  set_id            uuid not null,
  course_id         uuid not null,
  organization_id   uuid not null,
  attempts          integer not null default 0,
  failed_attempts   integer not null default 0,
  solved_at         timestamptz,
  solved_language   text,
  hint_unlocked_at  timestamptz,
  hint_paid         boolean not null default false,
  primary key (problem_id, student_id)
);
create index arena_progress_student_idx on public.arena_progress (student_id, set_id);

create table public.arena_profiles (
  student_id        uuid primary key references public.profiles (id) on delete cascade,
  organization_id   uuid not null,
  xp                integer not null default 0 check (xp >= 0),
  coins             integer not null default 0 check (coins >= 0),
  streak            integer not null default 0,
  best_streak       integer not null default 0,
  last_active_date  date,
  freezes           smallint not null default 0 check (freezes between 0 and 2),
  avatar            text not null default 'avatar-fox',
  frame             text not null default 'frame-none',
  name_color        text not null default 'color-default',
  last_run_at       timestamptz,
  last_submit_at    timestamptz,
  updated_at        timestamptz not null default now()
);

create table public.arena_items (
  key       text primary key check (key ~ '^[a-z0-9-]{2,40}$'),
  kind      text not null check (kind in ('avatar', 'frame', 'color', 'freeze')),
  price     integer not null check (price between 0 and 10000),
  data      jsonb not null default '{}'::jsonb,
  position  integer not null default 0
);

create table public.arena_purchases (
  student_id  uuid not null references public.profiles (id) on delete cascade,
  item_key    text not null references public.arena_items (key) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (student_id, item_key)
);

create table public.arena_badges (
  student_id  uuid not null references public.profiles (id) on delete cascade,
  badge       text not null check (badge ~ '^[a-z0-9_]{2,40}$'),
  earned_at   timestamptz not null default now(),
  primary key (student_id, badge)
);

create table public.arena_ledger (
  id               bigint generated always as identity primary key,
  student_id       uuid not null references public.profiles (id) on delete cascade,
  organization_id  uuid not null,
  course_id        uuid,
  xp_delta         integer not null default 0,
  coin_delta       integer not null default 0,
  reason           text not null check (reason in ('solve', 'first_try', 'streak', 'badge', 'purchase', 'hint', 'prize', 'freeze_used')),
  ref              text check (char_length(ref) <= 100),
  note             text check (char_length(note) <= 300),
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now()
);
create index arena_ledger_student_idx on public.arena_ledger (student_id, created_at desc);
create index arena_ledger_org_time_idx on public.arena_ledger (organization_id, created_at);

create table public.arena_group_codes (
  group_id         uuid primary key references public.groups (id) on delete cascade,
  organization_id  uuid not null,
  code_hash        text not null,
  updated_by       uuid references public.profiles (id) on delete set null,
  updated_at       timestamptz not null default now()
);
comment on table public.arena_group_codes is 'O''qituvchi kodi (bcrypt). Arenadan erta chiqish va bloklangan sessiyani ochish uchun.';

-- Do'kon katalogi (original emoji avatarlar, CSS ramkalar va ism ranglari)
insert into public.arena_items (key, kind, price, data, position) values
  ('avatar-fox',      'avatar', 0,   '{"emoji":"🦊"}', 1),
  ('avatar-cat',      'avatar', 30,  '{"emoji":"🐱"}', 2),
  ('avatar-panda',    'avatar', 30,  '{"emoji":"🐼"}', 3),
  ('avatar-owl',      'avatar', 40,  '{"emoji":"🦉"}', 4),
  ('avatar-rocket',   'avatar', 50,  '{"emoji":"🚀"}', 5),
  ('avatar-tiger',    'avatar', 60,  '{"emoji":"🐯"}', 6),
  ('avatar-robot',    'avatar', 70,  '{"emoji":"🤖"}', 7),
  ('avatar-dragon',   'avatar', 90,  '{"emoji":"🐲"}', 8),
  ('avatar-brain',    'avatar', 100, '{"emoji":"🧠"}', 9),
  ('avatar-unicorn',  'avatar', 120, '{"emoji":"🦄"}', 10),
  ('avatar-alien',    'avatar', 150, '{"emoji":"👾"}', 11),
  ('avatar-crown',    'avatar', 250, '{"emoji":"👑"}', 12),
  ('frame-none',      'frame',  0,   '{}', 20),
  ('frame-bronze',    'frame',  40,  '{}', 21),
  ('frame-silver',    'frame',  80,  '{}', 22),
  ('frame-neon',      'frame',  120, '{}', 23),
  ('frame-gold',      'frame',  150, '{}', 24),
  ('frame-fire',      'frame',  200, '{}', 25),
  ('frame-rainbow',   'frame',  300, '{}', 26),
  ('color-default',   'color',  0,   '{}', 40),
  ('color-emerald',   'color',  30,  '{}', 41),
  ('color-sky',       'color',  30,  '{}', 42),
  ('color-violet',    'color',  50,  '{}', 43),
  ('color-amber',     'color',  50,  '{}', 44),
  ('color-rose',      'color',  50,  '{}', 45),
  ('color-gradient',  'color',  200, '{}', 46),
  ('streak-freeze',   'freeze', 40,  '{}', 60);

-- Bog'liq maydonlarni to'ldirish
create or replace function private.tg_arena_problems_fill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select s.course_id, s.organization_id into new.course_id, new.organization_id
    from public.arena_sets s where s.id = new.set_id;
  new.updated_at := now();
  return new;
end;
$$;
create trigger arena_problems_fill before insert or update on public.arena_problems
  for each row execute function private.tg_arena_problems_fill();

create or replace function private.tg_arena_sets_fill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select c.organization_id into new.organization_id from public.courses c where c.id = new.course_id;
  if new.lesson_id is not null and not exists (
       select 1 from public.lessons l where l.id = new.lesson_id and l.course_id = new.course_id) then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  if new.quiz_assignment_id is not null and not exists (
       select 1 from public.assignments a where a.id = new.quiz_assignment_id and a.course_id = new.course_id and a.kind = 'quiz') then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger arena_sets_fill before insert or update on public.arena_sets
  for each row execute function private.tg_arena_sets_fill();

-- ---------------------------------------------------------------------
-- 2. RLS: o'qish — faqat nazoratdagilar; yozish — faqat RPC orqali
-- ---------------------------------------------------------------------
alter table public.arena_sets        enable row level security;
alter table public.arena_problems    enable row level security;
alter table public.arena_tests       enable row level security;
alter table public.arena_sessions    enable row level security;
alter table public.arena_violations  enable row level security;
alter table public.arena_submissions enable row level security;
alter table public.arena_progress    enable row level security;
alter table public.arena_profiles    enable row level security;
alter table public.arena_items       enable row level security;
alter table public.arena_purchases   enable row level security;
alter table public.arena_badges      enable row level security;
alter table public.arena_ledger      enable row level security;
alter table public.arena_group_codes enable row level security;

-- Kursni ko'ra oladigan xodim (super admin, markaz admini, kurs o'qituvchisi)
create or replace function private.is_course_staff(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.my_role() in ('super_admin', 'admin', 'teacher') and (
    private.can_edit_course(p_course_id)
    or p_course_id in (select private.my_teacher_course_ids()))
$$;

create policy arena_sets_select on public.arena_sets for select to authenticated
  using ((select private.is_course_staff(course_id))
         or (is_published and course_id in (select private.my_student_course_ids())));
create policy arena_problems_select on public.arena_problems for select to authenticated
  using ((select private.is_course_staff(course_id)));
-- arena_tests: siyosat yo'q — hech kim REST orqali o'qiy olmaydi
create policy arena_sessions_select on public.arena_sessions for select to authenticated
  using (student_id = (select auth.uid()) or (select private.can_supervise(course_id, student_id)));
create policy arena_violations_select on public.arena_violations for select to authenticated
  using (student_id = (select auth.uid()) or (select private.can_supervise(course_id, student_id)));
create policy arena_submissions_select on public.arena_submissions for select to authenticated
  using (student_id = (select auth.uid()) or (select private.can_supervise(course_id, student_id)));
create policy arena_progress_select on public.arena_progress for select to authenticated
  using (student_id = (select auth.uid()) or (select private.can_supervise(course_id, student_id)));
create policy arena_profiles_select on public.arena_profiles for select to authenticated
  using (student_id = (select auth.uid())
         or student_id in (select private.my_visible_profile_ids()));
create policy arena_items_select on public.arena_items for select to authenticated using (true);
create policy arena_purchases_select on public.arena_purchases for select to authenticated
  using (student_id = (select auth.uid()));
create policy arena_badges_select on public.arena_badges for select to authenticated
  using (student_id = (select auth.uid()) or student_id in (select private.my_visible_profile_ids()));
create policy arena_ledger_select on public.arena_ledger for select to authenticated
  using (student_id = (select auth.uid())
         or (private.my_role() in ('super_admin', 'admin', 'teacher')
             and student_id in (select private.my_visible_profile_ids())));

revoke all on public.arena_sets, public.arena_problems, public.arena_tests, public.arena_sessions,
              public.arena_violations, public.arena_submissions, public.arena_progress, public.arena_profiles,
              public.arena_items, public.arena_purchases, public.arena_badges, public.arena_ledger,
              public.arena_group_codes
  from anon, authenticated;
grant all on public.arena_sets, public.arena_problems, public.arena_tests, public.arena_sessions,
             public.arena_violations, public.arena_submissions, public.arena_progress, public.arena_profiles,
             public.arena_items, public.arena_purchases, public.arena_badges, public.arena_ledger,
             public.arena_group_codes
  to service_role;
grant select on public.arena_sets, public.arena_problems, public.arena_sessions, public.arena_violations,
                public.arena_progress, public.arena_profiles, public.arena_items, public.arena_purchases,
                public.arena_badges, public.arena_ledger
  to authenticated;
-- Yuborilgan kod: o'quvchi o'zinikini, o'qituvchi nazoratidagilarnikini ko'radi
grant select on public.arena_submissions to authenticated;
-- O'quvchi mavzuni faqat publikatsiya ustunlari orqali ko'radi
grant update (is_published, quiz_pass_percent, session_goal, lock_after_violations) on public.arena_sets to authenticated;
create policy arena_sets_update on public.arena_sets for update to authenticated
  using ((select private.can_edit_course(course_id)))
  with check ((select private.can_edit_course(course_id)));

-- ---------------------------------------------------------------------
-- 3. Yordamchilar
-- ---------------------------------------------------------------------
create or replace function private.arena_profile(p_student_id uuid)
returns public.arena_profiles
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  r public.arena_profiles%rowtype;
begin
  select * into r from public.arena_profiles where student_id = p_student_id;
  if not found then
    insert into public.arena_profiles (student_id, organization_id)
    select p.id, p.organization_id from public.profiles p where p.id = p_student_id
    on conflict (student_id) do nothing;
    select * into r from public.arena_profiles where student_id = p_student_id;
  end if;
  return r;
end;
$$;

-- O'quvchi mavzuga kira oladimi: nashr qilingan, o'z kursida
create or replace function private.arena_student_set(p_set_id uuid)
returns public.arena_sets
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.arena_sets%rowtype;
begin
  if private.my_role() is distinct from 'student' then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  select * into s from public.arena_sets where id = p_set_id;
  if not found or not s.is_published or s.course_id not in (select private.my_student_course_ids()) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  return s;
end;
$$;

-- Darslik va test bosqichlari holati
create or replace function private.arena_gate(p_set public.arena_sets, p_student_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_lesson_done boolean := true;
  v_best        numeric;
  v_max         numeric;
  v_quiz_ok     boolean := true;
begin
  if p_set.lesson_id is not null then
    select exists (select 1 from public.lesson_progress lp
                    where lp.lesson_id = p_set.lesson_id and lp.student_id = p_student_id and lp.completed_at is not null)
      into v_lesson_done;
  end if;
  if p_set.quiz_assignment_id is not null then
    select a.max_score into v_max from public.assignments a where a.id = p_set.quiz_assignment_id;
    select max(q.score) into v_best from public.quiz_attempts q
     where q.assignment_id = p_set.quiz_assignment_id and q.student_id = p_student_id
       and q.voided_at is null and q.status = 'graded';
    v_quiz_ok := v_best is not null and coalesce(v_max, 0) > 0
                 and v_best * 100 >= v_max * p_set.quiz_pass_percent;
  end if;
  return jsonb_build_object(
    'lesson_done', v_lesson_done,
    'quiz_best', v_best, 'quiz_max', v_max, 'quiz_passed', v_quiz_ok,
    'problems_open', v_lesson_done and v_quiz_ok);
end;
$$;

-- Masala ochiqmi: bosqichlar o'tilgan va oldingi barcha masalalar yechilgan
create or replace function private.arena_problem_open(p_problem public.arena_problems, p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.arena_problems p
     where p.set_id = p_problem.set_id and p.position < p_problem.position
       and not exists (select 1 from public.arena_progress g
                        where g.problem_id = p.id and g.student_id = p_student_id and g.solved_at is not null))
$$;

-- O'qituvchi kodini tekshirish: o'quvchining shu kursga ulangan guruhlaridan biri
create or replace function private.arena_code_ok(p_session public.arena_sessions, p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(btrim(p_code), '') <> '' and exists (
    select 1
      from public.group_members gm
      join public.course_groups cg on cg.group_id = gm.group_id and cg.course_id = p_session.course_id
      join public.arena_group_codes c on c.group_id = gm.group_id
     where gm.user_id = p_session.student_id and gm.member_role = 'student'
       and c.code_hash = extensions.crypt(btrim(p_code), c.code_hash))
$$;

-- Kod urinishlarini cheklash: 10 daqiqada 5 ta xato
create or replace function private.arena_check_code(p_session_id uuid, p_code text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.arena_sessions%rowtype;
begin
  select * into s from public.arena_sessions where id = p_session_id for update;
  if s.code_fail_at is not null and s.code_fail_at > now() - interval '10 minutes' and s.code_fails >= 5 then
    raise exception 'LMS:arena_code_rate' using errcode = 'P0001';
  end if;
  if private.arena_code_ok(s, p_code) then
    update public.arena_sessions set code_fails = 0, code_fail_at = null where id = s.id;
    return true;
  end if;
  update public.arena_sessions
     set code_fails = case when code_fail_at is null or code_fail_at < now() - interval '10 minutes' then 1 else code_fails + 1 end,
         code_fail_at = now()
   where id = s.id;
  return false;
end;
$$;

-- O'quvchining faol sessiyasi (yo'q bo'lsa null)
create or replace function private.arena_active_session(p_student_id uuid)
returns public.arena_sessions
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.arena_sessions where student_id = p_student_id and ended_at is null
$$;

-- Nishonlar va ularning mukofoti
create or replace function private.arena_grant_badge(p_student_id uuid, p_org uuid, p_badge text, p_coins integer)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  insert into public.arena_badges (student_id, badge) values (p_student_id, p_badge)
  on conflict do nothing;
  if not found then
    return false;
  end if;
  if p_coins > 0 then
    update public.arena_profiles set coins = coins + p_coins, updated_at = now() where student_id = p_student_id;
    insert into public.arena_ledger (student_id, organization_id, coin_delta, reason, ref)
    values (p_student_id, p_org, p_coins, 'badge', p_badge);
  end if;
  return true;
end;
$$;

create or replace function private.arena_check_badges(p_student_id uuid, p_org uuid, p_set_id uuid)
returns text[]
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_solved   integer;
  v_first    integer;
  v_langs    integer;
  v_streak   integer;
  v_new      text[] := '{}';
  v_set_left integer;
begin
  select count(*) filter (where solved_at is not null),
         count(*) filter (where solved_at is not null and failed_attempts = 0)
    into v_solved, v_first
    from public.arena_progress where student_id = p_student_id;
  select count(distinct language) into v_langs from public.arena_submissions
   where student_id = p_student_id and status = 'accepted';
  select best_streak into v_streak from public.arena_profiles where student_id = p_student_id;
  select count(*) into v_set_left from public.arena_problems p
   where p.set_id = p_set_id
     and not exists (select 1 from public.arena_progress g
                      where g.problem_id = p.id and g.student_id = p_student_id and g.solved_at is not null);

  if v_solved >= 1  and private.arena_grant_badge(p_student_id, p_org, 'first_solve', 5)    then v_new := v_new || 'first_solve'::text; end if;
  if v_solved >= 10 and private.arena_grant_badge(p_student_id, p_org, 'solved_10', 15)     then v_new := v_new || 'solved_10'::text; end if;
  if v_solved >= 25 and private.arena_grant_badge(p_student_id, p_org, 'solved_25', 30)     then v_new := v_new || 'solved_25'::text; end if;
  if v_solved >= 50 and private.arena_grant_badge(p_student_id, p_org, 'solved_50', 60)     then v_new := v_new || 'solved_50'::text; end if;
  if v_solved >= 100 and private.arena_grant_badge(p_student_id, p_org, 'solved_100', 120)  then v_new := v_new || 'solved_100'::text; end if;
  if v_first >= 10  and private.arena_grant_badge(p_student_id, p_org, 'sniper_10', 25)     then v_new := v_new || 'sniper_10'::text; end if;
  if v_first >= 30  and private.arena_grant_badge(p_student_id, p_org, 'sniper_30', 60)     then v_new := v_new || 'sniper_30'::text; end if;
  if v_langs >= 2   and private.arena_grant_badge(p_student_id, p_org, 'bilingual', 15)     then v_new := v_new || 'bilingual'::text; end if;
  if v_langs >= 4   and private.arena_grant_badge(p_student_id, p_org, 'polyglot', 50)      then v_new := v_new || 'polyglot'::text; end if;
  if v_streak >= 3  and private.arena_grant_badge(p_student_id, p_org, 'streak_3', 10)      then v_new := v_new || 'streak_3'::text; end if;
  if v_streak >= 7  and private.arena_grant_badge(p_student_id, p_org, 'streak_7', 25)      then v_new := v_new || 'streak_7'::text; end if;
  if v_streak >= 30 and private.arena_grant_badge(p_student_id, p_org, 'streak_30', 100)    then v_new := v_new || 'streak_30'::text; end if;
  if v_set_left = 0 and private.arena_grant_badge(p_student_id, p_org, 'set_complete', 50)  then v_new := v_new || 'set_complete'::text; end if;
  return v_new;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. O'quvchi RPC'lari
-- ---------------------------------------------------------------------
-- Arena bosh sahifasi: mavzular, bosqichlar holati, profil va faol sessiya
create or replace function public.arena_overview()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_prof public.arena_profiles;
  v_act public.arena_sessions;
begin
  if private.my_role() is distinct from 'student' then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  v_prof := private.arena_profile(v_uid);
  v_act := private.arena_active_session(v_uid);
  return jsonb_build_object(
    'profile', to_jsonb(v_prof) - 'last_run_at' - 'last_submit_at',
    'badges', coalesce((select jsonb_agg(b.badge order by b.earned_at) from public.arena_badges b where b.student_id = v_uid), '[]'::jsonb),
    'solved_total', (select count(*) from public.arena_progress g where g.student_id = v_uid and g.solved_at is not null),
    'active_session', case when v_act.id is null then null
                           else jsonb_build_object('id', v_act.id, 'set_id', v_act.set_id) end,
    'sets', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'title', s.title, 'description', s.description, 'course_id', s.course_id,
               'course_title', c.title, 'lesson_id', s.lesson_id, 'quiz_assignment_id', s.quiz_assignment_id,
               'quiz_pass_percent', s.quiz_pass_percent, 'session_goal', s.session_goal,
               'gate', private.arena_gate(s, v_uid),
               'total', (select count(*) from public.arena_problems p where p.set_id = s.id),
               'solved', (select count(*) from public.arena_progress g
                           where g.set_id = s.id and g.student_id = v_uid and g.solved_at is not null))
             order by c.title, s.position)
        from public.arena_sets s
        join public.courses c on c.id = s.course_id
       where s.is_published and s.course_id in (select private.my_student_course_ids())), '[]'::jsonb));
end;
$$;

-- Mavzu sahifasi: masalalar ro'yxati; ochiq masalalarning to'liq sharti
create or replace function public.arena_set_view(p_set_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s     public.arena_sets;
  v_uid uuid := auth.uid();
  v_g   jsonb;
  v_act public.arena_sessions;
begin
  s := private.arena_student_set(p_set_id);
  v_g := private.arena_gate(s, v_uid);
  v_act := private.arena_active_session(v_uid);
  if v_act.id is not null and v_act.set_id = s.id then
    update public.arena_sessions set last_seen_at = now() where id = v_act.id;
  end if;
  return jsonb_build_object(
    'id', s.id, 'title', s.title, 'description', s.description, 'course_id', s.course_id,
    'lesson_id', s.lesson_id, 'quiz_assignment_id', s.quiz_assignment_id, 'quiz_pass_percent', s.quiz_pass_percent,
    'session_goal', s.session_goal, 'lock_after_violations', s.lock_after_violations,
    'gate', v_g,
    'session', case when v_act.id is null then null else jsonb_build_object(
        'id', v_act.id, 'set_id', v_act.set_id, 'goal', v_act.goal, 'solved_count', v_act.solved_count,
        'violations', v_act.violations, 'strikes', v_act.strikes, 'locked', v_act.locked_at is not null,
        'started_at', v_act.started_at) end,
    'problems', coalesce((
      select jsonb_agg(x.j order by x.position) from (
        select p.position, jsonb_build_object(
          'id', p.id, 'position', p.position, 'code', p.code, 'title', p.title, 'xp', p.xp, 'coins', p.coins,
          'solved', g.solved_at is not null, 'attempts', coalesce(g.attempts, 0),
          'open', o.open,
          'detail', case when (v_g ->> 'problems_open')::boolean and o.open then jsonb_build_object(
              'statement', p.statement, 'input_spec', p.input_spec, 'output_spec', p.output_spec, 'note', p.note,
              'samples', p.samples, 'time_limit_ms', p.time_limit_ms, 'memory_kb', p.memory_kb,
              'checker', p.checker, 'eps', p.eps, 'author', p.author, 'source', p.source,
              'constraint', p.constraint_rule ->> 'message',
              'has_hint', p.hint is not null,
              'hint', case when g.hint_unlocked_at is not null then p.hint end,
              'hint_free_after', 3, 'failed_attempts', coalesce(g.failed_attempts, 0),
              'last', (select jsonb_build_object('language', b.language, 'source', b.source, 'status', b.status)
                         from public.arena_submissions b
                        where b.problem_id = p.id and b.student_id = v_uid
                        order by b.created_at desc limit 1)) end) as j
          from public.arena_problems p
          left join public.arena_progress g on g.problem_id = p.id and g.student_id = v_uid
          cross join lateral (select private.arena_problem_open(p, v_uid) as open) o
         where p.set_id = s.id) x), '[]'::jsonb));
end;
$$;

-- Sessiyani boshlash (to'liq ekran rejimi). Faol sessiya bo'lsa — o'shani qaytaradi.
create or replace function public.arena_start_session(p_set_id uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s       public.arena_sets;
  v_uid   uuid := auth.uid();
  v_act   public.arena_sessions;
  v_left  integer;
  v_id    uuid;
begin
  s := private.arena_student_set(p_set_id);
  perform private.arena_profile(v_uid);
  perform 1 from public.arena_profiles where student_id = v_uid for update;
  v_act := private.arena_active_session(v_uid);
  if v_act.id is not null then
    if v_act.set_id <> s.id then
      raise exception 'LMS:arena_other_session' using errcode = 'P0001';
    end if;
    return v_act.id;
  end if;
  if not (private.arena_gate(s, v_uid) ->> 'problems_open')::boolean then
    raise exception 'LMS:arena_gate' using errcode = 'P0001';
  end if;
  select count(*) into v_left from public.arena_problems p
   where p.set_id = s.id
     and not exists (select 1 from public.arena_progress g
                      where g.problem_id = p.id and g.student_id = v_uid and g.solved_at is not null);
  if v_left = 0 then
    raise exception 'LMS:arena_set_done' using errcode = 'P0001';
  end if;
  insert into public.arena_sessions (set_id, student_id, course_id, organization_id, goal)
  values (s.id, v_uid, s.course_id, s.organization_id, least(s.session_goal, v_left))
  returning id into v_id;
  return v_id;
end;
$$;

-- Qoidabuzarlik: jurnal; chegaradan oshsa sessiya bloklanadi
create or replace function public.arena_violation(p_session_id uuid, p_kind text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  t      public.arena_sessions%rowtype;
  v_lim  smallint;
  v_lock boolean;
begin
  select * into t from public.arena_sessions where id = p_session_id for update;
  if not found or t.student_id is distinct from auth.uid() or t.ended_at is not null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if p_kind not in ('fullscreen_exit', 'blur', 'hidden', 'blocked_key', 'paste', 'copy', 'context_menu', 'devtools', 'reload') then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  -- Bloklangan sessiyada takroriy hodisalar faqat jurnalga yoziladi
  if t.locked_at is not null then
    if (select count(*) from public.arena_violations v where v.session_id = t.id and v.created_at > now() - interval '1 minute') < 30 then
      insert into public.arena_violations (session_id, student_id, course_id, kind, locked)
      values (t.id, t.student_id, t.course_id, p_kind, true);
    end if;
    return jsonb_build_object('violations', t.violations, 'strikes', t.strikes, 'locked', true);
  end if;
  -- Bir xil hodisaning ketma-ket takrori (masalan blur+hidden) 3 soniyada bitta deb hisoblanadi
  if exists (select 1 from public.arena_violations v
              where v.session_id = t.id and v.created_at > now() - interval '3 seconds') then
    insert into public.arena_violations (session_id, student_id, course_id, kind)
    values (t.id, t.student_id, t.course_id, p_kind);
    return jsonb_build_object('violations', t.violations, 'strikes', t.strikes, 'locked', false);
  end if;
  select s.lock_after_violations into v_lim from public.arena_sets s where s.id = t.set_id;
  v_lock := t.strikes + 1 >= v_lim;
  update public.arena_sessions
     set violations = violations + 1, strikes = strikes + 1,
         locked_at = case when v_lock then now() end, last_seen_at = now()
   where id = t.id;
  insert into public.arena_violations (session_id, student_id, course_id, kind, locked)
  values (t.id, t.student_id, t.course_id, p_kind, v_lock);
  return jsonb_build_object('violations', t.violations + 1, 'strikes', t.strikes + 1, 'locked', v_lock, 'limit', v_lim);
end;
$$;

-- Bloklangan sessiyani o'qituvchi kodi bilan ochish
create or replace function public.arena_unlock(p_session_id uuid, p_code text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  t public.arena_sessions%rowtype;
begin
  select * into t from public.arena_sessions where id = p_session_id;
  if not found or t.student_id is distinct from auth.uid() or t.ended_at is not null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if not private.arena_check_code(t.id, p_code) then
    return false;
  end if;
  update public.arena_sessions set locked_at = null, strikes = 0 where id = t.id;
  return true;
end;
$$;

-- Chiqish: maqsad (5 ta masala) bajarilgan, mavzu tugagan yoki o'qituvchi kodi to'g'ri
create or replace function public.arena_exit(p_session_id uuid, p_code text default null)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  t        public.arena_sessions%rowtype;
  v_left   integer;
  v_reason text;
begin
  select * into t from public.arena_sessions where id = p_session_id;
  if not found or t.student_id is distinct from auth.uid() or t.ended_at is not null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  select count(*) into v_left from public.arena_problems p
   where p.set_id = t.set_id
     and not exists (select 1 from public.arena_progress g
                      where g.problem_id = p.id and g.student_id = t.student_id and g.solved_at is not null);
  if t.locked_at is null and t.solved_count >= t.goal then
    v_reason := 'goal';
  elsif t.locked_at is null and v_left = 0 then
    v_reason := 'set_done';
  elsif p_code is not null and private.arena_check_code(t.id, p_code) then
    v_reason := 'teacher_code';
  elsif p_code is not null then
    return 'wrong_code';
  else
    raise exception 'LMS:arena_exit_locked' using errcode = 'P0001';
  end if;
  update public.arena_sessions set ended_at = now(), exit_reason = v_reason, locked_at = null where id = t.id;
  return v_reason;
end;
$$;

-- Maslahatni tanga evaziga (yoki 3 xatodan keyin bepul) ochish
create or replace function public.arena_unlock_hint(p_problem_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  p       public.arena_problems%rowtype;
  s       public.arena_sets;
  g       public.arena_progress%rowtype;
  v_price constant integer := 15;
  v_free  boolean;
begin
  select * into p from public.arena_problems where id = p_problem_id;
  if not found then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  s := private.arena_student_set(p.set_id);
  if p.hint is null or not (private.arena_gate(s, v_uid) ->> 'problems_open')::boolean
     or not private.arena_problem_open(p, v_uid) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  perform private.arena_profile(v_uid);
  insert into public.arena_progress (problem_id, student_id, set_id, course_id, organization_id)
  values (p.id, v_uid, p.set_id, p.course_id, p.organization_id)
  on conflict do nothing;
  select * into g from public.arena_progress where problem_id = p.id and student_id = v_uid for update;
  if g.hint_unlocked_at is not null then
    return p.hint;
  end if;
  v_free := g.failed_attempts >= 3 or g.solved_at is not null;
  if not v_free then
    update public.arena_profiles set coins = coins - v_price, updated_at = now()
     where student_id = v_uid and coins >= v_price;
    if not found then
      raise exception 'LMS:arena_no_coins' using errcode = 'P0001';
    end if;
    insert into public.arena_ledger (student_id, organization_id, course_id, coin_delta, reason, ref)
    values (v_uid, p.organization_id, p.course_id, -v_price, 'hint', p.code);
  end if;
  update public.arena_progress set hint_unlocked_at = now(), hint_paid = not v_free
   where problem_id = p.id and student_id = v_uid;
  return p.hint;
end;
$$;

-- Do'kon: sotib olish va kiyish
create or replace function public.arena_buy(p_item_key text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  i     public.arena_items%rowtype;
  pr    public.arena_profiles;
begin
  if private.my_role() is distinct from 'student' then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  select * into i from public.arena_items where key = p_item_key;
  if not found then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  pr := private.arena_profile(v_uid);
  perform 1 from public.arena_profiles where student_id = v_uid for update;
  if i.kind = 'freeze' then
    if pr.freezes >= 2 then
      raise exception 'LMS:arena_freeze_max' using errcode = 'P0001';
    end if;
  elsif i.price = 0 or exists (select 1 from public.arena_purchases x where x.student_id = v_uid and x.item_key = i.key) then
    raise exception 'LMS:arena_owned' using errcode = 'P0001';
  end if;
  update public.arena_profiles
     set coins = coins - i.price,
         freezes = freezes + case when i.kind = 'freeze' then 1 else 0 end,
         updated_at = now()
   where student_id = v_uid and coins >= i.price;
  if not found then
    raise exception 'LMS:arena_no_coins' using errcode = 'P0001';
  end if;
  if i.kind <> 'freeze' then
    insert into public.arena_purchases (student_id, item_key) values (v_uid, i.key);
  end if;
  insert into public.arena_ledger (student_id, organization_id, coin_delta, reason, ref)
  values (v_uid, pr.organization_id, -i.price, 'purchase', i.key);
  select * into pr from public.arena_profiles where student_id = v_uid;
  return jsonb_build_object('coins', pr.coins, 'freezes', pr.freezes);
end;
$$;

create or replace function public.arena_equip(p_item_key text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  i     public.arena_items%rowtype;
begin
  if private.my_role() is distinct from 'student' then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  select * into i from public.arena_items where key = p_item_key;
  if not found or i.kind = 'freeze'
     or (i.price > 0 and not exists (select 1 from public.arena_purchases x where x.student_id = v_uid and x.item_key = i.key)) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  perform private.arena_profile(v_uid);
  update public.arena_profiles
     set avatar = case when i.kind = 'avatar' then i.key else avatar end,
         frame = case when i.kind = 'frame' then i.key else frame end,
         name_color = case when i.kind = 'color' then i.key else name_color end,
         updated_at = now()
   where student_id = v_uid;
end;
$$;

-- Reyting: kurs (va ixtiyoriy guruh) bo'yicha davr XP'si
create or replace function public.arena_leaderboard(p_course_id uuid, p_period text default 'week', p_group_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from timestamptz;
  v_me   uuid := auth.uid();
begin
  if not (private.is_course_staff(p_course_id) or p_course_id in (select private.my_student_course_ids())) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if p_group_id is not null and not exists (select 1 from public.course_groups cg
                                             where cg.course_id = p_course_id and cg.group_id = p_group_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  -- O'quvchi faqat o'z guruhining reytingini ko'radi
  if private.my_role() = 'student' and (p_group_id is null or not exists (
       select 1 from public.group_members gm where gm.group_id = p_group_id and gm.user_id = v_me)) then
    select gm.group_id into p_group_id
      from public.group_members gm join public.course_groups cg on cg.group_id = gm.group_id
     where gm.user_id = v_me and cg.course_id = p_course_id
     order by gm.added_at limit 1;
  end if;
  v_from := case p_period
              when 'week'  then (date_trunc('week', now() at time zone 'Asia/Tashkent')) at time zone 'Asia/Tashkent'
              when 'month' then (date_trunc('month', now() at time zone 'Asia/Tashkent')) at time zone 'Asia/Tashkent'
              else '-infinity'::timestamptz end;
  return coalesce((
    select jsonb_agg(r order by (r ->> 'xp')::integer desc, r ->> 'name')
      from (
        select jsonb_build_object(
                 'student_id', pr.id, 'name', pr.full_name, 'me', pr.id = v_me,
                 'xp', coalesce((select sum(l.xp_delta) from public.arena_ledger l
                                  where l.student_id = pr.id and l.created_at >= v_from), 0),
                 'total_xp', coalesce(ap.xp, 0), 'streak', coalesce(ap.streak, 0),
                 'avatar', coalesce(ap.avatar, 'avatar-fox'), 'frame', coalesce(ap.frame, 'frame-none'),
                 'name_color', coalesce(ap.name_color, 'color-default'),
                 'solved', (select count(*) from public.arena_progress g
                             where g.student_id = pr.id and g.course_id = p_course_id and g.solved_at is not null)) as r
          from public.profiles pr
          left join public.arena_profiles ap on ap.student_id = pr.id
         where pr.role = 'student' and pr.status = 'active'
           and pr.id in (select gm.user_id from public.group_members gm
                          join public.course_groups cg on cg.group_id = gm.group_id
                         where cg.course_id = p_course_id and gm.member_role = 'student'
                           and (p_group_id is null or gm.group_id = p_group_id))
      ) t), '[]'::jsonb);
end;
$$;

-- Bajarish so'rovi ("Sinash"): huquq va tezlik cheklovi. Haqiqiy ishga tushirish — serverda.
create or replace function public.arena_begin_run(p_problem_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  p     public.arena_problems%rowtype;
  v_act public.arena_sessions;
  pr    public.arena_profiles;
begin
  select * into p from public.arena_problems where id = p_problem_id;
  if not found then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  perform private.arena_student_set(p.set_id);
  v_act := private.arena_active_session(v_uid);
  if v_act.id is null or v_act.set_id <> p.set_id then
    raise exception 'LMS:arena_no_session' using errcode = 'P0001';
  end if;
  if v_act.locked_at is not null then
    raise exception 'LMS:arena_locked' using errcode = 'P0001';
  end if;
  if not private.arena_problem_open(p, v_uid) then
    raise exception 'LMS:arena_problem_locked' using errcode = 'P0001';
  end if;
  pr := private.arena_profile(v_uid);
  update public.arena_profiles set last_run_at = now()
   where student_id = v_uid and (last_run_at is null or last_run_at < now() - interval '4 seconds');
  if not found then
    raise exception 'LMS:arena_rate' using errcode = 'P0001';
  end if;
  update public.arena_sessions set last_seen_at = now() where id = v_act.id;
end;
$$;

-- Yuborish ("Tekshirish"): navbatga yozadi; tekshiruvni server (service_role) bajaradi
create or replace function public.arena_begin_submission(p_problem_id uuid, p_language text, p_source text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  p     public.arena_problems%rowtype;
  v_act public.arena_sessions;
  v_id  uuid;
begin
  if p_language not in ('python', 'cpp', 'java', 'javascript')
     or char_length(coalesce(p_source, '')) not between 1 and 65536 or btrim(p_source) = '' then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  select * into p from public.arena_problems where id = p_problem_id;
  if not found then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  perform private.arena_student_set(p.set_id);
  perform private.arena_profile(v_uid);
  perform 1 from public.arena_profiles where student_id = v_uid for update;
  v_act := private.arena_active_session(v_uid);
  if v_act.id is null or v_act.set_id <> p.set_id then
    raise exception 'LMS:arena_no_session' using errcode = 'P0001';
  end if;
  if v_act.locked_at is not null then
    raise exception 'LMS:arena_locked' using errcode = 'P0001';
  end if;
  if not private.arena_problem_open(p, v_uid) then
    raise exception 'LMS:arena_problem_locked' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.arena_submissions b
              where b.student_id = v_uid and b.status = 'pending' and b.created_at > now() - interval '90 seconds') then
    raise exception 'LMS:arena_busy' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.arena_profiles x
              where x.student_id = v_uid and x.last_submit_at > now() - interval '8 seconds')
     or (select count(*) from public.arena_submissions b
          where b.student_id = v_uid and b.created_at > now() - interval '10 minutes') >= 40 then
    raise exception 'LMS:arena_rate' using errcode = 'P0001';
  end if;
  update public.arena_profiles set last_submit_at = now() where student_id = v_uid;
  update public.arena_sessions set last_seen_at = now() where id = v_act.id;
  insert into public.arena_submissions (problem_id, set_id, student_id, course_id, organization_id, session_id, language, source)
  values (p.id, p.set_id, v_uid, p.course_id, p.organization_id, v_act.id, p_language, p_source)
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Tekshiruv serveri (faqat service_role)
-- ---------------------------------------------------------------------
create or replace function public.arena_judge_payload(p_submission_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'id', b.id, 'status', b.status, 'language', b.language, 'source', b.source,
           'student_id', b.student_id,
           'problem', jsonb_build_object('id', p.id, 'code', p.code, 'checker', p.checker, 'eps', p.eps,
                                         'time_limit_ms', p.time_limit_ms, 'memory_kb', p.memory_kb,
                                         'constraint', p.constraint_rule),
           'tests', coalesce((
             select jsonb_agg(t order by t.ord) from (
               select (row_number() over (order by s.ordinality))::integer as ord,
                      s.value ->> 'input' as input, s.value ->> 'output' as output
                 from jsonb_array_elements(p.samples) with ordinality s
               union all
               select (jsonb_array_length(p.samples) + row_number() over (order by x.position))::integer,
                      x.input, x.output
                 from public.arena_tests x where x.problem_id = p.id) t), '[]'::jsonb))
    from public.arena_submissions b
    join public.arena_problems p on p.id = b.problem_id
   where b.id = p_submission_id
$$;

-- Natijani yozish: progress, XP/tanga, streak, sessiya hisobi, nishonlar
create or replace function public.arena_finish_submission(
  p_submission_id uuid, p_status text, p_passed integer, p_total integer,
  p_failed_test integer default null, p_time_ms integer default null, p_memory_kb integer default null,
  p_message text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  b         public.arena_submissions%rowtype;
  p         public.arena_problems%rowtype;
  g         public.arena_progress%rowtype;
  pr        public.arena_profiles;
  v_today   date := private.today();
  v_new     boolean := false;
  v_xp      integer := 0;
  v_coins   integer := 0;
  v_first   boolean := false;
  v_streak  integer;
  v_freeze  boolean := false;
  v_bonus   integer := 0;
  v_badges  text[] := '{}';
  v_sess    public.arena_sessions%rowtype;
begin
  if p_status not in ('accepted', 'wrong_answer', 'time_limit', 'memory_limit', 'runtime_error',
                      'compile_error', 'constraint', 'judge_error') then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  select * into b from public.arena_submissions where id = p_submission_id for update;
  if not found then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if b.status <> 'pending' then
    return jsonb_build_object('status', b.status, 'duplicate', true);
  end if;
  select * into p from public.arena_problems where id = b.problem_id;
  pr := private.arena_profile(b.student_id);
  perform 1 from public.arena_profiles where student_id = b.student_id for update;

  update public.arena_submissions
     set status = p_status, passed = p_passed, total = p_total, failed_test = p_failed_test,
         time_ms = p_time_ms, memory_kb = p_memory_kb, message = left(p_message, 4000), judged_at = now()
   where id = b.id;

  if p_status = 'judge_error' then
    return jsonb_build_object('status', p_status);
  end if;

  insert into public.arena_progress (problem_id, student_id, set_id, course_id, organization_id)
  values (p.id, b.student_id, p.set_id, p.course_id, p.organization_id)
  on conflict do nothing;
  select * into g from public.arena_progress where problem_id = p.id and student_id = b.student_id for update;

  if p_status = 'accepted' then
    if g.solved_at is null then
      v_new := true;
      v_first := g.failed_attempts = 0;
      v_xp := p.xp + case when v_first then ceil(p.xp * 0.5)::integer else 0 end;
      v_coins := p.coins + case when v_first then 2 else 0 end
                 - case when g.hint_unlocked_at is not null and not g.hint_paid then least(p.coins, 2) else 0 end;
      update public.arena_progress
         set attempts = attempts + 1, solved_at = now(), solved_language = b.language
       where problem_id = p.id and student_id = b.student_id;

      -- Kunlik streak (Toshkent vaqti bo'yicha)
      select * into pr from public.arena_profiles where student_id = b.student_id;
      v_streak := pr.streak;
      if pr.last_active_date is distinct from v_today then
        if pr.last_active_date = v_today - 1 then
          v_streak := pr.streak + 1;
        elsif pr.last_active_date = v_today - 2 and pr.freezes > 0 and pr.streak > 0 then
          v_streak := pr.streak + 1;
          v_freeze := true;
        else
          v_streak := 1;
        end if;
        v_bonus := case v_streak when 3 then 10 when 7 then 25 when 14 then 50 when 30 then 100 else 0 end;
      end if;

      update public.arena_profiles
         set xp = xp + v_xp, coins = coins + v_coins + v_bonus,
             streak = v_streak, best_streak = greatest(best_streak, v_streak),
             last_active_date = v_today,
             freezes = freezes - case when v_freeze then 1 else 0 end,
             updated_at = now()
       where student_id = b.student_id;
      insert into public.arena_ledger (student_id, organization_id, course_id, xp_delta, coin_delta, reason, ref)
      values (b.student_id, p.organization_id, p.course_id, v_xp, v_coins, case when v_first then 'first_try' else 'solve' end, p.code);
      if v_freeze then
        insert into public.arena_ledger (student_id, organization_id, course_id, reason, ref)
        values (b.student_id, p.organization_id, p.course_id, 'freeze_used', v_streak::text);
      end if;
      if v_bonus > 0 then
        insert into public.arena_ledger (student_id, organization_id, course_id, coin_delta, reason, ref)
        values (b.student_id, p.organization_id, p.course_id, v_bonus, 'streak', v_streak::text);
      end if;
      update public.arena_submissions set xp_awarded = v_xp, coins_awarded = v_coins where id = b.id;

      -- Sessiya hisobi
      update public.arena_sessions set solved_count = solved_count + 1, last_seen_at = now()
       where id = b.session_id and ended_at is null
      returning * into v_sess;
      v_badges := private.arena_check_badges(b.student_id, p.organization_id, p.set_id);
    else
      update public.arena_progress set attempts = attempts + 1
       where problem_id = p.id and student_id = b.student_id;
    end if;
  else
    update public.arena_progress
       set attempts = attempts + 1,
           failed_attempts = failed_attempts + case when solved_at is null then 1 else 0 end
     where problem_id = p.id and student_id = b.student_id;
  end if;

  if v_sess.id is null and b.session_id is not null then
    select * into v_sess from public.arena_sessions where id = b.session_id;
  end if;
  select * into pr from public.arena_profiles where student_id = b.student_id;
  return jsonb_build_object(
    'status', p_status, 'new_solve', v_new, 'first_try', v_first, 'xp', v_xp, 'coins', v_coins,
    'streak', pr.streak, 'streak_bonus', v_bonus, 'freeze_used', v_freeze, 'badges', to_jsonb(v_badges),
    'total_xp', pr.xp, 'total_coins', pr.coins,
    'session_solved', v_sess.solved_count, 'session_goal', v_sess.goal);
end;
$$;

-- ---------------------------------------------------------------------
-- 6. O'qituvchi / admin RPC'lari
-- ---------------------------------------------------------------------
-- Guruh uchun arena kodini o'rnatish (o'qituvchi — o'z guruhi, admin — markaz guruhi)
create or replace function public.arena_set_group_code(p_group_id uuid, p_code text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select g.organization_id into v_org from public.groups g where g.id = p_group_id;
  if v_org is null or not coalesce(
       private.is_super_admin()
       or v_org = private.admin_org_id()
       or (private.my_role() = 'teacher' and p_group_id in (select private.my_teacher_group_ids())), false) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if coalesce(btrim(p_code), '') !~ '^[A-Za-z0-9]{4,16}$' then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  insert into public.arena_group_codes (group_id, organization_id, code_hash, updated_by, updated_at)
  values (p_group_id, v_org, extensions.crypt(btrim(p_code), extensions.gen_salt('bf', 8)), auth.uid(), now())
  on conflict (group_id) do update
    set code_hash = excluded.code_hash, updated_by = excluded.updated_by, updated_at = now();
  perform private.write_audit('arena_group_codes.set', 'groups', p_group_id::text, v_org, '{}'::jsonb);
end;
$$;

-- Kodlar holati (kod o'zi ko'rinmaydi)
create or replace function public.arena_group_codes_status(p_course_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'group_id', g.id, 'name', g.name, 'has_code', c.group_id is not null, 'updated_at', c.updated_at,
           'can_edit', coalesce(private.is_super_admin() or g.organization_id = private.admin_org_id()
                       or g.id in (select private.my_teacher_group_ids()), false))
         order by g.name), '[]'::jsonb)
    from public.course_groups cg
    join public.groups g on g.id = cg.group_id
    left join public.arena_group_codes c on c.group_id = g.id
   where cg.course_id = p_course_id and private.is_course_staff(p_course_id)
     and (private.my_role() <> 'teacher' or g.id in (select private.my_teacher_group_ids()))
$$;

-- Xodim sessiyani ochadi yoki yakunlaydi
create or replace function public.arena_staff_session(p_session_id uuid, p_action text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  t public.arena_sessions%rowtype;
begin
  select * into t from public.arena_sessions where id = p_session_id for update;
  if not found or private.my_role() = 'student' or not private.can_supervise(t.course_id, t.student_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if t.ended_at is not null then
    raise exception 'LMS:arena_session_ended' using errcode = 'P0001';
  end if;
  if p_action = 'unlock' then
    update public.arena_sessions set locked_at = null, strikes = 0 where id = t.id;
  elsif p_action = 'end' then
    update public.arena_sessions set ended_at = now(), exit_reason = 'staff', ended_by = auth.uid(), locked_at = null
     where id = t.id;
  else
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  perform private.write_audit('arena_sessions.' || p_action, 'profiles', t.student_id::text, t.organization_id,
                              jsonb_build_object('session_id', t.id, 'set_id', t.set_id, 'violations', t.violations));
end;
$$;

-- Tanga mukofoti (sovrin)
create or replace function public.arena_award(p_student_id uuid, p_course_id uuid, p_coins integer, p_note text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  if private.my_role() = 'student' or not private.can_supervise(p_course_id, p_student_id)
     or not exists (select 1 from public.group_members gm join public.course_groups cg on cg.group_id = gm.group_id
                     where gm.user_id = p_student_id and gm.member_role = 'student' and cg.course_id = p_course_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if p_coins is null or p_coins = 0 or p_coins not between -500 and 500
     or char_length(btrim(coalesce(p_note, ''))) not between 2 and 300 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  select organization_id into v_org from public.courses where id = p_course_id;
  perform private.arena_profile(p_student_id);
  update public.arena_profiles set coins = greatest(coins + p_coins, 0), updated_at = now() where student_id = p_student_id;
  insert into public.arena_ledger (student_id, organization_id, course_id, coin_delta, reason, note, created_by)
  values (p_student_id, v_org, p_course_id, p_coins, 'prize', btrim(p_note), auth.uid());
  perform private.write_audit('arena_ledger.prize', 'profiles', p_student_id::text, v_org,
                              jsonb_build_object('coins', p_coins, 'note', btrim(p_note), 'course_id', p_course_id));
end;
$$;

-- O'quvchilar x masalalar jadvali
create or replace function public.arena_matrix(p_set_id uuid, p_group_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.arena_sets%rowtype;
begin
  select * into s from public.arena_sets where id = p_set_id;
  if not found or not private.is_course_staff(s.course_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'set', jsonb_build_object('id', s.id, 'title', s.title, 'course_id', s.course_id, 'is_published', s.is_published,
                              'quiz_pass_percent', s.quiz_pass_percent, 'session_goal', s.session_goal,
                              'lock_after_violations', s.lock_after_violations,
                              'lesson_id', s.lesson_id, 'quiz_assignment_id', s.quiz_assignment_id),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name) order by g.name)
                          from public.course_groups cg join public.groups g on g.id = cg.group_id
                         where cg.course_id = s.course_id
                           and (private.my_role() <> 'teacher' or g.id in (select private.my_teacher_group_ids()))), '[]'::jsonb),
    'problems', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'code', p.code, 'title', p.title, 'position', p.position)
                                           order by p.position)
                            from public.arena_problems p where p.set_id = s.id), '[]'::jsonb),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', pr.id, 'name', pr.full_name, 'username', pr.username,
               'gate', private.arena_gate(s, pr.id),
               'xp', coalesce(ap.xp, 0), 'coins', coalesce(ap.coins, 0), 'streak', coalesce(ap.streak, 0),
               'session', (select jsonb_build_object('id', x.id, 'locked', x.locked_at is not null, 'violations', x.violations,
                                                     'solved_count', x.solved_count, 'goal', x.goal, 'started_at', x.started_at,
                                                     'set_id', x.set_id, 'last_seen_at', x.last_seen_at)
                             from public.arena_sessions x where x.student_id = pr.id and x.ended_at is null),
               'violations', (select count(*) from public.arena_violations v
                               join public.arena_sessions x on x.id = v.session_id
                              where x.student_id = pr.id and x.set_id = s.id),
               'cells', coalesce((select jsonb_object_agg(g.problem_id::text, jsonb_build_object(
                                     'solved', g.solved_at is not null, 'attempts', g.attempts,
                                     'solved_at', g.solved_at, 'language', g.solved_language,
                                     'hint', g.hint_unlocked_at is not null))
                                   from public.arena_progress g where g.student_id = pr.id and g.set_id = s.id), '{}'::jsonb))
             order by pr.full_name)
        from public.profiles pr
        left join public.arena_profiles ap on ap.student_id = pr.id
       where pr.role = 'student'
         and pr.id in (select gm.user_id from public.group_members gm
                        join public.course_groups cg on cg.group_id = gm.group_id
                       where cg.course_id = s.course_id and gm.member_role = 'student'
                         and (p_group_id is null or gm.group_id = p_group_id)
                         and (private.my_role() <> 'teacher' or gm.group_id in (select private.my_teacher_group_ids())))), '[]'::jsonb));
end;
$$;

-- Kurs uchun mavzular ro'yxati (xodim)
create or replace function public.arena_staff_sets()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id, 'title', s.title, 'course_id', s.course_id, 'course_title', c.title,
           'is_published', s.is_published, 'position', s.position,
           'problems', (select count(*) from public.arena_problems p where p.set_id = s.id),
           'solves', (select count(*) from public.arena_progress g where g.set_id = s.id and g.solved_at is not null),
           'active_sessions', (select count(*) from public.arena_sessions x where x.set_id = s.id and x.ended_at is null),
           'locked_sessions', (select count(*) from public.arena_sessions x where x.set_id = s.id and x.ended_at is null and x.locked_at is not null))
         order by c.title, s.position), '[]'::jsonb)
    from public.arena_sets s
    join public.courses c on c.id = s.course_id
   where private.is_course_staff(s.course_id)
$$;

-- ---------------------------------------------------------------------
-- 7. Test savollar bazasi: save_quiz va start_quiz
-- ---------------------------------------------------------------------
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
    -- Tasodifiy tanlovda barcha savollar bali teng bo'lishi kerak
    v_first := coalesce(v_first, v_points);
    if a.questions_per_attempt is not null and v_points <> v_first then
      raise exception 'LMS:quiz_pool_points' using errcode = 'P0001';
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

  if a.questions_per_attempt is not null and a.questions_per_attempt < v_pos then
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

  if a.questions_per_attempt is not null then
    -- Savollar bazasidan tasodifiy N ta
    select array_agg(x.id) into v_qs from (
      select q.id from public.quiz_questions q where q.assignment_id = a.id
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

-- ---------------------------------------------------------------------
-- 8. Huquqlar
-- ---------------------------------------------------------------------
revoke execute on function
  private.tg_arena_problems_fill(), private.tg_arena_sets_fill(), private.is_course_staff(uuid),
  private.arena_profile(uuid), private.arena_student_set(uuid), private.arena_gate(public.arena_sets, uuid),
  private.arena_problem_open(public.arena_problems, uuid), private.arena_code_ok(public.arena_sessions, text),
  private.arena_check_code(uuid, text), private.arena_active_session(uuid),
  private.arena_grant_badge(uuid, uuid, text, integer), private.arena_check_badges(uuid, uuid, uuid)
  from public, anon;
grant execute on function private.is_course_staff(uuid) to authenticated;

revoke execute on function
  public.arena_overview(), public.arena_set_view(uuid), public.arena_start_session(uuid),
  public.arena_violation(uuid, text), public.arena_unlock(uuid, text), public.arena_exit(uuid, text),
  public.arena_unlock_hint(uuid), public.arena_buy(text), public.arena_equip(text),
  public.arena_leaderboard(uuid, text, uuid), public.arena_begin_run(uuid),
  public.arena_begin_submission(uuid, text, text), public.arena_judge_payload(uuid),
  public.arena_finish_submission(uuid, text, integer, integer, integer, integer, integer, text),
  public.arena_set_group_code(uuid, text), public.arena_group_codes_status(uuid),
  public.arena_staff_session(uuid, text), public.arena_award(uuid, uuid, integer, text),
  public.arena_matrix(uuid, uuid), public.arena_staff_sets()
  from public, anon;
grant execute on function
  public.arena_overview(), public.arena_set_view(uuid), public.arena_start_session(uuid),
  public.arena_violation(uuid, text), public.arena_unlock(uuid, text), public.arena_exit(uuid, text),
  public.arena_unlock_hint(uuid), public.arena_buy(text), public.arena_equip(text),
  public.arena_leaderboard(uuid, text, uuid), public.arena_begin_run(uuid),
  public.arena_begin_submission(uuid, text, text),
  public.arena_set_group_code(uuid, text), public.arena_group_codes_status(uuid),
  public.arena_staff_session(uuid, text), public.arena_award(uuid, uuid, integer, text),
  public.arena_matrix(uuid, uuid), public.arena_staff_sets()
  to authenticated;
-- Tekshiruv natijasi va yashirin testlar — faqat server
revoke execute on function public.arena_judge_payload(uuid),
  public.arena_finish_submission(uuid, text, integer, integer, integer, integer, integer, text)
  from authenticated;
grant execute on function public.arena_judge_payload(uuid),
  public.arena_finish_submission(uuid, text, integer, integer, integer, integer, integer, text)
  to service_role;
