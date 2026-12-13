-- =====================================================================
-- LMS · 9-bosqich: Telegram xabarnomalar (pgTAP). Oxirida ROLLBACK.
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
    when 'S_B'   then '00000000-0000-4000-8000-0000000000b4'
    when 'G1'    then '10000000-0000-4000-8000-000000000001'
    when 'GB'    then '10000000-0000-4000-8000-0000000000b1'
    when 'C1'    then '20000000-0000-4000-8000-000000000001'
    when 'M1'    then '30000000-0000-4000-8000-000000000001'
    when 'TP1'   then '40000000-0000-4000-8000-000000000001'
    when 'L1'    then '50000000-0000-4000-8000-000000000001'
    when 'TASK'  then '60000000-0000-4000-8000-000000000009'
    when 'NEW'   then '60000000-0000-4000-8000-000000000010'
    when 'DUE'   then '60000000-0000-4000-8000-000000000011'
    when 'SES'   then '70000000-0000-4000-8000-000000000001'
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
create table tests.vals (k text primary key, v text);
grant select, insert, update on tests.vals to public;
create function tests.v(p_key text) returns text language sql stable as $$ select v from tests.vals where k = p_key $$;
create function tests.outbox(p_event text, p_kind text default null) returns integer
  language sql stable security definer set search_path = '' as $$
  select count(*)::int from private.telegram_outbox o join public.telegram_links l on l.id = o.link_id
   where o.event = p_event and (p_kind is null or l.kind = p_kind)
$$;
create function tests.link(p_chat bigint, p_kind text) returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.telegram_links where chat_id = p_chat and kind = p_kind limit 1
$$;
create function tests.clear_outbox() returns void language sql security definer set search_path = '' as $$
  delete from private.telegram_outbox
$$;

insert into public.organizations (id, name, code) values
  (tests.id('orgA'), 'Nukus markazi', 'nukus'), (tests.id('orgB'), 'Xiva markazi', 'xiva');
insert into auth.users (id, email, raw_app_meta_data) values
  (tests.id('ADM_A'), 'nk.admin@lms.local', jsonb_build_object('lms_role','admin','organization_id',tests.id('orgA'),'full_name','Nukus admini','must_change_password',false)),
  (tests.id('ADM_B'), 'xv.admin@lms.local', jsonb_build_object('lms_role','admin','organization_id',tests.id('orgB'),'full_name','Xiva admini','must_change_password',false)),
  (tests.id('T_A1'),  'nk.t1@lms.local',    jsonb_build_object('lms_role','teacher','organization_id',tests.id('orgA'),'full_name','Aziza Karimova','must_change_password',false)),
  (tests.id('S1'),    'nk.ali@lms.local',   jsonb_build_object('lms_role','student','organization_id',tests.id('orgA'),'full_name','Ali Valiyev','must_change_password',false)),
  (tests.id('S2'),    'nk.vali@lms.local',  jsonb_build_object('lms_role','student','organization_id',tests.id('orgA'),'full_name','Vali Aliyev','must_change_password',false)),
  (tests.id('S_B'),   'xv.olim@lms.local',  jsonb_build_object('lms_role','student','organization_id',tests.id('orgB'),'full_name','Olim Xivaliy','must_change_password',false));
insert into public.groups (id, organization_id, name) values
  (tests.id('G1'), tests.id('orgA'), 'Python-1'), (tests.id('GB'), tests.id('orgB'), 'Xiva-1');
insert into public.group_members (group_id, user_id) values
  (tests.id('G1'), tests.id('T_A1')), (tests.id('G1'), tests.id('S1')), (tests.id('G1'), tests.id('S2')),
  (tests.id('GB'), tests.id('S_B'));
