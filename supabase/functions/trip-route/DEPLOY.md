# trip-route: deploy note

Walking routes for the Trippy plugin on Even Realities glasses. Nothing here is deployed yet.
The full steps, checks and rollback are in `supabase/migrations/030_route_asks.DEPLOY.md`.

In short, in this order (only the owner can do these):

1. Create a free Geoapify account and API key at https://myprojects.geoapify.com.
2. Apply `supabase/migrations/030_route_asks.sql` in the Supabase SQL editor (and `031_route_again.sql`
   for plugin 0.10.0, see the last section).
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

Settled by live answers of the deployed function on 15 December 2026 (see the next section); a
drive through a roundabout (whether `instruction.roundabout_exit` is there) is still unseen.

## Held to the plan: finds that answer, limits that say so (plugin 0.10.0)

What the live service showed on 15 December 2026 (98 requests with public places; the answers
are the fixtures of `_shared/route-board-live.test.mjs`):

- A6: `name=` filters on the local name of a place. A romanised name of a place in Japan finds
  nothing by it; the second ask, without `name=`, reads the 20 nearest and the function's own
  match chooses. Narrow categories answer in about 1.3 s.
- A7: `lang=en` gives romanised names where the map holds them, macrons included.
- A8: the ride search (`airport,public_transport` by name) and any search by name over the whole
  of `public_transport` never answered inside 8 s. Every taxi Start page read `Failed`.
- Routes: 23 of 23 answered in 0.4 to 1.3 s, walks and drives.

What 0.10.0 changes in the function:

- A ride (`taxi`, `grab`, `car` and the like) and a name that names no place answer `unfound` at
  once, before the count: no request, no credit, nothing against the account. The plugin of
  0.10.0 never asks for one; a plugin of 0.9.x gets `Not found` in place of `Failed` after 8 s.
- A mode that says nothing (the name of a line) searches rail, bus and tram without `name=`, or
  rail alone when the name says station. The whole of `public_transport` is never searched.
- A bus or a tram from a name that says station is looked for among bus or tram stops and
  stations in one request (one credit); a stop of the name goes before the station.
- The match folds macrons, joined and parted names, `Ekimae`, exits, platforms, a line in
  brackets and one letter too many on a long name. A letter changed is still another name.
- A find takes 7 s at most (3 s by name, 4 s without), inside the 12 s the plugin waits.
- `Busy` carries `"again"` (seconds) and `"limit"` (`hour`, `day`, `all`) when `route_again()` of
  migration 031 is there; without it the answer is the plain `Busy` of before.
- One account may ask 30 times an hour (20 before); 60 a day and 2500 a day for all stay.

Ship order:

1. Apply `supabase/migrations/031_route_again.sql` in the SQL editor (notes and checks:
   `031_route_again.DEPLOY.md`). The function deployed now keeps working with it.
2. `cd /home/dmgadmin/travel/dev && supabase functions deploy trip-route --no-verify-jwt`
3. `supabase functions deploy fill-transport` (JWT verification stays ON: no flag), see
   `supabase/functions/fill-transport/DEPLOY.md`.
4. The PWA, then upload plugin 0.10.0. `trip-calendar` needs no redeploy.

No new secret. Plugin 0.10.0 against the function of 0.9.1 works: rides and line names are
handled on the glasses; only the better name match and the Busy facts wait for step 2.

Probe once after the deploy, with public places only (each is one ask): a station by a name the
map writes with a macron and the plan without; a bus from a main station; a station by `train`
from a square near it. Each should answer in under 3 s.

