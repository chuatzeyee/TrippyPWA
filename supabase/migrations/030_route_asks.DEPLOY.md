# Walking routes for the glasses (030): deploy notes

Nothing below has been applied or deployed. The migration file is
`supabase/migrations/030_route_asks.sql` (the migrations folder is gitignored: copy it over by
hand if you deploy from another checkout, and commit its three files with `git add -f`). The SQL
was checked by eye and by its text test (`030_route_asks.test.mjs`). It follows `icloud_attempt()`
of migration 029 line for line, with other names and limits and a foreign key. It has not been
run against any Postgres.

## What migration 030 changes

1. **`route_asks`** (new, empty). One row per walking route request: `user_id` and `asked_at`.
   No position, no stop, no trip. No policies; `anon` and `authenticated` have no rights on it.
   The rows of a deleted account go with it (`on delete cascade`), so `delete_my_account()` is
   not touched.
2. **`route_ask(p_user_id)`** counts and records a request in one step, under one lock. It
   answers `ok`, `user` (this account had 20 in the last hour or 60 in the last day) or `all` (everyone together had
   2500 in the last day), and deletes rows older than a day. SECURITY DEFINER with `search_path`
   pinned. Only `service_role` can execute it.
   - The three numbers are the owner's to change. They are constants at the top of the function
     and in `supabase/functions/_shared/route-request.mjs` (the text test holds them equal).
     2500 a day keeps the app under the 3000 a day of the Geoapify free plan, and 60 a day for
     one account keeps a handful of accounts from using up the day of everyone.

Applying the file creates one empty table, two indexes and one function. It reads and changes no
existing row and starts no scheduled job. It is safe to run more than once.

## Apply order

Until every step is done the Route page of the glasses says "Not set up" and nothing else in
Trippy changes. Do the steps in this order, so the function never runs without its limit or key.

1. **Make the Geoapify key.** Create a free account at https://myprojects.geoapify.com (no
   card), create a project, copy its API key. Before publishing, ask Geoapify support whether the
   free plan allows a public app that relays walking routes through its own server, and whether a
   credit on the phone page, in the store listing and inside the map picture is enough.
2. **Apply the migration.** In the SQL editor, logged in as postgres, run the whole of
   `030_route_asks.sql`. Then check:

   ```sql
   select public.route_ask(null);                       -- fails: A user id is required
   select has_function_privilege('anon', 'public.route_ask(uuid)', 'execute');           -- f
   select has_function_privilege('authenticated', 'public.route_ask(uuid)', 'execute');  -- f
   select has_table_privilege('authenticated', 'public.route_asks', 'select');           -- f
   select count(*) from public.route_asks;              -- 0
   ```

3. **Set the secret** without the key in the shell history. Put one line `GEOAPIFY_KEY=<key>` in
   a file outside the repo, then:

   ```sh
   cd /home/dmgadmin/travel/dev
   supabase secrets set --env-file /path/outside/the/repo/geoapify.env
   ```

   Keep the file until step 6 is done; it is deleted there.

4. **Deploy the function.** `--no-verify-jwt` is required: the plugin holds no Supabase key, the
   calendar link token in the POST body is the only credential.

   ```sh
   cd /home/dmgadmin/travel/dev
   supabase functions deploy trip-route --no-verify-jwt
   ```

   `trip-calendar` needs no redeploy: none of its files changed.

5. **Check it**, with your own link token read from a file so it stays out of the history, and
   two famous public places under 6 km apart (not your own position):

   ```sh
   U=https://<project>.supabase.co/functions/v1/trip-route
   T=$(cat /path/outside/the/repo/token.txt)
   curl -si -X OPTIONS "$U" | head -1                                  # 204
   curl -s "$U" -d '{"v":1,"t":"'"$T"'","from":{"lat":48.85837,"lng":2.29448},"to":{"lat":48.86061,"lng":2.33764}}'
   #   {"v":1,"linked":true,"ok":true,"route":{"metres":<number>,"seconds":<number>,"line":[<points>],"steps":[<steps>]}}
   curl -s "$U" -d '{"v":1,"t":"'"$(printf 'ab%.0s' $(seq 32))"'","from":{"lat":48.85837,"lng":2.29448},"to":{"lat":48.86061,"lng":2.33764}}'
   #   {"v":1,"linked":false}
   curl -s "$U" -d '{"v":1,"t":"'"$T"'","from":{"lat":48.85837,"lng":2.29448},"to":{"lat":48.94,"lng":2.36}}'
   #   {"v":1,"linked":true,"ok":false,"reason":"far"}
   curl -s -o /dev/null -w '%{http_code}\n' "$U"                       # 405
   ```

   Then read the function log in the dashboard: it must show no coordinate, no token and no
   address, only lines like `trip-route: upstream 429`. `select count(*) from public.route_asks;`
   must have grown by one (the "far" and "not linked" requests are not counted).

6. **Compare the first real answer with the fixtures.** The adapter
   (`supabase/functions/_shared/route-geoapify.mjs`) was written from Geoapify's reference, not
   from a live answer. Save one raw answer outside the repo, in a folder only you can read. The
   address goes to curl through a config file, so the key is in no command line and no process
   list (`printf` is part of the shell). The key file is deleted here, after its last use:

   ```sh
   umask 077
   mkdir -p ~/geoapify-check
   printf 'url = "https://api.geoapify.com/v1/routing?waypoints=48.85837,2.29448%%7C48.86061,2.33764&mode=walk&details=instruction_details&avoid=ferries&units=metric&lang=en&format=geojson&apiKey=%s"\n' "$(cut -d= -f2 /path/outside/the/repo/geoapify.env)" > ~/geoapify-check/curl.cfg
   curl -s -K ~/geoapify-check/curl.cfg -o ~/geoapify-check/first.json
   rm ~/geoapify-check/curl.cfg /path/outside/the/repo/geoapify.env
   ```

   and check the five assumptions listed at the head of that file: the line is in
   `features[0].geometry.coordinates[0]` as `[lon, lat]`; `properties.distance` is metres and
   `properties.time` seconds; steps carry `from_index` and `instruction.type` and
   `instruction.streets`; whether the last step is a `DestinationReached`; and, with two points
   on different islands, what "no route" looks like (expected: a 4xx).

## If something is wrong

- Glasses say "Not set up": the secret is missing or refused (log `no key` or `key refused 401`),
  migration 030 is not applied (log `limit PGRST202`), or the database settings are missing.
- Glasses say "Busy": a limit was reached (no log line) or Geoapify answered 429 (log
  `upstream 429`).
- To stop the feature at once: `supabase secrets unset GEOAPIFY_KEY`. Every ask then answers
  "setup" and nothing is sent to Geoapify.

## Rollback

Take the function down (`supabase functions delete trip-route`) or leave it to answer "setup",
then run the two `drop` lines at the end of `030_route_asks.sql`.
