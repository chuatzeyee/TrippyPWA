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
- In the 15 seconds after a request the footer offers no Ask or Retry, and a tap does nothing; the
  hint comes back with the next tick. An Ask that the phone refuses (No position, Here, Too far)
  shows that state, also when a route was up.
- An account may ask 20 times an hour and 60 times a day; everyone together 2500 times a day.
  Beyond that the page reads Busy.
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

## Planned ways to a stop, and the walk to where one begins (0.7.0)

Trippy plans how to get to a stop (walk, bus, train; at most three ways, each a mode, a line, a
time and a cost). They are trip data: the tap on a Stop page opens them as `Options` (the one way
of a stop at once) with Location and Directions on or off, and that sends nothing. A stop with no
planned way keeps the tap it had (the direct walk above, or Next).

| The way picked | What opens |
|---|---|
| Walk, the stop has coordinates, both switches on | the Route page above, to the stop itself |
| Names its boarding point ("Bus 12 from Mill Lane"), both switches on | the Route page, headed by the boarding point; Ready says `Sends  Position and stop name` |
| Location or Directions off | `Option`: the facts of the way, `Route  Location off` (or `Directions off`) and `Switch  Phone, this app, Location` |
| Names no boarding point, or a private ride | `Option`: the facts, `Route  No boarding point` |

- A plan holds no coordinates for a boarding point, only its name in the words of the way. So a
  tap on Ask sends, in the same POST body to `trip-route`, the position of the phone, that name
  (80 characters at most) and the mode (`"board": { "name", "mode" }`) in place of the position
  of the stop. Opening Options, picking a way and the Ready page send nothing.
- The function asks Geoapify Places (`api.geoapify.com/v2/places`, same key) for public transport
  places of that kind within 1.5 km of the phone, and takes the nearest one of the same name: every
  word asked for and no telling word more, so `Shinjuku` is never `Shinjuku-sanchome`; a number
  or letter more is allowed (`_shared/route-board.mjs`). A wrong stop is worse than none: a name
  that names no place (`the hotel`, `the city`), no match or nothing inside the circle answers `unfound`, the page
  reads `Not found` over the facts of the way, and no route is asked for. Then Geoapify Routing
  works out the walk to the place found, and the answer names it.
- Such an ask is two requests to Geoapify and counts twice against the limits above (so ten an
  hour). Neither the position nor the name is stored or logged, by the plugin or by the function.
- Here and Too far cannot be judged on the phone for a place known by name: the circle of 1.5 km
  bounds the walk instead.
- Not settled without the live service (probe once at ship with a famous public stop): whether
  Places matches part of a name (A6), and whether it answers English names where the map holds
  the local script (A7). Either way the fallback is `Not found`, never a guess.

Following the plan (plugin 0.8.0). The ways of a stop are the ones the app shows under it, read
by one shared rule (`js/lib/transport-kind.js`, held equal to the server's copy by a test): walk, public or private.

- Walk: the walking route to the stop. Public: the walk to the boarding point, as above.
- Private (taxi, car, ride hail): no Route page exists for it. The Option page shows the mode,
  the time, the cost and `Pick up` when the plan names where. Nothing is asked for and no
  position is sent.
- A stop with no planned way: a straight walking route is offered only when the stop is not
  itself a ride (its category, its title or its own mode) and lies within 3 km in a straight line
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
