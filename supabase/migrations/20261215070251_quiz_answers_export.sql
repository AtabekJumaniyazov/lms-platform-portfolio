-- Test javoblarini oʻquvchilar boʻyicha yigʻish (Word va Excel eksport uchun).
-- Har bir oʻquvchidan bitta urinish olinadi: bekor qilinmagan, yakunlangan, eng yuqori ball
-- (teng boʻlsa — oxirgisi). Doira quiz_results bilan bir xil: oʻqituvchi — oʻzi kuzatadigan
-- oʻquvchilar, admin — markaz. Toʻgʻri javoblar ham qaytadi (faqat xodimga).

create or replace function public.quiz_answers_export(p_assignment_id uuid)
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
    with pick as (
      select distinct on (t.student_id) t.*
        from public.quiz_attempts t
       where t.assignment_id = a.id and t.voided_at is null and t.status <> 'in_progress'
         and private.can_supervise(t.course_id, t.student_id)
       order by t.student_id, t.score desc nulls last, t.attempt_no desc
    )
    select jsonb_build_object(
      'assignment', jsonb_build_object('id', a.id, 'title', a.title, 'max_score', a.max_score,
        'course', (select c.title from public.courses c where c.id = a.course_id)),
      'questions', coalesce((
        select jsonb_agg(jsonb_build_object('id', q.id, 'position', q.position, 'kind', q.kind, 'prompt', q.prompt,
                                            'points', q.points, 'options', q.options, 'answer', q.answer)
                         order by q.position)
          from public.quiz_questions q where q.assignment_id = a.id), '[]'::jsonb),
      'students', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', p.id, 'full_name', p.full_name, 'username', p.username,
                 'groups', (select string_agg(g.name, ', ' order by g.name)
                              from public.group_members gm
                              join public.course_groups cg on cg.group_id = gm.group_id and cg.course_id = a.course_id
                              join public.groups g on g.id = gm.group_id
                             where gm.user_id = p.id and gm.member_role = 'student'),
                 'attempt_no', t.attempt_no, 'status', t.status, 'score', t.score,
                 'needs_review', t.needs_review, 'violations', t.violations,
                 'started_at', t.started_at, 'submitted_at', t.submitted_at, 'feedback', t.feedback,
                 'answers', t.answers, 'results', t.results)
               order by p.full_name, p.username)
          from pick t join public.profiles p on p.id = t.student_id), '[]'::jsonb))
  );
end;
$$;

revoke execute on function public.quiz_answers_export(uuid) from public, anon;
grant execute on function public.quiz_answers_export(uuid) to authenticated;
