-- =====================================================================
-- O'quvchi natijalarini tozalash (faqat super admin).
-- Tanlangan arena mavzusidan kurs oxirigacha (position >= tanlangan):
--   darslik belgisi, test urinishlari + ularning topshiriq/bahosi,
--   masala progressi, yuborilgan kodlar, arena sessiyalari (qoidabuzarliklar bilan).
-- XP va tangalardan faqat shu masalalar uchun berilgani ayiriladi (0 dan pastga tushmaydi),
-- daftarga 'reset' yozuvi qo'shiladi. Nishonlar, xaridlar, streak saqlanadi.
-- p_apply = false — faqat hisoblaydi (oldindan ko'rish).
-- =====================================================================

alter table public.arena_ledger drop constraint arena_ledger_reason_check;
alter table public.arena_ledger add constraint arena_ledger_reason_check
  check (reason in ('solve', 'first_try', 'streak', 'badge', 'purchase', 'hint', 'prize', 'freeze_used', 'reset'));

-- O'quvchining arena mavzulari va har biridagi holati
create or replace function public.arena_reset_scope(p_student_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_student public.profiles%rowtype;
begin
  if not private.is_super_admin() then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  select * into v_student from public.profiles where id = p_student_id and role = 'student';
  if not found then
    raise exception 'LMS:not_found' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'student', jsonb_build_object('id', v_student.id, 'full_name', v_student.full_name, 'username', v_student.username,
                                  'organization', (select o.name from public.organizations o where o.id = v_student.organization_id)),
    'profile', (select jsonb_build_object('xp', ap.xp, 'coins', ap.coins) from public.arena_profiles ap where ap.student_id = p_student_id),
    'sets', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'title', s.title, 'position', s.position, 'course_id', s.course_id, 'course_title', c.title,
               'total', (select count(*) from public.arena_problems p where p.set_id = s.id),
               'solved', (select count(*) from public.arena_progress g where g.set_id = s.id and g.student_id = p_student_id and g.solved_at is not null),
               'lesson_done', exists (select 1 from public.lesson_progress lp where lp.lesson_id = s.lesson_id
                                        and lp.student_id = p_student_id and lp.completed_at is not null),
               'quiz_attempts', (select count(*) from public.quiz_attempts q where q.assignment_id = s.quiz_assignment_id and q.student_id = p_student_id))
             order by c.title, s.position)
        from public.arena_sets s
        join public.courses c on c.id = s.course_id
       where c.organization_id = v_student.organization_id), '[]'::jsonb));
end;
$$;

