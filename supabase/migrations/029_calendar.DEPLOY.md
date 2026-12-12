# Calendar (029): deploy notes

Nothing below has been applied or deployed. The migration file is
`supabase/migrations/029_calendar.sql` (the migrations folder is gitignored, so copy it over by
hand if you deploy from another checkout). The SQL was checked by eye, by its text test
(`029_calendar.test.mjs`), and by running the whole file twice on a scratch Postgres 15 with
PostgREST 13 in front of it and stand-ins for the Supabase roles and schemas. It has not been run
against Supabase itself.

## What migration 029 changes

1. **`calendar_feeds`** (new, empty). One row per user: the secret of their calendar link
   (`token`, 64 hex characters, made on the server from 32 random bytes), `show_refs` (whether
   booking references are written, off by default), `created_at` and `last_fetched_at`.
   - A signed-in user can read and delete their own row and change `show_refs`. They cannot
     insert a row or change the token: there is no INSERT policy and the UPDATE right covers
     `show_refs` only.
   - `calendar_feed_start()` gives the caller their row and makes it when it is missing.
   - `calendar_feed_reset()` gives the caller's row a new token, so the old link stops working.
   - Both are SECURITY DEFINER with `search_path` pinned, act only on `auth.uid()`, answer one row
     `(token, show_refs, created_at)`, and can be executed by `authenticated` only.
2. **`icloud_connections`** (new, empty). One row per user: Apple ID, status, where the calendar
   lives, and how the last update went. The owner can read their row. Only the service role
   writes. The two address columns accept only https on `caldav.icloud.com` or a host like
   `p42-caldav.icloud.com`, the same rule the function checks before every request.
3. **`icloud_credentials`** (new, empty). The app-specific password, encrypted by the function
   before it is stored. No policies. `anon` and `authenticated` have no rights on it.
4. **`icloud_events`** (new, empty). What was last written to the iCloud calendar (uid and hash).
   No policies, no rights for `anon` and `authenticated`.
5. **`icloud_attempts`** (new, empty). One row per try to connect. No policies, no rights for
   `anon` and `authenticated`.
   - `icloud_attempt(p_user_id)` counts and records a try in one step, under one lock, so tries
     sent at the same moment cannot all pass. It answers `ok`, `user` (this user had 5 in the last
     hour) or `all` (everyone together had 30 in the last hour), and deletes rows older than a day.
     SECURITY DEFINER with `search_path` pinned. Only `service_role` can execute it.
   - The limit of 30 for everyone is new and is the owner's to change: it protects Trippy's
     address at Apple from many accounts trying one Apple ID, and it also means that 30 tries by
     anyone stop new connections for everyone for up to an hour. The two numbers are constants at
     the top of the function and in `_shared/icloud-plan.mjs` (the text test holds them equal).
6. **`delete_my_account()`** is replaced. It is the function of 023 with five more deletes
   (`icloud_events`, `icloud_credentials`, `icloud_connections`, `icloud_attempts`,
   `calendar_feeds`), each marked `-- 029`. Nothing else in it changed. The text test compares it
   with 023 line for line.
7. **pgcrypto.** `create extension if not exists pgcrypto with schema extensions`. On Supabase it
   is already there (share links have used it since 009), so this does nothing. The two link
   functions name `extensions` first in their pinned `search_path` to find `gen_random_bytes`.

Applying the file creates empty tables and replaces one function. It reads and changes no existing
row and starts no scheduled job. It is safe to run more than once.

## Apply order

The app works before any of this: the Calendar section of Settings says it is not available yet.
Do the steps in this order, so that no function ever runs without its tables or its key.

1. **Apply the migration.** In the SQL editor, logged in as postgres, run the whole of
   `029_calendar.sql`.
2. **Set the key that encrypts the iCloud passwords.** It is 32 random bytes as base64. This
   command makes it and stores it in one go, so it is never shown on screen or written to a file:

   ```bash
   REF=hrbhwnscjeokaovoivmn
   npx supabase secrets set ICLOUD_KEY="$(openssl rand -base64 32)" --project-ref $REF
   ```

   Set it once. A new value makes every stored password unreadable: each connected user would
   have to connect again. Do not copy it into the repo, a `.env` file or a chat.
   Optional: `APP_URL` is where the links in the events point. It defaults to
   `https://chuatzeyee.github.io/TrippyPWA/`, so leave it unset unless the app moves.
