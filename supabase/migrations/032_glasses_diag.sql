-- 032: diagnostics sent back by the glasses plugin (do not apply until the
-- owner says so).
--
-- Plugin 1.1.8 is a beta with a Diagnostics switch, off until the wearer turns
-- it on. With it on, the plugin sends batches of events to the trip-diag
-- function, so that a fault like "No position" can be read here instead of
-- guessed at. An event says what happened and the SHAPE of what the Even app
-- handed over (which keys, which types, whether a reading was in range, how
-- old, how long the call took, the name of an error). It never holds a
-- coordinate, a stop or station name, trip content or the link token: the
-- plugin's sanitiser leaves them out, and the function refuses a body with a
-- key named like one (supabase/functions/_shared/diag-request.mjs).
--
--   1. glasses_diag        one row per batch: the account, the plugin version,
--                          the id of the launch, the batch number, the facts
--                          of the phone page (env) and the events.
--   2. glasses_diag_put()  stores one batch, deletes rows older than 14 days,
--                          and refuses over the limits. Service role only.
--
-- The limits, sized for a beta with a handful of testers: in 24 hours 300
-- batches or 2 MB for one account and 3000 batches or 10 MB for everyone
-- together, rows kept 14 days. So the table holds 140 MB at the very most,
-- whatever is sent. The same five numbers are in DIAG_LIMITS of
-- supabase/functions/_shared/diag-request.mjs (the text test holds them
-- equal).
--
-- delete_my_account() is NOT re-created here: glasses_diag.user_id references
-- auth.users with ON DELETE CASCADE, so the rows go with the account.
--
-- Applying this file creates one empty table, two indexes and one function. It
-- reads and changes no existing row, replaces no existing function, changes no
-- existing object and starts no scheduled job.
--
-- Safe to run again: the table and the indexes are made only if missing, the
-- function is replaced, grants are repeated.
-- Apply BEFORE deploying trip-diag. Before this is applied the function
-- answers "setup" to every batch and stores nothing. Order and checks:
-- 032_glasses_diag.DEPLOY.md.
--
-- Rollback: the commented section at the end of this file.

-- ===================================================================
-- 1. glasses_diag: one row per batch of events
-- ===================================================================
-- env and events are jsonb the function has already checked: flat maps of
-- short strings, numbers, booleans and nulls. The two checks below hold the
-- outer shape here too. The foreign key removes the rows of a deleted account.
create table if not exists public.glasses_diag (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid not null references auth.users(id) on delete cascade,
  ver text not null,
  sid text not null,
  seq integer not null,
  env jsonb not null check (jsonb_typeof(env) = 'object'),
  events jsonb not null check (jsonb_typeof(events) = 'array')
);
create index if not exists idx_glasses_diag_time on public.glasses_diag(created_at);
create index if not exists idx_glasses_diag_user_time on public.glasses_diag(user_id, created_at);
alter table public.glasses_diag enable row level security;
-- No policies: only the service role touches the table.
revoke all on public.glasses_diag from anon, authenticated;
grant all on public.glasses_diag to service_role;

-- ===================================================================
-- 2. glasses_diag_put(): one batch, stored under the limits
-- ===================================================================
-- Counted and stored in one step, so batches sent at the same moment cannot
-- all be counted before any of them is stored. The function takes one lock for
-- every caller and keeps it until its transaction ends. The clock is read
-- after the lock is held.
--
-- Answers true when the batch is stored, false when this account has 300 rows
-- or 2 MB in the last 24 hours or everyone together has 3000 rows or 10 MB
-- (the size is that of env and events as stored). A refused batch is not
-- stored. Rows older than 14 days are deleted on every call, refused or not,
-- 500 at a time, the oldest first: the lock is never held for a long delete.
--
-- Called by the trip-diag function only, with the service role and the account
-- id of the calendar link's row. No API user can execute it.
create or replace function public.glasses_diag_put(p_user uuid, p_ver text, p_sid text, p_seq integer, p_env jsonb, p_events jsonb)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  c_user_day constant integer := 300;
  c_all_day constant integer := 3000;
  c_user_bytes constant bigint := 2000000;
  c_all_bytes constant bigint := 10000000;
  c_keep constant interval := interval '14 days';
  c_sweep constant integer := 500;
  v_now timestamptz;
  v_own integer;
  v_all integer;
  v_own_bytes bigint;
  v_all_bytes bigint;
begin
  if p_user is null or p_ver is null or p_sid is null or p_seq is null or p_env is null or p_events is null then
    raise exception 'Every part of a batch is required' using errcode = '22004';
  end if;

  perform pg_advisory_xact_lock(hashtext('public.glasses_diag'));
  v_now := clock_timestamp();

  delete from public.glasses_diag d
  where d.id in (
    select o.id from public.glasses_diag o
    where o.created_at < v_now - c_keep
    order by o.created_at
    limit c_sweep
  );

  select
    count(*) filter (where d.user_id = p_user),
    count(*),
    coalesce(sum(pg_column_size(d.env) + pg_column_size(d.events)) filter (where d.user_id = p_user), 0),
    coalesce(sum(pg_column_size(d.env) + pg_column_size(d.events)), 0)
  into v_own, v_all, v_own_bytes, v_all_bytes
  from public.glasses_diag d
  where d.created_at > v_now - interval '24 hours';

  if v_own >= c_user_day or v_own_bytes >= c_user_bytes then
    return false;
  end if;
  if v_all >= c_all_day or v_all_bytes >= c_all_bytes then
    return false;
  end if;

  insert into public.glasses_diag (created_at, user_id, ver, sid, seq, env, events)
  values (v_now, p_user, p_ver, p_sid, p_seq, p_env, p_events);
  return true;
end;
$$;

-- The service role only. Supabase grants EXECUTE on a new function to the API
-- roles by name, so taking it from public alone is not enough.
revoke all on function public.glasses_diag_put(uuid, text, text, integer, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.glasses_diag_put(uuid, text, text, integer, jsonb, jsonb) to service_role;

-- ===================================================================
-- Rollback (run by hand, after trip-diag is taken down or left to answer
-- "setup"; nothing else reads these, and every stored batch goes with them):
-- ===================================================================
-- drop function if exists public.glasses_diag_put(uuid, text, text, integer, jsonb, jsonb);
-- drop table if exists public.glasses_diag;