insert into public.courses (id, organization_id, title, status) values (tests.id('C1'), tests.id('orgA'), 'Python', 'published');
insert into public.course_groups (course_id, group_id) values (tests.id('C1'), tests.id('G1'));
insert into public.course_teachers (course_id, teacher_id) values (tests.id('C1'), tests.id('T_A1'));
insert into public.modules (id, course_id, title) values (tests.id('M1'), tests.id('C1'), '1-modul');
insert into public.topics (id, module_id, title) values (tests.id('TP1'), tests.id('M1'), 'Kirish');
insert into public.lessons (id, topic_id, title, video_provider, is_published) values (tests.id('L1'), tests.id('TP1'), '1-dars', 'none', true);
insert into public.assignments (id, lesson_id, title, is_published) values (tests.id('TASK'), tests.id('L1'), 'Uy vazifasi', true);
select tests.clear_outbox();

-- ---------------------------------------------------------------------
-- 1. Ulanish kodlari
-- ---------------------------------------------------------------------
select tests.as_user('S1');
insert into tests.vals values ('s1_self', public.create_telegram_code('self'));
insert into tests.vals values ('s1_parent', public.create_telegram_code('parent'));
select ok(tests.v('s1_self') ~ '^s[0-9a-f]{40}$', 'oʻzi uchun kod formati');
select ok(tests.v('s1_parent') ~ '^p[0-9a-f]{40}$', 'ota-ona kodi formati');
select throws_ok($$ select public.create_telegram_code('parent', tests.id('S2')) $$, 'P0001', 'LMS:not_found',
  'oʻquvchi boshqa oʻquvchiga ota-ona kodi yarata olmaydi');
select throws_ok($$ select public.create_telegram_code('boss') $$, 'P0001', 'LMS:invalid_input', 'notoʻgʻri tur');
reset role;

select tests.as_user('T_A1');
insert into tests.vals values ('t1_self', public.create_telegram_code('self'));
select throws_ok($$ select public.create_telegram_code('parent', tests.id('S1')) $$, 'P0001', 'LMS:not_found',
  'oʻqituvchi ota-ona kodini yarata olmaydi');
reset role;

select tests.as_user('ADM_A');
insert into tests.vals values ('s2_parent', public.create_telegram_code('parent', tests.id('S2')));
insert into tests.vals values ('adm_self', public.create_telegram_code('self'));
reset role;
select tests.as_user('ADM_B');
select throws_ok($$ select public.create_telegram_code('parent', tests.id('S1')) $$, 'P0001', 'LMS:not_found',
  'boshqa markaz admini kod yarata olmaydi');
reset role;

select tests.as_role('anon');
select throws_ok($$ select public.create_telegram_code('self') $$, '42501', null, 'anon kod yarata olmaydi');
reset role;
select tests.as_user('S1');
select throws_ok($$ select public.telegram_redeem(tests.v('s1_self'), 100, 'ali', 'Ali', 'uz') $$, '42501', null,
  'foydalanuvchi kodni oʻzi bogʻlay olmaydi (faqat bot)');
select throws_ok($$ select public.telegram_claim(10) $$, '42501', null, 'foydalanuvchi navbatni oʻqiy olmaydi');
reset role;

-- Bot (server kaliti)
select tests.as_role('service_role');
select is(public.telegram_redeem(tests.v('s1_self'), 100, 'ali_tg', 'Ali', 'ru') ->> 'kind', 'self', 'oʻquvchi ulandi');
select is(public.telegram_redeem(tests.v('s1_self'), 100, 'ali_tg', 'Ali', 'ru') ->> 'reason', 'expired', 'kod bir martalik');
select is(public.telegram_redeem('s' || repeat('0', 40), 100, null, null, null) ->> 'reason', 'expired', 'notoʻgʻri kod');
select is(public.telegram_redeem('xyz', 100, null, null, null) ->> 'reason', 'invalid', 'format notoʻgʻri');
select is(public.telegram_redeem(tests.v('s1_parent'), 200, 'ona', 'Ona', 'ru') ->> 'full_name', 'Ali Valiyev',
  'ota-ona ulandi — farzand ismi qaytadi');
select is(public.telegram_redeem(tests.v('s2_parent'), 200, 'ona', 'Ona', 'ru') ->> 'kind', 'parent',
  'bitta ota-ona ikki farzandga ulanadi');
