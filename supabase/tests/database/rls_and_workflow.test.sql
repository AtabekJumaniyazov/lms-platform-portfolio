-- =====================================================================
-- LMS · RLS va ish oqimi testlari (pgTAP)
-- Ishga tushirish: supabase test db
-- Hammasi bitta tranzaksiyada, oxirida ROLLBACK — bazada iz qolmaydi.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------
-- Yordamchilar
-- ---------------------------------------------------------------------
create schema tests;
grant usage on schema tests to public;

create function tests.id(p_name text) returns uuid language sql immutable as $$
  select (case p_name
    when 'orgA'  then 'a0000000-0000-4000-8000-000000000001'
    when 'orgB'  then 'b0000000-0000-4000-8000-000000000002'
    when 'SA'    then '00000000-0000-4000-8000-000000000001'
    when 'ADM_A' then '00000000-0000-4000-8000-0000000000a1'
    when 'ADM_B' then '00000000-0000-4000-8000-0000000000b1'
    when 'T_A1'  then '00000000-0000-4000-8000-0000000000a2'
    when 'T_A2'  then '00000000-0000-4000-8000-0000000000a3'
    when 'T_B1'  then '00000000-0000-4000-8000-0000000000b2'
    when 'S1'    then '00000000-0000-4000-8000-0000000000a4'
    when 'S2'    then '00000000-0000-4000-8000-0000000000a5'
    when 'S3'    then '00000000-0000-4000-8000-0000000000a6'
    when 'S4'    then '00000000-0000-4000-8000-0000000000a7'
    when 'S5'    then '00000000-0000-4000-8000-0000000000a8'
    when 'SB1'   then '00000000-0000-4000-8000-0000000000b3'
    when 'G1'    then '10000000-0000-4000-8000-000000000001'
    when 'G2'    then '10000000-0000-4000-8000-000000000002'
    when 'GB'    then '10000000-0000-4000-8000-000000000003'
    when 'C1'    then '20000000-0000-4000-8000-000000000001'
    when 'C2'    then '20000000-0000-4000-8000-000000000002'
    when 'CB'    then '20000000-0000-4000-8000-000000000003'
    when 'M1'    then '30000000-0000-4000-8000-000000000001'
    when 'M2'    then '30000000-0000-4000-8000-000000000002'
    when 'MB'    then '30000000-0000-4000-8000-000000000003'
    when 'TP1'   then '31000000-0000-4000-8000-000000000001'
    when 'TP2'   then '31000000-0000-4000-8000-000000000002'
    when 'TPB'   then '31000000-0000-4000-8000-000000000003'
    when 'L1'    then '32000000-0000-4000-8000-000000000001'
    when 'L2'    then '32000000-0000-4000-8000-000000000002'
    when 'L3'    then '32000000-0000-4000-8000-000000000003'
    when 'LB'    then '32000000-0000-4000-8000-000000000004'
    when 'A1G'   then '33000000-0000-4000-8000-000000000001'
    when 'A2G'   then '33000000-0000-4000-8000-000000000002'
    when 'A3G'   then '33000000-0000-4000-8000-000000000003'
  end)::uuid
$$;

-- Fayl yo'li yasash: tests.path('orgA','S1','A1G','fayl.pdf') -> "<uuid>/<uuid>/<uuid>/fayl.pdf"
create function tests.path(a text, b text, c text, f text) returns text language sql immutable as $$
  select tests.id(a)::text || '/' || tests.id(b)::text || '/' || tests.id(c)::text || '/' || f
$$;

