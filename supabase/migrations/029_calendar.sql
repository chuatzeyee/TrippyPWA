-- 029: trips in the traveller's calendar (do not apply until the owner says so).
--
-- Two features share this file.
--
-- A. The calendar link. A calendar app reads a private link and keeps itself up
--    to date. The trip-calendar function answers the link.
--      1. calendar_feeds        one row per user: the secret in the link, and
--                               whether booking references are written.
--         calendar_feed_start() gives the caller their row, making it if needed.
--         calendar_feed_reset() gives the caller's row a new secret, so the old
--                               link stops working.
--
-- B. iCloud Calendar. The icloud-calendar function writes the trips into a
--    calendar named Trippy in the user's iCloud, with the Apple ID and an
--    app-specific password the user gave it.
--      2. icloud_connections    one row per user: the Apple ID, where the
--                               calendar lives, and how the last update went.
--                               The owner may read it. Only the service role
--                               writes it.
--      3. icloud_credentials    the app-specific password, encrypted by the
--                               function with the ICLOUD_KEY secret before it
--                               gets here. No API role can read or write it.
--      4. icloud_events         what was last written to the calendar
--                               (uid and a hash), to send only what changed.
--      5. icloud_attempts       one row per try to connect, to allow 5 an hour
--                               for a user and 30 an hour for everyone.
--         icloud_attempt()      counts and records a try in one step, and
--                               deletes rows older than a day. Service role only.
--
--      6. delete_my_account()   re-created from 023 (the newest copy: 024 to 028
--                               do not touch it) with the tables above added.
--                               Changed lines are marked "029".
--
-- Applying this file creates empty tables and replaces one function. It reads
-- and changes no existing row, and it starts no scheduled job.
--
-- Safe to run again: tables and the index are made only if missing, policies
-- are dropped and made again, functions are replaced, grants are repeated.
-- Apply BEFORE deploying trip-calendar and icloud-calendar. The app works
-- before this is applied: the Calendar section of Settings says it is not
-- available yet. Order and checks: 029_calendar.DEPLOY.md.
--
-- Rollback: the commented section at the end of this file.

-- gen_random_bytes() comes from pgcrypto. Supabase keeps it in the schema
-- "extensions" (009 calls it without a schema, in a column default, where the
-- search_path of the session finds it). The two functions below pin their
-- search_path, so they name "extensions" in it: the call then works wherever
-- pgcrypto was installed, in extensions or in public. "extensions" comes
-- first, so a function of the same name in public is never the one called.
create extension if not exists pgcrypto with schema extensions;

-- ===================================================================
-- 1. calendar_feeds: the private calendar link
-- ===================================================================
-- The token is the whole secret of the link: whoever has it can read the
-- user's trips as a calendar. It is made on the server only (no INSERT policy,
-- no UPDATE right on the column), so a caller cannot choose a weak one.
create table if not exists public.calendar_feeds (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token text not null unique check (token ~ '^[0-9a-f]{64}$'),
  show_refs boolean not null default false,
  created_at timestamptz not null default now(),
  last_fetched_at timestamptz
);
alter table public.calendar_feeds enable row level security;

-- The owner reads the row (the link is shown in Settings), turns booking
-- references on or off, and deletes the row to turn the link off. Nothing else:
-- Supabase grants every right on a new table to the API roles, so all of them
-- are taken away first.
revoke all on public.calendar_feeds from anon, authenticated;
grant select, delete on public.calendar_feeds to authenticated;
grant update (show_refs) on public.calendar_feeds to authenticated;
grant all on public.calendar_feeds to service_role;

drop policy if exists "Users can view own calendar link" on public.calendar_feeds;
create policy "Users can view own calendar link"
  on public.calendar_feeds for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users can update own calendar link" on public.calendar_feeds;
create policy "Users can update own calendar link"
  on public.calendar_feeds for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users can delete own calendar link" on public.calendar_feeds;
create policy "Users can delete own calendar link"
  on public.calendar_feeds for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- The caller's row, made with a fresh token when there is none. Takes no
-- argument: it only ever acts on auth.uid(). The answer is one row, not a set.
-- Every column is written with its table alias, because the names of the
-- answer (token, show_refs, created_at) are also variables in the body.
create or replace function public.calendar_feed_start(
  out token text, out show_refs boolean, out created_at timestamptz
)
language plpgsql
security definer
set search_path = extensions, public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  insert into public.calendar_feeds as f (user_id, token)
  values (v_uid, encode(gen_random_bytes(32), 'hex'))
  on conflict (user_id) do nothing;

  select f.token, f.show_refs, f.created_at
  into token, show_refs, created_at
  from public.calendar_feeds f
  where f.user_id = v_uid;
