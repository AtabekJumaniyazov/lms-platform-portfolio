-- Oʻqituvchi / admin uchun «Bugun» sahifasi: guruhdagi har bir oʻquvchining bugungi faolligi
-- (Toshkent sanasi): darslik, test, arena, qoidabuzarliklar va qayerda qolib ketgani.

create or replace function public.staff_today(p_group_id uuid, p_date date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role public.user_role := private.my_role();
  g      public.groups%rowtype;
  v_day  date := coalesce(p_date, private.tashkent_today());
  v_from timestamptz;
  v_to   timestamptz;
begin
  select * into g from public.groups where id = p_group_id;
  if not found
     or not (v_role = 'super_admin'
             or (v_role = 'admin' and g.organization_id = private.admin_org_id())
             or (v_role = 'teacher' and g.id in (select private.my_teacher_group_ids()))) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if v_day > private.tashkent_today() or v_day < private.tashkent_today() - 60 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  v_from := v_day::timestamp at time zone 'Asia/Tashkent';
  v_to := (v_day + 1)::timestamp at time zone 'Asia/Tashkent';

  return jsonb_build_object(
    'group', g.name, 'date', v_day,
    'students', coalesce((
      select jsonb_agg(x order by x ->> 'full_name')
        from (
          select jsonb_build_object(
            'id', p.id, 'full_name', p.full_name, 'username', p.username,
            'last_login_at', p.last_login_at,
            'lessons_done', (select count(*) from public.lesson_progress lp
                              where lp.student_id = p.id and lp.completed_at >= v_from and lp.completed_at < v_to),
            'reading', (select l.title from public.lesson_progress lp join public.lessons l on l.id = lp.lesson_id
                         where lp.student_id = p.id and lp.completed_at is null
                           and lp.last_viewed_at >= v_from and lp.last_viewed_at < v_to
                         order by lp.last_viewed_at desc limit 1),
            'quiz_attempts', (select count(*) from public.quiz_attempts q
                               where q.student_id = p.id and q.voided_at is null
                                 and q.started_at >= v_from and q.started_at < v_to),
            'quiz_best', (select round(max(q.score / nullif(a.max_score, 0) * 100))
                            from public.quiz_attempts q join public.assignments a on a.id = q.assignment_id
                           where q.student_id = p.id and q.voided_at is null and q.score is not null
                             and q.submitted_at >= v_from and q.submitted_at < v_to),
            'quiz_locked', exists (select 1 from public.quiz_attempts q
                                    where q.student_id = p.id and q.status = 'in_progress' and q.locked_at is not null),
            'submissions', (select count(*) from public.arena_submissions s
                             where s.student_id = p.id and s.created_at >= v_from and s.created_at < v_to),
            'solved', (select count(distinct s.problem_id) from public.arena_submissions s
                        where s.student_id = p.id and s.status = 'accepted'
                          and s.created_at >= v_from and s.created_at < v_to),
            'violations', (select count(*) from public.arena_violations v
                            where v.student_id = p.id and v.created_at >= v_from and v.created_at < v_to)
                        + (select count(*) from public.quiz_violations v
                            where v.student_id = p.id and v.created_at >= v_from and v.created_at < v_to),
            'stuck', (select jsonb_build_object('title', pr.title, 'tries', st.tries)
                        from (select s.problem_id, count(*) as tries from public.arena_submissions s
                               where s.student_id = p.id and s.status <> 'accepted'
                                 and s.created_at >= v_from and s.created_at < v_to
                                 and not exists (select 1 from public.arena_submissions s2
                                                  where s2.student_id = p.id and s2.problem_id = s.problem_id
                                                    and s2.status = 'accepted')
                               group by s.problem_id having count(*) >= 3
                               order by count(*) desc limit 1) st
                        join public.arena_problems pr on pr.id = st.problem_id)) as x
            from public.group_members gm
            join public.profiles p on p.id = gm.user_id and p.status = 'active'
           where gm.group_id = g.id and gm.member_role = 'student') s(x)), '[]'::jsonb));
end;
$$;

revoke execute on function public.staff_today(uuid, date) from public, anon;
grant execute on function public.staff_today(uuid, date) to authenticated;
