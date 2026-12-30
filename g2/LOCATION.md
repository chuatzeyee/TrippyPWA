# Weather, Location and Directions on the glasses (0.4.0, Directions 0.5.0)

## Typical temperatures

Feed version 2 gives each day a seasonal estimate (low, high, condition) and `tempUnit: "F"` for a
traveller who chose Fahrenheit. The glasses show the range only, as text: `-9° to -3°`, or
`16°F to 27°F`. It is what the season usually brings, never a reading for the date.

| Where | What |
|---|---|
| Header of Home and of a day | the range after the day number, when it fits beside the pips, the sync mark and the clock; decided once for the whole trip, never cut |
| All days | a column between the date and the title, when any day has a range |
| Menu | a line under the date, by a thermometer (the word "Typical" on a page without pictures) |

A day without an estimate shows nothing. The Dashboard card is unchanged.

## Location, off until switched on

The fourth switch of the phone page. With it on, a stop that has coordinates gains one fact:
`About 400 m NE`, `About 2 km S`, or `Here`. It is the straight line from the phone to the stop,
not a route. It stands first on the Stop page and beside the countdown of the next stop on Home.

What the plugin does, and never does:

- It asks the Even app for one position (`getAppLocation`, high accuracy, 10 seconds) through
  `src/bridge.js`, only while the plugin is open and only on a screen that shows a distance: a Stop
  page whose stop has coordinates, Home when the next stop has them, the Location page of the
  Display test, the Rides page of a theme park stop (1.2.0: for the distance to each ride, which is
  worked out on the phone and sent nowhere), and once when the switch goes on.
- From 1.1.9 it also asks for one reading the moment the Trippy page in the Even app is in front
  of the phone (the document turns visible), and at launch when it is in front: on any screen
  (the `Not linked` page included: the reading stays in memory and there is nothing to send it with), at
  once (five seconds after the last request at the earliest). The Even app on an iPhone gives a
  position only to a page that is in front (the note of 20 December 2026 below), so a phone that
  was looked at has a last good reading for the hour that follows. Whether the page is in front
  comes from `src/main.js` into `src/app-sight.js`; `position.js` still imports nothing. A request
  that began out of sight and gave nothing does not hold back the next one made in front, and one
  still under way is waited for and then asked again. Out of sight nothing more is asked than
  before: the minute rule stands.
- A page that needs a reading and has none while the phone page is out of sight says so with one
  fact, `Phone  Open Even app`: Route, Transit and Start on `No position`, and Route and Transit on
  `Weak signal` once that reading has grown older than 30 seconds. In front, or on a host that does
  not say whether the page is in front, the fact is not shown.
- At most one request a minute, one at a time, counted from the end of the last one. On the test
  page and at the switch the pause is five seconds: the test page takes a new reading on the
  15 second tick or on a tap, never back to back.
- A reading that comes later than 12 seconds (a slow answer to the permission prompt) is still kept.
- The position lives in memory (`src/position.js`). It is never stored and never logged. It
  leaves the phone only with Directions on too, and only on the wearer's press: a tap that asks
  for a route on foot or by car, for the start of a planned ride near the wearer, or for a journey
  by public transport (the sections below). It goes to Trippy's server, and from there to Geoapify
  for a walk or drive route or a start, or to Google or Transitous for a journey by public
  transport. Never in the background, and to no one else.
  The link token, the feed address and the storage keys are as before. Closing the plugin, Unlink
  and switching Location off drop it; a reading that lands while the glasses page is closed is dropped too.
- A reading older than 3 minutes, or with an accuracy worse than 1000 m, is not used. "Here" is
  within 75 m, or within the accuracy when that is larger, up to 150 m.
- No tracking while closed, no writes to the trip.
- Nothing of 1.1.9 changes with Location off: no reading is asked for, in front or not.
- Diagnostics (1.1.8, off until switched on) sends how the phone answered, never the reading: the
  section below.

Refused permission, no fix and Location off all look the same: the screens show no distance
line. The SDK cannot say which of the three it was.

`app.json` asks for the `location` permission with a line that says why. The Even app shows its
own prompt; when exactly is check 1 below.

## Directions, off until switched on (0.5.0)

The fifth switch of the phone page; it needs Location and is inert without it. With both on, a
Stop page whose stop has coordinates says `Route` in its footer, and a tap opens the Route page.
It covers any trip of any user: all it needs is a stop with coordinates and a street network that
OpenStreetMap knows. A stop without coordinates gets no Route.

| Page | What it shows |
|---|---|
| Ready | what a tap on Ask sends (`Sends  Position and stop`), to whom (`To  Trippy, then Geoapify`) and whose map data (`Map data  OpenStreetMap`); nothing has been sent yet |
| Route, page 1 | an arrow for the next turn, its word and the distance to it, a map outline (north up: the route, the stop as a square, the phone as a ring, a scale bar, the OpenStreetMap credit), then `Head`, `Onto`, `To go` (distance and time left) and `Then` |
| Steps | every step of the walk, eight a page, a mark at the one under way |
| States | `Asking`, `Arrived`, `Here`, `Off route` (tap asks again), `Too far` (more than 100 km in a straight line for a planned walk, more than 3 km for a stop with no planned way), `No route`, `No position` (no reading, or one older than 30 s), `Weak signal` (a fresh reading rougher than 500 m, with no last good reading of the hour and no stop before to start from instead; a tap asks again; a route that starts from one of those says `From last position` or `From stop before` in its footer), `Busy`, `Not set up`, `Offline`, `Failed` |

From 1.1.9 a Route, Transit or Start page that reads `No position` (or `Weak signal`) is judged
again by itself when a reading comes, which is what happens when the wearer takes the phone out and
the Trippy page is in front. The judging is done on the phone and sends nothing: the page reads
`Ready` again with `Ask` in its footer (a Start page `Start` with `Find`, or `Not found` with
`Retry`), or `Here`, `Too far` or `Weak signal` when the reading says that. The position is still
sent only by the tap.

What the plugin does, and never does:

- Switching Directions on sends nothing. A position is sent only on a tap on Ask (or Retry, or Ask
  when off the route): once for each tap, at most one every 15 seconds, never in the background.
  The Transit page has its own Ask, with the same rule; where that position goes is said in the
  Transit section below.
