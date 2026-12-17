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
  Display test, and once when the switch goes on.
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
with no planned way keeps the tap it had (the direct walk above, or Next).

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
   the phone, read as for a route.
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
   list: the page says `Way  Walk` and the tap asks for it.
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
   `Failed` say the plan's own way under `Plan`, `From` and `To` when the stop has one. `Busy`
   says the limit and the time to ask again, as a route does. In the 15 seconds after a request
   the page says `Retry  After 15 s` in its last row; on a full page the plan's `To` (the stop of
   the page) gives way to it.
6. The journey is held in memory only and reaches no storage, status, phone page or log. It stays
   while its page is up, and until it has left when the page is opened again; after that the page
   opens on `Ready` again. Nothing follows the wearer along it: no stream of readings runs, and the
   steps do not move by themselves.
7. Every time is the timetable's, in the clock of the place, and the footer says `Timetable`. A
   delay is not known to the page.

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

## Develop

`npm run mock` serves weather and coordinates on its invented trips: 64 times the digit 2 is a trip
of 14 days (no pips, so the header shows the range), 64 times the digit 9 answers in Fahrenheit.
In the dev server `&location=true` switches Location on and `&fix=<lat>,<lng>,<accuracy>,<heading>`
stands in for the phone's position. `&directions=true` switches Directions on and
`&walk=<lat>,<lng>;<lat>,<lng>` feeds the stream one point every five seconds. The mock answers
the route request with an invented walk of three streets (one with a Japanese name) between the
two points sent; the first character of the code picks a refusal: `3` too far, `5` no route, `6`
busy, `0` not set up, `b` not linked, `c` a failing server. None of these doors is in a built plugin.
