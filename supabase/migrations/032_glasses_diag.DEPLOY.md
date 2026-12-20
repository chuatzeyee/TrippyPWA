# Diagnostics from the glasses (032): deploy notes

Nothing below has been applied or deployed. The migration file is
`supabase/migrations/032_glasses_diag.sql` (the migrations folder is gitignored: commit its three
files with `git add -f`). The SQL was checked by its text test (`032_glasses_diag.test.mjs`) and
run on a throwaway local `postgres:15` with no network (applied twice; the row limit, the size
limit, the sweep of old rows and the grants each seen to hold). `glasses_diag_put()` follows
`route_ask()` of migration 030 in its lock, its clock and its grants. It has not been run against
the live project.

## What this is for

A beta tester in Shanghai sees "No position" on the glasses. Plugin 1.1.8 has a Diagnostics
switch, off until the wearer turns it on. With it on, the plugin sends batches of events to the
new `trip-diag` function, which stores them here to be read in the SQL editor.

An event says what happened and the shape of what the Even app handed over: which keys, which
types, in range or not, how old, how long the call took, the name of an error. **It never holds
a coordinate, a stop or station name, trip content or the link token.** What keeps that true is
the sanitiser of the plugin (`g2/src/diag.js`: a text the Even app wrote keeps the words of a
fixed list and nothing else). `supabase/functions/_shared/diag-request.mjs` is a net behind it,
not a second proof: it refuses with 400 any body whose `env` or event data has a key named `lat`,
`lng`, `lon`, `latitude`, `longitude`, `coord`, `coords`, `position`, `token` or `t` (any case),
an object or a list as a value, a number with a fraction, or a text with a decimal of three
places or more. It cannot know a place name. The function logs a short name and a code only.

A batch is unauthenticated input: the only credential is the calendar link, which calendar apps
and anyone the link was shared with also hold. Read the rows as such, and never paste a stored
value into SQL or a shell. If batches look forged, `calendar_feed_reset` gives the account a new
link.

## What migration 032 changes

1. **`glasses_diag`** (new, empty). One row per batch: `id`, `created_at`, `user_id`, `ver`,
   `sid` (one launch of the plugin), `seq` (the batch number of that launch), `env` and `events`
   (jsonb). No policies; `anon` and `authenticated` have no rights on it. The rows of a deleted
   account go with it (`on delete cascade`), so `delete_my_account()` is not touched.
2. **`glasses_diag_put(p_user, p_ver, p_sid, p_seq, p_env, p_events)`** stores a batch under one
   lock and answers `true`. It answers `false` and stores nothing when the account has 300 rows
   or 2 MB in the last 24 hours or everyone together has 3000 rows or 10 MB. It deletes rows
   older than 14 days on every call, 500 at a time. So the table holds 140 MB at the very most.
   SECURITY DEFINER with `search_path` pinned. Only `service_role` can execute it.
   - The five numbers are constants at the top of the function and in `DIAG_LIMITS` of
     `supabase/functions/_shared/diag-request.mjs` (the text test holds them equal).

Applying the file creates one empty table, two indexes and one function. It reads and changes no
existing row, changes no existing object and starts no scheduled job. It is safe to run more
than once.

## Apply order

Until both steps are done the plugin's batches are answered "setup" (or 404 before the function
is there) and nothing is stored; the plugin drops them and everything else works as before.

1. **Apply the migration.** In the SQL editor, logged in as postgres, run the whole of
   `032_glasses_diag.sql`. Then check:

   ```sql
   select public.glasses_diag_put(null, '1', 'x', 0, '{}', '[]');   -- fails: Every part of a batch is required
   select has_function_privilege('anon', 'public.glasses_diag_put(uuid, text, text, integer, jsonb, jsonb)', 'execute');           -- f
   select has_function_privilege('authenticated', 'public.glasses_diag_put(uuid, text, text, integer, jsonb, jsonb)', 'execute');  -- f
   select has_table_privilege('anon', 'public.glasses_diag', 'select');           -- f
   select has_table_privilege('authenticated', 'public.glasses_diag', 'select');  -- f
   select count(*) from public.glasses_diag;                                      -- 0
   ```

2. **Deploy the function.** `--no-verify-jwt` is required: the plugin holds no Supabase key and
   no session, the calendar link token in the POST body is the only credential. No new secret.

   ```sh
   cd /home/dmgadmin/travel/dev
   supabase functions deploy trip-diag --no-verify-jwt
   ```

   `trip-route` and `trip-calendar` need no redeploy: none of their files changed.