- The request is a POST to the `trip-route` server function with the link code, the position of
  the phone and the position of the stop in its body, never in an address (`src/route-fetch.js`).
  For a route on foot or by car the function passes the two positions to Geoapify, which works
  out the way from OpenStreetMap data, and hands back the line and the steps. (For a journey by
  public transport it passes them to Google or Transitous instead, never to Geoapify: the Transit
  section below.) Trippy does not store or log either position; it keeps for one day a count of
  route requests for each account. No key of any of these services is in the plugin.
- While the Route page is open the plugin reads the position as a stream
  (`startAppLocationUpdates`, every 5 seconds or 5 metres, through `src/bridge.js`), to have a
  fresh reading for a request and to follow the walk. Those readings stay on the phone. The stream
  (but for the gentle one of experiment a, which runs only with Diagnostics on: below)
  runs only while the Route or Steps page is up and a reading can change what is shown or sent:
  Ready, Asking, a route up or off it, No position, Weak signal, Offline, Failed. It does not run on Here, Too
  far, No route, Busy, Not set up or Arrived, and it stops on leaving the page, on closing the
  glasses page and when either switch goes off. If it gives nothing for 20 seconds one reading is
  asked for; a phone that stands still and answers that reading is left alone (about one single
  reading every 30 seconds), and only a phone that gives nothing at all for 60 seconds has its
  stream started again.
- In the 15 seconds after a request the footer offers no Ask or Retry, and a tap does nothing; a
  page that would offer Retry reads `Retry  After 15 s` meanwhile, and the hint comes back with the next tick. An Ask that the phone refuses (No position, Weak signal, Here, Too far)
  shows that state, also when a route was up.
- An account may ask 30 times an hour and 60 times a day; everyone together 2500 times a day
  (migration 031; 20 an hour before it). Beyond that the page reads Busy, with the limit reached
  and the time an ask goes through again (`Limit  30 an hour`, `Again  14:32`) when the function
  says them, and Retry in the footer. A service that gave no answer reads `Failed` with
  `Service  No answer`. A ride and a name that names no place are refused before the count.
- The route lives in memory for an hour at most, for the stop it was asked for. Closing the
  plugin, Unlink, a new link and switching Directions or Location off drop it.
- Off the route is 40 m from the line (more when the reading is rough), three readings in a row.
  Arrived is within 25 m of the end, or of the stop.
- The map is a picture of 288 x 144; it is sent again only after the ring has moved 4 px and 10
  seconds have passed. If it is slow to send twice, the page goes on without it. With the rail set
  to Dots (or pictures in trouble) the page is text alone: the turn word and its distance.
- The name of a street is shown only when the font of the glasses has every character of it.
- The function merges steps shorter than 20 m before it answers (`_shared/route-merge.mjs`): a
  left and a right across a road are no turn, two lefts within a few metres are one, and the kind
  of a merged turn is measured on the line, 20 m before it against 20 m after it. The merged turn
  sits at the first of its corners where the line turns. A chain of short steps longer than 40 m
  is cut into turns of its own. A lone turn after which the way is the way before it (a sidestep
  the service tells as one turn) is left out. A turn within 20 m of the end is left out (the page
  says Arrived before it). A roundabout is never merged. Every other step keeps the kind the
  service gave it.

## Planned ways to a stop, and getting to where one begins (0.7.0, Start 0.9.0, held to the plan 0.10.0)

Trippy plans how to get to a stop (walk, bus, train, taxi; at most three ways, each a mode, a
line, a time and a cost). They are trip data: the tap on a Stop page opens them as `Options` (the
one way of a stop at once) with Location and Directions on or off, and that sends nothing. A stop
with no planned way keeps the tap it had (the direct walk above, or Next), but for a stop at a
theme park (1.2.0), whose tap always opens the list: the section on rides below.

Every way has a start. A walk has none of its own: it is the walk to the stop. A public way starts
at its boarding point, as the plan names it ("Train from Elm Park Station"). A ride (taxi, car)
comes to the traveller: it has no start to find, whatever pick-up the plan names (0.10.0; before
it a named pick-up was looked up, and the live service never answered that search in time).

| The way picked | What opens |
|---|---|
| Walk, the stop has coordinates, both switches on | the Route page above, to the stop itself |
| A public way that names its boarding point, both switches on | `Start`: the name of the start, how far off it is, and the ways to reach it |
| The same, Location or Directions off | `Start`: the name and the facts of the way, `Route  Location off` (or `Directions off`) and where to switch it on. Nothing is sent |
| A public way that names no boarding point | `Option`: the facts, with `Route  No boarding point` |
| A ride (taxi, car, ride hail) | `Option`: the facts, with `Pick up` when the plan names it. Nothing is asked or sent |
| A walk on a stop that is itself a journey (a taxi, a train, a transfer) | `Option`: the facts and no reason row. A flight shows no walk at all |
| A walk on an errand filed as transport (a case stored, a check-out, a landing) | the Route page, as for any place: an errand is a place, not a journey |

The Start page (plugin 0.9.0), step by step:

1. The tap that opens it finds the start. The plan holds only its name, so the plugin sends, in
   one POST body to `trip-route` (`"v": 2`), that name and mode (`"find": { "name", "mode" }`) and
   the place to look round (`"near": { "lat", "lng" }`). That place is where the plan has the
   traveller before this stop: the stop before it that day, else the stay of the night
   (`before` of a row, `js/lib/hud-rows.js`). It is trip data, so this request holds no position
   of the phone. When the plan gives no such place (the first stop with no stay, or the stop
   after a ride) the opening tap sends nothing: the page reads `Start` over the facts, its footer
   says `Find` and `Sends position`, and only the tap there finds, with `near` the position of
   the phone, read as for a route. From 1.1.9, when the phone gives no fresh reading for that tap
   (one of the last 30 seconds), the find looks round the last good reading of the hour
   (`position.js` `lastGood`, in memory only), as a route and a journey start from it; only with
   neither does the page read `No position`. A last good reading more than 50 km from the stop
   looks for nothing, as a fresh one would not.
