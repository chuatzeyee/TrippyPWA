# Trippy for Even Realities G2

A read-only plugin for the Even Hub. Home is the rail of today: the passed rows dim, the next stop
boxed with its countdown. Swipe walks through the days, tap opens a menu, double tap goes home. It
draws from the stored trips when there is no network. A day shows its typical temperatures ("-9° to -3°", a seasonal estimate) in All days, on the Menu (beside a thermometer) and, on trips without pips, in the header. With Location switched on (off by default) a stop with coordinates shows "About 400 m NE" or "Here" on its Stop page and on Home. With Directions switched on too (off by default), a tap on such a stop opens Route: on a tap on Ask the glasses show a walking route to the stop, an arrow for the next turn with its distance, the distance and time left, a map outline and the steps. The position leaves the phone only for that request (`LOCATION.md`). Powered by Geoapify, map data (c) OpenStreetMap contributors.

## Gestures: four rules

1. Swipe moves through time. On a day: the rest of this day when it is longer than the screen, then
   the next day (down) or the previous day (up). On a stop: the rest of this stop, then the next or
   previous stop of the day. On a list: the focus mark, one row a swipe (the plugin draws the lists
   and the mark itself; a list longer than eight rows turns its page when the mark passes the end).
2. Tap opens. On a day: the menu (Next stop on Home, Home on any other page; then Stops, All days,
   Trips). On a list: the focused item. On a stop: forward, the same as swipe down.
3. Double tap always lands on a day page. From a menu, a list or a stop it closes to the day under
   it (Back; a stop over Home says Home, since that is where it lands, whichever list it was
   opened from); from any day page that is not Home it goes Home; on Home it asks to exit.
4. Ends stop quietly and say so: "First day", "Last day", "First stop", "Last stop" stand in the
   footer as a fact, after the hints. The swipe word stays first at an end, because the other way
   still moves. Nothing wraps and no gesture writes anything.

| Screen | Tap | Double tap | Swipe down | Swipe up | At an end |
|---|---|---|---|---|---|
| Home | Menu | Exit dialog | next page of today, else tomorrow | earlier page of today, else the last page of yesterday | "First day" or "Last day" as a footer fact; "One day" in place of the swipe hint on a trip of one day and one page |
| Any other day page | Menu | Home | next page, else the next day | earlier page, else the last page of the day before | the same |
| Menu, Stops, All days, Trips | opens the focused item | back to the day page | moves the focus | moves the focus | none |
| Stop | the same as swipe down | back to the day page | next page of the stop, else the next stop of the day | earlier page, else the last page of the stop before | "First stop" or "Last stop" as a footer fact, "One stop" in place of the swipe hint; a tap on the last does nothing |
| No trip, sync failed, not stored | reads the feed again (the hint reads Sync, or Retry after a read failed) | Exit dialog | nothing | nothing | none |
| Not linked | nothing to read, no hint | Exit dialog | nothing | nothing | none |

Home is at most two double taps away from anywhere, the exit dialog at most three. A swipe counts
once in 300 ms and a tap within 400 ms of a swipe is dropped, so one gesture reported twice moves
one page, and flicks made one after another all count. A swipe that moved the day reads the feed
again once the page is drawn, at most once a minute.

Today is cut into pages only when it must be. Home is the now window of eight lines; one or two
passed rows with no room are not a page of their own (they stay in Stops and in the stops a swipe
walks through), and the last passed row gives way when the rest of the day then fits whole. So on
most days one swipe up from Home is yesterday and one swipe down is tomorrow.

The Stops list starts with the next stop (the rows that have passed follow, marked "Earlier"); a
stop page counts and swipes in the order of the day, as the rail of the day shows it.

Every screen says where you are, first word of the header:

| Screen | Header |
|---|---|
| Home | Home, the date, "Day 2 of 6" |
| Another day, or another page of today | "Tomorrow", "In 2 days", "Yesterday", "Today", then the date and the day number |
| Menu | Menu, then the day it acts on |
| Stops | "Stops 8", then the day |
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
so Home reads (triangles) Days, (dot) Menu, (two dots) Exit, then the trip name. The three hints
never give way, on a list either. When a day footer is too wide these go, first to last: the trip
name down to its first word, the end mark, that first word, the page, how far off the trip is. On
a list the counts go first, then the page. The tap hint is left out only where a tap does nothing:
the last stop, and a trip that is not stored while offline.

The lists are columns that line up from row to row:

