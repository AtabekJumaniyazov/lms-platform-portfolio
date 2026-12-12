-- =====================================================================
-- 7-bosqich: oylik to'lovlar. Guruh narxi (tarix bilan), o'quvchi
-- chegirmasi, a'zolik davrlari, oylik hisob (darslar soniga qarab),
-- qo'lda tuzatish, to'lovlar va bekor qilish. Yozish — faqat admin RPC'lari.
-- Summalar butun so'mda (bigint).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Jadvallar
-- ---------------------------------------------------------------------
-- O'quvchining guruhdagi a'zolik davrlari (qo'shilgan va chiqqan kunlar)
create table public.group_member_periods (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  group_id        uuid not null references public.groups (id) on delete cascade,
  student_id      uuid not null references public.profiles (id) on delete cascade,
  started_on      date not null,
  ended_on        date,
  check (ended_on is null or ended_on >= started_on)
);
comment on table public.group_member_periods is 'O''quvchi guruhda bo''lgan davrlar — oylik hisobni proporsional hisoblash uchun.';
create unique index group_member_periods_open_key on public.group_member_periods (group_id, student_id) where ended_on is null;
create index group_member_periods_org_idx on public.group_member_periods (organization_id, group_id);
create index group_member_periods_student_idx on public.group_member_periods (student_id);

-- Guruhning oylik narxi: qaysi oydan boshlab amal qiladi
create table public.group_fees (
  group_id        uuid not null references public.groups (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  effective_month date not null check (extract(day from effective_month) = 1),
  amount          bigint not null check (amount between 0 and 100000000),
  set_by          uuid references public.profiles (id) on delete set null,
  set_at          timestamptz not null default now(),
  primary key (group_id, effective_month)
);

-- O'quvchining guruhdagi chegirmasi (value = 0 — chegirma yo'q)
create table public.student_discounts (
  group_id        uuid not null references public.groups (id) on delete cascade,
  student_id      uuid not null references public.profiles (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  effective_month date not null check (extract(day from effective_month) = 1),
  kind            text not null check (kind in ('percent', 'fixed')),
  value           bigint not null check (value >= 0 and value <= 100000000 and (kind <> 'percent' or value <= 100)),
  reason          text check (char_length(reason) <= 200),
  set_by          uuid references public.profiles (id) on delete set null,
  set_at          timestamptz not null default now(),
  primary key (group_id, student_id, effective_month)
);
create index student_discounts_student_idx on public.student_discounts (student_id);

-- Oylik hisobni qo'lda tuzatish (sabab majburiy)
create table public.charge_adjustments (
  group_id        uuid not null references public.groups (id) on delete cascade,
  student_id      uuid not null references public.profiles (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  month           date not null check (extract(day from month) = 1),
  amount          bigint not null check (amount between 0 and 100000000),
  reason          text not null check (char_length(btrim(reason)) between 1 and 200),
  set_by          uuid references public.profiles (id) on delete set null,
  set_at          timestamptz not null default now(),
  primary key (group_id, student_id, month)
);
create index charge_adjustments_student_idx on public.charge_adjustments (student_id);

create type public.payment_method as enum ('cash', 'card', 'transfer');

create table public.payments (
  id              uuid primary key default gen_random_uuid(),
  number          bigint generated always as identity unique,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  student_id      uuid not null references public.profiles (id) on delete restrict,
  group_id        uuid not null references public.groups (id) on delete restrict,
  amount          bigint not null check (amount between 1 and 100000000),
  paid_on         date not null,
  method          public.payment_method not null,
  note            text check (char_length(note) <= 300),
  voided_at       timestamptz,
  voided_by       uuid references public.profiles (id) on delete set null,
  void_reason     text check (char_length(void_reason) <= 200),
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  check ((voided_at is null) = (void_reason is null))
);
comment on table public.payments is 'To''lovlar. O''chirilmaydi — bekor qilinadi (sababi bilan).';
create index payments_org_paid_idx on public.payments (organization_id, paid_on);
create index payments_student_group_idx on public.payments (student_id, group_id);
create index payments_group_idx on public.payments (group_id);

-- ---------------------------------------------------------------------
-- 2. A'zolik davrlari: trigger va mavjud a'zolar
-- ---------------------------------------------------------------------
create or replace function private.tg_member_periods()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.member_role = 'student' then
      insert into public.group_member_periods (organization_id, group_id, student_id, started_on)
      values (new.organization_id, new.group_id, new.user_id, private.today())
      on conflict (group_id, student_id) where ended_on is null do nothing;
    end if;
  elsif old.member_role = 'student' then
    update public.group_member_periods
       set ended_on = greatest(started_on, private.today())
     where group_id = old.group_id and student_id = old.user_id and ended_on is null;
  end if;
  return null;
end;
$$;

create trigger group_members_periods after insert or delete on public.group_members
  for each row execute function private.tg_member_periods();

insert into public.group_member_periods (organization_id, group_id, student_id, started_on)
select gm.organization_id, gm.group_id, gm.user_id, (gm.added_at at time zone 'Asia/Tashkent')::date
  from public.group_members gm
 where gm.member_role = 'student';

-- ---------------------------------------------------------------------
-- 3. Hisob-kitob yordamchilari
-- ---------------------------------------------------------------------
create or replace function private.month_start(p_date date)
returns date
language sql
immutable
set search_path = ''
as $$
  select date_trunc('month', p_date)::date
$$;

-- Markazning oraliqdagi jadval mashg'ulotlarini yaratadi (hisob proporsiyasi uchun)
create or replace function private.materialize_org_range(p_org uuid, p_from date, p_to date)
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
       and s.valid_from <= p_to
       and (s.valid_until is null or s.valid_until >= p_from)
  loop
    perform private.generate_slot_sessions(v_slot, p_from, p_to);
  end loop;
end;
$$;

-- Oylik hisoblar: o'quvchi × guruh × oy. Narx — o'sha oyda amal qilgan narx, chegirma —
-- o'sha oydagi chegirma. Oy davomida to'liq a'zo bo'lsa — ulush 1, aks holda a'zo bo'lgan
-- kunlardagi (bekor qilinmagan) mashg'ulotlar ulushi; mashg'ulot bo'lmasa — kunlar ulushi.
-- Qo'lda tuzatilgan oy — tuzatilgan summa.
create or replace function private.tuition_charges(
  p_org     uuid,
  p_from    date,
  p_to      date,
  p_group   uuid default null,
  p_student uuid default null)
returns table (
  group_id        uuid,
  student_id      uuid,
  month           date,
  fee             bigint,
  discount_kind   text,
  discount_value  bigint,
  share           numeric,
  computed        bigint,
  amount          bigint,
  adjusted        boolean,
  adjust_reason   text)
language sql
stable
security definer
set search_path = ''
as $$
  with months as (
    select gs::date as m, (gs + interval '1 month' - interval '1 day')::date as m_end
      from generate_series(private.month_start(p_from), private.month_start(p_to), interval '1 month') gs
  ), pairs as (
    select distinct p.group_id, p.student_id, mo.m, mo.m_end
      from public.group_member_periods p
      join months mo on p.started_on <= mo.m_end and coalesce(p.ended_on, 'infinity'::date) >= mo.m
     where p.organization_id = p_org
       and (p_group is null or p.group_id = p_group)
       and (p_student is null or p.student_id = p_student)
  ), base as (
    select pr.group_id, pr.student_id, pr.m,
           (select f.amount from public.group_fees f
             where f.group_id = pr.group_id and f.effective_month <= pr.m
             order by f.effective_month desc limit 1) as fee,
           d.kind, d.value,
           case
             when exists (select 1 from public.group_member_periods p
                           where p.group_id = pr.group_id and p.student_id = pr.student_id
                             and p.started_on <= pr.m and coalesce(p.ended_on, 'infinity'::date) >= pr.m_end)
               then 1::numeric
             when ses.total > 0 then round(ses.member::numeric / ses.total, 4)
             else round((select count(*) from generate_series(pr.m, pr.m_end, interval '1 day') dd
                          where exists (select 1 from public.group_member_periods p
                                         where p.group_id = pr.group_id and p.student_id = pr.student_id
                                           and dd::date between p.started_on and coalesce(p.ended_on, 'infinity'::date)))::numeric
                        / (pr.m_end - pr.m + 1), 4)
           end as share,
           adj.amount as adj_amount, adj.reason as adj_reason
      from pairs pr
      left join lateral (
        select sd.kind, sd.value from public.student_discounts sd
         where sd.group_id = pr.group_id and sd.student_id = pr.student_id and sd.effective_month <= pr.m
         order by sd.effective_month desc limit 1) d on true
      left join lateral (
        select count(*) as total,
               count(*) filter (where exists (
                 select 1 from public.group_member_periods p
                  where p.group_id = pr.group_id and p.student_id = pr.student_id
                    and cs.session_date between p.started_on and coalesce(p.ended_on, 'infinity'::date))) as member
          from public.class_sessions cs
         where cs.group_id = pr.group_id and cs.status = 'scheduled'
           and cs.session_date between pr.m and pr.m_end) ses on true
      left join public.charge_adjustments adj
        on adj.group_id = pr.group_id and adj.student_id = pr.student_id and adj.month = pr.m
  ), calc as (
    select b.*,
           round(
             (case b.kind
                when 'percent' then coalesce(b.fee, 0) * (100 - b.value) / 100.0
                when 'fixed'   then greatest(coalesce(b.fee, 0) - b.value, 0)
                else coalesce(b.fee, 0)
              end) * b.share)::bigint as computed
      from base b
  )
  select c.group_id, c.student_id, c.m, coalesce(c.fee, 0), c.kind, c.value, c.share, c.computed,
         coalesce(c.adj_amount, c.computed), c.adj_amount is not null, c.adj_reason
    from calc c
   where c.adj_amount is not null or (c.computed > 0)
$$;

-- O'quvchi × guruh balansi (joriy oygacha hisoblangan va to'langan) va FIFO bo'yicha
-- har oyning to'langan qismi. p_upto — qaysi oygacha hisoblar (kelajak oylar ham bo'lishi mumkin).
create or replace function private.tuition_ledger(
  p_org     uuid,
  p_upto    date,
  p_group   uuid default null,
  p_student uuid default null)
returns table (
  group_id       uuid,
  student_id     uuid,
  month          date,
  fee            bigint,
  discount_kind  text,
  discount_value bigint,
  share          numeric,
  computed       bigint,
  amount         bigint,
  adjusted       boolean,
  adjust_reason  text,
  paid_for_month bigint,
  paid_total     bigint,
  charged_due    bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with first_month as (
    select coalesce(min(p.started_on), private.today()) as d
      from public.group_member_periods p
     where p.organization_id = p_org
       and (p_group is null or p.group_id = p_group)
       and (p_student is null or p.student_id = p_student)
  ), ch as (
    select c.*,
           sum(c.amount) over (partition by c.group_id, c.student_id order by c.month) as cum
      from private.tuition_charges(p_org, (select d from first_month), greatest(p_upto, private.today()), p_group, p_student) c
  ), pay as (
    select py.group_id, py.student_id, sum(py.amount)::bigint as paid
      from public.payments py
     where py.organization_id = p_org and py.voided_at is null
       and (p_group is null or py.group_id = p_group)
       and (p_student is null or py.student_id = p_student)
     group by py.group_id, py.student_id
  ), due as (
    select ch.group_id, ch.student_id, sum(ch.amount) filter (where ch.month <= private.month_start(private.today()))::bigint as charged_due
      from ch group by ch.group_id, ch.student_id
  )
  select ch.group_id, ch.student_id, ch.month, ch.fee, ch.discount_kind, ch.discount_value, ch.share, ch.computed,
         ch.amount, ch.adjusted, ch.adjust_reason,
         least(ch.amount, greatest(0, coalesce(pay.paid, 0) - (ch.cum - ch.amount)))::bigint,
         coalesce(pay.paid, 0),
         coalesce(due.charged_due, 0)
    from ch
    left join pay on pay.group_id = ch.group_id and pay.student_id = ch.student_id
    left join due on due.group_id = ch.group_id and due.student_id = ch.student_id
$$;

create or replace function private.money_text(p_amount bigint)
returns text
language sql
immutable
set search_path = ''
as $$
  select ltrim(replace(to_char(p_amount, 'FM999G999G999G999'), ',', ' '))
$$;

-- ---------------------------------------------------------------------
-- 4. RPC: narx, chegirma, tuzatish (faqat markaz admini)
-- ---------------------------------------------------------------------
create or replace function public.set_group_fee(p_group_id uuid, p_amount bigint, p_from_month date)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_org   uuid;
  v_name  text;
  v_month date := private.month_start(p_from_month);
  v_old   bigint;
begin
  select g.organization_id, g.name into v_org, v_name from public.groups g where g.id = p_group_id;
  if v_org is null or v_org is distinct from private.admin_org_id() then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if p_amount is null or p_amount not between 0 and 100000000 or v_month is null
     or v_month < private.month_start(private.today())
     or v_month > private.month_start(private.today()) + interval '12 months' then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  select f.amount into v_old from public.group_fees f
   where f.group_id = p_group_id and f.effective_month <= v_month
   order by f.effective_month desc limit 1;
  if v_old is not distinct from p_amount then
    return;
  end if;
  insert into public.group_fees (group_id, organization_id, effective_month, amount, set_by)
  values (p_group_id, v_org, v_month, p_amount, auth.uid())
  on conflict (group_id, effective_month) do update
     set amount = excluded.amount, set_by = excluded.set_by, set_at = now();
  perform private.write_audit('group_fees.set', 'groups', p_group_id::text, v_org,
    jsonb_build_object('title', v_name, 'old_amount', v_old, 'amount', p_amount, 'effective_month', v_month));
end;
$$;

create or replace function public.set_student_discount(
  p_group_id   uuid,
  p_student_id uuid,
  p_kind       text,
  p_value      bigint,
  p_reason     text,
  p_from_month date)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_org    uuid;
  v_title  text;
  v_month  date := private.month_start(p_from_month);
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select g.organization_id, p.full_name || ' — ' || g.name into v_org, v_title
    from public.groups g, public.profiles p
   where g.id = p_group_id and p.id = p_student_id;
  if v_org is null or v_org is distinct from private.admin_org_id()
     or not exists (select 1 from public.group_member_periods mp
                     where mp.group_id = p_group_id and mp.student_id = p_student_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if p_kind not in ('percent', 'fixed') or p_value is null or p_value < 0 or p_value > 100000000
     or (p_kind = 'percent' and p_value > 100) or char_length(v_reason) > 200 or v_month is null
     or v_month < private.month_start(private.today())
     or v_month > private.month_start(private.today()) + interval '12 months' then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  insert into public.student_discounts (group_id, student_id, organization_id, effective_month, kind, value, reason, set_by)
  values (p_group_id, p_student_id, v_org, v_month, p_kind, p_value, v_reason, auth.uid())
  on conflict (group_id, student_id, effective_month) do update
     set kind = excluded.kind, value = excluded.value, reason = excluded.reason,
         set_by = excluded.set_by, set_at = now();
  perform private.write_audit('student_discounts.set', 'profiles', p_student_id::text, v_org,
    jsonb_build_object('title', v_title,
      'discount', case when p_value = 0 then null
                       when p_kind = 'percent' then p_value || '%'
                       else private.money_text(p_value) end,
      'effective_month', v_month, 'reason', v_reason));
end;
$$;

-- Oylik hisobni qo'lda belgilash (p_amount = null — tuzatishni olib tashlash)
create or replace function public.set_charge_adjustment(
  p_group_id   uuid,
  p_student_id uuid,
  p_month      date,
  p_amount     bigint,
  p_reason     text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_org      uuid;
  v_title    text;
  v_month    date := private.month_start(p_month);
  v_reason   text := nullif(btrim(coalesce(p_reason, '')), '');
  v_computed bigint;
  v_old      bigint;
begin
  select g.organization_id, p.full_name || ' — ' || g.name into v_org, v_title
    from public.groups g, public.profiles p
   where g.id = p_group_id and p.id = p_student_id;
  if v_org is null or v_org is distinct from private.admin_org_id()
     or not exists (select 1 from public.group_member_periods mp
                     where mp.group_id = p_group_id and mp.student_id = p_student_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if v_month is null or v_month < private.month_start(private.today()) - interval '36 months'
     or v_month > private.month_start(private.today()) + interval '12 months'
     or (p_amount is not null and (p_amount not between 0 and 100000000 or v_reason is null or char_length(v_reason) > 200)) then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;

  select a.amount into v_old from public.charge_adjustments a
   where a.group_id = p_group_id and a.student_id = p_student_id and a.month = v_month;
  if p_amount is null then
    if v_old is null then
      return;
    end if;
    delete from public.charge_adjustments a
     where a.group_id = p_group_id and a.student_id = p_student_id and a.month = v_month;
    perform private.write_audit('charge_adjustments.delete', 'profiles', p_student_id::text, v_org,
      jsonb_build_object('title', v_title, 'month', v_month, 'amount', v_old));
    return;
  end if;

  select c.computed into v_computed
    from private.tuition_charges(v_org, v_month, v_month, p_group_id, p_student_id) c;
  insert into public.charge_adjustments (group_id, student_id, organization_id, month, amount, reason, set_by)
  values (p_group_id, p_student_id, v_org, v_month, p_amount, v_reason, auth.uid())
  on conflict (group_id, student_id, month) do update
     set amount = excluded.amount, reason = excluded.reason, set_by = excluded.set_by, set_at = now();
  perform private.write_audit('charge_adjustments.set', 'profiles', p_student_id::text, v_org,
    jsonb_build_object('title', v_title, 'month', v_month, 'computed', coalesce(v_computed, 0),
      'amount', p_amount, 'reason', v_reason));
end;
$$;

-- ---------------------------------------------------------------------
-- 5. RPC: to'lovlar
-- ---------------------------------------------------------------------
create or replace function public.record_payment(
  p_student_id uuid,
  p_group_id   uuid,
  p_amount     bigint,
  p_paid_on    date,
  p_method     public.payment_method,
  p_note       text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_org   uuid;
  v_title text;
  v_note  text := nullif(btrim(coalesce(p_note, '')), '');
  v_id    uuid;
  v_no    bigint;
begin
  select g.organization_id, p.full_name || ' — ' || g.name into v_org, v_title
    from public.groups g, public.profiles p
   where g.id = p_group_id and p.id = p_student_id and p.role = 'student';
  if v_org is null or v_org is distinct from private.admin_org_id()
     or not exists (select 1 from public.group_member_periods mp
                     where mp.group_id = p_group_id and mp.student_id = p_student_id) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if p_amount is null or p_amount not between 1 and 100000000 or p_method is null
     or p_paid_on is null or p_paid_on > private.today() or p_paid_on < private.today() - 400
     or char_length(v_note) > 300 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  insert into public.payments (organization_id, student_id, group_id, amount, paid_on, method, note, created_by)
  values (v_org, p_student_id, p_group_id, p_amount, p_paid_on, p_method, v_note, auth.uid())
  returning id, number into v_id, v_no;
  perform private.write_audit('payments.insert', 'payments', v_id::text, v_org,
    jsonb_build_object('title', v_title, 'number', v_no, 'amount', p_amount, 'paid_on', p_paid_on, 'method', p_method));
  return jsonb_build_object('id', v_id, 'number', v_no);
end;
$$;

create or replace function public.void_payment(p_payment_id uuid, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v        public.payments%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_title  text;
begin
  select * into v from public.payments where id = p_payment_id for update;
  if not found or v.organization_id is distinct from private.admin_org_id() then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  if v_reason is null or char_length(v_reason) > 200 then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  if v.voided_at is not null then
    raise exception 'LMS:payment_voided' using errcode = 'P0001';
  end if;
  update public.payments
     set voided_at = now(), voided_by = auth.uid(), void_reason = v_reason
   where id = v.id;
  select p.full_name || ' — ' || g.name into v_title
    from public.profiles p, public.groups g where p.id = v.student_id and g.id = v.group_id;
  perform private.write_audit('payments.void', 'payments', v.id::text, v.organization_id,
    jsonb_build_object('title', v_title, 'number', v.number, 'amount', v.amount, 'reason', v_reason));
end;
$$;

-- ---------------------------------------------------------------------
-- 6. O'qish RPC'lari
-- ---------------------------------------------------------------------
-- Oy bo'yicha hisoblar (admin): har bir o'quvchi × guruh — hisob, shu oy uchun to'langan
-- (eski qarzlardan keyin), umumiy balans; oyning tushumi.
create or replace function public.tuition_month(p_month date, p_group_id uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_org   uuid := private.admin_org_id();
  v_month date := private.month_start(p_month);
  v_cur   date := private.month_start(private.today());
  v_end   date;
begin
  if v_org is null then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  if v_month is null or v_month < v_cur - interval '36 months' or v_month > v_cur + interval '12 months' then
    raise exception 'LMS:invalid_input' using errcode = 'P0001';
  end if;
  if p_group_id is not null and not exists (select 1 from public.groups g
                                             where g.id = p_group_id and g.organization_id = v_org) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;
  v_end := (v_month + interval '1 month' - interval '1 day')::date;
  if v_month >= private.today() - 800 and v_end <= private.today() + 400 then
    perform private.materialize_org_range(v_org, v_month, v_end);
  end if;

  return (
    with led as (
      select * from private.tuition_ledger(v_org, v_month, p_group_id, null)
    ), rows as (
      select l.*, p.full_name, p.username, p.status, g.name as group_name,
             exists (select 1 from public.group_members gm
                      where gm.group_id = l.group_id and gm.user_id = l.student_id) as member
        from led l
        join public.profiles p on p.id = l.student_id
        join public.groups g on g.id = l.group_id
       where l.month = v_month
    )
    select jsonb_build_object(
      'month', v_month,
      'current_month', v_cur,
      'rows', coalesce((select jsonb_agg(jsonb_build_object(
                 'student_id', r.student_id, 'full_name', r.full_name, 'username', r.username,
                 'status', r.status, 'member', r.member,
                 'group_id', r.group_id, 'group_name', r.group_name,
                 'fee', r.fee, 'discount_kind', r.discount_kind, 'discount_value', r.discount_value,
                 'share', r.share, 'computed', r.computed, 'amount', r.amount,
                 'adjusted', r.adjusted, 'adjust_reason', r.adjust_reason,
                 'paid', r.paid_for_month, 'balance', r.paid_total - r.charged_due)
               order by r.group_name, r.full_name) from rows r), '[]'::jsonb),
      'charged', (select coalesce(sum(r.amount), 0) from rows r),
      'paid', (select coalesce(sum(r.paid_for_month), 0) from rows r),
      'collected', (select coalesce(sum(py.amount), 0) from public.payments py
                     where py.organization_id = v_org and py.voided_at is null
                       and (p_group_id is null or py.group_id = p_group_id)
                       and py.paid_on between v_month and v_end))
  );
end;
$$;

-- Qarzdorlar: admin — summalar bilan; o'qituvchi — faqat o'z guruhlari, summasiz.
create or replace function public.tuition_debtors(p_group_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role public.user_role := private.my_role();
  v_org  uuid;
  v_cur  date := private.month_start(private.today());
begin
  if v_role = 'admin' then
    v_org := private.admin_org_id();
  elsif v_role = 'teacher' then
    v_org := private.my_org_id();
    if p_group_id is not null and p_group_id not in (select private.my_teacher_group_ids()) then
      raise exception 'LMS:not_found' using errcode = 'P0001';
    end if;
  else
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  if p_group_id is not null and not exists (select 1 from public.groups g
                                             where g.id = p_group_id and g.organization_id = v_org) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;

  return (
    with led as (
      select * from private.tuition_ledger(v_org, v_cur, p_group_id, null) l
       where v_role = 'admin' or l.group_id in (select private.my_teacher_group_ids())
    ), pairs as (
      select l.group_id, l.student_id,
             max(l.charged_due) as charged_due, max(l.paid_total) as paid_total,
             count(*) filter (where l.month <= v_cur and l.paid_for_month < l.amount) as months
        from led l
       group by l.group_id, l.student_id
      having max(l.charged_due) > max(l.paid_total)
    ), rows as (
      select pr.*, p.full_name, p.username, p.status, g.name as group_name,
             exists (select 1 from public.group_members gm
                      where gm.group_id = pr.group_id and gm.user_id = pr.student_id) as member,
             (select max(py.paid_on) from public.payments py
               where py.group_id = pr.group_id and py.student_id = pr.student_id and py.voided_at is null) as last_paid_on
        from pairs pr
        join public.profiles p on p.id = pr.student_id
        join public.groups g on g.id = pr.group_id
       where v_role = 'admin' or exists (select 1 from public.group_members gm
                                          where gm.group_id = pr.group_id and gm.user_id = pr.student_id)
    )
    select jsonb_build_object(
      'amounts', v_role = 'admin',
      'rows', coalesce((select jsonb_agg(
                case when v_role = 'admin' then jsonb_build_object(
                  'student_id', r.student_id, 'full_name', r.full_name, 'username', r.username, 'status', r.status,
                  'member', r.member, 'group_id', r.group_id, 'group_name', r.group_name,
                  'debt', r.charged_due - r.paid_total, 'months', r.months, 'last_paid_on', r.last_paid_on)
                else jsonb_build_object(
                  'student_id', r.student_id, 'full_name', r.full_name, 'username', r.username, 'status', r.status,
                  'member', r.member, 'group_id', r.group_id, 'group_name', r.group_name, 'months', r.months)
                end
              order by (r.charged_due - r.paid_total) desc, r.full_name) from rows r), '[]'::jsonb),
      'total', case when v_role = 'admin' then (select coalesce(sum(r.charged_due - r.paid_total), 0) from rows r) end)
  );
end;
$$;

-- O'quvchining to'lov kartasi: guruhlar bo'yicha oylar, balans va to'lovlar.
-- Admin — o'z markazidagi o'quvchi; o'quvchi — faqat o'zi (bekor qilingan to'lovlarsiz).
create or replace function public.student_tuition(p_student_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role  public.user_role := private.my_role();
  v_org   uuid;
  v_cur   date := private.month_start(private.today());
  v_admin boolean;
begin
  select p.organization_id into v_org from public.profiles p where p.id = p_student_id and p.role = 'student';
  v_admin := v_role = 'admin' and v_org = private.admin_org_id();
  if v_org is null or not (v_admin or (v_role = 'student' and p_student_id = auth.uid())) then
    raise exception 'LMS:not_found' using errcode = 'P0001';
  end if;

  return (
    with led as (
      select * from private.tuition_ledger(v_org, v_cur, null, p_student_id) l where l.month <= v_cur
    ), grp as (
      select distinct mp.group_id from public.group_member_periods mp where mp.student_id = p_student_id
      union
      select py.group_id from public.payments py where py.student_id = p_student_id
    )
    select jsonb_build_object(
      'student', (select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'username', p.username, 'status', p.status)
                    from public.profiles p where p.id = p_student_id),
      'groups', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'group_id', g.id, 'group_name', g.name,
                 'member', exists (select 1 from public.group_members gm where gm.group_id = g.id and gm.user_id = p_student_id),
                 'fee', coalesce((select f.amount from public.group_fees f where f.group_id = g.id and f.effective_month <= v_cur
                                   order by f.effective_month desc limit 1), 0),
                 'discount', (select jsonb_build_object('kind', sd.kind, 'value', sd.value, 'reason', sd.reason)
                                from public.student_discounts sd
                               where sd.group_id = g.id and sd.student_id = p_student_id and sd.effective_month <= v_cur
                               order by sd.effective_month desc limit 1),
                 'charged', coalesce((select max(l.charged_due) from led l where l.group_id = g.id), 0),
                 'paid', coalesce((select sum(py.amount) from public.payments py
                                    where py.group_id = g.id and py.student_id = p_student_id and py.voided_at is null), 0),
                 'months', coalesce((select jsonb_agg(jsonb_build_object(
                              'month', l.month, 'fee', l.fee, 'discount_kind', l.discount_kind,
                              'discount_value', l.discount_value, 'share', l.share, 'computed', l.computed,
                              'amount', l.amount, 'adjusted', l.adjusted,
                              'adjust_reason', case when v_admin then l.adjust_reason end,
                              'paid', l.paid_for_month) order by l.month desc)
                             from led l where l.group_id = g.id), '[]'::jsonb))
               order by g.name)
          from public.groups g where g.id in (select group_id from grp)), '[]'::jsonb),
      'payments', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', py.id, 'number', py.number, 'group_id', py.group_id, 'group_name', g.name,
                 'amount', py.amount, 'paid_on', py.paid_on, 'method', py.method,
                 'note', py.note, 'voided', py.voided_at is not null, 'void_reason', py.void_reason,
                 'created_at', py.created_at)
               order by py.paid_on desc, py.number desc)
          from public.payments py join public.groups g on g.id = py.group_id
         where py.student_id = p_student_id and (v_admin or py.voided_at is null)), '[]'::jsonb)
    )
  );
end;
$$;

-- To'lovlar jurnali (admin): oraliq, guruh, bekor qilinganlar
create or replace function public.payment_list(
  p_from date, p_to date, p_group_id uuid default null, p_include_voided boolean default true)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', py.id, 'number', py.number, 'student_id', py.student_id, 'full_name', st.full_name,
           'username', st.username, 'group_id', py.group_id, 'group_name', g.name, 'amount', py.amount,
           'paid_on', py.paid_on, 'method', py.method, 'note', py.note,
           'voided', py.voided_at is not null, 'void_reason', py.void_reason,
           'created_by', cr.full_name, 'created_at', py.created_at)
         order by py.paid_on desc, py.number desc), '[]'::jsonb)
    from public.payments py
    join public.profiles st on st.id = py.student_id
    join public.groups g on g.id = py.group_id
    left join public.profiles cr on cr.id = py.created_by
   where py.organization_id = private.admin_org_id()
     and p_from is not null and p_to is not null and p_to >= p_from and p_to - p_from <= 400
     and py.paid_on between p_from and p_to
     and (p_group_id is null or py.group_id = p_group_id)
     and (coalesce(p_include_voided, true) or py.voided_at is null)