select is(public.telegram_redeem(tests.v('t1_self'), 300, 'ustoz', 'Ustoz', 'en') ->> 'kind', 'self', 'oʻqituvchi ulandi');
select is(public.telegram_redeem(tests.v('adm_self'), 400, 'admin', 'Admin', 'uz') ->> 'kind', 'self', 'admin ulandi');
select is((public.telegram_chat(200) -> 'links' ->> 0)::jsonb ->> 'kind', 'parent', 'chat ulanishlari');
select is(public.telegram_chat(200) ->> 'locale', 'ru', 'ota-ona tili Telegram tilidan');
reset role;

select is((select count(*)::int from audit_logs where action = 'telegram_links.insert'), 5, 'ulanishlar audit jurnalida');

-- Eski kod muddati oʻtgan
update private.telegram_codes set expires_at = now() - interval '1 minute';
select tests.as_user('S2');
insert into tests.vals values ('s2_self', public.create_telegram_code('self'));
reset role;
update private.telegram_codes set expires_at = now() - interval '1 second' where kind = 'self' and used_at is null;
select tests.as_role('service_role');
select is(public.telegram_redeem(tests.v('s2_self'), 500, null, null, null) ->> 'reason', 'expired', 'muddati oʻtgan kod');
reset role;

-- ---------------------------------------------------------------------
-- 2. RLS: kim qaysi ulanishni koʻradi
-- ---------------------------------------------------------------------
select tests.as_user('S1');
select is((select count(*)::int from public.telegram_links), 2, 'oʻquvchi oʻz va ota-onasi ulanishini koʻradi');
select throws_ok(format('select public.delete_telegram_link(%L)', tests.link(200, 'parent')), 'P0001', 'LMS:not_found',
  'oʻquvchi ota-ona ulanishini oʻchira olmaydi');
select throws_ok(format('select public.set_telegram_muted(%L, %L)', tests.link(200, 'parent'), '{attendance}'), 'P0001', 'LMS:not_found',
  'oʻquvchi ota-onaning davomat xabarini oʻchira olmaydi');
select throws_ok(format('select public.set_telegram_muted(%L, %L)', tests.link(100, 'self'), '{hack}'), 'P0001', 'LMS:invalid_input',
  'notoʻgʻri toifa');
reset role;
select tests.as_user('S2');
select is((select count(*)::int from public.telegram_links), 1, 'S2 faqat ota-onasi ulanishini koʻradi');
reset role;
select tests.as_user('ADM_A');
select is((select count(*)::int from public.telegram_links), 5, 'admin markaz ulanishlarini koʻradi');
select is((public.telegram_overview() -> 'totals' ->> 'students_linked')::int, 1, 'umumiy: ulangan oʻquvchilar');
select is((public.telegram_overview() -> 'totals' ->> 'parents_linked')::int, 2, 'umumiy: ota-onasi ulanganlar');
select is(jsonb_array_length(public.telegram_overview('nk.vali') -> 'rows'), 1, 'qidiruv');
reset role;
select tests.as_user('ADM_B');
select is((select count(*)::int from public.telegram_links), 0, 'boshqa markaz admini koʻrmaydi');
select throws_ok(format('select public.delete_telegram_link(%L)', tests.link(100, 'self')), 'P0001', 'LMS:not_found',
  'boshqa markaz admini oʻchira olmaydi');
reset role;
select tests.as_user('T_A1');
select throws_ok($$ select public.telegram_overview() $$, '42501', null, 'oʻqituvchi umumiy roʻyxatni koʻrmaydi');
reset role;

-- ---------------------------------------------------------------------
-- 3. Hodisalar
-- ---------------------------------------------------------------------
-- Davomat
insert into public.class_sessions (id, group_id, session_date, starts_at, ends_at)
values (tests.id('SES'), tests.id('G1'), private.today() + 1, '14:00', '15:30');
insert into public.attendance (session_id, student_id, status) values
  (tests.id('SES'), tests.id('S1'), 'absent'), (tests.id('SES'), tests.id('S2'), 'present');
