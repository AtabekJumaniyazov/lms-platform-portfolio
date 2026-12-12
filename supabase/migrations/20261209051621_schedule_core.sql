-- =====================================================================
-- 6-bosqich (1/3): xonalar, haftalik dars jadvali, mashg'ulotlar va davomat
-- ---------------------------------------------------------------------
-- Tuzilma:
--   * rooms           — markaz xonalari (admin boshqaradi);
--   * schedule_slots  — guruhning haftalik jadvali (hafta kuni, vaqt, xona,
--                       amal qilish oralig'i);
--   * class_sessions  — aniq sanadagi mashg'ulotlar. Jadvaldan avtomatik
--                       yaratiladi (slot_id + occurrence_date yagona), admin
--                       ko'chiradi, bekor qiladi yoki qo'shimcha qo'shadi;
--   * attendance      — mashg'ulotdagi har bir o'quvchining davomati.
-- Yozish faqat SECURITY DEFINER RPC'lar orqali (rooms bundan mustasno —
-- oddiy CRUD, RLS bilan). Barcha vaqtlar Toshkent vaqti (UTC+5): sana —
-- date, vaqt — time (mintaqasiz).
-- To'qnashuv: bir xona, bitta guruh yoki umumiy o'qituvchili guruhlar bir
-- vaqtda ikki mashg'ulotga ega bo'lolmaydi.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Turlar va sozlama
-- ---------------------------------------------------------------------
create type public.session_status    as enum ('scheduled', 'cancelled');
create type public.attendance_status as enum ('present', 'late', 'absent', 'excused');

alter table public.app_settings
  add column attendance_edit_days integer not null default 3
  check (attendance_edit_days between 0 and 30);
comment on column public.app_settings.attendance_edit_days is
  'O''qituvchi davomatni mashg''ulotdan keyin necha kun ichida o''zgartira oladi (0 — faqat o''sha kuni). Admin — cheklovsiz.';

-- Toshkent bo'yicha bugungi sana
create or replace function private.today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Asia/Tashkent')::date
$$;

