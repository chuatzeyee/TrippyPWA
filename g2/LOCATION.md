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
- The position lives in memory (`src/position.js`). It is never stored and never logged, and it
  leaves the phone in one case only: a walking route asked for with Directions on (below).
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
| States | `Asking`, `Arrived`, `Here`, `Off route` (tap asks again), `Too far` (more than 100 km in a straight line for a planned walk, more than 3 km for a stop with no planned way), `No route`, `No position`, `Busy`, `Not set up`, `Offline`, `Failed` |

What the plugin does, and never does:

- Switching Directions on sends nothing. A position is sent only on a tap on Ask (or Retry, or Ask
  when off the route): once for each tap, at most one every 15 seconds, never in the background.
- The request is a POST to the `trip-route` server function with the link code, the position of
  the phone and the position of the stop in its body, never in an address (`src/route-fetch.js`).
  The function passes the two positions to Geoapify, which works out the walk from OpenStreetMap
  data, and hands back the line and the steps. Trippy does not store or log either position; it
  keeps for one day a count of route requests for each account. No Geoapify key is in the plugin.
- While the Route page is open the plugin reads the position as a stream
  (`startAppLocationUpdates`, every 5 seconds or 5 metres, through `src/bridge.js`), to have a
  fresh reading for a request and to follow the walk. Those readings stay on the phone. The stream
  runs only while the Route or Steps page is up and a reading can change what is shown or sent:
  Ready, Asking, a route up or off it, No position, Offline, Failed. It does not run on Here, Too
  far, No route, Busy, Not set up or Arrived, and it stops on leaving the page, on closing the
  glasses page and when either switch goes off. If it gives nothing for 20 seconds one reading is
  asked for; a phone that stands still and answers that reading is left alone (about one single
  reading every 30 seconds), and only a phone that gives nothing at all for 60 seconds has its
  stream started again.
- In the 15 seconds after a request the footer offers no Ask or Retry, and a tap does nothing; a
  page that would offer Retry reads `Retry  After 15 s` meanwhile, and the hint comes back with the next tick. An Ask that the phone refuses (No position, Here, Too far)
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
5. `Transit` opens facts and sends nothing: how far off the start is, `Steps  Not offered`, and the
   planned way from there. Geoapify lists the modes `transit` and `approximated_transit`, but its
   reference (read 15 December 2026) shows no answer of either: no line, no stop, no time of a
   ride. Steps of a ride are never made up from an answer nobody has seen.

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

Without the owner's setup of the server (Geoapify key, migration, deploy) every request answers
`Not set up`, and nothing else in the plugin changes.

Powered by Geoapify. Map data (c) OpenStreetMap contributors. The credit stands inside the map
picture, on the Ready page before every request, on the phone page under the switches, in the
store listing and in the privacy policy.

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

## Develop

`npm run mock` serves weather and coordinates on its invented trips: 64 times the digit 2 is a trip
of 14 days (no pips, so the header shows the range), 64 times the digit 9 answers in Fahrenheit.
In the dev server `&location=true` switches Location on and `&fix=<lat>,<lng>,<accuracy>,<heading>`
stands in for the phone's position. `&directions=true` switches Directions on and
`&walk=<lat>,<lng>;<lat>,<lng>` feeds the stream one point every five seconds. The mock answers
the route request with an invented walk of three streets (one with a Japanese name) between the
two points sent; the first character of the code picks a refusal: `3` too far, `5` no route, `6`
busy, `0` not set up, `b` not linked, `c` a failing server. None of these doors is in a built plugin.