-- Rolga kirish (Supabase JWT'ini taqlid qiladi)
create function tests.as_user(p_name text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', tests.id(p_name), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function tests.as_role(p_role text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', p_role, true);
end $$;

create table tests.ids (k text primary key, v uuid);
grant select on tests.ids to public;

-- ---------------------------------------------------------------------
-- Test ma'lumotlari (postgres sifatida)
-- ---------------------------------------------------------------------
insert into public.organizations (id, name, code) values
  (tests.id('orgA'), 'Nukus markazi', 'nukus'),
  (tests.id('orgB'), 'Xiva markazi',  'xiva');

insert into auth.users (id, email, raw_app_meta_data) values
  (tests.id('SA'),    'owner@lms.local',       '{"lms_role":"super_admin","full_name":"Platforma egasi","must_change_password":false}'),
  (tests.id('ADM_A'), 'nk.admin@lms.local',    jsonb_build_object('lms_role','admin',  'organization_id',tests.id('orgA'),'full_name','Nukus admini','must_change_password',false)),
  (tests.id('ADM_B'), 'xv.admin@lms.local',    jsonb_build_object('lms_role','admin',  'organization_id',tests.id('orgB'),'full_name','Xiva admini','must_change_password',false)),
  (tests.id('T_A1'),  'nk.teacher1@lms.local', jsonb_build_object('lms_role','teacher','organization_id',tests.id('orgA'),'full_name','Aziza Karimova','must_change_password',false)),
  (tests.id('T_A2'),  'nk.teacher2@lms.local', jsonb_build_object('lms_role','teacher','organization_id',tests.id('orgA'),'full_name','Bobur Toshev','must_change_password',false)),
  (tests.id('T_B1'),  'xv.teacher1@lms.local', jsonb_build_object('lms_role','teacher','organization_id',tests.id('orgB'),'full_name','Dilnoza Rahimova','must_change_password',false)),
  (tests.id('S1'),    'nk.ali@lms.local',      jsonb_build_object('lms_role','student','organization_id',tests.id('orgA'),'full_name','Ali Valiyev','must_change_password',false)),
  (tests.id('S2'),    'nk.vali@lms.local',     jsonb_build_object('lms_role','student','organization_id',tests.id('orgA'),'full_name','Vali Aliyev','must_change_password',false)),
  (tests.id('S3'),    'nk.olim@lms.local',     jsonb_build_object('lms_role','student','organization_id',tests.id('orgA'),'full_name','Olim Qodirov','must_change_password',false)),
  (tests.id('S4'),    'nk.lola@lms.local',     jsonb_build_object('lms_role','student','organization_id',tests.id('orgA'),'full_name','Lola Saidova','must_change_password',false)),
  (tests.id('S5'),    'nk.yangi@lms.local',    jsonb_build_object('lms_role','student','organization_id',tests.id('orgA'),'full_name','Yangi O''quvchi')),
  (tests.id('SB1'),   'xv.bek@lms.local',      jsonb_build_object('lms_role','student','organization_id',tests.id('orgB'),'full_name','Bek Jo''rayev','must_change_password',false));

insert into public.groups (id, organization_id, name) values
  (tests.id('G1'), tests.id('orgA'), 'Python-1'),
  (tests.id('G2'), tests.id('orgA'), 'Python-2'),
  (tests.id('GB'), tests.id('orgB'), 'Web-1');
insert into public.group_members (group_id, user_id) values
  (tests.id('G1'), tests.id('T_A1')), (tests.id('G1'), tests.id('S1')), (tests.id('G1'), tests.id('S2')),
  (tests.id('G2'), tests.id('T_A2')), (tests.id('G2'), tests.id('S3')), (tests.id('G2'), tests.id('S4')),
  (tests.id('G2'), tests.id('S5')),
  (tests.id('GB'), tests.id('T_B1')), (tests.id('GB'), tests.id('SB1'));

insert into public.courses (id, organization_id, title, status) values
  (tests.id('C1'), tests.id('orgA'), 'Python asoslari', 'published'),
  (tests.id('C2'), tests.id('orgA'), 'Algoritmlar',     'draft'),
  (tests.id('CB'), tests.id('orgB'), 'Web dasturlash',  'published');
insert into public.course_groups (course_id, group_id) values
  (tests.id('C1'), tests.id('G1')), (tests.id('C1'), tests.id('G2')),
  (tests.id('C2'), tests.id('G1')), (tests.id('CB'), tests.id('GB'));
insert into public.course_teachers (course_id, teacher_id) values
  (tests.id('C1'), tests.id('T_A1')), (tests.id('C1'), tests.id('T_A2')),
  (tests.id('C2'), tests.id('T_A1')), (tests.id('CB'), tests.id('T_B1'));

insert into public.modules (id, course_id, title) values
  (tests.id('M1'), tests.id('C1'), '1-modul'),
  (tests.id('M2'), tests.id('C2'), 'Saralash'),
  (tests.id('MB'), tests.id('CB'), 'HTML');
insert into public.topics (id, module_id, title) values
  (tests.id('TP1'), tests.id('M1'), 'O''zgaruvchilar'),
  (tests.id('TP2'), tests.id('M2'), 'Pufakchali saralash'),
  (tests.id('TPB'), tests.id('MB'), 'Teglar');
insert into public.lessons (id, topic_id, title, video_provider, youtube_video_id, is_published, position) values
  (tests.id('L1'), tests.id('TP1'), 'Kirish',          'youtube', 'dQw4w9WgXcQ', true,  0),
  (tests.id('L2'), tests.id('TP1'), 'Tayyorlanmoqda',  'none',    null,          false, 1),
  (tests.id('L3'), tests.id('TP1'), 'Amaliyot',        'none',    null,          true,  2),
  (tests.id('LB'), tests.id('TPB'), 'HTML kirish',     'none',    null,          true,  0);
insert into public.assignments (id, lesson_id, title, due_at, allow_late_submissions, is_published, max_file_size_mb) values
  (tests.id('A1G'), tests.id('L1'), '1-uy vazifa',              now() + interval '7 days', true,  true, 10),
  (tests.id('A2G'), tests.id('L2'), 'Yopiq dars topshirig''i',   now() + interval '7 days', true,  true, 10),
  (tests.id('A3G'), tests.id('L3'), 'Muddati o''tgan',           now() - interval '1 day',  false, true, 10);
insert into public.lesson_materials (lesson_id, kind, title, url) values
  (tests.id('L1'), 'link', 'Python hujjatlari', 'https://docs.python.org'),
  (tests.id('L2'), 'link', 'Yopiq havola',      'https://example.com');

insert into storage.objects (bucket_id, name, metadata) values
  ('submissions',  tests.path('orgA','S1','A1G','11111111-0000-4000-8000-000000000001-hisobot.pdf'), '{"size": 1000, "mimetype": "application/pdf"}'),
  ('submissions',  tests.path('orgA','S1','A1G','11111111-0000-4000-8000-000000000002-virus.exe'),   '{"size": 1000, "mimetype": "application/octet-stream"}'),
  ('submissions',  tests.path('orgA','S1','A1G','11111111-0000-4000-8000-000000000003-katta.pdf'),   '{"size": 52428800, "mimetype": "application/pdf"}'),
  ('lesson-files', tests.path('orgA','C1','L1','22222222-0000-4000-8000-000000000001-konspekt.pdf'), '{"size": 2000, "mimetype": "application/pdf"}'),
  ('lesson-files', tests.path('orgA','C1','L2','22222222-0000-4000-8000-000000000002-yopiq.pdf'),    '{"size": 2000, "mimetype": "application/pdf"}');

-- =====================================================================
-- A. Auth bilan bog'lanish va yaxlitlik triggerlari
-- =====================================================================
select is((select count(*)::int from public.profiles), 12, 'auth.users -> profiles: 12 ta profil avtomatik yaratildi');
select is((select username from public.profiles where id = tests.id('S1')), 'nk.ali', 'username email''ning @ dan oldingi qismidan olinadi');
select is((select must_change_password from public.profiles where id = tests.id('S5')), true, 'yangi foydalanuvchi parolni almashtirishi shart (standart)');
select is((select member_role::text from public.group_members where group_id = tests.id('G1') and user_id = tests.id('T_A1')), 'teacher', 'member_role profil rolidan olinadi');
select is((select organization_id from public.topics where id = tests.id('TP1')), tests.id('orgA'), 'topics.organization_id kursdan avtomatik olinadi');
-- Auth Admin API tartibi: avval INSERT (rolsiz), keyin app_metadata UPDATE
select lives_ok(
  $$ insert into auth.users (id, email, raw_app_meta_data) values ('00000000-0000-4000-8000-0000000000f1', 'api.user@lms.local', '{"provider":"email"}') $$,
  'rolsiz Auth foydalanuvchisi yaratiladi (Admin API birinchi qadami)');
select is((select count(*)::int from public.profiles where id = '00000000-0000-4000-8000-0000000000f1'), 0,
  'rolsiz Auth foydalanuvchisiga profil yaratilmaydi');
select is(
  public.custom_access_token_hook(jsonb_build_object(
    'user_id', '00000000-0000-4000-8000-0000000000f1', 'claims', '{}'::jsonb)) -> 'error' ->> 'message',
  'LMS:no_profile', 'profilsiz foydalanuvchiga token berilmaydi');
update auth.users
   set raw_app_meta_data = raw_app_meta_data || jsonb_build_object(
         'lms_role', 'student', 'organization_id', tests.id('orgA'), 'full_name', 'Api O''quvchi',
         'created_by', tests.id('ADM_A'), 'must_change_password', true)
 where id = '00000000-0000-4000-8000-0000000000f1';
select results_eq(
  $$ select username, role::text, organization_id, full_name, must_change_password, created_by
       from public.profiles where id = '00000000-0000-4000-8000-0000000000f1' $$,
  $$ values ('api.user'::text, 'student'::text, tests.id('orgA'), 'Api O''quvchi'::text, true, tests.id('ADM_A')) $$,
  'app_metadata yozilganda profil yaratiladi (Admin API ikkinchi qadami)');
update auth.users
   set raw_app_meta_data = raw_app_meta_data || '{"lms_role":"admin","organization_id":null}'::jsonb
 where id = '00000000-0000-4000-8000-0000000000f1';
select is((select role::text from public.profiles where id = '00000000-0000-4000-8000-0000000000f1'), 'student',
  'keyingi app_metadata o''zgarishi rolni o''zgartirmaydi');
delete from auth.users where id = '00000000-0000-4000-8000-0000000000f1';
select is((select count(*)::int from public.profiles where id = '00000000-0000-4000-8000-0000000000f1'), 0,
  'Auth foydalanuvchisi o''chirilsa profil ham o''chadi');
select throws_ok(
  $$ insert into auth.users (id, email, raw_app_meta_data) values ('00000000-0000-4000-8000-0000000000f2', 'noorg@lms.local', '{"lms_role":"teacher"}') $$,
  'P0001', 'LMS:organization_required', 'markazsiz o''qituvchi yaratib bo''lmaydi');
select throws_ok($$ update auth.users set email = 'nk.ali2@lms.local' where id = tests.id('S1') $$,
  '42501', 'LMS:username_change_forbidden', 'ruxsatsiz login (email) almashmaydi');
select public.allow_username_change(tests.id('S1'), 'nk.ali2');
select throws_ok($$ update auth.users set email = 'boshqa@lms.local' where id = tests.id('S1') $$,
  '42501', 'LMS:username_change_forbidden', 'ruxsat faqat aynan shu loginga');
select throws_ok($$ update auth.users set email = 'nk.ali2@gmail.com' where id = tests.id('S1') $$,
  '42501', 'LMS:username_change_forbidden', 'faqat @lms.local');
update auth.users set email = 'nk.ali2@lms.local' where id = tests.id('S1');
select is((select username from public.profiles where id = tests.id('S1')), 'nk.ali2', 'Auth email o''zgarsa username sinxronlanadi');
select throws_ok($$ update auth.users set email = 'nk.ali3@lms.local' where id = tests.id('S1') $$,
  '42501', 'LMS:username_change_forbidden', 'ruxsat bir martalik');
select public.allow_username_change(tests.id('S1'), 'nk.ali');
update auth.users set email = 'nk.ali@lms.local' where id = tests.id('S1');
update auth.users set encrypted_password = 'yangi-xesh' where id = tests.id('S5');
select is((select must_change_password from public.profiles where id = tests.id('S5')), false, 'parol o''zgarganda "almashtirish shart" belgisi olinadi');
update public.profiles set must_change_password = true where id = tests.id('S5');
select throws_ok(
  $$ update public.courses set organization_id = tests.id('orgB') where id = tests.id('C1') $$,
  'P0001', 'LMS:organization_immutable', 'kursning markazini o''zgartirib bo''lmaydi');
select throws_ok(
  $$ insert into public.course_groups (course_id, group_id) values (tests.id('C1'), tests.id('GB')) $$,
  'P0001', 'LMS:cross_org_link', 'boshqa markaz guruhini kursga ulab bo''lmaydi');
select throws_ok(
  $$ update public.profiles set role = 'admin' where id = tests.id('S1') $$,
  'P0001', 'LMS:role_immutable', 'rolni o''zgartirib bo''lmaydi (hatto postgres ham)');

-- =====================================================================
-- B. Anon (tizimga kirmagan)
-- =====================================================================
select tests.as_role('anon');
select throws_ok($$ select * from public.profiles $$, '42501', null, 'anon profillarni o''qiy olmaydi');
select throws_ok($$ select * from public.courses $$, '42501', null, 'anon kurslarni o''qiy olmaydi');
select throws_ok($$ select public.submit_assignment(tests.id('A1G'), 'x') $$, '42501', null, 'anon RPC chaqira olmaydi');
select throws_ok($$ select * from public.organization_member_counts() $$, '42501', null, 'anon markaz statistikasini ololmaydi');
reset role;

-- =====================================================================
-- C. Super admin
-- =====================================================================
select tests.as_user('SA');
select is((select count(*)::int from public.organizations), 2, 'super admin barcha markazlarni ko''radi');
select is((select count(*)::int from public.profiles), 12, 'super admin barcha profillarni ko''radi');
select lives_ok($$ select public.assert_can_create_user(tests.id('orgB'), 'admin') $$, 'super admin istalgan markazga admin yarata oladi');
select throws_ok($$ select public.assert_can_create_user(null, 'super_admin') $$, '42501', 'LMS:forbidden', 'super admin rolini hech kim yarata olmaydi');
select results_eq(
  $$ select organization_id, admins, teachers, students, active_users, total_users
       from public.organization_member_counts() order by organization_id $$,
  $$ values (tests.id('orgA'), 1, 2, 5, 8, 8), (tests.id('orgB'), 1, 1, 1, 3, 3) $$,
  'super admin markazlar kesimidagi foydalanuvchilar sonini ko''radi');
select lives_ok($$ insert into public.organizations (name, code) values ('Urganch markazi', 'urganch') $$, 'super admin markaz yaratadi');
reset role;

-- =====================================================================
-- D. Markaz admini — izolyatsiya
-- =====================================================================
select tests.as_user('ADM_A');
select is((select count(*)::int from public.organizations), 1, 'admin faqat o''z markazini ko''radi');
select is((select count(*)::int from public.profiles), 8, 'admin faqat o''z markazi profillarini ko''radi (8)');
select results_eq(
  $$ select organization_id, total_users from public.organization_member_counts() $$,
  $$ values (tests.id('orgA'), 8) $$,
  'admin faqat o''z markazi statistikasini ko''radi');
select is((select count(*)::int from public.courses where organization_id = tests.id('orgB')), 0, 'boshqa markaz kurslari ko''rinmaydi');
select lives_ok($$ insert into public.groups (organization_id, name) values (tests.id('orgA'), 'Python-3') $$, 'admin o''z markazida guruh yaratadi');
select throws_ok($$ insert into public.groups (organization_id, name) values (tests.id('orgB'), 'Begona') $$, '42501', null, 'admin boshqa markazda guruh yarata olmaydi');
select throws_ok($$ insert into public.group_members (group_id, user_id) values (tests.id('G1'), tests.id('SB1')) $$, 'P0001', 'LMS:cross_org_link', 'boshqa markaz o''quvchisini guruhga qo''shib bo''lmaydi');
select throws_ok($$ insert into public.group_members (group_id, user_id) values (tests.id('G1'), tests.id('ADM_A')) $$, 'P0001', 'LMS:invalid_member_role', 'adminni guruh a''zosi qilib bo''lmaydi');
select throws_ok($$ insert into public.course_teachers (course_id, teacher_id) values (tests.id('C2'), tests.id('S1')) $$, 'P0001', 'LMS:not_a_teacher', 'o''quvchini kurs o''qituvchisi qilib bo''lmaydi');
select lives_ok($$ select public.assert_can_create_user(tests.id('orgA'), 'teacher') $$, 'admin o''z markaziga o''qituvchi yarata oladi');
select throws_ok($$ select public.assert_can_create_user(tests.id('orgA'), 'admin') $$, '42501', 'LMS:forbidden', 'admin boshqa admin yarata olmaydi');
select throws_ok($$ select public.assert_can_create_user(tests.id('orgB'), 'student') $$, '42501', 'LMS:forbidden', 'admin boshqa markazga foydalanuvchi qo''sha olmaydi');
select throws_ok($$ update public.profiles set role = 'admin' where id = tests.id('S1') $$, '42501', null, 'rol ustuniga UPDATE grant yo''q');
select throws_ok($$ insert into public.organizations (name, code) values ('Yangi', 'yangi') $$, '42501', null, 'admin markaz yarata olmaydi');
reset role;

-- =====================================================================
-- E. O'quvchi ko'rinishi; bloklash; markazni to'xtatish; token hook
-- =====================================================================
select tests.as_user('S1');
select results_eq($$ select id from public.courses $$, $$ values (tests.id('C1')) $$, 'o''quvchi faqat chop etilgan va o''z guruhidagi kursni ko''radi');
select is((select count(*)::int from public.lessons), 2, 'o''quvchi faqat nashr qilingan darslarni ko''radi');
select is((select count(*)::int from public.assignments), 2, 'yopiq darsdagi topshiriq ko''rinmaydi');
select is((select count(*)::int from public.lesson_materials), 1, 'yopiq dars materiali ko''rinmaydi');
select is((select count(*)::int from public.profiles), 3, 'o''quvchi: o''zi + o''qituvchilari (sinfdoshlar emas)');
select is((select count(*)::int from public.group_members), 2, 'o''quvchi: o''z a''zoligi + guruh o''qituvchisi');
select is((select count(*)::int from public.organizations), 1, 'o''quvchi faqat o''z markazini ko''radi');
select is((select count(*)::int from public.app_settings), 1, 'platforma sozlamalari o''qiladi');
select throws_ok($$ insert into public.modules (course_id, title) values (tests.id('C1'), 'x') $$, '42501', null, 'o''quvchi kontent qo''sha olmaydi');
select lives_ok($$ update public.profiles set locale = 'ru' where id = tests.id('S1') $$, 'o''quvchi interfeys tilini o''zgartiradi');
select throws_ok($$ update public.profiles set full_name = 'Boshqa' where id = tests.id('S1') $$, '42501', null, 'o''quvchi ismini o''zi o''zgartira olmaydi');
select throws_ok($$ select public.custom_access_token_hook('{}'::jsonb) $$, '42501', null, 'token hook''ni foydalanuvchi chaqira olmaydi');
reset role;

select tests.as_user('S3');
select is((select count(*)::int from public.courses), 1, 'G2 o''quvchisi ham C1 kursini ko''radi');
reset role;

select tests.as_user('SB1');
select is((select count(*)::int from public.courses where organization_id = tests.id('orgA')), 0, 'boshqa markaz o''quvchisi A kurslarini ko''rmaydi');
reset role;

select tests.as_user('S5');
select is((select count(*)::int from public.courses), 0, 'parolni almashtirmagan foydalanuvchi ma''lumot ko''rmaydi');
select is((select count(*)::int from public.profiles), 1, '... faqat o''z profilini ko''radi');
reset role;

update public.profiles set status = 'blocked' where id = tests.id('S4');
update public.organizations set status = 'suspended' where id = tests.id('orgB');

select tests.as_user('S4');
select is((select count(*)::int from public.courses), 0, 'bloklangan o''quvchi hech narsa ko''rmaydi');
reset role;
select tests.as_user('SB1');
select is((select count(*)::int from public.courses), 0, 'to''xtatilgan markaz o''quvchisi hech narsa ko''rmaydi');
reset role;
select tests.as_user('ADM_B');
select is((select count(*)::int from public.groups), 0, 'to''xtatilgan markaz admini hech narsa ko''rmaydi');
reset role;

select is(public.custom_access_token_hook(jsonb_build_object('user_id', tests.id('S4'), 'claims', '{}'::jsonb)) #>> '{error,message}',
  'LMS:account_blocked', 'hook: bloklangan foydalanuvchiga token berilmaydi');
select is(public.custom_access_token_hook(jsonb_build_object('user_id', tests.id('SB1'), 'claims', '{}'::jsonb)) #>> '{error,message}',
  'LMS:organization_suspended', 'hook: to''xtatilgan markaz foydalanuvchisiga token berilmaydi');
select is(public.custom_access_token_hook(jsonb_build_object('user_id', tests.id('ADM_A'), 'claims', '{"sub":"x","aud":"authenticated"}'::jsonb)) #>> '{claims,user_role}',
  'admin', 'hook: JWT''ga user_role qo''shiladi');
select is(public.custom_access_token_hook(jsonb_build_object('user_id', tests.id('ADM_A'), 'claims', '{"sub":"x"}'::jsonb)) #>> '{claims,org_id}',
  tests.id('orgA')::text, 'hook: JWT''ga org_id qo''shiladi');
select is(public.custom_access_token_hook(jsonb_build_object('user_id', tests.id('S5'), 'claims', '{}'::jsonb)) #>> '{claims,must_change_password}',
  'true', 'hook: must_change_password claim (proxy shu bo''yicha yo''naltiradi)');

update public.profiles set status = 'active' where id = tests.id('S4');
update public.organizations set status = 'active' where id = tests.id('orgB');

-- =====================================================================
-- F. O'qituvchi: ko'rinish va kontent tahriri
-- =====================================================================
select tests.as_user('T_A1');
select is((select count(*)::int from public.profiles), 4, 'o''qituvchi: o''zi + G1 o''quvchilari + kurs hamkasbi');
select is((select count(*)::int from public.profiles where id in (tests.id('S3'), tests.id('S4'), tests.id('S5'))), 0, 'o''qituvchi boshqa guruh o''quvchilarini ko''rmaydi');
select is((select count(*)::int from public.courses), 2, 'o''qituvchi o''z kurslarini (qoralamasi bilan) ko''radi');
select is((select count(*)::int from public.lessons where course_id = tests.id('C1')), 3, 'o''qituvchi nashr qilinmagan darsni ham ko''radi');
select lives_ok($$ insert into public.modules (course_id, title) values (tests.id('C2'), '2-modul') $$, 'o''qituvchi o''z kursiga modul qo''shadi');
select throws_ok($$ insert into public.modules (course_id, title) values (tests.id('CB'), 'Begona') $$, '42501', null, 'o''qituvchi boshqa markaz kursiga yoza olmaydi');
select lives_ok($$ insert into public.topics (id, module_id, title) values ('31000000-0000-4000-8000-000000000099', tests.id('M1'), 'Yangi mavzu') $$, 'o''qituvchi mavzu qo''shadi');
select is((select course_id from public.topics where id = '31000000-0000-4000-8000-000000000099'), tests.id('C1'), 'mavzuning course_id''si avtomatik to''ldirildi');
select throws_ok($$ update public.topics set module_id = tests.id('M2') where id = tests.id('TP1') $$, 'P0001', 'LMS:cross_course_move', 'mavzuni boshqa kursga ko''chirib bo''lmaydi');
select throws_ok($$ insert into public.lessons (topic_id, title, video_provider, youtube_video_id) values (tests.id('TP1'), 'x', 'youtube', 'not a valid id') $$, '23514', null, 'noto''g''ri YouTube ID rad etiladi');
select throws_ok($$ insert into public.lesson_materials (lesson_id, kind, title, url) values (tests.id('L1'), 'link', 'x', 'javascript:alert(1)') $$, '23514', null, 'javascript: havola rad etiladi (XSS)');
select throws_ok($$ insert into public.assignments (lesson_id, title, allowed_extensions) values (tests.id('L1'), 'Fayl turi', array['exe']) $$, 'P0001', 'LMS:extension_not_allowed', 'platforma ro''yxatidan tashqari fayl turi rad etiladi');
select throws_ok($$ update public.lessons set video_provider = 'upload', video_path = 'boshqa/joy/video.mp4' where id = tests.id('L1') $$, 'P0001', 'LMS:invalid_file_path', 'video yo''li dars papkasidan tashqarida bo''lolmaydi');
select lives_ok($$ update public.courses set status = 'published' where id = tests.id('C2') $$, 'kurs o''qituvchisi kursni chop etadi');
select ok((select published_at from public.courses where id = tests.id('C2')) is not null, 'published_at avtomatik qo''yildi');
select lives_ok($$ delete from public.courses where id = tests.id('C1') $$, 'o''qituvchi kursni o''chirishga urinadi...');
select is((select count(*)::int from public.courses where id = tests.id('C1')), 1, '... lekin kurs o''chmaydi (faqat admin o''chiradi)');
select is((select count(*)::int from public.audit_logs), 0, 'o''qituvchi audit logni ko''rmaydi');
reset role;

-- =====================================================================
-- G. Drag & drop tartiblash
-- =====================================================================
select tests.as_user('T_A1');
select lives_ok($$ select public.reorder_items('lesson', tests.id('TP1'), array[tests.id('L3'), tests.id('L1'), tests.id('L2')]) $$, 'o''qituvchi darslar tartibini o''zgartiradi');
select results_eq($$ select id from public.lessons where topic_id = tests.id('TP1') order by position $$,
                  $$ values (tests.id('L3')), (tests.id('L1')), (tests.id('L2')) $$, 'yangi tartib saqlandi');
reset role;
select tests.as_user('S1');
select throws_ok($$ select public.reorder_items('lesson', tests.id('TP1'), array[tests.id('L1'), tests.id('L3')]) $$, 'P0001', 'LMS:reorder_mismatch', 'o''quvchi tartibni o''zgartira olmaydi');
reset role;

-- =====================================================================
-- H. Topshiriq yuborish va baholash
-- =====================================================================
select tests.as_user('S1');
select is((public.submit_assignment(tests.id('A1G'), 'Birinchi javob') ->> 'attempt_no')::int, 1, 'matnli topshirish: 1-urinish');
select is((public.submit_assignment(tests.id('A1G'), 'Tuzatilgan javob') ->> 'attempt_no')::int, 1, 'tekshirilmagan ish muddatgacha joyida yangilanadi');
select is((select text_content from public.submissions where assignment_id = tests.id('A1G')), 'Tuzatilgan javob', 'yangi matn saqlandi');
select throws_ok($$ select public.submit_assignment(tests.id('A2G'), 'x') $$, 'P0001', 'LMS:not_found', 'yopiq darsdagi topshiriqqa yuborib bo''lmaydi');
select throws_ok($$ select public.submit_assignment(tests.id('A3G'), 'x') $$, 'P0001', 'LMS:deadline_passed', 'muddat o''tgan, kechikishga ruxsat yo''q');
select throws_ok(
  $$ select public.submit_assignment(tests.id('A1G'), null, jsonb_build_array(jsonb_build_object('path', tests.path('orgA','S2','A1G','x.pdf'), 'name', 'x.pdf'))) $$,
  'P0001', 'LMS:invalid_file_path', 'boshqa o''quvchi papkasidagi fayl rad etiladi');
select throws_ok(
  $$ select public.submit_assignment(tests.id('A1G'), null, jsonb_build_array(jsonb_build_object('path', tests.path('orgA','S1','A1G','yoq.pdf'), 'name', 'yoq.pdf'))) $$,
  'P0001', 'LMS:file_not_uploaded', 'Storage''da yo''q fayl rad etiladi');
select throws_ok(
  $$ select public.submit_assignment(tests.id('A1G'), null, jsonb_build_array(jsonb_build_object('path', tests.path('orgA','S1','A1G','11111111-0000-4000-8000-000000000002-virus.exe'), 'name', 'virus.exe'))) $$,
  'P0001', 'LMS:file_type_not_allowed', 'ruxsat etilmagan fayl turi rad etiladi');
select throws_ok(
  $$ select public.submit_assignment(tests.id('A1G'), null, jsonb_build_array(jsonb_build_object('path', tests.path('orgA','S1','A1G','11111111-0000-4000-8000-000000000003-katta.pdf'), 'name', 'katta.pdf'))) $$,
  'P0001', 'LMS:file_too_large', 'hajmi limitdan katta fayl rad etiladi (haqiqiy hajm storage''dan olinadi)');
select lives_ok(
  $$ select public.submit_assignment(tests.id('A1G'), 'Fayl bilan', jsonb_build_array(jsonb_build_object('path', tests.path('orgA','S1','A1G','11111111-0000-4000-8000-000000000001-hisobot.pdf'), 'name', 'Hisobot/../../a.pdf'))) $$,
  'matn + fayl bilan topshirish');
select is((select count(*)::int from public.submission_files), 1, 'fayl topshirishga biriktirildi');
select is((select file_name from public.submission_files), 'Hisobot_.._.._a.pdf', 'fayl nomi tozalandi (yo''l belgilari olib tashlandi)');
select is((select size_bytes from public.submission_files), 1000::bigint, 'hajm storage metama''lumotidan olindi');
select throws_ok($$ insert into public.submissions (assignment_id, student_id) values (tests.id('A1G'), tests.id('S1')) $$, '42501', null, 'submissions jadvaliga to''g''ridan-to''g''ri yozib bo''lmaydi');
select throws_ok($$ insert into public.grades (submission_id, decision, score) select id, 'graded', 100 from public.submissions $$, '42501', null, 'o''quvchi o''ziga baho yoza olmaydi');
reset role;

insert into tests.ids select 's1_att1', id from public.submissions where assignment_id = tests.id('A1G') and student_id = tests.id('S1');

select tests.as_user('S2');
select is((select count(*)::int from public.submissions), 0, 'o''quvchi boshqalarning ishini ko''rmaydi');
select lives_ok($$ select public.submit_assignment(tests.id('A1G'), 'Valining javobi') $$, 'ikkinchi o''quvchi topshirdi');
reset role;

select tests.as_user('T_A1');
select is((select count(*)::int from public.submissions), 2, 'o''qituvchi o''z guruhi (G1) ishlarini ko''radi');
select is((select count(*)::int from public.submission_files), 1, 'o''qituvchi biriktirilgan fayllar ro''yxatini ko''radi');
reset role;

select tests.as_user('T_A2');
select is((select count(*)::int from public.submissions), 0, 'G2 o''qituvchisi G1 ishlarini ko''rmaydi (kurs hamkasbi bo''lsa ham)');
select throws_ok($$ select public.grade_submission((select v from tests.ids where k = 's1_att1'), 'graded', 90) $$, 'P0001', 'LMS:not_found', 'boshqa guruh o''quvchisini baholab bo''lmaydi');
reset role;

select tests.as_user('S1');
select throws_ok($$ select public.grade_submission((select v from tests.ids where k = 's1_att1'), 'graded', 100) $$, 'P0001', 'LMS:not_found', 'o''quvchi o''zini baholay olmaydi');
reset role;

select tests.as_user('T_A1');
select lives_ok($$ select public.grade_submission((select v from tests.ids where k = 's1_att1'), 'needs_revision', null, 'Xulosa yetishmaydi') $$, 'o''qituvchi ishni qayta ishlashga qaytaradi');
select is((select status::text from public.submissions where id = (select v from tests.ids where k = 's1_att1')), 'needs_revision', 'holat: needs_revision');
reset role;

select tests.as_user('S1');
select is((select feedback from public.grades), 'Xulosa yetishmaydi', 'o''quvchi o''qituvchi izohini ko''radi');
reset role;

update public.assignments set due_at = now() - interval '1 hour' where id = tests.id('A1G');

select tests.as_user('S1');
select is(public.submit_assignment(tests.id('A1G'), 'Qayta ishlangan javob') ->> 'is_late', 'false', 'qayta ishlash muddatdan keyin ham "kechikkan" emas');
select is((select max(attempt_no)::int from public.submissions where assignment_id = tests.id('A1G')), 2, '2-urinish yaratildi, 1-urinish tarixda qoldi');
reset role;

insert into tests.ids select 's1_att2', id from public.submissions where assignment_id = tests.id('A1G') and student_id = tests.id('S1') and attempt_no = 2;

select tests.as_user('S2');
select is(public.submit_assignment(tests.id('A1G'), 'Valining yangilangan javobi') ->> 'is_late', 'true', 'muddatdan keyin yangilangan ish "kechikkan" deb belgilanadi');
reset role;

select tests.as_user('T_A1');
select throws_ok($$ select public.grade_submission((select v from tests.ids where k = 's1_att1'), 'graded', 80) $$, 'P0001', 'LMS:not_latest_attempt', 'eski urinish baholanmaydi');
select throws_ok($$ select public.grade_submission((select v from tests.ids where k = 's1_att2'), 'graded', 150) $$, 'P0001', 'LMS:score_out_of_range', 'ball maksimal balldan oshmaydi');
select throws_ok($$ select public.grade_submission((select v from tests.ids where k = 's1_att2'), 'graded') $$, 'P0001', 'LMS:score_required', '"baholandi" qarorida ball majburiy');
select lives_ok($$ select public.grade_submission((select v from tests.ids where k = 's1_att2'), 'graded', 85, 'Yaxshi') $$, '2-urinish baholandi');
select lives_ok($$ select public.grade_submission((select v from tests.ids where k = 's1_att2'), 'graded', 88, 'Yaxshi, ball tuzatildi') $$, 'bahoni keyin tahrirlash mumkin');
reset role;

select tests.as_user('S1');
select throws_ok($$ select public.submit_assignment(tests.id('A1G'), 'yana') $$, 'P0001', 'LMS:already_graded', 'baholangan ishni qayta yuborib bo''lmaydi');
select is((select g.score from public.grades g join public.submissions s on s.id = g.submission_id where s.attempt_no = 2), 88.00::numeric, 'o''quvchi oxirgi bahosini ko''radi');
reset role;

select tests.as_user('ADM_A');
select is((select count(*)::int from public.submissions), 3, 'admin markazdagi barcha ishlarni ko''radi');
select ok((select count(*) from public.audit_logs where action like 'grades.%') >= 3, 'baholash amallari audit logga yozildi');
select ok(exists (select 1 from public.audit_logs where action = 'grades.update' and details ? 'score'), 'baho o''zgarishi eski/yangi qiymat bilan saqlanadi');
reset role;

select tests.as_user('ADM_B');
select is((select count(*)::int from public.submissions), 0, 'boshqa markaz admini ishlarni ko''rmaydi');
select is((select count(*)::int from public.audit_logs where organization_id = tests.id('orgA')), 0, 'boshqa markaz audit logi ko''rinmaydi');
reset role;

-- =====================================================================
-- I. Darsni ko'rish progressi
-- =====================================================================
select tests.as_user('S1');
select is(public.record_lesson_progress(tests.id('L1'), 50, 100) ->> 'completed', 'false', '50% ko''rildi — hali tugallanmagan');
select is(public.record_lesson_progress(tests.id('L1'), 95, 100) ->> 'completed', 'true', '95% — dars avtomatik tugallandi');
select is((public.record_lesson_progress(tests.id('L1'), 10, 100) ->> 'position')::int, 95, 'pozitsiya orqaga ketmaydi');
select throws_ok($$ select public.complete_lesson(tests.id('L1')) $$, 'P0001', 'LMS:video_lesson_auto', 'video darsni tugma bilan yakunlab bo''lmaydi');
select lives_ok($$ select public.complete_lesson(tests.id('L3')) $$, 'videosiz darsni "Tugatdim" bilan yakunlash');
select throws_ok($$ select public.record_lesson_progress(tests.id('L2'), 1, 100) $$, 'P0001', 'LMS:not_found', 'yopiq dars progressi yozilmaydi');
reset role;
select tests.as_user('T_A1');
select is((select count(*)::int from public.lesson_progress), 2, 'o''qituvchi o''z o''quvchisi progressini ko''radi');
reset role;
select tests.as_user('T_A2');
select is((select count(*)::int from public.lesson_progress), 0, 'boshqa guruh o''qituvchisi bu progressni ko''rmaydi');
reset role;

-- =====================================================================
-- J. Storage siyosatlari
-- =====================================================================
select tests.as_user('T_A1');
select lives_ok($$ insert into storage.objects (bucket_id, name, metadata) values ('lesson-files', tests.path('orgA','C1','L1','22222222-0000-4000-8000-000000000003-yangi.pdf'), '{"size": 10}') $$, 'o''qituvchi dars fayli yuklaydi');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('lesson-files', tests.path('orgB','CB','LB','x.pdf')) $$, '42501', null, 'boshqa markaz kursi papkasiga yuklab bo''lmaydi');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('lesson-files', tests.path('orgA','C1','LB','x.pdf')) $$, '42501', null, 'boshqa kursning darsi papkasiga yuklab bo''lmaydi');
select is((select count(*)::int from storage.objects where bucket_id = 'submissions'), 3, 'o''qituvchi o''z guruhi o''quvchisining fayllarini ko''radi');
reset role;
select tests.as_user('T_A2');
select is((select count(*)::int from storage.objects where bucket_id = 'submissions'), 0, 'boshqa guruh o''qituvchisi bu fayllarni ko''rmaydi');
reset role;
select tests.as_user('S2');
select is((select count(*)::int from storage.objects where bucket_id = 'submissions'), 0, 'sinfdosh boshqaning faylini ko''rmaydi');
reset role;
select tests.as_user('S1');
select is((select count(*)::int from storage.objects where bucket_id = 'lesson-files'), 2, 'o''quvchi nashr qilingan dars fayllarini ko''radi');
select is((select count(*)::int from storage.objects where name like '%yopiq.pdf'), 0, 'nashr qilinmagan dars fayli ko''rinmaydi');
select lives_ok($$ insert into storage.objects (bucket_id, name, metadata) values ('submissions', tests.path('orgA','S1','A1G','11111111-0000-4000-8000-000000000004-qoralama.pdf'), '{"size": 5}') $$, 'o''quvchi o''z papkasiga fayl yuklaydi');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('submissions', tests.path('orgA','S2','A1G','x.pdf')) $$, '42501', null, 'boshqa o''quvchi papkasiga yuklab bo''lmaydi');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('submissions', tests.path('orgA','S1','A2G','x.pdf')) $$, '42501', null, 'yopiq topshiriqqa fayl yuklab bo''lmaydi');
select lives_ok($$ delete from storage.objects where name like '%hisobot.pdf' $$, 'biriktirilgan faylni o''chirishga urinish...');
select is((select count(*)::int from storage.objects where name like '%hisobot.pdf'), 1, '... topshirishga biriktirilgan fayl o''chmaydi');
select lives_ok($$ delete from storage.objects where name like '%qoralama.pdf' $$, 'biriktirilmagan qoralama faylni o''chirish');
select is((select count(*)::int from storage.objects where name like '%qoralama.pdf'), 0, '... qoralama o''chdi');
reset role;

