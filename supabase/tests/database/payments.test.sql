-- =====================================================================
-- LMS · 7-bosqich: oylik to'lovlar (pgTAP)
-- Oylar bugungi kunga nisbatan: tests.m(0) — joriy oy, tests.m(-1) — o'tgan oy.
-- Hammasi bitta tranzaksiyada, oxirida ROLLBACK.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create schema tests;
grant usage on schema tests to public;

create function tests.id(p_name text) returns uuid language sql immutable as $$
  select (case p_name
    when 'orgA'  then 'a0000000-0000-4000-8000-000000000001'
    when 'orgB'  then 'b0000000-0000-4000-8000-000000000002'
    when 'ADM_A' then '00000000-0000-4000-8000-0000000000a1'
    when 'ADM_B' then '00000000-0000-4000-8000-0000000000b1'
    when 'T_A1'  then '00000000-0000-4000-8000-0000000000a2'
    when 'S1'    then '00000000-0000-4000-8000-0000000000a4'
    when 'S2'    then '00000000-0000-4000-8000-0000000000a5'
    when 'S3'    then '00000000-0000-4000-8000-0000000000a6'
    when 'SB1'   then '00000000-0000-4000-8000-0000000000b3'
    when 'G1'    then '10000000-0000-4000-8000-000000000001'
    when 'G2'    then '10000000-0000-4000-8000-000000000002'
    when 'GB'    then '10000000-0000-4000-8000-000000000003'
  end)::uuid
