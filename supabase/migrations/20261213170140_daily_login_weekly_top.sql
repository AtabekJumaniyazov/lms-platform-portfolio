-- Oʻyinlashtirish:
-- 1) Kunlik kirish seriyasi: har kuni birinchi kirishda 5, 10, 15 … 35 tanga (7 kunlik sikl).
--    Bir kun oʻtkazib yuborilsa — seriya 1-kundan boshlanadi. Sana — Toshkent vaqti.
-- 2) Haftalik reyting: har dushanba oʻtgan hafta eng koʻp XP toʻplagan top-3 (har guruhda)
--    100 / 60 / 30 tanga oladi. Natija arena_weekly_winners jadvalida saqlanadi.

alter table public.arena_profiles
  add column login_streak     integer not null default 0 check (login_streak >= 0),
  add column best_login_streak integer not null default 0 check (best_login_streak >= 0),
  add column last_login_date  date;

alter table public.arena_ledger drop constraint arena_ledger_reason_check;
alter table public.arena_ledger add constraint arena_ledger_reason_check
  check (reason in ('solve', 'first_try', 'streak', 'badge', 'purchase', 'hint', 'prize', 'freeze_used', 'reset',
                    'daily_login', 'weekly_top'));

create or replace function private.tashkent_today()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'Asia/Tashkent')::date $$;

-- ---------------------------------------------------------------------
-- Kunlik kirish
-- ---------------------------------------------------------------------
create or replace function public.arena_daily_checkin()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_today  date := private.tashkent_today();
  r        public.arena_profiles%rowtype;
  v_streak integer;
  v_day    integer;
  v_coins  integer;
begin
  if private.my_role() is distinct from 'student' then
    return jsonb_build_object('awarded', 0);
  end if;
  perform private.arena_profile(v_uid);
  select * into r from public.arena_profiles where student_id = v_uid for update;
  if not found then
    return jsonb_build_object('awarded', 0);
  end if;
  if r.last_login_date = v_today then
    return jsonb_build_object('awarded', 0, 'streak', r.login_streak,
                              'day', ((greatest(r.login_streak, 1) - 1) % 7) + 1);
  end if;
  v_streak := case when r.last_login_date = v_today - 1 then r.login_streak + 1 else 1 end;
  v_day := ((v_streak - 1) % 7) + 1;
  v_coins := v_day * 5;
  update public.arena_profiles
     set login_streak = v_streak, best_login_streak = greatest(best_login_streak, v_streak),
         last_login_date = v_today, coins = coins + v_coins, updated_at = now()
   where student_id = v_uid;
  insert into public.arena_ledger (student_id, organization_id, coin_delta, reason, ref)
  values (v_uid, r.organization_id, v_coins, 'daily_login', v_today::text);
  return jsonb_build_object('awarded', v_coins, 'streak', v_streak, 'day', v_day,
                            'next', (v_day % 7 + 1) * 5);
end;
$$;

-- ---------------------------------------------------------------------
-- Haftalik reyting
-- ---------------------------------------------------------------------
create table public.arena_weekly_winners (
  week_start       date not null,
  group_id         uuid not null references public.groups (id) on delete cascade,
  rank             smallint not null check (rank between 1 and 3),
  student_id       uuid not null references public.profiles (id) on delete cascade,
  organization_id  uuid not null,
  xp               integer not null,
  coins            integer not null,
  created_at       timestamptz not null default now(),
  primary key (week_start, group_id, rank)
);
create index arena_weekly_winners_student_idx on public.arena_weekly_winners (student_id);
create index arena_weekly_winners_org_idx on public.arena_weekly_winners (organization_id, week_start desc);

alter table public.arena_weekly_winners enable row level security;
revoke all on public.arena_weekly_winners from anon, authenticated;
grant select on public.arena_weekly_winners to authenticated;
grant all on public.arena_weekly_winners to service_role;
-- Oʻz markazidagi gʻoliblar hammaga koʻrinadi (reyting ochiq)
create policy arena_weekly_winners_select on public.arena_weekly_winners for select to authenticated
  using (private.is_super_admin() or organization_id = private.my_org_id());