-- =====================================================================
-- K. Foydalanuvchilarni boshqarish RPC'lari
-- =====================================================================
select tests.as_user('ADM_A');
select lives_ok($$ select public.admin_set_user_status(tests.id('S4'), 'blocked') $$, 'admin o''quvchini bloklaydi');
select is((select status::text from public.profiles where id = tests.id('S4')), 'blocked', 'status: blocked');
select throws_ok($$ select public.admin_set_user_status(tests.id('ADM_B'), 'blocked') $$, '42501', 'LMS:forbidden', 'boshqa markaz adminini bloklab bo''lmaydi');
select throws_ok($$ select public.admin_set_user_status(tests.id('ADM_A'), 'blocked') $$, '42501', 'LMS:cannot_manage_self', 'o''zini bloklab bo''lmaydi');
select throws_ok($$ select public.admin_set_user_status(tests.id('SA'), 'blocked') $$, '42501', 'LMS:forbidden', 'super adminni bloklab bo''lmaydi');
select lives_ok($$ select public.admin_flag_password_reset(tests.id('S2')) $$, 'admin parolni tiklashni belgilaydi');
select is((select must_change_password from public.profiles where id = tests.id('S2')), true, 'keyingi kirishda parol almashtirish majburiy');
select lives_ok($$ select public.admin_update_user(tests.id('S3'), 'Olimjon Qodirov') $$, 'admin ismni o''zgartiradi');
select ok(exists (select 1 from public.audit_logs where action = 'profiles.update' and entity_id = tests.id('S3')::text), 'profil o''zgarishi audit logda');
reset role;
select tests.as_user('T_A1');
select throws_ok($$ select public.admin_set_user_status(tests.id('S1'), 'blocked') $$, '42501', 'LMS:forbidden', 'o''qituvchi foydalanuvchini bloklay olmaydi');
reset role;
select tests.as_user('SA');
select lives_ok($$ select public.admin_set_user_status(tests.id('ADM_B'), 'blocked') $$, 'super admin markaz adminini bloklaydi');
reset role;

