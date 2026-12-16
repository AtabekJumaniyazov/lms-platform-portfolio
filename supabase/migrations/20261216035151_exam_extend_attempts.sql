-- «Vaqtni yangilash» boshlangan urinishlarga ham taʼsir qilsin: avval faqat yangi urinishlarga
-- tegardi, boshlab qoʻyganlar eski muddatda (started_at + eski limit) yopilib qolardi.

create or replace function public.exam_open(p_assignment_id uuid, p_minutes integer)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a     public.assignments%rowtype;
  v_due timestamptz;
begin
  if not private.can_manage_assignment(p_assignment_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 600 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  select * into a from public.assignments where id = p_assignment_id for update;
  v_due := now() + make_interval(mins => p_minutes);
  update public.assignments
     set is_published = true,
         due_at = v_due,
         allow_late_submissions = false,
         opens_at = case when kind = 'quiz' then now() - interval '1 second' else opens_at end,
         time_limit_minutes = case when kind = 'quiz' then p_minutes else time_limit_minutes end
   where id = a.id;
  -- Imtihon uzaytirilsa, boshlab qoʻygan oʻquvchilarning muddati ham uzayadi (hech qachon qisqarmaydi)
  if a.kind = 'quiz' then
    update public.quiz_attempts q
       set deadline_at = least(v_due, q.started_at + make_interval(mins => p_minutes))
     where q.assignment_id = a.id and q.status = 'in_progress' and q.voided_at is null
       and q.deadline_at is not null and q.deadline_at > now()
       and q.deadline_at < least(v_due, q.started_at + make_interval(mins => p_minutes));
  end if;
  -- Dars ham ochiq boʻlishi kerak (aks holda oʻquvchi topshiriqni koʻrmaydi)
  update public.lessons set is_published = true where id = a.lesson_id and not is_published;
  perform private.write_audit('assignments.exam_open', 'assignments', a.id::text, a.organization_id,
    jsonb_build_object('title', a.title, 'minutes', p_minutes, 'due_at', v_due));
  return v_due;
end;
$$;
