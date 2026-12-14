-- 030: the count of walking route requests (do not apply until the owner says so).
--
-- The Trippy plugin for Even Realities glasses can ask the trip-route function
-- for a walking route to a stop. Each ask goes to a routing service (Geoapify)
-- with a daily free quota of 3000, so asks are counted here.
--
--   1. route_asks    one row per ask: the account and the time. Never a
--                    position, a stop or a trip.
--      route_ask()   counts and records an ask in one step, and deletes rows
--                    older than a day. Service role only.
--
-- The limits: 20 an hour and 60 a day for one account, 2500 a day for everyone
-- together (the daily limit of an account keeps a handful of accounts from
-- using up the day of everyone). The same three numbers are in ROUTE_LIMITS of
-- supabase/functions/_shared/route-request.mjs (the text test holds them equal).
--
-- delete_my_account() is NOT re-created here: route_asks.user_id references
-- auth.users with ON DELETE CASCADE, and the last statement of that function
-- deletes the auth.users row, so the rows go with the account. Without an
-- account they would go within a day in any case.
--
-- Applying this file creates one empty table, two indexes and one function. It
-- reads and changes no existing row, replaces no existing function and starts
-- no scheduled job.
--
-- Safe to run again: the table and the indexes are made only if missing, the
-- function is replaced, grants are repeated.
-- Apply BEFORE deploying trip-route. Before this is applied the function
-- answers "setup" to every ask (the glasses say "Not set up"): it never runs
-- without its limit. Order and checks: 030_route_asks.DEPLOY.md.
--
-- Rollback: the commented section at the end of this file.

-- ===================================================================
-- 1. route_asks: one row per ask, for the two limits
-- ===================================================================
-- An account and a time, nothing else: there is no column a position could go
-- into. The foreign key removes the rows of a deleted account.
create table if not exists public.route_asks (
  user_id uuid not null references auth.users(id) on delete cascade,
  asked_at timestamptz not null default now()
);
create index if not exists idx_route_asks_user_time on public.route_asks(user_id, asked_at);
create index if not exists idx_route_asks_time on public.route_asks(asked_at);
alter table public.route_asks enable row level security;
-- No policies: only the service role touches the table.
revoke all on public.route_asks from anon, authenticated;
grant all on public.route_asks to service_role;

-- One ask: counted and recorded in one step, so asks sent at the same moment
-- cannot all be counted before any of them is recorded. The function takes one
-- lock for every caller and keeps it until its transaction ends; a second call
-- waits for the first, then counts the first one's row.
--
-- Answers 'ok' when the ask may go on (and is now recorded), 'user' when this
-- account has had 20 asks in the last hour or 60 in the last day, 'all' when everyone together has
-- had 2500 in the last day. A refused ask is not recorded. An ask is recorded
-- before the routing service is asked, so one that fails there still counts.
-- The clock is read after the lock is held, so a call that waited does not
-- count with an old time.
--
-- Called by the trip-route function only, with the service role and the
-- account id of the calendar link's row. No API user can execute it.
create or replace function public.route_ask(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  c_user_hour constant integer := 20;
  c_user_day constant integer := 60;
  c_all_day constant integer := 2500;
  v_now timestamptz;
  v_own integer;
  v_own_day integer;
  v_all integer;
begin
  if p_user_id is null then
    raise exception 'A user id is required' using errcode = '22004';
  end if;

  perform pg_advisory_xact_lock(hashtext('public.route_asks'));
  v_now := clock_timestamp();

  delete from public.route_asks a
  where a.asked_at < v_now - interval '1 day';

  select
    count(*) filter (where a.user_id = p_user_id and a.asked_at > v_now - interval '1 hour'),
    count(*) filter (where a.user_id = p_user_id),
    count(*)
  into v_own, v_own_day, v_all
  from public.route_asks a
  where a.asked_at > v_now - interval '1 day';

  if v_own >= c_user_hour then
    return 'user';
  end if;
  if v_own_day >= c_user_day then
    return 'user';
  end if;
  if v_all >= c_all_day then
    return 'all';
  end if;

  insert into public.route_asks (user_id, asked_at)
  values (p_user_id, v_now);
  return 'ok';
end;
$$;

-- The service role only. Supabase grants EXECUTE on a new function to the API
-- roles by name, so taking it from public alone is not enough.
revoke all on function public.route_ask(uuid) from public, anon, authenticated;
grant execute on function public.route_ask(uuid) to service_role;

-- ===================================================================
-- Rollback (run by hand, after trip-route is taken down or left to answer
-- "setup"; nothing else reads these):
-- ===================================================================
-- drop function if exists public.route_ask(uuid);
-- drop table if exists public.route_asks;