create or replace function public.arena_reset_student(p_student_id uuid, p_from_set_id uuid, p_apply boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_student   public.profiles%rowtype;
  v_from      public.arena_sets%rowtype;
  v_sets      uuid[];
  v_lessons   uuid[];
  v_quizzes   uuid[];
  v_titles    jsonb;
  v_lp        integer;
  v_qa        integer;
  v_qs        integer;
  v_solved    integer;
  v_progress  integer;
  v_subs      integer;
  v_sessions  integer;
  v_xp        integer;
  v_coins     integer;
  v_prof      public.arena_profiles%rowtype;
  v_xp_cut    integer := 0;
  v_coin_cut  integer := 0;
begin
  if not private.is_super_admin() then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  select * into v_student from public.profiles where id = p_student_id and role = 'student';
  select * into v_from from public.arena_sets where id = p_from_set_id;
  if v_student.id is null or v_from.id is null then
    raise exception 'LMS:not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.courses c where c.id = v_from.course_id and c.organization_id = v_student.organization_id) then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;

  select array_agg(s.id order by s.position), array_agg(s.lesson_id) filter (where s.lesson_id is not null),
         array_agg(s.quiz_assignment_id) filter (where s.quiz_assignment_id is not null),
         jsonb_agg(s.title order by s.position)
    into v_sets, v_lessons, v_quizzes, v_titles
    from public.arena_sets s
   where s.course_id = v_from.course_id and s.position >= v_from.position;

  select count(*) into v_lp from public.lesson_progress
   where student_id = p_student_id and lesson_id = any (coalesce(v_lessons, '{}')) and completed_at is not null;
  select count(*) into v_qa from public.quiz_attempts
   where student_id = p_student_id and assignment_id = any (coalesce(v_quizzes, '{}'));
  select count(*) into v_qs from public.submissions
   where student_id = p_student_id and assignment_id = any (coalesce(v_quizzes, '{}'));
  select count(*), count(*) filter (where solved_at is not null) into v_progress, v_solved from public.arena_progress
   where student_id = p_student_id and set_id = any (v_sets);
  select count(*), coalesce(sum(xp_awarded), 0), coalesce(sum(coins_awarded), 0) into v_subs, v_xp, v_coins
    from public.arena_submissions where student_id = p_student_id and set_id = any (v_sets);
  select count(*) into v_sessions from public.arena_sessions where student_id = p_student_id and set_id = any (v_sets);
  select * into v_prof from public.arena_profiles where student_id = p_student_id;
  if v_prof.student_id is not null then
    v_xp_cut := least(v_xp, v_prof.xp);
    v_coin_cut := least(v_coins, v_prof.coins);
  end if;

  if p_apply then
    -- Darslik: belgini olib tashlaymiz (ko'rish tarixi qoladi)
    update public.lesson_progress set completed_at = null
     where student_id = p_student_id and lesson_id = any (coalesce(v_lessons, '{}')) and completed_at is not null;
    -- Test: topshiriq (baho cascade bilan) va urinishlar
    delete from public.submissions where student_id = p_student_id and assignment_id = any (coalesce(v_quizzes, '{}'));
    delete from public.quiz_attempts where student_id = p_student_id and assignment_id = any (coalesce(v_quizzes, '{}'));
    -- Arena
    delete from public.arena_submissions where student_id = p_student_id and set_id = any (v_sets);
    delete from public.arena_progress where student_id = p_student_id and set_id = any (v_sets);
    delete from public.arena_sessions where student_id = p_student_id and set_id = any (v_sets);  -- qoidabuzarliklar cascade
    if v_prof.student_id is not null and (v_xp_cut > 0 or v_coin_cut > 0) then
      update public.arena_profiles set xp = xp - v_xp_cut, coins = coins - v_coin_cut, updated_at = now()
       where student_id = p_student_id;
      insert into public.arena_ledger (student_id, organization_id, course_id, xp_delta, coin_delta, reason, ref, created_by)
      values (p_student_id, v_student.organization_id, v_from.course_id, -v_xp_cut, -v_coin_cut, 'reset', left(v_from.title, 100), auth.uid());
    end if;
    perform private.write_audit('arena_progress.reset', 'profiles', p_student_id::text, v_student.organization_id,
      jsonb_build_object('from_set', v_from.title, 'sets', v_titles, 'lessons', v_lp, 'quiz_attempts', v_qa,
                         'solved', v_solved, 'submissions', v_subs, 'xp', v_xp_cut, 'coins', v_coin_cut));
  end if;

  return jsonb_build_object(
    'applied', p_apply, 'sets', v_titles, 'lessons', v_lp, 'quiz_attempts', v_qa, 'quiz_submissions', v_qs,
    'solved', v_solved, 'progress', v_progress, 'submissions', v_subs, 'sessions', v_sessions,
    'xp', v_xp_cut, 'coins', v_coin_cut, 'xp_earned', v_xp, 'coins_earned', v_coins);
end;
$$;

revoke execute on function public.arena_reset_scope(uuid), public.arena_reset_student(uuid, uuid, boolean) from public, anon;
grant execute on function public.arena_reset_scope(uuid), public.arena_reset_student(uuid, uuid, boolean) to authenticated;