2. The function asks Geoapify Places (`api.geoapify.com/v2/places`, same key) for places of that
   kind within 3 km of `near` and takes the nearest one of the same name: every word asked for
   and no telling word more, so `Shinjuku` is never `Shinjuku-sanchome`; a number or letter more is
   allowed (`_shared/route-board.mjs`). The match folds what a planner writes differently from
   the map (0.10.0): a macron, a name joined or parted (`Nakajimakoen`, `Nakajima-Koen`), `Ekimae`
   for a station, an exit, a platform or a line in brackets, one letter too many on a long name.
   A bus or a tram said to leave from a station is looked for among the stations too. A ride is
   not looked for: the function answers `unfound` at once and counts nothing. A wrong place is worse than none: a name that names no place (`the hotel`), no match
   or nothing inside the circle answers `unfound`, and the page reads `Not found` over the facts of
   the way. The answer is the place alone; one find counts once against the limits. A find is
   two requests to the service at most (by name for 3 s, then the nearest of the kind for 4 s),
   so it always ends inside the 12 s the plugin waits.
3. How far off the start lies is worked out on the phone from one reading, and decides the ways
   listed (`START_RULE` in `js/lib/hud-start.js`): `Walk` up to 3 km, `Transit` and `Drive` from
   1 km on (a drive up to 300 km), all three in between and when the phone has no reading. With one way only there is no
   list: the page says `Way  Walk` and the tap asks for it. From 1.1.9 the reading is chosen by the
   rule of the find itself: the one held while it is fresh (under 30 seconds old), else the last
   good reading of the hour (good to 500 m). With neither, a reading held under three minutes
   old (a rough one) still gives the distance, else there is none: the distance of a phone that
   has been in a pocket for two hours is not shown. While the page goes by the last good reading
   its footer says `Sends last position` in place of `Sends position`, on `Find` or `Retry` and
   over the list of ways alike, and the distance is measured from that same reading; a walk or
   drive asked for then starts from it and its Route page says `From last position`. (The tap
   asks the phone once more first: a phone that answers then is sent as it is.)
4. A tap on `Walk` or `Drive` asks for that route at once: this is the tap that sends the position
   of the phone, with the place of the start (the footer says `Sends position`). A walk is the
   request of 0.5.0; a drive is `{ "v": 2, "from", "to", "mode": "drive" }`. The route pages are
   the ones above, headed `Route  Drive  <start>`; a roundabout says its exit (`Exit 2  Mill Road`).
   A drive may be 300 km in a straight line and 500 km by road. A walk to a start is refused on
   the phone beyond 3 km (`Too far`, nothing sent), also when the list was shown before the phone
   had a reading.
5. `Transit` opens the journey by public transport to the stop itself (the next section). Opening
   it sends nothing.

- A start that is not found round the place of the plan offers `Retry` once the 15 seconds are
  over: that tap looks round the wearer and sends the position of the phone, and the footer says
  `Sends position` (the plan may have the traveller in the wrong part of town; a station of that
  name near the wearer is a true start). The tap that opens a Start page never sends a position.
- A Start page holds the same pause as a Route page: within 15 seconds of a find for a way a tap
  sends nothing and the page reads `Retry  After 15 s`. After a `Busy` that says when to ask
  again, no find is sent for any way until that time; the page reads `Limit` and `Again`.
- Round a wearer more than 50 km from the stop nothing is looked for (`START_RULE.farM`): at home
  before the trip no station of the plan is near. The page reads how far off the stop lies
  (`Away`), the facts of the way, and offers no tap. This holds only where the find would go
  round the wearer; a find round a place of the plan sends no position and is made anywhere.
- The place of the plan before a stop: the row before it, else the stay of the night. After a
  journey it is not known, except that the stored place of a journey that is no flight counts
  when the next stop lies within 3 km of it (a taxi to the hotel, then dinner round the corner).
- The starts looked for in a sitting are held in memory, 50 at most, found or not (places of
  stations, not of the wearer; one not found round the wearer is not held), so the same station
  is asked for once however often its pages are opened. They go when the page closes, on Unlink,
  or when a switch goes off. Neither it, the name nor a position is stored or
  logged, by the plugin or by the function.
- A plugin of 0.7.0 or 0.8.0 still sends `"board"` with the position of the phone and gets the
  walk in one answer; the function keeps answering it. The plugin of 0.9.0 against a function not
  yet deployed again gets 400 for `"v": 2` and reads `Failed` over the facts, with Retry.
- Settled by live answers on 15 December 2026 (the header of `_shared/route-board.mjs`): the
  service filters `name=` on the local name, answers romanised names where the map holds them,
  and does not answer a search by name over a broad category in time. Still open: what a real
  drive answers for a roundabout, and the credit cost of a walk asked with `avoid=ferries` (read
  it off the Geoapify dashboard). The fallback is `Not found` or
  `Failed`, never a guess.
- ponytail: a drive is followed as a walk is (off the route at 40 m, a reading every 5 s).

