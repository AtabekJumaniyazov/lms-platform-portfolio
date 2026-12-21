-- =====================================================================
-- LMS · 10-bosqich: dasturlash arenasi (pgTAP). Oxirida ROLLBACK.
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
    when 'QZ'    then '60000000-0000-4000-8000-000000000001'
    when 'SET'   then '70000000-0000-4000-8000-000000000001'
    when 'P1'    then '80000000-0000-4000-8000-000000000001'
    when 'P2'    then '80000000-0000-4000-8000-000000000002'
    when 'P3'    then '80000000-0000-4000-8000-000000000003'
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
create table tests.ids (k text primary key, v uuid);
create table tests.vals (k text primary key, j jsonb);
grant select, insert, update on tests.ids, tests.vals to public;
create function tests.v(p_key text) returns uuid language sql stable as $$ select v from tests.ids where k = p_key $$;
create function tests.j(p_key text) returns jsonb language sql stable as $$ select j from tests.vals where k = p_key $$;
-- Tezlik cheklovini (bitta tranzaksiyada now() o'zgarmaydi) testda tiklash
create function tests.cool(p_student text) returns void language sql security definer set search_path = '' as $$
  update public.arena_profiles set last_submit_at = null, last_run_at = null where student_id = tests.id(p_student);
  update public.arena_violations set created_at = created_at - interval '1 minute';
$$;
create function tests.profile(p_student text) returns public.arena_profiles language sql stable security definer set search_path = '' as $$
  select * from public.arena_profiles where student_id = tests.id(p_student)
$$;
create function tests.session(p_id uuid) returns public.arena_sessions language sql stable security definer set search_path = '' as $$
  select * from public.arena_sessions where id = p_id
$$;
-- Server tekshiruvi (service_role) taqlidi
create function tests.judge(p_sub uuid, p_status text) returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform tests.as_role('service_role');
  r := public.arena_finish_submission(p_sub, p_status, case when p_status = 'accepted' then 3 else 1 end, 3);
  reset role;
  return r;
end $$;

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
insert into public.courses (id, organization_id, title, status) values (tests.id('C1'), tests.id('orgA'), 'Dasturlash', 'published');
insert into public.course_groups (course_id, group_id) values (tests.id('C1'), tests.id('G1'));
insert into public.course_teachers (course_id, teacher_id) values (tests.id('C1'), tests.id('T_A1'));
insert into public.modules (id, course_id, title) values (tests.id('M1'), tests.id('C1'), 'Beginner');
insert into public.topics (id, module_id, title) values (tests.id('TP1'), tests.id('M1'), 'Darslik');
insert into public.lessons (id, topic_id, title, video_provider, is_published, body)
values (tests.id('L1'), tests.id('TP1'), 'Darslik', 'none', true, '# Darslik');
insert into public.assignments (id, lesson_id, title, is_published, kind, max_attempts, show_answers, questions_per_attempt)
values (tests.id('QZ'), tests.id('L1'), 'Mavzu testi', true, 'quiz', 5, 'after_submit', 2);

-- ---------------------------------------------------------------------
-- 1. Savollar bazasi: 4 ta savoldan tasodifiy 2 ta
-- ---------------------------------------------------------------------
select tests.as_user('T_A1');
select throws_ok($$ select public.save_quiz(tests.id('QZ'), '[
  {"kind":"single","prompt":"a","points":1,"options":[{"id":"a","text":"1"},{"id":"b","text":"2"}],"answer":["a"]},
  {"kind":"single","prompt":"b","points":2,"options":[{"id":"a","text":"1"},{"id":"b","text":"2"}],"answer":["a"]}]') $$,
  'P0001', 'LMS:quiz_pool_points', 'bazada ballar teng bo''lishi shart');
select is(public.save_quiz(tests.id('QZ'), (
  select jsonb_agg(jsonb_build_object('kind','single','prompt','Savol '||i,'points',5,
         'options', '[{"id":"a","text":"ha"},{"id":"b","text":"yo''q"}]'::jsonb, 'answer', '["a"]'::jsonb))
    from generate_series(1, 4) i)), 10::numeric, 'max_score = 2 x 5');
reset role;

insert into public.arena_sets (id, course_id, lesson_id, quiz_assignment_id, slug, title, quiz_pass_percent, session_goal, lock_after_violations, is_published)
values (tests.id('SET'), tests.id('C1'), tests.id('L1'), tests.id('QZ'), 'beginner', 'Beginner', 60, 2, 2, true);
insert into public.arena_problems (id, set_id, position, code, title, statement, samples, hint, xp, coins) values
  (tests.id('P1'), tests.id('SET'), 0, 'Begin 1', 'Kvadrat', 'Perimetr', '[{"input":"4","output":"16"}]', '4*a', 10, 5),
  (tests.id('P2'), tests.id('SET'), 1, 'Begin 2', 'Yuza', 'Yuza', '[{"input":"2","output":"4"}]', 'a*a', 10, 5),
  (tests.id('P3'), tests.id('SET'), 2, 'Begin 3', 'Uchinchi', 'X', '[]', null, 20, 10);
insert into public.arena_tests (problem_id, position, input, output) values
  (tests.id('P1'), 0, '1', '4'), (tests.id('P1'), 1, '10', '40');

select is((select organization_id from public.arena_problems where id = tests.id('P1')), tests.id('orgA'), 'masala org to''ldiriladi');

-- ---------------------------------------------------------------------
-- 2. Ko'rinish va maxfiylik
-- ---------------------------------------------------------------------
select tests.as_user('S1');
select is((select count(*)::int from public.arena_problems), 0, 'o''quvchi masalalar jadvalini (maslahat bilan) bevosita o''qiy olmaydi');
select throws_ok($$ select count(*) from public.arena_tests $$, '42501', null, 'yashirin testlar yopiq');
select is((select count(*)::int from public.arena_sets), 1, 'o''quvchi nashr qilingan mavzuni ko''radi');
select throws_ok($$ select public.arena_judge_payload(tests.id('P1')) $$, '42501', null, 'payload faqat server uchun');
select throws_ok(format($$ select public.arena_finish_submission(%L, 'accepted', 1, 1) $$, tests.id('P1')), '42501', null,
                 'natijani o''quvchi yoza olmaydi');
insert into tests.vals values ('ov', public.arena_overview());
select is((tests.j('ov') -> 'sets' -> 0 -> 'gate' ->> 'problems_open')::boolean, false, 'darslik va testsiz masalalar yopiq');
insert into tests.vals values ('sv', public.arena_set_view(tests.id('SET')));
select ok((tests.j('sv') -> 'problems' -> 0 -> 'detail') = 'null'::jsonb, 'yopiq bosqichda shart berilmaydi');
select throws_ok($$ select public.arena_start_session(tests.id('SET')) $$, 'P0001', 'LMS:arena_gate', 'bosqichsiz sessiya yo''q');
reset role;

select tests.as_user('S3');
select throws_ok($$ select public.arena_set_view(tests.id('SET')) $$, 'P0001', 'LMS:not_found', 'kursga ulanmagan o''quvchi ko''rmaydi');
reset role;
select tests.as_user('T_A2');
select is((select count(*)::int from public.arena_problems), 0, 'begona o''qituvchi masalalarni ko''rmaydi');
reset role;
select tests.as_user('T_A1');
select is((select count(*)::int from public.arena_problems), 3, 'kurs o''qituvchisi masalalarni ko''radi');
select throws_ok($$ select count(*) from public.arena_tests $$, '42501', null, 'o''qituvchiga ham testlar REST orqali yopiq');
reset role;

-- ---------------------------------------------------------------------
-- 3. Darslik -> test -> masalalar
-- ---------------------------------------------------------------------
insert into public.lesson_progress (lesson_id, student_id, completed_at)
values (tests.id('L1'), tests.id('S1'), now()), (tests.id('L1'), tests.id('S2'), now());
select tests.as_user('S1');
select is((public.arena_overview() -> 'sets' -> 0 -> 'gate' ->> 'lesson_done')::boolean, true, 'darslik o''tildi');
insert into tests.ids values ('att', public.start_quiz(tests.id('QZ')));
select is(cardinality((select question_ids from public.quiz_attempts where id = tests.v('att'))), 2, 'urinishda 2 ta tasodifiy savol');
select public.submit_quiz(tests.v('att'), (
  select jsonb_object_agg(q::text, '"a"'::jsonb) from unnest((select question_ids from public.quiz_attempts where id = tests.v('att'))) q));
select is((public.arena_overview() -> 'sets' -> 0 -> 'gate' ->> 'quiz_passed')::boolean, true, 'test 10/10 — o''tdi');
select is((public.arena_overview() -> 'sets' -> 0 -> 'gate' ->> 'quiz_max')::numeric, 10::numeric, 'test max 10');

-- Sessiyasiz yuborish yo'q
select throws_ok($$ select public.arena_begin_submission(tests.id('P1'), 'python', 'print(1)') $$, 'P0001', 'LMS:arena_no_session',
                 'sessiyasiz yuborib bo''lmaydi');
insert into tests.ids values ('ses', public.arena_start_session(tests.id('SET')));
select is(public.arena_start_session(tests.id('SET')), tests.v('ses'), 'qayta boshlash o''sha sessiyani qaytaradi');
select is((tests.session(tests.v('ses'))).goal, 2::smallint, 'maqsad = min(session_goal, qolgan)');
insert into tests.vals values ('sv2', public.arena_set_view(tests.id('SET')));
select ok(tests.j('sv2') -> 'problems' -> 0 -> 'detail' ->> 'statement' = 'Perimetr', '1-masala ochiq');
select ok((tests.j('sv2') -> 'problems' -> 1 -> 'detail') = 'null'::jsonb, '2-masala qulflangan');
select ok((tests.j('sv2') -> 'problems' -> 0 -> 'detail' -> 'hint') = 'null'::jsonb, 'maslahat yopiq');
select throws_ok($$ select public.arena_begin_submission(tests.id('P2'), 'python', 'print(1)') $$, 'P0001', 'LMS:arena_problem_locked',
                 'keyingi masala qulflangan');
select throws_ok($$ select public.arena_begin_submission(tests.id('P1'), 'ruby', 'print(1)') $$, 'P0001', 'LMS:invalid_input', 'til tekshiruvi');
select throws_ok($$ select public.arena_exit(tests.v('ses')) $$, 'P0001', 'LMS:arena_exit_locked', 'maqsadsiz chiqib bo''lmaydi');

-- Xato urinish
insert into tests.ids values ('b1', public.arena_begin_submission(tests.id('P1'), 'python', 'print(4)'));
select throws_ok($$ select public.arena_begin_submission(tests.id('P1'), 'python', 'print(5)') $$, 'P0001', 'LMS:arena_busy',
                 'tekshirilayotgan yuborish bor');
reset role;
select is(tests.judge(tests.v('b1'), 'wrong_answer') ->> 'status', 'wrong_answer', 'xato natija yozildi');
select is((tests.judge(tests.v('b1'), 'accepted') ->> 'duplicate')::boolean, true, 'natija ikki marta yozilmaydi');
select tests.as_role('service_role');
select is(jsonb_array_length(public.arena_judge_payload(tests.v('b1')) -> 'tests'), 3, 'payload: 1 namuna + 2 yashirin test');
reset role;
select tests.as_user('S1');
select throws_ok($$ select public.arena_begin_submission(tests.id('P1'), 'python', 'print(5)') $$, 'P0001', 'LMS:arena_rate',
                 '8 soniyalik cheklov');
reset role;
select tests.cool('S1');

-- Maslahat: tangasiz sotib olib bo'lmaydi
select tests.as_user('S1');
select throws_ok($$ select public.arena_unlock_hint(tests.id('P1')) $$, 'P0001', 'LMS:arena_no_coins', 'tanga yetarli emas');
-- To'g'ri yechim
insert into tests.ids values ('b2', public.arena_begin_submission(tests.id('P1'), 'cpp', 'int main(){}'));
reset role;
insert into tests.vals values ('r2', tests.judge(tests.v('b2'), 'accepted'));
select is((tests.j('r2') ->> 'new_solve')::boolean, true, 'yangi yechim');
select is((tests.j('r2') ->> 'first_try')::boolean, false, 'birinchi urinish emas');
select is((tests.j('r2') ->> 'xp')::int, 10, 'XP = 10');
select is((tests.j('r2') ->> 'streak')::int, 1, 'streak 1');
select ok(tests.j('r2') -> 'badges' ? 'first_solve', 'birinchi yechim nishoni');
select is((tests.profile('S1')).coins, 10, 'tanga: 5 + nishon 5');
select is((tests.session(tests.v('ses'))).solved_count, 1::smallint, 'sessiyada 1 ta yechildi');

-- Maslahatni sotib olish (15 tanga) — yetmaydi (10); keyin sovrin
select tests.as_user('T_A1');
select lives_ok($$ select public.arena_award(tests.id('S1'), tests.id('C1'), 20, 'Faol ishtirok') $$, 'o''qituvchi sovrin beradi');
select throws_ok($$ select public.arena_award(tests.id('S3'), tests.id('C1'), 20, 'x x') $$, 'P0001', 'LMS:not_found',
                 'nazoratdan tashqari o''quvchiga yo''q');
reset role;
select is((tests.profile('S1')).coins, 30, 'sovrin qo''shildi');
select tests.cool('S1');
select tests.as_user('S1');
select is(public.arena_unlock_hint(tests.id('P2')), 'a*a', 'maslahat ochildi');
select is((tests.profile('S1')).coins, 15, '15 tanga yechildi');
select is(public.arena_unlock_hint(tests.id('P2')), 'a*a', 'qayta ochish bepul');
select throws_ok($$ select public.arena_unlock_hint(tests.id('P3')) $$, 'P0001', 'LMS:not_found', 'qulfdagi masala maslahati yo''q');

-- Qoidabuzarlik va bloklash (chegara 2)
select is((public.arena_violation(tests.v('ses'), 'blur') ->> 'locked')::boolean, false, '1-qoidabuzarlik — ogohlantirish');
select is((public.arena_violation(tests.v('ses'), 'hidden') ->> 'strikes')::int, 1, '3 soniyada takror — bitta hisob');
reset role;
select tests.cool('S1');
select tests.as_user('S1');
select is((public.arena_violation(tests.v('ses'), 'fullscreen_exit') ->> 'locked')::boolean, true, '2-qoidabuzarlik — blok');
select throws_ok($$ select public.arena_begin_submission(tests.id('P2'), 'python', 'print(1)') $$, 'P0001', 'LMS:arena_locked',
                 'bloklangan sessiyada yuborib bo''lmaydi');
select is(public.arena_unlock(tests.v('ses'), '1234'), false, 'kod o''rnatilmagan — ochilmaydi');
reset role;

select tests.as_user('T_A2');
select throws_ok($$ select public.arena_set_group_code(tests.id('G1'), '1234') $$, 'P0001', 'LMS:not_found', 'begona o''qituvchi kod qo''ya olmaydi');
reset role;
select tests.as_user('T_A1');
select throws_ok($$ select public.arena_set_group_code(tests.id('G1'), '12') $$, 'P0001', 'LMS:invalid_input', 'kod juda qisqa');
select lives_ok($$ select public.arena_set_group_code(tests.id('G1'), 'Kod2026') $$, 'o''qituvchi guruh kodini o''rnatadi');
select is((public.arena_group_codes_status(tests.id('C1')) -> 0 ->> 'has_code')::boolean, true, 'kod holati');
select ok(public.arena_group_codes_status(tests.id('C1'))::text not like '%$2%', 'xesh qaytmaydi');
reset role;
select tests.as_user('S1');
select throws_ok($$ select count(*) from public.arena_group_codes $$, '42501', null, 'kod xeshlari yopiq');
select is(public.arena_unlock(tests.v('ses'), 'xato'), false, 'xato kod');
select is(public.arena_unlock(tests.v('ses'), 'Kod2026'), true, 'to''g''ri kod ochadi');
select is((tests.session(tests.v('ses'))).strikes, 0::smallint, 'ogohlantirishlar nolga tushdi');
select is((tests.session(tests.v('ses'))).violations, 2::smallint, 'jami qoidabuzarliklar saqlanadi');
-- Kod urinishlarini cheklash
select public.arena_exit(tests.v('ses'), 'x1'), public.arena_exit(tests.v('ses'), 'x2'), public.arena_exit(tests.v('ses'), 'x3'),
       public.arena_exit(tests.v('ses'), 'x4');
select is(public.arena_exit(tests.v('ses'), 'x5'), 'wrong_code', 'xato kod chiqarmaydi');
select throws_ok($$ select public.arena_exit(tests.v('ses'), 'Kod2026') $$, 'P0001', 'LMS:arena_code_rate', '5 xatodan keyin kutish');
reset role;

-- O'qituvchi nazorati
select tests.as_user('T_A1');
insert into tests.vals values ('mx', public.arena_matrix(tests.id('SET')));
select is(jsonb_array_length(tests.j('mx') -> 'students'), 2, 'matritsa: guruhdagi 2 o''quvchi');
select is((select (s -> 'cells' -> tests.id('P1')::text ->> 'solved')::boolean
             from jsonb_array_elements(tests.j('mx') -> 'students') s where s ->> 'id' = tests.id('S1')::text), true,
          'yechilgan masala o''qituvchiga ko''rinadi');
select is((select count(*)::int from public.arena_submissions), 2, 'o''qituvchi yuborishlarni (kod bilan) ko''radi');
select is((select count(*)::int from public.arena_violations), 3, 'qoidabuzarliklar jurnali');
reset role;
select tests.as_user('S2');
select is((select count(*)::int from public.arena_submissions), 0, 'boshqa o''quvchi kodini ko''rmaydi');
select throws_ok($$ select public.arena_matrix(tests.id('SET')) $$, 'P0001', 'LMS:not_found', 'o''quvchiga matritsa yo''q');
reset role;
select tests.as_user('ADM_B');
select throws_ok($$ select public.arena_matrix(tests.id('SET')) $$, 'P0001', 'LMS:not_found', 'boshqa markaz admini ko''rmaydi');
reset role;

-- Ikkinchi masala -> maqsadga yetib chiqish
select tests.cool('S1');
select tests.as_user('S1');
insert into tests.ids values ('b3', public.arena_begin_submission(tests.id('P2'), 'java', 'class Main{}'));
reset role;
insert into tests.vals values ('r3', tests.judge(tests.v('b3'), 'accepted'));
select is((tests.j('r3') ->> 'first_try')::boolean, true, 'birinchi urinishda');
select is((tests.j('r3') ->> 'xp')::int, 15, 'XP 10 + 50% bonus');
select ok(tests.j('r3') -> 'badges' ? 'bilingual', 'ikki tilda yechgan — nishon');
select is((tests.j('r3') ->> 'session_solved')::int, 2, 'sessiya maqsadi bajarildi');
select tests.as_user('S1');
select is(public.arena_exit(tests.v('ses')), 'goal', 'maqsad bajarilgach chiqish');
select is((public.arena_overview() -> 'active_session'), 'null'::jsonb, 'faol sessiya yo''q');

-- Do'kon
select throws_ok($$ select public.arena_equip('avatar-crown') $$, 'P0001', 'LMS:not_found', 'sotib olinmagan narsani kiyib bo''lmaydi');
select throws_ok($$ select public.arena_buy('avatar-fox') $$, 'P0001', 'LMS:arena_owned', 'bepul avatar sotilmaydi');
select lives_ok($$ select public.arena_buy('avatar-cat') $$, 'avatar sotib olindi');
select throws_ok($$ select public.arena_buy('avatar-crown') $$, 'P0001', 'LMS:arena_no_coins', 'tanga yetmaydi');
select lives_ok($$ select public.arena_equip('avatar-cat') $$, 'avatar kiyildi');
select is((tests.profile('S1')).avatar, 'avatar-cat', 'profil avatari');

-- Reyting
select is(jsonb_array_length(public.arena_leaderboard(tests.id('C1'), 'all')), 2, 'reyting: guruhdagilar');
select is((public.arena_leaderboard(tests.id('C1'), 'week') -> 0 ->> 'xp')::int, 25, 'haftalik XP birinchi o''rinda');
reset role;
select tests.as_user('S3');
select throws_ok($$ select public.arena_leaderboard(tests.id('C1'), 'all') $$, 'P0001', 'LMS:not_found', 'begona kurs reytingi yopiq');
reset role;

-- Xodim sessiyani yakunlaydi
select tests.as_user('S2');
insert into tests.ids values ('att2', public.start_quiz(tests.id('QZ')));
select public.submit_quiz(tests.v('att2'), (
  select jsonb_object_agg(q::text, '"b"'::jsonb) from unnest((select question_ids from public.quiz_attempts where id = tests.v('att2'))) q));
select throws_ok($$ select public.arena_start_session(tests.id('SET')) $$, 'P0001', 'LMS:arena_gate', 'test o''tilmasa masalalar yopiq');
insert into tests.ids values ('att3', public.start_quiz(tests.id('QZ')));
select public.submit_quiz(tests.v('att3'), (
  select jsonb_object_agg(q::text, '"a"'::jsonb) from unnest((select question_ids from public.quiz_attempts where id = tests.v('att3'))) q));
insert into tests.ids values ('ses2', public.arena_start_session(tests.id('SET')));
reset role;
select tests.as_user('T_A1');
select lives_ok(format($$ select public.arena_staff_session(%L, 'end') $$, tests.v('ses2')), 'o''qituvchi sessiyani yakunlaydi');
reset role;
select is((tests.session(tests.v('ses2'))).exit_reason, 'staff', 'sabab: xodim');

-- Ustun huquqlari: o'quvchi profil/sessiyani to'g'ridan-to'g'ri o'zgartira olmaydi
select tests.as_user('S1');
select throws_ok($$ update public.arena_profiles set coins = 9999 $$, '42501', null, 'tangani qo''lda o''zgartirib bo''lmaydi');
select throws_ok($$ update public.arena_sessions set solved_count = 50 $$, '42501', null, 'sessiyani qo''lda o''zgartirib bo''lmaydi');
select throws_ok($$ insert into public.arena_progress (problem_id, student_id, set_id, course_id, organization_id, solved_at)
                    values (tests.id('P3'), tests.id('S1'), tests.id('SET'), tests.id('C1'), tests.id('orgA'), now()) $$,
                 '42501', null, 'yechimni qo''lda yozib bo''lmaydi');
reset role;

-- Mazmun paketini import qilish
insert into tests.vals values ('pack', '{"key":"t","version":1,"course":{"title":"Paket kursi","description":"d"},"sets":[{"slug":"intro","title":"Kirish","position":0,"description":"x",
  "lesson":{"title":"Darslik","body":"# Matn"},
  "quiz":{"title":"Mavzu testi","questions_per_attempt":1,"max_attempts":3,"time_limit_minutes":10,"shuffle_options":true,
          "questions":[{"kind":"single","prompt":"1+1","points":1,"options":[{"id":"a","text":"2"},{"id":"b","text":"3"}],"answer":["a"]},
                       {"kind":"single","prompt":"2+2","points":1,"options":[{"id":"a","text":"4"},{"id":"b","text":"5"}],"answer":["a"]}]},
  "problems":[{"code":"A1","title":"Yigindi","statement":"a+b","samples":[{"input":"1 2","output":"3"}],"checker":"exact","tests":[{"input":"2 2","output":"4"},{"input":"5 5","output":"10"}],"xp":10,"coins":5},
              {"code":"A2","title":"Kopaytma","statement":"a*b","samples":[],"tests":[{"input":"2 3","output":"6"}],"constraint_rule":{"forbid_words":["if"],"message":"if yoq"}}]}]}');
