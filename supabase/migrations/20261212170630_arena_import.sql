-- =====================================================================
-- 10-bosqich: arena mazmun paketini import qilish (markaz admini).
-- Paket (JSON) ilova bilan birga keladi: kurs -> mavzular (modul, darslik,
-- test savollari bazasi, masalalar va yashirin testlar). Qayta import —
-- mazmunni yangilaydi (masalalar kodi boʻyicha), oʻquvchi natijalari saqlanadi.
-- Hammasi bitta tranzaksiyada.
-- =====================================================================

create or replace function public.arena_import_pack(p_pack jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_org      uuid := private.admin_org_id();
  v_uid      uuid := auth.uid();
  v_course   uuid;
  v_title    text := btrim(p_pack #>> '{course,title}');
  st         jsonb;
  pr         jsonb;
  v_set      public.arena_sets%rowtype;
  v_module   uuid;
  v_topic    uuid;
  v_lesson   uuid;
  v_quiz     uuid;
  v_problem  uuid;
  v_pos      integer;
  v_sets     integer := 0;
  v_problems integer := 0;
  v_tests    integer := 0;
  v_created  boolean := false;
  v_quiz_skipped integer := 0;
begin
  if private.my_role() is distinct from 'admin' or v_org is null then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(p_pack -> 'sets') <> 'array' or coalesce(v_title, '') = '' then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;

  -- Kurs: markazda shu nomdagi kurs bo'lsa — o'sha
  select c.id into v_course from public.courses c
   where c.organization_id = v_org and c.title = v_title
   order by c.created_at limit 1;
  if v_course is null then
    insert into public.courses (organization_id, title, description, status, published_at, created_by)
    values (v_org, v_title, p_pack #>> '{course,description}', 'published', now(), v_uid)
    returning id into v_course;
    v_created := true;
  end if;

  for st in select * from jsonb_array_elements(p_pack -> 'sets')
  loop
    select * into v_set from public.arena_sets where course_id = v_course and slug = st ->> 'slug';
    if not found then
      -- Modul -> mavzu -> darslik -> test
      insert into public.modules (course_id, title, position)
      values (v_course, st ->> 'title', coalesce((st ->> 'position')::integer, 0))
      returning id into v_module;
      insert into public.topics (module_id, title, position)
      values (v_module, 'Darslik va test', 0)
      returning id into v_topic;
      insert into public.lessons (topic_id, title, body, video_provider, is_published, position, created_by)
      values (v_topic, st #>> '{lesson,title}', st #>> '{lesson,body}', 'none', true, 0, v_uid)
      returning id into v_lesson;
      insert into public.assignments (lesson_id, title, description, is_published, kind, max_attempts,
                                      time_limit_minutes, shuffle_questions, shuffle_options, show_answers,
                                      questions_per_attempt, allow_late_submissions, position, created_by)
      values (v_lesson, st #>> '{quiz,title}', null, true, 'quiz',
              coalesce((st #>> '{quiz,max_attempts}')::smallint, 5),
              (st #>> '{quiz,time_limit_minutes}')::integer, true,
              coalesce((st #>> '{quiz,shuffle_options}')::boolean, true), 'after_submit',
              (st #>> '{quiz,questions_per_attempt}')::smallint, false, 0, v_uid)
      returning id into v_quiz;
      perform public.save_quiz(v_quiz, st #> '{quiz,questions}');
      insert into public.arena_sets (course_id, lesson_id, quiz_assignment_id, slug, title, description, position, is_published)
      values (v_course, v_lesson, v_quiz, st ->> 'slug', st ->> 'title', st ->> 'description',
              coalesce((st ->> 'position')::integer, 0), true)
      returning * into v_set;
    else
      -- Yangilash: darslik matni; test — urinishlar bo'lmasa
      update public.arena_sets set title = st ->> 'title', description = st ->> 'description' where id = v_set.id;
      if v_set.lesson_id is not null then
        update public.lessons set body = st #>> '{lesson,body}', title = st #>> '{lesson,title}' where id = v_set.lesson_id;
      end if;
      if v_set.quiz_assignment_id is not null then
        if exists (select 1 from public.quiz_attempts t where t.assignment_id = v_set.quiz_assignment_id) then
          v_quiz_skipped := v_quiz_skipped + 1;
        else
          update public.assignments
             set questions_per_attempt = (st #>> '{quiz,questions_per_attempt}')::smallint
           where id = v_set.quiz_assignment_id;
          perform public.save_quiz(v_set.quiz_assignment_id, st #> '{quiz,questions}');
        end if;
      end if;
    end if;
    v_sets := v_sets + 1;

    -- Masalalar: kodi bo'yicha yangilanadi; tartib paketdagidek
    v_pos := 0;
    -- Vaqtinchalik siljitish (unique (set_id, position) to'qnashmasin)
    update public.arena_problems set position = position + 100000 where set_id = v_set.id;
    for pr in select * from jsonb_array_elements(st -> 'problems')
    loop
      insert into public.arena_problems (set_id, position, code, title, statement, input_spec, output_spec, note,
                                         samples, checker, eps, time_limit_ms, memory_kb, constraint_rule, hint,
                                         xp, coins, author, source)
      values (v_set.id, v_pos, pr ->> 'code', pr ->> 'title', pr ->> 'statement', pr ->> 'input_spec',
              pr ->> 'output_spec', pr ->> 'note', coalesce(pr -> 'samples', '[]'::jsonb),
              coalesce(pr ->> 'checker', 'exact'), (pr ->> 'eps')::numeric,
              coalesce((pr ->> 'time_limit_ms')::integer, 1000), coalesce((pr ->> 'memory_kb')::integer, 262144),
              case when jsonb_typeof(pr -> 'constraint_rule') = 'object' then pr -> 'constraint_rule' end,
              pr ->> 'hint', coalesce((pr ->> 'xp')::smallint, 10), coalesce((pr ->> 'coins')::smallint, 5),
              pr ->> 'author', pr ->> 'source')
      on conflict (set_id, code) do update
        set position = excluded.position, title = excluded.title, statement = excluded.statement,
            input_spec = excluded.input_spec, output_spec = excluded.output_spec, note = excluded.note,
            samples = excluded.samples, checker = excluded.checker, eps = excluded.eps,
            time_limit_ms = excluded.time_limit_ms, memory_kb = excluded.memory_kb,
            constraint_rule = excluded.constraint_rule, hint = excluded.hint, xp = excluded.xp,
            coins = excluded.coins, author = excluded.author, source = excluded.source
      returning id into v_problem;
      delete from public.arena_tests where problem_id = v_problem;
      insert into public.arena_tests (problem_id, position, input, output)
      select v_problem, (t.ord - 1)::integer, t.value ->> 'input', t.value ->> 'output'
        from jsonb_array_elements(coalesce(pr -> 'tests', '[]'::jsonb)) with ordinality t(value, ord);
      v_tests := v_tests + jsonb_array_length(coalesce(pr -> 'tests', '[]'::jsonb));
      v_problems := v_problems + 1;
      v_pos := v_pos + 1;
    end loop;
    -- Paketda yo'q, lekin hech kim yechmagan eski masalalar o'chiriladi; qolganlari oxiriga
    delete from public.arena_problems p
     where p.set_id = v_set.id and p.position >= 100000
       and not exists (select 1 from public.arena_submissions b where b.problem_id = p.id);
    update public.arena_problems p set position = v_pos + (p.position - 100000)
     where p.set_id = v_set.id and p.position >= 100000;
  end loop;

  perform private.write_audit('arena_sets.import', 'courses', v_course::text, v_org,
                              jsonb_build_object('pack', p_pack ->> 'key', 'version', p_pack ->> 'version',
                                                 'sets', v_sets, 'problems', v_problems));
  return jsonb_build_object('course_id', v_course, 'course_created', v_created, 'sets', v_sets,
                            'problems', v_problems, 'tests', v_tests, 'quiz_skipped', v_quiz_skipped);
end;
$$;

-- Import qilingan paketlar holati (admin sahifasi uchun)
create or replace function public.arena_pack_status(p_course_title text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'course_id', c.id,
    'sets', (select count(*) from public.arena_sets s where s.course_id = c.id),
    'problems', (select count(*) from public.arena_problems p where p.course_id = c.id),
    'groups', (select count(*) from public.course_groups cg where cg.course_id = c.id))
    from public.courses c
   where c.organization_id = private.admin_org_id() and c.title = p_course_title
   order by c.created_at limit 1
$$;

revoke execute on function public.arena_import_pack(jsonb), public.arena_pack_status(text) from public, anon;
grant execute on function public.arena_import_pack(jsonb), public.arena_pack_status(text) to authenticated;
