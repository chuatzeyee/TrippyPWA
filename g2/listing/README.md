# The Even Hub listing of Trippy

What the app page shows, where each part is set, and the files to use. The portal is
hub.evenrealities.com; the commands run in the `g2` folder of the clone on the Mac.

## The fields

| Field | Value | Where it is set | New version |
|---|---|---|---|
| Name | Trippy (must equal `name` in `app.json`) | `npx evenhub update --name`, or the portal | No |
| Tagline | The day of your trip | `npx evenhub update --tagline`, or the portal | No |
| Description | the text of `description.txt` (2000 allowed; `rules.test.js` checks the length and five of its sentences) | `npx evenhub update --description-file listing/description.txt`, or the portal, Edit description, About | No |
| Developer name | Ty Chua | portal only: Settings, Edit profile, "Developer name" (25 characters at most, public) | No |
| Category | Travel | portal only: the app, Edit description, Category | No |
| Tags | itinerary, trip planner, day plan, offline, dashboard card | portal only: the same box (5 at most, 20 characters each) | No |
| Icon | `../icon.png` (24 by 24, the plane) | `npx evenhub update --icon icon.png` | No |
| Plugin screenshots | the eight PNG files of this folder, in the order of their numbers (8 is the most the portal takes) | portal only: the app, Cover and screenshots, Add screenshots | No |
| Cover | one of Even's environments, your pick | portal only: the same box | No |
| Widget picture | drawn by the portal from `defaultData` of the widget manifest | not uploaded: the portal draws it at each upload (step F) | Yes |
| Widget icon | `../public/widget/icon.png` | in the package from 0.3.0 | Yes |
| Support contact | leave empty unless the owner wants one public | portal: Settings, Edit profile, "Contact email (Optional)" | No |
| Website | https://chuatzeyee.github.io/TrippyPWA/ | portal: Settings, Edit profile, "Website (Optional)" | No |

No contact address is on the listing: the description ends with the link to the privacy policy,
which says how to reach the operator. A contact email entered in the profile is public, and the
address of the site spells its account name, not "Ty Chua".

## The files

| File | What | For |
|---|---|---|
| `1-menu.png` | Menu, the page a launch opens on (after the tutorial of a new version): the trip, "Day 4 of 6", the next stop (20:30, Night walk in yukata), the items Home, All days, Trips, Tutorial | upload, first |
| `2-home.png` | Home: the day as a timeline, the next stop (20:30) boxed with its countdown and "About 2 km SE" | upload, second |
| `3-stop.png` | the Stop page of the next stop: "20:30" large, the name, the place, the distance, its three facts, Options in the footer | upload |
| `4-options.png` | Options of that stop: the row "Transit   From here" first, the mark on it, then the three planned ways (Walk, Bus 12, Yukiguni Line train) with time and cost | upload |
| `5-journey.png` | Journey, the public transport journey from here to that stop: "10 min" large, Leave 18:53 "In 4 min", Arrive 19:03, one ride, and three rows: a walk to Yudanaka, the ride with the line badge YK to Shibu Onsen, a walk to the stop. The stations have their Japanese names beside the Latin ones | upload |
| `6-step.png` | Step 2 of 3, the ride of that journey: "Ride", the badge YK under "Subway", "Leaves 18:57   3 min   1 stop", the strip of the journey (walk, ride, walk) with the ride marked, and Board, Toward, Alight, Arrives | upload |
| `7-route.png` | Route, the walk to that stop: the arrow of the first turn, "Left 170 m", "To go 1.9 km 25 min", the map outline, north up | upload |
| `8-days.png` | All days: the six days with dates, typical temperatures and titles, the mark on Today | upload |
| `description.txt` | the store description | `evenhub update --description-file` |
| `reference/widget-expected.png` | the sample card and its expanded view (top), the Add widget card (bottom) | to compare with the portal, never to upload. Drawn before 0.3.1: its wordmark still has cell outlines, the real one is plain letters |