-- =====================================================================
-- L. Login urinishlarini cheklash
-- =====================================================================
select tests.as_role('service_role');
select public.login_record('nk.ali', '10.0.0.1', false) from generate_series(1, 5);
select ok(public.login_guard('nk.ali', '10.0.0.1') > 0, '5 ta xato urinishdan keyin login vaqtincha bloklanadi');
select is(public.login_guard('nk.vali', '10.0.0.2'), 0, 'boshqa login bloklanmaydi');
select public.login_record('nk.olim', '10.0.0.9', true);
select is(public.login_guard('nk.olim', '10.0.0.9'), 0, 'muvaffaqiyatli kirishdan keyin cheklov yo''q');
reset role;
select ok((select last_login_at from public.profiles where username = 'nk.olim') is not null, 'last_login_at yangilandi');
select tests.as_user('S1');
select throws_ok($$ select public.login_guard('nk.ali', null) $$, '42501', null, 'oddiy foydalanuvchi login_guard''ni chaqira olmaydi');
select throws_ok($$ select * from private.login_attempts $$, '42501', null, 'login urinishlari jadvali yopiq');
reset role;

-- =====================================================================
-- M. Umumiy xavfsizlik tekshiruvlari
-- =====================================================================
select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0, 'public sxemadagi barcha jadvallarda RLS yoqilgan');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')),
  0, 'anon hech bir public funksiyani chaqira olmaydi');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and p.prosecdef
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
  0, 'barcha SECURITY DEFINER funksiyalarda search_path belgilangan');