-- Oʻtgan hafta (dushanba–yakshanba, Toshkent) gʻoliblarini aniqlash va mukofotlash. Idempotent.
create or replace function public.arena_weekly_run()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_week   date := date_trunc('week', private.tashkent_today())::date - 7;
  v_from   timestamptz := (v_week::timestamp at time zone 'Asia/Tashkent');
  v_to     timestamptz := ((v_week + 7)::timestamp at time zone 'Asia/Tashkent');
  w        record;
  v_count  integer := 0;
  v_prize  integer[] := array[100, 60, 30];
begin
  if exists (select 1 from public.arena_weekly_winners where week_start = v_week) then
    return jsonb_build_object('week', v_week, 'awarded', 0, 'already', true);
  end if;
  for w in
    select x.group_id, x.student_id, x.organization_id, x.xp, x.rn
      from (
        select gm.group_id, gm.user_id as student_id, g.organization_id, sum(l.xp_delta)::integer as xp,
               row_number() over (partition by gm.group_id order by sum(l.xp_delta) desc, max(l.created_at) asc) as rn
          from public.group_members gm
          join public.groups g on g.id = gm.group_id
          join public.profiles p on p.id = gm.user_id and p.status = 'active'
          join public.arena_ledger l on l.student_id = gm.user_id
                                    and l.created_at >= v_from and l.created_at < v_to
                                    and l.reason in ('solve', 'first_try', 'streak', 'badge')
         where gm.member_role = 'student'
         group by gm.group_id, gm.user_id, g.organization_id
        having sum(l.xp_delta) > 0) x
     where x.rn <= 3
  loop
    insert into public.arena_weekly_winners (week_start, group_id, rank, student_id, organization_id, xp, coins)
    values (v_week, w.group_id, w.rn, w.student_id, w.organization_id, w.xp, v_prize[w.rn]);
    perform private.arena_profile(w.student_id);
    update public.arena_profiles set coins = coins + v_prize[w.rn], updated_at = now()
     where student_id = w.student_id;
    insert into public.arena_ledger (student_id, organization_id, coin_delta, reason, ref, note)
    values (w.student_id, w.organization_id, v_prize[w.rn], 'weekly_top',
            v_week::text || ':' || w.group_id::text, w.rn || '-oʻrin');
    perform private.telegram_notify('weekly_top', w.student_id,
      jsonb_build_object('rank', w.rn, 'coins', v_prize[w.rn], 'xp', w.xp,
                         'group', (select g.name from public.groups g where g.id = w.group_id)), true);
    v_count := v_count + 1;
  end loop;
  return jsonb_build_object('week', v_week, 'awarded', v_count);
end;
$$;

-- Oʻquvchi va xodim uchun: oxirgi haftalik gʻoliblar (oʻz markazi)
create or replace function public.arena_weekly_winners_view()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_org  uuid := private.my_org_id();
  v_week date;
begin
  select max(w.week_start) into v_week from public.arena_weekly_winners w
   where private.is_super_admin() or w.organization_id = v_org;
  if v_week is null then
    return jsonb_build_object('week', null, 'groups', '[]'::jsonb);
  end if;
  return jsonb_build_object('week', v_week, 'groups', coalesce((
    select jsonb_agg(jsonb_build_object('group', g.name, 'winners', (
             select jsonb_agg(jsonb_build_object('rank', w2.rank, 'name', p.full_name, 'xp', w2.xp, 'coins', w2.coins,
                                                 'me', w2.student_id = auth.uid())
                              order by w2.rank)
               from public.arena_weekly_winners w2 join public.profiles p on p.id = w2.student_id
              where w2.week_start = v_week and w2.group_id = g.id)) order by g.name)
      from public.groups g
     where g.id in (select w.group_id from public.arena_weekly_winners w
                     where w.week_start = v_week and (private.is_super_admin() or w.organization_id = v_org))), '[]'::jsonb));
end;
$$;

revoke execute on function public.arena_daily_checkin(), public.arena_weekly_winners_view() from public, anon;
grant execute on function public.arena_daily_checkin(), public.arena_weekly_winners_view() to authenticated;
revoke execute on function public.arena_weekly_run() from public, anon, authenticated;
grant execute on function public.arena_weekly_run() to service_role;
revoke all on function private.tashkent_today() from public, anon;
grant execute on function private.tashkent_today() to authenticated, service_role;