select tests.as_user('T_A1');
select throws_ok($$ select public.arena_import_pack(tests.j('pack')) $$, '42501', null, 'o''qituvchi paket import qila olmaydi');
reset role;
select tests.as_user('ADM_A');
select is((public.arena_import_pack(tests.j('pack')) ->> 'problems')::int, 2, 'paket import qilindi');
select is((public.arena_import_pack(tests.j('pack')) ->> 'course_created')::boolean, false, 'qayta import — o''sha kurs');
select is((public.arena_pack_status('Paket kursi') ->> 'sets')::int, 1, 'paket holati');
reset role;
select is((select count(*)::int from public.arena_tests t join public.arena_problems p on p.id = t.problem_id
            join public.arena_sets s on s.id = p.set_id where s.slug = 'intro'), 3, 'testlar takrorlanmadi');
select is((select a.max_score from public.assignments a join public.courses c on c.id = a.course_id where c.title = 'Paket kursi'), 1.00::numeric, 'test bali: 1 savol x 1');
select is((select count(*)::int from public.modules m join public.courses c on c.id = m.course_id where c.title = 'Paket kursi'), 1, 'modul bitta');

-- Testda til tanlash
insert into public.assignments (id, lesson_id, title, is_published, kind, max_attempts, show_answers, questions_per_attempt)
values ('60000000-0000-4000-8000-0000000000aa', tests.id('L1'), 'Tilli test', true, 'quiz', 5, 'after_submit', 2);
select tests.as_user('T_A1');
select is(public.save_quiz('60000000-0000-4000-8000-0000000000aa', (
  select jsonb_agg(jsonb_build_object('kind','single','prompt', l || ' ' || i,'points',1,'language', nullif(l, 'umumiy'),
         'options', '[{"id":"a","text":"ha"},{"id":"b","text":"yo''q"}]'::jsonb, 'answer', '["a"]'::jsonb))
    from unnest(array['python','python','cpp','cpp','cpp','umumiy']) with ordinality t(l, i))), 2::numeric, 'tilli baza: max = 2 savol');