-- ---------------------------------------------------------------------
-- 2. Jadvallar
-- ---------------------------------------------------------------------
create table public.rooms (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  name             text not null check (char_length(btrim(name)) between 1 and 60),
  capacity         integer check (capacity between 1 and 1000),
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create unique index rooms_org_name_key on public.rooms (organization_id, lower(btrim(name)));
comment on table public.rooms is 'Markaz xonalari (auditoriyalar). Jadval to''qnashuvi xona bo''yicha tekshiriladi.';

create table public.schedule_slots (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null,     -- trigger: guruhdan
  group_id         uuid not null references public.groups (id) on delete cascade,
  weekday          smallint not null check (weekday between 1 and 7),   -- ISO: 1 = dushanba … 7 = yakshanba
  starts_at        time not null,
  ends_at          time not null,
  room_id          uuid references public.rooms (id) on delete restrict,
  valid_from       date not null,
  valid_until      date,              -- NULL — muddatsiz
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint schedule_slots_time_check check (
    ends_at > starts_at and ends_at - starts_at between interval '10 minutes' and interval '8 hours'),
  constraint schedule_slots_validity_check check (valid_until is null or valid_until >= valid_from)
);
create index schedule_slots_group_idx       on public.schedule_slots (group_id);
create index schedule_slots_org_weekday_idx on public.schedule_slots (organization_id, weekday);
create index schedule_slots_room_idx        on public.schedule_slots (room_id) where room_id is not null;
comment on table public.schedule_slots is 'Guruhning haftalik jadvali: hafta kuni, vaqt, xona va amal qilish oralig''i.';

create table public.class_sessions (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null,     -- trigger: guruhdan
  group_id         uuid not null references public.groups (id) on delete cascade,
  slot_id          uuid references public.schedule_slots (id) on delete set null,
  occurrence_date  date,              -- jadvaldagi asl sana (ko'chirilsa ham o'zgarmaydi)
  session_date     date not null,
  starts_at        time not null,
  ends_at          time not null,
  room_id          uuid references public.rooms (id) on delete set null,
  status           public.session_status not null default 'scheduled',
  is_extra         boolean not null default false,   -- qo'lda qo'shilgan
  is_modified      boolean not null default false,   -- sana/vaqt/xona qo'lda o'zgartirilgan
  cancel_reason    text check (char_length(cancel_reason) <= 200),
  topic            text check (char_length(topic) <= 300),
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint class_sessions_time_check check (
    ends_at > starts_at and ends_at - starts_at between interval '10 minutes' and interval '8 hours'),
  constraint class_sessions_occurrence_check check (slot_id is null or occurrence_date is not null)
);
create unique index class_sessions_slot_occurrence_key
  on public.class_sessions (slot_id, occurrence_date) where slot_id is not null;
create index class_sessions_org_date_idx   on public.class_sessions (organization_id, session_date);
create index class_sessions_group_date_idx on public.class_sessions (group_id, session_date);
create index class_sessions_room_date_idx  on public.class_sessions (room_id, session_date) where room_id is not null;
comment on table public.class_sessions is 'Aniq sanadagi mashg''ulotlar: jadvaldan yaratilgan yoki qo''lda qo''shilgan.';

create table public.attendance (
  session_id       uuid not null references public.class_sessions (id) on delete cascade,
  student_id       uuid not null references public.profiles (id) on delete cascade,
  organization_id  uuid not null,     -- trigger: mashg'ulotdan
  group_id         uuid not null,     -- trigger: mashg'ulotdan
  status           public.attendance_status not null,
  note             text check (char_length(note) <= 200),
  marked_by        uuid references public.profiles (id) on delete set null,
  marked_at        timestamptz not null default now(),
  primary key (session_id, student_id)
);
create index attendance_student_idx on public.attendance (student_id);
create index attendance_group_idx   on public.attendance (group_id, student_id);
comment on table public.attendance is 'Davomat: keldi / kechikdi / kelmadi / sababli. Faqat save_attendance orqali yoziladi.';

-- ---------------------------------------------------------------------
-- 3. Yaxlitlik triggerlari
-- ---------------------------------------------------------------------
create or replace function private.tg_schedule_slots_fill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.group_id is distinct from old.group_id then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  select g.organization_id into new.organization_id from public.groups g where g.id = new.group_id;
  if new.organization_id is null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if new.room_id is not null and not exists (
       select 1 from public.rooms r where r.id = new.room_id and r.organization_id = new.organization_id) then
    raise exception 'LMS:cross_org_link' using errcode = 'P0001';
  end if;
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
  end if;
  return new;
end;
$$;

create or replace function private.tg_class_sessions_fill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.group_id is distinct from old.group_id then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  select g.organization_id into new.organization_id from public.groups g where g.id = new.group_id;
  if new.organization_id is null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if new.room_id is not null and not exists (
       select 1 from public.rooms r where r.id = new.room_id and r.organization_id = new.organization_id) then
    raise exception 'LMS:cross_org_link' using errcode = 'P0001';
  end if;
  if new.status = 'scheduled' then
    new.cancel_reason := null;
  end if;
  new.cancel_reason := nullif(btrim(new.cancel_reason), '');
  new.topic := nullif(btrim(new.topic), '');
  return new;
end;
$$;

create or replace function private.tg_attendance_fill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select cs.organization_id, cs.group_id into new.organization_id, new.group_id
    from public.class_sessions cs where cs.id = new.session_id;
  if new.group_id is null then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  new.note := nullif(btrim(new.note), '');
  return new;
end;
$$;

-- Kelajakdagi mashg'ulotlarda ishlatilayotgan xonani o'chirib bo'lmaydi
-- (haftalik jadvaldagi xona — FK restrict bilan himoyalangan).
create or replace function private.tg_rooms_guard_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.class_sessions cs
              where cs.room_id = old.id and cs.status = 'scheduled' and cs.session_date >= private.today()) then
    raise exception 'LMS:room_in_use' using errcode = 'P0001';
  end if;
  return old;
end;
$$;

create trigger rooms_fill before insert or update on public.rooms
  for each row execute function private.tg_org_owned_fill();
create trigger rooms_updated_at before update on public.rooms
  for each row execute function private.tg_set_updated_at();
create trigger rooms_guard_delete before delete on public.rooms
  for each row execute function private.tg_rooms_guard_delete();
create trigger audit_rooms after insert or update or delete on public.rooms
  for each row execute function private.tg_audit();

