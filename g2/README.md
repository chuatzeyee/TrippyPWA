# Trippy for Even Realities G2

A read-only plugin for the Even Hub. Now is the rail of today: the passed rows dim, the next stop
boxed with its countdown. Tap opens a menu (Next stop, Tomorrow or Next day, Stops, All days,
Trips); double tap goes back, on another day straight to today, and on today's Now it opens the
system exit dialog. It draws from the stored trips when there is no network.

| From Now | Presses |
|---|---|
| Next stop in full | tap, tap |
| Tomorrow | tap, one focus move, tap |
| The day after, from any other day | tap, tap |
| Any day | tap, All days, tap |
| Back to today | double tap |
| Another trip | tap, Trips, tap |

It reads the trip from the private calendar link of Trippy (Settings, Calendar). One link serves the
calendar and the glasses: resetting it or turning it off in Settings unlinks both.

It is its own small site. It is not part of the PWA build, the service worker or the Pages deploy.
Its tests run with the root suite (`npm test` in the folder above).

## What changed since the first version

The first version drew plain text screens of one trip. This one is a redesign:

| Part | Now |
|---|---|
| Now | header with state word, date, "Day N of M", day pips and clock; time column; drawn rail with a mark per row; passed rows dim; next stop boxed with its countdown; footer with hints, trip name and Synced |
| Other days | any day of the trip as the same rail, nothing passed, nothing boxed |
| Menu | tap on a day view: Next stop, Tomorrow or Next day, Stops, All days, Trips, beside a card of the day |
| Stop detail | large time, countdown pill, title and facts, then only the pairs the frame does not already say |
| Trips | a list on the glasses and a picker on the phone page; the choice lives on the phone |
| Feed | version 2 of the calendar function: a short trip list and one whole trip (step 1 below) |
| Storage | new keys; the link and trip of the first version carry over by themselves |
| Pictures | the rail, the pips and the large time are small pictures made in the page; text always goes first |
| Fallbacks | three settings on the phone page (step 6), since nothing was checked on hardware |
| Display test | five pages for the hardware checks, started from the phone page (step 6) |
| Phone page | each answer stands beside what caused it; Unlink sits under the link and asks twice |

## Update the copy on the Mac and reload by QR

The plugin runs from the copy of this folder on the Mac. That copy is a clone of the repository, so
it gets this version only after the work here is committed and pushed. Then, on the Mac:

    cd <your clone>              the folder that holds g2
    git pull
    cd g2
    npm install                  the pins did not change; this only makes sure
    npm run dev:phone            the page on port 5174, open to the network
    npm run qr -- http://<the address of the Mac on that network>:5174/

Scan the code in the Even Hub tab, as before. Keep the address the same as last time: storage
belongs to the address, and the same address is what lets the link carry over without pasting.
The function (step 1) can be deployed before or after; deploy it first to get the Trips list.

## First run, in order

### 1. Deploy the updated calendar function, before the new plugin

The glasses read `<calendar link>.json?v=2`: a short list of trips (up to nine under way, the next
five, the last three that ended within 14 days: titles and dates only) and one whole trip; `&trip=<id>` asks for another listed
trip. A request without `v=2` is answered exactly as before, so a build already installed keeps
working. No migration and no new secret. From the folder above:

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
    npx evenhub promote 0.1.0 --to beta

`icon.png` is in this folder (a plane): 24 by 24 pixels, each pixel transparent or #F4F4F4, lit pixels in 2 by 2
blocks. For a later version, raise `version` in `package.json` and `app.template.json`, pack, then
`npx evenhub upload trippy.ehpk -m "<what changed>"` and promote that version.

A link made with the first version carries over: on its first launch the new build moves the stored
link and trip to its new keys, so nothing has to be pasted again (same address or same install).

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

The rail also turns to dots by itself for the session after one failed picture or two slower than a
second. The Rail setting then shows Dots with "Dots, images failed" or "Dots, images slow" beside
its name (the Status says the same); the stored setting is still Drawn. Press Drawn to try pictures
again at once; otherwise the next launch tries them again.

"Display test" on the phone page puts five pages on the glasses; what it finds is listed under the
button and stays there after the test. Tap moves on; a swipe down on the last page, or "End test",
ends it.

