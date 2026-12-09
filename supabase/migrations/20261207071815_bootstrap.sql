-- =====================================================================
-- LMS — 6-migratsiya: boshlang'ich foydalanuvchilar (SQL Editor uchun)
-- =====================================================================
-- Birinchi super adminni (va xohlasangiz demo ma'lumotlarni) Node yoki
-- secret key'siz, to'g'ridan-to'g'ri Supabase SQL Editor'dan yaratish uchun.
--
--   select private.create_auth_user('superadmin', 'VaqtinchalikParol123', 'Ism Familiya', 'super_admin');
--   select private.seed_demo('DemoParol2026');
--
-- Bu funksiyalarni faqat postgres (SQL Editor / migratsiya) chaqira oladi:
-- ilova va API ulardan foydalana olmaydi. Ilovaning o'zi foydalanuvchilarni
-- Supabase Auth Admin API orqali yaratadi.
-- Barcha yaratilgan foydalanuvchilar birinchi kirishda parolni almashtiradi.
-- =====================================================================

create or replace function private.create_auth_user(
  p_username             text,
  p_password             text,
  p_full_name            text,
  p_role                 public.user_role,
  p_organization_id      uuid    default null,
  p_must_change_password boolean default true)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id       uuid := gen_random_uuid();
  v_username text := lower(btrim(coalesce(p_username, '')));
  v_email    text;
begin
  if char_length(v_username) not between 3 and 32
     or v_username !~ '^[a-z0-9]+([._-][a-z0-9]+)*$' then
    raise exception 'LMS:invalid_username' using errcode = 'P0001';
  end if;
  if char_length(coalesce(p_password, '')) < 8 then
    raise exception 'LMS:weak_password' using errcode = 'P0001';
  end if;
  v_email := v_username || '@lms.local';

  -- Token ustunlari NULL emas, bo'sh satr bo'lishi kerak (Supabase Auth talabi)
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token)
  values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    extensions.crypt(p_password, extensions.gen_salt('bf', 10)), now(),
    jsonb_build_object(
      'provider', 'email',
      'providers', jsonb_build_array('email'),
      'lms_role', p_role,
      'organization_id', p_organization_id,
      'full_name', p_full_name,
      'must_change_password', p_must_change_password),
    '{}'::jsonb, now(), now(),
    '', '', '', '', '', '', '', '');

  insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
  values (
    v_id::text, v_id,
    jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true, 'phone_verified', false),
    'email', now(), now());

  return v_id;
end;
$$;

-- Demo markaz: 1 admin, 2 o'qituvchi, 5 o'quvchi, 2 guruh.
-- Loginlar "demo." bilan boshlanadi — haqiqiy foydalanuvchilar bilan to'qnashmaydi.
create or replace function private.seed_demo(p_password text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_org     uuid;
  v_t1      uuid;
  v_t2      uuid;
  v_s       uuid[] := '{}';
  v_g1      uuid;
  v_g2      uuid;
  v_names   text[] := array['Jasur Toshmatov', 'Dilnoza Rahimova', 'Sardor Aliyev',
                            'Madina Qodirova', 'Bekzod Ergashev'];
  i         integer;
begin
  if exists (select 1 from public.organizations where code = 'demo') then
    raise exception 'LMS:demo_already_exists' using errcode = 'P0001';
  end if;

  insert into public.organizations (name, code) values ('Demo o''quv markazi', 'demo')
  returning id into v_org;

  perform private.create_auth_user('demo.admin', p_password, 'Demo Administrator', 'admin', v_org);
  v_t1 := private.create_auth_user('demo.ustoz1', p_password, 'Aziz Karimov', 'teacher', v_org);
  v_t2 := private.create_auth_user('demo.ustoz2', p_password, 'Malika Yusupova', 'teacher', v_org);
  for i in 1..5 loop
    v_s := v_s || private.create_auth_user('demo.oquvchi' || i, p_password, v_names[i], 'student', v_org);
  end loop;

  insert into public.groups (organization_id, name, description)
  values (v_org, 'Python-1', 'Python dasturlash asoslari')
  returning id into v_g1;
  insert into public.groups (organization_id, name, description)
  values (v_org, 'Web-1', 'HTML, CSS va JavaScript')
  returning id into v_g2;

  insert into public.group_members (group_id, user_id)
  values (v_g1, v_t1), (v_g1, v_s[1]), (v_g1, v_s[2]), (v_g1, v_s[3]),
         (v_g2, v_t2), (v_g2, v_s[3]), (v_g2, v_s[4]), (v_g2, v_s[5]);

  return v_org;
end;
$$;

revoke all on function private.create_auth_user(text, text, text, public.user_role, uuid, boolean)
  from public, anon, authenticated, service_role;
revoke all on function private.seed_demo(text)
  from public, anon, authenticated, service_role;
