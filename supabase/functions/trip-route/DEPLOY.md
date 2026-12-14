# trip-route: deploy note

Walking routes for the Trippy plugin on Even Realities glasses. Nothing here is deployed yet.
The full steps, checks and rollback are in `supabase/migrations/030_route_asks.DEPLOY.md`.

In short, in this order (only the owner can do these):

1. Create a free Geoapify account and API key at https://myprojects.geoapify.com.
2. Apply `supabase/migrations/030_route_asks.sql` in the Supabase SQL editor.
3. `supabase secrets set --env-file <file holding the line GEOAPIFY_KEY=<key>>` (keep the key out of the
   shell history and out of the repo).
4. `cd /home/dmgadmin/travel/dev && supabase functions deploy trip-route --no-verify-jwt`

`--no-verify-jwt` is required: the plugin holds no Supabase key or session. The calendar link
token in the POST body is the only credential. `trip-calendar` needs no redeploy.

Until steps 1 to 4 are done every ask answers `{"v":1,"linked":true,"ok":false,"reason":"setup"}`
and the glasses say "Not set up".

Settings read: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (both set by Supabase) and
`GEOAPIFY_KEY`.

What passes through: the position of the phone and of the stop, once per ask, on to Geoapify.
Neither is stored or logged. The log holds a short name and a status or code, for example
`trip-route: upstream 429`. The only thing written is one row of `route_asks` per ask: an account
id and a time.