create table public.zz_future_table (id int);
select ok(not has_table_privilege('anon', 'public.zz_future_table', 'select'), 'kelajakdagi jadvallar anon''ga avtomatik ochilmaydi');

-- =====================================================================
-- N. Boshlang'ich foydalanuvchilar (SQL Editor funksiyalari)
-- =====================================================================
select lives_ok(
  $$ select private.create_auth_user('boot.sa', 'Parol12345', 'Bosh Admin', 'super_admin') $$,
  'create_auth_user super admin yaratadi');
select results_eq(
  $$ select role::text, organization_id is null, must_change_password, full_name
       from public.profiles where username = 'boot.sa' $$,
  $$ values ('super_admin', true, true, 'Bosh Admin') $$,
  'super admin profili to''g''ri yaratildi');
select ok(
  (select u.encrypted_password = extensions.crypt('Parol12345', u.encrypted_password)
          and u.email = 'boot.sa@lms.local' and u.email_confirmed_at is not null
          and u.confirmation_token = '' and u.recovery_token = ''
     from auth.users u join public.profiles p on p.id = u.id where p.username = 'boot.sa'),
  'auth.users yozuvi Supabase Auth talablariga mos (bcrypt, tasdiqlangan email, bo''sh tokenlar)');
select is(
  (select count(*)::int from auth.identities i join public.profiles p on p.id = i.user_id
    where p.username = 'boot.sa' and i.provider = 'email' and i.provider_id = p.id::text),
  1, 'email identity yaratildi');
select throws_ok(
  $$ select private.create_auth_user('Boot SA!', 'Parol12345', 'X Y', 'super_admin') $$,
  'P0001', 'LMS:invalid_username', 'noto''g''ri login rad etiladi');
select throws_ok(
  $$ select private.create_auth_user('boot.qisqa', '1234567', 'X Y', 'super_admin') $$,
  'P0001', 'LMS:weak_password', 'qisqa parol rad etiladi');
select throws_ok(
  $$ select private.create_auth_user('boot.admin', 'Parol12345', 'X Y', 'admin') $$,
  'P0001', 'LMS:organization_required', 'markazsiz admin yaratilmaydi');

select lives_ok($$ select private.seed_demo('DemoParol2026') $$, 'demo ma''lumotlar yaratiladi');
select results_eq(
  $$ select role::text, count(*)::int from public.profiles p
       join public.organizations o on o.id = p.organization_id
      where o.code = 'demo' group by 1 order by 1 $$,
  $$ values ('admin', 1), ('student', 5), ('teacher', 2) $$,
  'demo: 1 admin, 2 o''qituvchi, 5 o''quvchi');
select is(
  (select count(*)::int from public.group_members gm
     join public.organizations o on o.id = gm.organization_id where o.code = 'demo'),
  8, 'demo: 2 guruhda 8 a''zolik');
select throws_ok($$ select private.seed_demo('DemoParol2026') $$,
  'P0001', 'LMS:demo_already_exists', 'demo ikki marta yaratilmaydi');
select is(
  public.custom_access_token_hook(jsonb_build_object(
    'user_id', (select id from public.profiles where username = 'demo.ustoz1'),
    'claims', jsonb_build_object('role', 'authenticated'))) -> 'claims' ->> 'user_role',
  'teacher', 'hook demo o''qituvchiga user_role beradi');

select tests.as_role('authenticated');
select throws_ok($$ select private.create_auth_user('boot.x', 'Parol12345', 'X Y', 'super_admin') $$,
  '42501', null, 'authenticated create_auth_user''ni chaqira olmaydi');
reset role;
select tests.as_role('service_role');
select throws_ok($$ select private.seed_demo('x') $$,
  '42501', null, 'service_role seed_demo''ni chaqira olmaydi');
reset role;

-- =====================================================================
-- O. Kurs kontentini boshqarish (3-bosqich)
-- =====================================================================
select tests.as_user('ADM_A');
select lives_ok(
  $$ select public.create_course(tests.id('orgA'), '  Web asoslari  ', ' HTML va CSS ',
       array[tests.id('T_A2'), tests.id('T_A2')], array[tests.id('G2')]) $$,
  'admin kursni o''qituvchi va guruh bilan bitta amalda yaratadi');
