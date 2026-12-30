# Trippy for Even Realities G2

A read-only plugin for the Even Hub. It opens on the Menu (the trip, the day, the next stop; Home, All days, Trips, Tutorial, the focus on Home), and one tap there is Home. The first launch of a new version (0.7, 0.8, 0.9; not 0.7.1) shows a tutorial of four pages first, once: tap for the next page; shown by itself it is the first page, so a double tap asks to exit there (opened from the Menu, a double tap skips it). A tap on a Stop page opens the ways Trippy planned to get there (Options: walk, bus, train); picking one that names where it starts (a station, a stop, a named pick-up) opens Start: the name of that place, how far off it is, and the ways to get there (Walk, Transit, Drive); a tap asks for the route there (`LOCATION.md`). With Location and Directions on, a stop that has a place also offers Transit, the journey by public transport from where the wearer is to the stop itself: the first row of its Options (`Transit  From here`; a stop with one planned way has that list too), Transit on a Start page, and the tap on a stop with no planned way that lies beyond a walk. The page says what it would send and to whom, a tap asks, and the answer is the Journey page (the whole journey in minutes, Leave, Arrive, Rides, and a row for every walk, wait, ride and change) with a page for each step (Walk, Ride, Change; Board, Toward, Alight, with station codes and local names when the answer has them, which Google's has not). Tap goes from a step to the Journey page and back, swipe walks the steps. The times are a timetable's, from Google or Transitous: the tap on Ask sends the position of the phone and of the stop to Trippy's server, which asks Google first and Transitous when Google gives no route (`LOCATION.md`). Home is the rail of today: the passed rows dim, the next stop
boxed with its countdown. Swipe walks through the days, tap selects a stop, a long press opens the Menu, double tap goes home. It
draws from the stored trips when there is no network. A day shows its typical temperatures ("-9° to -3°", a seasonal estimate) in All days, on the Menu (by a thermometer) and, on trips without pips, in the header. With Location switched on (off by default) a stop with coordinates shows "About 400 m NE" or "Here" on its Stop page and on Home. With Directions switched on too (off by default), a tap on such a stop opens Route: on a tap on Ask the glasses show a walking route to the stop, an arrow for the next turn with its distance, the distance and time left, a map outline and the steps. The position leaves the phone only on the wearer's press, with Directions on: it goes to Trippy's server and from there to Geoapify for a walk or drive route (or the start of a planned ride), or to Google or Transitous for a journey by public transport; never in the background (`LOCATION.md`). Walk and drive routes are powered by Geoapify, map data (c) OpenStreetMap contributors.

## Gestures: four rules

1. Swipe moves through time. On a day: the rest of this day when it is longer than the screen, then
   the next day (down) or the previous day (up). On a stop: the rest of this stop, then the next or
   previous stop of the day. On a list: the focus mark, one row a swipe (the plugin draws the lists
   and the mark itself; a list longer than eight rows turns its page when the mark passes the end).
2. Tap selects, then opens. On a day it starts select mode on the same page: the selected row at
   the brightest level, every other row at the lowest, starting on the next stop when the page
   shows it, else on the first row. There a swipe moves one row (turning the pages of the day,
   never the day), the row after the last is "Menu", and a tap opens the Stop page or the Menu.
   On a list: the focused item. On a stop with planned ways: its Options (the one way at once when
   there is one); on a stop with none: the walking route when it may be asked for, else forward,
   the same as swipe down (the footer says which: Options, Open, Start, Route or Next). A long press on a day
   page, plain or in select mode, opens the Menu (Home unless on Home, All days, Trips).
   A launch from the Even app opens on that Menu too, standing over Home: there Home is listed
   first and in focus, so one tap opens the day; a double tap there asks to exit with the system dialogue, as on Home (Even Hub review of 1.0.1). Only a
   launch does this (the first page of a trip after the plugin starts, and after its page was
   closed and it is opened again); a trip chosen, the Home item and coming back to the front while
   it runs go where they did. The fixed screens open as before.
3. Double tap goes back. From select mode, a menu, a list or a stop it closes to
   the plain day page under it (Back; a stop over Home says Home, since that is where it
   lands); from the ways to a stop it goes back one step (a route to a start, the Start page, the
   Options, the stop); from any day page that is not Home it goes Home; on Home it asks to exit.
4. Ends stop quietly and say so: "First day", "Last day", "First stop", "Last stop" stand in the
   footer as a fact, after the hints. The swipe word stays first at an end, because the other way
   still moves. Nothing wraps and no gesture writes anything.

| Screen | Tap | Double tap | Swipe down | Swipe up | At an end |
|---|---|---|---|---|---|
| Home | select mode (the Menu on a day with no stops) | Exit dialog (the footer does not say so: it reads long press, Menu) | next page of today, else tomorrow | earlier page of today, else the last page of yesterday | "First day" or "Last day" as a footer fact; "One day" in place of the swipe hint on a trip of one day and one page |
| Any other day page | the same | Home | next page, else the next day | earlier page, else the last page of the day before | the same |
| Select mode | the Stop page of the selected row, or the Menu from its "Menu" row | back to the plain day page | one row on, the next page of the day at the last row of a page, "Menu" after the last stop | one row back | "First stop", "Last stop" ("Menu below" where the Menu row is not yet in view) or "One stop" as a footer fact |
| Menu, All days, Trips | opens the focused item | back to the day page | moves the focus | moves the focus | none |
| Stop | its Options or its one way when the plan has ways; else Route when it may be asked for; else the same as swipe down | back to the day page | next page of the stop, else the next stop of the day | earlier page, else the last page of the stop before | "First stop" or "Last stop" as a footer fact, "One stop" in place of the swipe hint; a tap on the last does nothing |
| No trip, sync failed, not stored | reads the feed again (the hint reads Sync, or Retry after a read failed) | Exit dialog | nothing | nothing | none |
| Not linked | links the demo trip (the hint reads Demo), then as for any link; a stored link the server refused is replaced by it (such a code is dead: turning the link off or resetting it makes a new one); nothing while the phone page is saving a link | Exit dialog | nothing | nothing | none |

Home is at most two double taps away from a day page, a list or a stop, and at most five from the deepest page of the ways to a stop (the steps of a route to a start: Start, Options, Stop, day, Home); the exit dialog is one more. A swipe counts
once in 300 ms and a tap within 400 ms of a swipe is dropped, so one gesture reported twice moves
one page, and flicks made one after another all count. A long press counts once, when the
glasses report it: a click sent with the press or within 400 ms of its release is dropped, and a
press within 1.5 s of a tap is left to the system ("tap, then long press" is its own menu). A
swipe that moved the day reads the feed again once the page is drawn, at most once a minute.

Today is cut into pages only when it must be. Home is the now window of eight lines; one or two
passed rows with no room are not a page of their own (they stay in the stops a swipe walks
through on the Stop page), and the last passed row gives way when the rest of the day then fits whole. So on
most days one swipe up from Home is yesterday and one swipe down is tomorrow.

Select mode walks the rows as the page shows them (on today the passed rows, then the open ones); a stop
page counts and swipes in the order of the day. In select mode the page keeps its rows and its rail (one step
dimmer, the same whichever row is selected): four boxes of text lie over each other, two dim, two bright, so a
move changes words in place. A full page gives its first rows up for the "Menu" row when the selection gets
there; until then its last stop reads "Menu below". Brightness is the one cue (weaker with Dim passed rows off); `SELECT.cursor` adds a mark.

Every screen says where you are, first word of the header:

| Screen | Header |
|---|---|
| Home | Home, the date, "Day 2 of 6" |
| Another day, or another page of today | "Tomorrow", "In 2 days", "Yesterday", "Today", then the date and the day number |
| Menu | Menu, then the day it acts on |
| Select mode | Select, then the day |
| Stop | "Stop 4 of 8" in the order of the day, then the day; one form for every stop of a day ("Stop 4" on a day of 20 rows or more) |
| All days, Trips | "Days 6" or "Trips 4", then the title of the trip |
| Not linked, no trip, sync failed | Home |
| Display test | "Test 3 of 6", then the name of the page |

Every header starts with the Trippy plane (a 24 px picture), then the page word. The date always
starts at the same place, the day number too. At the right stand the day pips, the sync mark and
the clock: two arrows in a ring after a good read, one arrow over a cross after a read that
failed (also while a stored copy is shown offline), and no mark without a link. All days and Trips
have no pips. There is no "Synced" word on the glasses; the phone page still says when.

A footer reads swipe, tap, double tap, then facts, with a bar between each. Each hint is an icon and
one word: a triangle up beside a triangle down is a swipe, one dot one tap, two dots a double tap,
so Home reads (triangles) Days, (dot) Select, (a heavy line, the long press) Menu, then the trip name (select mode: Move, Open, Back; another day page: Days, Select, Home). The long press hint follows on the other day pages and in select mode where there is room, and is the first thing to go. The fixed pages (no trip, not linked) still read Exit. Not linked reads Demo, then Exit: the tap there links the demo trip, a public read-only account whose code is the one constant `DEMO_LINK` of `src/link.js`; the phone page has the same offer as a button, Try demo trip, while no link is in use. The three hints
never give way, on a list either. When a day footer is too wide these go, first to last: the trip
name down to its first word, the end mark, that first word, the page, how far off the trip is. On
a list the counts go first, then the page. The tap hint is left out only where a tap does nothing:
the last stop, and a trip that is not stored while offline.

The lists are columns that line up from row to row:

| List | Columns |
|---|---|
| Trips | the title (cut at a whole word; the column is as wide as the widest title needs), the first day, where it stands: "Day 2 of 6", "In 20 days", "Ended 10 Dec" or "Not stored" |
| All days | "Day 3" or "Today", the date, the title of the day; it opens on the day on screen |

The Menu has a header of its own: the word Menu at the far left with no plane before it, the date
in the middle of the line, the sync mark and the clock; no day count and no pips. At the left stand
the Trippy plane and the wordmark of the Dashboard card at twice its size, then "Day 4 of 6" in the
display face and the day pips under it (before a trip and after it the word of the trip, "In 31 days"
or "Past plan", and no pips; a trip of one day or of 14 and more has the day count alone). At the
bottom left the items stand in a rounded box that grows upward for a third item. At the right stand
the facts with no frame, each by a mark: a suitcase the trip, a calendar the date (with "Tomorrow" or
"In 6 days" on another day), a thermometer the typical range, two stops on a rail the count still
ahead ("Ahead 3"), a pin the time of the next stop with its name under it. The hints end at the right
edge, beside the box; the marks stand over their left edge.
With Rail set to Dots, or after a picture failed, no page has a picture: the header starts with the
word Trippy, a glyph before the time stands for the sync mark (a double arrow, or a cross), and
the Menu says Trippy and the day count in text at the left and its facts with no marks. The
Stop page is then text alone on the same lines: the time and the countdown at the left, the title,
the place and the distance beside them, the hairline, and the facts as label words and values in
two columns.

| From Home | Presses |
|---|---|
| Home, from the Menu a launch opens on | tap |
| Next stop in full | tap, tap |
| Another stop | tap, swipe to it, tap |
| Tomorrow | swipe down (once more for each later page of a long today) |
| Any day | long press, All days, tap |
| Back home | double tap |
| Another trip | long press, Trips, tap |

It reads the trip from the private calendar link of Trippy (Settings, Calendar). One link serves the
calendar and the glasses: resetting it or turning it off in Settings unlinks both. The plugin is
its own small site, not part of the PWA build, the service worker or the Pages deploy; its tests
run with the root suite (`npm test` in the folder above).

## What changed since the first version

The first version drew plain text screens of one trip. The second was a redesign: the rail of the
day, other days a swipe away, the menu, stop detail, the Trips list, feed version 2, pictures and
the Display test. 0.2.0 added the Dashboard card (step 8). 0.3.0 is the branding: the Trippy plane
in every header and the logo on the card, icon hints in the footer, lists in columns, and a sync
mark in place of the word. 0.4.0: typical temperatures of a day, and the distance to a stop behind the Location switch (`LOCATION.md`). 0.4.1: the card of the Menu has icons in place of its label words. 0.5.0: Directions, a walking route to a stop of any trip, asked for on the glasses (`LOCATION.md`); it needs the `trip-route` server function, and reads `Not set up` until the owner has given that function a Geoapify key. 0.5.1: the Stop page drawn again (the time in a bundled display face, marks in place of the label words of its facts, one hairline, no frame), and the fixed pages and the state pages of Route in the same look. 0.6.0: select mode (a tap on a day selects a stop, a second opens it), the Menu on a long press and drawn again with the logo and the day number in the display face; the Stops list and the Next stop item are gone; a launch opens on the Menu, Home in focus. 0.7.0: Options, the planned ways to a stop on a tap of its Stop page, and the walk to the boarding point of the one picked; a tutorial of four pages once for each new version, and again from the Menu; the footer of Home reads long press Menu in place of Exit. 0.8.0: the glasses follow the plan strictly. A ride option (taxi, car, ride hail) opens as its facts, with `Pick up` when the plan names where, and never asks for a route or sends a position. A stop with no planned way is offered as a straight walk only when it lies within 3 km of the place before it and is not itself a ride; otherwise its page reads `Transport Not planned` and a tap is Next. Plan the ways in the app with Plan transport (`supabase/functions/fill-transport/DEPLOY.md`). 0.9.0: getting to where a planned ride begins. A way that names its boarding point (and until 0.10.0 a ride that names its pick-up) opens a Start page: the place is looked for by name round the stop before it in the plan (not round the wearer), and the page lists Walk up to 3 km and Transit and Drive from 1 km on; Walk and Drive open the route pages (a drive reads its roundabout exits), Transit opens facts, since the routing service documents no answer of a ride that could be read honestly. It needs `trip-route` deployed again (`supabase/functions/trip-route/DEPLOY.md`); against the function of 0.8.0 a Start page reads `Failed` over the facts of the way. 0.9.1: a ride from home or from the stay has no start to look up. 0.10.0: the ways to a stop held to what the plan supports, after an audit of a real filled trip. A ride (taxi, car, ride hail) never opens a Start page: it comes to the traveller, so its page is its facts with `Pick up`, and nothing is asked. A way whose stored mode is the name of a line is read from its label as public transport (`Train`, the line beside it), so its Start page finds the station. A flight shows no walk. A walk planned for a stop that is itself a journey is facts, with no reason row; a walk to a place that was reached by a ride is routed as any other, and such a place stays the place the next start is looked for round. Before a route to a planned way is asked for the page says how far off it lies (`Away`). A start is asked for once in a sitting. `Busy` says the limit and the time to ask again, `Failed` says `Service  No answer`, and the seconds in which no tap asks read `Retry  After 15 s`. The cost of a way is shown whole or as its first figure with a plus, never cut. Needs migration 031 and `trip-route` deployed again (`supabase/functions/trip-route/DEPLOY.md`); against the function of 0.9.1 everything on the glasses already holds, and the names the newer function matches better (macrons, joined words, a bus from a station) still read `Not found`. Also in 0.10.0, after an independent check: an errand filed as transport (a case stored, a check-out, a landing) is a place, not a journey, by the planner's own reading (`isJourneyStop`), so a walk to it is routed and the stop after it keeps its place of the plan; a train or a bus whose title joins two places with an arrow or a dash is a journey to the planner too; a start not found round the place of the plan offers one more find round the wearer under `Sends position`; a Start page holds the 15 second pause of a Route page and asks nothing while a busy function said when to ask again; and round a wearer more than 50 km from the stop no start is looked for (the page says how far off the stop lies).

## Update the copy on the Mac and reload by QR

The plugin runs from the copy of this folder on the Mac. That copy is a clone of the repository, so
it gets this version only after the work here is committed and pushed. Then, on the Mac, in the
clone: `git pull`, `cd g2`, `npm install` (the pins did not change), and run it as in step 3a.
Keep the address the same as last time: storage belongs to the address, and the same address is
what lets the link carry over without pasting. Deploy the function (step 1) in the same sitting.

## First run, in order

### 1. Deploy the updated calendar function, before the new plugin

The glasses read `<calendar link>.json?v=2`: a short list of trips (up to nine under way, the next
five, the last three that ended within 14 days: titles and dates only) and one whole trip; `&trip=<id>` asks for another listed
trip. A request without `v=2` is answered exactly as before, so a build already installed keeps
working. For 0.4.0, version 2 also carries the typical weather of each day, `lat` and `lng` of a stay and `tempUnit: "F"` (one read of the account's unit); 0.3.1 ignores them, so either order of deploy and upload works. No migration and no new secret. From the folder above:

    cd /home/dmgadmin/travel/dev && supabase functions deploy trip-calendar --no-verify-jwt

Until it is deployed the function ignores `v=2` and answers the old way. The plugin reads that too:
it shows the one automatic trip, and the Trips list holds only what is stored.

Then check it with your own link (Settings, Calendar, Copy link; change `.ics` to `.json`). Keep the
link out of shell history and logs: it is a key.

    curl -si -X OPTIONS "<link ending in .json>" | head -12
    curl -si "<link ending in .json>?v=2" | head -20

Expect `204`, then `200` with `access-control-allow-origin: *`, an `etag` and
`content-type: application/json`, and a body starting `{"v":2`.

### 2. Get an Even Hub developer account

1. Sign in at hub.evenrealities.com/login with the same account as the Even app on the phone.
2. Force quit the Even app and open it again. The Even Hub tab now has Scan QR.

### 3a. Run on the glasses by QR (quick, for trying it)

The phone and this computer must be on the same network (wifi, hotspot or Tailscale).

    npm install                  once, in this folder
    npm run dev:phone            the page on port 5174, open to the network
    npm run qr -- http://<the address of this computer on that network>:5174/

Scan the code in the Even Hub tab. `npm run dev:phone` is the only script that listens beyond this
computer; stop it when done. A QR build has no entry on the glasses menu and does not survive a
locked phone. Its storage belongs to that one address, so keep the address the same.

### 3b. Run as a Beta build (the one to travel with)

Beta is the only mode with an entry on the glasses menu, and the one meant to survive a locked phone.

    npm run pack                 writes app.json and trippy.ehpk
    npx evenhub login
    npx evenhub create trippy.ehpk --name "Trippy" --tagline "The day of your trip" --icon icon.png
    npx evenhub testers add <the email of your Even account>
    npx evenhub promote 0.7.0 --to beta

`icon.png` is in this folder (a plane): 24 by 24 pixels, each pixel transparent or #F4F4F4, lit pixels in 2 by 2
blocks. For a later version, raise `version` in `package.json` and `app.template.json`, pack, then
`npx evenhub upload trippy.ehpk -m "<what changed>"` and promote that version.

### 3c. The listing page

Developer name (Ty Chua), category (Travel), the plugin screenshots and the widget picture:
`listing/README.md` has every field, the files and the steps in order.

### 4. Link it

1. In Trippy: Settings, Calendar, turn the link on, Copy link.
2. In the Even app, open Trippy. Paste into "Trippy calendar link" and press Link glasses. The
   answer ("Link saved", or what was wrong) appears under the field. Unlink, under it, acts on the
   second press ("Confirm unlink"): it forgets the link and every stored trip.
3. The page should read Glasses Linked, the Trip, the Day, Shown Automatic, Synced, and Offline
   copy Saved.

Each QR address and each install mode has its own storage, so paste the link again after a change.
Booking references show only when "Show booking references" is on for the link in Settings.
The link now also shows the titles and dates of the other listed trips to whoever holds it.

### 5. Which trip

Automatic shows the trip under way, else the next to start. To show another, pick it under "Trip on
the glasses" on the phone page, or on the glasses: long press, Trips, tap. A chosen trip stays (a pin)
until it ends or leaves the list; choosing Automatic, or the trip automatic would show, clears it.
A trip that has already ended opens for that session only. The choice lives on the phone.

Offline, the list and two stored trips open; any other reads "Not stored". The trip a relaunch
would show (the pin, else the automatic one) keeps its place in storage while others are looked at.
Turning "Show booking references" off in Trippy also forgets a stored trip that still held them,
until it is read again.

### 6. Display settings and the Display test

Nothing of the new look was checked on the glasses before it was built, so each choice that depends
on the hardware has a switch on the phone page, kept in storage, applied at once:

| Setting | Values | Switch it when |
|---|---|---|
| Rail | Drawn, Dots | the rail pictures are slow, missing or out of line with the rows |
| Tap gap | 250 ms, 400 ms | one press moves two screens |
| Dim passed rows | On, Off | the dim rows cannot be read outdoors |
| Location | Off, On | you want the distance and direction to a stop (off until you switch it on; `LOCATION.md`) |
| Directions | Off, On | you want a walking route to a stop when you ask for one (off until you switch it on, and it needs Location; `LOCATION.md`) |
| Diagnostics | Off, On | you test a beta and a page reads No position: it sends how the phone answers, never a position (off until you switch it on; `LOCATION.md`) |

The rail also turns to dots by itself for the session after one failed picture or two slower than a
second. The Rail setting then shows Dots with "Dots, images failed" or "Dots, images slow" beside
its name (the Status says the same); the stored setting is still Drawn. Press Drawn to try pictures
again at once; otherwise the next launch tries them again.

"Display test" on the phone page puts six pages on the glasses; what it finds is listed under the
button and stays there after the test. Tap moves on (pages 1 to 4), double tap goes back a page
(pages 2 to 5); a swipe down on the last page, or "End test", ends it.

| Page | It answers | If the answer is no |
|---|---|---|
| 1 Brightness | Are "Level 0" to "Level 4" five different greys, and can level 1 be read outdoors (dim rows use 1, labels 2, another day 3, the rest 4)? Do the two boxes show two border greys? | Dim passed rows: Off |
| 2 Glyphs | Do macron vowels, kana, kanji, the three rail marks and the digits all draw? Does the Icons row show seven marks: a dot, two dots, a pair of triangles (up and down), a bar, a triangle, a double arrow and a cross? | note which row or mark is blank: names would lose those letters, and a footer or list its icon |
| 3 Rail | Do the pictures arrive (the footer reads "Images" and three times, each well under 1000 ms, never "Failed"), do the rail marks sit on their rows, and does the box edge cross the rail cleanly? | Rail: Dots |
| 4 Location | With Location on: does "Fix" read Yes, how long did the first fix take, and what are the accuracy and the heading (`LOCATION.md`)? | leave Location off: every screen is then as before |
| 5 List | A list of the firmware (the plugin no longer uses one). Does the focus start on "Next page", the first row (a tap there moves on)? After one focus move, does a tap read "Tapped" with "Row 1"? | note it only |
| 6 Taps | Press once, then double press, then press and hold. Is one press one "Tap" row? Does a hold read "Long press", then "Release", with no "Tap" row between or after them? | two "Tap" rows a few hundred ms apart for one press: Tap gap 400 ms |

### 7. Checks only the glasses and the phone can answer, most important first

1. The iPhone runs iOS 16.4 or later (older versions cannot load the page at all).
2. After the update the page reads Glasses Linked without pasting the link again.
3. The Display test above, all six pages. Then Location, the seven checks of `LOCATION.md`: when the Even app asks for the permission, first fix, accuracy indoors and in a station, heading at rest, the distance while walking, a refusal, battery, and the header range beside the clock. Then Directions, checks 8 to 13 there: the stream of readings on a walk with the phone locked, the send time of the map, the credit and the arrows at a glance, the POST from the Even app, Off route and Arrived on a real street.
4. Home at a one second glance while walking: the boxed stop and its countdown.
5. The plugin opens on the Menu with the focus on Home, and one tap there is Home. Tap, tap reaches the next stop; double tap is back on Home. A long press opens the Menu once, and its first item does not open by itself (else the values of `src/gate.js`). Swipe down walks tomorrow and on
   to "Last day" (a long today first shows its later page); swipe up walks back to Home; one
   swipe moves one page, and four quick flicks move four (two pages for one swipe, a flick that
   is lost, or a menu opening by itself after a swipe, means the gate of `src/gate.js` needs
   other values: 300 ms between swipes, 400 ms before a tap).
6. Double tap on Home shows the system exit dialog, and the dialog works. After choosing to
   stay, the rail pictures still arrive (if not, the rail turns to dots until the next launch).
7. The minute changes in place: no flicker when only the clock and the countdown change. On a
   stop, swipe to the next stop: the words change in place and the time follows, with no flicker of the whole page.
8. Trips: switch on the phone page, then on the glasses; then again in flight mode.
9. With the phone in flight mode, opening the plugin shows the trip under the broken sync mark (an arrow over a cross).
   Are the plane, the pips and the two sync marks sharp at their size, and do they arrive without
   a visible delay after the text? Do the marks of the Menu sit on their lines? Does the focus mark of a list follow each swipe at once?
10. Beta build: lock the phone for 30 minutes, then tap. The screens still answer, and the clock
    in the header is right or catches up.
11. After the Even app is force quit and opened again, the page still reads Offline copy Saved
    (not "this page only") and the chosen trip is still chosen.
12. Opening and closing the system menu over the plugin leaves the page whole.

### 8. The Dashboard card

The card on the Dashboard of the glasses, its preview by QR, its checks and its limits are in
[`DASHBOARD.md`](DASHBOARD.md).

## Develop

    npm run dev                  the page on port 5174, this computer only
    npm run sim                  the desktop simulator on that page

With an invented trip and no project:

    npm run mock                 a local feed on port 8787 (the codes are listed in dev/mock-feed.mjs)
    G2_FEED_ORIGIN=http://127.0.0.1:8787 npm run dev
    npx evenhub-simulator "http://localhost:5174/?link=<64 times the letter a>"

The mock serves three invented trips (one under way, one in 20 days, one ended) in feed version 2;
64 times the digit 1 gives the function as it answers before its deploy. The mock also answers the route request (`POST /functions/v1/trip-route`) with an invented walk, or a refusal picked by the first character of the code (`LOCATION.md`), and the
Dashboard card: `curl "http://127.0.0.1:8787/functions/v1/trip-calendar/widget.json?t=<64 times the letter a>"`.
The simulator cannot draw a widget. The page also takes `&rail=dots`, `&tapGap=400`, `&dim=false`,
`&location=true`, `&directions=true`, `&fix=<lat>,<lng>,<accuracy>,<heading>`, `&walk=<lat>,<lng>;<lat>,<lng>` (readings for the Route page, one every five seconds) and `&probe` (start the Display test), since the
simulator cannot press the phone page, and `&noface` (leave the display face out, to see the
large words in the face they fall back to). These work in the dev server only; a built plugin has no
such door. The dev server may read this folder and `../js/lib`, nothing else of the checkout. `app.json` is written from `app.template.json`
with the one allowed origin (from `../.env.local`) and is not committed. The same script
(`scripts/manifest.mjs`) writes `public/widget/manifest.json` from `widget.manifest.template.json`
with the card's endpoint on that origin; it is not committed either. `public/widget/layout.json`
holds the boxes and is; `node scripts/widget-samples.mjs` rewrites the sample card (`defaultData`
and `public/widget/fixture.json`) after a grid of `src/art-brand-grids.js` or a sample changes. Vite copies both to `dist/widget/`, and `npm run pack` packs them.

### The typeface

The large words (the time of a stop, the word of a fixed page or of a Route state page) are drawn
in Google Sans Flex, copyright the Google Sans Flex Authors, under the SIL Open Font License 1.1.
The licence text is `public/fonts/OFL.txt` and is packed with the plugin (`dist/fonts/OFL.txt`).
The file is `src/fonts/TrippyDisplay-Regular.woff2`, 8,360 bytes: the Regular of version 5.000
with the letters, digits and signs of U+0020 to U+007E only, a Modified Version in the words of
the licence. The plugin loads it under a family name of its own, "Trippy Display"; the product
and the listing do not carry the name of the font. Nothing is fetched: Vite puts the file into the
script as text (`?inline`), so it needs no network and no whitelisted origin.

The phone page sets its wordmark and titles in DM Serif Display, copyright Adobe and Google LLC,
under the same licence (`public/fonts/OFL-serif.txt`, packed as `dist/fonts/OFL-serif.txt`). The file is
`src/fonts/TrippySerif-Regular.woff2`, 15,748 bytes: the Latin file of version 17 from Google Fonts
with U+0020 to U+007E, U+00A0 to U+00FF and U+2019 only (`pyftsubset`, `kern` and `liga`, no hinting),
a Modified Version, loaded by `src/style.css` under the family name "Trippy Serif". Vite packs it
beside the page (`dist/assets/`): no request leaves the phone. A title in another script falls back to Georgia.
`node dev/phone-shots.mjs` writes pictures of the phone page in every state, dark and light, to `/tmp/phone-shots/round1`.

How the file was made, with fonttools (`fontTools.varLib.instancer`, then `fontTools.subset`), from
the variable font of the Google Fonts repository (`ofl/googlesansflex`): one instance at weight 400,
width 100, optical size 18, upright, not rounded; then only U+0020 to U+007E kept, with the `kern`
feature, without hinting, with the name records 0 to 7, 13 and 14 (the copyright and the licence
lines stay in the file), saved as woff2. Its SHA-256 is
`f658ba295709651f5099b98a2c2fea0b7463054f6a458134aeed282b2d6fd6e9`.

`src/face.js` loads it before the first page, waiting 400 ms at most. If it has not loaded by
then, or cannot load at all, the plugin starts as before and draws the large words in a narrow
system face in the same place and size; a face that arrives later draws the large word of the
page on screen once more, in place. Text containers are not touched by any of this: they are drawn by the firmware font.
A word with a letter outside the file (a macron vowel, kana) is drawn in the system face.

## Where things are

- `src/bridge.js` is the only file that imports the Even SDK, `src/measure.js` the only one that
  imports the font metrics, `src/canvas.js` the only one that touches a canvas; `src/main.js` alone
  imports the three. Everything else runs under the fake bridge of `src/test-kit.js`.
- `src/app.js` ties it together: which screen is up and what an input does. `src/nav.js` is the
  navigation as a pure stack of frames, `src/gate.js` says which inputs count; select mode is `src/select-rows.js` and `src/screen-select.js` (the lines of a day page in `src/day-lines.js`), the Menu `src/screen-menu.js` and `src/art-menu.js`; `src/choice.js` says which trip is shown; `src/data.js`
  holds the link, the list and the two stored trips and applies one read of the feed
  (`src/sync.js`); `src/store.js` reads and writes storage; `src/settings.js` the six settings; `src/diag.js` Diagnostics (what is noted, the one sanitiser, the POST); `src/position.js` asks the phone where it is; `src/app-sight.js` asks at once when the phone page is in front (1.1.9).
- Directions: `../js/lib/hud-route.js` reads the answer of the route function and makes the route ready,
  `../js/lib/hud-route-progress.js` follows the walk along it; `src/route-fetch.js` is the one request,
  `src/route.js` the state of the Route page, `src/app-route.js` its place in the app (the stream, the
  map throttle), `src/screen-route.js` and `src/art-route.js` the pages, the arrows and the map.
- Rides of a theme park stop (1.2.0, `LOCATION.md`): `../js/lib/hud-park.js` reads the answer of the park
  function and makes the rows, `src/park-fetch.js` is the one request (the stop and the link, no
  position), `src/rides.js` the state of the Rides page, `src/app-park.js` its place in the app,
  `src/screen-rides.js` the pages. A ride opens the Route page of Directions.
- `src/views.js` names the screens (`screen-*.js`), laid out from the model in
  `../js/lib/hud-model.js`; `src/render.js` draws them, text first, then the pictures
  (`src/images.js`). `src/probe.js` and `src/screen-probe.js` are the Display test.
- `src/layout.js` is the header and the footer every screen shares; `src/words.js` holds the words
  and the icon glyphs of the hints; `src/list-focus.js` the columns and the focus mark of a list;
  `src/art-icons.js` the 20 px marks of the rail, of the Menu and of the facts of a stop, `src/art-card.js` the column of
  marks of the Menu; `src/art-brand-grids.js` the pixel grids of the plane, the sync marks and the card's icons (the
  function draws the card's pictures from its own copy, held equal by `../js/lib/trip-widget-parity.test.js`).
- The Stop page, the fixed pages and the Route state pages: `src/screen-detail.js` and
  `src/screen-route.js` lay them out on the grid of `src/stop-look.js`; `src/stop-rows.js` says
  which fact stands where and under which mark, and cuts the facts into pages;
  `src/art-hero.js` draws the large word and the column of marks; `src/face.js` loads the display
  face (`src/fonts/`, licence in `public/fonts/OFL.txt`).
- Where a planned ride begins: `../js/lib/hud-start.js` (which ways are offered, the answer of a find), `src/start.js` (the one find and what it found, in memory), `src/screen-start.js` (the Start page); `src/app-route.js` wires them.
- The journey by public transport: `../js/lib/hud-transit.js` (the answer read with care, what the Journey page and a Step page say), `src/transit.js` (the one request and the journey held, in memory), `src/screen-transit.js` and `src/art-transit.js` (the pages and their pictures); `src/route-fetch.js` sends the request and `src/app-route.js` wires them.
- `src/phone.js` and `src/phone-view.js` are the phone page.
- Storage, in the Even app with a second copy in the page's own: `trippy.g2.link` (the only place
  the code of the link is kept), `trippy.g2.settings`, `trippy.g2.choice`, `trippy.g2.list`,
  `trippy.g2.trip.a` and `trippy.g2.trip.b`. Unlink clears all but the settings.
- `src/card.js` keeps the three bare values the Dashboard card is asked with, in the Even app's
  storage alone (`trippy.widget.t`, `.trip`, `.z`); `src/data.js` calls it after the load, a link,
  an unlink and every change of the pin. `scripts/widget-manifest.test.mjs` holds the widget files
  to the documented limits and to the answer of the function (`../supabase/functions/_shared/trip-widget.mjs`).
- The day and the day number are read in the zone of the trip; the clock, and what has passed, on
  the phone's own time. Keep the phone on automatic time zone.
