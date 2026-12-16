-- =====================================================================
-- LMS · 8-bosqich: onlayn testlar (pgTAP). Oxirida ROLLBACK.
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
    when 'T_A2'  then '00000000-0000-4000-8000-0000000000a3'
    when 'S1'    then '00000000-0000-4000-8000-0000000000a4'
    when 'S2'    then '00000000-0000-4000-8000-0000000000a5'
    when 'S3'    then '00000000-0000-4000-8000-0000000000a6'
    when 'G1'    then '10000000-0000-4000-8000-000000000001'
    when 'G2'    then '10000000-0000-4000-8000-000000000002'
    when 'C1'    then '20000000-0000-4000-8000-000000000001'
    when 'M1'    then '30000000-0000-4000-8000-000000000001'
    when 'TP1'   then '40000000-0000-4000-8000-000000000001'
    when 'L1'    then '50000000-0000-4000-8000-000000000001'
    when 'Q1'    then '60000000-0000-4000-8000-000000000001'
    when 'Q2'    then '60000000-0000-4000-8000-000000000002'
    when 'Q3'    then '60000000-0000-4000-8000-000000000003'
    when 'TASK'  then '60000000-0000-4000-8000-000000000009'
  end)::uuid
$$;
create function tests.as_user(p_name text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', tests.id(p_name), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create table tests.ids (k text primary key, v uuid);
grant select, insert on tests.ids to public;
create function tests.v(p_key text) returns uuid language sql stable as $$ select v from tests.ids where k = p_key $$;
-- Savol id'si: o'qituvchi ko'radi; testda postgres sifatida
create function tests.qid(p_quiz text, p_pos integer) returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.quiz_questions where assignment_id = tests.id(p_quiz) and position = p_pos
$$;
create function tests.attempt(p_id uuid) returns public.quiz_attempts language sql stable security definer set search_path = '' as $$
  select * from public.quiz_attempts where id = p_id
$$;
create function tests.grade(p_quiz text, p_student text) returns numeric language sql stable security definer set search_path = '' as $$
  select g.score from public.grades g where g.assignment_id = tests.id(p_quiz) and g.student_id = tests.id(p_student)
$$;
create function tests.sub_status(p_quiz text, p_student text) returns text language sql stable security definer set search_path = '' as $$
  select s.status::text from public.submissions s where s.assignment_id = tests.id(p_quiz) and s.student_id = tests.id(p_student)
$$;

insert into public.organizations (id, name, code) values
  (tests.id('orgA'), 'Nukus markazi', 'nukus'), (tests.id('orgB'), 'Xiva markazi', 'xiva');
insert into auth.users (id, email, raw_app_meta_data) values
  (tests.id('ADM_A'), 'nk.admin@lms.local', jsonb_build_object('lms_role','admin','organization_id',tests.id('orgA'),'full_name','Nukus admini','must_change_password',false)),
  (tests.id('ADM_B'), 'xv.admin@lms.local', jsonb_build_object('lms_role','admin','organization_id',tests.id('orgB'),'full_name','Xiva admini','must_change_password',false)),
  (tests.id('T_A1'),  'nk.t1@lms.local',    jsonb_build_object('lms_role','teacher','organization_id',tests.id('orgA'),'full_name','Aziza Karimova','must_change_password',false)),
  (tests.id('T_A2'),  'nk.t2@lms.local',    jsonb_build_object('lms_role','teacher','organization_id',tests.id('orgA'),'full_name','Begona Ustoz','must_change_password',false)),
  (tests.id('S1'),    'nk.ali@lms.local',   jsonb_build_object('lms_role','student','organization_id',tests.id('orgA'),'full_name','Ali Valiyev','must_change_password',false)),
  (tests.id('S2'),    'nk.vali@lms.local',  jsonb_build_object('lms_role','student','organization_id',tests.id('orgA'),'full_name','Vali Aliyev','must_change_password',false)),
  (tests.id('S3'),    'nk.olim@lms.local',  jsonb_build_object('lms_role','student','organization_id',tests.id('orgA'),'full_name','Olim Qodirov','must_change_password',false));
insert into public.groups (id, organization_id, name) values
  (tests.id('G1'), tests.id('orgA'), 'Python-1'), (tests.id('G2'), tests.id('orgA'), 'Python-2');
insert into public.group_members (group_id, user_id) values
  (tests.id('G1'), tests.id('T_A1')), (tests.id('G1'), tests.id('S1')), (tests.id('G1'), tests.id('S2')),
  (tests.id('G2'), tests.id('S3'));
insert into public.courses (id, organization_id, title, status) values (tests.id('C1'), tests.id('orgA'), 'Python', 'published');
insert into public.course_groups (course_id, group_id) values (tests.id('C1'), tests.id('G1'));
insert into public.course_teachers (course_id, teacher_id) values (tests.id('C1'), tests.id('T_A1'));
insert into public.modules (id, course_id, title) values (tests.id('M1'), tests.id('C1'), '1-modul');
insert into public.topics (id, module_id, title) values (tests.id('TP1'), tests.id('M1'), 'Kirish');
insert into public.lessons (id, topic_id, title, video_provider, is_published) values (tests.id('L1'), tests.id('TP1'), '1-dars', 'none', true);
insert into public.assignments (id, lesson_id, title, is_published, kind, max_attempts, show_answers, allow_late_submissions)
values (tests.id('Q1'), tests.id('L1'), 'Kirish testi', true, 'quiz', 2, 'after_submit', true),
       (tests.id('Q2'), tests.id('L1'), 'Ochiq savolli test', true, 'quiz', 1, 'never', false),
       (tests.id('Q3'), tests.id('L1'), 'Vaqtli test', true, 'quiz', 1, 'after_close', false),
       (tests.id('TASK'), tests.id('L1'), 'Oddiy vazifa', true, 'task', 1, 'after_submit', true);

select is((select allow_late_submissions from public.assignments where id = tests.id('Q1')), false, 'testda kechikib topshirish yo''q');

-- ---------------------------------------------------------------------
-- 1. Savollarni saqlash
-- ---------------------------------------------------------------------
select tests.as_user('T_A1');
select is(public.save_quiz(tests.id('Q1'), $j$[
  {"kind":"single","prompt":"2+2?","points":2,"options":[{"id":"a","text":"3"},{"id":"b","text":"4"}],"answer":["b"]},
  {"kind":"multiple","prompt":"Juft sonlar","points":3,"options":[{"id":"a","text":"2"},{"id":"b","text":"3"},{"id":"c","text":"4"}],"answer":["a","c"]},
  {"kind":"short","prompt":"Pi (2 xona)","points":5,"answer":["3.14"," uch butun o'n to'rt "]}
]$j$::jsonb), 10::numeric, 'o''qituvchi savollarni saqlaydi, ball yig''indisi qaytadi');
select is((select max_score from public.assignments where id = tests.id('Q1')), 10::numeric, 'test bali savollardan');
select throws_ok($$ select public.save_quiz(tests.id('Q1'), '[{"kind":"single","prompt":"x","points":1,"options":[{"id":"a","text":"1"},{"id":"b","text":"2"}],"answer":["a","b"]}]') $$,
  'P0001', 'LMS:invalid_input', 'bitta javobli savolda bitta to''g''ri javob');
select throws_ok($$ select public.save_quiz(tests.id('Q1'), '[{"kind":"multiple","prompt":"x","points":1,"options":[{"id":"a","text":"1"},{"id":"b","text":"2"}],"answer":["z"]}]') $$,
  'P0001', 'LMS:invalid_input', 'to''g''ri javob variantlar ichida');
select throws_ok($$ select public.save_quiz(tests.id('Q1'), '[]') $$, 'P0001', 'LMS:invalid_input', 'kamida bitta savol');
select throws_ok($$ select public.save_quiz(tests.id('TASK'), '[{"kind":"open","prompt":"x","points":1}]') $$,
  'P0001', 'LMS:not_found', 'oddiy topshiriqqa savol qo''shilmaydi');
select lives_ok($$ select public.save_quiz(tests.id('Q2'), '[
  {"kind":"single","prompt":"1+1?","points":1,"options":[{"id":"a","text":"2"},{"id":"b","text":"3"}],"answer":["a"]},
  {"kind":"open","prompt":"Algoritm nima?","points":4}]') $$, 'ochiq savolli test');
select lives_ok($$ select public.save_quiz(tests.id('Q3'), '[{"kind":"short","prompt":"5*5","points":1,"answer":["25"]}]') $$, 'vaqtli test');
update public.assignments set max_score = 999 where id = tests.id('Q1');
select is((select max_score from public.assignments where id = tests.id('Q1')), 10::numeric, 'test balini qo''lda o''zgartirib bo''lmaydi');
select is((select count(*)::int from public.quiz_questions where assignment_id = tests.id('Q1')), 3, 'o''qituvchi savollarni ko''radi');
reset role;

update public.assignments set time_limit_minutes = 10 where id = tests.id('Q3');

select tests.as_user('T_A2');
select throws_ok($$ select public.save_quiz(tests.id('Q1'), '[{"kind":"open","prompt":"x","points":1}]') $$,
  'P0001', 'LMS:not_found', 'kursga biriktirilmagan o''qituvchi tahrirlay olmaydi');
reset role;

-- ---------------------------------------------------------------------
-- 2. O'quvchi: javoblar yashirin, boshlash, saqlash, topshirish
-- ---------------------------------------------------------------------
select tests.as_user('S1');
select is((select count(*)::int from public.quiz_questions), 0, 'o''quvchi savollar jadvalini (javoblarni) o''qiy olmaydi');
select is((public.my_quiz(tests.id('Q1')) ->> 'can_start')::boolean, true, 'test boshlash mumkin');
select throws_ok($$ select public.submit_assignment(tests.id('Q1'), 'javob') $$, 'P0001', 'LMS:quiz_use_attempts',
  'testni oddiy topshiriq kabi topshirib bo''lmaydi');
insert into tests.ids select 'A1', public.start_quiz(tests.id('Q1'));
select is(public.start_quiz(tests.id('Q1')), tests.v('A1'), 'tugamagan urinish qaytadi (yangisi ochilmaydi)');
select ok(not (public.quiz_attempt_view(tests.v('A1')) -> 'questions' -> 0 ? 'answer')
          or public.quiz_attempt_view(tests.v('A1')) -> 'questions' -> 0 -> 'answer' = 'null'::jsonb,
  'tugamagan urinishda to''g''ri javob yuborilmaydi');
select is(jsonb_array_length(public.quiz_attempt_view(tests.v('A1')) -> 'questions'), 3, 'savollar ko''rinadi');
select lives_ok(format($$ select public.save_quiz_answers(%L, %L) $$, tests.v('A1'),
  jsonb_build_object(tests.qid('Q1', 0)::text, 'b', tests.qid('Q1', 1)::text, jsonb_build_array('a'))), 'javoblar saqlanadi');
select is(public.quiz_attempt_view(tests.v('A1')) -> 'questions' -> 0 ->> 'given' is not null, true, 'saqlangan javob qaytadi');
select is((public.submit_quiz(tests.v('A1'), jsonb_build_object(tests.qid('Q1', 2)::text, ' 3,14 ')) ->> 'score')::numeric, 7::numeric,
  'avtomatik baho: 2 + 0 (to''liq emas) + 5 (3,14 = 3.14)');
select throws_ok(format($$ select public.save_quiz_answers(%L, '{}') $$, tests.v('A1')), 'P0001', 'LMS:quiz_finished',
  'tugagan urinishga javob yozilmaydi');
select is(public.quiz_attempt_view(tests.v('A1')) -> 'questions' -> 1 -> 'answer', '["a", "c"]'::jsonb, 'topshirgandan keyin to''g''ri javob ko''rinadi');
insert into tests.ids select 'A2', public.start_quiz(tests.id('Q1'));
select lives_ok(format($$ select public.submit_quiz(%L, %L) $$, tests.v('A2'),
  jsonb_build_object(tests.qid('Q1', 0)::text, 'b', tests.qid('Q1', 1)::text, jsonb_build_array('c', 'a'),
                     tests.qid('Q1', 2)::text, 'Uch butun  O''N to''rt')), 'ikkinchi urinish');
select is((public.my_quiz(tests.id('Q1')) ->> 'best')::numeric, 10::numeric, 'eng yaxshi natija 10');
select is(public.my_quiz(tests.id('Q1')) ->> 'blocked', 'no_attempts', 'urinishlar tugadi');
select throws_ok($$ select public.start_quiz(tests.id('Q1')) $$, 'P0001', 'LMS:quiz_no_attempts', 'ortiqcha urinish yo''q');
reset role;

select is(tests.grade('Q1', 'S1'), 10::numeric, 'baholar jurnalida eng yaxshi natija');
select is(tests.sub_status('Q1', 'S1'), 'graded', 'natija baholangan');

-- Boshqa o'quvchi o'zganing urinishini ko'rmaydi
select tests.as_user('S2');
select throws_ok(format($$ select public.quiz_attempt_view(%L) $$, tests.v('A1')), 'P0001', 'LMS:not_found', 'boshqa o''quvchi urinishi yopiq');
select is((select count(*)::int from public.quiz_attempts), 0, 'RLS: boshqalarning urinishlari ko''rinmaydi');
reset role;

-- Guruhi kursga ulanmagan o'quvchi
select tests.as_user('S3');
select throws_ok($$ select public.start_quiz(tests.id('Q1')) $$, 'P0001', 'LMS:not_found', 'kursi yo''q o''quvchi testni ocholmaydi');
reset role;

-- ---------------------------------------------------------------------
-- 3. Ochiq savol: tekshirish navbati va qo'lda baholash; "never" — javoblar yashirin
-- ---------------------------------------------------------------------
select tests.as_user('S2');
insert into tests.ids select 'B1', public.start_quiz(tests.id('Q2'));
select is(public.submit_quiz(tests.v('B1'), jsonb_build_object(tests.qid('Q2', 0)::text, 'a', tests.qid('Q2', 1)::text, 'Qadamlar ketma-ketligi')) ->> 'status',
  'submitted', 'ochiq savolli test tekshirishga tushadi');
select ok(public.quiz_attempt_view(tests.v('B1')) -> 'questions' -> 0 -> 'answer' = 'null'::jsonb, '"never": to''g''ri javob ko''rsatilmaydi');
reset role;
select is(tests.sub_status('Q2', 'S2'), 'submitted', 'tekshirish navbatida');
select is(tests.grade('Q2', 'S2'), null, 'hali baho yo''q');

select tests.as_user('T_A1');
select is((public.quiz_results(tests.id('Q2')) ->> 'pending')::int, 1, 'natijalarda tekshirilmagan urinish');
select throws_ok(format($$ select public.grade_quiz_attempt(%L, '{}') $$, tests.v('B1')), 'P0001', 'LMS:score_required', 'ochiq savolga ball majburiy');
select throws_ok(format($$ select public.grade_quiz_attempt(%L, %L) $$, tests.v('B1'), jsonb_build_object(tests.qid('Q2', 1)::text, 5)),
  'P0001', 'LMS:score_out_of_range', 'savol balidan oshmaydi');
select is(public.grade_quiz_attempt(tests.v('B1'), jsonb_build_object(tests.qid('Q2', 1)::text, 3), 'Yaxshi'), 4::numeric, 'qo''lda baholash: 1 + 3');
select throws_ok($$ select public.grade_submission((select id from public.submissions where assignment_id = tests.id('Q2')), 'graded', 1) $$,
  'P0001', 'LMS:quiz_use_attempts', 'test natijasini oddiy baholash bilan o''zgartirib bo''lmaydi');
reset role;
select is(tests.grade('Q2', 'S2'), 4::numeric, 'jurnalga yozildi');
select is(tests.sub_status('Q2', 'S2'), 'graded', 'baholandi');

select tests.as_user('T_A2');
select throws_ok(format($$ select public.grade_quiz_attempt(%L, '{}') $$, tests.v('B1')), 'P0001', 'LMS:not_found', 'begona o''qituvchi baholay olmaydi');
select throws_ok($$ select public.quiz_results(tests.id('Q2')) $$, 'P0001', 'LMS:not_found', 'begona o''qituvchi natijalarni ko''rmaydi');
reset role;

-- Qulflash: urinish bor testning savollari o'zgarmaydi; nusxa olinadi
select tests.as_user('T_A1');
select throws_ok($$ select public.save_quiz(tests.id('Q2'), '[{"kind":"open","prompt":"x","points":1}]') $$, 'P0001', 'LMS:quiz_locked',
  'ishlangan test savollari qulflangan');
select throws_ok($$ update public.assignments set kind = 'task' where id = tests.id('Q2') $$, '42501', null, 'turini o''zgartirib bo''lmaydi (grant yo''q)');
select lives_ok($$ update public.assignments set max_attempts = 3, show_answers = 'after_submit' where id = tests.id('Q2') $$, 'test sozlamalari o''zgaradi');
insert into tests.ids select 'COPY', public.duplicate_quiz(tests.id('Q2'));
select is((select count(*)::int from public.quiz_questions where assignment_id = tests.v('COPY')), 2, 'nusxada savollar bor');
select is((select is_published from public.assignments where id = tests.v('COPY')), false, 'nusxa nashr qilinmagan');
-- Natijalar statistikasi
select is((select (q ->> 'full')::int from jsonb_array_elements(public.quiz_results(tests.id('Q1')) -> 'questions') q where (q ->> 'position')::int = 1), 1,
  'savol statistikasi: 2-savolga 1 ta to''liq javob');
-- Urinishni bekor qilish -> o'quvchiga qayta imkon
select throws_ok(format($$ select public.void_quiz_attempt(%L, ' ') $$, tests.v('A2')), 'P0001', 'LMS:invalid_input', 'sabab majburiy');
select lives_ok(format($$ select public.void_quiz_attempt(%L, 'texnik nosozlik') $$, tests.v('A2')), 'urinish bekor qilinadi');
reset role;
select is(tests.grade('Q1', 'S1'), 7::numeric, 'eng yaxshi natija qayta hisoblandi');
select is((select count(*)::int from public.audit_logs where action = 'quiz_attempts.void'), 1, 'bekor qilish auditda');
select tests.as_user('S1');
select is((public.my_quiz(tests.id('Q1')) ->> 'can_start')::boolean, true, 'bekor qilingandan keyin yana urinish mumkin');
reset role;

-- ---------------------------------------------------------------------
-- 4. Vaqt chegarasi va oyna
-- ---------------------------------------------------------------------
select tests.as_user('S1');
insert into tests.ids select 'C1', public.start_quiz(tests.id('Q3'));
select ok((tests.attempt(tests.v('C1'))).deadline_at between now() + interval '9 minutes' and now() + interval '11 minutes', 'muddat: 10 daqiqa');
reset role;
select tests.as_user('T_A1');
select lives_ok($$ select public.exam_open(tests.id('Q3'), 45) $$, 'imtihon vaqti yangilanadi');
reset role;
select ok((tests.attempt(tests.v('C1'))).deadline_at between now() + interval '44 minutes' and now() + interval '46 minutes', 'boshlangan urinish muddati ham uzaydi');
update public.quiz_attempts set started_at = now() - interval '20 minutes', deadline_at = now() - interval '10 minutes',
       answers = jsonb_build_object(tests.qid('Q3', 0)::text, '25')
 where id = tests.v('C1');
select tests.as_user('S1');
select is(public.save_quiz_answers(tests.v('C1'), '{}') ->> 'status', 'finished', 'vaqt tugagach javob yozilmaydi — urinish yakunlanadi');
reset role;
select is((tests.attempt(tests.v('C1'))).status::text, 'graded', 'vaqt tugaganda saqlangan javoblar bilan avtomatik topshirildi');
select is((tests.attempt(tests.v('C1'))).score, 1::numeric, 'saqlangan javob hisoblandi');
select tests.as_user('S1');
select ok(public.quiz_attempt_view(tests.v('C1')) -> 'questions' -> 0 -> 'answer' = 'null'::jsonb,
  '"after_close": test yopilmaguncha javob ko''rsatilmaydi');
reset role;

update public.assignments set opens_at = now() + interval '1 day', due_at = now() + interval '2 days' where id = tests.id('Q2');
select tests.as_user('S1');
select is(public.my_quiz(tests.id('Q2')) ->> 'blocked', 'not_open', 'hali ochilmagan');
select throws_ok($$ select public.start_quiz(tests.id('Q2')) $$, 'P0001', 'LMS:quiz_not_open', 'ochilish vaqtidan oldin boshlanmaydi');
reset role;
update public.assignments set opens_at = null, due_at = now() - interval '1 minute' where id = tests.id('Q2');
select tests.as_user('S1');
select throws_ok($$ select public.start_quiz(tests.id('Q2')) $$, 'P0001', 'LMS:quiz_closed', 'yopilgandan keyin boshlanmaydi');
reset role;

-- Boshqa markaz admini
select tests.as_user('ADM_B');
select throws_ok($$ select public.quiz_results(tests.id('Q1')) $$, 'P0001', 'LMS:not_found', 'boshqa markaz admini natijalarni ko''rmaydi');
select throws_ok(format($$ select public.quiz_attempt_view(%L) $$, tests.v('A1')), 'P0001', 'LMS:not_found', 'boshqa markaz admini urinishni ko''rmaydi');
reset role;
select tests.as_user('ADM_A');
select is(jsonb_array_length(public.quiz_results(tests.id('Q1')) -> 'students'), 2, 'admin kurs o''quvchilarini ko''radi');
reset role;

set local role anon;
select throws_ok($$ select public.start_quiz(tests.id('Q1')) $$, '42501', null, 'anon chaqira olmaydi');
reset role;

select throws_ok($$ update public.assignments set kind = 'task' where id = tests.id('Q2') $$, 'P0001', 'LMS:quiz_kind_locked',
  'ishlangan test turini hatto postgres ham o''zgartira olmaydi');

-- Qisqa javobni solishtirish
select is(private.quiz_norm('  Salom   Dunyo '), 'salom dunyo', 'qisqa javob: harf va bo''sh joy');
select is(private.quiz_norm('3,50'), private.quiz_norm('3.5'), 'son: 3,50 = 3.5');

-- Javoblarni yigʻish (eksport)
select tests.as_user('S1');
select throws_ok($$ select public.quiz_answers_export(tests.id('Q1')) $$, 'P0001', 'LMS:not_found', 'oʻquvchi javoblarni yigʻa olmaydi');
select tests.as_user('T_A1');
select is(jsonb_array_length(public.quiz_answers_export(tests.id('Q1')) -> 'students'), 1, 'har oʻquvchidan bitta urinish');
select is((public.quiz_answers_export(tests.id('Q1')) -> 'students' -> 0 ->> 'score')::numeric,
          (select max(score) from public.quiz_attempts where assignment_id = tests.id('Q1') and voided_at is null), 'eng yaxshi urinish olinadi');
select ok(public.quiz_answers_export(tests.id('Q1')) -> 'questions' -> 0 ? 'answer', 'xodim toʻgʻri javobni koʻradi');
reset role;

select * from finish();
rollback;
