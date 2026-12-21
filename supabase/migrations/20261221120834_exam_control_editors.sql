-- Owner's decision (2026-12-21, option A): exams are opened, closed and hidden
-- only by people who can edit the course (course teachers, the centre admin,
-- the super admin). A teacher who only teaches one of the course's groups
-- can no longer control the exam for every group.
create or replace function private.can_manage_assignment(p_assignment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.assignments a
                  where a.id = p_assignment_id and private.my_role() <> 'student'
                    and private.can_edit_course(a.course_id));
$$;
