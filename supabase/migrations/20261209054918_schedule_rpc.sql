-- =====================================================================
-- 6-bosqich (2/3): jadval, mashg'ulotlar va davomat RPC'lari, o'qish
-- funksiyalari. Ruxsatlar shu faylning oxirida (anon chaqira olmaydi).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 5. RPC: haftalik jadval
-- ---------------------------------------------------------------------
-- Slot yaratish yoki o'zgartirish. O'zgartirilganda tegilmagan mashg'ulotlar
-- yangi vaqt bilan qayta yaratiladi; davomat belgilangan, ko'chirilgan yoki
-- bekor qilinganlari saqlanadi. Natija: slot id.
create or replace function public.save_schedule_slot(
  p_slot_id     uuid,
  p_group_id    uuid,
  p_weekday     smallint,
  p_starts_at   time,
  p_ends_at     time,
  p_room_id     uuid default null,
  p_valid_from  date default null,
  p_valid_until date default null)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_org      uuid;
  v_group    text;
  v_old      public.schedule_slots%rowtype;
  v_id       uuid;
  v_conflict jsonb;
  v_today    date := private.today();
  v_from     date := coalesce(p_valid_from, private.today());
  v_session  public.class_sessions%rowtype;
  v_changes  jsonb := '{}'::jsonb;
  v_old_room text;
  v_new_room text;
begin
  select g.organization_id, g.name into v_org, v_group from public.groups g where g.id = p_group_id;
  if v_org is null or not private.can_manage_org(v_org) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if p_slot_id is not null then
    select * into v_old from public.schedule_slots where id = p_slot_id for update;
    if not found or v_old.group_id <> p_group_id then
      raise exception 'LMS:not_found' using errcode = 'P0001';
    end if;
  end if;

  if p_weekday is null or p_weekday not between 1 and 7
     or p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at
     or p_ends_at - p_starts_at not between interval '10 minutes' and interval '8 hours'
     or (p_valid_until is not null and p_valid_until < v_from) then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  if p_room_id is not null then
    select r.name into v_new_room from public.rooms r where r.id = p_room_id and r.organization_id = v_org;
    if v_new_room is null then
      raise exception 'LMS:not_found' using errcode = 'P0001';
    end if;
  end if;

  v_conflict := private.find_slot_conflict(
    v_org, p_group_id, p_weekday, p_starts_at, p_ends_at, p_room_id, v_from, p_valid_until, p_slot_id);
  if v_conflict is not null then
    raise exception 'LMS:schedule_conflict' using errcode = 'P0001', detail = v_conflict::text;
  end if;

  if p_slot_id is null then
    insert into public.schedule_slots
      (organization_id, group_id, weekday, starts_at, ends_at, room_id, valid_from, valid_until)
    values (v_org, p_group_id, p_weekday, p_starts_at, p_ends_at, p_room_id, v_from, p_valid_until)
    returning id into v_id;

    perform private.write_audit('schedule_slots.insert', 'schedule_slots', v_id::text, v_org,
      jsonb_build_object('title', v_group, 'weekday', p_weekday,
        'starts_at', to_char(p_starts_at, 'HH24:MI'), 'ends_at', to_char(p_ends_at, 'HH24:MI'),
        'room', v_new_room, 'valid_from', v_from, 'valid_until', p_valid_until));
  else
    v_id := p_slot_id;
    update public.schedule_slots
       set weekday = p_weekday, starts_at = p_starts_at, ends_at = p_ends_at, room_id = p_room_id,
           valid_from = v_from, valid_until = p_valid_until
     where id = v_id;

    delete from public.class_sessions cs
     where cs.slot_id = v_id and private.is_untouched_session(cs);

    select r.name into v_old_room from public.rooms r where r.id = v_old.room_id;
    if v_old.weekday <> p_weekday then
      v_changes := v_changes || jsonb_build_object('weekday', jsonb_build_object('old', v_old.weekday, 'new', p_weekday));
    end if;
    if v_old.starts_at <> p_starts_at then
      v_changes := v_changes || jsonb_build_object('starts_at', jsonb_build_object(
        'old', to_char(v_old.starts_at, 'HH24:MI'), 'new', to_char(p_starts_at, 'HH24:MI')));
    end if;
    if v_old.ends_at <> p_ends_at then
      v_changes := v_changes || jsonb_build_object('ends_at', jsonb_build_object(
        'old', to_char(v_old.ends_at, 'HH24:MI'), 'new', to_char(p_ends_at, 'HH24:MI')));
    end if;
    if v_old.room_id is distinct from p_room_id then
      v_changes := v_changes || jsonb_build_object('room', jsonb_build_object('old', v_old_room, 'new', v_new_room));
    end if;
    if v_old.valid_from <> v_from then
      v_changes := v_changes || jsonb_build_object('valid_from', jsonb_build_object('old', v_old.valid_from, 'new', v_from));
    end if;
    if v_old.valid_until is distinct from p_valid_until then
      v_changes := v_changes || jsonb_build_object('valid_until', jsonb_build_object('old', v_old.valid_until, 'new', p_valid_until));
    end if;
    if v_changes <> '{}'::jsonb then
      perform private.write_audit('schedule_slots.update', 'schedule_slots', v_id::text, v_org,
        v_changes || jsonb_build_object('title', v_group));
    end if;
  end if;

  perform private.generate_slot_sessions(v_id, greatest(v_from, v_today - 366), v_today + 84);

  -- Yangi mashg'ulotlar qo'shimcha yoki ko'chirilgan mashg'ulotlar bilan to'qnashmasin
  for v_session in
    select * from public.class_sessions cs
     where cs.slot_id = v_id and cs.session_date >= v_today and cs.status = 'scheduled'
     order by cs.session_date
  loop
    v_conflict := private.find_session_conflict(
      v_org, p_group_id, v_session.session_date, v_session.starts_at, v_session.ends_at, v_session.room_id, v_session.id);
    if v_conflict is not null then
      raise exception 'LMS:schedule_conflict' using errcode = 'P0001', detail = v_conflict::text;
    end if;
  end loop;

  return v_id;