select throws_ok($$ select public.save_quiz('60000000-0000-4000-8000-0000000000aa', '[{"kind":"single","prompt":"x","points":1,"language":"ruby","options":[{"id":"a","text":"1"},{"id":"b","text":"2"}],"answer":["a"]}]') $$,
  'P0001', 'LMS:invalid_input', 'noma''lum til');
reset role;
select tests.as_user('S1');
select is(public.my_quiz('60000000-0000-4000-8000-0000000000aa') -> 'languages', '["cpp", "python"]'::jsonb, 'tillar ro''yxati');
select throws_ok($$ select public.start_quiz('60000000-0000-4000-8000-0000000000aa') $$, 'P0001', 'LMS:quiz_language', 'til tanlanmasa boshlanmaydi');
select throws_ok($$ select public.start_quiz('60000000-0000-4000-8000-0000000000aa', 'java') $$, 'P0001', 'LMS:quiz_language', 'bazada yo''q til');
insert into tests.ids values ('lt', public.start_quiz('60000000-0000-4000-8000-0000000000aa', 'python'));
reset role;
select is((select language from public.quiz_attempts where id = tests.v('lt')), 'python', 'urinish tili saqlandi');
select ok((select bool_and(q.language is null or q.language = 'python') from public.quiz_questions q
            where q.id = any ((select question_ids from public.quiz_attempts where id = tests.v('lt'))::uuid[])), 'faqat python va umumiy savollar');