$$;
create function tests.as_user(p_name text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', tests.id(p_name), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function tests.m(p_offset integer) returns date language sql stable as $$
  select (date_trunc('month', private.today()) + make_interval(months => p_offset))::date
$$;
create function tests.m_end(p_offset integer) returns date language sql stable as $$
  select (tests.m(p_offset) + interval '1 month' - interval '1 day')::date
$$;
create table tests.ids (k text primary key, v uuid);
grant select, insert on tests.ids to public;
create function tests.v(p_key text) returns uuid language sql stable as $$ select v from tests.ids where k = p_key $$;

-- Hisob (RLS'siz)
create function tests.charge(p_group text, p_student text, p_offset integer) returns bigint
language sql stable security definer set search_path = '' as $$
  select c.amount from private.tuition_charges(
    tests.id('orgA'), tests.m(p_offset), tests.m(p_offset), tests.id(p_group), tests.id(p_student)) c
$$;
create function tests.row_of(p_data jsonb, p_student text, p_group text) returns jsonb language sql immutable as $$
  select r from jsonb_array_elements(p_data -> 'rows') r
   where r ->> 'student_id' = tests.id(p_student)::text and r ->> 'group_id' = tests.id(p_group)::text
$$;

-- ---------------------------------------------------------------------
-- Ma'lumotlar
-- ---------------------------------------------------------------------
insert into public.organizations (id, name, code) values
  (tests.id('orgA'), 'Nukus markazi', 'nukus'), (tests.id('orgB'), 'Xiva markazi', 'xiva');
insert into auth.users (id, email, raw_app_meta_data) values
  (tests.id('ADM_A'), 'nk.admin@lms.local', jsonb_build_object('lms_role','admin','organization_id',tests.id('orgA'),'full_name','Nukus admini','must_change_password',false)),
  (tests.id('ADM_B'), 'xv.admin@lms.local', jsonb_build_object('lms_role','admin','organization_id',tests.id('orgB'),'full_name','Xiva admini','must_change_password',false)),
  (tests.id('T_A1'),  'nk.t1@lms.local',    jsonb_build_object('lms_role','teacher','organization_id',tests.id('orgA'),'full_name','Aziza Karimova','must_change_password',false)),
  (tests.id('S1'),    'nk.ali@lms.local',   jsonb_build_object('lms_role','student','organization_id',tests.id('orgA'),'full_name','Ali Valiyev','must_change_password',false)),
  (tests.id('S2'),    'nk.vali@lms.local',  jsonb_build_object('lms_role','student','organization_id',tests.id('orgA'),'full_name','Vali Aliyev','must_change_password',false)),
  (tests.id('S3'),    'nk.olim@lms.local',  jsonb_build_object('lms_role','student','organization_id',tests.id('orgA'),'full_name','Olim Qodirov','must_change_password',false)),
  (tests.id('SB1'),   'xv.bek@lms.local',   jsonb_build_object('lms_role','student','organization_id',tests.id('orgB'),'full_name','Bek Jo''rayev','must_change_password',false));
insert into public.groups (id, organization_id, name) values
  (tests.id('G1'), tests.id('orgA'), 'Python-1'), (tests.id('G2'), tests.id('orgA'), 'Python-2'),
  (tests.id('GB'), tests.id('orgB'), 'Web-1');
insert into public.group_members (group_id, user_id) values
  (tests.id('G1'), tests.id('T_A1')), (tests.id('G1'), tests.id('S1')), (tests.id('G1'), tests.id('S2')),
  (tests.id('G2'), tests.id('S3')), (tests.id('GB'), tests.id('SB1'));

select is((select count(*)::int from public.group_member_periods where ended_on is null), 4,
  'o''quvchi guruhga qo''shilganda a''zolik davri ochiladi (o''qituvchi uchun emas)');
select is((select started_on from public.group_member_periods where student_id = tests.id('S1')), private.today(),
  'davr bugundan boshlanadi');

-- Tarix: S1 — o'tgan oy boshidan, S2 — o'tgan oyning 16-kunidan, S3 — o'tgan oyning 12-kunidan
update public.group_member_periods set started_on = tests.m(-1) where student_id = tests.id('S1');
update public.group_member_periods set started_on = tests.m(-1) + 15 where student_id = tests.id('S2');
update public.group_member_periods set started_on = tests.m(-1) + 11 where student_id = tests.id('S3');
-- O'tgan oy narxi (to'g'ridan-to'g'ri: RPC o'tgan oyga narx qo'ymaydi)
insert into public.group_fees (group_id, organization_id, effective_month, amount) values
  (tests.id('G1'), tests.id('orgA'), tests.m(-2), 500000),
  (tests.id('G2'), tests.id('orgA'), tests.m(-2), 400000);
-- G2: o'tgan oyda 4 ta mashg'ulot + 1 bekor qilingan
insert into public.class_sessions (group_id, session_date, starts_at, ends_at, is_extra, status) values
  (tests.id('G2'), tests.m(-1) + 2,  '10:00', '11:00', true, 'scheduled'),
  (tests.id('G2'), tests.m(-1) + 9,  '10:00', '11:00', true, 'scheduled'),
  (tests.id('G2'), tests.m(-1) + 16, '10:00', '11:00', true, 'scheduled'),
  (tests.id('G2'), tests.m(-1) + 23, '10:00', '11:00', true, 'scheduled'),
  (tests.id('G2'), tests.m(-1) + 26, '10:00', '11:00', true, 'cancelled');

-- ---------------------------------------------------------------------
-- 1. Hisob-kitob
-- ---------------------------------------------------------------------
select is(tests.charge('G1', 'S1', -1), 500000::bigint, 'to''liq oy — to''liq narx');
select is(tests.charge('G1', 'S2', -1),
  round(500000 * round((tests.m_end(-1) - (tests.m(-1) + 15) + 1)::numeric / (tests.m_end(-1) - tests.m(-1) + 1), 4))::bigint,
  'mashg''ulot bo''lmasa — a''zo bo''lgan kunlar ulushi');
select is(tests.charge('G2', 'S3', -1), 200000::bigint,
  'mashg''ulotlar ulushi: 4 tadan 2 tasi (bekor qilingani hisobga olinmaydi)');
select is(tests.charge('G1', 'S1', -3), null, 'a''zo bo''lmagan oyga hisob yo''q');
select is(tests.charge('G1', 'S1', 0), 500000::bigint, 'joriy oy — amaldagi narx');

-- ---------------------------------------------------------------------
-- 2. Narx, chegirma, tuzatish (admin)
-- ---------------------------------------------------------------------
select tests.as_user('ADM_A');
select lives_ok($$ select public.set_group_fee(tests.id('G1'), 600000, tests.m(0) + 9) $$, 'admin joriy oydan narx qo''yadi (sana oy boshiga keltiriladi)');
select throws_ok($$ select public.set_group_fee(tests.id('G1'), 700000, tests.m(-1)) $$, 'P0001', 'LMS:invalid_input',
  'o''tgan oy narxini o''zgartirib bo''lmaydi');
select throws_ok($$ select public.set_group_fee(tests.id('G1'), 700000, tests.m(13)) $$, 'P0001', 'LMS:invalid_input',
  '12 oydan uzoqqa narx qo''yilmaydi');
select throws_ok($$ select public.set_group_fee(tests.id('GB'), 1, tests.m(0)) $$, 'P0001', 'LMS:not_found',
  'boshqa markaz guruhiga narx qo''yilmaydi');
select lives_ok($$ select public.set_student_discount(tests.id('G1'), tests.id('S1'), 'percent', 10, 'aka-uka', tests.m(0)) $$,
  'admin chegirma beradi');
select throws_ok($$ select public.set_student_discount(tests.id('G1'), tests.id('S1'), 'percent', 101, null, tests.m(0)) $$,
  'P0001', 'LMS:invalid_input', 'chegirma 100% dan oshmaydi');
select throws_ok($$ select public.set_student_discount(tests.id('G1'), tests.id('S3'), 'fixed', 1000, null, tests.m(0)) $$,
  'P0001', 'LMS:not_found', 'guruhda bo''lmagan o''quvchiga chegirma yo''q');
select lives_ok($$ select public.set_charge_adjustment(tests.id('G1'), tests.id('S2'), tests.m(-1), 100000, 'kelishilgan') $$,
  'admin o''tgan oy hisobini tuzatadi');
select throws_ok($$ select public.set_charge_adjustment(tests.id('G1'), tests.id('S2'), tests.m(-1), 100000, ' ') $$,
  'P0001', 'LMS:invalid_input', 'tuzatish sababi majburiy');
reset role;

select is(tests.charge('G1', 'S1', -1), 500000::bigint, 'yangi narx o''tgan oyga ta''sir qilmaydi');
select is(tests.charge('G1', 'S1', 0), 540000::bigint, 'joriy oy: yangi narx va 10% chegirma');
select is(tests.charge('G1', 'S2', 0), 600000::bigint, 'chegirmasiz o''quvchi — yangi narx');
select is(tests.charge('G1', 'S2', -1), 100000::bigint, 'qo''lda tuzatilgan oy');
select is((select count(*)::int from public.audit_logs where action in ('group_fees.set', 'student_discounts.set', 'charge_adjustments.set')), 3,
  'narx, chegirma va tuzatish audit jurnalida');

-- ---------------------------------------------------------------------
-- 3. To'lovlar
-- ---------------------------------------------------------------------
select tests.as_user('ADM_A');
insert into tests.ids select 'P1', (public.record_payment(tests.id('S1'), tests.id('G1'), 700000, private.today(), 'cash', 'naqd') ->> 'id')::uuid;
select throws_ok($$ select public.record_payment(tests.id('S1'), tests.id('G1'), 1000, private.today() + 1, 'cash') $$,
  'P0001', 'LMS:invalid_input', 'kelajak sanasi bilan to''lov kiritilmaydi');
select throws_ok($$ select public.record_payment(tests.id('S1'), tests.id('G1'), 0, private.today(), 'cash') $$,
  'P0001', 'LMS:invalid_input', 'nol summa kiritilmaydi');
select throws_ok($$ select public.record_payment(tests.id('SB1'), tests.id('GB'), 1000, private.today(), 'card') $$,
  'P0001', 'LMS:not_found', 'boshqa markaz o''quvchisiga to''lov kiritilmaydi');
select throws_ok($$ select public.record_payment(tests.id('S3'), tests.id('G1'), 1000, private.today(), 'card') $$,
  'P0001', 'LMS:not_found', 'o''quvchi bo''lmagan guruhga to''lov kiritilmaydi');
select throws_ok($$ insert into public.payments (organization_id, student_id, group_id, amount, paid_on, method)
                   values (tests.id('orgA'), tests.id('S1'), tests.id('G1'), 1, current_date, 'cash') $$,
  '42501', null, 'jadvalga to''g''ridan-to''g''ri yozib bo''lmaydi');

select is(tests.row_of(public.tuition_month(tests.m(-1)), 'S1', 'G1') ->> 'paid', '500000', 'to''lov avval eski oyga yoziladi');
select is(tests.row_of(public.tuition_month(tests.m(0)), 'S1', 'G1') ->> 'paid', '200000', 'qolgani joriy oyga');
select is(tests.row_of(public.tuition_month(tests.m(0)), 'S1', 'G1') ->> 'balance', '-340000', 'balans: qarz 340 000');
select is((public.tuition_month(tests.m(0)) ->> 'collected')::bigint, 700000::bigint, 'oy tushumi');
select is((public.tuition_month(tests.m(-1), tests.id('G2')) -> 'rows' -> 0 ->> 'amount'), '200000', 'guruh filtri');
select is((public.tuition_overview() ->> 'debt')::bigint, 340000 + 700000 + 200000 + 400000::bigint,
  'jami qarz: S1 340k, S2 100k+600k, S3 200k+400k');
select is((public.tuition_overview() ->> 'debtors')::int, 3, 'qarzdorlar soni');

select is(jsonb_array_length(public.tuition_debtors() -> 'rows'), 3, 'admin barcha qarzdorlarni ko''radi');
select is((select r ->> 'debt' from jsonb_array_elements(public.tuition_debtors() -> 'rows') r
            where r ->> 'student_id' = tests.id('S2')::text), '700000', 'qarz summasi');
select is((select r ->> 'months' from jsonb_array_elements(public.tuition_debtors() -> 'rows') r
            where r ->> 'student_id' = tests.id('S2')::text), '2', 'necha oy to''lanmagan');
select is((select count(*)::int from public.payments), 1, 'admin to''lovni ko''radi');
reset role;

select is((select count(*)::int from public.audit_logs where action = 'payments.insert'
             and details ->> 'title' = 'Ali Valiyev — Python-1'), 1, 'to''lov audit jurnalida');

-- O'qituvchi: faqat o'z guruhidagi qarzdorlar, summasiz
select tests.as_user('T_A1');
select is(jsonb_array_length(public.tuition_debtors() -> 'rows'), 2, 'o''qituvchi faqat o''z guruhi qarzdorlarini ko''radi');
select ok(not (public.tuition_debtors() -> 'rows' -> 0 ? 'debt'), 'o''qituvchiga summa ko''rsatilmaydi');
select ok(public.tuition_debtors() -> 'total' = 'null'::jsonb, 'o''qituvchiga jami summa yo''q');
select throws_ok($$ select public.tuition_debtors(tests.id('G2')) $$, 'P0001', 'LMS:not_found', 'boshqa guruh — yo''q');
select throws_ok($$ select public.tuition_month(tests.m(0)) $$, '42501', null, 'o''qituvchi oylik hisobni ko''rmaydi');
select throws_ok($$ select public.record_payment(tests.id('S1'), tests.id('G1'), 1000, private.today(), 'cash') $$,
  'P0001', 'LMS:not_found', 'o''qituvchi to''lov kirita olmaydi');
select is((select count(*)::int from public.payments), 0, 'o''qituvchi to''lovlarni ko''rmaydi');
select is((select count(*)::int from public.group_fees), 0, 'o''qituvchi narxlarni ko''rmaydi');
reset role;

-- O'quvchi: faqat o'zi
select tests.as_user('S1');
select is((public.student_tuition(tests.id('S1')) -> 'groups' -> 0 ->> 'paid'), '700000', 'o''quvchi o''z to''lovini ko''radi');
select is((public.student_tuition(tests.id('S1')) -> 'groups' -> 0 ->> 'charged'), '1040000', 'o''quvchi hisoblarini ko''radi');
select is((public.student_tuition(tests.id('S1')) -> 'groups' -> 0 -> 'discount' ->> 'value'), '10', 'chegirmasi');
select throws_ok($$ select public.student_tuition(tests.id('S2')) $$, 'P0001', 'LMS:not_found', 'boshqa o''quvchini ko''rmaydi');
select is((select count(*)::int from public.payments), 1, 'RLS: o''quvchi o''z to''lovini ko''radi');
select ok(public.payment_receipt(tests.v('P1')) ->> 'number' is not null, 'o''quvchi kvitansiyasini ochadi');
select throws_ok($$ select public.tuition_overview() $$, '42501', null, 'o''quvchi umumiy ko''rsatkichni ko''rmaydi');
reset role;

select tests.as_user('S2');
select is((select count(*)::int from public.payments), 0, 'boshqa o''quvchi to''lovini ko''rmaydi');
select ok(public.payment_receipt(tests.v('P1')) is null, 'boshqa o''quvchi kvitansiyasi — yo''q');
reset role;

select tests.as_user('ADM_B');
select is((select count(*)::int from public.payments), 0, 'boshqa markaz admini to''lovni ko''rmaydi');
select ok(public.payment_receipt(tests.v('P1')) is null, 'boshqa markaz kvitansiyasi — yo''q');
select throws_ok($$ select public.void_payment(tests.v('P1'), 'xato') $$, 'P0001', 'LMS:not_found', 'boshqa markaz bekor qila olmaydi');
reset role;

-- Bekor qilish
select tests.as_user('ADM_A');
select throws_ok($$ select public.void_payment(tests.v('P1'), '  ') $$, 'P0001', 'LMS:invalid_input', 'sababsiz bekor qilinmaydi');
select lives_ok($$ select public.void_payment(tests.v('P1'), 'xato summa') $$, 'admin to''lovni bekor qiladi');
select throws_ok($$ select public.void_payment(tests.v('P1'), 'yana') $$, 'P0001', 'LMS:payment_voided', 'ikki marta bekor qilinmaydi');
select is(tests.row_of(public.tuition_month(tests.m(0)), 'S1', 'G1') ->> 'balance', '-1040000', 'bekor qilingan to''lov hisobga olinmaydi');
select is((public.tuition_month(tests.m(0)) ->> 'collected')::bigint, 0::bigint, 'tushumdan ham chiqadi');
select is((select count(*)::int from jsonb_array_elements(public.student_tuition(tests.id('S1')) -> 'payments') p
            where (p ->> 'voided')::boolean), 1, 'admin bekor qilinganini ko''radi');
-- Ortiqcha to'lov — oldindan to'lov
select lives_ok($$ select public.record_payment(tests.id('S3'), tests.id('G2'), 1000000, private.today(), 'transfer') $$, 'katta to''lov');
select is(tests.row_of(public.tuition_month(tests.m(0)), 'S3', 'G2') ->> 'balance', '400000', 'ortiqcha qismi oldindan to''lov');
select is(tests.row_of(public.tuition_month(tests.m(1)), 'S3', 'G2') ->> 'paid', '400000', 'keyingi oy oldindan to''langan');
select throws_ok($$ delete from public.groups where id = tests.id('G2') $$, '23503', null, 'to''lovi bor guruh o''chirilmaydi');
reset role;

select tests.as_user('S1');
select is(jsonb_array_length(public.student_tuition(tests.id('S1')) -> 'payments'), 0, 'o''quvchi bekor qilinganini ko''rmaydi');
reset role;

-- ---------------------------------------------------------------------
-- 4. A'zolik: chiqish va qaytish
-- ---------------------------------------------------------------------
delete from public.group_members where group_id = tests.id('G1') and user_id = tests.id('S2');
select is((select ended_on from public.group_member_periods where student_id = tests.id('S2')), private.today(),
  'guruhdan chiqqanda davr bugun yopiladi');
insert into public.group_members (group_id, user_id) values (tests.id('G1'), tests.id('S2'));
select is((select count(*)::int from public.group_member_periods where student_id = tests.id('S2')), 2, 'qaytganda yangi davr');
select is((select count(*)::int from private.tuition_charges(tests.id('orgA'), tests.m(0), tests.m(0), tests.id('G1'), tests.id('S2'))), 1,
  'bir oy uchun bitta hisob (davrlar ustma-ust tushsa ham)');

-- ---------------------------------------------------------------------
-- 5. anon
-- ---------------------------------------------------------------------
set local role anon;
select throws_ok($$ select public.tuition_overview() $$, '42501', null, 'anon chaqira olmaydi');
select throws_ok($$ select count(*) from public.payments $$, '42501', null, 'anon to''lovlarni o''qiy olmaydi');
reset role;

select * from finish();
rollback;