end;
$$;

-- Slotni o'chirish: davomat, mavzu yoki qo'lda o'zgartirilgan mashg'ulotlar saqlanadi,
-- qolganlari (va kelajakdagi bekor qilinganlar) o'chiriladi.
create or replace function public.delete_schedule_slot(p_slot_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_slot  public.schedule_slots%rowtype;
  v_group text;
  v_room  text;
begin
  select * into v_slot from public.schedule_slots where id = p_slot_id for update;
  if not found or not private.can_manage_org(v_slot.organization_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  delete from public.class_sessions cs
   where cs.slot_id = p_slot_id
     and (private.is_untouched_session(cs)
          or (cs.status = 'cancelled' and cs.session_date >= private.today()
              and not exists (select 1 from public.attendance a where a.session_id = cs.id)));
  select g.name into v_group from public.groups g where g.id = v_slot.group_id;
  select r.name into v_room from public.rooms r where r.id = v_slot.room_id;
  delete from public.schedule_slots where id = p_slot_id;
  perform private.write_audit('schedule_slots.delete', 'schedule_slots', p_slot_id::text, v_slot.organization_id,
    jsonb_build_object('title', v_group, 'weekday', v_slot.weekday,
      'starts_at', to_char(v_slot.starts_at, 'HH24:MI'), 'ends_at', to_char(v_slot.ends_at, 'HH24:MI'),
      'room', v_room));
end;
$$;

-- Ko'rinadigan guruhlar jadvalidan [p_from, p_to] oralig'idagi mashg'ulotlarni yaratadi.
-- Sahifalar ma'lumot o'qishdan oldin chaqiradi (takroriy chaqiruv xavfsiz).
create or replace function public.ensure_sessions(p_from date, p_to date, p_group_id uuid default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_role  public.user_role := private.my_role();
  v_today date := private.today();
  v_slot  uuid;
begin
  if v_role is null then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 92
     or p_from < v_today - 800 or p_to > v_today + 400 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  for v_slot in
    select s.id
      from public.schedule_slots s
     where (p_group_id is null or s.group_id = p_group_id)
       and s.valid_from <= p_to
       and (s.valid_until is null or s.valid_until >= p_from)
       and (v_role = 'super_admin'
            or (v_role = 'admin' and s.organization_id = private.my_org_id())
            or (v_role = 'teacher' and s.group_id in (select private.my_teacher_group_ids()))
            or (v_role = 'student' and s.group_id in (select private.my_student_group_ids())))
  loop
    perform private.generate_slot_sessions(v_slot, p_from, p_to);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. RPC: mashg'ulotlar (faqat admin)
-- ---------------------------------------------------------------------
-- Qo'shimcha mashg'ulot
create or replace function public.add_class_session(
  p_group_id  uuid,
  p_date      date,
  p_starts_at time,
  p_ends_at   time,
  p_room_id   uuid default null)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_org      uuid;
  v_conflict jsonb;
  v_session  public.class_sessions%rowtype;
  v_room     text;
begin
  select g.organization_id into v_org from public.groups g where g.id = p_group_id;
  if v_org is null or not private.can_manage_org(v_org) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if p_date is null or p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at
     or p_ends_at - p_starts_at not between interval '10 minutes' and interval '8 hours'
     or p_date not between private.today() - 366 and private.today() + 366 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  if p_room_id is not null then
    select r.name into v_room from public.rooms r where r.id = p_room_id and r.organization_id = v_org;
    if v_room is null then
      raise exception 'LMS:not_found' using errcode = 'P0001';
    end if;
  end if;

  perform private.materialize_org_day(v_org, p_date);
  v_conflict := private.find_session_conflict(v_org, p_group_id, p_date, p_starts_at, p_ends_at, p_room_id, null);
  if v_conflict is not null then
    raise exception 'LMS:schedule_conflict' using errcode = 'P0001', detail = v_conflict::text;
  end if;

  insert into public.class_sessions
    (organization_id, group_id, session_date, starts_at, ends_at, room_id, is_extra, created_by)
  values (v_org, p_group_id, p_date, p_starts_at, p_ends_at, p_room_id, true, auth.uid())
  returning * into v_session;

  perform private.write_audit('class_sessions.insert', 'class_sessions', v_session.id::text, v_org,
    jsonb_build_object('title', private.session_title(v_session), 'session_date', p_date,
      'starts_at', to_char(p_starts_at, 'HH24:MI'), 'ends_at', to_char(p_ends_at, 'HH24:MI'), 'room', v_room));
  return v_session.id;
end;
$$;

-- Ko'chirish: sana, vaqt va xonani o'zgartirish. Davomat belgilangan mashg'ulotning sanasi o'zgarmaydi.
create or replace function public.update_class_session(
  p_session_id uuid,
  p_date       date,
  p_starts_at  time,
  p_ends_at    time,
  p_room_id    uuid default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v          public.class_sessions%rowtype;
  v_conflict jsonb;
  v_changes  jsonb := '{}'::jsonb;
  v_old_room text;
  v_new_room text;
begin
  select * into v from public.class_sessions where id = p_session_id for update;
  if not found or not private.can_manage_org(v.organization_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if v.status <> 'scheduled' then
    raise exception 'LMS:session_cancelled' using errcode = 'P0001';
  end if;
  if p_date is null or p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at
     or p_ends_at - p_starts_at not between interval '10 minutes' and interval '8 hours'
     or p_date not between private.today() - 366 and private.today() + 366 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  if p_date <> v.session_date and exists (select 1 from public.attendance a where a.session_id = v.id) then
    raise exception 'LMS:session_has_attendance' using errcode = 'P0001';
  end if;
  if p_room_id is not null then
    select r.name into v_new_room from public.rooms r where r.id = p_room_id and r.organization_id = v.organization_id;
    if v_new_room is null then
      raise exception 'LMS:not_found' using errcode = 'P0001';
    end if;
  end if;

  perform private.materialize_org_day(v.organization_id, p_date);
  v_conflict := private.find_session_conflict(
    v.organization_id, v.group_id, p_date, p_starts_at, p_ends_at, p_room_id, v.id);
  if v_conflict is not null then
    raise exception 'LMS:schedule_conflict' using errcode = 'P0001', detail = v_conflict::text;
  end if;

  select r.name into v_old_room from public.rooms r where r.id = v.room_id;
  if v.session_date <> p_date then
    v_changes := v_changes || jsonb_build_object('session_date', jsonb_build_object('old', v.session_date, 'new', p_date));
  end if;
  if v.starts_at <> p_starts_at then
    v_changes := v_changes || jsonb_build_object('starts_at', jsonb_build_object(
      'old', to_char(v.starts_at, 'HH24:MI'), 'new', to_char(p_starts_at, 'HH24:MI')));
  end if;
  if v.ends_at <> p_ends_at then
    v_changes := v_changes || jsonb_build_object('ends_at', jsonb_build_object(
      'old', to_char(v.ends_at, 'HH24:MI'), 'new', to_char(p_ends_at, 'HH24:MI')));
  end if;
  if v.room_id is distinct from p_room_id then
    v_changes := v_changes || jsonb_build_object('room', jsonb_build_object('old', v_old_room, 'new', v_new_room));
  end if;
  if v_changes = '{}'::jsonb then
    return;
  end if;

  update public.class_sessions
     set session_date = p_date, starts_at = p_starts_at, ends_at = p_ends_at, room_id = p_room_id,
         is_modified = true
   where id = v.id;
  perform private.write_audit('class_sessions.update', 'class_sessions', v.id::text, v.organization_id,
    v_changes || jsonb_build_object('title', private.session_title(v)));
end;
$$;

-- Bekor qilish (davomat belgilangan mashg'ulot bekor qilinmaydi)
create or replace function public.cancel_class_session(p_session_id uuid, p_reason text default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v        public.class_sessions%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into v from public.class_sessions where id = p_session_id for update;
  if not found or not private.can_manage_org(v.organization_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if char_length(v_reason) > 200 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  if v.status = 'cancelled' then
    return;
  end if;
  if exists (select 1 from public.attendance a where a.session_id = v.id) then
    raise exception 'LMS:session_has_attendance' using errcode = 'P0001';
  end if;
  update public.class_sessions set status = 'cancelled', cancel_reason = v_reason where id = v.id;
  perform private.write_audit('class_sessions.cancel', 'class_sessions', v.id::text, v.organization_id,
    jsonb_build_object('title', private.session_title(v), 'reason', v_reason));
end;
$$;

-- Bekor qilinganini tiklash (to'qnashuv qayta tekshiriladi)
create or replace function public.restore_class_session(p_session_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v          public.class_sessions%rowtype;
  v_conflict jsonb;
begin
  select * into v from public.class_sessions where id = p_session_id for update;
  if not found or not private.can_manage_org(v.organization_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if v.status = 'scheduled' then
    return;
  end if;
  v_conflict := private.find_session_conflict(
    v.organization_id, v.group_id, v.session_date, v.starts_at, v.ends_at, v.room_id, v.id);
  if v_conflict is not null then
    raise exception 'LMS:schedule_conflict' using errcode = 'P0001', detail = v_conflict::text;
  end if;
  update public.class_sessions set status = 'scheduled' where id = v.id;
  perform private.write_audit('class_sessions.restore', 'class_sessions', v.id::text, v.organization_id,
    jsonb_build_object('title', private.session_title(v)));
end;
$$;

-- Qo'shimcha mashg'ulotni o'chirish (davomatsiz)
create or replace function public.delete_class_session(p_session_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v public.class_sessions%rowtype;
begin
  select * into v from public.class_sessions where id = p_session_id for update;
  if not found or not private.can_manage_org(v.organization_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if not v.is_extra then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.attendance a where a.session_id = v.id) then
    raise exception 'LMS:session_has_attendance' using errcode = 'P0001';
  end if;
  delete from public.class_sessions where id = v.id;
  perform private.write_audit('class_sessions.delete', 'class_sessions', v.id::text, v.organization_id,
    jsonb_build_object('title', private.session_title(v)));
end;
$$;

-- Dam olish kuni: markazning shu sanadagi barcha mashg'ulotlarini bekor qilish.
-- Davomat belgilanganlari o'zgarmaydi. Natija: {cancelled, skipped}.
create or replace function public.cancel_day(p_date date, p_reason text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_org       uuid := private.admin_org_id();
  v_reason    text := nullif(btrim(coalesce(p_reason, '')), '');
  v_cancelled integer;
  v_skipped   integer;
begin
  if v_org is null then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  if p_date is null or p_date not between private.today() - 366 and private.today() + 366
     or char_length(v_reason) > 200 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  perform private.materialize_org_day(v_org, p_date);

  update public.class_sessions cs
     set status = 'cancelled', cancel_reason = v_reason
   where cs.organization_id = v_org and cs.session_date = p_date and cs.status = 'scheduled'
     and not exists (select 1 from public.attendance a where a.session_id = cs.id);
  get diagnostics v_cancelled = row_count;

  select count(*) into v_skipped
    from public.class_sessions cs
   where cs.organization_id = v_org and cs.session_date = p_date and cs.status = 'scheduled';

  perform private.write_audit('class_sessions.cancel_day', 'class_sessions', p_date::text, v_org,
    jsonb_build_object('title', to_char(p_date, 'DD.MM.YYYY'), 'reason', v_reason,
      'cancelled', v_cancelled, 'skipped', v_skipped));
  return jsonb_build_object('cancelled', v_cancelled, 'skipped', v_skipped);
end;
$$;

-- ---------------------------------------------------------------------
-- 7. RPC: davomat
-- ---------------------------------------------------------------------
-- Belgilar: [{"student_id": "...", "status": "present|late|absent|excused", "note": "..."}].
-- O'qituvchi — o'z guruhida, mashg'ulot kuni va keyingi attendance_edit_days kun ichida;
-- admin — o'z markazida, istalgan vaqtda. Kelajakdagi va bekor qilingan mashg'ulot
-- belgilanmaydi. O'tgan kun uchun o'zgarishlar audit jurnaliga yoziladi.
create or replace function public.save_attendance(
  p_session_id uuid,
  p_marks      jsonb,
  p_topic      text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v         public.class_sessions%rowtype;
  v_role    public.user_role := private.my_role();
  v_today   date := private.today();
  v_days    integer;
  v_late    boolean;
  v_mark    jsonb;
  v_student uuid;
  v_status  public.attendance_status;
  v_note    text;
  v_old     record;
  v_name    text;
  v_saved   integer := 0;
  v_changes jsonb := '[]'::jsonb;
  v_topic   text := nullif(btrim(coalesce(p_topic, '')), '');
begin
  select * into v from public.class_sessions where id = p_session_id for update;
  if not found or not coalesce(
       v_role = 'super_admin'
       or (v_role = 'admin' and v.organization_id = private.admin_org_id())
       or (v_role = 'teacher' and v.group_id in (select private.my_teacher_group_ids())), false) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if v.status <> 'scheduled' then
    raise exception 'LMS:session_cancelled' using errcode = 'P0001';
  end if;
  if v.session_date > v_today then
    raise exception 'LMS:session_in_future' using errcode = 'P0001';
  end if;
  if v_role = 'teacher' then
    select s.attendance_edit_days into v_days from public.app_settings s where s.id;
    if v_today - v.session_date > coalesce(v_days, 3) then
      raise exception 'LMS:attendance_locked' using errcode = 'P0001';
    end if;
  end if;
  if p_marks is null or jsonb_typeof(p_marks) <> 'array' or jsonb_array_length(p_marks) > 500
     or char_length(v_topic) > 300 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  v_late := v.session_date < v_today;

  for v_mark in select * from jsonb_array_elements(p_marks)
  loop
    if jsonb_typeof(v_mark) <> 'object' then
      raise exception 'LMS:invalid_input' using errcode = 'P0001';
    end if;
    v_student := private.try_uuid(v_mark ->> 'student_id');
    v_note := nullif(btrim(coalesce(v_mark ->> 'note', '')), '');
    if v_student is null or coalesce(v_mark ->> 'status', '') not in ('present', 'late', 'absent', 'excused')
       or char_length(v_note) > 200 then
      raise exception 'LMS:invalid_input' using errcode = 'P0001';
    end if;
    v_status := (v_mark ->> 'status')::public.attendance_status;

    select a.status, a.note into v_old
      from public.attendance a where a.session_id = v.id and a.student_id = v_student;
    if not found then
      -- Yangi belgi faqat guruhning hozirgi o'quvchisiga
      if not exists (select 1 from public.group_members gm
                      where gm.group_id = v.group_id and gm.user_id = v_student and gm.member_role = 'student') then
        raise exception 'LMS:not_a_group_student' using errcode = 'P0001';
      end if;
    elsif v_old.status = v_status and v_old.note is not distinct from v_note then
      continue;
    end if;

    insert into public.attendance (session_id, student_id, organization_id, group_id, status, note, marked_by, marked_at)
    values (v.id, v_student, v.organization_id, v.group_id, v_status, v_note, auth.uid(), now())
    on conflict (session_id, student_id) do update
       set status = excluded.status, note = excluded.note,
           marked_by = excluded.marked_by, marked_at = excluded.marked_at;
    v_saved := v_saved + 1;

    if v_late then
      select p.full_name into v_name from public.profiles p where p.id = v_student;
      v_changes := v_changes || jsonb_build_array(jsonb_build_object(
        'student', v_name, 'old', v_old.status, 'new', v_status));
    end if;
  end loop;

  if v_topic is distinct from v.topic then
    update public.class_sessions set topic = v_topic where id = v.id;
  end if;

  if v_late and jsonb_array_length(v_changes) > 0 then
    perform private.write_audit('attendance.late_edit', 'class_sessions', v.id::text, v.organization_id,
      jsonb_build_object('title', private.session_title(v), 'changes', v_changes));
  end if;
  return jsonb_build_object('saved', v_saved);
end;
$$;

-- ---------------------------------------------------------------------
-- 8. O'qish funksiyalari (SECURITY INVOKER — doirani RLS belgilaydi)
-- ---------------------------------------------------------------------
-- Jadval: oraliqdagi mashg'ulotlar (guruh, xona, o'qituvchi bo'yicha filtr).
-- Oraliq 62 kundan oshmaydi. Har bir mashg'ulotda davomat hisoblagichlari
-- va joriy o'quvchining o'z belgisi (my_status).
create or replace function public.schedule_sessions(
  p_from       date,
  p_to         date,
  p_group_id   uuid default null,
  p_room_id    uuid default null,
  p_teacher_id uuid default null)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with ses as (
    select cs.*
      from public.class_sessions cs
     where (select private.my_role()) is not null
       and p_from is not null and p_to is not null and p_to >= p_from and p_to - p_from <= 62
       and cs.session_date between p_from and p_to
       and (p_group_id is null or cs.group_id = p_group_id)
       and (p_room_id is null or cs.room_id = p_room_id)
       and (p_teacher_id is null or exists (
             select 1 from public.group_members gm
              where gm.group_id = cs.group_id and gm.user_id = p_teacher_id and gm.member_role = 'teacher'))
  ), att as (
    select a.session_id,
           count(*) as marked,
           count(*) filter (where a.status in ('present', 'late')) as attended,
           count(*) filter (where a.status = 'absent') as absent,
           count(*) filter (where a.status = 'excused') as excused,
           max(a.status::text) filter (where a.student_id = (select auth.uid())) as my_status
      from public.attendance a
     where a.session_id in (select id from ses)
     group by a.session_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id,
           'group_id', s.group_id,
           'group_name', g.name,
           'date', s.session_date,
           'starts_at', to_char(s.starts_at, 'HH24:MI'),
           'ends_at', to_char(s.ends_at, 'HH24:MI'),
           'room_id', s.room_id,
           'room_name', r.name,
           'status', s.status,
           'is_extra', s.is_extra,
           'is_modified', s.is_modified,
           'cancel_reason', s.cancel_reason,
           'topic', s.topic,
           'teachers', coalesce((
              select jsonb_agg(p.full_name order by p.full_name)
                from public.group_members gm
                join public.profiles p on p.id = gm.user_id
               where gm.group_id = s.group_id and gm.member_role = 'teacher'), '[]'::jsonb),
           'students', (select count(*) from public.group_members gm
                         where gm.group_id = s.group_id and gm.member_role = 'student'),
           'marked', coalesce(ac.marked, 0),
           'attended', coalesce(ac.attended, 0),
           'absent', coalesce(ac.absent, 0),
           'excused', coalesce(ac.excused, 0),
           'my_status', ac.my_status)
         order by s.session_date, s.starts_at, g.name), '[]'::jsonb)
    from ses s
    join public.groups g on g.id = s.group_id
    left join public.rooms r on r.id = s.room_id
    left join att ac on ac.session_id = s.id
$$;

-- Bitta mashg'ulot: tafsilotlar, guruh o'quvchilari va ularning belgilari.
-- O'quvchi bu funksiyadan foydalana olmaydi.
create or replace function public.session_detail(p_session_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with ses as (
    select cs.*
      from public.class_sessions cs
     where cs.id = p_session_id
       and (select private.my_role()) in ('super_admin', 'admin', 'teacher')
  ), marks as (
    select a.student_id, a.status, a.note, a.marked_at, a.marked_by
      from public.attendance a where a.session_id = (select id from ses)
  ), stu as (
    select p.id, p.full_name, p.username, p.status, true as member
      from public.group_members gm
      join public.profiles p on p.id = gm.user_id
     where gm.group_id = (select group_id from ses) and gm.member_role = 'student'
    union all
    select p.id, p.full_name, p.username, p.status, false
      from public.profiles p
     where p.id in (select student_id from marks)
       and not exists (select 1 from public.group_members gm
                        where gm.group_id = (select group_id from ses) and gm.user_id = p.id
                          and gm.member_role = 'student')
  )
  select case when not exists (select 1 from ses) then null else (
    select jsonb_build_object(
      'id', s.id,
      'group_id', s.group_id,
      'group_name', g.name,
      'date', s.session_date,
      'starts_at', to_char(s.starts_at, 'HH24:MI'),
      'ends_at', to_char(s.ends_at, 'HH24:MI'),
      'room_id', s.room_id,
      'room_name', r.name,
      'status', s.status,
      'is_extra', s.is_extra,
      'is_modified', s.is_modified,
      'cancel_reason', s.cancel_reason,
      'topic', s.topic,
      'edit_days', (select st.attendance_edit_days from public.app_settings st where st.id),
      'teachers', coalesce((
         select jsonb_agg(p.full_name order by p.full_name)
           from public.group_members gm
           join public.profiles p on p.id = gm.user_id
          where gm.group_id = s.group_id and gm.member_role = 'teacher'), '[]'::jsonb),
      'students', coalesce((
         select jsonb_agg(jsonb_build_object(
                  'id', st.id, 'full_name', st.full_name, 'username', st.username, 'status', st.status,
                  'member', st.member, 'mark', mk.status, 'note', mk.note, 'marked_at', mk.marked_at)
                order by st.full_name)
           from stu st
           left join marks mk on mk.student_id = st.id), '[]'::jsonb),
      'marked_by', (select p.full_name from marks mk join public.profiles p on p.id = mk.marked_by
                     order by mk.marked_at desc limit 1),
      'marked_at', (select max(marked_at) from marks))
      from ses s
      join public.groups g on g.id = s.group_id
      left join public.rooms r on r.id = s.room_id) end
$$;

-- Guruhning davomat jurnali: oraliqdagi mashg'ulotlar, o'quvchilar va belgilar (92 kungacha).
create or replace function public.group_attendance(p_group_id uuid, p_from date, p_to date)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with grp as (
    select g.id, g.name
      from public.groups g
     where g.id = p_group_id
       and (select private.my_role()) in ('super_admin', 'admin', 'teacher')
       and p_from is not null and p_to is not null and p_to >= p_from and p_to - p_from <= 92
  ), ses as (
    select cs.id, cs.session_date, cs.starts_at, cs.ends_at, cs.status, cs.topic, cs.is_extra, cs.cancel_reason
      from public.class_sessions cs
     where cs.group_id = (select id from grp) and cs.session_date between p_from and p_to
  ), marks as (
    select a.session_id, a.student_id, a.status, a.note
      from public.attendance a
     where a.session_id in (select id from ses)
  ), stu as (
    select p.id, p.full_name, p.username, p.status, true as member
      from public.group_members gm
      join public.profiles p on p.id = gm.user_id
     where gm.group_id = (select id from grp) and gm.member_role = 'student'
    union all
    select p.id, p.full_name, p.username, p.status, false
      from public.profiles p
     where p.id in (select student_id from marks)
       and not exists (select 1 from public.group_members gm
                        where gm.group_id = (select id from grp) and gm.user_id = p.id
                          and gm.member_role = 'student')
  )
  select case when not exists (select 1 from grp) then null else jsonb_build_object(
    'group', (select jsonb_build_object('id', id, 'name', name) from grp),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'date', s.session_date,
               'starts_at', to_char(s.starts_at, 'HH24:MI'), 'ends_at', to_char(s.ends_at, 'HH24:MI'),
               'status', s.status, 'topic', s.topic, 'is_extra', s.is_extra, 'cancel_reason', s.cancel_reason)
             order by s.session_date, s.starts_at)
        from ses s), '[]'::jsonb),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', st.id, 'full_name', st.full_name, 'username', st.username,
               'status', st.status, 'member', st.member)
             order by st.full_name)
        from stu st), '[]'::jsonb),
    'marks', coalesce((
      select jsonb_agg(jsonb_build_object(
               'session_id', mk.session_id, 'student_id', mk.student_id, 'status', mk.status, 'note', mk.note))
        from marks mk), '[]'::jsonb)
  ) end
$$;

-- O'quvchining davomati: guruhlari, oraliqdagi mashg'ulotlar va o'z belgilari.
-- O'quvchi faqat o'zini, o'qituvchi — o'z guruhlaridagi mashg'ulotlarni ko'radi.
create or replace function public.student_attendance(p_student_id uuid, p_from date, p_to date)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with stu as (
    select p.id
      from public.profiles p
     where p.id = p_student_id and p.role = 'student'
       and p_from is not null and p_to is not null and p_to >= p_from and p_to - p_from <= 400
       and ((select private.my_role()) in ('super_admin', 'admin', 'teacher')
            or ((select private.my_role()) = 'student' and p_student_id = (select auth.uid())))
  ), grps as (
    select g.id, g.name
      from public.group_members gm
      join public.groups g on g.id = gm.group_id
     where gm.user_id = (select id from stu) and gm.member_role = 'student'
  ), ses as (
    select cs.id, cs.group_id, cs.session_date, cs.starts_at, cs.ends_at, cs.status, cs.topic, cs.cancel_reason
      from public.class_sessions cs
     where cs.group_id in (select id from grps) and cs.session_date between p_from and p_to
  ), marks as (
    select a.session_id, a.status, a.note
      from public.attendance a
     where a.student_id = (select id from stu) and a.session_id in (select id from ses)
  )
  select case when not exists (select 1 from stu) then null else jsonb_build_object(
    'groups', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name) from grps), '[]'::jsonb),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'group_id', s.group_id, 'date', s.session_date,
               'starts_at', to_char(s.starts_at, 'HH24:MI'), 'ends_at', to_char(s.ends_at, 'HH24:MI'),
               'status', s.status, 'topic', s.topic, 'cancel_reason', s.cancel_reason,
               'mark', mk.status, 'note', mk.note)
             order by s.session_date desc, s.starts_at desc)
        from ses s
        left join marks mk on mk.session_id = s.id), '[]'::jsonb)
  ) end