end;
$$;

-- A new token for the caller's row (the row is made when there is none). The
-- old link then finds no row, and the function answers it with an empty
-- calendar. show_refs and created_at stay; last_fetched_at is cleared, because
-- nothing has fetched the new link yet.
create or replace function public.calendar_feed_reset(
  out token text, out show_refs boolean, out created_at timestamptz
)
language plpgsql
security definer
set search_path = extensions, public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  insert into public.calendar_feeds as f (user_id, token)
  values (v_uid, encode(gen_random_bytes(32), 'hex'))
  on conflict (user_id) do update
    set token = excluded.token, last_fetched_at = null
  returning f.token, f.show_refs, f.created_at
  into token, show_refs, created_at;
end;
$$;

-- Signed-in users only. Supabase grants EXECUTE on a new function to anon and
-- service_role by name, so taking it from public alone is not enough.
revoke all on function public.calendar_feed_start() from public, anon, service_role;
revoke all on function public.calendar_feed_reset() from public, anon, service_role;
grant execute on function public.calendar_feed_start() to authenticated;
grant execute on function public.calendar_feed_reset() to authenticated;

-- ===================================================================
-- 2. icloud_connections: one iCloud calendar per user
-- ===================================================================
-- home_url and calendar_url are where the function sends the password, so the
-- table itself refuses anything that is not https on one of the calendar hosts
-- of icloud.com: caldav.icloud.com or one like p42-caldav.icloud.com, sometimes
-- with :443. It is the same rule the function checks before every request.
-- last_error is a short code ("calendar_missing"), never Apple's own words.
create table if not exists public.icloud_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  apple_id text not null
    constraint icloud_connections_apple_id_len check (char_length(apple_id) between 3 and 254),
  status text not null default 'connected'
    constraint icloud_connections_status_check
    check (status in ('connected', 'updating', 'auth_failed', 'waiting', 'error')),
  home_url text
    constraint icloud_connections_home_url_check
    check (home_url is null or home_url ~ '^https://(p[0-9]+-)?caldav\.icloud\.com(:443)?(/|$)'),
  calendar_url text
    constraint icloud_connections_calendar_url_check
    check (calendar_url is null or calendar_url ~ '^https://(p[0-9]+-)?caldav\.icloud\.com(:443)?(/|$)'),
  generation integer not null default 1,
  consent_at timestamptz not null,
  last_sync_at timestamptz,
  last_error text
    constraint icloud_connections_last_error_len check (last_error is null or char_length(last_error) <= 40),
  next_attempt_at timestamptz,
  sync_started_at timestamptz,
  fingerprint text,
  pending integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.icloud_connections enable row level security;

-- The owner may read their row (Settings shows who is connected and how the
-- last update went). Every write is the icloud-calendar function, with the
-- service role.
revoke all on public.icloud_connections from anon, authenticated;
grant select on public.icloud_connections to authenticated;
grant all on public.icloud_connections to service_role;

drop policy if exists "Users can view own iCloud connection" on public.icloud_connections;
create policy "Users can view own iCloud connection"
  on public.icloud_connections for select
  to authenticated
  using (user_id = (select auth.uid()));

-- ===================================================================
-- 3. icloud_credentials: the encrypted app-specific password
-- ===================================================================
-- ciphertext and nonce are base64, made by the function (AES-256-GCM, the user
-- id bound in). The key is the ICLOUD_KEY function secret and is never in the
-- database, so this table alone opens nothing.
create table if not exists public.icloud_credentials (
  user_id uuid primary key references public.icloud_connections(user_id) on delete cascade,
  ciphertext text not null,
  nonce text not null,
  key_version integer not null default 1
);
alter table public.icloud_credentials enable row level security;
-- No policies: only the service role touches the table.
revoke all on public.icloud_credentials from anon, authenticated;
grant all on public.icloud_credentials to service_role;

-- ===================================================================
-- 4. icloud_events: what was last written to the iCloud calendar
-- ===================================================================
create table if not exists public.icloud_events (
  user_id uuid references public.icloud_connections(user_id) on delete cascade,
  uid text,
  hash text not null,
  primary key (user_id, uid)
);
alter table public.icloud_events enable row level security;
-- No policies: only the service role touches the table.
revoke all on public.icloud_events from anon, authenticated;
grant all on public.icloud_events to service_role;

