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

## Where a planned ride begins, and driving routes (plugin 0.9.0)

A body of `"v": 2` is one of two, and anything between them gets 400:

- `{ "v": 2, "t", "find": { "name", "mode" }, "near": { "lat", "lng" } }`: where a planned way
  starts (a station, a stop, a named pick-up), looked for with Places within 3 km of `near`. The
  plugin sends the place of the plan before the stop as `near`, and the position of the phone only
  when the plan has none. The answer is `{"v":1,"linked":true,"ok":true,"to":{"lat","lng","name"}}`
  or `unfound`. One count of `route_ask()`; one Places credit, two when the named ask finds nothing.
- `{ "v": 2, "t", "from", "to", "mode": "walk" | "drive" }`: a route by that way. A drive is asked
  with `mode=drive` and no `avoid`, may be 300 km in a straight line and 500 km by road (one
  credit up to 500 km), and a roundabout step carries `"exit"`. One count.

Bodies of `"v": 1` (`to`, or `board`) are answered as before, so plugins up to 0.8.0 keep working.
Plugin 0.9.0 against the function as deployed for 0.8.0 gets 400 for `"v": 2` and shows the facts
of the way with `Failed`; nothing else breaks. No new secret, no migration.

Ship order: `supabase functions deploy trip-route --no-verify-jwt` first, then the PWA (the
privacy pages reword the Geoapify row), then upload plugin 0.9.0.

Read from the service's reference on 15 December 2026, not from a live answer:

- Routing modes include `drive`, `transit` and `approximated_transit`. A drive answers in the
  shape of a walk. No answer of a transit mode is documented (no line, stop or time), so none is
  asked for: Transit on the glasses shows facts.
- Credits: one per pair of waypoints, plus one for every completed 500 km, plus one for each
  `avoid`. The walking request has carried `avoid=ferries` since 0.5.0, so by the reference a
  walk costs two credits, not one: 2500 asks a day could pass the 3000 free credits. Check the
  credit count in the Geoapify dashboard after a few walks; if it is two, either drop the
  `avoid` in `geoapifyUrl` (a walk over a ferry then reads `No route`, as a drive does) or lower
  `allDay` in `route_ask()`.

Probe once after the deploy, with famous public places only: a find of a main station from a
square near it (A6, A7 above), a find for mode `taxi` (A8: whether `accommodation`, `airport`,
`service.taxi` and `public_transport` are accepted together; a 400 shows as `Failed`), and a
drive through a roundabout (whether `instruction.roundabout_exit` is there).