$$;

-- Kvitansiya: admin — o'z markazi, o'quvchi — o'z to'lovi
create or replace function public.payment_receipt(p_payment_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'id', py.id, 'number', py.number, 'amount', py.amount, 'paid_on', py.paid_on, 'method', py.method,
           'note', py.note, 'voided', py.voided_at is not null, 'void_reason', py.void_reason,
           'created_at', py.created_at, 'student_id', py.student_id, 'student_name', st.full_name,
           'student_username', st.username, 'group_name', g.name, 'organization_name', o.name,
           'created_by', cr.full_name)
    from public.payments py
    join public.profiles st on st.id = py.student_id
    join public.groups g on g.id = py.group_id
    join public.organizations o on o.id = py.organization_id
    left join public.profiles cr on cr.id = py.created_by
   where py.id = p_payment_id
     and ((private.admin_org_id() is not null and py.organization_id = private.admin_org_id())
          or (private.my_role() = 'student' and py.student_id = auth.uid() and py.voided_at is null))
$$;

-- Bosh sahifa (admin): joriy oy hisobi va tushumi, jami qarz
create or replace function public.tuition_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.admin_org_id();
  v_cur date := private.month_start(private.today());
begin
  if v_org is null then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  return (
    with led as (select * from private.tuition_ledger(v_org, v_cur, null, null)),
    pairs as (
      select l.group_id, l.student_id, max(l.charged_due) - max(l.paid_total) as balance
        from led l group by l.group_id, l.student_id
    )
    select jsonb_build_object(
      'month', v_cur,
      'charged', (select coalesce(sum(l.amount), 0) from led l where l.month = v_cur),
      'collected', (select coalesce(sum(py.amount), 0) from public.payments py
                     where py.organization_id = v_org and py.voided_at is null
                       and py.paid_on >= v_cur and py.paid_on <= private.today()),
      'debt', (select coalesce(sum(balance), 0) from pairs where balance > 0),
      'debtors', (select count(distinct student_id) from pairs where balance > 0))
  );