select is((select cardinality(question_ids) from public.quiz_attempts where id = tests.v('lt')), 2, 'urinishda 2 savol');

-- =====================================================================
-- Natijalarni tozalash (super admin)
-- =====================================================================
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-4000-8000-0000000000f1', 'owner@lms.local', '{"lms_role":"super_admin","full_name":"Platforma egasi","must_change_password":false}');
insert into public.arena_sets (id, course_id, slug, title, position, is_published)
values ('70000000-0000-4000-8000-0000000000f2', tests.id('C1'), 'for', 'For', 5, true);
insert into public.arena_problems (id, set_id, position, code, title, statement, samples, xp, coins)
values ('80000000-0000-4000-8000-0000000000f3', '70000000-0000-4000-8000-0000000000f2', 0, 'For 1', 'Sikl', 'x', '[]', 30, 12);
insert into public.arena_progress (problem_id, student_id, set_id, course_id, organization_id, attempts, solved_at)
values ('80000000-0000-4000-8000-0000000000f3', tests.id('S1'), '70000000-0000-4000-8000-0000000000f2', tests.id('C1'), tests.id('orgA'), 1, now());
insert into public.arena_submissions (problem_id, set_id, student_id, course_id, organization_id, language, source, status, xp_awarded, coins_awarded)
values ('80000000-0000-4000-8000-0000000000f3', '70000000-0000-4000-8000-0000000000f2', tests.id('S1'), tests.id('C1'), tests.id('orgA'), 'python', 'print(1)', 'accepted', 30, 12);
select private.arena_profile(tests.id('S1'));
update public.arena_profiles set xp = xp + 30, coins = coins + 12 where student_id = tests.id('S1');
insert into tests.vals values ('before', (select to_jsonb(ap) from public.arena_profiles ap where student_id = tests.id('S1')));
insert into tests.vals values ('s2_before', jsonb_build_object(
  'progress', (select count(*) from public.arena_progress where student_id = tests.id('S2')),
  'subs', (select count(*) from public.arena_submissions where student_id = tests.id('S2')),
  'quiz', (select count(*) from public.quiz_attempts where student_id = tests.id('S2'))));