The set of 1.1.3 (17 Dec 2026) replaces all eight: one sitting on the plugin at 1.1.3, the same
invented trip and moment as before (code 8, Mon 14 Dec, 18:49), every page reached by presses in the
simulator, none drawn by hand. `3-select.png` and `6-start.png` are gone; `5-journey.png` and
`6-step.png` are new, and Stop and Options moved up one number. The wearer now stands near Yudanaka,
about 1.5 km from the stop in a straight line (`fix=36.7410,138.4172,20,0`), so a ride makes sense:
Home and Stop say "About 2 km SE". The journey is invented, in the shape the route function answers
(source Transitous): leave 18:53, 4 min on foot to Yudanaka, the Yukiguni Line (badge YK, said to be
a subway) for one stop from 18:57 to 19:00, 3 min on foot, arrive 19:03. No such line runs there and
no timetable was read. The mock feed of the sitting was a copy of `../dev/mock-feed.mjs` kept outside
the checkout that also answers a body of version 3 with that journey; the mock of the checkout does
not answer one yet. The walk of Route was asked for where the wearer stands and shot 240 m further on
(`walk=36.7410,138.4172;36.7410,138.4172;36.73884,138.4172`), so its arrow is the first turn. Order
shot, one press about every 1.1 seconds: four clicks through the tutorial, `1-menu.png`; down, click,
`8-days.png`; click (Today), `2-home.png`; click, click, `3-stop.png`; click, up, `4-options.png`;
click (Transit, the Ready page), click (Ask), wait a second, `5-journey.png`; click, down,
`6-step.png`; double_click (Options), down, click (Walk, the Ready page), click (Ask), wait 13
seconds, `7-route.png`. The last picture was taken 36 seconds after the first press and a look at
Home afterwards still read 18:49. `8-days.png` came out byte for byte as the one of 1.0.0.

The set of 1.0.0 (15 Dec 2026) replaced the eight pictures above the line: one sitting on the plugin
at 1.0.0, the same invented trip and moment (code 8, Mon 14 Dec, 18:49), the commands below. Order
shot, one press about every 1.3 seconds: four clicks through the tutorial, `1-menu.png`; down, click,
`8-days.png`; click (Today), `2-home.png`; click, `3-select.png`; click, `4-stop.png`; click,
`5-options.png`; down, click, wait 2.5 seconds, `6-start.png`; click (Walk), `7-route.png`. The
notes and the table of presses that follow describe the sets of 0.6.0 and 0.7.0.

The eight screenshots are the raw answer of the simulator (`/api/screenshot/glasses`, simulator
0.9.5): 576 by 288, PNG, transparent background, one lit colour. That is what the portal accepts
and what the review asks for; a window capture or a picture flattened onto black is refused. The
portal takes eight screenshots at most (`SCREENSHOTS:8` in its public script, read 13 Dec 2026).
All eight are one invented trip at one moment (Shinshū winter, day 4 of 6, Mon 14 Dec, 18:49),
not a real trip. Six of them (1, 2, 3, 5, 6 and 8) were shot again on 0.7.0 for the new footers, the Options hint and the fourth item of the Menu; 4 and 7 did not change. They were first shot on 0.6.0 in one sitting with Location and Directions on and an
invented position. Home (its footer), `5-select.png` (in place of `5-stops.png`, a page that is
gone) and the Menu are new with 0.6.0; the five other pictures came out byte for byte as the set
of 0.5.1, shot at the same moment: those pages did not change. The Menu is the page a launch opens on, with its three items; shot again in that order, the seven other pictures came out byte for byte as before. The large time is smoothed at its edges, as every picture of the plugin is, and
the files still hold one colour (pure green, the level in the alpha channel, ten levels), so the
format check passes. The next stop is the same on all of them (Night walk in yukata, 20:30):
Home and Stop say "About 200 m NE", the straight line, and Route says 320 m to go along the
streets. The route is the invented walk of the development mock (`../dev/mock-feed.mjs`): three
streets with invented names, one in Japanese script; nothing was looked up and Geoapify was not
called. It was asked for 140 m south of the first corner and the wearer has since walked 240 m, to
a point 100 m along the second street, so the arrow is the turn into the third. Trips and
Days look as on 0.4.1, with the typical temperatures ("-7° to -2°") in Days and on the Menu. The header of Route and Steps has the name of the stop where the other pages
have the date and the pips.