-- ===================================================================
-- 5. icloud_attempts: tries to connect, for the limit of 5 an hour
-- ===================================================================
-- No foreign key on purpose: a try is counted before there is a connection,
-- and it must still count after a disconnect. icloud_attempt() below deletes
-- rows older than a day whenever it counts (so the rows of an account removed
-- by other means go within a day of the next try by anyone), and
-- delete_my_account() deletes the user's rows.
create table if not exists public.icloud_attempts (
  user_id uuid not null,
  attempted_at timestamptz not null default now()
);
create index if not exists idx_icloud_attempts_user_time on public.icloud_attempts(user_id, attempted_at);
alter table public.icloud_attempts enable row level security;
-- No policies: only the service role touches the table.
revoke all on public.icloud_attempts from anon, authenticated;
grant all on public.icloud_attempts to service_role;

-- One try to connect: counted and recorded in one step, so tries sent at the
-- same moment cannot all be counted before any of them is recorded. The
-- function takes one lock for every caller and keeps it until its transaction
-- ends; a second call waits for the first, then counts the first one's row.
--
-- Answers 'ok' when the try may go on (and is now recorded), 'user' when this
-- user has had 5 tries in the last hour, 'all' when everyone together has had
-- 30. The second limit is there because every try goes to Apple from the same
-- address: without it, many accounts could each spend 5 tries an hour on one
-- Apple ID. A refused try is not recorded. The clock is read after the lock is
-- held, so a call that waited does not count with an old time.
--
-- Called by the icloud-calendar function only, with the service role and the
-- id of the verified caller. No API user can execute it.
create or replace function public.icloud_attempt(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  c_user_limit constant integer := 5;
  c_all_limit constant integer := 30;
  v_now timestamptz;
  v_own integer;
  v_all integer;
begin
  if p_user_id is null then
    raise exception 'A user id is required' using errcode = '22004';
  end if;

  perform pg_advisory_xact_lock(hashtext('public.icloud_attempts'));
  v_now := clock_timestamp();

  delete from public.icloud_attempts a
  where a.attempted_at < v_now - interval '1 day';

  select count(*) filter (where a.user_id = p_user_id), count(*)
  into v_own, v_all
  from public.icloud_attempts a
  where a.attempted_at > v_now - interval '1 hour';

  if v_own >= c_user_limit then
    return 'user';
  end if;
  if v_all >= c_all_limit then
    return 'all';
  end if;

  insert into public.icloud_attempts (user_id, attempted_at)
  values (p_user_id, v_now);
  return 'ok';
end;
$$;

-- The service role only. Supabase grants EXECUTE on a new function to the API
-- roles by name, so taking it from public alone is not enough.
revoke all on function public.icloud_attempt(uuid) from public, anon, authenticated;
grant execute on function public.icloud_attempt(uuid) to service_role;

-- ===================================================================
-- 6. delete_my_account(): the calendar link and iCloud go with the account
-- ===================================================================
-- Copied from 023 section 4 without a change, except for the lines marked
-- "029". The comment below is the one of 023 with the new tables added.
--
-- Takes no argument: it only ever acts on auth.uid(). One function call is one
-- transaction, so either everything below is gone or nothing is.
--
-- What it deletes, in this order (the foreign keys were read in 001 to 029):
--   a. app_logs        rows written by the user, and rows about a trip the user
--                      owns. (The foreign keys there are ON DELETE SET NULL,
--                      which would keep the row and only blank the id.)
--   b. llm_usage       the user's daily counters. (No foreign key at all.)
--   c. trip_collaborators  the user's seats on other people's trips, every
--                      invitation addressed to the user's email whether claimed
--                      or not, invitations the user sent, and the collaborators
--                      of the user's own trips.
--   d. generation_jobs the user's jobs, and every job of a trip the user owns.
--   e. trip_shares     the user's share links, and every link to a trip the
--                      user owns.
--   f. icloud_events, icloud_credentials, icloud_connections   (029) what was
--                      written to the user's iCloud calendar, the encrypted
--                      app-specific password, and the connection itself.
--   g. icloud_attempts (029) the user's tries to connect. (No foreign key.)
--   h. calendar_feeds  (029) the user's calendar link. A calendar app that
--                      still has the link gets an empty calendar from then on.
--   i. trips           every trip the user owns. itinerary_days go with the
--                      trip and activities with the day (ON DELETE CASCADE, 001).
--   j. profiles        the user's row.
--   k. auth.users      the sign-in itself. Supabase removes the identities,
--                      sessions and refresh tokens with it.
-- c, d, e, f, h and j would also go by cascade from i and k. They are written
-- out so the function does not depend on a cascade that was changed by hand.
--
-- iCloud: this function cannot reach Apple. The calendar named Trippy stays in
-- the user's iCloud unless the app disconnects with "remove the calendar"
-- before it calls this, and the app-specific password stays valid at Apple
-- until the user removes it at account.apple.com. Trippy's copy of it is gone.
--
-- Stored photos: the app removes them first through the Storage API (023,
-- section 3). This function then checks. If a photo of one of the user's trips
-- is still stored, it stops with PHOTOS_REMAIN and deletes nothing, so the
-- account is never reported as deleted while its photos are still there.
--
-- Admins: the last admin cannot delete their account. The function stops with
-- LAST_ADMIN and deletes nothing, and the app tells them to make another
-- account an admin first. Otherwise the app would be left with no admin and
-- nobody would be told.
--
-- A trip the user owns is deleted for its collaborators too: it was the
-- user's trip. Trips the user only worked on stay with their owners.
create or replace function public.delete_my_account()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_trip_ids uuid[];
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if exists (select 1 from public.profiles p where p.id = v_uid and p.role = 'admin')
     and not exists (select 1 from public.profiles p where p.id <> v_uid and p.role = 'admin') then
    raise exception 'LAST_ADMIN' using errcode = 'P0001',
      hint = 'Make another account an admin first.';
  end if;

  select lower(u.email) into v_email from auth.users u where u.id = v_uid;
  select coalesce(array_agg(t.id), '{}'::uuid[]) into v_trip_ids
  from public.trips t where t.user_id = v_uid;

  if exists (
    select 1 from storage.objects o
    where o.bucket_id = 'trip-photos'
      and split_part(o.name, '/', 1) in (select x::text from unnest(v_trip_ids) as x)
  ) then
    raise exception 'PHOTOS_REMAIN' using errcode = 'P0001',
      hint = 'Remove the stored photos of the trips through the Storage API first.';
  end if;

  delete from public.app_logs
  where user_id = v_uid or trip_id = any(v_trip_ids);

  delete from public.llm_usage where user_id = v_uid;

  delete from public.trip_collaborators
  where user_id = v_uid
     or created_by = v_uid
     or trip_id = any(v_trip_ids)
     or (v_email is not null and v_email <> '' and lower(invited_email) = v_email);

  delete from public.generation_jobs
  where user_id = v_uid or trip_id = any(v_trip_ids);

  delete from public.trip_shares
  where created_by = v_uid or trip_id = any(v_trip_ids);

  delete from public.icloud_events where user_id = v_uid;      -- 029
  delete from public.icloud_credentials where user_id = v_uid; -- 029
  delete from public.icloud_connections where user_id = v_uid; -- 029
  delete from public.icloud_attempts where user_id = v_uid;    -- 029
  delete from public.calendar_feeds where user_id = v_uid;     -- 029

  delete from public.trips where user_id = v_uid;

  delete from public.profiles where id = v_uid;

  delete from auth.users where id = v_uid;

  return true;
end;
$$;

revoke all on function public.delete_my_account() from public;
revoke all on function public.delete_my_account() from anon;
revoke all on function public.delete_my_account() from service_role; -- it has no auth.uid(): nothing to do there
grant execute on function public.delete_my_account() to authenticated;

-- Make PostgREST pick up the new tables and functions immediately.
notify pgrst, 'reload schema';

-- ===================================================================
-- ROLLBACK (manual; run as postgres in the SQL editor if needed)
-- ===================================================================
-- The app keeps working after a rollback: the Calendar section of Settings
-- says it is not available yet. Every calendar link stops answering with trips
-- (the function answers 503 until it is removed too), and every stored
-- app-specific password is deleted. Calendars already written to iCloud stay
-- there until their owners delete them in the Calendar app.
--
-- -- 6. First, so that deleting an account never reads a table that is gone:
-- Run section 4 of 023_account_deletion_share_expiry_log_retention.sql again,
-- from "create or replace function public.delete_my_account" to its grant line.
--
-- -- 5 to 2
-- drop function if exists public.icloud_attempt(uuid);
-- drop table if exists public.icloud_attempts;
-- drop table if exists public.icloud_events;
-- drop table if exists public.icloud_credentials;
-- drop table if exists public.icloud_connections;
--
-- -- 1
-- drop function if exists public.calendar_feed_reset();
-- drop function if exists public.calendar_feed_start();
-- drop table if exists public.calendar_feeds;
--
-- pgcrypto is left installed: share links (009) use it too.
--
-- notify pgrst, 'reload schema';