Following the plan (plugin 0.8.0). The ways of a stop are the ones the app shows under it, read
by one shared rule (`js/lib/transport-kind.js`, held equal to the server's copy by a test): walk, public or private.

- Walk: the walking route to the stop. Public: the Start page of its boarding point, as above.
- Private (taxi, car, ride hail): the Option page shows the mode, the time, the cost and `Pick up`
  when the plan names it; nothing is asked for and no position is sent.
- A mode is trusted only when it is a known word. A way whose stored mode is the name of a line
  (`namboku`) is read from its label: public transport, shown as `Train` with the line beside it.
- A planned walk is routed from where the wearer stands, up to 100 km (the owner had the 5 km
  limit removed). The Ready page says how far off the stop lies (`Away  17 km NE`) before anything
  is asked, so a walk of minutes that is hours from here is seen as that.
- A stop with no planned way: a straight walking route is offered only when the stop is not
  itself a journey (a flight; or a stop filed as transport, or titled with a ride word, whose
  title names a vehicle and where to or from, in words or with an arrow or a dash: `isJourneyStop`
  of `js/lib/transport-kind.js`, the planner's own reading; an errand filed as transport is a
  place; never how the stop is reached) and lies within 3 km in a straight line
  of the place before it (the row before, else the stay of the night). The phone checks the same
  3 km against its own position before an Ask and reads `Too far` without sending anything.
  Otherwise the Stop page reads `Transport Not planned` and a tap is Next.

Without the owner's setup of the server (Geoapify key, migration, deploy) every request for a
route or a start answers `Not set up`, and nothing else in the plugin changes. A journey by public
transport needs no Geoapify key: it answers `Not set up` only when the server has no Google key
and Transitous is switched off there (`supabase/functions/trip-route/DEPLOY.md`).

Routes on foot and by car: powered by Geoapify. Map data (c) OpenStreetMap contributors. That
credit stands inside the map picture, on the Ready page of a route before every request, on the
phone page under the switches, in the store listing and in the privacy policy. The Ready page of
Transit names its own recipients (`To  Trippy, then Google or Transitous`) and has no map. The
credit line on the phone page, the store listing and the privacy policy do not name Google or
Transitous yet: they are owed before a release that carries Transit.

## Transit: the journey by public transport from here to a stop

"How do I get to this stop from where I am now, by bus or train", answered with the real steps of
a timetable. Behind the same two switches as a route: with Location or Directions off no page
offers it and nothing is sent.

1. Where it is offered, always for a stop that stores a place and always to the stop itself (never
   to a boarding point):
   - the first row of the Options of the stop, `Transit  From here`. The list still opens with the
     focus on the recommended way of the plan, one row under it. A stop with one planned way has
     this list too (`Options 1`: From here, and the way), so its journey can be asked for, also when the
     way opens a Start page;
   - `Transit` on a Start page;
   - the tap on a stop with no planned way that no straight walk leads to: it is itself a journey,
     or lies more than 3 km from the stop before it or from the reading held. The footer of the
     Stop page then says `Transit`.
2. The page opens on `Ready` and sends nothing. It says what a request would send and to whom:
   `Sends  Position and stop`, `To  Trippy, then Google or Transitous`, `Times  Timetable`, and
   the footer says `Ask` and `Sends position`. Only the tap on that page sends: one POST to
   `trip-route` with `{ "v": 3, "t": <code of the link>, "from": { lat, lng }, "to": { lat, lng },
   "mode": "transit" }`, the coordinates at five decimals. The function asks Google Routes first
   and Transitous (api.transitous.org) when Google gives no route, so the two positions reach Google
   and may reach Transitous (there in up to two requests: the journey, and the same journey asked
   again for the stop names in the local script). They do not reach Geoapify. Nothing else of the
   phone or the trip goes with them.
3. Before anything is sent the phone decides. With no fresh reading, or one rougher than 500 m, the
   journey starts from the last reading good to 500 m when that is under an hour old (held in
   memory only, `position.js` `lastGood`), else from the stop before in the plan (which sends no
   position of the phone); the Journey page then reads `From  Last position  12 min ago` or
   `From` and the name of that stop in place of Rides. A phone more than 300 km from the stop (the plan looked at
   from home) starts from the stop before in the same way. With neither it reads `No position`,
   `Weak signal` or `Too far` and sends nothing (a reading still
   under way when Ask is tapped is waited for), a stop within 25 m is `Here`, one more than 300 km
   off is `Too far`. One request at a time, and none within 15 seconds of the last. A reading can
   take seconds: the position is sent only while the page that was tapped is still up on the same
   stop. A wearer who has gone back, moved to another stop, or left and come back before the
   reading came sends nothing, and the page reads `Ready` again (`src/transit.js`).
4. The answer is a journey of eight steps at most: `walk`, `ride` and `change` (the contract stands
   at the top of `js/lib/hud-transit.js`; anything that is not exactly that shape reads as `Failed`).
   - `Journey`: the whole journey large in minutes, `Leave` with the wait until then (`In 4 min`,
     counted down each minute), `Arrive`, `Rides` with the changes, and one row for every walk,
     wait, ride and change: its mark, the line code of a ride in a box (the name of the line in
     plain words when it has no code), how long, where it ends.
     The rows add up to the total: the wait at a stop before a ride is a row of its own. A ride
     takes the minutes between its two timetable times. The last walk ends at the stop itself and
     its row says the stop's title (the answer names no place there). Minutes the answer leaves
     over at the end are never a `Wait`: they join the last walk, and a journey that ends on a ride
     has one last `Walk` row to the stop for them. Four rows a page; the swipe turns the pages.
   - `Step 2 of 4`: the verb large (`Walk`, `Ride`, `Change`) with the line code in a box, the
     timetable facts of the step (`Leaves 15:21   18 min   5 stops`), a strip of the whole journey
     with the step in hand marked, and `Board`, `Toward`, `Alight`. The last walk says `To` (the
     stop's title) and `Arrive`, the time the journey arrives.
   - What depends on the source. Transitous gives station codes where the network has them, the
     local name of a stop (beside the Latin one when the font can draw it whole) and the stop
     before the one to get off at (`Before`). Google gives none of the three: the rows then hold
     the names alone and the fourth row of a ride is `Arrives` with the time. No row stands empty.
   - A line of facts is fitted by whole facts, never cut inside one: a time of an hour or more
     that has no room as `1 h 5 min` reads `1:05 h`, and a fact that still has no room is left out
     whole (`src/facts-fit.js`).
   - Tap goes from the Journey page to the step and back; swipe walks the steps; double tap goes
     back one page. No gesture on these pages sends anything.
5. No journey: `No route` (neither service has one), `Offline`, `No position`, `Weak signal`, `Not set up` and
   `Failed` say the plan's own way under `Plan`, `From` and `To` when the stop has one. `No position`
   and `Weak signal` with the phone page out of sight say `Phone  Open Even app` first (1.1.9), and
   the plan gives up a row for it. `Busy`
   says the limit and the time to ask again, as a route does. In the 15 seconds after a request
   the page says `Retry  After 15 s` in its last row; on a full page the plan's `To` (the stop of
   the page) gives way to it.
6. The journey is held in memory only and reaches no storage, status, phone page or log. It stays
   while its page is up, and until it has left when the page is opened again; after that the page
   opens on `Ready` again. Nothing follows the wearer along it: no stream of readings runs for it
   (with Diagnostics on the gentle stream of experiment a may run, on any screen), and the
   steps do not move by themselves.
7. Every time is the timetable's, in the clock of the place, and the footer says `Timetable`. A
   delay is not known to the page.

## Rides of a theme park (1.2.0)

The rides of a park with their queue times, the shortest queue first, and the walk to the one
picked. It needs no switch: the list is trip data and a public feed. Only the walk to a ride needs
Location and Directions, exactly as the walk to a stop does.

1. Which stops. A stop whose title or venue names a theme, water or amusement park, by the one list
   of names the app and the server share (`isThemePark` of
   `supabase/functions/_shared/park-guide.mjs`, read through `js/lib/hud-rows.js`; a stop filed as
   transport is never one). No other stop has any of what follows.
2. How it is reached. The tap on the Stop page of such a stop always opens its `Options` list, and
   the first row of that list is `Rides  Queue times`. Nothing that the tap led to before is taken
   away:
   - with planned ways the list is as it was under that row (`Transit  From here` when both
     switches are on, then the ways), and it still opens with the focus on the recommended way, so
     tap, tap leads where it led. Rides is one or two swipes up;
   - with no planned way the list holds what the tap did before as a row: `Walk  From here` where
     the tap opened the Route page (in focus, so tap, tap is still that Route page), and
     `Transit  From here` whenever both switches are on and the stop has a place (in focus where
     the tap opened Transit). Where the tap was Next the list is the one row Rides, and the swipe
     is the way on, as its footer says.
   The header of that list counts the planned ways alone (`Options 0` with none). The gestures are
   those of every list: swipe moves the focus, tap opens the row, double tap goes back. The first
   page of the plugin is untouched: a double tap on Home or on the Menu of a launch still asks to
   exit.
3. Opening the Rides page asks Trippy's server once. No tap on a Ready page comes first, because
   nothing of the wearer is in the request: one POST to the `trip-park` server function of the same
   origin, the body as text with no header (`src/park-fetch.js`):
   `{ "v": 1, "t": <code of the link>, "stop": { "title", "venue", "lat", "lng" } }`. That is the
   stop as the plan has it (its title and venue, 120 characters each at most, and the place the
   plan stores for it, or null for both) and the code of the link, the only credential. It holds no
   position of the phone, no reading and nothing else of the trip. While it is on its way the page
   reads `Asking` over `Sends  Stop name and place`, `To  Trippy`, `Times  ThemeParks.wiki`.
4. Who answers. Trippy's server finds which park of ThemeParks.wiki the stop is and reads that
   park's public feed there (api.themeparks.wiki), keeping a feed for a minute. ThemeParks.wiki is
   asked by the server for a park by its id: it is sent neither the link nor the stop, and never
   anything of the phone. The function logs no link, name or coordinate.
5. The list. Header: `Rides 12`, `Open` or `Closed`, the name of the park. A row: the name of the
   ride, then its queue as `15 min`, or `Down` or `Closed`; a ride whose state the feed does not
   say has no second word. Eight rows a page, thirty rides at most, in the order of the answer: the
   first row is the shortest queue. A name is shown only when the font of the glasses has every
   character of it (the rule of a street name on the Route page); one it cannot draw reads `Ride`,
   and a long one is cut at a whole word, never shown as question marks. With Location on and a
   reading held that is under three minutes old (the rule of the distance on a Stop page), a third
   column says the straight line from the phone to each ride (`120 m`, `1.2 km`). It is worked out
   on the phone from the place the feed gives each ride, and is sent nowhere. Without such a
   reading the column is not there. The Rides page asks the phone for a reading by the rule of the
   Location section (one a minute at most), only with Location on.
6. Asked again. The list is asked for again when its page is opened, or stands open, and what is
   held is a minute old or more: the check rides the draws of the page, which the tick of the
   plugin makes every 15 seconds, so at most one request a minute, no timer of its own, and none
   once the page is left. The order may change with a new answer; the focus stays on the ride it
   stood on. A request that fails leaves a list under ten minutes old standing, and from three
   minutes on its footer says from when its figures are (`As of 14:02`); an older one gives way to
   the failure.
7. No list: `No rides` (the service knows no park for this stop), `Offline` (no answer came),
   `Failed` (`Service  No answer`: an answer that is not the agreed one, or a fault of the service)
   and `Not set up`. Each offers `Retry` on a tap; in the 15 seconds after a request the footer
   offers none and the page reads `Retry  After 15 s`, the pause of a Route page (`askGapMs`). A
   page opened again within those seconds shows the same failure and asks nothing.
8. A tap on a ride, both switches on: the Route page of 0.5.0 with the ride as its target, the
   place the feed gives it where the place of a stop goes and its name where the title goes, the
   queue under it (`Queue   15 min`). It differs in nothing else from the walk to a stop with no
   planned way: the same `Ready` page (`Sends  Position and stop`, `To  Trippy, then Geoapify`,
   `Map data  OpenStreetMap`), the same tap on `Ask` as the one gesture that sends the position of
   the phone (with the place of the ride, to `trip-route`, on to Geoapify), the same 15 seconds
   between asks, the same limits, the same 3 km in a straight line, the same states, the same
   stream of readings while that page is up, the same start from the last good reading or the stop
   before. Opening it sends nothing. Nothing of the Rides page itself sends a position, ever.
9. A tap on a ride with Location or Directions off opens `Ride`: its queue in large words, its
   name, and `Route  Location off` (or `Directions off`) with where it is switched on, as a Start
   page says it. Nothing is sent.
10. Back. A double tap goes from the Route page (or from `Ride`) to the Rides list, with the list
   where it was, and from the list to the Stop page. `Walk  From here` and `Transit  From here` of
   the Options list go back to that list.
11. What is kept. The rides are held in memory only, for the stop they were asked for: they reach
   no storage, status, phone page or log. They go when the glasses page closes, on Unlink, with a
   new link, when another trip is shown, when another park stop is opened and when the stop
   changes in the plan. A switch going off does not drop them (they need none); it closes the
   Route page of a ride, as it closes any. The route to a ride is held and dropped as any route.
12. Against a server where `trip-park` is not deployed the page shows no list: `Failed`, or
    `Offline` when the WebView is not let read the answer of a function that is not there (not
    seen on a phone). Nothing else changes. Without the owner's setup it reads `Not set up`.

## Diagnostics, off until switched on (1.1.8)

The sixth switch of the phone page, for testers of a beta. It exists to answer one question from
the server: why does a page read `No position` on a phone that has Location on? With it on the
plugin writes down how the phone answers when asked where it is, and sends that to Trippy
(`src/diag.js`). It is off by default, it is stored like the other switches, and with it off the
plugin does what it does without the switch: nothing is noted, nothing is sent, no call is made that was not made
before.

What is never sent, whatever the switch says. The position is still never stored and never logged,
by the plugin or by the server. No coordinate of the phone, of a stop or of a route is in an event;
no name of a stop or a station; nothing of a trip (no title, no date, no id); no code of the link
(it goes once in the body, as the credential, as for a route). One function holds this,
`clean` of `src/diag.js`: an event is a flat map of the fields listed below and of nothing else, a
number is rounded to a whole one, a text is cut to 200 characters, loses every character that is
not plain ASCII, and has every decimal of three places or more and every run of 32 hex characters
taken out. A reading is never handed to it: `shapeOf` reads the answer of the host on the phone and
keeps its shape alone.

A text the Even app wrote is trusted with nothing, because nobody here knows what it writes: the
name, the message and the code of an error (`err`, `msg`, `errCode`, 120 characters each), the key
names of an answer (`keys`) and the launch source (`src`). In these every figure becomes `#`, and
every word that is not in `WORDS` of `src/diag.js` becomes `?`. `WORDS` is a fixed list of the words
a fault is told in (`timeout`, `permission`, `denied`, `location`, `service`, `disabled`, and so on)
and of the key names a reading has. So `no fix near 31.23, 121.47` is sent as `no fix ? #.#, #.#`,
and a station name, in any script, as `?`. The price: a word of a fault that is not in the list is
lost too; add it to `WORDS` when a `?` hides something that matters.

The user agent is not sent as written either (an app may append an id to it): the system and its
version, the model of the phone, the engine and the Even app are read out of it part by part, as
`Android 14; V2309A; wv; Chrome 131; WebKit 537; EvenApp 2_5_0`.

The server refuses a body that holds a key named like a coordinate, a number with a fraction or a
text with a decimal of three places or more. That is a net, not a second proof: it cannot know a
place name. `src/diag.test.js` and `src/diag-hostile.test.js` feed the function hostile data, and
run what the plugin sends through the check of the server.

What Trippy keeps. The plugin sends no user id, but the server looks up the account the link
belongs to and files each batch under it (table `glasses_diag`, migration 032), with the time it
came. A row is deleted after 14 days, and with the account when that is deleted. Only the owner of
Trippy can read the table. The time zone and the language of the phone are in every batch: the
time zone names a region (`Asia/Shanghai`), never a position.

What is sent, to whom and when:

- One POST to the `trip-diag` server function of the same origin as the feed, the body as text with
  no header: `{ "v": 1, "t": <code of the link>, "ver": "1.2.0", "sid": <12 characters made anew at
  each launch>, "seq": <the number of the batch>, "env": { the env }, "events": [ { "at": <ms since the
  launch>, "k": <kind>, "d": { its fields } } ] }`. 100 events and 48000 bytes at most.
- At most one POST in 20 seconds, on the tick of the plugin, while events wait. A page that reaches
  `No position` or `Weak signal`, and each answer of the probe, sends at once (5 seconds after the
  last POST at the earliest). Closing the glasses page sends what waits at once (the POST is marked
  `keepalive`, so it may outlive the page), and the tick goes on sending what is left after that.
- A POST that fails waits twice as long each time, two minutes at most. A server that is not there
  (404, or the answer `setup`) is not asked again in this launch: that is the kill switch of the
  server (`flush.fail` with `out` `stopped`).
- 300 events are held in memory, the oldest dropped first. A POST that fails keeps its events for
  the next one. Events the server will never take (a link it does not know, a body it refuses) are
  dropped. Switching Diagnostics off drops everything not yet sent. Nothing is written to storage.
- Without a link nothing is sent.

The env, in every POST: `ver` (the plugin), `sdk` (the Even Hub SDK it was built with), `ua` (the
named parts of the user agent of the WebView: system, phone model, engine, Even app), `lang`, `tz` (the time
zone of the phone), `online`, `src` (the launch source the Even app gave: the app menu or the
glasses menu), `geo` (whether the WebView has a geolocation call at all) and `device` (the model of
the glasses, `g1` or `g2`). The plugin sends no user id, no name and no
serial number; the server files the batch under the account of the link (above).

Every event holds `pg`, the name of the page that was up (`day`, `detail`, `route`, `transit`,
`start`, `rides`, `ride`, `test-location`, `closed`, and so on). The kinds and their fields, exactly:

| Kind | When | Fields |
|---|---|---|
| `diag.on` | Diagnostics found on at launch, or switched on | `location`, `directions`, `linked` (true or false each) |
| `setting` | another switch changed | `which` (its name), `value` |
| `launch` | the launch signal of the Even app | `src` |
| `flush.fail` | a POST of events did not get through (noted once) | `out` (`offline`, `failed`, `busy`, `stopped`), `status` |
| `locate` | each single reading asked of the Even app, when it answers | `ask` (`high`), `timeoutMs`, `ms` (how long it took), `probing` (a step of the probe was asking the host when this began), `vis` (`visible` or `hidden`: was the phone page in front), `out` (`object`, `null`, `threw`), then the shape below, or what was thrown: `err` (its name, or its type when it is no object), `msg` (its message), and `errCode` (its code as text) or `code` (as a number) |
| `pos.ask` | position.js asks for a reading | `gapMs` |
| `pos.skip` | it does not ask (noted once for each reason in a row) | `why` (`off`, `flying`, `gap`) |
| `pos.guard` | the host gave no answer in 12 seconds | `ms` |
| `pos.late` | an answer that came after those 12 seconds | `kept`, `why` |
| `pos.end` | a request ended | `kept`, `why` (`not-object`, `not-number`, `range`, `zero`, `late`, `dropped`, or empty when kept), `ms`, `accM` |
| `stream.start` | the host answered the start of the stream | `started` (true only for exactly `true`), `type` (the type of what it answered), `intervalMs`, `distanceFilter`, or `err` and `msg` |
| `stream.first` | the first reading of a stream | `kept`, `why`, `ms` |
| `stream.quiet` | the watchdog asks for a single reading | `quietMs`, `heard` (readings so far) |
| `stream.restart` | the watchdog starts the stream again | `quietMs`, `heard` |
| `stream.stop` | the stream is stopped | `heard`, `kept` (how many readings came, how many were kept) |
| `stream.count` | the held stream of experiment a, once a minute at most, and when it stops | `heard`, `visN` and `hidN` (how many of them came with the phone page in front, and out of sight) |
| `vis.change` | the phone page came to the front or went out of sight | `vis` |
| `route.check`, `transit.check` | an Ask judged on the phone | `check` (`ok`, `no-position`, `weak`, `far`, `here`), `fix` (was there a reading), `ageMs`, `accM`, `lastAgeMs` (the age of the last good reading, when one is held), `prior` (does the plan give a stop before), `used` (`fix`, `last`, `prior`, `none`) |
| `start.check` | a find round the wearer judged on the phone | `check`, `fix`, `ageMs`, `accM`, `wide`, `lastAgeMs`, `used` (`fix`, `last`, `none`) |
| `route.state`, `transit.state`, `start.state` | a page says a state | `state` |
| `route.answer`, `transit.answer`, `start.answer` | a request came back | `out` (`route`, `transit`, `found`, `refused`, `offline`, `failed`, `unlinked`, `threw`), `reason` (of a refusal), `wide` (a find), never its content |
| `rides.state` | the Rides page of a theme park stop says a state (1.2.0) | `state` (`asking`, `up`, `none`, `offline`, `failed`, `setup`) |
| `rides.answer` | the request for the rides came back | `out` (`rides`, `refused`, `offline`, `failed`, `unlinked`, `threw`), `reason` (of a refusal: `none`, `service`, `setup`), `count` (how many rides came), never a name of a ride or a park, never a place |
| `probe.start` | the probe begins | `why` (`null`, `threw`, `guard`, `tap`) |
| `probe.raw` | the first step: the answer of the host before the SDK reads it | `ask`, `timeoutMs`, `ms`, `out` (`object`, `null`, `threw`, `late`, `none`), the shape, or `err` and `msg` |
| `probe.medium`, `probe.low`, `probe.high` | one reading at that accuracy (`high` with 20 seconds) | the same |
| `probe.permission` | the permission state the WebView reports | `ms`, `out` (`granted`, `denied`, `prompt`, `none`, `late`, `threw`) |
| `probe.browser` | one reading asked of the WebView itself, 15 seconds | `timeoutMs`, `ms`, `out` (`fix`, `error`, `late`, `none`), `accM`, or `code` and `msg` of its error |
| `probe.stream` | experiment b, the last step: the stream tried out of sight for 30 seconds | `timeoutMs`, `ms`, `out` (`ran`, or `replaced` with no counts when a Route page took the stream), `started` (the host answered the start with exactly `true`; null when it did not answer), `heard`, `kept` |
| `probe.end` | the probe is over | `ms` |

The shape of an answer: `type` (`object`, `null`, `string`, and so on), `n` (how many keys), `keys`
(the names of its keys with the type of each, as `latitude:number,accuracy:number`; one level into
an object), `latOk` and `lngOk` (a number, in range), `zero` (both are 0), `accM` (the accuracy in
whole metres), `head` (a heading is there), `tsAgeMs` (the age of its timestamp), and for a host
that answers text `len` and `json` (whether the text is JSON, which is then read for its keys).

The probe. The first single reading of a launch that gives nothing (null, a throw, or no answer in
12 seconds), and every tap on the Location page of the Display test, asks the same question in
every way the phone has, one after the other, each ended after 25 seconds: the raw call under the
SDK first (it alone tells an answer the SDK threw away from no answer), then the Even app at
medium, low and high accuracy, the permission state of the WebView, and one reading of the
WebView's own geolocation. A request of `position.js` never waits for a step: it is asked of the
host at once, as with Diagnostics off, and its `locate` row says `probing` when a step was asking
at that moment. A step waits for a request under way before it begins, 12 seconds at most. It runs
only with Location on too, and only while the glasses page is open. The WebView may show its own
permission prompt for the last step; the phone page says so. What a step reads is used for its
shape and dropped: it is not handed to `position.js` in this build (the note at `probe` in
`src/diag.js` names the next step). The one exception is the stream of experiment b below.

Two experiments (1.1.9), only while Diagnostics and Location are both on and the glasses page is
open. With Diagnostics off neither runs, and no stream is started outside the Route page. Their
readings are readings like any other: held in memory by `position.js`, never stored, never logged,
never in an event, and sent only by a tap of the wearer. Both are marked in the code as experiments
with one way on: make it the Location rule if the rows show that the host goes on giving readings
out of sight, delete it if they show it does not (`src/app-sight.js`, `src/diag.js`).

- a. A stream held from a moment in front. When the Trippy page is in front the stream of the Even
  app is started (`startAppLocationUpdates`, high accuracy, every 15 seconds or 25 metres) and left
  running when the page goes out of sight, until the glasses page closes or either switch goes
  off. One stream runs at a time: while a Route page is up its own stream (5 seconds, 5 metres)
  takes its place, and the held one is started again after it, which may then be out of sight
  (its `stream.start` row and the `vis.change` rows tell). When the plugin comes back to the front
  on a Route page that page's stream alone is started anew. The stream is held again when the
  glasses page is opened again, from the Even app or by an action of the phone page. The watchdog
  of the Route stream leaves it alone. `stream.count` says once a minute at most, and at its stop, how many readings came
  in front and how many out of sight.
- b. A launch that was never in front. As the last step of the probe, when the page is out of
  sight and no stream runs, the stream is started for 30 seconds and stopped again; `probe.stream`
  says whether the host answered the start with `true` and how many readings came. When the page
  is in front or a stream runs the step is left out and leaves no row. If the page comes to the
  front during the 30 seconds the stream goes on as the one of experiment a. If a Route page is
  opened during the 30 seconds its stream takes the place of the trial: the row then reads `out`
  `replaced` and tells no counts.

What the rows of 20 December 2026 showed (plugin 1.1.8, a tester's iPhone on iOS 18.7, in Shanghai):

- With the Trippy page in front (`vis` `visible`) `getAppLocation` answered in 12 to 20 ms with a
  reading good to 12 m.
- With the page out of sight (the plugin opened from the glasses menu, the phone in a pocket)
  every `getAppLocation` answered null after almost exactly 2010 ms: 23 of 23, at high, medium and
  low accuracy, with a time limit of 10 and of 20 seconds, and through the raw call. The WebView
  said `prompt` for its own permission and its own geolocation never answered while out of sight.
- So it was neither the country nor the signal: with the permission While Using, iOS gives the
  Even app no position for a page that is not in front. A launch from the glasses with the phone
  locked has never been in front, and because the position is never stored there is no earlier
  reading to fall back on. The tester reached a Start page whose plan gave no place to look round,
  and it read `No position`.
- What 1.1.9 does about it stands above: a reading whenever the page is in front, the fact
  `Phone  Open Even app`, the Start page from the last good reading, and the two experiments, which
  ask whether a stream is treated differently from a single reading. Not known yet: the same on
  Android, and with the permission Always.

What the SDK (0.0.16) does with the answer of the host, read from its code: `getAppLocation` sends
`{ "type": "call_even_app_method", "method": "getAppLocation", "data": { accuracy, timeoutMs } }`
and hands what comes back to `appLocationFromJson`. That answers null for anything that is no
object (null, nothing, a text, also JSON as text), for an object without a latitude and a
longitude at its top level (it reads `latitude` or `lat`, `longitude`, `lng` or `lon`, numbers or
numbers as text; nothing nested), and for figures out of range. It lets 0,0 through (`position.js`
drops that). It answers null too when the WebView has no handler of the Even app, and throws only
when the handler itself rejects. A reading of the stream that it reads as null is never handed to
the plugin, and `startAppLocationUpdates` is true only when the host answers exactly `true`.

Reading the rows, and what they cannot tell:

- A true null: `locate` has `out` `null`, and `probe.raw` has `type` `null`. No handler of the Even
  app in the WebView: `probe.raw` has `type` `undefined`. An answer the SDK threw away: `probe.raw`
  has `keys` (or `type` `string` with `json` true). A throw: `out` `threw` with `err`, `msg` and
  `errCode`. No answer at all: `pos.guard`, no `locate` row, and steps with `out` `late`.
- Permission refused, no fix and location services off all read as null when the host answers null
  for each. The one hint is `ms`: near 0 is a host that did not try (refused, or switched off),
  near `timeoutMs` is one that tried and found nothing. `probe.permission` and `probe.browser` tell
  the WebView's own geolocation, not the permission of the Even app: ask the tester what the
  phone's settings say for the Even app. `vis` `hidden` is a page that was not in front.
- A stream that never fires and one whose readings the SDK drops both show `stream.start` with
  `started` true and then `stream.quiet` with `heard` 0. This build cannot tell them apart.
- A tester should keep the glasses page open for two minutes after switching Diagnostics on: the
  probe needs up to that long when the host answers nothing, and half a minute more for the
  stream of experiment b.
- Experiment a works when `stream.count` shows `hidN` growing after a `vis.change` to `hidden`;
  experiment b when `probe.stream` has `started` true and `heard` above 0. `started` true with
  `heard` 0 is a host that takes the call and gives nothing out of sight. `out` `replaced` says
  nothing either way: run the probe again away from a Route page.

## Checks only the phone and the glasses can answer

The simulator has no position, so everything below is untested on hardware.

1. Switch Location on: when does the Even app ask, and what does its prompt say?
2. Display test, page 4 Location: "Fix" Yes or None, "First fix" in seconds, "Accuracy" in metres,
   "Heading" in degrees, "Age". Try outdoors, indoors and in a station.
3. Is the heading a number at rest, or only while moving? (The plugin shows the compass direction
   to the stop from north, not from where you face, so it does not depend on the heading.)
4. Does the distance on Home change within about a minute while walking?
5. After refusing the permission: every screen as before, and no second prompt on each screen.
6. Battery over a day with Location on, compared with off.
7. The header with a range: does it clear the pips with room to spare (the fit is measured to a few pixels)?

Directions (the simulator showed every page, on an invented route from a development mock; nothing below is known):

8. The stream on the phone, awake and locked in a pocket, over a walk of 20 minutes: does it keep
   delivering, how often does it stall, what does it cost the battery?
9. How long the map picture takes to send, and whether the turn text changes while it is on its way.
10. Can the credit at 14 px and the scale label be read? Are the arrows clear at a glance?
11. Does the POST leave the Even WebView on iOS and on Android?
12. Off route and Arrived on a real street: do 40 m and 25 m suit a phone in a city, between tall buildings?
13. Geoapify itself was never called while this was built (it needs the owner's key): the first real
    route, its step kinds and its street names in other scripts are to be checked with the function.
14. Transit: no page of it has been on real glasses. Do the pictures of a Step page (the verb and
    the boxed code, the strip) and of the Journey page (the total, the marks) land fast enough,
    and does the total, which reaches two rows over the blank top of the rule, draw clean? Is the
    grey of the strip told from its bright piece? Do kana and kanji beside a station name draw in
    the firmware font as the metrics say? Does the request of version 3 leave the WebView, and is
    the first reading there in time for Ask?

Rides (1.2.0; every page was drawn under the fakes of the tests alone, and the live function was never called while this was built):

15. Does the `trip-park` request leave the WebView, and what does a real park answer: are the names
    drawable, do thirty rows of real names fit their column, is the order right at a glance?
16. The list is three or four text boxes of eight lines: does it land fast enough, and does a new
    answer each minute redraw without a flicker when the order changes?
17. The distance column inside a park: is a straight line useful between rides, and does the
    reading of a phone in a pocket (the note of 20 December 2026) leave the column empty most of
    the time?
18. The walk to a ride: does Geoapify route on the paths inside a park, or only to its gate?

## Develop

`npm run mock` serves weather and coordinates on its invented trips: 64 times the digit 2 is a trip
of 14 days (no pips, so the header shows the range), 64 times the digit 9 answers in Fahrenheit.
In the dev server `&location=true` switches Location on and `&fix=<lat>,<lng>,<accuracy>,<heading>`
stands in for the phone's position. `&directions=true` switches Directions on and
`&walk=<lat>,<lng>;<lat>,<lng>` feeds the stream one point every five seconds. The mock has no
park function: a Rides page shows no list against it (`Offline` or `Failed`). The mock answers
the route request with an invented walk of three streets (one with a Japanese name) between the
two points sent; the first character of the code picks a refusal: `3` too far, `5` no route, `6`
busy, `0` not set up, `b` not linked, `c` a failing server. None of these doors is in a built plugin.
