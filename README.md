<p align="center">
  <img src="public/icons/icon-192.png" alt="Trippy logo" width="96" height="96">
</p>

<h1 align="center">Trippy</h1>

<p align="center">
  Trip planner that plans the whole thing for you, day by day.<br>
  <a href="https://chuatzeyee.github.io/TrippyPWA/">chuatzeyee.github.io/TrippyPWA</a>
</p>

![Trips dashboard in the Atlas view](docs/screenshots/dashboard.png)

I started Trippy because planning our own trips out of Singapore always ended up as ten browser tabs, one messy Notes file and a WhatsApp chat full of links. So now you tell it where, when, how much you want to spend and how you like to travel, and it gives you back a proper plan: real places, timings, how to get from one to the next, flights or ferry, hotels, and what you need to book early.

The defaults lean Singapore (SGD, Scoot, weekend trips to Batam or Desaru and so on) but it works for anywhere.

Plain JavaScript, Vite and Supabase. No React, no framework. Installable as a PWA, and there is an Android wrapper also.

There is also [Trippy Glasses](#trippy-glasses), a plugin that shows the day of your trip on Even Realities G2 smart glasses.

<sub>All the screenshots here use a made up demo account (Sam, based in Lisbon, ten days in Seville). None of it is a real booking.</sub>

---

## Pick your own look

The dashboard and trip pages come in three views. You choose one in Settings and it follows you to every device you sign in on.

<table>
  <tr>
    <td width="33%"><img src="docs/screenshots/view-departures.png" alt="Departures view on a phone"></td>
    <td width="33%"><img src="docs/screenshots/view-concierge.png" alt="Concierge view on a phone"></td>
    <td width="33%"><img src="docs/screenshots/view-atlas.png" alt="Atlas view on a phone"></td>
  </tr>
  <tr>
    <td align="center"><b>Departures</b><br>Like an airport board. Numbers first.</td>
    <td align="center"><b>Concierge</b><br>Reads like a morning briefing.</td>
    <td align="center"><b>Atlas</b> (default)<br>A map plus a logbook.</td>
  </tr>
</table>

All three show the same things: the trip happening now and which day you are on, the next one coming up, what you still need to settle before you fly, and the rest of your trips with search and filters.

---

## What it can do

### Plan a trip

A short wizard, seven steps:

1. **Where to?** Search any of 2,000 cities, or plan a route across a few. City not in the list? Type it and pick "Use {city}".
2. **When?** How many of you, and exact dates or just a rough length and season. For overseas trips it also asks which passports the group holds, so it can tell you the right visas and arrival cards.
3. **Comfort.** Backpacker, comfortable or luxury, plus a daily budget in the local currency.
4. **Where to stay.** Hotel type, stars, what matters to you. Already booked? Turn on "Already Settled" and it skips this.
5. **Getting there.** Fare class, departure time, how many stops is OK. If you already bought the tickets, key in the flight number, the route with any stopover (like `SIN > TPE > CTS`) and the local times. Day 1 then starts after you land, not before.
6. **Travel style.** Sliders for pace, food, nightlife and exploring, plus interests (UNESCO sites is one of them).
7. **Summary.** Check everything on one screen. You can paste in your own research too, like places you must go or things you already booked, and the plan works around them.

For nearby places (Singapore to Batam, or Singapore to JB and KL) there is no point showing flights, so that step becomes ferry, train or bus instead. It works this out from your home city and how far each stop is.

After you send it, a popup shows the plan coming in live: a line from your home to the destination, lighting up one day at a time. A 10 to 14 day trip takes about 5 minutes. You can close the popup and get notified when it is ready.

### What you get back

- Day by day plan with times, real venue names, addresses, tips and costs
- How to get from one stop to the next
- Flights from your actual home city with every stopover, or ferry, bus and train for nearby trips (where to board, where to change, the border crossing, door to door time)
- Multi-city trips in a sensible order, not just the order you typed
- Hotels per city, marked Recommended, Best Value and so on
- A booking checklist split into "Must Book Ahead" and "Good to Book"
- Typical weather for each day, and real ways to save money (passes, free entry days)
- No repeated restaurants across the trip

### The trip page

![A live day on the trip page, with the day's map and stops](docs/screenshots/trip-day.png)

- Day bar along the top, and each day opens with its own map and a quick summary
- On the day itself, a marker on the timeline shows where you should be now
- Flight cards that look like a boarding pass (route, airline, booking ref, seats, baggage)
- Transport card for bus, train, ferry and car trips, with numbered steps if you need to change, and links to Google Maps and Rome2Rio
- **Entry requirements** for every country, every transit stop and every passport in the group: visa or not, plus the arrival cards and fees to settle before you go (Visit Japan Web, SG Arrival Card, MDAC, All Indonesia, K-ETA, ESTA, UK ETA and others). Each one says when and how, links only the official site, and you tick them off as you go. Researched from official sources in Nov 2026, data is in `public/data/visa/entry-steps.json`.
- Hotels per city with links to Booking.com, Agoda and Google Hotels
- Reader view, PDF export, 12 or 24 hour time, Celsius or Fahrenheit

### Trippy Concierge

The bell button on any trip opens a chat that has read your whole plan: tips, addresses, durations, budget, weather for each day. Ask it things like "what time should we leave for the airport on day 10?" or tell it "make day 3 more relaxed". Changes come back as a diff and nothing is saved until you press Apply. It can also note down bookings, change where you stay, and add notes to stops.

### Already planned it yourself?

- **Import a Word document or pasted text.** Drop in your `.docx` or paste the plan from Notes, ChatGPT or wherever. It gets turned into a proper trip that you check before saving. Flight numbers, booking refs, seats, baggage and hotel dates come along.
- **Import JSON.** Still there under Advanced, with a prompt you can give any AI. The parser is forgiving, so slightly broken JSON still goes through, and there is undo.
- **Compare with Trippy.** Got an imported plan? Ask Trippy to plan the same place, dates and people, then see both side by side, day by day. Places in both are marked, you can copy a stop across, and at the end you keep yours or keep both.

### Edit, share, plan together

- Edit mode to change, delete or add stops. Place search uses Photon (OpenStreetMap) and walking time is worked out with OSRM.
- "Alternatives" on any stop gives three real nearby swaps.
- Regenerate is safe. If the new plan fails halfway, your old one is still there.
- Share link per trip, read only, no login needed. Links expire after 7 days and you can revoke anytime.
- Invite people by email as viewer or editor. When someone edits, everyone with the trip open sees it change.

### Atlas

![Atlas page with every place on a world map](docs/screenshots/atlas.png)

Every place across all your trips on one map: what is happening now, what is coming, where you have been. Pick a pin or a place to see that trip.

### Settings

<img src="docs/screenshots/settings.png" alt="Settings page with the view picker" width="320" align="right">

- Choose the view (Departures, Concierge or Atlas) and dark or light theme
- Your name, home city and currency
- Time format and temperature unit
- Synced to your account, so your phone and laptop match
- Show your trips in your calendar app through a private link, or have them written straight into iCloud Calendar
- Delete your own account and everything in it, no need to email anyone

<br clear="right">

### Photos

Every stop gets a real photo of that place where possible. About 86% of venues get one, and a spot check found about 95% of those show the right place (200-venue test, December 2026).

Sources, in order, first good one wins:

1. Free licensed photos, copied into Storage: OpenStreetMap and Wikidata, the venue's own website, Wikipedia, Wikimedia Commons, Openverse.
2. Google Places (New), inside its free monthly allowance.
3. Google Maps listings through Serper.
4. Web image search (Tavily, then Brave), only from pages that name the venue, and only after a Gemini check that the photo really shows the place: no logos, menus, people posing, watermarks or other businesses.

Every paid source has a monthly cap below its free allowance, so photos cost nothing. A lookup that fails for a passing reason (out of credits, timeout, rate limit) is tried again later, up to 4 times, instead of being written off. Venues are matched by name and city, so a wrong AI coordinate does not stop the right place being found.

No photo of the venue? The card shows a photo of the nearest landmark, labelled "Near Wat Traimit" so it never passes for the venue, or a designed card in the category colour. Credits (who took it, licence, source) are on every photo.

Tools: `node scripts/photo-coverage.mjs` reports coverage on production. `node scripts/photo-eval.mjs` runs the chain offline over 200 real venues and builds a contact sheet to check by eye. `node scripts/backfill-photos.mjs --live` re-runs photos for live and upcoming trips.

### SIM and data

The Prep tab of a trip abroad has a SIM and data section: what mobile data costs in each country on your home plan's roaming, a travel eSIM, a local SIM or pocket wifi, with one pick. Nothing is looked up until the owner taps Find options, and a recheck is allowed once a day or after the home plan changes.

The `trip-connectivity` edge function does the lookup, two countries per call:

1. Up to four web searches per country through Serper, or Tavily when Serper has no credits (home plan roaming, eSIMs, local SIMs, and pocket wifi for three or more travellers).
2. The top pages are fetched and read as text.
3. Gemini extracts the options from those pages only. A price or an amount of data that the cited page does not print is dropped, and only eSIMs from a fixed list of sellers are kept.

Only facts are stored, in `trips.extras.connectivity`, with the date of the check and a source link per option. The pick, the need and the costs are worked out when the page is drawn, so they follow the trip when its dates change. The home carrier and plan are two columns on `profiles` (`supabase/migrations/028_home_plan.sql`); the function also works before that migration is applied, without a home plan.

Deploy (apply migration 028 first). The function checks the trip owner itself, like `park-guide`, so it is deployed without the gateway's JWT check:

```bash
npx supabase functions deploy trip-connectivity --no-verify-jwt --project-ref <project-ref> --yes
```

It needs `GEMINI_API_KEY` and `SERPER_API_KEY` (or `TAVILY_API_KEY`), and no new secrets. Its checks count in the same daily budget as suggested alternatives (150 a day per user).

### Transport options for every stop

Every stop shows the planned ways to get there under Getting There: a walk when it is short, public transport with its line and where to board and alight, and a ride with a fare range. A generated plan has them from the start. An imported plan gets them after it is saved, and any trip whose stops lack them has a Plan transport button above its day cards (owner and editors). Only stops with no options are filled; nothing already written is changed. The first stop of a trip starts from home at city level, the first stop of a day from the stay of the night before.

The `fill-transport` edge function does it, about 20 stops per call, with the shared Gemini chain. It keeps the gateway's JWT check on:

```bash
npx supabase functions deploy fill-transport --project-ref <project-ref> --yes
```

No migration and no new secret. Its calls count in the same daily budget as suggested alternatives (60 a day per user). See `supabase/functions/fill-transport/DEPLOY.md`.

### Calendar

Settings has a Calendar section with two ways to get your trips into a calendar app. Both show the trips you own that are current or coming: days, timed stops, stays, flights and ground legs, luggage forwarding and book-by dates, with alerts.

- **Calendar link.** A private link that Apple Calendar, Google Calendar or any other calendar app subscribes to, and the app keeps itself up to date. Anyone who has the link can read the trips, so it can be reset or turned off, and booking references are left out unless you switch them on. The `trip-calendar` edge function answers the link. A link that was reset or turned off gets an empty calendar, not an error. The same link also feeds [Trippy Glasses](#trippy-glasses), and each trip page has a row to copy it from. Resetting or turning off the link ends all of it.
- **iCloud Calendar.** Connect with your Apple ID email and an app-specific password, and the `icloud-calendar` edge function writes a calendar named Trippy into your iCloud account and keeps it up to date. Only what changed is sent, and it waits when Apple asks it to. The password is stored encrypted and is deleted when you disconnect or delete your account.

Tables and functions are in `supabase/migrations/029_calendar.sql`. Deploy steps and the `ICLOUD_KEY` secret are in `DEVELOPMENT.md`.

### Trippy Glasses

![Home on the glasses: today as a rail, the next stop boxed with its countdown](docs/screenshots/glasses/home.png)

Trippy Glasses is the plugin for Even Realities G2 smart glasses. It puts the day of your trip in front of you: where you are in the day, the next stop and how long until it. It only reads. Nothing you do on the glasses changes a trip.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/glasses/menu.png" alt="Menu: the trip, the day and the next stop"></td>
    <td width="50%"><img src="docs/screenshots/glasses/select.png" alt="Select mode: one stop of the day selected"></td>
  </tr>
  <tr>
    <td align="center"><b>Menu</b><br>What opens first: the trip, the day, the next stop</td>
    <td align="center"><b>Select</b><br>Press to select a stop, press again to open it</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/glasses/stop.png" alt="Stop: one stop in large type"></td>
    <td><img src="docs/screenshots/glasses/days.png" alt="All days with their typical temperatures"></td>
  </tr>
  <tr>
    <td align="center"><b>Stop</b><br>The time in large type, the place and the notes</td>
    <td align="center"><b>All days</b><br>Every day with its typical temperatures</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/glasses/options.png" alt="Options: the planned ways to a stop"></td>
    <td><img src="docs/screenshots/glasses/start.png" alt="Start: where a planned ride is boarded"></td>
  </tr>
  <tr>
    <td align="center"><b>Options</b><br>The ways to a stop as the plan has them, with time and cost</td>
    <td align="center"><b>Start</b><br>Where a planned bus or train is boarded, and how far that is</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/glasses/route.png" alt="Route: the next turn, the distance left and a map outline"></td>
    <td></td>
  </tr>
  <tr>
    <td align="center"><b>Route</b><br>The next turn, the distance left, a map outline and the steps</td>
    <td></td>
  </tr>
</table>

<sub>The pictures are drawn by the plugin's own renderer from an invented trip, in the green of the G2 display.</sub>

- **Home.** The day as a drawn rail: a time column, a mark per row (ride, stay, luggage, food, place), passed rows dimmed, and the next stop boxed with its countdown. Before a trip it opens on day 1.
- **Gestures.** Swipe moves through a day, a stop or a list, and on to the next or previous day. Press selects, then opens. Double press goes back, and on the first page and on Home it asks to exit with the glasses' own dialogue. Long press opens the Menu. The footer of every page says what each gesture does there.
- **Ways to a stop.** Options lists what the plan says (walk, bus, train, taxi) with time and cost. Start shows where a planned ride is boarded. Transit asks for a journey by public transport from where you are, with Directions on: lines, stops and times, from Google or Transitous.
- **Directions.** Off until you switch Location and Directions on, on the plugin's phone page. Then a press asks for a route on foot or by car, or a journey by public transport. Only on that press do the phone's position and the stop's go to the `trip-route` edge function and from there to Geoapify (foot, car), or to Google or Transitous (public transport). Nothing is stored.
- **Weather.** Typical temperatures for each day, from the seasonal estimate saved with the plan. It is a typical range, not a forecast.
- **Dashboard card.** A widget for the glasses' main screen. Before a trip: the countdown, how much is left to book and the next book-by date. During a trip: the day, the next stop and what is left. It never shows booking references or addresses. It needs Even app 2.5.0.
- **Offline.** The plugin keeps the trips last read on the phone and opens from them with no connection.
- **Demo trip.** With nothing linked, one press on the glasses or Try demo trip on the phone page loads an invented trip, so it can be tried without an account.
- **Tutorial.** Four slides on the first launch of a new release, and again from the Menu.

**Linking.** No sign-in on the glasses. Every trip you own has a Glasses link row under its cover: press Copy (or Make link first, if the account has none), then in the Even app open Trippy, paste and press Link glasses. It is the same private calendar link as in Settings, Calendar, so resetting or turning that off unlinks the glasses too. The `trip-calendar` edge function answers the link with the trips as JSON for the plugin (`<link>.json`) and with the card's lines (`widget.json`). Booking references follow the same switch as the calendar link.

The plugin lives in `g2/`, is built and packed on its own, and is not part of this site's build or deploy. It is a Beta build on Even Hub, and the public listing is going through Even's review. Building, loading it by QR code, the upload, the hardware checks and the listing files are in `g2/README.md` and `g2/listing/`. The pure model the screens are drawn from is `js/lib/hud-*.js`.

### Site pages

Footer with About, Privacy policy (written for Singapore's PDPA) and Terms of use (Singapore law), in English, Bahasa Melayu, Simplified Chinese and Finnish. Trippy is free and experimental. It does not sell tickets or take commission.

### Admin

`#/admin`, only for accounts with `role = 'admin'`. An operator's console with the numbers (users, trips, generations, errors), user and trip management, and logs you can filter and purge.

### Square screens and Android

- On a near square phone like the Unihertz Titan 2, long pages turn into swipeable cards. Turns on by itself, or force it on or off.
- There is a TWA (Trusted Web Activity) wrapper built with Bubblewrap and sideloaded. It runs the live site full screen, so a web deploy updates the app also. Steps are in `DEVELOPMENT.md`.

### Accessibility

- Visible focus ring on every control, and everything works with the keyboard
- Text contrast meets WCAG AA in dark and light
- Animations respect `prefers-reduced-motion`
- Icon buttons have proper labels, and status is never shown by colour alone
- Pinch zoom is never disabled

---

## How the AI part works

Gemini 3.6 Flash plans the trip. If it is busy or fails, Gemini 3.5 Flash-Lite takes over, then Mistral's Ministral 8B as the last resort.

Supabase free tier kills an edge function at about 150 seconds, and a packed 11 day trip is around 90 stops. One model call cannot finish that in time. So generation runs as a small job queue:

1. The app adds a row to `generation_jobs`, listens to the trip through Realtime, and kicks off the `process-generation` worker once.
2. The worker plans about four days per call, then calls itself for the next chunk. Each call is sized to the time left, so a slow model cannot get the worker killed halfway.
3. The first chunk also does the trip level things: flights or transport, hotels, booking checklist, money saving tips. If a reply gets cut off, the complete days are kept and the rest is done next round.
4. When the last chunk is done, everything is saved in one transaction through the `replace_itinerary` RPC. If that fails, your old plan stays.
5. If a worker dies, a `pg_cron` job (`dispatch_stale_generations`, every minute) picks it up from the last finished chunk. Only the newest job of a trip can write to it, so Retry never fights an older run.

---

## Running it locally

```bash
npm install
cp .env.example .env.local   # put your Supabase URL and anon key here
npm run dev
```

Open `http://localhost:5173`. Tests:

```bash
npm test
```

### Env vars

Frontend (`.env.local`):

| Variable | What it is |
|----------|------------|
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon key |

Edge functions (Supabase secrets):

| Variable | What it is |
|----------|------------|
| `GEMINI_API_KEY` | Main AI provider, also checks web photos |
| `MISTRAL_API_KEY` | Last resort AI provider (`ministral-8b-latest`) |
| `GOOGLE_PLACES_API_KEY` | Optional. Venue photos from Google Places (New), capped inside the free tier |
| `SERPER_API_KEY` | Optional. Venue photos from Google Maps listings, and the web searches for SIM and data (several keys, comma separated) |
| `TAVILY_API_KEY` | Optional. Venue photos from the web, and SIM and data searches when Serper has no credits |
| `BRAVE_API_KEY` | Optional. Venue photos from Brave image search |
| `PHOTO_SOURCES_ENABLED` | Optional. Comma list to switch photo sources on or off (`places,serper,tavily,brave`) |
| `PHOTO_WORKER_SECRET` | Lets the backfill script and scheduled runs call the photo worker (32+ characters) |
| `PEXELS_API_KEY` | Optional. Trip cover photos |
| `MAPILLARY_TOKEN` | Optional. Street level photos |
| `ALLOWED_ORIGINS` | Optional. Comma separated CORS allowlist for the proxies |
| `ICLOUD_KEY` | Needed for iCloud Calendar only. Base64 of 32 random bytes, used to encrypt the stored app-specific passwords. Without it, connecting answers "not available" |
| `APP_URL` | Optional. The address calendar events link back to. Defaults to the live site |

Maps, search and walking directions use free OpenStreetMap based services. Google Places is used only for venue photos, inside its free monthly allowance (set a daily quota in Google Cloud as a hard stop).

---

## Stack

| Part | What I used | Why |
|------|-------------|-----|
| Frontend | Vanilla JS, ES modules | Small bundle, nothing to upgrade every few months |
| Build | Vite 8 | Fast dev server |
| Styling | CSS custom properties | Tokens, no preprocessor |
| Backend | Supabase | Postgres, Auth, Edge Functions (Deno), RLS, Realtime, pg_cron |
| Login | Google OAuth through Supabase | |
| AI | Gemini 3.6 Flash, then 3.5 Flash-Lite, then Ministral 8B | Structured JSON output |
| Maps | Leaflet with OpenStreetMap tiles | Free, no key |
| Place search | Photon (OpenStreetMap) | Free, no key |
| Walking directions | OSRM | Free, no key |
| Routing | Hash routes (`#/trip/:id`) | Works on GitHub Pages without server rewrites |
| Tests | Vitest | |
| Deploy | GitHub Actions to GitHub Pages, on every push to `main` | |

### Security

- Row Level Security on every table
- Shared trips are read through the `get_shared_trip` RPC, so nobody can list other people's trips or share links
- `replace_itinerary` can only be called by the worker's service role
- Edge proxies need a valid login, have a CORS allowlist and timeouts
- All user text goes through `escapeHtml()` before it touches `innerHTML`
- Outside URLs (venue websites, photo sources) go through an SSRF check
- The calendar link is a random 64 character code that can be reset. An iCloud app-specific password is encrypted with AES-256-GCM before it is stored, the key lives only in the function secrets, and it is sent to Apple's calendar hosts and nowhere else
- Database is in Singapore (`ap-southeast-1`). Logs are kept up to one year, then deleted automatically.

---

## Design

The classic look is called "Dark Lounge": warm charcoal background, colour from the cards and accents, a bit like reading a travel magazine at night. There is a light theme too.

| Token | Value | Used for |
|-------|-------|----------|
| `--parchment` | `#1B1A17` | Page background |
| `--surface-solid` | `#252320` | Cards |
| `--ink` | `#E5E1D8` | Main text |
| `--ink-secondary` | `#9A9488` | Secondary text |
| `--terracotta` | `#EA580C` | Main accent, buttons, selected states |
| `--teal` | `#4A9684` | Links, today marker |
| `--amber` | `#D09A48` | Highlights, travel time, booked badge |
| `--sage` | `#5FA072` | Progress, success |
| `--error` | `#C85252` | Errors, failed trips |

Fonts: DM Serif Display for headings, Figtree for body, JetBrains Mono for prices, times and codes. Spacing on a 4px scale. Full list in `css/tokens.css`.

---

## More docs

- `DEVELOPMENT.md`: project layout, deploying, edge functions, database, Android app
- `g2/README.md`: the Even Realities G2 glasses plugin
- `docs/history/`: how Trippy looked over time
- `docs/trip-import-format.md`: the JSON import format
- `ARCHITECTURE.md`: older design notes from the early version

---

Made in Singapore by [Chua Tze Yee](https://github.com/chuatzeyee).
