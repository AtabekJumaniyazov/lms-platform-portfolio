-- Tasodifiy tanlovli testda oʻquvchiga urinishdagi savollar soni koʻrsatiladi (bazadagi 100 emas)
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
