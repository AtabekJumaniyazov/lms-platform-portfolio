-- =====================================================================
-- 9-bosqich: Telegram xabarnomalar (bitta umumiy bot).
-- * Ulanish: foydalanuvchi (yoki ota-ona) bir martalik kod bilan botga ulanadi.
-- * Hodisalar triggerlar orqali navbatga (outbox) yoziladi; ilova navbatni
--   server kaliti bilan oladi, xabarni foydalanuvchi tilida chizib yuboradi.
-- * Kim nimani olishini baza hal qiladi: ota-ona faqat oʻz farzandiga oid xabar oladi.
-- * Bot tokeni faqat ilova muhitida (.env / Vercel) — bazada saqlanmaydi.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Jadvallar
-- ---------------------------------------------------------------------
-- Telegram chat <-> profil. kind = 'self': chat — shu foydalanuvchining oʻzi;
-- kind = 'parent': chat — profile_id oʻquvchisining ota-onasi.
create table public.telegram_links (
  id              uuid primary key default gen_random_uuid(),
  chat_id         bigint not null,
  kind            text not null check (kind in ('self', 'parent')),
  profile_id      uuid not null references public.profiles (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete cascade,
  tg_username     text check (char_length(tg_username) <= 64),
  tg_name         text check (char_length(tg_name) <= 200),
  language        text not null default 'uz' check (language in ('uz', 'ru', 'en')),
  muted           text[] not null default '{}',
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  unique (chat_id, profile_id, kind)
);
comment on table public.telegram_links is 'Telegram ulanishlari: self — foydalanuvchining oʻzi, parent — oʻquvchining ota-onasi.';
comment on column public.telegram_links.muted is 'Oʻchirilgan xabar turlari: attendance, grades, assignments, payments, schedule, announcements, digest.';
create index telegram_links_profile_idx on public.telegram_links (profile_id, kind);
create index telegram_links_org_idx on public.telegram_links (organization_id);
create index telegram_links_chat_idx on public.telegram_links (chat_id);

-- Bir martalik ulanish kodlari (faqat xeshi saqlanadi)
create table private.telegram_codes (
  code_hash       text primary key,
  kind            text not null check (kind in ('self', 'parent')),
  profile_id      uuid not null references public.profiles (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete cascade,
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null,
  used_at         timestamptz
);
create index telegram_codes_creator_idx on private.telegram_codes (created_by, created_at);

-- Yuborish navbati
create table private.telegram_outbox (
  id          bigint generated always as identity primary key,
  link_id     uuid not null references public.telegram_links (id) on delete cascade,
  event       text not null,
  payload     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  send_after  timestamptz not null default now(),
  attempts    smallint not null default 0,
  sent_at     timestamptz,
  failed_at   timestamptz,
  last_error  text
);
create index telegram_outbox_due_idx on private.telegram_outbox (send_after) where sent_at is null and failed_at is null;
create index telegram_outbox_link_idx on private.telegram_outbox (link_id);
create index telegram_outbox_announcement_idx on private.telegram_outbox ((payload ->> 'announcement_id')) where event = 'announcement';

-- Kunlik ishlar bir kunda bir marta bajarilishi uchun
create table private.telegram_state (
  key   text primary key,
  value text not null
);

-- Admin eʼlonlari
create table public.announcements (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  author_id       uuid references public.profiles (id) on delete set null,
  body            text not null check (char_length(btrim(body)) between 1 and 3000),
  group_ids       uuid[] not null default '{}',
  audience        text[] not null check (audience <@ array['student', 'parent', 'teacher'] and cardinality(audience) > 0),
  recipients      integer not null default 0,
  created_at      timestamptz not null default now()
);
comment on column public.announcements.group_ids is 'Boʻsh — butun markaz.';
create index announcements_org_idx on public.announcements (organization_id, created_at desc);

-- ---------------------------------------------------------------------
-- 2. Navbatga yozish
-- ---------------------------------------------------------------------
-- Xabar turi -> sozlamadagi toifa
create or replace function private.telegram_category(p_event text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_event = 'attendance' then 'attendance'
    when p_event = 'grade' then 'grades'
    when p_event in ('assignment_new', 'deadline') then 'assignments'
    when p_event in ('payment', 'debt') then 'payments'
    when p_event like 'session_%' then 'schedule'
    when p_event = 'announcement' then 'announcements'
    else 'digest'
  end
$$;

-- Profilga oid xabar: oʻzining ulanishi va (p_parents boʻlsa) ota-onalari
create or replace function private.telegram_notify(p_event text, p_profile uuid, p_payload jsonb, p_parents boolean default false)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_cat   text := private.telegram_category(p_event);
  v_count integer;
begin
  insert into private.telegram_outbox (link_id, event, payload)
  select l.id, p_event, coalesce(p_payload, '{}'::jsonb) || jsonb_build_object('student', p.full_name)
    from public.telegram_links l
    join public.profiles p on p.id = l.profile_id
   where l.profile_id = p_profile
     and (l.kind = 'self' or (p_parents and l.kind = 'parent'))
     and not (v_cat = any (l.muted))
     and p.status = 'active';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Guruhning hozirgi oʻquvchilari (+ota-onalari) va oʻqituvchilariga
create or replace function private.telegram_notify_group(p_event text, p_group uuid, p_payload jsonb, p_teachers boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in
    select gm.user_id, gm.member_role from public.group_members gm
     where gm.group_id = p_group and (gm.member_role = 'student' or p_teachers)
  loop
    perform private.telegram_notify(p_event, r.user_id, p_payload, r.member_role = 'student');
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Hodisalar (triggerlar)
-- ---------------------------------------------------------------------
-- Davomat: kelmadi / kechikdi
create or replace function private.tg_telegram_attendance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  s record;
begin
  if new.status not in ('absent', 'late') or (tg_op = 'UPDATE' and old.status = new.status) then
    return null;
  end if;
  select cs.session_date, cs.starts_at, g.name as group_name into s
    from public.class_sessions cs join public.groups g on g.id = cs.group_id
   where cs.id = new.session_id;
  -- Eski mashgʻulotlar tuzatilganda xabar yuborilmaydi
  if s.session_date < private.today() - 1 then
    return null;
  end if;
  perform private.telegram_notify('attendance', new.student_id, jsonb_build_object(
    'status', new.status, 'group', s.group_name, 'date', s.session_date, 'time', to_char(s.starts_at, 'HH24:MI')), true);
  return null;
end;
$$;
create trigger attendance_telegram after insert or update of status on public.attendance
  for each row execute function private.tg_telegram_attendance();

-- Baho qoʻyildi / qayta ishlashga qaytarildi
create or replace function private.tg_telegram_grade()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
begin
  if tg_op = 'UPDATE' and old.decision = new.decision and old.score is not distinct from new.score then
    return null;
  end if;
  select asg.title, asg.max_score, asg.kind, c.title as course into a
    from public.assignments asg join public.courses c on c.id = asg.course_id
   where asg.id = new.assignment_id;
  perform private.telegram_notify('grade', new.student_id, jsonb_build_object(
    'title', a.title, 'course', a.course, 'decision', new.decision, 'score', new.score,
    'max', a.max_score, 'quiz', a.kind = 'quiz'), true);
  return null;
end;
$$;
create trigger grades_telegram after insert or update of decision, score on public.grades
  for each row execute function private.tg_telegram_grade();

-- Yangi topshiriq / test oʻquvchilarga ochildi
create or replace function private.telegram_assignment_opened(p_assignment uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a record;
  r record;
begin
  select asg.id, asg.title, asg.due_at, asg.kind, c.title as course into a
    from public.assignments asg
    join public.lessons l on l.id = asg.lesson_id
    join public.courses c on c.id = asg.course_id
   where asg.id = p_assignment and asg.is_published and l.is_published and c.status = 'published';
  if not found then
    return;
  end if;
  for r in
    select distinct gm.user_id from public.course_groups cg
      join public.group_members gm on gm.group_id = cg.group_id and gm.member_role = 'student'
     where cg.course_id = (select course_id from public.assignments where id = p_assignment)
  loop
    perform private.telegram_notify('assignment_new', r.user_id, jsonb_build_object(
      'title', a.title, 'course', a.course, 'due', a.due_at, 'quiz', a.kind = 'quiz'), false);
  end loop;
end;
$$;

create or replace function private.tg_telegram_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_published and (tg_op = 'INSERT' or not old.is_published) then
    perform private.telegram_assignment_opened(new.id);
  end if;
  return null;
end;
$$;
create trigger assignments_telegram after insert or update of is_published on public.assignments
  for each row execute function private.tg_telegram_assignment();

create or replace function private.tg_telegram_lesson()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  if new.is_published and not old.is_published then
    for r in select id from public.assignments where lesson_id = new.id and is_published loop
      perform private.telegram_assignment_opened(r.id);
    end loop;
  end if;
  return null;
end;
$$;
create trigger lessons_telegram after update of is_published on public.lessons
  for each row execute function private.tg_telegram_lesson();

-- Toʻlov qabul qilindi
create or replace function private.tg_telegram_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.telegram_notify('payment', new.student_id, jsonb_build_object(
    'amount', new.amount, 'number', new.number, 'date', new.paid_on,
    'group', (select g.name from public.groups g where g.id = new.group_id)), true);
  return null;
end;
$$;
create trigger payments_telegram after insert on public.payments
  for each row execute function private.tg_telegram_payment();

-- Mashgʻulot bekor qilindi / koʻchirildi / qayta tiklandi (faqat bugungi va kelgusi)
create or replace function private.tg_telegram_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event   text;
  v_payload jsonb;
  v_group   text;
begin
  if greatest(old.session_date, new.session_date) < private.today() then
    return null;
  end if;
  if old.status = 'scheduled' and new.status = 'cancelled' then
    v_event := 'session_cancelled';
  elsif old.status = 'cancelled' and new.status = 'scheduled' then
    v_event := 'session_restored';
  elsif new.status = 'scheduled'
        and (old.session_date, old.starts_at) is distinct from (new.session_date, new.starts_at) then
    v_event := 'session_moved';
  else
    return null;
  end if;
  select g.name into v_group from public.groups g where g.id = new.group_id;
  v_payload := jsonb_build_object(
    'group', v_group, 'date', new.session_date, 'time', to_char(new.starts_at, 'HH24:MI'),
    'old_date', old.session_date, 'old_time', to_char(old.starts_at, 'HH24:MI'),
    'reason', new.cancel_reason,
    'room', (select r.name from public.rooms r where r.id = new.room_id));
  perform private.telegram_notify_group(v_event, new.group_id, v_payload, true);
  return null;
end;
$$;
create trigger class_sessions_telegram after update of status, session_date, starts_at on public.class_sessions
  for each row execute function private.tg_telegram_session();

-- ---------------------------------------------------------------------
-- 4. Foydalanuvchi: ulanish kodlari, sozlamalar, uzish
-- ---------------------------------------------------------------------
-- self — oʻzi uchun (15 daqiqa); parent — oʻquvchining ota-onasi uchun (7 kun).
-- Ota-ona kodini oʻquvchining oʻzi yoki markaz admini yaratadi.
create or replace function public.create_telegram_code(p_kind text, p_student_id uuid default null)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_role    public.user_role := private.my_role();
  v_profile uuid;
  v_org     uuid;
  v_code    text;
begin
  if v_role is null then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  if p_kind = 'self' then
    v_profile := v_uid;
  elsif p_kind = 'parent' then
    v_profile := coalesce(p_student_id, v_uid);
    if not exists (select 1 from public.profiles p where p.id = v_profile and p.role = 'student' and p.status = 'active'
                     and ((v_role = 'student' and p.id = v_uid)
                          or (v_role = 'admin' and p.organization_id = private.admin_org_id()))) then
      raise exception 'LMS:not_found' using errcode = 'P0001';
    end if;
  else
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  if (select count(*) from private.telegram_codes c
       where c.created_by = v_uid and c.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'LMS:telegram_rate_limit' using errcode = 'P0001';
  end if;
  select p.organization_id into v_org from public.profiles p where p.id = v_profile;
  -- Eski, ishlatilmagan oʻzi uchun kodlar bekor qilinadi
  if p_kind = 'self' then
    delete from private.telegram_codes c where c.profile_id = v_profile and c.kind = 'self' and c.used_at is null;
  end if;
  v_code := replace(gen_random_uuid()::text, '-', '') || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
  insert into private.telegram_codes (code_hash, kind, profile_id, organization_id, created_by, expires_at)
  values (encode(sha256(convert_to(v_code, 'UTF8')), 'hex'), p_kind, v_profile, v_org, v_uid,
          now() + case when p_kind = 'self' then interval '15 minutes' else interval '7 days' end);
  return (case when p_kind = 'self' then 's' else 'p' end) || v_code;
end;
$$;

-- Ulanishni boshqarish: oʻz chatini — egasi; istalganini — markaz admini.
-- Ota-ona ulanishini oʻquvchi oʻchira yoki jimlata olmaydi (davomat xabarini yashirmasin) —
-- buni ota-onaning oʻzi (botda /stop, /settings) yoki admin qiladi.
create or replace function private.can_manage_telegram_link(l public.telegram_links)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.my_role() is not null and (
    (l.kind = 'self' and l.profile_id = auth.uid())
    or (l.organization_id is not null and l.organization_id = private.admin_org_id())), false)
$$;

create or replace function public.set_telegram_muted(p_link_id uuid, p_muted text[])
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  l public.telegram_links%rowtype;
begin
  select * into l from public.telegram_links where id = p_link_id for update;
  if not found or not private.can_manage_telegram_link(l) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if p_muted is null or not (p_muted <@ array['attendance', 'grades', 'assignments', 'payments', 'schedule', 'announcements', 'digest']) then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  update public.telegram_links set muted = (select coalesce(array_agg(distinct x order by x), '{}') from unnest(p_muted) x)
   where id = l.id;
end;
$$;

create or replace function public.delete_telegram_link(p_link_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  l public.telegram_links%rowtype;
begin
  select * into l from public.telegram_links where id = p_link_id for update;
  if not found or not private.can_manage_telegram_link(l) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  delete from public.telegram_links where id = l.id;
  perform private.write_audit('telegram_links.delete', 'profiles', l.profile_id::text, l.organization_id,
    jsonb_build_object('kind', l.kind, 'tg_username', l.tg_username,
                       'full_name', (select p.full_name from public.profiles p where p.id = l.profile_id)));
end;
$$;

-- Markaz admini: kim ulangan (oʻquvchilar — oʻzi va ota-onalari; oʻqituvchi va adminlar — oʻzi)
create or replace function public.telegram_overview(p_search text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.admin_org_id();
  v_q   text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if v_org is null then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'totals', (select jsonb_build_object(
                 'students', count(*) filter (where p.role = 'student'),
                 'students_linked', count(*) filter (where p.role = 'student' and exists (
                    select 1 from public.telegram_links l where l.profile_id = p.id and l.kind = 'self')),
                 'parents_linked', count(*) filter (where p.role = 'student' and exists (
                    select 1 from public.telegram_links l where l.profile_id = p.id and l.kind = 'parent')),
                 'staff', count(*) filter (where p.role <> 'student'),
                 'staff_linked', count(*) filter (where p.role <> 'student' and exists (
                    select 1 from public.telegram_links l where l.profile_id = p.id and l.kind = 'self')))
                 from public.profiles p where p.organization_id = v_org and p.status = 'active'),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'full_name', p.full_name, 'username', p.username, 'role', p.role,
               'links', coalesce((select jsonb_agg(jsonb_build_object(
                          'id', l.id, 'kind', l.kind, 'tg_username', l.tg_username, 'tg_name', l.tg_name,
                          'created_at', l.created_at) order by l.kind desc, l.created_at)
                          from public.telegram_links l where l.profile_id = p.id), '[]'::jsonb))
             order by p.role desc, p.full_name)
        from public.profiles p
       where p.organization_id = v_org and p.status = 'active'
         and (v_q is null or p.full_name ilike '%' || v_q || '%' or p.username ilike '%' || v_q || '%')), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Eʼlonlar
-- ---------------------------------------------------------------------
create or replace function public.send_announcement(p_body text, p_group_ids uuid[], p_audience text[])
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_org    uuid := private.admin_org_id();
  v_body   text := btrim(coalesce(p_body, ''));
  v_groups uuid[] := coalesce(p_group_ids, '{}');
  v_id     uuid;
  v_count  integer;
begin
  if v_org is null then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  if char_length(v_body) not between 1 and 3000 or p_audience is null or cardinality(p_audience) = 0
     or not (p_audience <@ array['student', 'parent', 'teacher']) or cardinality(v_groups) > 200 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  if exists (select 1 from unnest(v_groups) gid
              where not exists (select 1 from public.groups g where g.id = gid and g.organization_id = v_org)) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;

  insert into public.announcements (organization_id, author_id, body, group_ids, audience)
  values (v_org, auth.uid(), v_body, v_groups, (select array_agg(distinct x order by x) from unnest(p_audience) x))
  returning id into v_id;

  with people as (
    -- Markaz yoki tanlangan guruhlarning faol aʼzolari
    select p.id, p.role from public.profiles p
     where p.organization_id = v_org and p.status = 'active' and p.role in ('student', 'teacher')
       and (cardinality(v_groups) = 0 or exists (
             select 1 from public.group_members gm where gm.user_id = p.id and gm.group_id = any (v_groups)))
  ), targets as (
    select distinct on (l.chat_id) l.id
      from people pe
      join public.telegram_links l on l.profile_id = pe.id
     where not ('announcements' = any (l.muted))
       and ((l.kind = 'self' and pe.role = 'student' and 'student' = any (p_audience))
         or (l.kind = 'self' and pe.role = 'teacher' and 'teacher' = any (p_audience))
         or (l.kind = 'parent' and 'parent' = any (p_audience)))
     order by l.chat_id, l.kind desc
  ), ins as (
    insert into private.telegram_outbox (link_id, event, payload)
    select t.id, 'announcement', jsonb_build_object(
             'announcement_id', v_id, 'body', v_body, 'org', (select o.name from public.organizations o where o.id = v_org))
      from targets t
    returning 1
  )
  select count(*) into v_count from ins;

  update public.announcements set recipients = v_count where id = v_id;
  perform private.write_audit('announcements.insert', 'announcements', v_id::text, v_org,
    jsonb_build_object('body', left(v_body, 200), 'recipients', v_count, 'groups', cardinality(v_groups),
                       'audience', p_audience));
  return jsonb_build_object('id', v_id, 'recipients', v_count);
end;
$$;

create or replace function public.announcement_list()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', a.id, 'body', a.body, 'audience', a.audience, 'recipients', a.recipients, 'created_at', a.created_at,
           'author', (select p.full_name from public.profiles p where p.id = a.author_id),
           'groups', (select coalesce(jsonb_agg(g.name order by g.name), '[]'::jsonb)
                        from public.groups g where g.id = any (a.group_ids)),
           'delivered', (select count(*) from private.telegram_outbox o
                         where o.event = 'announcement' and o.sent_at is not null
                           and o.payload ->> 'announcement_id' = a.id::text),
           'failed', (select count(*) from private.telegram_outbox o
                       where o.event = 'announcement' and o.failed_at is not null
                         and o.payload ->> 'announcement_id' = a.id::text))
         order by a.created_at desc), '[]'::jsonb)
    from (select * from public.announcements
           where organization_id = private.admin_org_id()
           order by created_at desc limit 50) a
$$;

-- ---------------------------------------------------------------------
-- 6. Bot va yuboruvchi (faqat server kaliti — service_role)
-- ---------------------------------------------------------------------
create or replace function public.telegram_redeem(p_code text, p_chat_id bigint, p_username text, p_name text, p_language text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c        private.telegram_codes%rowtype;
  v_kind   text;
  v_name   text;
  v_lang   text := case when p_language in ('uz', 'ru', 'en') then p_language else 'uz' end;
  v_code   text := coalesce(p_code, '');
begin
  if v_code !~ '^[sp][0-9a-f]{40}$' or p_chat_id is null then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  select * into c from private.telegram_codes
   where code_hash = encode(sha256(convert_to(substr(v_code, 2), 'UTF8')), 'hex')
     and kind = case when left(v_code, 1) = 's' then 'self' else 'parent' end
   for update;
  if not found or c.used_at is not null or c.expires_at < now() then
    return jsonb_build_object('ok', false, 'reason', 'expired');
  end if;
  select p.full_name into v_name from public.profiles p
    left join public.organizations o on o.id = p.organization_id
   where p.id = c.profile_id and p.status = 'active' and (o.id is null or o.status = 'active');
  if v_name is null then
    return jsonb_build_object('ok', false, 'reason', 'inactive');
  end if;
  update private.telegram_codes set used_at = now() where code_hash = c.code_hash;
  -- Bitta foydalanuvchiga bitta "oʻzi" chati: yangisi eskisining oʻrnini egallaydi
  if c.kind = 'self' then
    delete from public.telegram_links where profile_id = c.profile_id and kind = 'self' and chat_id <> p_chat_id;
  end if;
  insert into public.telegram_links (chat_id, kind, profile_id, organization_id, tg_username, tg_name, language, created_by)
  values (p_chat_id, c.kind, c.profile_id, c.organization_id, left(p_username, 64), left(p_name, 200),
          coalesce((select l.language from public.telegram_links l where l.chat_id = p_chat_id limit 1), v_lang), c.created_by)
  on conflict (chat_id, profile_id, kind) do update
     set tg_username = excluded.tg_username, tg_name = excluded.tg_name;
  perform private.write_audit('telegram_links.insert', 'profiles', c.profile_id::text, c.organization_id,
    jsonb_build_object('kind', c.kind, 'tg_username', left(p_username, 64), 'full_name', v_name), c.created_by);
  v_kind := c.kind;
  return jsonb_build_object('ok', true, 'kind', v_kind, 'full_name', v_name,
    'locale', case when v_kind = 'self' then (select p.locale from public.profiles p where p.id = c.profile_id)
                   else (select l.language from public.telegram_links l where l.chat_id = p_chat_id limit 1) end);
end;
$$;

-- Chatning ulanishlari (bot: /settings, /stop)
create or replace function public.telegram_chat(p_chat_id bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'locale', coalesce((select case when l.kind = 'self' then p.locale else l.language end
                          from public.telegram_links l join public.profiles p on p.id = l.profile_id
                         where l.chat_id = p_chat_id order by l.kind desc limit 1), 'uz'),
    'links', coalesce((select jsonb_agg(jsonb_build_object(
               'id', l.id, 'kind', l.kind, 'full_name', p.full_name, 'role', p.role, 'muted', l.muted)
               order by l.kind desc, p.full_name)
               from public.telegram_links l join public.profiles p on p.id = l.profile_id
              where l.chat_id = p_chat_id), '[]'::jsonb))
$$;

create or replace function public.telegram_toggle(p_chat_id bigint, p_link_id uuid, p_category text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_muted text[];
begin
  if p_category not in ('attendance', 'grades', 'assignments', 'payments', 'schedule', 'announcements', 'digest') then
    return null;
  end if;
  update public.telegram_links
     set muted = case when p_category = any (muted) then array_remove(muted, p_category)
                      else array_append(muted, p_category) end
   where id = p_link_id and chat_id = p_chat_id
   returning muted into v_muted;
  return case when v_muted is null then null else not (p_category = any (v_muted)) end;
end;
$$;

create or replace function public.telegram_set_language(p_chat_id bigint, p_language text)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_language not in ('uz', 'ru', 'en') then
    return 0;
  end if;
  update public.telegram_links set language = p_language where chat_id = p_chat_id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.telegram_unlink_chat(p_chat_id bigint)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  r record;
  v_count integer := 0;
begin
  for r in delete from public.telegram_links where chat_id = p_chat_id returning * loop
    v_count := v_count + 1;
    perform private.write_audit('telegram_links.delete', 'profiles', r.profile_id::text, r.organization_id,
      jsonb_build_object('kind', r.kind, 'tg_username', r.tg_username, 'via', 'bot',
                         'full_name', (select p.full_name from public.profiles p where p.id = r.profile_id)));
  end loop;
  return v_count;
end;
$$;

-- Navbatdan olish: qulflab oladi, keyingi urinish vaqtini oldindan belgilaydi
create or replace function public.telegram_claim(p_limit integer default 50)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  with picked as (
    select o.id from private.telegram_outbox o
     where o.sent_at is null and o.failed_at is null and o.send_after <= now()
     order by o.id
     limit least(greatest(coalesce(p_limit, 50), 1), 200)
     for update skip locked
  ), upd as (
    update private.telegram_outbox o
       set attempts = o.attempts + 1,
           send_after = now() + make_interval(mins => 2 * (1 << least(o.attempts, 8)))
      from picked
     where o.id = picked.id
    returning o.id, o.link_id, o.event, o.payload, o.attempts
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', u.id, 'chat_id', l.chat_id, 'event', u.event, 'payload', u.payload, 'kind', l.kind,
           'locale', case when l.kind = 'self' then p.locale else l.language end)
         order by u.id), '[]'::jsonb)
    into v
    from upd u
    join public.telegram_links l on l.id = u.link_id
    join public.profiles p on p.id = l.profile_id;
  return v;
end;
$$;

-- Natija: yuborilganlar; xatolar (urinishlar tugasa — yakuniy); botni bloklagan chatlar uziladi
create or replace function public.telegram_report(p_sent bigint[], p_failed jsonb, p_blocked bigint[])
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  f jsonb;
begin
  update private.telegram_outbox set sent_at = now(), last_error = null where id = any (coalesce(p_sent, '{}'));
  for f in select * from jsonb_array_elements(coalesce(p_failed, '[]'::jsonb)) loop
    update private.telegram_outbox o
       set last_error = left(f ->> 'error', 300),
           send_after = case when (f ->> 'retry_after') is not null
                             then now() + make_interval(secs => least((f ->> 'retry_after')::int, 3600)) else o.send_after end,
           failed_at = case when coalesce((f ->> 'permanent')::boolean, false) or o.attempts >= 5 then now() end
     where o.id = (f ->> 'id')::bigint;
  end loop;
  if cardinality(coalesce(p_blocked, '{}')) > 0 then
    perform public.telegram_unlink_chat(c) from unnest(p_blocked) c;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 7. Kunlik ishlar (har kuni ertalab, Vercel Cron)
-- ---------------------------------------------------------------------
create or replace function public.telegram_daily(p_force boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_today date := private.today();
  v_month date := private.month_start(private.today());
  v_out   jsonb := '{}'::jsonb;
  v_n     integer := 0;
  r       record;
  o       record;
  st      record;
begin
  if not p_force and exists (select 1 from private.telegram_state where key = 'daily' and value = v_today::text) then
    return jsonb_build_object('skipped', true);
  end if;
  insert into private.telegram_state (key, value) values ('daily', v_today::text)
  on conflict (key) do update set value = excluded.value;

  -- Muddat yaqin (24 soat ichida), hali topshirilmagan
  for r in
    select distinct asg.id, asg.title, asg.due_at, asg.kind, c.title as course, gm.user_id
      from public.assignments asg
      join public.lessons l on l.id = asg.lesson_id and l.is_published
      join public.courses c on c.id = asg.course_id and c.status = 'published'
      join public.course_groups cg on cg.course_id = asg.course_id
      join public.group_members gm on gm.group_id = cg.group_id and gm.member_role = 'student'
     where asg.is_published and asg.due_at > now() and asg.due_at <= now() + interval '24 hours'
       and not exists (select 1 from public.submissions s where s.assignment_id = asg.id and s.student_id = gm.user_id)
  loop
    v_n := v_n + private.telegram_notify('deadline', r.user_id, jsonb_build_object(
      'title', r.title, 'course', r.course, 'due', r.due_at, 'quiz', r.kind = 'quiz'), false);
  end loop;
  v_out := v_out || jsonb_build_object('deadline', v_n);

  -- Oylik qarz eslatmasi — har oyning 5-kuni
  v_n := 0;
  if extract(day from v_today) = 5 or p_force then
    for o in select id from public.organizations where status = 'active' loop
      for r in
        select l.student_id, l.group_id, max(l.charged_due) - max(l.paid_total) as debt,
               count(*) filter (where l.month <= v_month and l.paid_for_month < l.amount) as months
          from private.tuition_ledger(o.id, v_month, null, null) l
         where exists (select 1 from public.group_members gm where gm.group_id = l.group_id and gm.user_id = l.student_id)
         group by l.student_id, l.group_id
        having max(l.charged_due) > max(l.paid_total)
      loop
        v_n := v_n + private.telegram_notify('debt', r.student_id, jsonb_build_object(
          'debt', r.debt, 'months', r.months,
          'group', (select g.name from public.groups g where g.id = r.group_id)), true);
      end loop;
    end loop;
  end if;
  v_out := v_out || jsonb_build_object('debt', v_n);

  -- Oʻqituvchi: tekshirilishi kerak boʻlgan ishlar
  v_n := 0;
  for r in
    select t.id, count(distinct s.id) as pending
      from public.profiles t
      join public.group_members gt on gt.user_id = t.id and gt.member_role = 'teacher'
      join public.course_groups cg on cg.group_id = gt.group_id
      join public.group_members gs on gs.group_id = gt.group_id and gs.member_role = 'student'
      join public.submissions s on s.course_id = cg.course_id and s.student_id = gs.user_id and s.status = 'submitted'
     where t.role = 'teacher' and t.status = 'active'
       and exists (select 1 from public.telegram_links l where l.profile_id = t.id and l.kind = 'self')
     group by t.id
  loop
    v_n := v_n + private.telegram_notify('teacher_digest', r.id, jsonb_build_object('pending', r.pending), false);
  end loop;
  v_out := v_out || jsonb_build_object('teacher', v_n);

  -- Admin: kechagi davomat va tushum, joriy qarzdorlar
  v_n := 0;
  for o in
    select distinct p.organization_id as id from public.profiles p
     where p.role = 'admin' and p.status = 'active'
       and exists (select 1 from public.telegram_links l where l.profile_id = p.id and l.kind = 'self')
  loop
    select
      (select count(*) from public.attendance a join public.class_sessions cs on cs.id = a.session_id
        where a.organization_id = o.id and cs.session_date = v_today - 1 and a.status = 'absent') as absent,
      (select count(*) from public.attendance a join public.class_sessions cs on cs.id = a.session_id
        where a.organization_id = o.id and cs.session_date = v_today - 1 and a.status = 'late') as late,
      (select count(*) from public.payments py
        where py.organization_id = o.id and py.paid_on = v_today - 1 and py.voided_at is null) as payments,
      (select coalesce(sum(py.amount), 0) from public.payments py
        where py.organization_id = o.id and py.paid_on = v_today - 1 and py.voided_at is null) as income,
      (select count(distinct x.student_id) from (
         select l.student_id from private.tuition_ledger(o.id, v_month, null, null) l
          group by l.student_id, l.group_id having max(l.charged_due) > max(l.paid_total)) x) as debtors
      into st;
    for r in
      select p.id from public.profiles p
       where p.organization_id = o.id and p.role = 'admin' and p.status = 'active'
    loop
      v_n := v_n + private.telegram_notify('admin_digest', r.id, jsonb_build_object(
        'date', v_today - 1, 'absent', st.absent, 'late', st.late, 'payments', st.payments,
        'income', st.income, 'debtors', st.debtors), false);
    end loop;
  end loop;
  v_out := v_out || jsonb_build_object('admin', v_n);

  -- Tozalash
  delete from private.telegram_outbox where (sent_at is not null or failed_at is not null) and created_at < now() - interval '30 days';
  delete from private.telegram_codes where (used_at is not null or expires_at < now()) and created_at < now() - interval '1 day';
  return v_out;
end;
$$;

-- ---------------------------------------------------------------------
-- 8. RLS va ruxsatlar
-- ---------------------------------------------------------------------
alter table public.telegram_links enable row level security;
alter table public.announcements  enable row level security;
alter table private.telegram_codes  enable row level security;
alter table private.telegram_outbox enable row level security;
alter table private.telegram_state  enable row level security;

-- Oʻz ulanishlari (va oʻquvchi — ota-onalarining ulanishlari); admin — markaz ulanishlari
create policy telegram_links_select on public.telegram_links
  for select to authenticated using (
    (select private.my_role()) is not null and (
      profile_id = (select auth.uid())
      or (organization_id is not null and organization_id = (select private.admin_org_id()))));
create policy announcements_select on public.announcements
  for select to authenticated using (organization_id = (select private.admin_org_id()));

revoke all on public.telegram_links, public.announcements from anon, authenticated;
grant select on public.telegram_links, public.announcements to authenticated;
grant all on public.telegram_links, public.announcements to service_role;
revoke all on private.telegram_codes, private.telegram_outbox, private.telegram_state from public, anon, authenticated;

revoke execute on function
  private.telegram_category(text),
  private.telegram_notify(text, uuid, jsonb, boolean),
  private.telegram_notify_group(text, uuid, jsonb, boolean),
  private.tg_telegram_attendance(),
  private.tg_telegram_grade(),
  private.telegram_assignment_opened(uuid),
  private.tg_telegram_assignment(),
  private.tg_telegram_lesson(),
  private.tg_telegram_payment(),
  private.tg_telegram_session(),
  private.can_manage_telegram_link(public.telegram_links)
from public, anon, authenticated;

-- Foydalanuvchi RPC'lari
revoke execute on function
  public.create_telegram_code(text, uuid),
  public.set_telegram_muted(uuid, text[]),
  public.delete_telegram_link(uuid),
  public.telegram_overview(text),
  public.send_announcement(text, uuid[], text[]),
  public.announcement_list()
from public, anon;
grant execute on function
  public.create_telegram_code(text, uuid),
  public.set_telegram_muted(uuid, text[]),
  public.delete_telegram_link(uuid),
  public.telegram_overview(text),
  public.send_announcement(text, uuid[], text[]),
  public.announcement_list()
to authenticated, service_role;

-- Bot va yuboruvchi — faqat server kaliti
revoke execute on function
  public.telegram_redeem(text, bigint, text, text, text),
  public.telegram_chat(bigint),
  public.telegram_toggle(bigint, uuid, text),
  public.telegram_set_language(bigint, text),
  public.telegram_unlink_chat(bigint),
  public.telegram_claim(integer),
  public.telegram_report(bigint[], jsonb, bigint[]),
  public.telegram_daily(boolean)
from public, anon, authenticated;
grant execute on function
  public.telegram_redeem(text, bigint, text, text, text),
  public.telegram_chat(bigint),
  public.telegram_toggle(bigint, uuid, text),
  public.telegram_set_language(bigint, text),
  public.telegram_unlink_chat(bigint),
  public.telegram_claim(integer),
  public.telegram_report(bigint[], jsonb, bigint[]),
  public.telegram_daily(boolean)
to service_role;