select is(tests.outbox('attendance'), 2, 'kelmadi: oʻquvchi va ota-onasiga');
update public.attendance set note = 'izoh' where session_id = tests.id('SES') and student_id = tests.id('S1');
select is(tests.outbox('attendance'), 2, 'holat oʻzgarmasa xabar yoʻq');
update public.attendance set status = 'late' where session_id = tests.id('SES') and student_id = tests.id('S2');
select is(tests.outbox('attendance'), 3, 'kechikdi: S2 ning ota-onasiga');

-- Jadval: bekor qilish va koʻchirish — guruh oʻquvchilari, ota-onalari va oʻqituvchisi
update public.class_sessions set status = 'cancelled', cancel_reason = 'Bayram' where id = tests.id('SES');
select is(tests.outbox('session_cancelled'), 4, 'bekor qilindi: S1, S1 ota-onasi, S2 ota-onasi, oʻqituvchi');
update public.class_sessions set status = 'scheduled', cancel_reason = null where id = tests.id('SES');
select is(tests.outbox('session_restored'), 4, 'qayta tiklandi');
update public.class_sessions set starts_at = '16:00', ends_at = '17:30' where id = tests.id('SES');
select is(tests.outbox('session_moved'), 4, 'koʻchirildi');
update public.class_sessions set topic = 'Sikllar' where id = tests.id('SES');
select is(tests.outbox('session_moved'), 4, 'mavzu yozilsa xabar yoʻq');

-- Baho
select tests.as_user('S1');
select lives_ok($$ select public.submit_assignment(tests.id('TASK'), 'Javobim', '[]') $$, 'oʻquvchi topshirdi');
reset role;
insert into tests.vals select 'sub', id::text from public.submissions where student_id = tests.id('S1');
select tests.as_user('T_A1');
select lives_ok(format('select public.grade_submission(%L, %L, 8)', tests.v('sub'), 'graded'), 'oʻqituvchi baholadi');
reset role;
select is(tests.outbox('grade'), 2, 'baho: oʻquvchi va ota-onasiga');
select is((select payload ->> 'score' from private.telegram_outbox where event = 'grade' limit 1), '8.00', 'baho qiymati');

-- Jimlatish: oʻquvchi baho xabarini oʻchirdi — ota-ona baribir oladi
select tests.as_user('S1');
select lives_ok(format('select public.set_telegram_muted(%L, %L)', tests.link(100, 'self'), '{grades,grades}'), 'oʻz sozlamasi');
reset role;
select is((select muted from public.telegram_links where id = tests.link(100, 'self')), '{grades}'::text[], 'takrorlar olib tashlanadi');
select tests.as_user('T_A1');
select lives_ok(format('select public.grade_submission(%L, %L, 9)', tests.v('sub'), 'graded'), 'bahoni oʻzgartirdi');
reset role;
select is(tests.outbox('grade', 'self'), 1, 'jimlatilgan: oʻquvchiga yangi xabar yoʻq');
select is(tests.outbox('grade', 'parent'), 2, 'ota-onaga yangi xabar');

-- Yangi topshiriq nashr qilindi
insert into public.assignments (id, lesson_id, title, is_published) values (tests.id('NEW'), tests.id('L1'), 'Yangi vazifa', false);
select is(tests.outbox('assignment_new'), 0, 'yashirin topshiriq — xabar yoʻq');
update public.assignments set is_published = true where id = tests.id('NEW');
select is(tests.outbox('assignment_new', 'self'), 1, 'nashr qilindi: ulangan oʻquvchiga (ota-onaga emas)');
select is(tests.outbox('assignment_new', 'parent'), 0, 'ota-onaga yangi topshiriq xabari yoʻq');

-- Toʻlov
insert into public.payments (organization_id, student_id, group_id, amount, paid_on, method)
values (tests.id('orgA'), tests.id('S2'), tests.id('G1'), 500000, private.today(), 'cash');
select is(tests.outbox('payment'), 1, 'toʻlov: S2 ning ota-onasiga');