create trigger schedule_slots_fill before insert or update on public.schedule_slots
  for each row execute function private.tg_schedule_slots_fill();
create trigger schedule_slots_updated_at before update on public.schedule_slots
  for each row execute function private.tg_set_updated_at();

create trigger class_sessions_fill before insert or update on public.class_sessions
  for each row execute function private.tg_class_sessions_fill();
create trigger class_sessions_updated_at before update on public.class_sessions
  for each row execute function private.tg_set_updated_at();

create trigger attendance_fill before insert or update on public.attendance
  for each row execute function private.tg_attendance_fill();

-- ---------------------------------------------------------------------
-- 4. Yordamchilar: to'qnashuv va mashg'ulotlarni yaratish
-- ---------------------------------------------------------------------
-- Ikki guruhning umumiy o'qituvchisi bormi
create or replace function private.groups_share_teacher(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.group_members x
      join public.group_members y on y.user_id = x.user_id and y.member_role = 'teacher'
     where x.group_id = p_a and x.member_role = 'teacher' and y.group_id = p_b)
$$;

-- Haftalik jadval darajasidagi to'qnashuv (hafta kuni, vaqt va amal qilish oralig'i kesishadi)
create or replace function private.find_slot_conflict(
  p_org uuid, p_group uuid, p_weekday smallint, p_starts time, p_ends time, p_room uuid,
  p_from date, p_until date, p_exclude uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'kind', case when p_room is not null and s.room_id = p_room then 'room'
                        when s.group_id = p_group then 'group'
                        else 'teacher' end,
           'group', g.name,
           'weekday', s.weekday,
           'starts_at', to_char(s.starts_at, 'HH24:MI'),
           'ends_at', to_char(s.ends_at, 'HH24:MI'),
           'room', r.name)
    from public.schedule_slots s
    join public.groups g on g.id = s.group_id
    left join public.rooms r on r.id = s.room_id
   where s.organization_id = p_org
     and s.weekday = p_weekday
     and (p_exclude is null or s.id <> p_exclude)
     and s.starts_at < p_ends and p_starts < s.ends_at
     and s.valid_from <= coalesce(p_until, 'infinity'::date)
     and p_from <= coalesce(s.valid_until, 'infinity'::date)
     and ((p_room is not null and s.room_id = p_room)
          or s.group_id = p_group
          or private.groups_share_teacher(s.group_id, p_group))
   order by s.starts_at
   limit 1
$$;

-- Aniq sanadagi to'qnashuv (bekor qilinganlar hisobga olinmaydi)
create or replace function private.find_session_conflict(
  p_org uuid, p_group uuid, p_date date, p_starts time, p_ends time, p_room uuid, p_exclude uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'kind', case when p_room is not null and s.room_id = p_room then 'room'
                        when s.group_id = p_group then 'group'
                        else 'teacher' end,
           'group', g.name,
           'date', s.session_date,
           'starts_at', to_char(s.starts_at, 'HH24:MI'),
           'ends_at', to_char(s.ends_at, 'HH24:MI'),
           'room', r.name)
    from public.class_sessions s
    join public.groups g on g.id = s.group_id
    left join public.rooms r on r.id = s.room_id
   where s.organization_id = p_org
     and s.session_date = p_date
     and s.status = 'scheduled'
     and (p_exclude is null or s.id <> p_exclude)
     and s.starts_at < p_ends and p_starts < s.ends_at
     and ((p_room is not null and s.room_id = p_room)
          or s.group_id = p_group
          or private.groups_share_teacher(s.group_id, p_group))
   order by s.starts_at
   limit 1
$$;

-- Slot uchun [p_from, p_to] oralig'idagi mashg'ulotlarni yaratadi (borini o'tkazib yuboradi)
create or replace function private.generate_slot_sessions(p_slot_id uuid, p_from date, p_to date)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s       public.schedule_slots%rowtype;
  v_from  date;
  v_to    date;
  v_count integer;
begin
  select * into s from public.schedule_slots where id = p_slot_id;
  if not found then
    return 0;
  end if;
  v_from := greatest(p_from, s.valid_from);
  v_to   := least(p_to, coalesce(s.valid_until, p_to));
  if v_from > v_to then
    return 0;
  end if;
  insert into public.class_sessions
    (organization_id, group_id, slot_id, occurrence_date, session_date, starts_at, ends_at, room_id)
  select s.organization_id, s.group_id, s.id, d::date, d::date, s.starts_at, s.ends_at, s.room_id
    from generate_series(v_from::timestamp, v_to::timestamp, interval '1 day') as d
   where extract(isodow from d) = s.weekday
  on conflict (slot_id, occurrence_date) where slot_id is not null do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Markazning bir kunidagi jadval mashg'ulotlari (ko'chirish/qo'shishdan oldin to'qnashuvni to'g'ri tekshirish uchun)