reset role;
insert into tests.ids select 'C3', id from public.courses where title = 'Web asoslari';
select results_eq(
  $$ select c.status::text, c.description,
            (select count(*)::int from public.course_teachers ct where ct.course_id = c.id),
            (select count(*)::int from public.course_groups cg where cg.course_id = c.id)
       from public.courses c where c.id = (select v from tests.ids where k = 'C3') $$,
  $$ values ('draft'::text, 'HTML va CSS'::text, 1, 1) $$,
  'yangi kurs qoralama; takroriy o''qituvchi bitta yozuv bo''ldi');

select tests.as_user('ADM_A');
select throws_ok($$ select public.create_course(tests.id('orgB'), 'Begona kurs') $$,
  '42501', null, 'admin boshqa markazda kurs yarata olmaydi');
select throws_ok($$ select public.create_course(tests.id('orgA'), 'Aralash', null, array[tests.id('T_B1')]) $$,
  'P0001', 'LMS:cross_org_link', 'boshqa markaz o''qituvchisini kursga biriktirib bo''lmaydi');
select throws_ok($$ select public.create_course(tests.id('orgA'), 'Aralash', null, array[tests.id('S1')]) $$,
  'P0001', 'LMS:not_a_teacher', 'o''quvchini kurs o''qituvchisi qilib bo''lmaydi');
select is((select count(*)::int from public.courses where title = 'Aralash'), 0,
  'xatoda kurs ham yaratilmaydi (bitta tranzaksiya)');
select throws_ok($$ select public.create_course(tests.id('orgA'), 'X', null, array[null]::uuid[]) $$,
  'P0001', 'LMS:invalid_input', 'bo''sh (NULL) identifikator rad etiladi');
select lives_ok($$ select public.set_course_teachers((select v from tests.ids where k = 'C3'), array[tests.id('T_A1')]) $$,
  'admin kurs o''qituvchilarini almashtiradi');
select results_eq($$ select teacher_id from public.course_teachers where course_id = (select v from tests.ids where k = 'C3') $$,
  $$ values (tests.id('T_A1')) $$, 'eski o''qituvchi olib tashlandi, yangisi qo''shildi');
select lives_ok($$ select public.set_course_groups((select v from tests.ids where k = 'C3'), array[tests.id('G1'), tests.id('G2'), tests.id('G1')]) $$,
  'admin kursni ikki guruhga biriktiradi');
select is((select count(*)::int from public.course_groups where course_id = (select v from tests.ids where k = 'C3')), 2,
  'kurs 2 ta guruhga biriktirildi');
select throws_ok($$ select public.set_course_groups((select v from tests.ids where k = 'C3'), array[tests.id('GB')]) $$,
  'P0001', 'LMS:cross_org_link', 'boshqa markaz guruhiga biriktirib bo''lmaydi');
select throws_ok($$ select public.set_course_teachers(tests.id('CB'), '{}') $$,
  '42501', 'LMS:forbidden', 'admin boshqa markaz kursini o''zgartira olmaydi');
reset role;

select tests.as_user('T_A1');
select throws_ok($$ select public.create_course(tests.id('orgA'), 'O''qituvchi kursi') $$,
  '42501', null, 'o''qituvchi kurs yarata olmaydi');
select throws_ok($$ select public.set_course_teachers((select v from tests.ids where k = 'C3'), '{}') $$,
  '42501', 'LMS:forbidden', 'o''qituvchi kursga o''qituvchi biriktira olmaydi');
select throws_ok($$ select public.set_course_groups(tests.id('C1'), array[tests.id('G1')]) $$,
  '42501', 'LMS:forbidden', 'o''qituvchi kursni guruhga biriktira olmaydi');
select ok(public.add_outline_item('module', (select v from tests.ids where k = 'C3'), ' Kirish ') is not null,
  'kurs o''qituvchisi modul qo''shadi');
select ok(public.add_outline_item('module', (select v from tests.ids where k = 'C3'), 'HTML', 'Teglar') is not null,
  'ikkinchi modul qo''shiladi');
reset role;
insert into tests.ids select 'C3M2', id from public.modules
 where course_id = (select v from tests.ids where k = 'C3') and title = 'HTML';
select results_eq(
  $$ select title, description, position from public.modules
      where course_id = (select v from tests.ids where k = 'C3') order by position $$,
  $$ values ('Kirish'::text, null::text, 0), ('HTML'::text, 'Teglar'::text, 1) $$,
  'modullar tartib bilan oxiriga qo''shiladi');

select tests.as_user('T_A1');
select ok(public.add_outline_item('topic', (select v from tests.ids where k = 'C3M2'), 'Teglar') is not null,
  'mavzu qo''shiladi');
reset role;
insert into tests.ids select 'C3T1', id from public.topics where module_id = (select v from tests.ids where k = 'C3M2');
select tests.as_user('T_A1');
select ok(public.add_outline_item('lesson', (select v from tests.ids where k = 'C3T1'), '1-dars') is not null, 'dars qo''shiladi');
select ok(public.add_outline_item('lesson', (select v from tests.ids where k = 'C3T1'), '2-dars') is not null, 'ikkinchi dars qo''shiladi');
select results_eq(
  $$ select title, position, is_published, video_provider::text from public.lessons
      where topic_id = (select v from tests.ids where k = 'C3T1') order by position $$,
  $$ values ('1-dars'::text, 0, false, 'none'::text), ('2-dars'::text, 1, false, 'none'::text) $$,
  'darslar qoralama sifatida oxiriga qo''shiladi');
select throws_ok($$ select public.add_outline_item('quiz', (select v from tests.ids where k = 'C3T1'), 'x') $$,
  'P0001', 'LMS:invalid_input', 'noma''lum element turi rad etiladi');
select throws_ok($$ select public.add_outline_item('lesson', (select v from tests.ids where k = 'C3T1'), '   ') $$,
  '23514', null, 'bo''sh sarlavha rad etiladi');
select throws_ok($$ select public.add_outline_item('module', tests.id('CB'), 'Begona') $$,
  '42501', null, 'boshqa markaz kursiga modul qo''shib bo''lmaydi');
reset role;

select tests.as_user('T_A2');
select throws_ok($$ select public.add_outline_item('lesson', (select v from tests.ids where k = 'C3T1'), 'x') $$,
  '42501', null, 'kurs o''qituvchisi bo''lmagan o''qituvchi dars qo''sha olmaydi');
reset role;
select tests.as_user('S1');
select throws_ok($$ select public.add_outline_item('module', tests.id('C1'), 'x') $$,
  '42501', null, 'o''quvchi modul qo''sha olmaydi');
reset role;

select tests.as_user('ADM_A');
select results_eq(
  $$ select modules, topics, lessons, published_lessons from public.course_content_counts()
      where course_id = (select v from tests.ids where k = 'C3') $$,
  $$ values (2, 1, 2, 0) $$, 'kurs kontenti hisoblagichlari');
select results_eq(
  $$ select modules, topics, lessons, published_lessons from public.course_content_counts()
      where course_id = tests.id('C1') $$,
  $$ values (1, 2, 3, 2) $$, 'C1: 1 modul, 2 mavzu, 3 dars (2 tasi nashr qilingan)');
select is((select count(*)::int from public.course_content_counts() where course_id = tests.id('CB')), 0,
  'admin boshqa markaz kursi hisobini ko''rmaydi');
reset role;

select tests.as_user('S1');
select results_eq(
  $$ select course_id, total_lessons, completed_lessons, next_lesson_id from public.my_course_progress() order by course_id $$,
  $$ values (tests.id('C1'), 2, 2, null::uuid), (tests.id('C2'), 0, 0, null::uuid) $$,
  'o''quvchi progressi: faqat nashr qilingan darslar, hammasi tugatilgan');
select is((select count(*)::int from public.my_course_progress() where course_id = (select v from tests.ids where k = 'C3')), 0,
  'qoralama kurs o''quvchi progressida yo''q');
reset role;

select tests.as_user('T_A1');
select lives_ok($$ update public.lessons set is_published = true
                    where topic_id = (select v from tests.ids where k = 'C3T1') $$, 'o''qituvchi darslarni nashr qiladi');
select lives_ok($$ update public.courses set status = 'published' where id = (select v from tests.ids where k = 'C3') $$,
  'kurs o''qituvchisi kursni chop etadi');
reset role;
select tests.as_user('S1');
select results_eq(
  $$ select total_lessons, completed_lessons, next_lesson_id from public.my_course_progress()
      where course_id = (select v from tests.ids where k = 'C3') $$,
  $$ select 2, 0, l.id from public.lessons l
      where l.topic_id = (select v from tests.ids where k = 'C3T1') and l.title = '1-dars' $$,
  'yangi kurs: 2 dars, keyingisi — mundarijadagi birinchi dars');
select lives_ok($$ select public.complete_lesson((select id from public.lessons where title = '1-dars')) $$,
  'o''quvchi birinchi darsni tugatadi');
select results_eq(
  $$ select completed_lessons, next_lesson_id from public.my_course_progress()
      where course_id = (select v from tests.ids where k = 'C3') $$,
  $$ select 1, l.id from public.lessons l where l.title = '2-dars' $$,
  'keyingi dars ikkinchisiga o''tdi');
select is((select count(*)::int from public.modules where course_id = (select v from tests.ids where k = 'C3')), 2,
  'o''quvchi kurs modullarini ko''radi');
reset role;
select tests.as_user('S3');
select is((select count(*)::int from public.my_course_progress() where course_id = (select v from tests.ids where k = 'C3')), 1,
  'G2 o''quvchisi ham yangi kursni ko''radi');
reset role;
select tests.as_user('SB1');
select is((select count(*)::int from public.my_course_progress() where course_id = (select v from tests.ids where k = 'C3')), 0,
  'boshqa markaz o''quvchisi bu kursni ko''rmaydi');
reset role;

select tests.as_user('T_A1');
select lives_ok($$ delete from public.courses where id = (select v from tests.ids where k = 'C3') $$,
  'o''qituvchi kursni o''chirishga urinadi...');