| List | Columns |
|---|---|
| Trips | the title (cut at a whole word; the column is as wide as the widest title needs), the first day, where it stands: "Day 2 of 6", "In 20 days", "Ended 10 Dec" or "Not stored" |
| All days | "Day 3" or "Today", the date, the title of the day; it opens on the day on screen |
| Stops | the time, the title with its first fact, and on today "Next" or "Earlier"; the focus stays on the same stop when a stop passes and the rows reorder |
| Menu | the items, beside the card of the day: an icon and a value on each line (a suitcase the trip, a calendar the day and its date, a thermometer the typical range, a pin the time of the next stop with its name on the line under it, two stops on a piece of the rail the count of stops still ahead) |

With Rail set to Dots, or after a picture failed, no page has a picture: the header starts with the
word Trippy, a glyph before the time stands for the sync mark (a double arrow, or a cross), and
the card of the Menu has the words Trip, Day, Typical, Next and Ahead where its icons were.

| From Home | Presses |
|---|---|
| Next stop in full | tap, tap |
| Tomorrow | swipe down (once more for each later page of a long today) |
| Any day | tap, All days, tap |
| Back home | double tap, or tap, tap from another day |
| Another trip | tap, Trips, tap |

It reads the trip from the private calendar link of Trippy (Settings, Calendar). One link serves the
calendar and the glasses: resetting it or turning it off in Settings unlinks both. The plugin is
its own small site, not part of the PWA build, the service worker or the Pages deploy; its tests
run with the root suite (`npm test` in the folder above).

## What changed since the first version

The first version drew plain text screens of one trip. The second was a redesign: the rail of the
day, other days a swipe away, the menu, stop detail, the Trips list, feed version 2, pictures and
the Display test. 0.2.0 added the Dashboard card (step 8). 0.3.0 is the branding: the Trippy plane
in every header and the logo on the card, icon hints in the footer, lists in columns, and a sync
mark in place of the word. 0.4.0: typical temperatures of a day, and the distance to a stop behind the Location switch (`LOCATION.md`). 0.4.1: the card of the Menu has icons in place of its label words. 0.5.0: Directions, a walking route to a stop of any trip, asked for on the glasses (`LOCATION.md`); it needs the `trip-route` server function, and reads `Not set up` until the owner has given that function a Geoapify key.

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
    npx evenhub promote 0.5.0 --to beta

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
the glasses" on the phone page, or on the glasses: tap, Trips, tap. A chosen trip stays (a pin)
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
| 6 Taps | Press once, then double press. Is one press one "Tap" row? | two "Tap" rows a few hundred ms apart for one press: Tap gap 400 ms |

### 7. Checks only the glasses and the phone can answer, most important first

1. The iPhone runs iOS 16.4 or later (older versions cannot load the page at all).
2. After the update the page reads Glasses Linked without pasting the link again.
3. The Display test above, all six pages. Then Location, the seven checks of `LOCATION.md`: when the Even app asks for the permission, first fix, accuracy indoors and in a station, heading at rest, the distance while walking, a refusal, battery, and the header range beside the clock. Then Directions, checks 8 to 13 there: the stream of readings on a walk with the phone locked, the send time of the map, the credit and the arrows at a glance, the POST from the Even app, Off route and Arrived on a real street.
4. Home at a one second glance while walking: the boxed stop and its countdown.
5. Tap, tap reaches the next stop; double tap is back on Home. Swipe down walks tomorrow and on
   to "Last day" (a long today first shows its later page); swipe up walks back to Home; one
   swipe moves one page, and four quick flicks move four (two pages for one swipe, a flick that
   is lost, or a menu opening by itself after a swipe, means the gate of `src/gate.js` needs
   other values: 300 ms between swipes, 400 ms before a tap).
6. Double tap on Home shows the system exit dialog, and the dialog works. After choosing to
   stay, the rail pictures still arrive (if not, the rail turns to dots until the next launch).
7. The minute changes in place: no flicker when only the clock and the countdown change.
8. Trips: switch on the phone page, then on the glasses; then again in flight mode.
9. With the phone in flight mode, opening the plugin shows the trip under the broken sync mark (an arrow over a cross).
   Are the plane, the pips and the two sync marks sharp at their size, and do they arrive without
   a visible delay after the text? Do the icons of the Menu card sit on their lines? Does the focus mark of a list follow each swipe at once?
10. Beta build: lock the phone for 30 minutes, then tap. The screens still answer, and the clock
    in the header is right or catches up.
11. After the Even app is force quit and opened again, the page still reads Offline copy Saved
    (not "this page only") and the chosen trip is still chosen.