| Page | It answers | If the answer is no |
|---|---|---|
| 1 Brightness | Are "Level 0" to "Level 4" five different greys, and can level 1 be read outdoors (dim rows use 1, labels 2, another day 3, the rest 4)? Do the two boxes show two border greys? | Dim passed rows: Off |
| 2 Glyphs | Do macron vowels, kana, kanji, the three rail marks and the digits all draw? | note which row is blank: names would lose those letters |
| 3 Rail | Do the pictures arrive (the footer reads "Images" and three times, each well under 1000 ms, never "Failed"), do the rail marks sit on their rows, and does the box edge cross the rail cleanly? | Rail: Dots |
| 4 List | Does the focus start on "Row 1", and does a tap on another row read "Tapped" with that row? "Next page" moves on. | note where it starts: "tap, tap reaches the next stop" depends on it |
| 5 Taps | Press once, then double press. Is one press one "Tap" row? | two "Tap" rows a few hundred ms apart for one press: Tap gap 400 ms |

Tap moves on from pages 1 to 3 (page 3 says "Tap Next" in its footer), double tap goes back a page
on pages 2 to 4, and a swipe down on page 5 ends the test.

### 7. Checks only the glasses and the phone can answer, most important first

1. The iPhone runs iOS 16.4 or later (older versions cannot load the page at all).
2. After the update the page reads Glasses Linked without pasting the link again.
3. The Display test above, all five pages.
4. Now at a one second glance while walking: the boxed stop and its countdown.
5. Tap, tap reaches the next stop; tap, move, tap reaches tomorrow; double tap is back on today.
6. Double tap on today's Now shows the system exit dialog, and the dialog works. After choosing to
   stay, the rail pictures still arrive (if not, the rail turns to dots until the next launch).
7. The minute changes in place: no flicker when only the clock and the countdown change.
8. Trips: switch on the phone page, then on the glasses; then again in flight mode.
9. With the phone in flight mode, opening the plugin shows the trip, marked Sync failed.
10. Beta build: lock the phone for 30 minutes, then tap. The screens still answer, and the clock
    in the header is right or catches up.
11. After the Even app is force quit and opened again, the page still reads Offline copy Saved
    (not "this page only") and the chosen trip is still chosen.
12. Opening and closing the system menu over the plugin leaves the page whole.

## Develop

    npm run dev                  the page on port 5174, this computer only
    npm run sim                  the desktop simulator on that page

With an invented trip and no project:

    npm run mock                 a local feed on port 8787 (the codes are listed in dev/mock-feed.mjs)
    G2_FEED_ORIGIN=http://127.0.0.1:8787 npm run dev
    npx evenhub-simulator "http://localhost:5174/?link=<64 times the letter a>"

The mock serves three invented trips (one under way, one in 20 days, one ended) in feed version 2;
64 times the digit 1 gives the function as it answers before its deploy. The page also takes
`&rail=dots`, `&tapGap=400`, `&dim=false` and `&probe` (start the Display test), since the
simulator cannot press the phone page. These work in the dev server only; a built plugin has no
such door. The dev server may read this
folder and `../js/lib`, nothing else of the checkout. `app.json` is written from `app.template.json`
with the one allowed origin (from `../.env.local`) and is not committed.

## Where things are

- `src/bridge.js` is the only file that imports the Even SDK, `src/measure.js` the only one that
  imports the font metrics, `src/canvas.js` the only one that touches a canvas; `src/main.js` alone
  imports the three. Everything else runs under the fake bridge of `src/test-kit.js`.
- `src/app.js` ties it together: which screen is up and what an input does. `src/nav.js` is the
  navigation as a pure stack of frames; `src/choice.js` says which trip is shown; `src/data.js`
  holds the link, the list and the two stored trips and applies one read of the feed
  (`src/sync.js`); `src/store.js` reads and writes storage; `src/settings.js` the three settings.
- `src/views.js` names the screens (`screen-*.js`), laid out from the model in
  `../js/lib/hud-model.js`; `src/render.js` draws them, text first, then the pictures
  (`src/images.js`). `src/probe.js` and `src/screen-probe.js` are the Display test.
- `src/phone.js` and `src/phone-view.js` are the phone page.
- Storage, in the Even app with a second copy in the page's own: `trippy.g2.link` (the only place
  the code of the link is kept), `trippy.g2.settings`, `trippy.g2.choice`, `trippy.g2.list`,
  `trippy.g2.trip.a` and `trippy.g2.trip.b`. Unlink clears all but the settings.
- The day and the day number are read in the zone of the trip; the clock, and what has passed, on
  the phone's own time. Keep the phone on automatic time zone.
