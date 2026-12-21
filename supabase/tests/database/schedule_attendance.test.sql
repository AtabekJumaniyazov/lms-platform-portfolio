-- =====================================================================
-- LMS · 6-bosqich: xonalar, jadval, mashg'ulotlar va davomat (pgTAP)
-- Ishga tushirish: supabase test db
-- Sanalar bugungi kunga nisbatan (Toshkent vaqti): tests.d(n) = bugun + n kun.
-- Hammasi bitta tranzaksiyada, oxirida ROLLBACK.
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
    when 'SB1'   then '00000000-0000-4000-8000-0000000000b3'
    when 'G1'    then '10000000-0000-4000-8000-000000000001'
    when 'G2'    then '10000000-0000-4000-8000-000000000002'
    when 'G3'    then '10000000-0000-4000-8000-000000000004'
    when 'GB'    then '10000000-0000-4000-8000-000000000003'
    when 'R1'    then '40000000-0000-4000-8000-000000000001'
    when 'R2'    then '40000000-0000-4000-8000-000000000002'
    when 'R3'    then '40000000-0000-4000-8000-000000000003'
    when 'RB'    then '40000000-0000-4000-8000-000000000004'
  end)::uuid
$$;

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

-- Bugundan n kun keyingi sana va uning hafta kuni (ISO)
create function tests.d(p_offset integer) returns date language sql stable as $$
  select private.today() + p_offset
$$;
create function tests.dow(p_offset integer) returns smallint language sql stable as $$
  select extract(isodow from private.today() + p_offset)::smallint
$$;
-- Guruhning shu sanadagi (birinchi) mashg'uloti — RLS'siz
create function tests.session(p_group text, p_offset integer) returns uuid
language sql stable security definer set search_path = '' as $$
  select cs.id from public.class_sessions cs
   where cs.group_id = tests.id(p_group) and cs.session_date = private.today() + p_offset
   order by cs.starts_at limit 1