$$;

-- Bosh sahifa uchun: bugungi mashg'ulotlar va oxirgi N kun davomati.
create or replace function public.attendance_overview(p_days integer default 30)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select private.today() as today, greatest(1, least(coalesce(p_days, 30), 366)) as days
  ), ses as (
    select cs.id, cs.session_date, cs.status
      from public.class_sessions cs, params pr
     where (select private.my_role()) in ('super_admin', 'admin', 'teacher')
       and cs.session_date between pr.today - (pr.days - 1) and pr.today
  ), att as (
    select a.session_id, a.status
      from public.attendance a
     where a.session_id in (select id from ses where status = 'scheduled')
  )
  select jsonb_build_object(
    'today', (select count(*) from ses, params pr where ses.session_date = pr.today and ses.status = 'scheduled'),
    'today_cancelled', (select count(*) from ses, params pr where ses.session_date = pr.today and ses.status = 'cancelled'),
    'held', (select count(*) from ses, params pr where ses.status = 'scheduled' and ses.session_date < pr.today),
    'unmarked', (select count(*) from ses, params pr
                  where ses.status = 'scheduled' and ses.session_date < pr.today
                    and not exists (select 1 from att where att.session_id = ses.id)),
    'present', (select count(*) from att where status = 'present'),
    'late', (select count(*) from att where status = 'late'),
    'absent', (select count(*) from att where status = 'absent'),
    'excused', (select count(*) from att where status = 'excused'))