3. **Check it**, with your own link token read from a file so it stays out of the history:

   ```sh
   U=https://<project>.supabase.co/functions/v1/trip-diag
   T=$(cat /path/outside/the/repo/token.txt)
   curl -si -X OPTIONS "$U" | head -1                                  # 204
   curl -s "$U" -d '{"v":1,"t":"'"$T"'","ver":"1.1.8","sid":"deploycheck1","seq":0,"env":{"from":"curl"},"events":[{"at":0,"k":"deploy.check","d":{"ok":true}}]}'
   #   {"v":1,"ok":true}
   curl -s "$U" -d '{"v":1,"t":"'"$(printf 'ab%.0s' $(seq 32))"'","ver":"1.1.8","sid":"deploycheck1","seq":0,"env":{},"events":[{"at":0,"k":"deploy.check","d":{}}]}'
   #   {"v":1,"linked":false}
   curl -s -o /dev/null -w '%{http_code}\n' "$U" -d '{"v":1,"t":"'"$T"'","ver":"1.1.8","sid":"deploycheck1","seq":1,"env":{},"events":[{"at":0,"k":"deploy.check","d":{"lat":1}}]}'
   #   400
   curl -s -o /dev/null -w '%{http_code}\n' "$U"                       # 405
   ```

   Then `select ver, sid, seq, env, events from public.glasses_diag;` must show the one row of
   the first request, and the function log in the dashboard must show no token and no body.
   Remove the row: `delete from public.glasses_diag where sid = 'deploycheck1';`

4. **Upload plugin 1.1.8** only after steps 1 to 3.

## Reading what comes back

In the SQL editor (the table is closed to every API role):

```sql
-- the launches of the last two days, newest first
select user_id, ver, sid, min(created_at) as first_batch, max(created_at) as last_batch, count(*) as batches
from public.glasses_diag
where created_at > now() - interval '2 days'
group by user_id, ver, sid
order by last_batch desc;

-- every event of one launch, in order
select d.created_at, d.seq, e.value ->> 'k' as kind, (e.value ->> 'at')::bigint as at_ms, e.value -> 'd' as data
from public.glasses_diag d, jsonb_array_elements(d.events) with ordinality as e(value, n)
where d.sid = '<sid>'
order by d.seq, e.n;

-- the facts of the phone page of that launch
select env from public.glasses_diag where sid = '<sid>' order by seq limit 1;
```

The kinds of events and the keys of `env` are the plugin's; they are listed in `g2/LOCATION.md`,
with how to tell the causes apart ("Reading the rows, and what they cannot tell"). In short:
`probe.raw` with `type` `null` is a host that answers nothing, with `keys` an answer the SDK threw
away, with `type` `undefined` a WebView without the Even app's handler; `ms` near 0 against `ms`
near `timeoutMs` tells a host that did not try from one that found nothing; `locate` with
`probing` true was asked while Diagnostics itself was asking.

## If something is wrong

- Every batch answers `"reason":"setup"`: migration 032 is not applied (log `trip-diag: put
  PGRST202`) or the database settings are missing (log `trip-diag: not configured`).
- `"reason":"service"`: a fault of the database; the log line holds its code (`trip-diag: put
  <code>` or `trip-diag: link read <code>`).
- `"reason":"busy"`: a limit was reached (no log line). Count the rows of the account in the
  last 24 hours, and their size: `select count(*), sum(pg_column_size(env) + pg_column_size(events))
  from public.glasses_diag where user_id = '<id>' and created_at > now() - interval '24 hours';`
- 400 from a real plugin: its body is not the contract. Most likely a key named like a
  coordinate, a number with a fraction or a text with a long decimal (the net doing its work);
  fix the plugin's sanitiser, never loosen `diag-request.mjs`.
- To stop the collection at once: `supabase functions delete trip-diag`. The plugin gets 404,
  sends nothing more in that launch (one POST at each later launch) and works as before.

## When the fault is found

Delete what was collected and, if the switch is taken out of the plugin, take the server side
down too:

```sql
delete from public.glasses_diag;
```

## Rollback

Take the function down (`supabase functions delete trip-diag`), then run the two `drop` lines at
the end of `032_glasses_diag.sql`. Every stored batch goes with the table.