The widget picture is not a file. At each upload the portal draws the card and the expanded view
from `defaultData` in `widget.manifest.template.json`; it was nearly empty because that held only
"Trippy", "Trip", "Syncing". It now holds an invented trip (Kyoto in spring) with the logo and the
icons, and the line "Sample card" where a real card says "As of". The same card is what the
Dashboard shows until the first answer of the function arrives. `public/widget/fixture.json` is the
same trip under way, for the Add widget card of the Even app.

## Steps, in order

A. The calendar function, first (the card's pictures come from it)

1. Commit and push the work, then on the Mac: `cd <your clone> && git pull`.
2. `supabase functions deploy trip-calendar --no-verify-jwt` from the folder above `g2`.
   Do steps F in the same sitting: an installed 0.2.0 card keeps its words and ignores the new
   keys, but it has no logo box, so its title is blank on the Not linked and no trip cards until
   0.3.0 or later is installed.

B. Look at what is there (changes nothing)

3. `cd g2 && npm install`
4. `npx evenhub login`
5. `npx evenhub self-check --json` and read `username`. Empty means no developer name yet.
6. `npx evenhub ls io.github.chuatzeyee.trippyglasses --verbose` and read the status of each build.
   If one reads Approved or Published, or a review is pending, do steps 12 and 13 in the portal
   (the CLI answers with code 1022 and exits 7).

C. Developer name (portal)

7. Open https://hub.evenrealities.com/login and sign in.
8. Settings, Edit profile.
9. "Developer name": `Ty Chua`. Contact email, Website and Bio are optional and public.
10. Confirm.
11. `npx evenhub self-check --json` now reads `"username": "Ty Chua"`.

D. Category, tags, description

12. Portal, My projects, Trippy, Edit description (or Add description): Category `Travel`; About:
    paste `listing/description.txt`; Tags as in the table above; Confirm.
13. Or the description alone from the terminal:
    `npx evenhub update --description-file listing/description.txt`. Category and tags have no
    command.

E. Plugin screenshots (portal)

14. Portal, Trippy, Cover and screenshots, Add screenshots.
15. Add the eight files, `listing/1-menu.png` to `listing/8-days.png`. Drag them into the order of
    their numbers: Menu first, Home second.
16. Pick one cover from the environments, wait until it has loaded (Confirm is grey until then),
    Confirm.

F. Version 0.7.0 (the widget picture and the widget icon come with it)

17. `npm run pack` writes `app.json`, `public/widget/manifest.json` and `trippy.ehpk`.
18. `ls dist/widget` shows `fixture.json`, `icon.png`, `layout.json`, `manifest.json`.
19. On the phone, before the upload: `npm run dev:phone`, then
    `npm run qr -- http://<address of the Mac>:5174/`; Even app, Even Hub, profile, Developer hub,
    Widget preview, scan (step 8 of `../README.md`). A sample picture the app cannot read makes the
    whole card vanish; if Card and Expanded show the logo and the icons, go on.
20. `npx evenhub upload trippy.ehpk -m "0.7.0 Options: the planned ways to a stop, and the walk to where the one you pick begins. A short tutorial on a new version"`
    The portal draws the widget picture at this moment. A version number cannot be used twice; the
    package is 0.7.0 (`version` in `package.json`).
21. `npx evenhub promote 0.7.0 --to beta`

G. Check on the phone

22. Update Trippy in the Even app and open its page: Developer Ty Chua, Category Travel, eight plugin
    screenshots (Route second), and the widget pictures (Card and Expanded) as the top row of
    `listing/reference/widget-expected.png`.

H. Only for a public release (Beta needs none of it)

23. Portal, the listing, Fill out privacy and terms: Developer name `Ty Chua`, and a contact email,
    telephone and address, all printed in the public policy.
24. Builds, the tag of the build, Public, Submit for review. It stays grey until every item of the
    checklist is done.

## New screenshots after a change of the screens

    npm run mock                                        the invented trips and the invented route, port 8787
    G2_FEED_ORIGIN=http://127.0.0.1:8787 npm run dev    the plugin, port 5174
    npx evenhub-simulator "http://localhost:5174/?link=<64 times the digit 8>&location=true&directions=true&fix=36.73233,138.42975,20,0&walk=36.73106,138.42863;36.73106,138.42863;36.73233,138.42975" --automation-port 9900
    curl -s http://127.0.0.1:9900/api/screenshot/glasses -o listing/8-menu.png

Code 8 is the long day of the winter trip among seventeen invented trips, its evening stop with
its facts and a place filled. `location=true`, `directions=true`, `fix=` and `walk=` are the
development doors of `../LOCATION.md`: both switches on, an invented position in place of the
phone's, and an invented walk for the Route page. `fix=` is where the wearer stands in the
pictures; `walk=` starts 240 m of walking back, stays there for two readings and then stands on `fix=`, so
the route is asked for at the start and the wearer is mid-walk ten seconds later. Shoot all
eight in one sitting, so they show one moment. Move with the simulator's own buttons, or
`curl -s -X POST -H 'content-type: application/json' -d '{"action":"click"}' http://127.0.0.1:9900/api/input`
(`click`, `double_click`, `up`, `down`, `long_press`, `long_press_release`). Keep each file as it comes. Never shoot a real trip.

The order the set of 0.6.0 was shot in, one press about every 1.3 seconds:

| File | Presses from the page before |
|---|---|
| `8-menu.png` | none: the page as it opens (the Menu of a launch: Home, All days, Trips, the focus on Home) |
| `1-home.png` | click (Home) |
| `6-stop.png` | click (select mode, on the next stop), click |
| `2-route.png` on 0.7.0 | click (Options, the one way of the stop is a walk, so Route opens at once); the rest as below |
| `2-route.png` | click (Route, the Ready page), click (Ask) within five seconds, then wait 15 seconds: the walk has reached `fix=` and the map has been sent again with the ring on the second street |
| `3-steps.png` | down |
| `5-select.png` | double_click (Home), click |
| `7-days.png` | double_click (Home), wait a second, long_press, long_press_release, click (All days) |
| `4-trips.png` | double_click (Home), wait a second, long_press, long_press_release, down, click |

Two things these commands do not give, and how the set got them:

- The hour. The clock is the computer's, read in Tokyo time. The set was shot with a development
  server that puts a small script before the plugin in `index.html`, moving `Date` so the page
  opens at 18:49:01 on Mon 14 Dec 2026; the plugin's own files were served unchanged, and the
  mock's clock was held at the same moment. Without it, shoot between 18:31 and 20:29 Tokyo time
  for the same next stop.
- One minute. The whole walk above takes about 50 seconds, and every picture must show the same
  clock: start it in the first seconds of a minute, by script, and look at the clock of the last
  picture. If the minute turned, shoot the whole set again.

## Not confirmed

- The portal was not opened. Field names come from its public script and the documents of
  5 Dec 2026; the names of the left menu (My projects, Settings) may read differently.
- That the widget picture was "wrong" because of the near empty `defaultData` is read from a
  published app, not seen on this listing.
- The Even app and the portal drawing the card's pictures (8 bit grey PNG) is unproven until
  step 19; the simulator cannot draw a widget.
- The screenshots come from the plugin on its development server (the built plugin has no door to
  link without the phone page); the source is the same as the build.