-- ---------------------------------------------------------------------
-- 4. Eʼlonlar
-- ---------------------------------------------------------------------
select tests.as_user('ADM_A');
select is((public.send_announcement('Ertaga dars yoʻq', '{}', '{student,parent,teacher}') ->> 'recipients')::int, 3,
  'eʼlon: S1, ota-ona (bitta chat — bitta xabar), oʻqituvchi');
select is((public.send_announcement('Faqat ota-onalarga', array[tests.id('G1')], '{parent}') ->> 'recipients')::int, 1,
  'guruh ota-onalariga');
select throws_ok(format('select public.send_announcement(%L, %L, %L)', 'x', array[tests.id('GB')], '{student}'),
  'P0001', 'LMS:not_found', 'boshqa markaz guruhiga yuborib boʻlmaydi');
select throws_ok($$ select public.send_announcement('  ', '{}', '{student}') $$, 'P0001', 'LMS:invalid_input', 'boʻsh matn');
select throws_ok($$ select public.send_announcement('x', '{}', '{boss}') $$, 'P0001', 'LMS:invalid_input', 'notoʻgʻri auditoriya');
select is(jsonb_array_length(public.announcement_list()), 2, 'eʼlonlar tarixi');
reset role;
select tests.as_user('T_A1');
select throws_ok($$ select public.send_announcement('x', '{}', '{student}') $$, '42501', null, 'oʻqituvchi eʼlon yubora olmaydi');
reset role;
select tests.as_user('ADM_B');
select is(jsonb_array_length(public.announcement_list()), 0, 'boshqa markaz eʼlonlarini koʻrmaydi');
reset role;

-- ---------------------------------------------------------------------
-- 5. Yuboruvchi: olish, natija, bloklagan chat
-- ---------------------------------------------------------------------
select tests.as_role('service_role');
insert into tests.vals values ('claim', public.telegram_claim(500)::text);
select ok(jsonb_array_length(tests.v('claim')::jsonb) > 10, 'navbatdan olindi');
select is(jsonb_array_length(public.telegram_claim(500)), 0, 'olinganlar qayta berilmaydi (keyingi urinish vaqti)');
select is((select x ->> 'locale' from jsonb_array_elements(tests.v('claim')::jsonb) x where (x ->> 'chat_id')::bigint = 200 limit 1),
  'ru', 'ota-ona — Telegram tilida');
select is((select x ->> 'locale' from jsonb_array_elements(tests.v('claim')::jsonb) x where (x ->> 'chat_id')::bigint = 100 limit 1),
  'uz', 'foydalanuvchi — profil tilida');
select lives_ok(format($f$select public.telegram_report(
    array(select (x ->> 'id')::bigint from jsonb_array_elements(%L::jsonb) x where (x ->> 'chat_id')::bigint <> 300),
    '[]'::jsonb, array[300]::bigint[])$f$, tests.v('claim')), 'natija yozildi');
reset role;
select is((select count(*)::int from private.telegram_outbox where sent_at is not null),
  (select count(*)::int from jsonb_array_elements(tests.v('claim')::jsonb) x where (x ->> 'chat_id')::bigint <> 300),
  'yuborilganlar belgilandi');
select is((select count(*)::int from public.telegram_links where chat_id = 300), 0, 'botni bloklagan chat uzildi');

-- Xato: 5 urinishdan keyin yakuniy
insert into private.telegram_outbox (link_id, event, payload, attempts) values (tests.link(100, 'self'), 'grade', '{}', 5);
insert into tests.vals select 'last', max(id)::text from private.telegram_outbox;
select tests.as_role('service_role');
select lives_ok(format($f$select public.telegram_report('{}', jsonb_build_array(jsonb_build_object('id', %s, 'error', 'timeout')), '{}')$f$,
  tests.v('last')), 'xato yozildi');
reset role;
select ok((select failed_at is not null from private.telegram_outbox order by id desc limit 1), '5 urinishdan keyin yakuniy xato');