3. **Deploy the two functions.**

   ```bash
   # MUST have --no-verify-jwt: a calendar app sends no Supabase key. The token in the link is
   # the only credential, and the function checks it itself.
   npx supabase functions deploy trip-calendar   --no-verify-jwt --project-ref $REF
   # User-facing, JWT verification stays ON (plain deploy). Never add --no-verify-jwt here.
   npx supabase functions deploy icloud-calendar --project-ref $REF
   ```

   A plain `functions deploy` resets `verify_jwt` to true. Forgetting `--no-verify-jwt` on
   trip-calendar makes every calendar link answer 401, and calendar apps then show an error
   instead of the trips.
4. **Publish the web app** that has the Calendar section.

## How to check

After step 1, in the SQL editor:

```sql
-- Five tables, each with row level security on.
select relname, relrowsecurity from pg_class
where relnamespace = 'public'::regnamespace
  and relname in ('calendar_feeds', 'icloud_connections', 'icloud_credentials', 'icloud_events', 'icloud_attempts')
order by relname;

-- Exactly four policies: three on calendar_feeds, one on icloud_connections.
select tablename, policyname, cmd, roles from pg_policies
where schemaname = 'public' and tablename like any (array['calendar_feeds', 'icloud_%'])
order by tablename, cmd;

-- Rights of the API roles. Expect: calendar_feeds SELECT and DELETE for authenticated,
-- icloud_connections SELECT for authenticated, and no row at all for anon or for the
-- three other iCloud tables.
select table_name, grantee, privilege_type from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated')
  and (table_name = 'calendar_feeds' or table_name like 'icloud_%')
order by table_name, grantee, privilege_type;

-- The one column a user may change. Expect a single row: show_refs.
select column_name from information_schema.column_privileges
where table_schema = 'public' and table_name = 'calendar_feeds'
  and grantee = 'authenticated' and privilege_type = 'UPDATE';

-- The link functions: authenticated may execute, anon may not. Expect true, false, true, false.
select has_function_privilege('authenticated', 'public.calendar_feed_start()', 'execute'),
       has_function_privilege('anon', 'public.calendar_feed_start()', 'execute'),
       has_function_privilege('authenticated', 'public.calendar_feed_reset()', 'execute'),
       has_function_privilege('anon', 'public.calendar_feed_reset()', 'execute');

-- The counter of tries: the service role only. Expect true, false, false.
select has_function_privilege('service_role', 'public.icloud_attempt(uuid)', 'execute'),
       has_function_privilege('authenticated', 'public.icloud_attempt(uuid)', 'execute'),
       has_function_privilege('anon', 'public.icloud_attempt(uuid)', 'execute');

-- Where pgcrypto lives. Expect extensions (public also works).
select n.nspname from pg_extension e join pg_namespace n on n.oid = e.extnamespace
where e.extname = 'pgcrypto';

-- The account deletion knows the new tables. Expect true.
select pg_get_functiondef('public.delete_my_account()'::regprocedure) like '%calendar_feeds%';
```

After step 3, from any terminal (no key needed, and no real link is used):

```bash
# A link that does not exist: 200, Content-Type text/calendar, and a calendar with no event.
curl -i "https://$REF.supabase.co/functions/v1/trip-calendar/$(printf '0%.0s' $(seq 64)).ics"
```

- `401` means trip-calendar was deployed without `--no-verify-jwt`.
- `503` means the function cannot read `calendar_feeds`: the migration is not applied.
- HEAD answers as GET with no body. Any other method answers `405`.

Then in the app, signed in:

- Settings, Calendar, "Set up my calendar". A link appears. Open the https link in a browser: a
  file that starts with `BEGIN:VCALENDAR` and holds your upcoming trips. No booking reference is
  in it until "Show booking references" is on.
