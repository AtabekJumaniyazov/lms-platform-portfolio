-- Ota-onalar uchun Telegram taklifnomalari: guruhdagi har bir oʻquvchiga bir martalik kod (30 kun).
-- Faqat markaz admini. Kod bazada faqat xesh koʻrinishida saqlanadi.

create or replace function public.create_parent_invites(p_group_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  g      public.groups%rowtype;
  s      record;
  v_code text;
  v_out  jsonb := '[]'::jsonb;
begin
  if private.my_role() is distinct from 'admin' then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  select * into g from public.groups where id = p_group_id and organization_id = private.admin_org_id();
  if not found then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if (select count(*) from private.telegram_codes c
       where c.created_by = v_uid and c.created_at > now() - interval '10 minutes') >= 300 then
    raise exception 'LMS:telegram_rate_limit' using errcode = 'P0001';
  end if;
  for s in
    select p.id, p.full_name, p.username,
           (select count(*) from public.telegram_links l where l.profile_id = p.id and l.kind = 'parent') as parents
      from public.group_members gm
      join public.profiles p on p.id = gm.user_id
     where gm.group_id = g.id and gm.member_role = 'student' and p.status = 'active'
     order by p.full_name
  loop
    v_code := replace(gen_random_uuid()::text, '-', '') || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
    insert into private.telegram_codes (code_hash, kind, profile_id, organization_id, created_by, expires_at)
    values (encode(sha256(convert_to(v_code, 'UTF8')), 'hex'), 'parent', s.id, g.organization_id, v_uid,
            now() + interval '30 days');
    v_out := v_out || jsonb_build_object('student_id', s.id, 'full_name', s.full_name, 'username', s.username,
                                         'parents', s.parents, 'code', 'p' || v_code);
  end loop;
  perform private.write_audit('telegram_codes.bulk_parent', 'groups', g.id::text, g.organization_id,
    jsonb_build_object('group', g.name, 'count', jsonb_array_length(v_out)));
  return jsonb_build_object('group', g.name, 'expires_at', now() + interval '30 days', 'students', v_out);
end;
$$;

revoke execute on function public.create_parent_invites(uuid) from public, anon;
grant execute on function public.create_parent_invites(uuid) to authenticated;