$$;
create function tests.slot_sessions(p_slot uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from public.class_sessions cs where cs.slot_id = p_slot
$$;
create function tests.session_row(p_id uuid) returns public.class_sessions
language sql stable security definer set search_path = '' as $$
  select * from public.class_sessions where id = p_id
$$;

create table tests.ids (k text primary key, v uuid);
grant select, insert on tests.ids to public;
create function tests.v(p_key text) returns uuid language sql stable as $$
  select v from tests.ids where k = p_key
$$;

-- ---------------------------------------------------------------------
-- Test ma'lumotlari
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
  (tests.id('SB1'),   'xv.bek@lms.local',      jsonb_build_object('lms_role','student','organization_id',tests.id('orgB'),'full_name','Bek Jo''rayev','must_change_password',false));

insert into public.groups (id, organization_id, name) values
  (tests.id('G1'), tests.id('orgA'), 'Python-1'),
  (tests.id('G2'), tests.id('orgA'), 'Python-2'),
  (tests.id('G3'), tests.id('orgA'), 'Olimpiada'),
  (tests.id('GB'), tests.id('orgB'), 'Web-1');
insert into public.group_members (group_id, user_id) values
  (tests.id('G1'), tests.id('T_A1')), (tests.id('G1'), tests.id('S1')), (tests.id('G1'), tests.id('S2')),
  (tests.id('G2'), tests.id('T_A2')), (tests.id('G2'), tests.id('S3')),
  (tests.id('G3'), tests.id('T_A1')),
  (tests.id('GB'), tests.id('T_B1')), (tests.id('GB'), tests.id('SB1'));

-- ---------------------------------------------------------------------
-- 1. Xonalar
-- ---------------------------------------------------------------------
select tests.as_user('ADM_A');
select lives_ok($$
  insert into public.rooms (id, organization_id, name, capacity) values
    (tests.id('R1'), tests.id('orgA'), '101-xona', 16),
    (tests.id('R2'), tests.id('orgA'), '102-xona', null),
    (tests.id('R3'), tests.id('orgA'), 'Zal', 40)
$$, 'admin o''z markaziga xona qo''shadi');
select throws_ok($$ insert into public.rooms (organization_id, name) values (tests.id('orgA'), ' 101-XONA ') $$,
  '23505', null, 'xona nomi markaz ichida takrorlanmaydi (katta-kichik harf farqsiz)');
select throws_ok($$ insert into public.rooms (organization_id, name) values (tests.id('orgB'), 'Begona') $$,
  '42501', null, 'admin boshqa markazga xona qo''sha olmaydi');
select is((select created_by from public.rooms where id = tests.id('R1')), tests.id('ADM_A'), 'created_by trigger orqali');
reset role;

select tests.as_user('ADM_B');
select lives_ok($$ insert into public.rooms (id, organization_id, name) values (tests.id('RB'), tests.id('orgB'), '101-xona') $$,
  'boshqa markazda shu nomli xona bo''lishi mumkin');
select is((select count(*)::int from public.rooms), 1, 'admin B faqat o''z xonasini ko''radi');
reset role;

select tests.as_user('T_A1');
select throws_ok($$ insert into public.rooms (organization_id, name) values (tests.id('orgA'), 'O''qituvchi xonasi') $$,
  '42501', null, 'o''qituvchi xona qo''sha olmaydi');
select is((select count(*)::int from public.rooms), 3, 'o''qituvchi markaz xonalarini ko''radi');
with u as (update public.rooms set name = 'X' where id = tests.id('R3') returning 1)
select is((select count(*)::int from u), 0, 'o''qituvchi xonani o''zgartira olmaydi');
reset role;

select tests.as_user('S1');
select is((select count(*)::int from public.rooms), 3, 'o''quvchi markaz xonalarini ko''radi (jadval uchun)');
reset role;

select tests.as_user('T_B1');
select is((select count(*)::int from public.rooms where organization_id = tests.id('orgA')), 0, 'boshqa markaz xonalari ko''rinmaydi');
reset role;

-- ---------------------------------------------------------------------
-- 2. Haftalik jadval va to'qnashuv
-- ---------------------------------------------------------------------
select tests.as_user('ADM_A');
insert into tests.ids values ('SL1', public.save_schedule_slot(
  null, tests.id('G1'), tests.dow(1), '14:00', '15:30', tests.id('R1'), tests.d(0), null));
select isnt(tests.v('SL1'), null, 'admin haftalik slot yaratadi');
select is(tests.slot_sessions(tests.v('SL1')), 12::bigint, '12 hafta uchun mashg''ulotlar yaratildi');
select is((select session_date from public.class_sessions where slot_id = tests.v('SL1') order by session_date limit 1),
  tests.d(1), 'birinchi mashg''ulot — shu hafta kuniga to''g''ri keladigan eng yaqin sana');

select throws_ok($$ select public.save_schedule_slot(null, tests.id('G2'), tests.dow(1), '15:00', '16:00', tests.id('R1'), tests.d(0), null) $$,
  'P0001', 'LMS:schedule_conflict', 'bir xonada bir vaqtda ikki mashg''ulot bo''lmaydi');
select throws_ok($$ select public.save_schedule_slot(null, tests.id('G3'), tests.dow(1), '15:00', '16:00', tests.id('R2'), tests.d(0), null) $$,
  'P0001', 'LMS:schedule_conflict', 'bitta o''qituvchi bir vaqtda ikki guruhda dars bera olmaydi');
select throws_ok($$ select public.save_schedule_slot(null, tests.id('G1'), tests.dow(1), '15:00', '16:00', tests.id('R2'), tests.d(0), null) $$,
  'P0001', 'LMS:schedule_conflict', 'guruhning o''zida ham vaqt kesishmasligi kerak');
insert into tests.ids values ('SL3', public.save_schedule_slot(
  null, tests.id('G3'), tests.dow(1), '15:30', '16:30', tests.id('R1'), tests.d(0), null));
select isnt(tests.v('SL3'), null, 'chegaradosh vaqt (15:30 da tugaydi — 15:30 da boshlanadi) to''qnashuv emas');
select throws_ok($$ select public.save_schedule_slot(null, tests.id('G2'), tests.dow(1), '14:00', '15:00', tests.id('R1'), tests.d(200), null) $$,
  'P0001', 'LMS:schedule_conflict', 'muddatsiz slot kelajakdagi slot bilan ham to''qnashadi');
select throws_ok($$ select public.save_schedule_slot(null, tests.id('G2'), tests.dow(1), '15:00', '14:00', null, tests.d(0), null) $$,
  'P0001', 'LMS:invalid_input', 'tugash vaqti boshlanishdan keyin bo''lishi shart');
select throws_ok($$ select public.save_schedule_slot(null, tests.id('G2'), tests.dow(1), '09:00', '10:00', tests.id('RB'), tests.d(0), null) $$,
  'P0001', 'LMS:not_found', 'boshqa markaz xonasini biriktirib bo''lmaydi');

-- SL1 ga tugash sanasi: endi kelajakdagi slot bilan to'qnashmaydi
select lives_ok($$ select public.save_schedule_slot(tests.v('SL1'), tests.id('G1'), tests.dow(1), '14:00', '15:30', tests.id('R1'), tests.d(0), tests.d(30)) $$,
  'slotga tugash sanasi qo''yiladi');
select is(tests.slot_sessions(tests.v('SL1')), 5::bigint, 'tugash sanasidan keyingi tegilmagan mashg''ulotlar o''chirildi');
insert into tests.ids values ('SL4', public.save_schedule_slot(
  null, tests.id('G2'), tests.dow(1), '14:00', '15:00', tests.id('R1'), tests.d(200), null));
select isnt(tests.v('SL4'), null, 'amal qilish oraliqlari kesishmasa — to''qnashuv yo''q');
select is(tests.slot_sessions(tests.v('SL4')), 0::bigint, 'uzoq kelajakdagi slot hozircha mashg''ulot yaratmaydi');
reset role;

-- Bo'lingan sinf: bir xil class_label — bitta o'qituvchi bir vaqtda ikki xonada
select ok(private.groups_share_teacher(tests.id('G1'), tests.id('G3')), 'umumiy o''qituvchi — to''qnashuv');
update public.groups set class_label = '11-A' where id in (tests.id('G1'), tests.id('G3'));
select ok(not private.groups_share_teacher(tests.id('G1'), tests.id('G3')), 'bitta sinfning ikki yarmi — o''qituvchi to''qnashuvi emas');
select ok(private.groups_share_teacher(tests.id('G1'), tests.id('G1')), 'guruh o''zi bilan baribir to''qnashadi');
update public.groups set class_label = '11-B' where id = tests.id('G3');
select ok(private.groups_share_teacher(tests.id('G1'), tests.id('G3')), 'boshqa sinf — yana to''qnashuv');
update public.groups set class_label = null where id in (tests.id('G1'), tests.id('G3'));

select is(private.find_slot_conflict(tests.id('orgA'), tests.id('G2'), tests.dow(1), '15:00', '16:00', tests.id('R1'), tests.d(0), null, null) ->> 'group',
  'Python-1', 'to''qnashuv tafsilotida boshqa guruh nomi');
select is(private.find_slot_conflict(tests.id('orgA'), tests.id('G2'), tests.dow(1), '15:00', '16:00', tests.id('R1'), tests.d(0), null, null) ->> 'kind',
  'room', 'to''qnashuv turi: xona');
select is((select count(*)::int from public.audit_logs where action = 'schedule_slots.insert'), 3, 'slot yaratilishi auditga yozildi');
select is((select count(*)::int from public.audit_logs where action = 'schedule_slots.update'), 1, 'slot o''zgarishi auditga yozildi');

select tests.as_user('T_A1');
select throws_ok($$ select public.save_schedule_slot(null, tests.id('G1'), tests.dow(3), '09:00', '10:00', null, tests.d(0), null) $$,
  'P0001', 'LMS:not_found', 'o''qituvchi jadval tuza olmaydi');
select throws_ok($$ select public.delete_schedule_slot(tests.v('SL1')) $$,
  'P0001', 'LMS:not_found', 'o''qituvchi slotni o''chira olmaydi');
reset role;

select tests.as_user('ADM_B');
select throws_ok($$ select public.save_schedule_slot(null, tests.id('G1'), tests.dow(3), '09:00', '10:00', null, tests.d(0), null) $$,
  'P0001', 'LMS:not_found', 'boshqa markaz admini guruhga jadval tuza olmaydi');
reset role;

-- ---------------------------------------------------------------------
-- 3. O'tgan sanadan boshlangan jadval va davomat
-- ---------------------------------------------------------------------
select tests.as_user('ADM_A');
insert into tests.ids values ('SLP', public.save_schedule_slot(
  null, tests.id('G2'), tests.dow(-2), '10:00', '11:00', tests.id('R2'), tests.d(-9), null));
select is(tests.slot_sessions(tests.v('SLP')), 14::bigint, 'o''tgan sanadan boshlangan jadval: o''tgan va kelajak mashg''ulotlari');
reset role;

select tests.as_user('T_A2');
select is(public.save_attendance(tests.session('G2', -2),
  jsonb_build_array(jsonb_build_object('student_id', tests.id('S3'), 'status', 'present'))) ->> 'saved',
  '1', 'o''qituvchi o''z guruhida davomat belgilaydi');
select is(public.save_attendance(tests.session('G2', -2),
  jsonb_build_array(jsonb_build_object('student_id', tests.id('S3'), 'status', 'present'))) ->> 'saved',
  '0', 'o''zgarmagan belgi qayta yozilmaydi');
select throws_ok($$ select public.save_attendance(tests.session('G2', -9), '[{"student_id":"00000000-0000-4000-8000-0000000000a6","status":"present"}]') $$,
  'P0001', 'LMS:attendance_locked', 'o''qituvchi muddati o''tgan davomatni o''zgartira olmaydi');
select throws_ok($$ select public.save_attendance(tests.session('G2', 5), '[{"student_id":"00000000-0000-4000-8000-0000000000a6","status":"present"}]') $$,
  'P0001', 'LMS:session_in_future', 'kelajakdagi mashg''ulotga davomat qo''yilmaydi');
select throws_ok($$ select public.save_attendance(tests.session('G2', -2), '[{"student_id":"00000000-0000-4000-8000-0000000000a4","status":"present"}]') $$,
  'P0001', 'LMS:not_a_group_student', 'guruhga a''zo bo''lmagan o''quvchiga belgi qo''yilmaydi');
select throws_ok($$ select public.save_attendance(tests.session('G2', -2), '[{"student_id":"00000000-0000-4000-8000-0000000000a6","status":"keldi"}]') $$,
  'P0001', 'LMS:invalid_input', 'noma''lum holat rad etiladi');
select throws_ok($$ select public.save_attendance(tests.session('G2', -2), '{"student_id":"x"}') $$,
  'P0001', 'LMS:invalid_input', 'belgilar massiv bo''lishi shart');
select lives_ok($$ select public.save_attendance(tests.session('G2', -2), '[]', '  Funksiyalar  ') $$,
  'mavzu saqlanadi');
select is((tests.session_row(tests.session('G2', -2))).topic, 'Funksiyalar', 'mavzu bo''sh joylarsiz saqlandi');
reset role;

select is((select count(*)::int from public.audit_logs where action = 'attendance.late_edit'), 1,
  'o''tgan kun davomatini kiritish auditga yozildi');
select is((select details -> 'changes' -> 0 ->> 'student' from public.audit_logs where action = 'attendance.late_edit'),
  'Olim Qodirov', 'auditda o''quvchi ismi');

select tests.as_user('ADM_A');
select is(public.save_attendance(tests.session('G2', -9),
  jsonb_build_array(jsonb_build_object('student_id', tests.id('S3'), 'status', 'absent', 'note', 'kasal'))) ->> 'saved',
  '1', 'admin muddati o''tgan davomatni ham kiritadi');
reset role;

select tests.as_user('T_A1');
select throws_ok($$ select public.save_attendance(tests.session('G2', -2), '[]') $$,
  'P0001', 'LMS:not_found', 'boshqa guruh o''qituvchisi davomat qo''ya olmaydi');
reset role;

select tests.as_user('S3');
select throws_ok($$ select public.save_attendance(tests.session('G2', -2), '[]') $$,
  'P0001', 'LMS:not_found', 'o''quvchi davomat qo''ya olmaydi');
reset role;

-- Bloklangan foydalanuvchi uchun rol NULL — ruxsat sifatida talqin qilinmasligi kerak
update public.profiles set status = 'blocked' where id = tests.id('T_A2');
select tests.as_user('T_A2');
select throws_ok($$ select public.save_attendance(tests.session('G2', -2), '[]') $$,
  'P0001', 'LMS:not_found', 'bloklangan o''qituvchi davomat qo''ya olmaydi');
reset role;
update public.profiles set status = 'blocked' where id = tests.id('ADM_A');
select tests.as_user('ADM_A');
select throws_ok($$ select public.cancel_class_session(tests.session('G2', 5), null) $$,
  'P0001', 'LMS:not_found', 'bloklangan admin mashg''ulotni bekor qila olmaydi');
select throws_ok($$ select public.cancel_day(tests.d(3), null) $$,
  '42501', null, 'bloklangan admin dam olish kunini belgilay olmaydi');
reset role;
update public.profiles set status = 'active' where id in (tests.id('T_A2'), tests.id('ADM_A'));

-- Sozlama: o'zgartirish muddati
select tests.as_user('T_A1');
with u as (update public.app_settings set attendance_edit_days = 30 where id returning 1)
select is((select count(*)::int from u), 0,
  'o''qituvchi sozlamani o''zgartira olmaydi');
reset role;
select tests.as_user('SA');
with u as (update public.app_settings set attendance_edit_days = 10 where id returning 1)
select is((select count(*)::int from u), 1,
  'super admin davomat muddatini o''zgartiradi');
reset role;
select tests.as_user('T_A2');
select is(public.save_attendance(tests.session('G2', -9),
  jsonb_build_array(jsonb_build_object('student_id', tests.id('S3'), 'status', 'late'))) ->> 'saved',
  '1', 'muddat uzaytirilgach o''qituvchi o''zgartira oladi');
reset role;

-- ---------------------------------------------------------------------
-- 4. Jadvalni o'zgartirish, bekor qilish, ko'chirish
-- ---------------------------------------------------------------------
select tests.as_user('ADM_A');
select lives_ok($$ select public.save_schedule_slot(tests.v('SLP'), tests.id('G2'), tests.dow(-2), '12:00', '13:00', tests.id('R2'), tests.d(-9), null) $$,
  'slot vaqti o''zgartiriladi');
select is((tests.session_row(tests.session('G2', -2))).starts_at, '10:00'::time, 'davomat belgilangan mashg''ulot eski vaqtda qoladi');
select is((tests.session_row(tests.session('G2', 5))).starts_at, '12:00'::time, 'tegilmagan mashg''ulot yangi vaqtga o''tdi');
select is(tests.slot_sessions(tests.v('SLP')), 14::bigint, 'mashg''ulotlar soni o''zgarmadi');

select throws_ok($$ select public.cancel_class_session(tests.session('G2', -2), 'test') $$,
  'P0001', 'LMS:session_has_attendance', 'davomat belgilangan mashg''ulot bekor qilinmaydi');
select lives_ok($$ select public.cancel_class_session(tests.session('G2', 12), '  O''qituvchi kasal  ') $$,
  'kelajakdagi mashg''ulot bekor qilinadi');
select is((tests.session_row(tests.session('G2', 12))).status, 'cancelled'::public.session_status, 'holat: bekor qilingan');
select is((tests.session_row(tests.session('G2', 12))).cancel_reason, 'O''qituvchi kasal', 'sabab saqlandi');
select lives_ok($$ select public.save_schedule_slot(tests.v('SLP'), tests.id('G2'), tests.dow(-2), '10:00', '11:00', tests.id('R2'), tests.d(-9), null) $$,
  'slot yana o''zgartiriladi');
select is((tests.session_row(tests.session('G2', 12))).status, 'cancelled'::public.session_status,
  'bekor qilingan mashg''ulot jadval o''zgarganda qayta paydo bo''lmaydi');
select is(tests.slot_sessions(tests.v('SLP')), 14::bigint, 'takroriy mashg''ulot yaratilmadi');
select lives_ok($$ select public.restore_class_session(tests.session('G2', 12)) $$, 'bekor qilingan mashg''ulot tiklanadi');
select is((tests.session_row(tests.session('G2', 12))).cancel_reason, null, 'tiklanganda sabab tozalanadi');

-- Ko'chirish: G1 mashg'uloti bor kunga, o'sha xonaga — to'qnashuv
insert into tests.ids values ('MV', tests.session('G2', 19));
select throws_ok($$ select public.update_class_session(tests.v('MV'), tests.d(22), '14:00', '15:00', tests.id('R1')) $$,
  'P0001', 'LMS:schedule_conflict', 'ko''chirishda xona to''qnashuvi tekshiriladi');
select lives_ok($$ select public.update_class_session(tests.v('MV'), tests.d(22), '16:30', '17:30', tests.id('R1')) $$,
  'bo''sh vaqtga ko''chiriladi');
select is((tests.session_row(tests.v('MV'))).session_date, tests.d(22), 'yangi sana');
select ok((tests.session_row(tests.v('MV'))).is_modified, 'ko''chirilgan deb belgilandi');
select lives_ok($$ select public.save_schedule_slot(tests.v('SLP'), tests.id('G2'), tests.dow(-2), '10:00', '11:00', tests.id('R2'), tests.d(-9), null) $$,
  'slot qayta saqlanadi');
select is((tests.session_row(tests.v('MV'))).session_date, tests.d(22), 'ko''chirilgan mashg''ulot jadval saqlanganda o''chmaydi');
select is(tests.session('G2', 19), null, 'asl sanada yangi mashg''ulot yaratilmadi');
select throws_ok($$ select public.update_class_session(tests.session('G2', -2), tests.d(-1), '10:00', '11:00', null) $$,
  'P0001', 'LMS:session_has_attendance', 'davomati bor mashg''ulot boshqa kunga ko''chirilmaydi');

-- Qo'shimcha mashg'ulot
insert into tests.ids values ('EX1', public.add_class_session(tests.id('G1'), tests.d(2), '09:00', '10:00', tests.id('R1')));
select isnt(tests.v('EX1'), null, 'qo''shimcha mashg''ulot qo''shiladi');
select ok((tests.session_row(tests.v('EX1'))).is_extra, 'qo''shimcha deb belgilandi');
select throws_ok($$ select public.add_class_session(tests.id('G2'), tests.d(2), '09:30', '10:30', tests.id('R1')) $$,
  'P0001', 'LMS:schedule_conflict', 'qo''shimcha mashg''ulot ham to''qnashuvga tekshiriladi');
select throws_ok($$ select public.delete_class_session(tests.session('G1', 1)) $$,
  'P0001', 'LMS:invalid_input', 'jadvaldagi mashg''ulot o''chirilmaydi (faqat bekor qilinadi)');
select lives_ok($$ select public.delete_class_session(tests.v('EX1')) $$, 'qo''shimcha mashg''ulot o''chiriladi');
reset role;

select tests.as_user('T_A1');
select throws_ok($$ select public.add_class_session(tests.id('G1'), tests.d(2), '09:00', '10:00', null) $$,
  'P0001', 'LMS:not_found', 'o''qituvchi mashg''ulot qo''sha olmaydi');
select throws_ok($$ select public.cancel_class_session(tests.session('G1', 1), null) $$,
  'P0001', 'LMS:not_found', 'o''qituvchi mashg''ulotni bekor qila olmaydi');
select throws_ok($$ select public.cancel_day(tests.d(1), null) $$,
  '42501', null, 'o''qituvchi dam olish kunini belgilay olmaydi');
reset role;

-- Dam olish kuni
select tests.as_user('ADM_B');
select is(public.cancel_day(tests.d(1), 'Bayram') ->> 'cancelled', '0', 'boshqa markaz admini A markaz mashg''ulotlariga ta''sir qilmaydi');
reset role;
select tests.as_user('ADM_A');
select is(public.cancel_day(tests.d(1), 'Bayram'), '{"cancelled": 2, "skipped": 0}'::jsonb,
  'dam olish kuni: shu kundagi barcha mashg''ulotlar bekor qilindi');
select is((tests.session_row(tests.session('G3', 1))).cancel_reason, 'Bayram', 'sabab har bir mashg''ulotga yozildi');
reset role;

-- ---------------------------------------------------------------------
-- 5. Mashg'ulotlarni yaratish (ensure_sessions) va RLS
-- ---------------------------------------------------------------------
select tests.as_user('S1');
select lives_ok($$ select public.ensure_sessions(tests.d(85), tests.d(120)) $$, 'o''quvchi o''z jadvalini yaratadi');
select is(tests.slot_sessions(tests.v('SLP')), 14::bigint, 'boshqa guruh jadvali o''quvchi tomonidan yaratilmaydi');
select is((select count(*)::int from public.class_sessions where group_id <> tests.id('G1')), 0,
  'o''quvchi faqat o''z guruhi mashg''ulotlarini ko''radi');
select throws_ok($$ select public.ensure_sessions(tests.d(0), tests.d(100)) $$,
  'P0001', 'LMS:invalid_input', 'oraliq 92 kundan oshmaydi');
reset role;

select tests.as_user('S3');
select lives_ok($$ select public.ensure_sessions(tests.d(85), tests.d(120)) $$, 'G2 o''quvchisi jadvalni yaratadi');
select is(tests.slot_sessions(tests.v('SLP')), 19::bigint, 'oraliqdagi 5 ta yangi mashg''ulot');
select lives_ok($$ select public.ensure_sessions(tests.d(85), tests.d(120)) $$, 'takroriy chaqiruv xavfsiz');
select is(tests.slot_sessions(tests.v('SLP')), 19::bigint, 'takrorlanmaydi');
select is((select count(*)::int from public.attendance), 2, 'o''quvchi o''z davomatini ko''radi');
reset role;

select tests.as_user('S1');
select is((select count(*)::int from public.attendance), 0, 'o''quvchi boshqalar davomatini ko''rmaydi');
reset role;
select tests.as_user('T_A2');
select is((select count(*)::int from public.attendance), 2, 'o''qituvchi o''z guruhi davomatini ko''radi');
select throws_ok($$ insert into public.attendance (session_id, student_id, organization_id, group_id, status)
                   values (tests.session('G2', -2), tests.id('S3'), tests.id('orgA'), tests.id('G2'), 'present') $$,
  '42501', null, 'davomat jadvaliga to''g''ridan-to''g''ri yozib bo''lmaydi');
reset role;
select tests.as_user('T_A1');
select is((select count(*)::int from public.attendance), 0, 'boshqa guruh o''qituvchisi davomatni ko''rmaydi');
reset role;
select tests.as_user('ADM_B');
select is((select count(*)::int from public.attendance), 0, 'boshqa markaz admini davomatni ko''rmaydi');
select is((select count(*)::int from public.class_sessions), 0, 'boshqa markaz admini mashg''ulotlarni ko''rmaydi');
reset role;
select tests.as_user('ADM_A');
select throws_ok($$ update public.class_sessions set topic = 'x' where id = tests.session('G2', 5) $$,
  '42501', null, 'mashg''ulotni faqat RPC orqali o''zgartirish mumkin');
reset role;

-- ---------------------------------------------------------------------
-- 6. Hisobotlar
-- ---------------------------------------------------------------------
select tests.as_user('T_A2');
select is(jsonb_array_length(public.group_attendance(tests.id('G2'), tests.d(-14), tests.d(14)) -> 'sessions'), 4,
  'jurnal: oraliqdagi mashg''ulotlar (ko''chirilgani oraliqdan chiqdi)');
select is(jsonb_array_length(public.group_attendance(tests.id('G2'), tests.d(-14), tests.d(14)) -> 'marks'), 2, 'jurnal: belgilar');
select is(public.group_attendance(tests.id('G2'), tests.d(-14), tests.d(200)), null, 'jurnal oralig''i 92 kundan oshmaydi');
select is(public.session_detail(tests.session('G2', -2)) -> 'students' -> 0 ->> 'mark', 'present', 'mashg''ulot sahifasi: o''quvchi belgisi');
select is(public.session_detail(tests.session('G2', -2)) ->> 'topic', 'Funksiyalar', 'mashg''ulot sahifasi: mavzu');
reset role;

select tests.as_user('T_A1');
select is(public.group_attendance(tests.id('G2'), tests.d(-14), tests.d(14)), null, 'boshqa guruh jurnali ko''rinmaydi');
select is(public.session_detail(tests.session('G2', -2)), null, 'boshqa guruh mashg''uloti ko''rinmaydi');
reset role;

select tests.as_user('S3');
select is(public.group_attendance(tests.id('G2'), tests.d(-14), tests.d(14)), null, 'o''quvchi guruh jurnalini ko''rmaydi');
select is(public.session_detail(tests.session('G2', -2)), null, 'o''quvchi mashg''ulot sahifasini ko''rmaydi');
select is(jsonb_array_length(public.student_attendance(tests.id('S3'), tests.d(-14), tests.d(14)) -> 'sessions'), 4,
  'o''quvchi o''z davomatini ko''radi');
select is((select count(*)::int from jsonb_array_elements(public.schedule_sessions(tests.d(-10), tests.d(10))) e
            where e ->> 'my_status' is not null), 2, 'jadvalda o''quvchining o''z belgilari');
reset role;

select tests.as_user('S1');
select is(public.student_attendance(tests.id('S3'), tests.d(-14), tests.d(14)), null, 'o''quvchi boshqaning davomatini ko''rmaydi');
select is((select count(*)::int from jsonb_array_elements(public.schedule_sessions(tests.d(0), tests.d(30))) e
            where e ->> 'group_name' <> 'Python-1'), 0, 'jadvalda faqat o''z guruhi');
reset role;

select tests.as_user('ADM_A');
select is((select s ->> 'att_present' from jsonb_array_elements(public.group_report(tests.id('G2')) -> 'students') s
            where s ->> 'id' = tests.id('S3')::text), '1', 'guruh hisobotida davomat: keldi');
select is((select s ->> 'att_late' from jsonb_array_elements(public.group_report(tests.id('G2')) -> 'students') s
            where s ->> 'id' = tests.id('S3')::text), '1', 'guruh hisobotida davomat: kechikdi');
select is(public.student_report(tests.id('S3')) -> 'attendance' -> 0 ->> 'present', '1', 'o''quvchi kartasida davomat');
select ok((public.attendance_overview(30) ->> 'present')::int >= 1, 'bosh sahifa: davomat statistikasi');
select ok((public.audit_log_search(p_category => 'schedule') ->> 'total')::int >= 8, 'audit: jadval toifasi');
select is((select r ->> 'target_label' from jsonb_array_elements(public.audit_log_search(p_category => 'schedule') -> 'rows') r
            where r ->> 'action' = 'class_sessions.cancel_day'), (select to_char(tests.d(1), 'DD.MM.YYYY')),
  'audit: dam olish kuni sanasi bilan');
reset role;

-- ---------------------------------------------------------------------
-- 7. Xonani o'chirish
-- ---------------------------------------------------------------------
select tests.as_user('ADM_A');
select throws_ok($$ delete from public.rooms where id = tests.id('R1') $$,
  'P0001', 'LMS:room_in_use', 'kelajakdagi mashg''ulotlardagi xona o''chirilmaydi');
select lives_ok($$ delete from public.rooms where id = tests.id('R3') $$, 'ishlatilmagan xona o''chiriladi');
select is((select count(*)::int from public.audit_logs where action like 'rooms.%'), 4,
  'admin o''z markazi xonalari auditini ko''radi (3 ta qo''shish + 1 ta o''chirish)');
reset role;
select is((select count(*)::int from public.audit_logs where action = 'rooms.delete'), 1, 'xona o''chirilishi auditga yozildi');

-- ---------------------------------------------------------------------
-- 8. anon hech narsaga kira olmaydi
-- ---------------------------------------------------------------------
select tests.as_role('anon');
select throws_ok($$ select count(*) from public.rooms $$, '42501', null, 'anon xonalarni o''qiy olmaydi');
select throws_ok($$ select count(*) from public.attendance $$, '42501', null, 'anon davomatni o''qiy olmaydi');
select throws_ok($$ select public.save_attendance(tests.id('G1'), '[]') $$, '42501', null, 'anon davomat qo''ya olmaydi');
select throws_ok($$ select public.schedule_sessions(current_date, current_date) $$, '42501', null, 'anon jadvalni o''qiy olmaydi');
select throws_ok($$ select public.ensure_sessions(current_date, current_date) $$, '42501', null, 'anon mashg''ulot yarata olmaydi');
reset role;

select * from finish();
rollback;
