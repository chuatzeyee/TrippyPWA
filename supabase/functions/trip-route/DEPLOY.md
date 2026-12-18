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


## Public transport from where the wearer is (body version 3)

A body of `"v": 3` is one thing, and anything else of that version gets 400:

`{ "v": 3, "t", "from": { "lat", "lng" }, "to": { "lat", "lng" }, "mode": "transit" }`

The answer is `{"v":1,"linked":true,"ok":true,"transit":{ "source", "minutes", "leave", "arrive",
"wait", "steps": [...] }}`: walks, rides and changes in order, 8 steps at most
(`_shared/route-transit.mjs` holds the shape). The refusals are the ones of every ask: `far`
(more than 300 km in a straight line), `none`, `busy`, `setup`, `service`, and the unlinked answer.
Bodies of `"v": 1` and `"v": 2` are answered as before; a plugin that asks `"v": 3` of the
function as deployed today gets 400.

- Reason with no journey: that of the last source asked. `none` only when that source answered
  200 and had no journey; a Transitous that is over its limit, down or late reads `busy` or
  `service`, also where Google answered that it has no timetable.
- `minutes` of a ride: the span of its two clocks, `leaves` to `arrives`, each cut to its whole
  minute (15:21:40 to 15:39:10 is 18; two times in one minute are 0). The glasses show the same.
- `toward` of a ride: the name of the last stop of the run, whole. A headsign is read only when
  the source names no last stop, or names it without a Latin letter where the headsign has one;
  of a headsign that names both ends the last part, without a kind of service in brackets.
- `lineName` of a ride with no `line`: the long name, or the short name that was too long to be
  a code. Never the number of a trip.

Two sources, asked in turn inside the 8 s of the function:

1. Google Routes (`computeRoutes`, `travelMode` TRANSIT, 3 s at most), when `GOOGLE_ROUTES_KEY`
   is set. It answered Singapore and Lisbon on 17 December 2026 and the body `{}` for Sapporo,
   Tokyo and Shanghai.
2. Transitous (`https://api.transitous.org/api/v5/plan`, no key, 5 s at most), when Google has
   no journey, no key, refuses the key, is over its quota, fails or is late. It answered Sapporo,
   Tokyo, Singapore and Lisbon, and nothing for Shanghai.
3. Where the signs are not in Latin script (seven time zones, `LOCAL_TAGS` in
   `_shared/route-transit-motis.mjs`) one more ask to Transitous in the language of the place
   gives the name on the signs of each stop. It is left out when under 1.5 s remain; the answer
   then has the Latin names alone.

One count of `route_ask()` for such an ask, whichever sources are asked. No migration.

Settings: `GOOGLE_ROUTES_KEY` (new, optional) and `TRANSITOUS_OFF` (new, optional: `1` stops
every request to Transitous, for the day its operators ask for fewer). With no key and
Transitous off the answer is `setup`, before the count. `GEOAPIFY_KEY` is not needed for
version 3.

Ship order (only the owner can do these):

1. In the Google Cloud console: enable the Routes API for the project of the key, restrict the
   key to the Routes API, and set a daily cap on `ComputeRoutes` requests under Quotas. The
   function's own limit is 2500 asks a day for everyone, which is more than a free allowance
   may hold in a month; at the cap Google answers 429 and Transitous is asked instead, so the
   cap costs nothing but the Google answers. Check which SKU a transit request is billed as.
2. `supabase secrets set --env-file <file holding the line GOOGLE_ROUTES_KEY=<key>>` (the key is
   in `~/google-routes-key.txt`; keep it out of the shell history and out of the repo).
3. `cd /home/dmgadmin/travel/dev && supabase functions deploy trip-route --no-verify-jwt`
4. The PWA with the privacy pages (two new recipients of the two positions of an ask: Google,
   and Transitous, a community service), then the plugin.

What passes through: the position of the phone and of the stop, once per ask, to Google in the
body of the request and to Transitous in its address, with the name of the app and a contact
address as `User-Agent` (their usage policy asks for it). Neither is stored or logged here. The
log holds the source, a status, a count and the milliseconds, for example
`trip-route: transit google 200 0 steps 310 ms`, `trip-route: transit transitous 200 5 steps 1800 ms`,
`trip-route: transit names 200 5 stops 700 ms`. A status in place of 200 on the Google line is
the thing to look for after the deploy: 403 is a key that is refused or an API not enabled.

Read from live answers of 17 December 2026 (the fixtures of `_shared/fixtures/transit`):

- Google: a ride names its line, vehicle, headsign, both stops, the count of stops, both times
  and their time zone. No stop between, so `before` is `""`; one name for a stop, so `local` is
  `""`; no station code.
- Transitous: `language=en` gives Latin names (`ODORI`, written `Odori` here), `language=ja`
  the names on the signs, and no language a mix. A stop carries its code where the timetable
  has one (`DT32`, `G16`). The Sapporo subway comes with the number of the trip in place of the
  line, so `_shared/route-transit-lines.mjs` names the line from the two ends of the run.
- Transitous finds nothing for Sapporo Station to the zoo with its own 15 minutes on foot at
  either end; the request says 30.

Not proven without a live call, to check once after the deploy with public places only (each is
one ask against the account that asks):

- That Google accepts the request as the function sends it from Deno (the same body and field
  mask as the probe, which was sent from another program), and how long it takes.
- That Transitous accepts the `User-Agent` of the app and answers inside 5 s from where the
  function runs. The probes took 0.7 to 1.8 s from elsewhere.