insert into tests.vals values ('set0_before', to_jsonb((select count(*) from public.arena_progress where student_id = tests.id('S1') and set_id = tests.id('SET'))));

select tests.as_user('ADM_A');
select throws_ok($$ select public.arena_reset_student(tests.id('S1'), '70000000-0000-4000-8000-0000000000f2', true) $$, '42501', null, 'markaz admini tozalay olmaydi');
select throws_ok($$ select public.arena_reset_scope(tests.id('S1')) $$, '42501', null, 'markaz admini ko''ra olmaydi');
reset role;
select tests.as_user('S1');
select throws_ok($$ select public.arena_reset_student(tests.id('S1'), '70000000-0000-4000-8000-0000000000f2', true) $$, '42501', null, 'o''quvchi o''zini tozalay olmaydi');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
set local role authenticated;
select ok(jsonb_array_length(public.arena_reset_scope(tests.id('S1')) -> 'sets') >= 2, 'scope: o''quvchi mavzulari');
select throws_ok($$ select public.arena_reset_scope(tests.id('T_A1')) $$, 'P0002', null, 'o''qituvchi — o''quvchi emas');
insert into tests.vals values ('pre', public.arena_reset_student(tests.id('S1'), '70000000-0000-4000-8000-0000000000f2'));
reset role;
select is((tests.j('pre') ->> 'applied')::boolean, false, 'oldindan ko''rish');
select is((tests.j('pre') ->> 'solved')::int, 1, 'oldindan: 1 yechilgan');
select is((tests.j('pre') ->> 'xp')::int, 30, 'oldindan: 30 XP');
select is((tests.j('pre') ->> 'coins')::int, 12, 'oldindan: 12 tanga');
select is((select count(*)::int from public.arena_progress where set_id = '70000000-0000-4000-8000-0000000000f2'), 1, 'oldindan ko''rish hech narsani o''zgartirmadi');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
set local role authenticated;
insert into tests.vals values ('done', public.arena_reset_student(tests.id('S1'), '70000000-0000-4000-8000-0000000000f2', true));
reset role;
select is((select count(*)::int from public.arena_progress where student_id = tests.id('S1') and set_id = '70000000-0000-4000-8000-0000000000f2'), 0, 'For progressi tozalandi');
select is((select count(*)::int from public.arena_submissions where student_id = tests.id('S1') and set_id = '70000000-0000-4000-8000-0000000000f2'), 0, 'For yechimlari tozalandi');
select is((select count(*)::int from public.arena_progress where student_id = tests.id('S1') and set_id = tests.id('SET')), (tests.j('set0_before'))::text::int, 'oldingi mavzu (Beginner) saqlandi');
select is((select xp from public.arena_profiles where student_id = tests.id('S1')), (tests.j('before') ->> 'xp')::int - 30, 'XP 30 ga kamaydi');
select is((select coins from public.arena_profiles where student_id = tests.id('S1')), (tests.j('before') ->> 'coins')::int - 12, 'tangalar 12 ga kamaydi');
select is((select xp_delta from public.arena_ledger where student_id = tests.id('S1') and reason = 'reset' order by id desc limit 1), -30, 'daftarda reset yozuvi');
select is((select count(*)::int from public.audit_logs where action = 'arena_progress.reset' and entity_id = tests.id('S1')::text), 1, 'audit yozildi');

-- Butun kursdan: darslik belgisi va test urinishlari ham tozalanadi
insert into public.lesson_progress (lesson_id, student_id, course_id, organization_id, completed_at)
values (tests.id('L1'), tests.id('S1'), tests.id('C1'), tests.id('orgA'), now())
on conflict (lesson_id, student_id) do update set completed_at = now();
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
set local role authenticated;
insert into tests.vals values ('all', public.arena_reset_student(tests.id('S1'), tests.id('SET'), true));
reset role;
select is((select completed_at from public.lesson_progress where lesson_id = tests.id('L1') and student_id = tests.id('S1')), null, 'darslik belgisi olib tashlandi');
select is((select count(*)::int from public.quiz_attempts where assignment_id = tests.id('QZ') and student_id = tests.id('S1')), 0, 'test urinishlari tozalandi');
select is((select count(*)::int from public.submissions where assignment_id = tests.id('QZ') and student_id = tests.id('S1')), 0, 'test topshiriqlari tozalandi');
select is((select count(*)::int from public.arena_progress where student_id = tests.id('S1') and course_id = tests.id('C1')), 0, 'kursdagi barcha progress tozalandi');
select ok((select coins >= 0 and xp >= 0 from public.arena_profiles where student_id = tests.id('S1')), 'XP va tanga manfiy emas');
select is(jsonb_build_object(
  'progress', (select count(*) from public.arena_progress where student_id = tests.id('S2')),
  'subs', (select count(*) from public.arena_submissions where student_id = tests.id('S2')),
  'quiz', (select count(*) from public.quiz_attempts where student_id = tests.id('S2'))), tests.j('s2_before'), 'boshqa o''quvchiga tegilmadi');
select ok((tests.j('s2_before') ->> 'progress')::int + (tests.j('s2_before') ->> 'subs')::int + (tests.j('s2_before') ->> 'quiz')::int > 0, 'S2 da solishtirish uchun ma''lumot bor');

