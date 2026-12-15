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

## Boarding points by name (plugin 0.7.0)

A body may carry `"board": { "name", "mode" }` in place of `"to"`: the boarding point of a planned
transport option. The function then makes two requests to Geoapify with the same key: Places
(`https://api.geoapify.com/v2/places`, public transport categories, a circle of 1.5 km round the
phone, 20 places, one credit) and Routing to the place found. Each is counted by `route_ask()`, so
such an ask counts twice. No new secret and no migration. A name that matches no place well
answers `{"v":1,"linked":true,"ok":false,"reason":"unfound"}`. A body with `"to"` is answered as
before, so plugins up to 0.6.0 keep working.

Deploy `trip-route` first (`supabase functions deploy trip-route --no-verify-jwt`), then
`trip-calendar` (`--no-verify-jwt` too: version 2 of the glasses feed now carries
`transport_options`, `transport_duration` and `transport_cost` of each stop), then the PWA with
the privacy pages, then upload plugin 0.7.0. An older plugin ignores the new keys of the feed.

What passes through for such an ask: the position of the phone, and the name and mode of the
boarding point as the plan words them. Neither is stored or logged; the address of the Places
request holds the key and the position and is never logged (`trip-route: places 429` is all a
failure writes).

Probe once after the deploy, with a famous public stop near a famous public place (never a real
trip): A6, whether `name=` matches part of a name (if not, most asks read `unfound`: leave
`name=` out of `placesUrl` and let the function's own match choose among the 20 nearest); A7,
whether `lang=en` answers English names where OpenStreetMap holds the local script.