- What Google answers for a metro ride in Singapore (the three live answers were buses and a
  tram): whether `nameShort` is a code of 6 characters or fewer. A longer one is written as the
  line name with no code.
- The names on the signs in Korean, Chinese and Thai: only Japanese was seen.
- A journey past midnight, and one in a place with summer time (the clocks are worked out from
  the time zone the source names, by the runtime).

Probe: a station to an airport in Singapore (expect `"source":"google"`), a main station to a
park in Sapporo (expect `"source":"transitous"`, lines `N`, `T` or `H`, and `local` filled).


## The metro of Shanghai and Suzhou, planned in the function (source "metro")

Neither Google nor Transitous has a journey in mainland China. When both have none, and both
points of the ask lie inside the area of a timetable file, the function plans a metro journey
itself (`_shared/route-transit-metro.mjs`) and answers it with `"source": "metro"`. The body of
the ask and the shape of the answer are those of version 3, unchanged. When the metro has no
journey either, the reason is still that of the last of the two sources asked. One count of
`route_ask()`, as before. No new secret, no migration, no new setting.

The file is `cn-metro.json` in the private Storage bucket `transit-data`. It is not in the
repo (the repo is public, the data stays private) and the function works without it: the
answer is then what the two sources said, and the log says `trip-route: metro file 404` (or
`400`, as Storage words a missing object) once every ten minutes at most.

Build the file (about 470 KB from the two feeds of 18 December 2026; no network):

    cd /home/dmgadmin/travel/dev
    node scripts/build-cn-metro.mjs /tmp/cn-metro/cn-metro.json <sh.gtfs.zip> <su.gtfs.zip>
    node scripts/check-cn-metro.mjs /tmp/cn-metro/cn-metro.json

The feeds are the GTFS of the two metros as `TheGreatRambler/china_gtfs` makes them; the
monthly job `.github/workflows/metro-refresh.yml` makes them afresh, builds, checks and uploads,
so nothing has to be kept by hand. The copies this file was first built from lie in
`/tmp/cn-trial/motis/` of the development machine, which does not last: keep them somewhere
private if the job is not used. The builder reads the name of a line from its route id, so a
feed needs no relabelling. It prints the size and the counts; `--date=YYYY-MM-DD` sets the
build date, which is otherwise the newest change time of the feeds. The check says whether the
file may replace the one in Storage.

The holidays: a feed lists its holidays and make-up working days only so far ahead, and the
builder warns when a list ended before the build date. On 18 December 2026 Shanghai's ran to
9 October 2027 and Suzhou's had ended on 10 October 2026, so a holiday in Suzhou is planned by
the plain weekday or weekend timetable until a newer feed has them.

Ship order (only the owner can do these):

1. In the Supabase dashboard, Storage: create the bucket `transit-data` with Public OFF and no
   policy. The function reads it with the service role, which needs none; nobody else can.
2. Upload `/tmp/cn-metro/cn-metro.json` into the bucket under exactly that name.
3. `cd /home/dmgadmin/travel/dev && supabase functions deploy trip-route --no-verify-jwt`
   (`--no-verify-jwt` as ever: the plugin holds no Supabase key and no session).
4. The plugin must know the source `metro` (`TRANSIT_SOURCES` in `js/lib/hud-transit.js`):
   one that does not (the published 1.1.4 and older) refuses the answer and shows the journey
   as failed, where it showed none before. So have the plugin that knows it out before step 2,
   or accept that for wearers of an older one in the two cities. Without the file in the bucket
   nothing changes.

A new timetable: build, upload over the old file, and deploy again (or wait: an instance keeps
the file in memory for as long as it lives, and a new instance reads the new one).

How it loads: the first ask near the two cities that reaches the metro step downloads the
file (2 s at most and no longer than the ask has left, 4 MB at most) and the instance keeps
it. An ask that Google or Transitous answers never loads it, nor does one outside the box
`METRO.reach` of the planner. A download that fails, is too long, is no file of version 1 or
takes longer than the wait is not tried again for ten minutes.

What it plans: the earliest arrival leaving now over the exact timetable of the service day
(and the trains of the day before that run past midnight), 30 minutes on foot at most to and
from a station (1.3 times the straight line at 75 m a minute), 2 minutes from the street to
the platform before the first train, 4 minutes for a change in a station, 8 for the changes that leave the station (Shanghai Railway Station; Longyang Road and
the airport for the Maglev; the two airports for the Airport Link Line), a walk plus 4 minutes
between two stops no more than 500 m apart (Huaqiao, between the two cities), five rides at
most, one ride more only to be there 3 minutes sooner, and no train waited for longer than two
hours. No journey where walking the whole way is no slower, and none when Google and
Transitous used all 8 s between them. The metro alone: no bus, and no railway between the two cities, so Shanghai to
Suzhou reads three hours by Line 11.

What passes through: nothing new leaves the function. The two positions are compared with the
file in memory. The log holds `trip-route: transit metro 5 steps 12 ms` (a count and the
milliseconds), `trip-route: transit metro error` when the planning threw, and, for a load that
fails, `trip-route: metro file` with a status of Storage or one of `late`, `long`, `parse`,
`shape`, `error`, `not configured`.

Not checked here: `index.ts` as a whole by `deno check` (no Deno on the development machine;
the loader alone passed `tsc --strict`). Run it before the deploy.

Not proven without a live call, to check once after the deploy with public places only: that
the download works from the function with the service role and how long it takes on a cold
start (the plan itself took 50 ms at most on the 14 trial journeys); and the status Storage
gives for a missing file. Probe: People's Square to Lujiazui in Shanghai (expect
`"source":"metro"`, line `2`, `local` filled).