-- Darslikni kamida 20 daqiqa oʻqish va test darvozasi
select is((select min_read_minutes::int from public.lessons where id = tests.id('L1')), 20, 'arena darsligiga 20 daqiqa qoʻyildi');
select tests.as_user('S1');
select throws_ok($$ select public.start_quiz(tests.id('QZ')) $$, 'P0001', 'LMS:quiz_lesson_first', 'darsliksiz test boshlanmaydi');
select lives_ok($$ select public.record_lesson_progress(tests.id('L1'), null, null) $$, 'darslik ochildi');
select throws_ok($$ select public.complete_lesson(tests.id('L1')) $$, 'P0001', 'LMS:lesson_min_time', '20 daqiqadan oldin yakunlab boʻlmaydi');
reset role;
update public.lesson_progress set first_viewed_at = now() - interval '21 minutes'
 where lesson_id = tests.id('L1') and student_id = tests.id('S1');
select tests.as_user('S1');
select lives_ok($$ select public.complete_lesson(tests.id('L1')) $$, '20 daqiqadan keyin yakunlanadi');
select lives_ok($$ select public.complete_lesson(tests.id('L1')) $$, 'qayta yakunlash xato bermaydi');
select lives_ok($$ select public.start_quiz(tests.id('QZ')) $$, 'darslikdan keyin test boshlanadi');
reset role;
update public.lessons set min_read_minutes = null where id = tests.id('L1');

-- Super admin: oʻqish vaqtini sozlash
update public.lessons set min_read_minutes = 20 where id = tests.id('L1');
update public.lesson_progress set completed_at = null, first_viewed_at = now()
 where lesson_id = tests.id('L1') and student_id = tests.id('S1');
select tests.as_user('S1');
select is(public.my_lesson_read_minutes(tests.id('L1')), 20, 'oʻquvchi standart vaqtni koʻradi');
select throws_ok($$ select public.set_lesson_read_minutes(tests.id('L1'), 5) $$, '42501', 'LMS:forbidden', 'oʻquvchi vaqtni oʻzgartira olmaydi');
select throws_ok($$ select public.student_read_times(tests.id('S1')) $$, '42501', 'LMS:forbidden', 'oʻquvchi sozlamalarni koʻra olmaydi');
select tests.as_user('T_A1');
select throws_ok($$ select public.set_student_read_minutes(tests.id('S1'), null, 1) $$, '42501', 'LMS:forbidden', 'oʻqituvchi ham oʻzgartira olmaydi');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$ select public.set_lesson_read_minutes(tests.id('L1'), 30) $$, 'super admin dars vaqtini oʻzgartiradi');
select lives_ok($$ select public.set_student_read_minutes(tests.id('S1'), null, 10) $$, 'super admin oʻquvchi uchun umumiy vaqt qoʻyadi');
select is((public.student_read_times(tests.id('S1')) ->> 'general')::int, 10, 'umumiy vaqt saqlandi');
reset role;
select tests.as_user('S1');
select is(public.my_lesson_read_minutes(tests.id('L1')), 10, 'oʻquvchining umumiy vaqti dars standartidan ustun');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$ select public.set_student_read_minutes(tests.id('S1'), tests.id('L1'), 0) $$, 'bitta dars uchun cheklovni olib tashlash');
reset role;
select tests.as_user('S1');
select is(public.my_lesson_read_minutes(tests.id('L1')), null, 'dars+oʻquvchi sozlamasi eng ustun (0 — cheklovsiz)');
select lives_ok($$ select public.complete_lesson(tests.id('L1')) $$, 'cheklovsiz oʻquvchi darhol yakunlaydi');
reset role;
select is((select count(*)::int from public.audit_logs where action in ('lesson.read_time', 'student.read_time')), 3, 'oʻzgarishlar auditga yozildi');
select is((select min_read_minutes::int from public.lessons where id = tests.id('L1')), 30, 'dars standarti saqlandi');

-- Mavzu testi himoyasi
select ok((select proctored from public.assignments where id = tests.id('QZ')), 'arena testi himoyalangan');
insert into tests.ids values ('patt', (select id from public.quiz_attempts where assignment_id = tests.id('QZ')
  and student_id = tests.id('S1') and status = 'in_progress' and voided_at is null));
select isnt(tests.v('patt'), null, 'oʻquvchining ochiq urinishi bor');
select tests.as_user('S2');
select throws_ok($$ select public.quiz_violation(tests.v('patt'), 'blur') $$, 'P0001', 'LMS:not_found', 'begona urinishga qoidabuzarlik yozib boʻlmaydi');
select tests.as_user('S1');
select throws_ok($$ select public.quiz_violation(tests.v('patt'), 'hack') $$, 'P0001', 'LMS:invalid_input', 'nomaʼlum hodisa');
select is((public.quiz_violation(tests.v('patt'), 'blur') ->> 'locked')::boolean, true, 'boshqa oynaga oʻtish testni qulflaydi');
select throws_ok($$ select public.save_quiz_answers(tests.v('patt'), '{}'::jsonb) $$, 'P0001', 'LMS:quiz_attempt_locked', 'qulflangan testda javob saqlanmaydi');
select throws_ok($$ select public.submit_quiz(tests.v('patt'), null) $$, 'P0001', 'LMS:quiz_attempt_locked', 'qulflangan testni topshirib boʻlmaydi');
select is((public.quiz_attempt_view(tests.v('patt')) ->> 'locked')::boolean, true, 'koʻrinishda qulf belgisi');
reset role;
-- arena kod xatolari umumiy hisoblagichda; 10 daqiqa oʻtgandek tozalaymiz
delete from private.code_failures;
select tests.as_user('S1');
select is(public.quiz_unlock(tests.v('patt'), 'xato'), false, 'xato kod ochmaydi');
select is(public.quiz_unlock(tests.v('patt'), 'Kod2026'), true, 'guruh kodi testni ochadi');
select lives_ok($$ select public.save_quiz_answers(tests.v('patt'), '{}'::jsonb) $$, 'ochilgach javob saqlanadi');
reset role;
update public.quiz_violations set created_at = now() - interval '10 seconds' where attempt_id = tests.v('patt');
select tests.as_user('S1');
select is((public.quiz_violation(tests.v('patt'), 'paste') ->> 'locked')::boolean, true, 'qayta qoidabuzarlik yana qulflaydi');
select throws_ok($$ select public.quiz_staff_unlock(tests.v('patt')) $$, 'P0001', 'LMS:not_found', 'oʻquvchi oʻzi ocholmaydi');
select tests.as_user('T_A1');
select lives_ok($$ select public.quiz_staff_unlock(tests.v('patt')) $$, 'oʻqituvchi qulfni ochadi');
select is((select count(*)::int from public.quiz_violations where attempt_id = tests.v('patt')), 2, 'oʻqituvchi qoidabuzarliklarni koʻradi');
reset role;
select is((select violations::int from public.quiz_attempts where id = tests.v('patt')), 2, 'qoidabuzarliklar soni');
select is((select locked_at from public.quiz_attempts where id = tests.v('patt')), null, 'urinish ochiq');

