# The Even Hub listing of Trippy

What the app page shows, where each part is set, and the files to use. The portal is
hub.evenrealities.com; the commands run in the `g2` folder of the clone on the Mac.

## The fields

| Field | Value | Where it is set | New version |
|---|---|---|---|
| Name | Trippy (must equal `name` in `app.json`) | `npx evenhub update --name`, or the portal | No |
| Tagline | The day of your trip | `npx evenhub update --tagline`, or the portal | No |
| Description | the text of `description.txt` (1601 characters, 2000 allowed) | `npx evenhub update --description-file listing/description.txt`, or the portal, Edit description, About | No |
| Developer name | Ty Chua | portal only: Settings, Edit profile, "Developer name" (25 characters at most, public) | No |
| Category | Travel | portal only: the app, Edit description, Category | No |
| Tags | itinerary, trip planner, day plan, offline, dashboard card | portal only: the same box (5 at most, 20 characters each) | No |
| Icon | `../icon.png` (24 by 24, the plane) | `npx evenhub update --icon icon.png` | No |
| Plugin screenshots | the six PNG files of this folder, in the order of their numbers | portal only: the app, Cover and screenshots, Add screenshots | No |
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
| `1-home.png` | Home: the day as a timeline, next stop boxed with its countdown and "About 400 m NE" | upload, first |
| `2-trips.png` | Trips in three columns: name, start date, where it stands | upload |
| `3-stops.png` | Stops of the day in columns | upload |
| `4-stop.png` | one stop, large time, countdown, "About 400 m NE" under its name, and its facts | upload |
| `5-days.png` | Days of the trip in columns, the typical range of each day among them (day 6 has no estimate and shows none) | upload |
| `6-menu.png` | Menu with the trip card: an icon for each fact (suitcase, calendar, thermometer, pin, two stops on a rail), no label words | upload |
| `description.txt` | the store description | `evenhub update --description-file` |
| `reference/widget-expected.png` | the sample card and its expanded view (top), the Add widget card (bottom) | to compare with the portal, never to upload. Drawn before 0.3.1: its wordmark still has cell outlines, the real one is plain letters |

The six screenshots are the raw answer of the simulator (`/api/screenshot/glasses`, simulator
0.9.5): 576 by 288, PNG, transparent background, one lit colour. That is what the portal accepts
and what the review asks for; a window capture or a picture flattened onto black is refused. All
six are one invented trip at one moment (Shinshū winter, day 4 of 6, Mon 14 Dec, 18:49), not a
real trip. They were shot on 0.4.1 with Location on and an invented position, so they show what
0.4.0 added: the typical temperatures ("-7° to -2°") in Days and on the Menu, and the distance to
the next stop on Home and on its Stop page. The header has no range: a trip of six days has pips
there. Trips and Stops look as before. 0.4.1 changed the card of the Menu alone: icons stand
where the words Trip, Day, Typical, Next and Ahead stood, and the values moved left beside them.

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
15. Add `listing/1-home.png` to `listing/6-menu.png`. Drag them into the order of their numbers.
16. Pick one cover from the environments, wait until it has loaded (Confirm is grey until then),
    Confirm.

F. Version 0.4.1 (the widget picture and the widget icon come with it)

17. `npm run pack` writes `app.json`, `public/widget/manifest.json` and `trippy.ehpk`.
18. `ls dist/widget` shows `fixture.json`, `icon.png`, `layout.json`, `manifest.json`.
19. On the phone, before the upload: `npm run dev:phone`, then
    `npm run qr -- http://<address of the Mac>:5174/`; Even app, Even Hub, profile, Developer hub,
    Widget preview, scan (step 8 of `../README.md`). A sample picture the app cannot read makes the
    whole card vanish; if Card and Expanded show the logo and the icons, go on.
20. `npx evenhub upload trippy.ehpk -m "Typical temperatures of a day, distance to a stop behind the Location switch, icons on the Menu card"`
    The portal draws the widget picture at this moment. A version number cannot be used twice; the
    package is 0.4.1 (`version` in `package.json`).
21. `npx evenhub promote 0.4.1 --to beta`

G. Check on the phone

22. Update Trippy in the Even app and open its page: Developer Ty Chua, Category Travel, six plugin
    screenshots, and the widget pictures (Card and Expanded) as the top row of
    `listing/reference/widget-expected.png`.

H. Only for a public release (Beta needs none of it)

23. Portal, the listing, Fill out privacy and terms: Developer name `Ty Chua`, and a contact email,
    telephone and address, all printed in the public policy.
24. Builds, the tag of the build, Public, Submit for review. It stays grey until every item of the
    checklist is done.

## New screenshots after a change of the screens

    npm run mock                                        the invented trips, port 8787
    G2_FEED_ORIGIN=http://127.0.0.1:8787 npm run dev    the plugin, port 5174
    npx evenhub-simulator "http://localhost:5174/?link=<64 times the digit 8>&location=true&fix=36.73106,138.42863,20,0" --automation-port 9900
    curl -s http://127.0.0.1:9900/api/screenshot/glasses -o listing/1-home.png

Code 8 is the long day of the winter trip among seventeen invented trips, its evening stop with
its facts filled. `location=true` and `fix=` are the development doors of `../LOCATION.md`: the
switch on, and an invented position in place of the phone's. Shoot all six in one sitting, so
they show one moment. Move with the simulator's own buttons, or
`curl -s -X POST -H 'content-type: application/json' -d '{"action":"click"}' http://127.0.0.1:9900/api/input`
(`click`, `double_click`, `up`, `down`). Keep each file as it comes. Never shoot a real trip.

One thing these commands do not give, and how the set of 0.4.1 got it:

- The hour. The clock is the computer's, read in Tokyo time. The set was shot in the afternoon
  with a development server that puts a small script before the plugin in `index.html`, moving
  `Date` so the page opens at 18:49:01; the plugin's own files were served unchanged. Without it,
  shoot between 18:31 and 20:29 Tokyo time for the same next stop.

## Not confirmed

- The portal was not opened. Field names come from its public script and the documents of
  5 Dec 2026; the names of the left menu (My projects, Settings) may read differently.
- That the widget picture was "wrong" because of the near empty `defaultData` is read from a
  published app, not seen on this listing.
- The Even app and the portal drawing the card's pictures (8 bit grey PNG) is unproven until
  step 19; the simulator cannot draw a widget.
- The screenshots come from the plugin on its development server (the built plugin has no door to
  link without the phone page); the source is the same as the build.
