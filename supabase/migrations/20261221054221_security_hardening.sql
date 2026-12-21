-- =====================================================================
-- Security hardening after the independent review (2026-12-19).
-- 1) exam_close also ends attempts already in progress.
-- 2) Students cannot read per-question scores (quiz_attempts.results) directly.
-- 3) Group unlock codes: at least 6 characters.
-- 4) One shared "wrong code" counter per student for quiz and arena unlocks.
-- 5) A login (auth email) changes only when the server allowed it first.
-- =====================================================================

-- 1) Close the exam for students who already started -------------------
create or replace function public.exam_close(p_assignment_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a public.assignments%rowtype;
  v_cut integer;
begin
  if not private.can_manage_assignment(p_assignment_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  select * into a from public.assignments where id = p_assignment_id for update;
  update public.assignments
     set due_at = greatest(now(), coalesce(opens_at, now() - interval '1 second') + interval '1 second'),
         allow_late_submissions = false
   where id = a.id;
  -- Started attempts end now too (saving keeps its short grace period, so the last answers are kept)
  update public.quiz_attempts
     set deadline_at = now()
   where assignment_id = a.id and status = 'in_progress' and voided_at is null
     and (deadline_at is null or deadline_at > now());
  get diagnostics v_cut = row_count;
  perform private.write_audit('assignments.exam_close', 'assignments', a.id::text, a.organization_id,
    jsonb_build_object('title', a.title, 'attempts_ended', v_cut));
end;
$$;

-- 2) Per-question scores only through the RPCs (quiz_attempt_view hides them when the quiz says so)
revoke select on public.quiz_attempts from authenticated;
grant select (id, assignment_id, student_id, course_id, organization_id, attempt_no, status, started_at,
              deadline_at, submitted_at, question_ids, option_orders, answers, score, needs_review,
              feedback, graded_by, graded_at, voided_at, voided_by, void_reason)
  on public.quiz_attempts to authenticated;

-- 4) Shared counter of wrong unlock codes ------------------------------
create table private.code_failures (
  student_id uuid not null,
  failed_at  timestamptz not null default now()
);
create index code_failures_student_idx on private.code_failures (student_id, failed_at);
comment on table private.code_failures is 'Wrong group-code entries (quiz and arena together), for the 5-per-10-minutes limit.';

create or replace function private.code_rate_check(p_student uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  delete from private.code_failures where failed_at < now() - interval '1 day';
  if (select count(*) from private.code_failures
       where student_id = p_student and failed_at > now() - interval '10 minutes') >= 5 then
    raise exception 'LMS:arena_code_rate' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function private.code_fail_record(p_student uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into private.code_failures (student_id) values (p_student);
$$;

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
  perform private.code_rate_check(s.student_id);
  if private.arena_code_ok(s, p_code) then
    delete from private.code_failures where student_id = s.student_id;
    update public.arena_sessions set code_fails = 0, code_fail_at = null where id = s.id;
    return true;
  end if;
  perform private.code_fail_record(s.student_id);
  update public.arena_sessions
     set code_fails = case when code_fail_at is null or code_fail_at < now() - interval '10 minutes' then 1 else code_fails + 1 end,
         code_fail_at = now()
   where id = s.id;
  return false;
end;
$$;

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
  perform private.code_rate_check(t.student_id);
  if coalesce(btrim(p_code), '') <> '' and exists (
       select 1
         from public.group_members gm
         join public.course_groups cg on cg.group_id = gm.group_id and cg.course_id = t.course_id
         join public.arena_group_codes c on c.group_id = gm.group_id
        where gm.user_id = t.student_id and gm.member_role = 'student'
          and c.code_hash = extensions.crypt(btrim(p_code), c.code_hash)) then
    delete from private.code_failures where student_id = t.student_id;
    update public.quiz_attempts set locked_at = null, code_fails = 0, code_fail_at = null where id = t.id;
    return true;
  end if;
  perform private.code_fail_record(t.student_id);
  update public.quiz_attempts
     set code_fails = case when code_fail_at is null or code_fail_at < now() - interval '10 minutes' then 1 else code_fails + 1 end,
         code_fail_at = now()
   where id = t.id;
  return false;
end;
$$;

-- 3) Codes of 6–16 letters or digits ------------------------------------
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
  if coalesce(btrim(p_code), '') !~ '^[A-Za-z0-9]{6,16}$' then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  insert into public.arena_group_codes (group_id, organization_id, code_hash, updated_by, updated_at)
  values (p_group_id, v_org, extensions.crypt(btrim(p_code), extensions.gen_salt('bf', 8)), auth.uid(), now())
  on conflict (group_id) do update
    set code_hash = excluded.code_hash, updated_by = excluded.updated_by, updated_at = now();
  perform private.write_audit('arena_group_codes.set', 'groups', p_group_id::text, v_org, '{}'::jsonb);
end;
$$;

-- 5) Login changes need the server's permission -------------------------
create table private.username_change_grants (
  user_id    uuid primary key,
  username   text not null,
  granted_at timestamptz not null default now()
);
comment on table private.username_change_grants is 'The admin flow allows one login change here just before it updates the Auth email.';

create or replace function public.allow_username_change(p_user_id uuid, p_username text)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into private.username_change_grants (user_id, username) values (p_user_id, lower(btrim(p_username)))
  on conflict (user_id) do update set username = excluded.username, granted_at = now();
$$;
revoke all on function public.allow_username_change(uuid, text) from public, anon, authenticated;
grant execute on function public.allow_username_change(uuid, text) to service_role;

create or replace function private.guard_auth_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    if new.email is null or not exists (
         select 1 from private.username_change_grants g
          where g.user_id = new.id
            and g.username = lower(split_part(new.email, '@', 1))
            and lower(new.email) like '%@lms.local'
            and g.granted_at > now() - interval '5 minutes') then
      raise exception 'LMS:username_change_forbidden' using errcode = '42501';
    end if;
    delete from private.username_change_grants where user_id = new.id;
  end if;
  return new;
end;
$$;

create trigger guard_auth_email_change
  before update of email on auth.users
  for each row execute function private.guard_auth_email_change();