-- Kunlik kirish seriyasi
select tests.as_user('S1');
select is((public.arena_daily_checkin() ->> 'awarded')::int, 5, '1-kun: 5 tanga');
select is((public.arena_daily_checkin() ->> 'awarded')::int, 0, 'bir kunda ikki marta berilmaydi');
reset role;
update public.arena_profiles set last_login_date = private.tashkent_today() - 1, login_streak = 6 where student_id = tests.id('S1');
select tests.as_user('S1');
select is(public.arena_daily_checkin() - 'next', '{"awarded": 35, "streak": 7, "day": 7}'::jsonb, '7-kun: 35 tanga');
reset role;
update public.arena_profiles set last_login_date = private.tashkent_today() - 1 where student_id = tests.id('S1');
select tests.as_user('S1');
select is((public.arena_daily_checkin() ->> 'day')::int, 1, '8-kun — yangi hafta, yana 1-kun');
reset role;
update public.arena_profiles set last_login_date = private.tashkent_today() - 3, login_streak = 4 where student_id = tests.id('S1');
select tests.as_user('S1');
select is((public.arena_daily_checkin() ->> 'streak')::int, 1, 'kun oʻtkazib yuborilsa seriya uziladi');
select tests.as_user('T_A1');
select is((public.arena_daily_checkin() ->> 'awarded')::int, 0, 'oʻqituvchiga tanga berilmaydi');
reset role;
select is((select count(*)::int from public.arena_ledger where student_id = tests.id('S1') and reason = 'daily_login'), 4, 'har bir kunlik tanga jurnalda');

-- Haftalik reyting
insert into public.arena_ledger (student_id, organization_id, xp_delta, reason, created_at)
values (tests.id('S1'), tests.id('orgA'), 50, 'solve', ((date_trunc('week', private.tashkent_today())::date - 5)::timestamp at time zone 'Asia/Tashkent')),
       (tests.id('S2'), tests.id('orgA'), 80, 'solve', ((date_trunc('week', private.tashkent_today())::date - 4)::timestamp at time zone 'Asia/Tashkent')),
       (tests.id('S2'), tests.id('orgA'), 500, 'prize', ((date_trunc('week', private.tashkent_today())::date - 4)::timestamp at time zone 'Asia/Tashkent'));
insert into tests.vals values ('coins_before', (select jsonb_object_agg(student_id::text, coins) from public.arena_profiles));
select tests.as_user('S1');
select throws_ok($$ select public.arena_weekly_run() $$, '42501', null, 'oʻquvchi mukofotlashni ishga tushira olmaydi');
reset role;
set local role service_role;
select ok((public.arena_weekly_run() ->> 'awarded')::int >= 2, 'haftalik gʻoliblar aniqlandi');
select is((public.arena_weekly_run() ->> 'already')::boolean, true, 'ikkinchi marta mukofot berilmaydi');
reset role;
select is((select student_id from public.arena_weekly_winners where group_id = tests.id('G1') and rank = 1), tests.id('S2'), '1-oʻrin — eng koʻp XP (sovgʻa XP hisoblanmaydi)');
select is((select coins from public.arena_profiles where student_id = tests.id('S2')) - (tests.j('coins_before') ->> tests.id('S2')::text)::int, 100, '1-oʻringa 100 tanga');
select is((select coins from public.arena_profiles where student_id = tests.id('S1')) - (tests.j('coins_before') ->> tests.id('S1')::text)::int, 60, '2-oʻringa 60 tanga');
select tests.as_user('S1');
select is(jsonb_array_length(public.arena_weekly_winners_view() -> 'groups'), 1, 'oʻquvchi oʻz markazi gʻoliblarini koʻradi');
reset role;

-- Oʻqituvchi «Bugun» sahifasi
select tests.as_user('T_A1');
select is(jsonb_array_length(public.staff_today(tests.id('G1')) -> 'students'), 2, 'oʻqituvchi oʻz guruhini koʻradi');
select tests.as_user('ADM_B');
select throws_ok($$ select public.staff_today(tests.id('G1')) $$, 'P0001', 'LMS:not_found', 'boshqa markaz admini koʻrmaydi');
select tests.as_user('S1');
select throws_ok($$ select public.staff_today(tests.id('G1')) $$, 'P0001', 'LMS:not_found', 'oʻquvchi koʻrmaydi');
select tests.as_user('ADM_A');
select lives_ok($$ select public.staff_today(tests.id('G1'), private.tashkent_today() - 1) $$, 'admin oʻtgan kunni koʻradi');
select throws_ok($$ select public.staff_today(tests.id('G1'), private.tashkent_today() + 1) $$, 'P0001', 'LMS:invalid_input', 'kelajak sana yoʻq');
reset role;

-- Nazoratlar: rubrika, mavzu, jurnal
insert into public.assignments (id, lesson_id, title, is_published, max_score, assessment, quarter, rubric)
values ('00000000-0000-4000-8000-0000000000b5'::uuid, tests.id('L1'), '4-BSB loyiha', true, 30, 'bsb', 2,
        '[{"id":"1a","task":"1","text":"Animatsiya","points":4},{"id":"1b","task":"1","text":"Perexod","points":3},{"id":"5a","task":"5","text":"Himoya","points":23}]');
update public.assignments set assessment = 'chsb', quarter = 2 where id = tests.id('QZ');
select throws_ok($$ update public.assignments set rubric = '[{"id":"x","text":"","points":1}]' where id = '00000000-0000-4000-8000-0000000000b5'::uuid $$,
  '23514', null, 'notoʻgʻri rubrika rad etiladi');
select throws_ok($$ update public.assignments set assessment = 'bsb', quarter = null where id = '00000000-0000-4000-8000-0000000000b5'::uuid $$,
  '23514', null, 'nazorat turi chorak bilan birga');