select is((select count(*)::int from public.courses where id = (select v from tests.ids where k = 'C3')), 1,
  '... lekin faqat admin o''chira oladi');
reset role;
select tests.as_user('ADM_A');
select lives_ok($$ delete from public.courses where id = (select v from tests.ids where k = 'C3') $$, 'admin kursni o''chiradi');
reset role;
select results_eq(
  $$ select (select count(*)::int from public.modules where course_id = (select v from tests.ids where k = 'C3')),
            (select count(*)::int from public.lessons where course_id = (select v from tests.ids where k = 'C3')),
            (select count(*)::int from public.lesson_progress where course_id = (select v from tests.ids where k = 'C3')) $$,
  $$ values (0, 0, 0) $$,
  'kurs o''chganda modul, dars va progress ham o''chadi');

-- =====================================================================
-- P. Topshiriqlar va baholash (4-bosqich)
-- Holat: A1G — S1: 1-urinish qaytarilgan, 2-urinish 88 ball; S2: tekshirilmagan (kechikkan)
-- =====================================================================
select tests.as_user('S1');
select results_eq(
  $$ select title, status::text, attempt_no::int, score from public.my_assignments() order by title $$,
  $$ values ('1-uy vazifa'::text, 'graded'::text, 2, 88.00::numeric),
            ('Muddati o''tgan'::text, null::text, null::int, null::numeric) $$,
  'o''quvchi: ochiq topshiriqlar, oxirgi urinish va baho (yopiq dars topshirig''i yo''q)');
select is((select course_title from public.my_assignments() limit 1), 'Python asoslari', 'kurs nomi qaytadi');
select is(jsonb_array_length(public.course_gradebook(tests.id('C1')) -> 'students'), 0,
  'o''quvchi jurnalda boshqa o''quvchilarni ko''rmaydi');
select is((select count(*)::int from public.submission_inbox('all') where student_id <> tests.id('S1')), 0,
  'o''quvchi tekshirish ro''yxatida boshqalarning ishini ko''rmaydi');
select throws_ok($$ insert into public.assignments (lesson_id, title) values (tests.id('L3'), 'O''quvchi vazifasi') $$,
  '42501', null, 'o''quvchi topshiriq yarata olmaydi');
reset role;

select tests.as_user('S2');
select is((select count(*)::int from public.my_assignments()), 0,
  'parolni almashtirishi shart bo''lgan o''quvchi hech narsani ko''rmaydi');
reset role;

select tests.as_user('T_A1');
select is((select count(*)::int from public.my_assignments()), 0, 'my_assignments faqat o''quvchi uchun');
select is((select is_late from public.submission_inbox() where student_name = 'Vali Aliyev'), true,
  'muddatdan keyin yangilangan ish "kechikkan" deb ko''rsatiladi');
select results_eq(
  $$ select students, pending, needs_revision, graded, average_score
       from public.assignment_stats(tests.id('C1')) where assignment_id = tests.id('A1G') $$,
  $$ values (2, 1, 0, 1, 88.00::numeric) $$,
  'statistika oxirgi urinishlar bo''yicha: S1 baholangan, S2 kutmoqda');
select results_eq(
  $$ select student_name, status::text, attempt_no::int, total_count::int from public.submission_inbox() $$,
  $$ values ('Vali Aliyev'::text, 'submitted'::text, 1, 1) $$,
  'tekshirish ro''yxati: standart — tekshirilishi kerak bo''lgan ishlar');
select results_eq(
  $$ select student_name, status::text, attempt_no::int, score from public.submission_inbox('all') order by student_name $$,
  $$ values ('Ali Valiyev'::text, 'graded'::text, 2, 88.00::numeric), ('Vali Aliyev'::text, 'submitted'::text, 1, null::numeric) $$,
  '"barchasi": har bir o''quvchi-topshiriq uchun faqat oxirgi urinish');
select is((select count(*)::int from public.submission_inbox('needs_revision')), 0,
  'qayta yuborilgan eski urinish "qayta ishlashda" ro''yxatiga tushmaydi');
select is((select count(*)::int from public.submission_inbox('all', null, null, array['%ali v%'])), 1,
  'qidiruv: ism-familiya bo''yicha');
select is((select count(*)::int from public.submission_inbox('all', null, null, array['%nk.vali%'])), 1,
  'qidiruv: login bo''yicha');
select is((select count(*)::int from public.submission_inbox('all', null, null, array['%ali%', '%yoq%'])), 0,
  'qidiruv: barcha so''zlar mos kelishi kerak');
select is((select count(*)::int from public.submission_inbox('all', tests.id('C2'))), 0, 'kurs filtri');
select is((select count(*)::int from public.submission_inbox('all', null, tests.id('A3G'))), 0, 'topshiriq filtri');
select is((select count(*)::int from public.submission_inbox('all', null, null, '{}', 1, 1)), 1, 'sahifalash: limit va offset');
select is((select total_count::int from public.submission_inbox('all', null, null, '{}', 1, 0)), 2,
  'jami son sahifalashdan oldin hisoblanadi');
select is(jsonb_array_length(public.course_gradebook(tests.id('C1')) -> 'students'), 2,
  'jurnal: o''qituvchi faqat o''z guruhi (G1) o''quvchilarini ko''radi');
select results_eq(
  $$ select x ->> 'title' from jsonb_array_elements(public.course_gradebook(tests.id('C1')) -> 'assignments') x $$,
  $$ values ('Muddati o''tgan'::text), ('1-uy vazifa'::text) $$,
  'jurnal ustunlari mundarija tartibida (G-bo''limda L3 birinchi qilingan); yopiq darsdagi ishsiz topshiriq yo''q');
select is(jsonb_array_length(public.course_gradebook(tests.id('C1')) -> 'cells'), 2, 'jurnal kataklari — oxirgi urinishlar');
select is((select (c ->> 'score')::numeric from jsonb_array_elements(public.course_gradebook(tests.id('C1')) -> 'cells') c
            where c ->> 'student_id' = tests.id('S1')::text), 88.00::numeric, 'S1 katagida oxirgi baho');
select is((select x -> 'groups' ->> 0 from jsonb_array_elements(public.course_gradebook(tests.id('C1')) -> 'students') x
            where x ->> 'id' = tests.id('S2')::text), 'Python-1', 'o''quvchi guruhi ko''rsatiladi');

select lives_ok(
  $$ insert into public.assignments (lesson_id, title, allowed_extensions, position)
     values (tests.id('L3'), 'Yangi vazifa', array['PDF', ' py ', 'pdf'], 1) $$,
  'kurs o''qituvchisi topshiriq qo''shadi');
select results_eq(
  $$ select course_id, organization_id, allowed_extensions, is_published, created_by
       from public.assignments where title = 'Yangi vazifa' $$,
  $$ values (tests.id('C1'), tests.id('orgA'), array['pdf', 'py'], false, tests.id('T_A1')) $$,
  'kurs va markaz trigger orqali, fayl turlari tozalandi, qoralama');
select throws_ok(
  $$ insert into public.assignments (lesson_id, title, allowed_extensions) values (tests.id('L3'), 'Exe', array['exe']) $$,
  'P0001', 'LMS:extension_not_allowed', 'platformada ruxsat etilmagan fayl turi rad etiladi');
select throws_ok(
  $$ insert into public.assignments (lesson_id, title, max_file_size_mb) values (tests.id('L3'), 'Katta', 500) $$,
  'P0001', 'LMS:file_size_limit_exceeded', 'fayl hajmi platforma limitidan oshmaydi');
select throws_ok(
  $$ insert into public.assignments (lesson_id, title, allow_text, allow_files) values (tests.id('L3'), 'Hech narsa', false, false) $$,
  '23514', null, 'kamida bitta javob turi bo''lishi shart');
select throws_ok($$ delete from public.assignments where id = tests.id('A1G') $$,
  '23503', null, 'ishlari bor topshiriqni o''chirib bo''lmaydi');
select lives_ok($$ delete from public.assignments where title = 'Yangi vazifa' $$, 'ishsiz topshiriq o''chiriladi');
select is((select count(*)::int from public.assignments where title = 'Yangi vazifa'), 0, '... va haqiqatan o''chdi');
reset role;

select tests.as_user('T_A2');
select is(jsonb_array_length(public.course_gradebook(tests.id('C1')) -> 'students'), 3, 'G2 o''qituvchisi: S3, S4, S5');
select is(jsonb_array_length(public.course_gradebook(tests.id('C1')) -> 'cells'), 0, 'G2 o''qituvchisi G1 baholarini ko''rmaydi');
select is((select count(*)::int from public.submission_inbox('all')), 0, 'G2 o''qituvchisining ro''yxati bo''sh');
select is((select count(*)::int from public.assignment_stats(tests.id('C1'))), 0, 'G2 o''qituvchisi G1 statistikasini ko''rmaydi');
reset role;

select tests.as_user('T_B1');
select throws_ok($$ insert into public.assignments (lesson_id, title) values (tests.id('L3'), 'Begona') $$,
  '42501', null, 'boshqa markaz o''qituvchisi topshiriq qo''sha olmaydi');
reset role;

select tests.as_user('ADM_A');
select is(jsonb_array_length(public.course_gradebook(tests.id('C1')) -> 'students'), 5, 'admin: kursdagi barcha o''quvchilar');
select is((select count(*)::int from public.submission_inbox('all')), 2, 'admin markazdagi barcha ishlarni ko''radi');
reset role;

select tests.as_user('ADM_B');
select is(public.course_gradebook(tests.id('C1')), '{"assignments": [], "students": [], "cells": []}'::jsonb,
  'boshqa markaz admini jurnalni ko''rmaydi');
select is((select count(*)::int from public.submission_inbox('all')), 0, 'boshqa markaz admini ishlarni ko''rmaydi');
reset role;

select tests.as_role('anon');
select throws_ok($$ select public.submission_inbox() $$, '42501', null, 'anon tekshirish ro''yxatini chaqira olmaydi');
select throws_ok($$ select public.course_gradebook(tests.id('C1')) $$, '42501', null, 'anon jurnalni chaqira olmaydi');
reset role;