-- Bot sozlamalari: toggle va til
select tests.as_role('service_role');
select is(public.telegram_toggle(200, tests.link(200, 'parent'), 'attendance'), false, 'ota-ona davomatni oʻchirdi');
select is(public.telegram_toggle(200, tests.link(200, 'parent'), 'attendance'), true, 'qayta yoqdi');
select is(public.telegram_toggle(999, tests.link(200, 'parent'), 'attendance'), null, 'boshqa chat ulanishini oʻzgartira olmaydi');
select is(public.telegram_set_language(200, 'en'), 2, 'til oʻzgardi');
reset role;

-- ---------------------------------------------------------------------
-- 6. Kunlik ishlar
-- ---------------------------------------------------------------------
-- T_A1 qayta ulanadi; S2 tekshirilmagan ish topshiradi; muddati yaqin topshiriq
select tests.as_user('T_A1');
insert into tests.vals values ('t1_again', public.create_telegram_code('self'));
reset role;
select tests.as_role('service_role');
select is(public.telegram_redeem(tests.v('t1_again'), 301, null, null, null) ->> 'ok', 'true', 'oʻqituvchi qayta ulandi');
reset role;
select tests.as_user('S2');
select lives_ok($$ select public.submit_assignment(tests.id('TASK'), 'S2 javobi', '[]') $$, 'S2 topshirdi');
reset role;
insert into public.assignments (id, lesson_id, title, is_published, due_at)
values (tests.id('DUE'), tests.id('L1'), 'Ertangi vazifa', true, now() + interval '10 hours');
select tests.clear_outbox();

select tests.as_role('service_role');
insert into tests.vals values ('daily', public.telegram_daily()::text);
select is((tests.v('daily')::jsonb ->> 'deadline')::int, 1, 'muddat eslatmasi: ulangan S1 ga (S2 ulanmagan)');
select is((tests.v('daily')::jsonb ->> 'teacher')::int, 1, 'oʻqituvchiga: tekshirilishi kerak ishlar');
select is((tests.v('daily')::jsonb ->> 'admin')::int, 1, 'adminga kunlik hisobot');
select is(public.telegram_daily() ->> 'skipped', 'true', 'bir kunda bir marta');
reset role;
select is((select (payload ->> 'pending')::int from private.telegram_outbox where event = 'teacher_digest'), 1, 'tekshirilmagan ishlar soni');

-- ---------------------------------------------------------------------
-- 7. Uzish
-- ---------------------------------------------------------------------
select tests.as_user('ADM_A');
select lives_ok(format('select public.delete_telegram_link(%L)', tests.link(200, 'parent')), 'admin ota-ona ulanishini uzdi');
reset role;
select is((select count(*)::int from audit_logs where action = 'telegram_links.delete' and actor_id = tests.id('ADM_A')), 1, 'uzish audit jurnalida');
select tests.as_user('S1');
select lives_ok(format('select public.delete_telegram_link(%L)', tests.link(100, 'self')), 'oʻquvchi oʻz ulanishini uzdi');
reset role;
select tests.as_role('service_role');
select is(public.telegram_unlink_chat(200), 1, '/stop: chatning qolgan ulanishlari uziladi');
reset role;

-- Ota-onalar uchun guruh taklifnomalari
select tests.as_user('T_A1');
select throws_ok($$ select public.create_parent_invites(tests.id('G1')) $$, '42501', 'LMS:forbidden', 'oʻqituvchi taklifnoma yarata olmaydi');
select tests.as_user('ADM_B');
select throws_ok($$ select public.create_parent_invites(tests.id('G1')) $$, 'P0001', 'LMS:not_found', 'boshqa markaz admini — yoʻq');
select tests.as_user('ADM_A');
select is(jsonb_array_length(public.create_parent_invites(tests.id('G1')) -> 'students'), 2, 'guruhdagi har bir oʻquvchiga kod');
reset role;
select is((select count(*)::int from private.telegram_codes
            where kind = 'parent' and expires_at > now() + interval '29 days' and profile_id in (tests.id('S1'), tests.id('S2'))), 2, 'kodlar 30 kun amal qiladi');

select * from finish();
rollback;