12. Opening and closing the system menu over the plugin leaves the page whole.

### 8. The Dashboard card

A card for the Dashboard of the glasses (the screen with the clock): the trip, and what is left.
The Even app draws it, not this plugin. Every 5 minutes the app asks
`<project>/functions/v1/trip-calendar/widget.json` and adds three values the plugin keeps in the
app's storage: the code of the link (`trippy.widget.t`), the pinned trip (`trippy.widget.trip`)
and the zone of the phone (`trippy.widget.z`). It needs Even app 2.5.0 or later; `app.json` says so.

| When | Card (352 by 288) | Expanded (576 by 288) |
|---|---|---|
| Before the trip | Starts, To book, then Book by (else Overdue, Stays or Flights) | the same facts on one line, then up to five rows still to book |
| During the trip | Day, Next (or Tomorrow), Left (stops today, days after today) | the next stops by time, then Tonight or Check in |
| Up to 14 days after | Ended, Days | the same |
| No trip, or not linked | Trip None upcoming, or Glasses Not linked with the two steps | the same |

Every card ends with "As of" and the time it was made. The Even app keeps the last card when it
cannot fetch and marks nothing, so that line and the clock of the Dashboard beside it are the only
way to see that a card is old. Times, titles and place names only: never a booking reference,
even with "Show booking references" on, and never an address or a note.

**Deploy first, and upload 0.3.0 in the same sitting.** The card is one more path of the calendar
function (step 1, the same command), and from 0.3.0 its logo and icons come from it. A 0.2.0 card
keeps its words after the deploy but has no logo box, so its title is blank on the Not linked and
no trip cards until 0.3.0 is installed. After the deploy:

    curl -s "<project>/functions/v1/trip-calendar/widget.json?t=<64 times the digit 0>"
    curl -s "<project>/functions/v1/trip-calendar/widget.json?t=<the code of your link>&z=Asia/Singapore"

Expect `"state":"not-linked"` for the first and your trip for the second. The code is the 64
characters before `.ics` in the calendar link. Keep it out of shell history.

**Add it, as a Private build** (the way to keep it):

1. `npm run pack`, then `npx evenhub upload trippy.ehpk -m "Dashboard card"` (or upload the file
   under Builds at hub.evenrealities.com). It lands under Private builds.
2. On the phone: Even app, Even Hub tab, Me, Apps, Private builds, Install. An installed Beta
   build of the same app wins over a Private one: if 0.2.0 is installed as Beta, promote 0.3.0 to
   Beta instead (`npx evenhub promote 0.5.0 --to beta`) and update.
3. Open Trippy in the Even app once. The Status reads `Dashboard card   Ready`. If the phone was
   not linked in this install mode, paste the calendar link first (step 4). Close the page: that
   is when the Even app reads the three values.
4. Even app home, Dashboard, turn Widgets on, tap the widgets card, Add widget, Trippy. The
   Dashboard has five slots, shared with the built-in widgets.
5. On the glasses, open the Dashboard and swipe to the Trippy card if another one is shown.

**Or look at it first by QR** (Widget preview, nothing to upload):

1. `npm run dev:phone` and `npm run qr -- http://<the address of this computer>:5174/`, as in 3a.
   `dev:phone` writes `public/widget/manifest.json` first.
2. Even app, Even Hub, profile, Developer hub, Widget preview, scan. It shows Card and Expanded,
   the packed first paint (an invented trip, marked "Sample card") and then the live card. Reload fetches again; the
   settings button opens the phone page; Add to Dashboard puts it on the glasses.
3. A preview has its own storage, kept by the full address: open the phone page from the preview's
   settings button and paste the link there. Keep the address, port and trailing slash the same.

The preview by QR is for layout, wrapping, first paint and Reload after an edit; only the Private
build proves the package, the 5 minute refresh and a locked phone.

Afterwards: a trip picked under "Trip on the glasses" moves the card to it (a trip that has ended
is opened for the session only and does not). Unlink empties the code and the card reads Not
linked at its next fetch; resetting or turning off the link in Trippy does the same with nothing
to do on the phone. `Dashboard card   Not saved` means the Even app refused the values; `Not
cleared`, after Unlink, means the code is still in the app's storage: press Link and Unlink again,
or reset the link in Trippy.

**Checks only the glasses and the phone can answer, in order** (note the app and firmware versions).

1. Does Trippy appear under Add widget after a Private install? A bad declaration can leave it
   absent with no error.