select tests.as_user('S1');
select lives_ok($$ select public.submit_assignment('00000000-0000-4000-8000-0000000000b5'::uuid, 'loyiha') $$, 'oʻquvchi loyihani topshiradi');
select throws_ok($$ select public.set_assignment_topic('00000000-0000-4000-8000-0000000000b5'::uuid, tests.id('S1'), 'Kosmos') $$, 'P0001', 'LMS:not_found', 'oʻquvchi mavzu qoʻya olmaydi');
select tests.as_user('T_A1');
select lives_ok($$ select public.set_assignment_topic('00000000-0000-4000-8000-0000000000b5'::uuid, tests.id('S1'), 'Kosmos') $$, 'oʻqituvchi mavzu biriktiradi');
insert into tests.vals values ('bsbsub', (select to_jsonb(id) from public.submissions where assignment_id = '00000000-0000-4000-8000-0000000000b5'::uuid and student_id = tests.id('S1')));
select throws_ok($$ select public.grade_with_rubric((tests.j('bsbsub') #>> '{}')::uuid, array['1a','zz']) $$, 'P0001', 'LMS:invalid_input', 'mavjud boʻlmagan band');
select lives_ok($$ select public.grade_with_rubric((tests.j('bsbsub') #>> '{}')::uuid, array['1a','1b'], 'yaxshi') $$, 'rubrika bilan baholash');
select is((select score from public.grades where submission_id = (tests.j('bsbsub') #>> '{}')::uuid), 7.00, 'ball bandlar yigʻindisi (4+3)');
select is(jsonb_array_length(public.assessment_journal(tests.id('C1'), 2::smallint) -> 'assessments'), 2, 'jurnalda BSB va ChSB');
select ok(jsonb_array_length(public.assessment_journal(tests.id('C1'), 2::smallint) -> 'students') >= 2, 'oʻqituvchi barcha oʻquvchilarni koʻradi');
select is(jsonb_array_length(public.assignment_duplicate_files('00000000-0000-4000-8000-0000000000b5'::uuid)), 0, 'bir xil fayl yoʻq');
select tests.as_user('S1');
select is(jsonb_array_length(public.assessment_journal(tests.id('C1'), 2::smallint) -> 'students'), 1, 'oʻquvchi faqat oʻzini koʻradi');
select is((select topic from public.assignment_topics where assignment_id = '00000000-0000-4000-8000-0000000000b5'::uuid), 'Kosmos', 'oʻquvchi oʻz mavzusini koʻradi');
select throws_ok($$ select public.grade_with_rubric((tests.j('bsbsub') #>> '{}')::uuid, array['1a']) $$, 'P0001', 'LMS:not_found', 'oʻquvchi baholay olmaydi');
select throws_ok($$ select public.assignment_duplicate_files('00000000-0000-4000-8000-0000000000b5'::uuid) $$, 'P0001', 'LMS:not_found', 'oʻquvchi fayllar tahlilini koʻrmaydi');
select tests.as_user('S2');
select is((select count(*)::int from public.assignment_topics), 0, 'boshqa oʻquvchining mavzusi koʻrinmaydi');
reset role;

-- Imtihon boshqaruvi va rasmlar
update public.assignments set is_published = false where id = '00000000-0000-4000-8000-0000000000b5'::uuid;
select tests.as_user('S1');
select is(public.can_view_assignment('00000000-0000-4000-8000-0000000000b5'::uuid), false, 'yopiq imtihon rasmi oʻquvchiga berilmaydi');
select throws_ok($$ select public.exam_open('00000000-0000-4000-8000-0000000000b5'::uuid, 60) $$, 'P0001', 'LMS:not_found', 'oʻquvchi imtihonni ocholmaydi');
select tests.as_user('T_A1');
select throws_ok($$ select public.exam_open('00000000-0000-4000-8000-0000000000b5'::uuid, 0) $$, 'P0001', 'LMS:invalid_input', 'notoʻgʻri daqiqa');
select lives_ok($$ select public.exam_open('00000000-0000-4000-8000-0000000000b5'::uuid, 45) $$, 'oʻqituvchi imtihonni ochadi');
select ok((select is_published and not allow_late_submissions and due_at between now() + interval '44 minutes' and now() + interval '46 minutes'
             from public.assignments where id = '00000000-0000-4000-8000-0000000000b5'::uuid), 'ochildi, 45 daqiqa');
select lives_ok($$ select public.exam_open(tests.id('QZ'), 30) $$, 'test ham ochiladi');
select is((select time_limit_minutes from public.assignments where id = tests.id('QZ')), 30, 'testga vaqt cheklovi qoʻyildi');
select tests.as_user('S1');
select is(public.can_view_assignment('00000000-0000-4000-8000-0000000000b5'::uuid), true, 'ochiq imtihon rasmi koʻrinadi');
select tests.as_user('T_A1');
select lives_ok($$ select public.exam_close('00000000-0000-4000-8000-0000000000b5'::uuid) $$, 'oʻqituvchi yopadi');
select ok((select due_at <= now() from public.assignments where id = '00000000-0000-4000-8000-0000000000b5'::uuid), 'muddat tugadi');
select throws_ok($$ select public.exam_hide('00000000-0000-4000-8000-0000000000b5'::uuid) $$, 'P0001', 'LMS:exam_has_work', 'topshirilgan ish bor — yashirib boʻlmaydi');
select tests.as_user('S1');
select throws_ok($$ select public.submit_assignment('00000000-0000-4000-8000-0000000000b5'::uuid, 'kech') $$, 'P0001', null, 'yopilgach topshirib boʻlmaydi');
reset role;


-- Xavfsizlik (2026-12-21)
select tests.as_user('T_A1');
select throws_ok($$ select public.arena_set_group_code(tests.id('G1'), '12345') $$, 'P0001', 'LMS:invalid_input', 'kod kamida 6 belgi');
select lives_ok($$ select public.arena_set_group_code(tests.id('G1'), '246810') $$, '6 xonali kod qabul qilinadi');
select lives_ok($$ select public.arena_set_group_code(tests.id('G1'), 'Kod2026') $$, 'kod qaytarildi');
reset role;
select tests.as_user('S1');
select throws_ok($$ select results from public.quiz_attempts limit 1 $$, '42501', null, 'oʻquvchi savol ballarini toʻgʻridan-toʻgʻri oʻqiy olmaydi');
select lives_ok($$ select id, score from public.quiz_attempts limit 1 $$, 'boshqa ustunlar oʻqiladi');
reset role;
update public.quiz_violations set created_at = now() - interval '10 seconds' where attempt_id = tests.v('patt');
update public.quiz_attempts set deadline_at = now() + interval '30 minutes' where id = tests.v('patt') and status = 'in_progress';
select tests.as_user('S1');
select is((public.quiz_violation(tests.v('patt'), 'blur') ->> 'locked')::boolean, true, 'yana qulflandi');
reset role;
insert into private.code_failures (student_id) select tests.id('S1') from generate_series(1, 5);
select tests.as_user('S1');
select throws_ok(format($$ select public.quiz_unlock(%L, 'Kod2026') $$, tests.v('patt')), 'P0001', 'LMS:arena_code_rate',
  'arena va test xatolari bitta hisoblagichda: 5 ta xatodan keyin toʻxtaydi');
reset role;
delete from private.code_failures;
select tests.as_user('S1');
select is(public.quiz_unlock(tests.v('patt'), 'notogri'), false, 'xato kod');
reset role;
select is((select count(*)::int from private.code_failures where student_id = tests.id('S1')), 1, 'xato umumiy hisoblagichga yozildi');
select tests.as_user('T_A1');
select lives_ok($$ select public.exam_close(tests.id('QZ')) $$, 'oʻqituvchi testni yopadi');
reset role;
select ok((select deadline_at <= now() from public.quiz_attempts where id = tests.v('patt')), 'yopilganda boshlangan urinish ham tugaydi');


-- Imtihonni faqat kursni tahrirlay oladigan odam boshqaradi (2026-12-21)
delete from public.course_teachers where course_id = tests.id('C1') and teacher_id = tests.id('T_A1');
select tests.as_user('T_A1');
select throws_ok($$ select public.exam_close(tests.id('QZ')) $$, 'P0001', 'LMS:not_found', 'faqat guruh oʻqituvchisi imtihonni boshqara olmaydi');
reset role;
insert into public.course_teachers (course_id, teacher_id) values (tests.id('C1'), tests.id('T_A1'));
select tests.as_user('T_A1');
select lives_ok($$ select public.exam_close(tests.id('QZ')) $$, 'kurs oʻqituvchisi boshqaradi');
reset role;

select * from finish();
rollback;