- "Reset link". The old link now gives an empty calendar, the new one gives the trips.
- "Turn off". The link gives an empty calendar.
- In the SQL editor, `select user_id, show_refs, created_at, last_fetched_at from
  public.calendar_feeds;` shows the row with `last_fetched_at` set. Leave `token` out of
  anything you paste elsewhere: it is the whole secret of the link.
- Connect iCloud Calendar with an app-specific password. `select user_id, status, pending,
  last_error from public.icloud_connections;` goes from `updating` to `connected`, and a calendar
  named Trippy appears in the Calendar app.
- Function logs (Dashboard, Edge Functions) must never show a token, a link, an Apple ID or a
  password. trip-calendar logs only short names with a code, such as `trip-calendar: link read
  42P01`. The platform's own request log does list the paths that were called, links included.
  Only the project owner can read it.

## Behaviour to know about

- **A removed link answers 200 with an empty calendar,** not an error. That empties the calendar
  on the phone and stops the calendar app from retrying.
- **A database failure answers 503** with `Retry-After: 600`. Calendar apps keep what they have.
- **How fresh the calendar is** is decided by the calendar app. The file asks for an hour. Apple
  follows its own setting, and Google Calendar updates about once a day.
- **Connecting is limited** to 5 tries an hour for a user and 30 an hour for everyone. Past
  either, connect answers `429 limit`. If the tries cannot be counted (the migration is not
  applied), connect answers `503 unavailable` and asks Apple nothing.
- **Only a missing `ICLOUD_KEY` or a count that failed answers 503.** A busy Apple answers
  `502 apple_busy`, a database failure `500 failed`. The app shows "not available yet" for 503 only.
- **A run belongs to the connection it was started for.** Connecting again or disconnecting ends
  a run that is still going: it sends nothing more, makes no calendar and writes nothing on the
  row. Disconnect deletes the connection first and removes the calendar at Apple after.
- **A calendar deleted on the phone comes back.** A run with nothing to send asks Apple once a
  day (UTC) whether the calendar is still there, and makes it again when it is gone. On the same
  day, with nothing changed, a run asks Apple nothing. This one request a day goes beyond the
  first design ("no request when nothing changed") and is the owner's to keep or drop
  (`run.mjs`, the `idle` branch of `attempt`). It rests on iCloud answering 404 for a calendar
  that was deleted, which was not tried against Apple.
- **A run may take up to about 115 seconds** after the reply (100 seconds of work and one request
  of up to 15). It relies on `EdgeRuntime.waitUntil` keeping the worker alive that long, which
  was not tried on Supabase: check the project's wall-clock limit for background work before
  launch. A run that is cut short leaves the row at `updating` for three minutes, then the next
  call starts another. A run that ended on its time leaves `pending` above zero and carries on
  only at the next call from the app.
- **Deleting an account** deletes the link and the stored iCloud password. It does not remove the
  Trippy calendar from iCloud (the database cannot reach Apple) and it does not cancel the
  app-specific password at Apple. To remove the calendar, disconnect with "remove the calendar"
  before deleting the account.

## Rollback

- **Functions first:** `npx supabase functions delete trip-calendar --project-ref $REF` and the
  same for `icloud-calendar`. Calendar apps then get an error for the link and keep the events
  they already have.
- **Migration:** run the commented ROLLBACK block at the end of `029_calendar.sql` as postgres. It
  first puts back the `delete_my_account()` of 023 (run section 4 of
  `023_account_deletion_share_expiry_log_retention.sql` again), then drops `icloud_attempt()`, the four
  iCloud tables, the two link functions and `calendar_feeds`, and ends with `notify pgrst, 'reload schema'`. Do it
  in that order: the 029 version of `delete_my_account()` fails once the tables are gone.
  Every link and every stored password is deleted with the tables. They do not come back when 029
  is applied again: users set up their calendar again.
- **Secret:** `npx supabase secrets unset ICLOUD_KEY --project-ref $REF`.
- **Web app:** no change needed. Without the tables the Calendar section says it is not available
  yet.
- Calendars already written to iCloud stay there until their owners delete them in the Calendar
  app. App-specific passwords stay valid at Apple until their owners remove them at
  account.apple.com.