2. Is the card visible with no touch, or does it need a swipe each time? Does the Dashboard
   remember the last card shown?
3. Does the system draw an app name or title on the card? If so the title line is doubled and the
   boxes of `public/widget/layout.json` need to move down.
4. Text fit: do "Tomorrow" in the label column and "In 31 days   Wed 13 Jan" in the value column
   fit on one line? Does a long title lose its tail cleanly at the box edge?
5. Do two-line values wrap inside their boxes, and does a third line stay hidden?
6. Blanks: when a line drops on the next fetch, is the old text cleared (a single space is sent)?
7. Japanese and accented names in titles: drawn, blank or a box?
8. First paint: is the sample ("Sample card") shown, and for how long? Do the logo and the icons
   draw on both views, and do the two icon strips of the expanded view sit on their rows?
9. Refresh: does "As of" advance every 5 minutes with the Even app open? After 60 minutes with
   the phone locked? With the app in the background? After the glasses restart?
10. With the phone in flight mode: does the last card stay, and is the old "As of" time enough to
    notice?
11. Not linked: after Unlink on the phone page, and after turning the link off in Trippy
    Settings, does the card change to Not linked within one poll?
12. Trip choice: after picking another trip on the phone page, does the card follow?
13. Does the phone page still open and work with the widget on the Dashboard (two readers of the
    same storage)?
14. On a trip day: is the next stop right at the local time, including the day of departure?
15. Which trip leads today: the automatic one is chosen by date alone. Pick the trip on the phone
    page if the card shows the wrong one.

Known limits. The code of the link travels in the query of each request (the calendar link
carries it in its path already); a leak is undone only by resetting the link, which also resets
the calendar. An install that is not linked still asks every 5 minutes; that request reads no
database. During a trip the clock is read in the zone of the trip, so on the day of departure
and on a trip across zones "Next" can be off by the difference. The card counts the checklist
only: trains, luggage and entry requirements are not on it.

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
simulator cannot press the phone page. These work in the dev server only; a built plugin has no
such door. The dev server may read this folder and `../js/lib`, nothing else of the checkout. `app.json` is written from `app.template.json`
with the one allowed origin (from `../.env.local`) and is not committed. The same script
(`scripts/manifest.mjs`) writes `public/widget/manifest.json` from `widget.manifest.template.json`
with the card's endpoint on that origin; it is not committed either. `public/widget/layout.json`
holds the boxes and is; `node scripts/widget-samples.mjs` rewrites the sample card (`defaultData`
and `public/widget/fixture.json`) after a grid of `src/art-brand-grids.js` or a sample changes. Vite copies both to `dist/widget/`, and `npm run pack` packs them.

## Where things are

- `src/bridge.js` is the only file that imports the Even SDK, `src/measure.js` the only one that
  imports the font metrics, `src/canvas.js` the only one that touches a canvas; `src/main.js` alone
  imports the three. Everything else runs under the fake bridge of `src/test-kit.js`.
- `src/app.js` ties it together: which screen is up and what an input does. `src/nav.js` is the
  navigation as a pure stack of frames; `src/choice.js` says which trip is shown; `src/data.js`
  holds the link, the list and the two stored trips and applies one read of the feed
  (`src/sync.js`); `src/store.js` reads and writes storage; `src/settings.js` the five settings; `src/position.js` asks the phone where it is.
- Directions: `../js/lib/hud-route.js` reads the answer of the route function and makes the route ready,
  `../js/lib/hud-route-progress.js` follows the walk along it; `src/route-fetch.js` is the one request,
  `src/route.js` the state of the Route page, `src/app-route.js` its place in the app (the stream, the
  map throttle), `src/screen-route.js` and `src/art-route.js` the pages, the arrows and the map.
- `src/views.js` names the screens (`screen-*.js`), laid out from the model in
  `../js/lib/hud-model.js`; `src/render.js` draws them, text first, then the pictures
  (`src/images.js`). `src/probe.js` and `src/screen-probe.js` are the Display test.
- `src/layout.js` is the header and the footer every screen shares; `src/words.js` holds the words
  and the icon glyphs of the hints; `src/list-focus.js` the columns and the focus mark of a list;
  `src/art-icons.js` the 20 px marks of the rail and of the Menu card, `src/art-card.js` the icon
  column of that card; `src/art-brand-grids.js` the pixel grids of the plane, the sync marks and the card's icons (the
  function draws the card's pictures from its own copy, held equal by `../js/lib/trip-widget-parity.test.js`).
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
