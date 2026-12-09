-- =====================================================================
-- LMS · 0400 · Ish oqimi funksiyalari (RPC)
-- ---------------------------------------------------------------------
-- O'quvchi faoliyati jadvallariga (submissions, submission_files, grades,
-- lesson_progress) yozish FAQAT shu funksiyalar orqali. Ular SECURITY
-- DEFINER, shuning uchun har biri ruxsatni o'zi tekshiradi.
-- Frontend ularni server action ichidan foydalanuvchi sessiyasi bilan
-- chaqiradi: supabase.rpc('submit_assignment', {...}).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Topshiriqni yuborish (matn va/yoki fayllar)
--   p_files: [{ "path": "<org>/<student>/<assignment>/<uuid>-<nom>", "name": "asl nom.pdf" }]
--   Fayllar oldin brauzerdan Storage'ga yuklanadi; funksiya ularning
--   mavjudligini, hajmini va turini storage.objects'dan qayta tekshiradi.
-- Qoidalar:
--   * yangi topshiriq yoki hali tekshirilmagan ishni yangilash — muddat
--     amal qiladi (muddat o'tgan bo'lsa: kechikkan yoki taqiqlangan);
--   * "qayta ishlash kerak" dan keyin — yangi urinish, muddat cheklamaydi;
--   * "baholandi" — yakuniy, qayta yuborib bo'lmaydi.
-- Qaytaradi: { submission_id, attempt_no, is_late, removed_paths[] }
--   removed_paths — Storage'dan o'chirilishi kerak bo'lgan eski fayllar.
-- ---------------------------------------------------------------------
create or replace function public.submit_assignment(
  p_assignment_id uuid,
  p_text_content  text  default null,
  p_files         jsonb default '[]'::jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid        uuid := auth.uid();
  a            public.assignments%rowtype;
  v_latest     public.submissions%rowtype;
  v_has_latest boolean;
  v_now        timestamptz := now();
  v_text       text := nullif(btrim(coalesce(p_text_content, '')), '');
  v_files      jsonb := coalesce(p_files, '[]'::jsonb);
  v_file       jsonb;
  v_path       text;
  v_ext        text;
  v_size       bigint;
  v_mime       text;
  v_prefix     text;
  v_is_late    boolean;
  v_sub_id     uuid;
  v_attempt    smallint;
  v_removed    text[] := '{}';
begin
  if private.my_role() is distinct from 'student' then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;

  select * into a from public.assignments where id = p_assignment_id;
  if not found
     or not a.is_published
     or a.lesson_id not in (select private.my_student_lesson_ids()) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;

  if jsonb_typeof(v_files) <> 'array' or jsonb_array_length(v_files) > 20 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  if v_text is not null and not a.allow_text then
    raise exception 'LMS:text_not_allowed' using errcode = 'P0001';
  end if;
  if char_length(v_text) > 20000 then
    raise exception 'LMS:text_too_long' using errcode = 'P0001';
  end if;
  if jsonb_array_length(v_files) > 0 and not a.allow_files then
    raise exception 'LMS:files_not_allowed' using errcode = 'P0001';
  end if;
  if jsonb_array_length(v_files) > a.max_files then
    raise exception 'LMS:too_many_files' using errcode = 'P0001';
  end if;

  -- Oxirgi urinish (bir vaqtdagi ikki so'rovdan himoya uchun qulflanadi)
  select * into v_latest
    from public.submissions s
   where s.assignment_id = a.id and s.student_id = v_uid
   order by s.attempt_no desc
   limit 1
   for update;
  v_has_latest := found;

  if v_has_latest and v_latest.status = 'graded' then
    raise exception 'LMS:already_graded' using errcode = 'P0001';
  end if;

  if v_has_latest and v_latest.status = 'needs_revision' then
    v_is_late := false;
  else
    v_is_late := a.due_at is not null and v_now > a.due_at;
    if v_is_late and not a.allow_late_submissions then
      raise exception 'LMS:deadline_passed' using errcode = 'P0001';
    end if;
  end if;

  if v_has_latest and v_latest.status = 'submitted' then
    -- Hali tekshirilmagan ish joyida yangilanadi
    v_sub_id  := v_latest.id;
    v_attempt := v_latest.attempt_no;
    update public.submissions
       set text_content = v_text, is_late = v_is_late, submitted_at = v_now
     where id = v_sub_id;

    with removed as (
      delete from public.submission_files f
       where f.submission_id = v_sub_id
         and f.storage_path not in (
               select x ->> 'path' from jsonb_array_elements(v_files) as x where x ->> 'path' is not null)
      returning f.storage_path)
    select coalesce(array_agg(r.storage_path), '{}') into v_removed from removed r;
  else
    v_attempt := coalesce(v_latest.attempt_no, 0) + 1;
    insert into public.submissions (assignment_id, student_id, attempt_no, text_content, status, is_late, submitted_at)
    values (a.id, v_uid, v_attempt, v_text, 'submitted', v_is_late, v_now)
    returning id into v_sub_id;
  end if;

  -- Fayllarni tekshirish va biriktirish
  v_prefix := a.organization_id::text || '/' || v_uid::text || '/' || a.id::text || '/';
  for v_file in select x from jsonb_array_elements(v_files) as x loop
    v_path := v_file ->> 'path';
    if not private.path_in_folder(v_path, v_prefix) then
      raise exception 'LMS:invalid_file_path' using errcode = 'P0001';
    end if;

    continue when exists (
      select 1 from public.submission_files f
       where f.submission_id = v_sub_id and f.storage_path = v_path);

    if exists (select 1 from public.submission_files f where f.storage_path = v_path) then
      raise exception 'LMS:file_already_used' using errcode = 'P0001';
    end if;

    select (o.metadata ->> 'size')::bigint, o.metadata ->> 'mimetype'
      into v_size, v_mime
      from storage.objects o
     where o.bucket_id = 'submissions' and o.name = v_path;
    if not found then
      raise exception 'LMS:file_not_uploaded' using errcode = 'P0001';
    end if;

    v_ext := lower(substring(v_path from '\.([A-Za-z0-9]{1,10})$'));
    if v_ext is null or not (v_ext = any (a.allowed_extensions)) then
      raise exception 'LMS:file_type_not_allowed' using errcode = 'P0001';
    end if;
    if v_size is null or v_size <= 0 or v_size > a.max_file_size_mb::bigint * 1024 * 1024 then
      raise exception 'LMS:file_too_large' using errcode = 'P0001';
    end if;

    insert into public.submission_files (submission_id, storage_path, file_name, mime_type, size_bytes)
    values (v_sub_id, v_path, coalesce(nullif(v_file ->> 'name', ''), v_path), v_mime, v_size);
  end loop;

  if (select count(*) from public.submission_files f where f.submission_id = v_sub_id) > a.max_files then
    raise exception 'LMS:too_many_files' using errcode = 'P0001';
  end if;
  if v_text is null
     and not exists (select 1 from public.submission_files f where f.submission_id = v_sub_id) then
    raise exception 'LMS:empty_submission' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'submission_id', v_sub_id,
    'attempt_no',    v_attempt,
    'is_late',       v_is_late,
    'removed_paths', to_jsonb(v_removed));
end;
$$;

-- ---------------------------------------------------------------------
-- Baholash: o'qituvchi (o'z guruhidagi o'quvchi), admin yoki super admin.
--   p_decision = 'graded'         -> ball majburiy (0..max_score), yakuniy;
--   p_decision = 'needs_revision' -> ball ixtiyoriy, o'quvchi qayta yuboradi.
-- Faqat oxirgi urinish baholanadi. Bahoni keyin tahrirlash mumkin (audit'da qoladi).
-- ---------------------------------------------------------------------
create or replace function public.grade_submission(
  p_submission_id uuid,
  p_decision      public.grade_decision,
  p_score         numeric default null,
  p_feedback      text    default null)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sub      public.submissions%rowtype;
  v_max      numeric;
  v_latest   smallint;
  v_grade_id uuid;
  v_feedback text := nullif(btrim(coalesce(p_feedback, '')), '');
begin
  select * into v_sub from public.submissions where id = p_submission_id for update;
  if not found or not private.can_supervise(v_sub.course_id, v_sub.student_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;

  select max(s.attempt_no) into v_latest
    from public.submissions s
   where s.assignment_id = v_sub.assignment_id and s.student_id = v_sub.student_id;
  if v_sub.attempt_no <> v_latest then
    raise exception 'LMS:not_latest_attempt' using errcode = 'P0001';
  end if;

  select a.max_score into v_max from public.assignments a where a.id = v_sub.assignment_id;
  if p_decision = 'graded' and p_score is null then
    raise exception 'LMS:score_required' using errcode = 'P0001';
  end if;
  if p_score is not null and (p_score < 0 or p_score > v_max) then
    raise exception 'LMS:score_out_of_range' using errcode = 'P0001';
  end if;
  if char_length(v_feedback) > 5000 then
    raise exception 'LMS:feedback_too_long' using errcode = 'P0001';
  end if;

  insert into public.grades (submission_id, decision, score, feedback, graded_by, graded_at)
  values (v_sub.id, p_decision, p_score, v_feedback, auth.uid(), now())
  on conflict (submission_id) do update
     set decision  = excluded.decision,
         score     = excluded.score,
         feedback  = excluded.feedback,
         graded_by = excluded.graded_by
  returning id into v_grade_id;

  return v_grade_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Video ko'rish progressi (pleyer har ~10 soniyada chaqiradi).
-- Pozitsiya orqaga ketmaydi; video_complete_ratio (standart 90%) ga
-- yetganda dars avtomatik "tugatilgan" bo'ladi.
-- p_position_seconds = NULL -> faqat "darsni ochdi" deb belgilanadi.
-- ---------------------------------------------------------------------
create or replace function public.record_lesson_progress(
  p_lesson_id        uuid,
  p_position_seconds integer default null,
  p_duration_seconds integer default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  l       public.lessons%rowtype;
  r       public.lesson_progress%rowtype;
  v_ratio numeric;
  v_dur   integer;
  v_pos   integer;
begin
  if private.my_role() is distinct from 'student' then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  select * into l from public.lessons where id = p_lesson_id;
  if not found or l.id not in (select private.my_student_lesson_ids()) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;

  v_dur := case when p_duration_seconds between 1 and 86400 then p_duration_seconds end;
  v_pos := case when p_position_seconds >= 0
                then least(p_position_seconds, coalesce(v_dur, p_position_seconds)) end;
  select s.video_complete_ratio into v_ratio from public.app_settings s where s.id;

  insert into public.lesson_progress as lp (lesson_id, student_id, video_position_seconds, video_duration_seconds)
  values (l.id, v_uid, coalesce(v_pos, 0), v_dur)
  on conflict (lesson_id, student_id) do update
     set video_position_seconds = greatest(lp.video_position_seconds, coalesce(v_pos, 0)),
         video_duration_seconds = coalesce(v_dur, lp.video_duration_seconds),
         last_viewed_at         = now()
  returning * into r;

  if r.completed_at is null
     and l.video_provider <> 'none'
     and r.video_duration_seconds is not null
     and r.video_position_seconds >= r.video_duration_seconds * v_ratio then
    update public.lesson_progress
       set completed_at = now()
     where lesson_id = l.id and student_id = v_uid
    returning * into r;
  end if;

  return jsonb_build_object(
    'completed', r.completed_at is not null,
    'position',  r.video_position_seconds);
end;
$$;

-- Videosiz darsni "Tugatdim" tugmasi bilan yakunlash.
-- Video darslar faqat ko'rish orqali yakunlanadi.
create or replace function public.complete_lesson(p_lesson_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  l     public.lessons%rowtype;
begin
  if private.my_role() is distinct from 'student' then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  select * into l from public.lessons where id = p_lesson_id;
  if not found or l.id not in (select private.my_student_lesson_ids()) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if l.video_provider <> 'none' then
    raise exception 'LMS:video_lesson_auto' using errcode = 'P0001';
  end if;

  insert into public.lesson_progress as lp (lesson_id, student_id, completed_at)
  values (l.id, v_uid, now())
  on conflict (lesson_id, student_id) do update
     set completed_at   = coalesce(lp.completed_at, now()),
         last_viewed_at = now();
end;
$$;

-- ---------------------------------------------------------------------
-- Drag & drop tartiblash (SECURITY INVOKER — RLS va ustun grantlari amal qiladi).
--   p_kind: module | topic | lesson | material | assignment
--   p_parent_id: ota yozuv (kurs / modul / mavzu / dars)
--   p_ids: yangi tartibdagi BARCHA qo'shni elementlar.
-- topic, lesson, assignment boshqa otaga (shu kurs ichida) ko'chirilishi mumkin;
-- module va material faqat o'z otasi ichida tartiblanadi.
-- ---------------------------------------------------------------------
create or replace function public.reorder_items(p_kind text, p_parent_id uuid, p_ids uuid[])
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_table      text;
  v_parent_col text;
  v_can_move   boolean;
  v_updated    integer;
begin
  case p_kind
    when 'module'     then v_table := 'modules';          v_parent_col := 'course_id'; v_can_move := false;
    when 'topic'      then v_table := 'topics';           v_parent_col := 'module_id'; v_can_move := true;
    when 'lesson'     then v_table := 'lessons';          v_parent_col := 'topic_id';  v_can_move := true;
    when 'material'   then v_table := 'lesson_materials'; v_parent_col := 'lesson_id'; v_can_move := false;
    when 'assignment' then v_table := 'assignments';      v_parent_col := 'lesson_id'; v_can_move := true;
    else raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end case;

  if p_parent_id is null or p_ids is null
     or cardinality(p_ids) = 0 or cardinality(p_ids) > 500
     or (select count(distinct x) from unnest(p_ids) as x) <> cardinality(p_ids) then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;

  if v_can_move then
    execute format(
      'update public.%I as t
          set position = o.ord - 1, %I = $1
         from unnest($2::uuid[]) with ordinality as o(id, ord)
        where t.id = o.id', v_table, v_parent_col)
    using p_parent_id, p_ids;
  else
    execute format(
      'update public.%I as t
          set position = o.ord - 1
         from unnest($2::uuid[]) with ordinality as o(id, ord)
        where t.id = o.id and t.%I = $1', v_table, v_parent_col)
    using p_parent_id, p_ids;
  end if;

  get diagnostics v_updated = row_count;
  if v_updated <> cardinality(p_ids) then
    raise exception 'LMS:reorder_mismatch' using errcode = 'P0001';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Foydalanuvchilarni boshqarish: ruxsatni BAZA tekshiradi, Supabase Auth
-- bilan bog'liq qismini (yaratish, parol, ban, email) server secret key
-- bilan bajaradi. Tartib: avval shu RPC (foydalanuvchi sessiyasi bilan),
-- muvaffaqiyatli bo'lsa — Auth Admin API.
-- ---------------------------------------------------------------------
create or replace function public.assert_can_create_user(p_organization_id uuid, p_role public.user_role)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.can_manage(p_organization_id, p_role) then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.organizations o
     where o.id = p_organization_id and o.status = 'active') then
    raise exception 'LMS:organization_inactive' using errcode = 'P0001';
  end if;
end;
$$;

-- Qaytaradi: boshqarilayotgan foydalanuvchining roli
create or replace function public.assert_can_manage_user(p_user_id uuid)
returns public.user_role
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_org  uuid;
  v_role public.user_role;
begin
  if p_user_id = auth.uid() then
    raise exception 'LMS:cannot_manage_self' using errcode = '42501';
  end if;
  select p.organization_id, p.role into v_org, v_role from public.profiles p where p.id = p_user_id;
  if v_role is null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if not private.can_manage(v_org, v_role) then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  return v_role;
end;
$$;

-- Bloklash / faollashtirish / arxivlash. Keyin server Auth'da ban_duration qo'yadi/oladi.
create or replace function public.admin_set_user_status(p_user_id uuid, p_status public.user_status)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.assert_can_manage_user(p_user_id);
  update public.profiles set status = p_status where id = p_user_id;
end;
$$;

-- To'liq ismni o'zgartirish. Login (username) o'zgarishi server orqali:
-- Auth email yangilanadi -> trigger profilni sinxronlaydi.
create or replace function public.admin_update_user(p_user_id uuid, p_full_name text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.assert_can_manage_user(p_user_id);
  update public.profiles set full_name = btrim(p_full_name) where id = p_user_id;
end;
$$;

-- Parol tiklash: keyingi kirishda parolni almashtirish majburiy bo'ladi.
-- Tartib: server avval Auth Admin API orqali yangi vaqtinchalik parolni
-- o'rnatadi (bu belgini avtomatik olib tashlaydi), keyin shu funksiyani chaqiradi.
create or replace function public.admin_flag_password_reset(p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.assert_can_manage_user(p_user_id);
  update public.profiles set must_change_password = true where id = p_user_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Ruxsatlar: anon hech birini chaqira olmaydi
-- ---------------------------------------------------------------------
revoke execute on function
  public.submit_assignment(uuid, text, jsonb),
  public.grade_submission(uuid, public.grade_decision, numeric, text),
  public.record_lesson_progress(uuid, integer, integer),
  public.complete_lesson(uuid),
  public.reorder_items(text, uuid, uuid[]),
  public.assert_can_create_user(uuid, public.user_role),
  public.assert_can_manage_user(uuid),
  public.admin_set_user_status(uuid, public.user_status),
  public.admin_update_user(uuid, text),
  public.admin_flag_password_reset(uuid)
from public, anon;

grant execute on function
  public.submit_assignment(uuid, text, jsonb),
  public.grade_submission(uuid, public.grade_decision, numeric, text),
  public.record_lesson_progress(uuid, integer, integer),
  public.complete_lesson(uuid),
  public.reorder_items(text, uuid, uuid[]),
  public.assert_can_create_user(uuid, public.user_role),
  public.assert_can_manage_user(uuid),
  public.admin_set_user_status(uuid, public.user_status),
  public.admin_update_user(uuid, text),
  public.admin_flag_password_reset(uuid)
to authenticated, service_role;
