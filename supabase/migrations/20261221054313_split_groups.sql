-- =====================================================================
-- Split classes: one class taught in two halves at the same time by the
-- same teacher in two neighbouring rooms (e.g. 11-A 1-guruh in 302 and
-- 11-A 2-guruh in 221). Groups with the same class_label do not count as a
-- teacher clash with each other. Room and group clashes still apply.
-- =====================================================================
alter table public.groups
  add column class_label text check (class_label is null or char_length(btrim(class_label)) between 1 and 60);
comment on column public.groups.class_label is
  'Halves of one split class share this label; their lessons may run at the same time with the same teacher.';

grant update (class_label) on public.groups to authenticated;

create or replace function private.groups_share_teacher(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.group_members x
      join public.group_members y on y.user_id = x.user_id and y.member_role = 'teacher'
     where x.group_id = p_a and x.member_role = 'teacher' and y.group_id = p_b)
   and not exists (
    select 1
      from public.groups ga
      join public.groups gb on gb.id = p_b
     where ga.id = p_a and ga.id <> gb.id
       and ga.class_label is not null and ga.class_label = gb.class_label)
$$;