-- ---------------------------------------------------------------------
-- Q. Hisobotlar, faollik va audit jurnali (5-bosqich)
-- ---------------------------------------------------------------------
-- Oldingi bo'limlar holatini hisobot sinovlari uchun tiklaymiz: C2 — qoralama,
-- Xiva markazi va uning admini — faol.
update public.courses set status = 'draft' where id = tests.id('C2');
update public.organizations set status = 'active' where id = tests.id('orgB');
update public.profiles set status = 'active' where id = tests.id('ADM_B');

create table tests.expect (k text primary key, v int);
grant select on tests.expect to public;
insert into tests.expect values
  ('g1_students', (select count(*) from public.group_members where group_id = tests.id('G1') and member_role = 'student')),
  ('c1_students', (select count(distinct gm.user_id) from public.group_members gm
                     join public.course_groups cg on cg.group_id = gm.group_id and cg.course_id = tests.id('C1')
                     join public.profiles p on p.id = gm.user_id and p.status <> 'archived'
                    where gm.member_role = 'student')),
  ('c1_lessons', (select count(*) from public.lessons where course_id = tests.id('C1') and is_published)),
  ('subs_orgA', (select count(*) from public.submissions where organization_id = tests.id('orgA'))),
  ('subs_orgB', (select count(*) from public.submissions where organization_id = tests.id('orgB'))),
  ('subs_T_A1', (select count(*) from public.submissions s
                   where s.student_id in (select user_id from public.group_members where group_id = tests.id('G1') and member_role = 'student')
                     and s.course_id in (select course_id from public.course_groups where group_id = tests.id('G1')))),
  ('orgs', (select count(*) from public.organizations)),
  ('audit_all', (select count(*) from public.audit_logs)),
  ('audit_orgA', (select count(*) from public.audit_logs where organization_id = tests.id('orgA')));

-- Q1. Guruh hisoboti
select tests.as_user('ADM_A');
select is(jsonb_array_length(public.group_report(tests.id('G1')) -> 'students'),
          (select v from tests.expect where k = 'g1_students'), 'admin: guruh hisobotida guruhning barcha o''quvchilari');
select is(public.group_report(tests.id('G1')) -> 'group' ->> 'name', 'Python-1', 'admin: guruh nomi');
select ok((public.group_report(tests.id('G1')) -> 'courses') @> jsonb_build_array(jsonb_build_object('id', tests.id('C1'))),
          'admin: guruh kurslari ichida nashr qilingan kurs bor');
select ok(not ((public.group_report(tests.id('G1')) -> 'courses') @> jsonb_build_array(jsonb_build_object('id', tests.id('C2')))),
          'qoralama kurs hisobotga kirmaydi');
select is((public.group_report(tests.id('G1'), tests.id('C2')) ->> 'lessons_total')::int, 0, 'qoralama kurs bo''yicha darslar hisoblanmaydi');
select is(public.group_report(tests.id('GB')), null, 'admin boshqa markaz guruhi hisobotini ko''rmaydi');
reset role;

select tests.as_user('T_A1');
select is(jsonb_array_length(public.group_report(tests.id('G1')) -> 'students'),
          (select v from tests.expect where k = 'g1_students'), 'o''qituvchi: o''z guruhi hisoboti');
select is(public.group_report(tests.id('G2')), null, 'o''qituvchi boshqa guruh hisobotini ko''rmaydi');
reset role;

select tests.as_user('S1');
select is(public.group_report(tests.id('G1')), null, 'o''quvchi guruh hisobotini ololmaydi');
select is(public.course_report(tests.id('C1')), null, 'o''quvchi kurs hisobotini ololmaydi');
select is(public.student_report(tests.id('S1')), null, 'o''quvchi o''quvchi kartasini ololmaydi');
select is(public.activity_report(current_date - 7, current_date), null, 'o''quvchi faollik statistikasini ololmaydi');
reset role;

-- Q2. Kurs hisoboti
select tests.as_user('ADM_A');
select is((public.course_report(tests.id('C1')) ->> 'students')::int,
          (select v from tests.expect where k = 'c1_students'), 'admin: kurs hisobotida kursning barcha o''quvchilari');
select is(jsonb_array_length(public.course_report(tests.id('C1')) -> 'lessons'),
          (select v from tests.expect where k = 'c1_lessons'), 'kurs hisobotida faqat nashr qilingan darslar');
select is(public.course_report(tests.id('CB')), null, 'admin boshqa markaz kursini ko''rmaydi');
reset role;

select tests.as_user('T_A1');
select is((public.course_report(tests.id('C1')) ->> 'students')::int,
          (select v from tests.expect where k = 'g1_students'), 'o''qituvchi: kurs hisobotida faqat o''z guruhi o''quvchilari');
reset role;

-- Q3. O'quvchi kartasi
select tests.as_user('ADM_A');
select is(public.student_report(tests.id('S1')) -> 'student' ->> 'id', tests.id('S1')::text, 'admin: o''quvchi kartasi');
select ok(jsonb_array_length(public.student_report(tests.id('S1')) -> 'courses') >= 1, 'o''quvchi kartasida kurslar bor');
select is(public.student_report(tests.id('SB1')), null, 'admin boshqa markaz o''quvchisi kartasini ko''rmaydi');
select is(public.student_report(tests.id('T_A1')), null, 'o''qituvchi profili o''quvchi kartasi sifatida ochilmaydi');
reset role;

select tests.as_user('T_A2');
select is(public.student_report(tests.id('S1')), null, 'boshqa guruh o''qituvchisi o''quvchi kartasini ko''rmaydi');
select ok(public.student_report(tests.id('S3')) is not null, 'o''qituvchi o''z guruhi o''quvchisi kartasini ko''radi');
reset role;

-- Q4. Faollik
select tests.as_user('ADM_A');
select is(jsonb_array_length(public.activity_report(current_date - 30, current_date + 1) -> 'days'), 32, 'faollik: har bir kun uchun qator');
select is((select sum((d ->> 'submissions')::int)::int
             from jsonb_array_elements(public.activity_report(current_date - 30, current_date + 1) -> 'days') d),
          (select v from tests.expect where k = 'subs_orgA'), 'admin: faollikda faqat o''z markazi ishlari');
select is(jsonb_array_length(public.activity_report(current_date - 1000, current_date) -> 'days'), 366, 'faollik oralig''i 366 kun bilan cheklanadi');
select ok((select bool_and(((current_date + 1) - (w ->> 'end')::date) % 7 = 0)
             from jsonb_array_elements(public.activity_report(current_date - 30, current_date + 1) -> 'weeks') w),
          'faollik: haftalik bo''laklar oxirgi kundan 7 kunlab');
select ok((select coalesce(max((w ->> 'active_students')::int), 0)
             from jsonb_array_elements(public.activity_report(current_date - 30, current_date + 1) -> 'weeks') w)
          <= (public.activity_report(current_date - 30, current_date + 1) ->> 'active_students_total')::int,
          'faollik: haftalik faol o''quvchilar jamidan oshmaydi');
select ok((select coalesce(sum((w ->> 'active_students')::int), 0)
             from jsonb_array_elements(public.activity_report(current_date - 30, current_date + 1) -> 'weeks') w)
          >= (public.activity_report(current_date - 30, current_date + 1) ->> 'active_students_total')::int,
          'faollik: har bir faol o''quvchi kamida bitta haftada');
reset role;

select tests.as_user('ADM_B');
select is((select sum((d ->> 'submissions')::int)::int
             from jsonb_array_elements(public.activity_report(current_date - 30, current_date + 1) -> 'days') d),
          (select v from tests.expect where k = 'subs_orgB'), 'boshqa markaz admini faqat o''z ishlarini ko''radi');
reset role;

select tests.as_user('T_A1');
select is((select sum((d ->> 'submissions')::int)::int
             from jsonb_array_elements(public.activity_report(current_date - 30, current_date + 1) -> 'days') d),
          (select v from tests.expect where k = 'subs_T_A1'), 'o''qituvchi: faollikda faqat o''z guruhi o''quvchilari');
reset role;

-- Q5. Platforma statistikasi
select tests.as_user('SA');
select is(jsonb_array_length(public.platform_stats(30) -> 'organizations'),
          (select v from tests.expect where k = 'orgs'), 'super admin: barcha markazlar statistikasi');
reset role;
select tests.as_user('ADM_A');
select is(public.platform_stats(30), null, 'admin platforma statistikasini ololmaydi');
reset role;

-- Q6. Audit jurnali
select tests.as_user('SA');
select is((public.audit_log_search() ->> 'total')::int, (select v from tests.expect where k = 'audit_all'), 'super admin: butun audit jurnali');
select ok((public.audit_log_search(p_category => 'grades') ->> 'total')::int > 0, 'baholar toifasida yozuvlar bor');
select ok((select bool_and(r ->> 'action' like 'grades.%')
             from jsonb_array_elements(public.audit_log_search(p_category => 'grades', p_limit => 1000) -> 'rows') r),
          'toifa filtri: faqat baholar');
select ok((public.audit_log_search(p_search => array['%Python-1%']) ->> 'total')::int > 0, 'qidiruv: obyekt nomi bo''yicha');
reset role;

select tests.as_user('ADM_A');
select is((public.audit_log_search() ->> 'total')::int, (select v from tests.expect where k = 'audit_orgA'), 'admin: faqat o''z markazi jurnali');
select is((public.audit_log_search(p_organization_id => tests.id('orgB')) ->> 'total')::int, 0, 'admin boshqa markaz jurnalini ko''rmaydi');
select is(jsonb_array_length(public.audit_log_search(p_limit => 2) -> 'rows'), 2, 'sahifalash: limit');
reset role;

select tests.as_user('T_A1');
select is((public.audit_log_search() ->> 'total')::int, 0, 'o''qituvchi audit jurnalini ko''rmaydi');
reset role;

select tests.as_role('anon');
select throws_ok($$ select public.group_report(tests.id('G1')) $$, '42501', null, 'anon guruh hisobotini chaqira olmaydi');
select throws_ok($$ select public.activity_report(current_date, current_date) $$, '42501', null, 'anon faollikni chaqira olmaydi');
select throws_ok($$ select public.audit_log_search() $$, '42501', null, 'anon audit jurnalini chaqira olmaydi');
reset role;

select * from finish();
rollback;
