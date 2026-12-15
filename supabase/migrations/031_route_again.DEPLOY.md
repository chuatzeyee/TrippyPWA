# Route limits and the Busy page (031): deploy notes

Nothing below has been applied or deployed. The migration file is
`supabase/migrations/031_route_again.sql` (the migrations folder is gitignored: commit its three
files with `git add -f`). The SQL was checked by eye and by its text test
(`031_route_again.test.mjs`). It has not been run against any Postgres.

## What migration 031 changes

1. **`route_ask(p_user_id)`** is replaced with one number changed: one account may ask 30 times
   in an hour (it was 20). 60 a day for one account and 2500 a day for everyone stay. The reason:
   a travelling day of a real plan of 77 stops needs at most 6 asks in an hour and 25 in a day,
   and looking through every way of a busy day ahead in one sitting needs about 25. The Busy the
   owner saw on 15 December 2026 came from test requests through the owner's link, not from use.
2. **`route_again(p_user_id)`** (new, read only) answers which limit an account is at and in how
   many seconds an ask is let through again: `hour:840`, `day:7200`, `all:3600`, or `none`.
   SECURITY DEFINER with `search_path` pinned, `service_role` alone can execute it. It writes
   nothing.

The three numbers are constants at the top of both functions and in
`supabase/functions/_shared/route-request.mjs` (the text test holds all three places equal).

## Apply order

1. **Apply the migration.** In the SQL editor, logged in as postgres, run the whole of
   `031_route_again.sql`. The trip-route function deployed before it keeps working at once: it
   calls `route_ask()` alone. Then check:

   ```sql
   select public.route_again(null);                     -- fails: A user id is required
   select has_function_privilege('anon', 'public.route_again(uuid)', 'execute');           -- f
   select has_function_privilege('authenticated', 'public.route_again(uuid)', 'execute');  -- f
   select public.route_again('00000000-0000-0000-0000-000000000000');                      -- none
   ```

2. **Deploy trip-route** (the 0.10.0 code), with `--no-verify-jwt` as always:

   ```sh
   cd /home/dmgadmin/travel/dev
   supabase functions deploy trip-route --no-verify-jwt
   ```

3. **Check Busy once**, if wanted, without waiting for the limit: nothing to do. The page is
   covered by tests (`g2/src/app-ways.test.js`, `route-limit.test.mjs`); a live Busy needs 30
   asks in an hour.

If step 2 is done before step 1 nothing breaks: `route_again()` is missing, the function logs
`again` with the code and answers Busy without `again`, and the glasses show the word alone.

## Rollback

`drop function if exists public.route_again(uuid);` and run section 1 of `030_route_asks.sql`
again. The glasses then show Busy without Limit and Again.
