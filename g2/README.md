# Trippy for Even Realities G2

A read-only plugin for the Even Hub. Three screens: Now (the rail of the day), Today (the rows of
the day as a list) and Stop detail (one row in full). Tap goes forward, double tap goes back, double
tap on Now opens the system exit dialog. It draws from a cached trip when there is no network.

It reads the trip from the private calendar link of Trippy (Settings, Calendar). One link serves the
calendar and the glasses: resetting it or turning it off in Settings unlinks both.

It is its own small site. It is not part of the PWA build, the service worker or the Pages deploy.
Its tests run with the root suite (`npm test` in the folder above).

## First run, in order

### 1. Deploy the updated calendar function

The glasses read `<calendar link>.json`, which the live function does not answer yet. Migration 029
must already be applied (the calendar link works in Settings). From the folder above:

    cd /home/dmgadmin/travel/dev && supabase functions deploy trip-calendar --no-verify-jwt

Then check it with your own link (Settings, Calendar, Copy link; change `.ics` to `.json`). Keep the
link out of shell history and logs: it is a key.

    curl -si -X OPTIONS "<link ending in .json>" | head -12
    curl -si "<link ending in .json>" | head -20

Expect `204`, then `200` with `access-control-allow-origin: *`, an `etag` and
`content-type: application/json`. Until this is done the plugin shows "Sync failed".

### 2. Get an Even Hub developer account

1. Sign in at hub.evenrealities.com/login with the same account as the Even app on the phone.
2. Force quit the Even app and open it again. The Even Hub tab now has Scan QR.

### 3a. Run on the glasses by QR (quick, for trying it)

The phone and this computer must be on the same network (wifi, hotspot or Tailscale).

    npm install                  once, in this folder
    npm run dev:phone            the page on port 5174, open to the network
    npm run qr -- --ip <the address of this computer on that network>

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

`icon.png` is not made yet: 24 by 24 pixels, each pixel transparent or #F4F4F4, lit pixels in 2 by 2
blocks. For a later version, raise `version` in `package.json` and `app.template.json`, pack, then
`npx evenhub upload trippy.ehpk -m "<what changed>"` and promote that version.

### 4. Link it

1. In Trippy: Settings, Calendar, turn the link on, Copy link.
2. In the Even app, open Trippy. Paste into "Trippy calendar link" and press Link glasses.
3. The page should read Glasses Linked, the Trip, the Day, Synced, and Offline copy Saved.

The Trip row shows which plan was chosen: the one under way, else the next to start, among every
dated plan of the account. A plan dated before the real trip is shown first; delete it or wait.
Each QR address and each install mode has its own storage, so paste the link again after a change.
Booking references show only when "Show booking references" is on for the link in Settings.

### 5. Checks only the glasses and the phone can answer, most important first

1. The iPhone runs iOS 16.4 or later (older versions cannot load the page at all).
2. After linking, the page reads Offline copy Saved (not "this page only"), and still does after
   the Even app is force quit and opened again.
3. With the phone in flight mode, opening the plugin shows the trip, marked Sync failed.
4. Beta build: lock the phone for five minutes, then tap. The screens still answer, and the clock
   in the header is right or catches up.
5. On Today, a tap opens the focused row (the plugin waits for the list's own tap event).
6. Double tap on Now shows the system exit dialog, and the dialog works. After leaving, nothing of
   Trippy comes back by itself; opening it again from the glasses menu draws Now.
7. One tap moves one screen (not two), and a double tap moves back one level (not two).
8. Japanese names: macron vowels, kana and kanji draw. A "?" marks a glyph the font lacks.
9. Long lines do not wrap or scroll: no row of Now or Stop detail spills onto the next.
10. The times column lines up with the rail, including rows with no time.
11. Opening and closing the system menu over the plugin leaves the page whole.
12. The dim footer line is readable outdoors.

## Develop

    npm run dev                  the page on port 5174, this computer only
    npm run sim                  the desktop simulator on that page

With an invented trip and no project:

    npm run mock                 a local feed on port 8787 (the codes are listed in dev/mock-feed.mjs)
    G2_FEED_ORIGIN=http://127.0.0.1:8787 npm run dev
    npx evenhub-simulator "http://localhost:5174/?link=<64 times the letter a>"

`?link=` works in the dev server only; a built plugin has no such door. The dev server may read this
folder and `../js/lib`, nothing else of the checkout. `app.json` is written from `app.template.json`
with the one allowed origin (from `../.env.local`) and is not committed.

## Where things are

- `src/bridge.js` is the only file that imports the Even SDK; `src/measure.js` the only one that
  imports the font metrics. Everything else runs under the fake bridge of `src/test-kit.js`.
- `src/app.js` holds the link, the cache and the navigation; `src/screens.js` lays the pages out
  from the model in `../js/lib/hud-model.js`; `src/render.js` draws them.
- The trip is kept under one key in the Even app's storage, with a second copy in the page's own.
- The day and the day number are read in the zone of the trip; the clock, and what has passed, on
  the phone's own time. Keep the phone on automatic time zone.
