-- 031: the hourly limit of route requests, and when a refused account may ask
-- again (do not apply until the owner says so).
--
-- The glasses plugin shows Busy when route_ask() of migration 030 refuses.
-- Two changes, for plugin 0.10.0:
--
--   1. route_ask()    the hourly limit of one account goes from 20 to 30. A
--                     travelling day of a real plan needs at most 6 asks in an
--                     hour and 25 in a day (measured on a plan of 77 stops), and
--                     looking through every way of a busy day ahead needs about
--                     25 in one sitting. 60 a day for one account and 2500 a day
--                     for everyone stay as they are. Nothing else in the function
--                     changes: the same lock, the same order, the same answers.
--   2. route_again()  new, read only: for an account at a limit, which limit it
--                     is and in how many seconds an ask will be let through
--                     again ('hour:840', 'day:7200', 'all:3600'), or 'none'. The
--                     Busy page of the glasses shows it as Limit and Again.
--
-- The same three numbers are in ROUTE_LIMITS of
-- supabase/functions/_shared/route-request.mjs (the text test holds them equal).
--
-- Applying this file replaces one function and creates one. It reads and changes
-- no row, creates no table and starts no scheduled job. Safe to run again.
-- Apply BEFORE deploying the trip-route of plugin 0.10.0. A function deployed
-- before this file is applied still works: Busy then shows without Limit and
-- Again. The trip-route deployed before 0.10.0 never calls route_again().
-- Order and checks: 031_route_again.DEPLOY.md.
--
-- Rollback: the commented section at the end of this file.

-- ===================================================================
-- 1. route_ask(): 30 an hour for one account
-- ===================================================================
create or replace function public.route_ask(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  c_user_hour constant integer := 30;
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

revoke all on function public.route_ask(uuid) from public, anon, authenticated;
grant execute on function public.route_ask(uuid) to service_role;

-- ===================================================================
-- 2. route_again(): which limit an account is at, and for how long
-- ===================================================================
-- Reads the same rows with the same three numbers and writes nothing. For each
-- limit that is reached, the wait is the time until the oldest row that still
-- counts against it falls out of its window (for a limit passed by more than
-- one row, the row whose leaving brings the count under the limit). The limit
-- with the longest wait is the answer: an ask is let through only when every
-- limit allows it. Seconds are rounded up and never below 1.
--
-- Called by the trip-route function only, after route_ask() refused, with the
-- service role. No API user can execute it.
create or replace function public.route_again(p_user_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  c_user_hour constant integer := 30;
  c_user_day constant integer := 60;
  c_all_day constant integer := 2500;
  v_now timestamptz := clock_timestamp();
  v_own integer;
  v_own_day integer;
  v_all integer;
  v_at timestamptz;
  v_wait integer := 0;
  v_kind text := 'none';
  v_secs integer;
begin
  if p_user_id is null then
    raise exception 'A user id is required' using errcode = '22004';
  end if;

  select
    count(*) filter (where a.user_id = p_user_id and a.asked_at > v_now - interval '1 hour'),
    count(*) filter (where a.user_id = p_user_id),
    count(*)
  into v_own, v_own_day, v_all
  from public.route_asks a
  where a.asked_at > v_now - interval '1 day';

  if v_own >= c_user_hour then
    select a.asked_at into v_at from public.route_asks a
    where a.user_id = p_user_id and a.asked_at > v_now - interval '1 hour'
    order by a.asked_at asc offset v_own - c_user_hour limit 1;
    v_secs := greatest(1, ceil(extract(epoch from (v_at + interval '1 hour' - v_now)))::integer);
    if v_secs > v_wait then v_wait := v_secs; v_kind := 'hour'; end if;
  end if;
  if v_own_day >= c_user_day then
    select a.asked_at into v_at from public.route_asks a
    where a.user_id = p_user_id and a.asked_at > v_now - interval '1 day'
    order by a.asked_at asc offset v_own_day - c_user_day limit 1;
    v_secs := greatest(1, ceil(extract(epoch from (v_at + interval '1 day' - v_now)))::integer);
    if v_secs > v_wait then v_wait := v_secs; v_kind := 'day'; end if;
  end if;
  if v_all >= c_all_day then
    select a.asked_at into v_at from public.route_asks a
    where a.asked_at > v_now - interval '1 day'
    order by a.asked_at asc offset v_all - c_all_day limit 1;
    v_secs := greatest(1, ceil(extract(epoch from (v_at + interval '1 day' - v_now)))::integer);
    if v_secs > v_wait then v_wait := v_secs; v_kind := 'all'; end if;
  end if;

  if v_kind = 'none' then
    return 'none';
  end if;
  return v_kind || ':' || v_wait::text;
end;
$$;

revoke all on function public.route_again(uuid) from public, anon, authenticated;
grant execute on function public.route_again(uuid) to service_role;

-- ===================================================================
-- Rollback (run by hand; the trip-route of 0.10.0 then shows Busy without
-- Limit and Again, and the hourly limit is 20 again after 030 is run again):
-- ===================================================================
-- drop function if exists public.route_again(uuid);
-- then run section 1 of 030_route_asks.sql again (route_ask with 20 an hour).