end;
$$;

-- ---------------------------------------------------------------------
-- 7. RLS va ruxsatlar
-- ---------------------------------------------------------------------
alter table public.group_member_periods enable row level security;
alter table public.group_fees           enable row level security;
alter table public.student_discounts    enable row level security;
alter table public.charge_adjustments   enable row level security;
alter table public.payments             enable row level security;

create policy group_member_periods_select on public.group_member_periods
  for select to authenticated using (organization_id = (select private.admin_org_id()));
create policy group_fees_select on public.group_fees
  for select to authenticated using (organization_id = (select private.admin_org_id()));
create policy student_discounts_select on public.student_discounts
  for select to authenticated using (organization_id = (select private.admin_org_id()));
create policy charge_adjustments_select on public.charge_adjustments
  for select to authenticated using (organization_id = (select private.admin_org_id()));
create policy payments_select on public.payments
  for select to authenticated using (
    organization_id = (select private.admin_org_id())
    or (student_id = (select auth.uid()) and (select private.my_role()) = 'student'));

revoke all on public.group_member_periods, public.group_fees, public.student_discounts,
  public.charge_adjustments, public.payments from anon, authenticated;
grant all on public.group_member_periods, public.group_fees, public.student_discounts,
  public.charge_adjustments, public.payments to service_role;