$$;

-- ---------------------------------------------------------------------
-- Ruxsatlar: anon hech birini chaqira olmaydi
-- ---------------------------------------------------------------------
revoke execute on function
  public.save_schedule_slot(uuid, uuid, smallint, time, time, uuid, date, date),
  public.delete_schedule_slot(uuid),
  public.ensure_sessions(date, date, uuid),
  public.add_class_session(uuid, date, time, time, uuid),
  public.update_class_session(uuid, date, time, time, uuid),
  public.cancel_class_session(uuid, text),
  public.restore_class_session(uuid),
  public.delete_class_session(uuid),
  public.cancel_day(date, text),
  public.save_attendance(uuid, jsonb, text),
  public.schedule_sessions(date, date, uuid, uuid, uuid),
  public.session_detail(uuid),
  public.group_attendance(uuid, date, date),
  public.student_attendance(uuid, date, date),
  public.attendance_overview(integer)
from public, anon;

grant execute on function
  public.save_schedule_slot(uuid, uuid, smallint, time, time, uuid, date, date),
  public.delete_schedule_slot(uuid),
  public.ensure_sessions(date, date, uuid),
  public.add_class_session(uuid, date, time, time, uuid),
  public.update_class_session(uuid, date, time, time, uuid),
  public.cancel_class_session(uuid, text),
  public.restore_class_session(uuid),
  public.delete_class_session(uuid),
  public.cancel_day(date, text),
  public.save_attendance(uuid, jsonb, text),
  public.schedule_sessions(date, date, uuid, uuid, uuid),
  public.session_detail(uuid),
  public.group_attendance(uuid, date, date),
  public.student_attendance(uuid, date, date),
  public.attendance_overview(integer)
to authenticated, service_role;
