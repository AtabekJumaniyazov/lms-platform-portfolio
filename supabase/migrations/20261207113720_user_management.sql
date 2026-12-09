-- =====================================================================
-- LMS · 0700 · 2-bosqich: foydalanuvchilar va markazlarni boshqarish
-- ---------------------------------------------------------------------
-- 1) Auth Admin API (createUser) avval auth.users qatorini yaratadi, keyin
--    app_metadata'ni alohida UPDATE bilan yozadi. Shuning uchun profil endi
--    lms_role paydo bo'lgan paytda yaratiladi: INSERT'da yoki
--    raw_app_meta_data yangilanganda. Rolsiz Auth foydalanuvchisi (masalan,
--    Dashboard'dan qo'lda qo'shilgan) profil olmaydi va tizimga kira olmaydi
--    (token hook: LMS:no_profile).
-- 2) Markazlar bo'yicha foydalanuvchilar soni — super admin sahifasi uchun.
-- =====================================================================

create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta       jsonb := coalesce(new.raw_app_meta_data, '{}'::jsonb);
  v_role       public.user_role;
  v_org        uuid;
  v_username   text := lower(split_part(new.email, '@', 1));
  v_full_name  text;
begin
  if not (v_meta ? 'lms_role') then
    return new;
  end if;
  -- Profil bir marta yaratiladi. Keyingi app_metadata o'zgarishlari rol va
  -- markazni o'zgartirmaydi (ular profilda o'zgarmas).
  if exists (select 1 from public.profiles p where p.id = new.id) then
    return new;
  end if;

  v_role := (v_meta ->> 'lms_role')::public.user_role;
  v_org := private.try_uuid(v_meta ->> 'organization_id');
  v_full_name := coalesce(nullif(btrim(v_meta ->> 'full_name'), ''), v_username);

  if v_role = 'super_admin' then
    v_org := null;
  elsif v_org is null
     or not exists (select 1 from public.organizations o where o.id = v_org and o.status = 'active') then
    raise exception 'LMS:organization_required' using errcode = 'P0001';
  end if;

  insert into public.profiles (id, organization_id, username, full_name, role, must_change_password, created_by)
  values (
    new.id, v_org, v_username, v_full_name, v_role,
    coalesce((v_meta ->> 'must_change_password')::boolean, true),
    private.try_uuid(v_meta ->> 'created_by'));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert or update of raw_app_meta_data on auth.users
  for each row execute function private.handle_new_auth_user();

-- ---------------------------------------------------------------------
-- Markazlar kesimida foydalanuvchilar soni. SECURITY INVOKER: RLS amal
-- qiladi — super admin barcha markazlarni, admin faqat o'zinikini ko'radi.
-- ---------------------------------------------------------------------
create or replace function public.organization_member_counts()
returns table (
  organization_id uuid,
  admins          integer,
  teachers        integer,
  students        integer,
  active_users    integer,
  total_users     integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select p.organization_id,
         (count(*) filter (where p.role = 'admin'))::integer,
         (count(*) filter (where p.role = 'teacher'))::integer,
         (count(*) filter (where p.role = 'student'))::integer,
         (count(*) filter (where p.status = 'active'))::integer,
         count(*)::integer
    from public.profiles p
   where p.organization_id is not null
   group by p.organization_id
$$;

revoke execute on function public.organization_member_counts() from public, anon;
grant execute on function public.organization_member_counts() to authenticated, service_role;
