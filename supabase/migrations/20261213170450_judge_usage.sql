-- Kompilyator (Judge0 / onlinecompiler.io) sarfini hisoblash: har bir ishga tushirish (test) — 1 ta.
-- Server har bir paketdan keyin judge_usage_add chaqiradi (faqat service_role).

create table private.judge_usage (
  day   date primary key,
  runs  integer not null default 0 check (runs >= 0)
);
alter table private.judge_usage enable row level security;
revoke all on private.judge_usage from public, anon, authenticated;
grant all on private.judge_usage to service_role;

create or replace function public.judge_usage_add(p_runs integer)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into private.judge_usage as u (day, runs)
  values (private.tashkent_today(), greatest(0, least(coalesce(p_runs, 0), 1000)))
  on conflict (day) do update set runs = u.runs + excluded.runs;
$$;

create or replace function public.judge_usage_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := private.tashkent_today();
  v_month date := date_trunc('month', v_today)::date;
begin
  if private.my_role() not in ('super_admin', 'admin') then
    raise exception 'LMS:forbidden' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'month', v_month,
    'month_runs', coalesce((select sum(u.runs) from private.judge_usage u where u.day >= v_month), 0),
    'today_runs', coalesce((select u.runs from private.judge_usage u where u.day = v_today), 0),
    'days_passed', v_today - v_month + 1,
    'days_in_month', (v_month + interval '1 month')::date - v_month);
end;
$$;

revoke execute on function public.judge_usage_add(integer) from public, anon, authenticated;
grant execute on function public.judge_usage_add(integer) to service_role;
revoke execute on function public.judge_usage_summary() from public, anon;
grant execute on function public.judge_usage_summary() to authenticated;