create or replace function private.materialize_org_day(p_org uuid, p_date date)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_slot uuid;
begin
  for v_slot in
    select s.id from public.schedule_slots s
     where s.organization_id = p_org
       and s.weekday = extract(isodow from p_date)
       and s.valid_from <= p_date
       and (s.valid_until is null or s.valid_until >= p_date)
  loop
    perform private.generate_slot_sessions(v_slot, p_date, p_date);
  end loop;
end;
$$;

-- Tegilmagan mashg'ulot: rejalashtirilgan, qo'lda o'zgartirilmagan, mavzusiz va davomatsiz
create or replace function private.is_untouched_session(p_session public.class_sessions)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_session.status = 'scheduled'
     and not p_session.is_modified
     and not p_session.is_extra
     and p_session.topic is null
     and not exists (select 1 from public.attendance a where a.session_id = p_session.id)
$$;

-- Audit uchun mashg'ulot nomi: "Guruh — 15.12.2026 14:00"
create or replace function private.session_title(p_session public.class_sessions)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select concat_ws(' — ', g.name,
           to_char(p_session.session_date, 'DD.MM.YYYY') || ' ' || to_char(p_session.starts_at, 'HH24:MI'))
    from public.groups g where g.id = p_session.group_id
$$;

-- Mashg'ulotni boshqarish huquqi: super admin yoki markaz admini.
-- NULL hech qachon "ruxsat" bo'lmasligi uchun coalesce (admin_org_id() admin bo'lmaganda NULL).
create or replace function private.can_manage_org(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.is_super_admin() or (p_org is not null and p_org = private.admin_org_id()), false)
$$;

-- ---------------------------------------------------------------------
-- Xavfsizlik: RLS darhol yoqiladi (siyosatlar — 3-qismda), jadvallar va
-- yordamchi funksiyalar yopiq holda yaratiladi.
-- ---------------------------------------------------------------------
alter table public.rooms          enable row level security;
alter table public.schedule_slots enable row level security;
alter table public.class_sessions enable row level security;
alter table public.attendance     enable row level security;
revoke all on public.rooms, public.schedule_slots, public.class_sessions, public.attendance from anon, authenticated;
grant all on public.rooms, public.schedule_slots, public.class_sessions, public.attendance to service_role;

revoke execute on function
  private.today(),
  private.tg_schedule_slots_fill(),
  private.tg_class_sessions_fill(),
  private.tg_attendance_fill(),
  private.tg_rooms_guard_delete(),
  private.groups_share_teacher(uuid, uuid),
  private.find_slot_conflict(uuid, uuid, smallint, time, time, uuid, date, date, uuid),
  private.find_session_conflict(uuid, uuid, date, time, time, uuid, uuid),
  private.generate_slot_sessions(uuid, date, date),
  private.materialize_org_day(uuid, date),
  private.is_untouched_session(public.class_sessions),
  private.session_title(public.class_sessions),
  private.can_manage_org(uuid)
from public, anon, authenticated;
-- SECURITY INVOKER funksiyalar ichida chaqiriladi
grant execute on function private.today() to authenticated;
-- service_role'ga faqat shu bosqich yordamchilari (avvalgi yopiq funksiyalar yopiqligicha qoladi)
grant execute on function
  private.today(),
  private.groups_share_teacher(uuid, uuid),
  private.find_slot_conflict(uuid, uuid, smallint, time, time, uuid, date, date, uuid),
  private.find_session_conflict(uuid, uuid, date, time, time, uuid, uuid),
  private.generate_slot_sessions(uuid, date, date),
  private.materialize_org_day(uuid, date),
  private.is_untouched_session(public.class_sessions),
  private.session_title(public.class_sessions),
  private.can_manage_org(uuid)
to service_role;