grant select on public.group_member_periods, public.group_fees, public.student_discounts,
  public.charge_adjustments, public.payments to authenticated;

revoke execute on function
  private.tg_member_periods(),
  private.month_start(date),
  private.materialize_org_range(uuid, date, date),
  private.tuition_charges(uuid, date, date, uuid, uuid),
  private.tuition_ledger(uuid, date, uuid, uuid),
  private.money_text(bigint)
from public, anon, authenticated;
grant execute on function
  private.month_start(date),
  private.materialize_org_range(uuid, date, date),
  private.tuition_charges(uuid, date, date, uuid, uuid),
  private.tuition_ledger(uuid, date, uuid, uuid),
  private.money_text(bigint)
to service_role;

revoke execute on function
  public.set_group_fee(uuid, bigint, date),
  public.set_student_discount(uuid, uuid, text, bigint, text, date),
  public.set_charge_adjustment(uuid, uuid, date, bigint, text),
  public.record_payment(uuid, uuid, bigint, date, public.payment_method, text),
  public.void_payment(uuid, text),
  public.tuition_month(date, uuid),
  public.tuition_debtors(uuid),
  public.student_tuition(uuid),
  public.payment_list(date, date, uuid, boolean),
  public.payment_receipt(uuid),
  public.tuition_overview()
from public, anon;
grant execute on function
  public.set_group_fee(uuid, bigint, date),
  public.set_student_discount(uuid, uuid, text, bigint, text, date),
  public.set_charge_adjustment(uuid, uuid, date, bigint, text),
  public.record_payment(uuid, uuid, bigint, date, public.payment_method, text),
  public.void_payment(uuid, text),
  public.tuition_month(date, uuid),
  public.tuition_debtors(uuid),
  public.student_tuition(uuid),
  public.payment_list(date, date, uuid, boolean),
  public.payment_receipt(uuid),
  public.tuition_overview()
to authenticated, service_role;

