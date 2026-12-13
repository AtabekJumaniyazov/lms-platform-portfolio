-- Mavzu testini himoyalash (sunʼiy intellektdan koʻchirishga qarshi).
-- assignments.proctored = true boʻlgan testda oʻquvchi boshqa oynaga oʻtsa, nusxa olsa,
-- matn qoʻysa va h.k. — urinish darhol qulflanadi. Guruh kodi (arena oʻqituvchi kodi)
-- yoki oʻqituvchining oʻzi ochmaguncha javob saqlab ham, topshirib ham boʻlmaydi.
-- Arena mavzu testlari avtomatik himoyalangan.

alter table public.assignments add column proctored boolean not null default false;
comment on column public.assignments.proctored is
  'Test himoyasi: boshqa oynaga oʻtish/nusxa olish urinishni qulflaydi (oʻqituvchi kodi bilan ochiladi).';

update public.assignments a set proctored = true
  from public.arena_sets s where s.quiz_assignment_id = a.id;

create or replace function private.tg_arena_set_quiz_proctored()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.quiz_assignment_id is not null then
    update public.assignments set proctored = true where id = new.quiz_assignment_id and not proctored;
  end if;
  return new;
end;
$$;
create trigger arena_sets_quiz_proctored after insert or update of quiz_assignment_id on public.arena_sets
  for each row execute function private.tg_arena_set_quiz_proctored();

alter table public.quiz_attempts
  add column violations   smallint not null default 0,
  add column locked_at    timestamptz,
  add column code_fails   smallint not null default 0,
  add column code_fail_at timestamptz;

create table public.quiz_violations (
  id              uuid primary key default gen_random_uuid(),
  attempt_id      uuid not null references public.quiz_attempts (id) on delete cascade,
  student_id      uuid not null references public.profiles (id) on delete cascade,
  course_id       uuid not null,
  organization_id uuid not null,
  kind            text not null check (kind in ('blur', 'hidden', 'paste', 'copy', 'cut', 'context_menu', 'blocked_key', 'devtools')),
  locked          boolean not null default false,
  created_at      timestamptz not null default now()
);
create index quiz_violations_attempt_idx on public.quiz_violations (attempt_id, created_at);
create index quiz_violations_student_idx on public.quiz_violations (student_id);

alter table public.quiz_violations enable row level security;
revoke all on public.quiz_violations from anon, authenticated;
grant select on public.quiz_violations to authenticated;
grant all on public.quiz_violations to service_role;
create policy quiz_violations_select on public.quiz_violations for select to authenticated
  using (student_id = (select auth.uid()) or private.can_supervise(course_id, student_id));

-- Qoidabuzarlik: urinish qulflanadi
create or replace function public.quiz_violation(p_attempt_id uuid, p_kind text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  t public.quiz_attempts%rowtype;
  v_proctored boolean;
begin
  select * into t from public.quiz_attempts where id = p_attempt_id for update;
  if not found or t.student_id is distinct from auth.uid() or private.my_role() is distinct from 'student'
     or t.voided_at is not null or t.status <> 'in_progress' then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if p_kind not in ('blur', 'hidden', 'paste', 'copy', 'cut', 'context_menu', 'blocked_key', 'devtools') then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  select a.proctored into v_proctored from public.assignments a where a.id = t.assignment_id;
  if not v_proctored then
    return jsonb_build_object('locked', false, 'violations', t.violations);
  end if;
  -- Qulflangan yoki 3 soniya ichidagi takroriy hodisa — faqat jurnal (cheklangan)
  if t.locked_at is not null
     or exists (select 1 from public.quiz_violations v
                 where v.attempt_id = t.id and v.created_at > now() - interval '3 seconds') then
    if (select count(*) from public.quiz_violations v
         where v.attempt_id = t.id and v.created_at > now() - interval '1 minute') < 30 then
      insert into public.quiz_violations (attempt_id, student_id, course_id, organization_id, kind, locked)
      values (t.id, t.student_id, t.course_id, t.organization_id, p_kind, t.locked_at is not null);
    end if;
    return jsonb_build_object('locked', t.locked_at is not null, 'violations', t.violations);
  end if;
  update public.quiz_attempts set violations = violations + 1, locked_at = now() where id = t.id;
  insert into public.quiz_violations (attempt_id, student_id, course_id, organization_id, kind, locked)
  values (t.id, t.student_id, t.course_id, t.organization_id, p_kind, true);
  return jsonb_build_object('locked', true, 'violations', t.violations + 1);
end;
$$;

-- Oʻquvchi: guruh kodi (arena oʻqituvchi kodi) bilan ochish; 10 daqiqada 5 ta xato
create or replace function public.quiz_unlock(p_attempt_id uuid, p_code text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  t public.quiz_attempts%rowtype;
begin
  select * into t from public.quiz_attempts where id = p_attempt_id for update;
  if not found or t.student_id is distinct from auth.uid() or private.my_role() is distinct from 'student'
     or t.voided_at is not null or t.status <> 'in_progress' then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if t.locked_at is null then
    return true;
  end if;
  if t.code_fail_at is not null and t.code_fail_at > now() - interval '10 minutes' and t.code_fails >= 5 then
    raise exception 'LMS:arena_code_rate' using errcode = 'P0001';
  end if;
  if coalesce(btrim(p_code), '') <> '' and exists (
       select 1
         from public.group_members gm
         join public.course_groups cg on cg.group_id = gm.group_id and cg.course_id = t.course_id
         join public.arena_group_codes c on c.group_id = gm.group_id
        where gm.user_id = t.student_id and gm.member_role = 'student'
          and c.code_hash = extensions.crypt(btrim(p_code), c.code_hash)) then
    update public.quiz_attempts set locked_at = null, code_fails = 0, code_fail_at = null where id = t.id;
    return true;
  end if;
  update public.quiz_attempts
     set code_fails = case when code_fail_at is null or code_fail_at < now() - interval '10 minutes' then 1 else code_fails + 1 end,
         code_fail_at = now()
   where id = t.id;
  return false;
end;
$$;

-- Oʻqituvchi/admin: qulfni ochish
create or replace function public.quiz_staff_unlock(p_attempt_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  t public.quiz_attempts%rowtype;
begin
  select * into t from public.quiz_attempts where id = p_attempt_id for update;
  if not found or private.my_role() = 'student' or not private.can_supervise(t.course_id, t.student_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if t.locked_at is null then
    return;
  end if;
  update public.quiz_attempts set locked_at = null, code_fails = 0, code_fail_at = null where id = t.id;
  perform private.write_audit('quiz_attempts.unlock', 'quiz_attempts', t.id::text, t.organization_id,
    jsonb_build_object('attempt_no', t.attempt_no, 'violations', t.violations,
                       'student', (select p.full_name from public.profiles p where p.id = t.student_id)));
end;
$$;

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
    'proctored', a.proctored, 'locked', t.locked_at is not null, 'violations', t.violations,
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
  if t.locked_at is not null then
    raise exception 'LMS:quiz_attempt_locked' using errcode = 'P0001';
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
  if t.status = 'in_progress' and t.locked_at is not null
     and (t.deadline_at is null or now() <= t.deadline_at + interval '30 seconds') then
    raise exception 'LMS:quiz_attempt_locked' using errcode = 'P0001';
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

revoke execute on function public.quiz_violation(uuid, text), public.quiz_unlock(uuid, text),
  public.quiz_staff_unlock(uuid) from public, anon;
grant execute on function public.quiz_violation(uuid, text), public.quiz_unlock(uuid, text),
  public.quiz_staff_unlock(uuid) to authenticated;
