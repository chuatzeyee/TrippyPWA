# Trippy redesign: task plan

Companion to `docs/redesign/ARCHITECTURE.md` (called "the blueprint" below; section numbers refer to it). This is
revision 2, after the review round: the waves, the task splits, the ownership table and the gates changed. The
last section, "Build order", says which tasks run in parallel in each wave.

## Ground rules

1. Nobody commits, pushes, deploys or applies a migration. Everyone works in the same tree at
   `/home/dmgadmin/travel/dev`. That is why file ownership is strict: every file, existing or new, has exactly
   one owning task for the whole effort and is edited by that task only. No file changes hands. (F11 has three
   parts in three waves, done by one builder; that is one owner.) If a task needs a change in a file it does not
   own, it asks the owner for it (through the orchestrator); it does not make the edit and it does not copy the
   code.
2. Pure modules are written test-first: write the test file, watch it fail, then implement.
3. One tree, many builders. While a wave is in progress a builder runs only its own paths
   (`npx vitest run <its files>`), and a red test may exist only in the builder's own test files. A builder never
   renames or removes an export in the middle of a wave; a signature change is requested from the owner and
   lands at a gate. The full suite (`npx vitest run`, 380 tests today, all of which must keep passing) and
   `npx vite build` are run by one integrator at each wave gate. A gate is closed only when both are green, and
   the next wave starts only from a closed gate.
4. Screenshots during a wave come from the shared dev server, which serves whatever is in the tree, including
   other tasks' half-finished files. So a builder shoots only its own routes or the fixture page
   (`previews/tools/render-fixture.html`), and never files a defect from a mid-wave shot of someone else's
   screen. Acceptance shots (Q2) are taken from a gate build served by `vite preview`, which is a fixed snapshot.
5. New JS files stay under 400 lines where possible and never go over 800. No new dependency except Leaflet.
   No mutation of inputs. Every interpolated value is escaped.
6. Copy rules apply to every string: no em dashes, en dashes, middle dots, bullet glyphs or ellipsis characters;
   sentence case; "past plans"; "typical" weather; "about" before converted money; "per person" on cost totals;
   "planned" in statistics.
7. Stubs first: task F0 creates every new file with its final exports, so later tasks never wait for an import
   to exist. Each stub belongs to the task named below from the start; F0 only seeds it. The modules that code
   is moved into are created by the mover (FX, F11x, F2), not stubbed.
8. Tasks do not end at their wave. The builder of a task stays the standing owner of its files until Q4 and takes
   change requests for them. In particular: the F0 builder is the steward of `js/views/contract.js`,
   `js/views/fixtures/**` and the four rule tests; F5, F6 and F7 stay the owners of the shared components and
   shared CSS they created. A view that needs something from a shared component asks its standing owner.
9. Integration tasks (F10, F11) are built and proven against the frozen stub view (`js/views/fixtures/stub-view/`),
   never against a view that another task is writing in the same wave.

## Who owns the existing files

| File | Owner |
|------|-------|
| `js/components/dashboard.js`, `css/components/dashboard.css` (no planned edit) | F10 |
| `js/components/trip-detail.js`, `css/components/trip-detail.css`, `css/components/square-display.css` | F11 (parts F11x, F11a, F11b; one builder) |
| `js/components/transport-card.js`, `js/components/entry-card.js`, `js/services/entry-advisor.js`, `js/services/visa-advisor.js`, `js/profile/profile-wizard.js` | FX |
| `js/data/trip-repository.js`, `js/data/currencies.js`, `js/data/collab-repository.js`, `js/lib/trip-extras.js` (no planned edit) | F2 |
| `js/components/nav.js`, `js/auth/auth-ui.js`, `css/components/nav.css`, `css/components/auth.css` | F8 |
| `js/main.js`, `index.html`, `vite.config.js`, `public/sw.js` | F9 |
| `js/lib/locale.js`, `js/components/shared-trip.js`, `js/lib/pdf/day-page.js`, `css/base.css`, `js/components/itinerary-chat.js`, `js/components/square-itinerary.js`, `js/wizard/wizard.js` | F1 |
| `css/components/modal.css`, `js/lib/modal-a11y.js` (no planned edit) | F5 |
| `package.json`, `package-lock.json` | F0 |

Every new file belongs to the task that lists it under "Owns". A test file belongs to the owner of the module it
tests. No other existing file is edited. The picker images in `public/img/views/` belong to the integrator, who
writes them at gate G3 and again in Q4.

Each task below lists: Owns (C = create, E = edit an existing file), Depends on, Tests first, Done when.

---

## Foundation tasks

### F13a. Baseline capture (runs first, alone)

Owns: C `previews/tools/capture-baseline.mjs`, C `previews/baseline/**`.

Depends on: nothing. It must finish before any other task edits a file.

What it does: with the existing mock approach of `previews/tools/shoot-current.mjs`, it saves from the untouched
tree the `outerHTML` of `#app` and a PNG for: the classic dashboard and the classic trip page (Hong Kong
fixture), at phone, desktop and square size. Dynamic values (the countdown, ids that Chrome generates) are
normalised by the script so two runs give identical files.

Done when: two consecutive runs produce byte-identical HTML files. These files are the proof standard for FX
("nothing changed") and for F11 ("classic is byte-for-byte what it was").

### F0. Scaffold, contracts and the Leaflet dependency

Owns:
- C `js/views/contract.js`: all typedefs from blueprint section 2 and the view contract from 3.1.
- C `js/views/fixtures/models.js`: `DASHBOARD_FIXTURES` (ready, twoLive, noLive, nothingUpcoming, empty, error,
  stale, generating, generatingNoDates, failed, failedShared, sharedViewer, sharedEditor, noCover, noDates,
  homeCity, noHomeCurrency, briefingPending) and `TRIP_FIXTURES` (upcoming, tomorrow, live, liveNoNextStop, past,
  undated, generating, failed, empty, viewer, editor, imported, ground, multiCity, noCover, noMap, offline,
  entryChecking, photosOff), plus `CTX_FIXTURE`. Values are invented, not the owner's data: this set is also
  what the published picker images are rendered from.
- C `js/views/fixtures/stub-view/` (`view.js`, `dashboard.js`, `trip.js`): the frozen, contract-minimal view.
  Plain markup, no shared components, every required hook from blueprint 3.3 and 3.4. Nobody edits it after
  gate G0 except its steward, on a contract change.
- C stubs with final export names for every new file in blueprint section 1 except the modules that code is
  moved into (FX: `js/lib/journey.js`, `js/lib/entry-rules.js`, `js/data/currency-list.js`,
  `js/profile/city-search.js`; F11x: `js/lib/trip-shape.js`, `js/lib/tick-keys.js`, `js/lib/cost-sum.js`; F2:
  `js/lib/day-order.js`). A stub returns a valid empty value and carries a one-line comment naming its owning
  task.
- C `js/views/departures/`, `concierge/`, `atlas/`: `view.js`, `dashboard.js`, `trip.js` (and
  `atlas/atlas-page.js`) as copies of the stub view under their own id. The view tasks replace them.
- C `js/views/shared/styles.js` and scope-commented `css/views/shared/common.css`, `trip.css`,
  `trip-reset.css`, `maps.css`, `css/views/departures.css`, `concierge.css`, `atlas.css`,
  `css/components/settings.css`. They are empty except for one probe rule on `.ui-probe` in the shared sheet
  and one in each skin (a different `outline-style` each). The probe stays for good: the harness reads its
  computed style to prove that a skin beats the shared sheet in every load order.
- C the four rule tests of blueprint 9.2: `js/views/view-contract.test.js`, `js/views/boundaries.test.js`,
  `js/views/copy-rules.test.js`, `css/views/css-rules.test.js`.
- E `package.json`, `package-lock.json`: add `leaflet` 1.9.x under `dependencies`.

Depends on: F13a.

Tests first: the four rule tests are the deliverable. Write them against the fixtures, then make the stub views
pass them. `css-rules.test.js` computes selector specificity (with `:where()` as zero) and has its own cases: a
shared rule that weighs more than 0,1,0 fails; a skin rule without the doubled scope fails; a skin rule above
0,6,0 fails; a reset that is not exactly 0,7,0 fails; a bare element right after the scope fails; a banned
`td-chat` class fails; a theme-qualified rule in both the wrapped and the bare form passes where the blueprint
allows it. `boundaries.test.js` covers `js/views/<id>`, `js/views/shared` and `js/lib`, plus the motion and
clock-text checks. `view-contract.test.js` includes the placement rules (nothing forbidden inside a region,
pinned elements only in `bar` and `tabs`).

Done when:
- At gate G0: `npx vitest run` passes (the 380 existing tests plus the rule tests against the stub views) and
  `npx vite build` passes with the stubs in place and emits one CSS file per view.
- Every path in blueprint section 1 exists (together with the files FX and F11x create; `day-order.js` follows
  in wave 1). No existing file other than the two package files has been changed by this task.
- The fixtures cover every state named in blueprint 9.2 and 9.4 item 3, and each conforms to its typedef,
  including the fields added in revision 2 (`wholeHref`, `cardsById`, the new pin shape, `now.iso`,
  `homeTimezone`, `timezone`, `code3`, `live.today`, `pending`, `filter.expanded`).

### FX. Extraction and entry plumbing

Owns:
- C `js/lib/journey.js`, `js/lib/entry-rules.js`, `js/data/currency-list.js`, `js/profile/city-search.js`, each
  with a test file (blueprint 1.1, 1.2).
- E `js/components/transport-card.js`, `js/components/entry-card.js`, `js/services/entry-advisor.js`,
  `js/services/visa-advisor.js`, `js/profile/profile-wizard.js`: the pure helpers move into the new modules and
  each file keeps its exports by re-exporting, so every existing import path and test keeps working.
- New behaviour, all of it inert until a caller asks for it (blueprint 4.7, 7.3): `entryPlan()` returns
  `checked`; `lookupRequirement()` reports a failed fetch; `mountEntryCard` calls `onPlan(plan, reason)` from
  every exit of `render()`, dispatches a bubbling `trippy:ticks` event on each tick, and draws the "I have this"
  checkbox when `haveTick` is passed. One visible change: leg text on the transport card that can hold clock
  times (how often it runs, terminal notes) goes through `to12h`, as every other time in the app already does
  (F1 turns `to12h` into `formatClock`, so 24-hour mode reaches it too).

Depends on: F13a. Runs beside F0 and F11x (the three touch no common file).

Tests first: for each moved function, a test in the new module's file that pins today's behaviour (written
against the old import path first, so it passes before the move and after it). `entry-rules.test.js` holds
literal expected tick keys computed from the current code, including a two-passport entry key.
`currency-list.test.js`: 27 entries, the stored value always offered. `entry-advisor` tests: `checked` is false
when the steps fetch fails and when a passport file fails, true otherwise. Entry card: `onPlan` is called once
per render on each of its four exits.

Done when:
- `transport-card.test.js` and every other existing test pass without an edit. (If an existing assertion pins a
  raw clock time inside leg text, FX reports it to the integrator instead of changing the assertion.)
- `capture-baseline.mjs` run again gives the same classic trip page HTML as F13a saved (the entry card with no
  new option is unchanged).
- `boundaries.test.js` passes for `js/lib` (no import from components, services, views or auth).
- No function exists in two places: the old files hold imports and re-exports only for what moved.
- The profile wizard behaves exactly as before.

### F1. Preferences, display formatters and the view registry

Owns:
- C `js/lib/prefs.js` (including `RERENDER_KEYS` and the pure
  `shouldReloadForRemotePrefs({ path, changedKeys, touched, busy })` that `main.js` will call),
  `js/data/prefs-store.js`, `js/lib/theme.js`, `js/lib/motion.js`, `js/views/registry.js` (replacing the stubs),
  with their test files; C `js/lib/weather.js` (`weatherLabel`, `weatherText` through `formatTempRange`,
  `typicalWeather`), written test-first and pinned to what `trip-detail.js:218-228` and `:1606-1616` print today.
- E `js/lib/locale.js` and `js/lib/locale.test.js`: `setDisplayPrefs`, `formatClock` (with `to12h` as the same
  function), `formatTemp`, `formatTempRange` (blueprint 5.4).
- E `js/components/shared-trip.js` (`:48-49`, and the "Back to full view" link with `today=0`) and
  `js/lib/pdf/day-page.js` (`:39-40`): temperatures through `formatTempRange`.
- E `js/components/itinerary-chat.js` (`:139`), `js/wizard/wizard.js` (`:419`), `js/components/square-itinerary.js`
  (`:128`): the reduced-motion read and the smooth scroll through `js/lib/motion.js`. One line each.
- E `css/base.css`: the `html[data-motion="reduce"]` switch (blueprint 8.4).
- C `supabase/migrations/022_profile_prefs.sql` exactly as in blueprint 5.2. Written, not applied.

Depends on: F0.

Tests first:
- `js/lib/prefs.test.js`: defaults; each invalid value; unknown keys are kept; legacy theme is unstamped; every
  row of the merge table; the three two-device interleavings of blueprint 9.1; `shouldReloadForRemotePrefs` for
  each route, for a touched page and for a busy page.
- `js/data/prefs-store.test.js` with an injected storage object and an injected client: local write happens
  before any remote call; the three mirror keys; an undefined-column error (`42703` on read, `PGRST204` on
  write) switches the session to local only and stops further calls; a sync is read, merge, write and skips
  the write when nothing differs; a network error leaves the keys dirty and a later `syncPrefs()` retries;
  subscribers receive the changed keys and the origin; `adoptUser` with another user's copy resets it; a higher
  remote `v` is never overwritten; `prefsReady()` on each of its four conditions.
- `js/lib/locale.test.js` additions: both clock modes on mixed text; `to12h` output unchanged in 12-hour mode
  for every existing case; temperatures in C and F; missing values.
- `js/lib/weather.test.js`: literal expected strings for every case `trip-detail.js:1607-1616` handles today
  (in Celsius the output is identical), Fahrenheit, plus `typicalWeather`.
- `js/views/registry.test.js` with injected loaders: a failing loader triggers the one-shot reload when online
  and resolves to null otherwise, and is retried next time; `setActiveView` stores nothing when the load fails;
  an unknown id falls back to the default; `stub` is offered only in dev.

Done when:
- All tests above pass and the existing `locale.test.js` cases are untouched.
- `initPrefs()` is synchronous, never throws with broken or missing storage, and applies theme, motion and
  display prefs.
- With `prefs.theme = 'system'` the `trippy-theme` key is absent, so `index.html:39` keeps working unchanged.
- The shared trip page and the PDF show Fahrenheit when the pref says so (unit test on the helper; by eye once
  F9 has wired `initPrefs`).
- The three one-line motion edits are in and `boundaries.test.js` no longer lists those files.
- The migration file exists and nothing has been run against any database.

### F2. Data layer

Owns:
- E `js/data/trip-repository.js` and `js/data/trip-repository.test.js`: list select additions and `cachedAt`
  (blueprint 7.1); `fetchTripBriefings(ids, { liveUntil })` with its saved copy, `readSavedBriefings()` and budget
  (7.2); `cachedListRole(tripId)`; `clearOfflineTripCache()` removing the briefing key;
  `clearAllUserData({ keepProfile })` (6.6).
- E `js/data/currencies.js` and `js/data/currencies.test.js`: NOK, MNT, LAK with a dated comment (7.4).
- E `js/data/collab-repository.js`: `fetchMyRole(tripId)` (7.2).
- C `js/data/tick-store.js`, `js/data/profile-cache.js` with tests.
- C `js/lib/day-order.js` with a test: `sortDayActivities` and its helpers move out of `trip-repository.js`
  (`:104-116`) and are re-exported from it, so the models can order stops without importing a data module.

Depends on: F0.

Tests first:
- Repository: `toListRow` carries `imported`, `duration`, `timezone`, cover credit; stale results carry
  `cachedAt`; the briefing rows are normalised to one shape whichever select form is used (two aliases with the
  date range, or the single-embed fallback); `stops` holds every remaining day of a live plan and nothing for a
  plan that starts after `liveUntil`; the saved briefing copy is trimmed in the documented order and never
  pushes the total over `OFFLINE_BUDGET_CHARS`; `clearOfflineTripCache` removes it;
  `clearAllUserData({ keepProfile: true })` issues no profile delete, and the default still does.
- Currencies: the three new codes convert both ways; an unknown code still returns the amount unchanged; every
  entry of `CURRENCY_LIST` passes `canConvert`.
- Tick store: corrupt JSON yields empty ticks; legacy checklist keys are still readable; `clearTicksFor(ids)`
  removes the three keys for those ids and leaves every other trip's ticks.
- Profile cache: the stored shape with `home_flag` at the top level; a summary saved for one user is not
  returned for another; `profileSummaryReady()` resolves from the cache, else from the tracked fetch, and
  never with null fields from a memoised check.

Done when:
- All tests pass, including every existing `trip-repository.test.js` case.
- The briefing select has been run once, read-only, as the signed-in owner from the dev app, with the owner's
  consent, and the form that works (two aliases with the date range, or the fallback) is the one in the code,
  with a comment saying which and why. This is risk 2 in the blueprint.
- The list response for the owner's data stays under the 300,000 character cap with room to spare (measure
  with `previews/fixtures/trips-list.json` plus `cost_currency`).
- No function signature that existing callers use has changed.

### F3. Core rules

Owns: C `js/lib/trip-status.js`, `js/lib/readiness.js` (with `summariseEntry`), `js/lib/money.js` (`COST_BASIS`,
`costEstimate`, `moneyText`, `costText`, on top of `sumCosts` from `js/lib/cost-sum.js`), `js/lib/cover-model.js`,
`js/lib/geo.js`, `js/lib/country-codes.js`, each with its test file (replacing the stubs).

Depends on: F0, FX (`journey.js`, `entry-rules.js`), F11x (`cost-sum.js`, `tick-keys.js`, `trip-shape.js`). (Uses
`js/data/currencies.js` as it is today; the new rates from F2 do not change any test.)

Tests first: the rows for these modules in blueprint 9.1. For readiness, one named test per row of the four
tables in blueprint 7.3, written before the function, plus the named cases listed in 9.1 (Singapore to
Australia ticked and unticked, offline, no passport, three cities with one booked, three imported stays with
one booked, home city, car journey, one booked leg with the settled flag, null results, `pending`).

Done when:
- Every table row in blueprint 7.3 has a passing test with the exact status text.
- `costEstimate` is built on `sumCosts` as moved by F11x; no second summing rule exists.
- `tripPhase` is correct for a trip whose timezone is a day ahead of or behind the injected `now`; the
  countdown uses the device date; a 10-day span with 9 itinerary days never yields "Day 10 of 9".
- `alpha3` covers every country in `js/wizard/destinations.js` (the test reads the catalogue).
- When the captured trip fixtures exist (F13b), readiness is also run against each of them and the results are
  written into the test as expected values after a human look.
- No module in this task reads the clock, storage or the network by itself.

### F5. Shared components: common and dashboard

Owns: C `js/views/shared/html.js`, `icons.js`, `photo-frame.js`, `flap.js`, `segments.js`, `state-cards.js`,
`filter-bar.js`, `route-line.js`, `readiness-list.js`, `menu.js`, `patch.js`, `confirm-dialog.js`, `credits.js`,
`view-picker.js`, with one test file each, and `css/views/shared/common.css`; E `css/components/modal.css`.

Depends on: F0.

Tests first, per component: hostile strings are escaped in text and attributes; every required hook from
blueprint 3.3 is present in the state cards and filter bar (the search input outside the `filters` region);
`data-key` and `data-focus-key` on what the builders emit; the photo frame for v2, legacy with fallback, none,
with and without credit, eager and lazy, with `animate` false, with `referrerpolicy` on thumbnails; the chip
shows the short source only; flap digits for 0, 9, 100 and a minimum width, with `aria-hidden` cells and the
hidden real number; segments for none, some and all done; the readiness list with none, some and all done, a
pending row, the device note, a due date, the collapsed form, and rows carrying `aria-controls`; `prepCardHtml`
and `readinessListHtml` rendered from one `Readiness` show the same done and total; the route line for each
`kind` and each `mode` including taxi; the view picker with each current view, theme and size;
`undoBaseline`; `diffRegions` and `planKeyedMorph` (kept, added, removed, reordered keys).

Done when:
- All component tests pass and `css-rules.test.js` passes for `common.css` (every rule exactly 0,1,0).
- The state cards carry the roles from blueprint 3.3 (`alert` for the load error, `status` for stale and
  generating). `pastToggleHtml` owns `data-action="show-all-past"`.
- `patchRegions` follows blueprint 3.5 on the fixture page: an open `<details data-key>` stays open, a loaded
  image with the same `src` is the same node after a patch, focus returns by `data-focus-key`, a region with an
  open dialog is patched only after it closes. `carryOver` moves `[data-carry]` nodes.
- `mountMenus` opens a `<dialog>` with `showModal()` at every width: a bottom sheet below 640 px whose bottom
  edge is the viewport's, a panel under its trigger from 640 px; arrow keys, Home, End, Escape, a click on the
  backdrop, focus return to the trigger, `aria-expanded`. It works when the trigger sits inside an element with
  `backdrop-filter`.
- `confirmDialog` supports a typed confirmation (case-insensitive, with the input attributes of blueprint 6.6),
  traps focus, closes on Escape and returns focus (`js/lib/modal-a11y.js`). Its base styles are in `modal.css`
  and it looks right on a classic page with no view CSS loaded.
- Light theme and reduced motion are handled in `common.css` as blueprint 8.4 says. Every interactive part is
  at least 44 by 44 px and has a visible focus style.
- Each component is shown on the fixture page in both themes with no clipped text.

### F13b. Screenshot harness, mock backend and fixtures

Owns: C `previews/tools/shoot-app.mjs`, `previews/tools/app-fixtures.mjs`, `previews/tools/render-fixture.html`
(and its small module), `previews/fixtures/briefings.json`, the captured trip fixtures.

Depends on: F0, F13a.

Tests first: `app-fixtures.mjs` is pure (fixture rows and a request in, a mock response out) and gets
`previews/tools/app-fixtures.test.mjs`, run with `npx vitest run previews/tools`: each state produces the
documented rows; `id=eq.` returns that id or nothing; `id=in.` returns only the asked ids; the list is
everything else; `trip_collaborators` returns the role a shared state calls for; the prefs request returns the
undefined-column error unless the state is `migrated`; `--fixtures sample` never reads `previews/fixtures`.

Done when:
- Every option and state in blueprint 9.3 works, against the dev server and against a `vite preview` snapshot.
- The tool exits non-zero on each failure condition listed in blueprint 9.3, and prints which.
- At gate G1, `render-fixture.html` renders: any view (including `stub`) on any dashboard fixture; a gallery of
  the shared components; and the F13a baseline trip page as it is, with or without a `data-view` attribute on
  `.td-wrap` ("baseline mode", which F6 uses to check the resets). Right after gate G2, when F11a has delivered
  `assemblePlanPanel`, this task's owner adds the full trip screen: a view's landing parts on a trip fixture,
  assembled by that function around the baseline's classic cards. All of it in both themes.
- With the owner's consent: read-only captures, through the signed-in dev app, of one imported or
  wizard-booked plan, one ground journey, one multi-city plan, the home-city plan and one live plan, and a list
  fixture taken with the new select. Without consent yet: synthetic rows derived from `trip-hk.json` by
  documented rewrites, and a note to the integrator that risk 14 is open.
- `--task picker` writes the six picker images at the size and weight in blueprint 6.8, always from
  `--fixtures sample`. It refuses to run with `--fixtures owner`.
- `--view classic` still reproduces the current app's screenshots (compare with `previews/current/*.png`).
- The tool never sends a request to the real Supabase project other than storage image reads, as
  `shoot-current.mjs:24` already allows.

### F4. Models

Owns: C `js/lib/travel-stats.js`, `js/lib/dashboard-model.js`, `js/lib/trip-overview-model.js` with tests.

Depends on: F1 (weather, formatters), F2 (row shapes, `day-order.js`), F3, FX.

Tests first: the rows for these modules in blueprint 9.1, including the fixture-backed tests that are skipped
when `previews/fixtures` is absent.

Done when:
- `buildDashboardModel` output for hand-built rows matches the `DashboardModel` typedef field for field, and a
  shape check passes against the F0 fixtures (same keys, same types).
- With the owner's list fixture and `now = 2026-11-19T10:10+08:00`: 2 live plans, 4 upcoming, 16 past, next
  departure Reykjavik in 12 days, 240 days planned, 13 countries, 28 cities, no empty flag anywhere; the two live
  plans (both start 10 Nov) get a lead by the tie-break; the Melbourne plan has `dates.dayCount` 10 and
  `dates.itineraryDays` 9.
- With `previews/fixtures/trip-hk.json`: 10 days, 61 stops, readiness "1 of 4 ready" when the entry summary says
  nothing to file and no ticks are set, cost "about S$1,090 per person" against a per-person budget.
- With each captured trip fixture: a model that a human has read and found true, pinned as expected values.
- The model builders take `now`, `prefs`, `profile`, `ticks`, `catalogue`, `offlineIds` and `briefings` as
  arguments and return new objects every time. With `showVenuePhotos` false they return no venue photos.
- Both files are under 400 lines; helpers that push them over go into the F3 modules by request to F3.

### F6. Shared components: trip landing

Owns: C `js/views/shared/glance.js`, `day-index.js`, `day-extras.js`, `trip-topbar.js`, `tabs.js`, `stuck.js`,
with tests, and `css/views/shared/trip.css`, `css/views/shared/trip-reset.css`.

Depends on: F0, F5 (`html.js`, `icons.js`, `menu.js`).

Tests first: the top bar and More menu reach every action in `model.actions` for owner, editor, viewer, imported
and failed fixtures, whatever split of `barKeys` and `menuKeys` is asked for, inside one `bar-actions` region;
the back control is a link to `#/` with the word "Trips"; the bar carries the `[data-pdf-status]` line; the
menu ends with a Settings link marked for narrow screens; `tabsHtml` emits one tab list with the classic
classes, `aria-selected`, `aria-controls` and roving `tabindex`, alone or docked in the bar; the day index in
its three variants emits `data-day-jump` and, where asked, `data-map-day`; the day-card extras for a day with
and without theme, weather, cost and photos; the glance list skips missing facts and prints "per person".

Done when:
- Tests pass; `css-rules.test.js` passes for `trip.css` (0,1,0) and `trip-reset.css` (0,7,0, `td-` targets from
  the allowed list only).
- `trip-reset.css` holds exactly the resets listed in blueprint 8.1 and 8.3: flat day list (through
  `--tv-day-gap` and `--tv-day-pad`), no hover dim or lift, `.td-body` as a block, the chat-open case from
  1440 px, open-day header offset, scroll margins, sticky edit bar, update notice offset, hidden classic
  day-footer cost, inert block shown. Checked in the fixture page's baseline mode: with the attribute the
  list is flat, without it the page is pixel-identical to the baseline.
- `trip.css` gives `.tv-bar` and `.td-tabs` their sticky rules on `--tv-top` and `--tv-pinned-h`, and makes the
  `.tv-landing` wrappers the container-query containers. `.td-wrap` gets no `container-type`.
- Nothing in this task touches `trip-detail.js`; the integration is F11's.

### F7. Maps

Owns: C `js/views/shared/trip-map.js`, `world-map.js`, generated `world-land.js` and `world-land-regions.js`,
`scripts/build-world-land.mjs`, tests, and `css/views/shared/maps.css`.

Depends on: F0, F3 (`geo.js`), F5 (`html.js`, `menu.js` for the full-screen dialog pattern).

Tests first: `mapFallbackSvg` for 0, 1 and many points and for points on one line; `tripMapHtml` reserves its
box, carries the hooks and names the caption as its description; `worldPlateSvg` escapes titles, skips pins
without coordinates, orders layers (past under live), draws decorative pins (`aria-hidden`) by default and, with
`interactive: true`, a labelled `role="group"` whose pins have `tabindex="-1"` and 44 px hit circles;
`placesListHtml` groups coincident places ("Singapore, 3 plans"); `placeLabels` never returns overlapping boxes
and keeps the higher priority label; the build script's three outputs are non-empty paths within budget (world
at most 25 KB, the two regions together at most 50 KB).

Done when:
- All three land paths are generated by the script (ported from `previews/c-atlas/build/world.mjs` and
  `atlas.mjs:89-91`, with the preview's boxes and tolerances), and the script is the only way the files are
  produced. `world-land-regions.js` is reachable only through a dynamic import.
- `mountTripMap` loads Leaflet and its CSS on demand when the container nears the viewport (with a `catch`),
  shows the drawn fallback until then and whenever tiles fail, and returns `focusDay`, `getState`, `setPoints`,
  `setTheme`, `invalidate`, `destroy`. `setPoints` on a map that had none mounts it. The tile URL, attribution
  and zoom limits sit in one constant.
- The inline container has `isolation: isolate`; with the map on screen nothing of Leaflet paints over the
  chat panel, the nav or a modal. Full screen moves the single map node into a `<dialog>` opened with
  `showModal()` and back, with `invalidate()` after each move.
- Day badges, a selected day's numbered stops with its route line, the caption with "Open day N" and "Show all
  days", 44 px zoom buttons and the full-screen mode with its own day row all work on the fixture page.
  Markers are not tab stops (`keyboard: false`); the day controls are the keyboard path.
- Dark theme uses the CSS filter; the OpenStreetMap attribution is always visible.
- Wheel zoom is off; on touch screens the map does not capture page scrolling unless it is full screen.
- `npx vite build` shows Leaflet in its own chunk, absent from the entry chunk and from the view chunks.

### F8. Navigation and avatar menu

Owns: E `js/components/nav.js`, `js/auth/auth-ui.js`, `css/components/nav.css`, `css/components/auth.css`.

Depends on: F1 (prefs, theme, active view), F2 (profile summary), F5 (`menu.js`).

Tests first: export two pure builders and test them as strings: `navLinksHtml({ viewId, path, signedIn, square })`
(Trips always; Atlas only for the atlas view and never in square mode; `aria-current` on the matching link) and
`accountMenuHtml({ name, contextLine, theme, square, isAdmin })` (Settings link; Theme and Square layout as
labelled groups of `menuitemradio` with `aria-checked`; Admin only for admins; Sign out; all text escaped).

Done when:
- The edit plan in blueprint 4.3 is in place: static wordmark, labelled links, and, when an avatar menu is
  drawn, no bare theme or admin icon in the bar.
- Signed out, on a shared link, and offline with an unconfirmed session: the theme button is still in the bar
  and works; on the square phone the square toggle is there too.
- Theme changes from the menu apply at once and persist through `setPref`; square layout changes reload the
  route as before. A view change updates only the links (`updateNavLinks()`); the avatar does not blink.
- The `html[data-trip-view]` rules are in `nav.css`: below 1024 px the nav is not displayed; from 1024 px it is
  `position: relative` and its Trips and Atlas links are not drawn. Without the attribute nothing changes,
  including the installed-app rule at `nav.css:189-193`.
- The menu works with the keyboard (arrows per the menu pattern, Escape, focus return) and on touch; every
  target is 44 px.
- "Edit Profile" is gone from the menu; `#/profile` still works when visited by the onboarding redirect.

### F9. App shell

Owns: E `js/main.js`, `index.html`, `vite.config.js`, `public/sw.js` (no change expected; owned so nobody else
edits it).

Depends on: F1, F2. Uses the F0 stubs of `settings-page.js` and `dashboard-views.js` until F12 and F10 land.

Tests first: none of these files has unit tests today. The decisions that can be pure are already in
`js/lib/prefs.js` with tests (`RERENDER_KEYS`, `shouldReloadForRemotePrefs`, from F1); `main.js` only calls them.

Done when:
- The edit plans in blueprint 4.4, 4.5 and 4.6 are in place.
- `#/settings` and `#/atlas` resolve; `#/atlas` goes back to `#/` unless the active view is atlas and square
  mode is off; a failed import of either never leaves the skeleton up.
- The trip route passes `{ reload }`. A square flip also re-renders the nav.
- A reload with a stored session paints the view-shaped skeleton with no change of shape when the page arrives;
  on the square phone (or `--viewport square`) it paints the classic skeleton. The skeleton's rules are in the
  inline style of `index.html`; `dashboard.css` is not edited.
- `hydrateProfile()` runs on every signed-in start, including the start whose session arrived after the
  timeout, never saves a null summary, and is followed by `adoptUser` and `syncPrefs`. Prefs also sync on
  `online` and when the app becomes visible.
- A local prefs change never reloads the route. A remote one reloads only `/` and `/trip/:id`, only when the
  page is untouched and nothing is open (checked with the stub view: with the chat open, nothing reloads).
- Proven on `npx vite build` plus `npx vite preview` with the three placeholder views from F0: both
  stylesheets of a view are applied before the view renders (no unstyled frame in a throttled run); the probe
  element's computed style is the skin's when booting in a view, after switching to it, and after switching
  away and back (the same check is repeated on real components at gates G3 and G4);
  `dist/sw.js` lists the three view chunks, both controllers, Settings and their CSS in `PRECACHE_ASSETS`;
  offline, `#/settings` opens. This closes risk 3 in the blueprint.
- `checkProfile` and `hydrateProfile` do not select `prefs`.

### F11. Trip page integration (one builder, three parts: F11x, F11a and F11b)

Owns: E `js/components/trip-detail.js`, `css/components/trip-detail.css`, `css/components/square-display.css`;
C `js/components/trip-landing.js`, `js/lib/trip-shape.js`, `js/lib/tick-keys.js`, `js/lib/cost-sum.js`.

**F11x (wave 0): move what other modules need out of the file. No behaviour change.**

Depends on: F13a. Runs beside F0 and FX.

Scope: `hasEntryCard` (`:1577-1580`) to `js/lib/trip-shape.js`; `checklistKey` and `legacyChecklistKey`
(`:1367-1381`) to `js/lib/tick-keys.js`; `tripCurrencyCode` and `sumCosts` (`:265-296`) to `js/lib/cost-sum.js`.
`trip-detail.js` imports them back. Nothing else in the file is touched.

Tests first: a test file per new module, written against today's behaviour before the move:
`tick-keys.test.js` holds literal expected keys, including legacy label keys; `cost-sum.test.js` covers same
currency, convertible and not convertible.

Done when: every existing test passes without an edit; `capture-baseline.mjs` gives the same classic trip page
HTML as F13a saved; `boundaries.test.js` passes for the three modules; `trip-detail.js` is shorter than 3,696
lines.

**F11a (wave 2): the page can host a landing; classic is unchanged.**

Depends on: F11x, FX (`onPlan`, `haveTick`, `normaliseTransportExtras`), F1 (`formatClock`, `weather.js`, motion,
prefs), F5 (`confirm-dialog.js`, `menu.js`, `patch.js`), F0 (the stub view).

Scope: `data-view` on the wrap and `html[data-trip-view]`; loading the view with the data; the slot assembly of
blueprint 3.1 (`bar`, `hero`, `tabs`, `planIntro`, `.tv-between`, `planOutro`, `footer.tv-foot`); the hook for
the inert day-card block and section card ids; the named action functions and the one delegated listener; the
tab ARIA and keys; `shouldJumpToToday` and `open=<section>`; `renderTripDetail(id, { reload })`;
`landingSkeletonHtml()`; `isEditorOpen` extended; passing `onPlan` and, in view mode, `haveTick` to the entry
card, and dispatching `trippy:ticks` from the two checklist writers in this file; the now knob and flight leg
times through `formatClock`; smooth scrolls through `scrollBehavior()`; the private weather helpers replaced by
`js/lib/weather.js` and the mutating transport normalisation by `normaliseTransportExtras()`; the square-mode
back rule.

Tests first: `js/components/trip-landing.test.js` for the pure parts: `notesHtml({ stale, cachedAt, statusHtml })`;
`assemblePlanPanel({ landing, sectionCardsHtml, dayCardsHtml })` (slot order, and byte-for-byte classic output
when `landing` is null); `actionAvailability(trip, userId, role)`; `shouldJumpToToday(query, prefs, phase, { reload })`
for `today=1`, `today=0`, absent with the pref on and off, and a reload. The existing `day-auto-open.test.js`,
`trip-hero.test.js` and `transport-card.test.js` must pass unchanged.

Done when (all against the stub view and the harness):
- With no view (square mode, or a forced load failure) the trip page HTML equals the F13a baseline, apart from
  the tab ARIA attributes, which are listed in a small expected diff.
- With the stub view: one `h1`; back works at every width; each action works from the bar and from the menu,
  and the opener of a modal started from the menu is the More trigger; PDF progress shows in the status line;
  delete uses the dialog; edit mode scrolls its bar into view.
- "Whole trip" (`today=0`) lands at the top with the pref on; a neutral link jumps to today; a reload does not
  jump again; `open=flights` opens that card.
- Pinned elements are direct children of `.td-wrap`; the harness's sticky check passes.
- No weather helper and no transport normalisation is left defined in `trip-detail.js` (gate G2 checks it).
- `trip-detail.js` is not longer than it was after F11x.

**F11b (wave 3): the landing behaves.**

Depends on: F11a, F3, F4, F6, F7.

Scope: `buildLanding` on the real model; `mountLanding` (menus, stuck observers, the map and the tab list in
their slots, the tick listener, the minute tick); `refreshLanding` and its six callers (blueprint 4.2, "Keeping
the landing true"); `swapLandingCover`; `carryOver` on a silent refresh with `ctx.animate` false; the role
query; the Prep card from `readiness()`; the Spending total and ring through `js/lib/money.js` in view mode;
the three trip prefs; the 8-second entry timeout.

Tests first: additions to `trip-landing.test.js`: `landingParts(change)` (which parts each caller refreshes);
`entryInputFrom(onPlanArgs, elapsedMs)` for a plan, no passport, a failure and a timeout.

Done when (against the stub view and the harness; the view tasks then repeat the list per view):
- Acceptance items 4, 5 and 6 of blueprint 9.4 pass with the stub view.
- After an editor save, an alternative swap and a delete, the landing's stops, cost, day rows and map pins
  equal what the Spending tab and the day cards show, without a reload.
- For a trip opened with no coordinates, coordinates that arrive later make the map appear.
- A plan that fails while open shows "Planning stopped" in the hero status and loses its edit actions.
- A chat edit's silent refresh replays no motion, keeps the map's zoom, pan and selected day, and does not
  reload the hero photo. With the full-screen map or the More sheet open, a remote update shows the notice
  instead of refreshing.
- A tick in Prep or in the entry card updates "Before you go" and the Prep card to the same count. With no
  passport the Entry row reads "Add your passport"; offline it reads "Could not check"; it never stays on
  "Checking" beyond 8 seconds.
- A viewer who opens a trip directly never sees "Edit trip"; an editor does after the role query.
- A new cover arriving while the page is open replaces the hero photo or placeholder in place and does not
  move focus.
- The three trip prefs each change behaviour, and 24-hour time shows on the now knob and on leg times.
- With the chat open at 1440 px and at 1920 px the landing keeps `--tv-max` and the day column is not squeezed.
- The installed-app offsets are right: the pinned bar sits below the status bar and the open day header sits
  below the pinned bar (checked in Q4 on the iPhone; emulated here with a standalone media override).
- In square mode the back button is visible. `trip-detail.js` is not longer than 3,696 lines.

### F10. Dashboard integration

Owns: E `js/components/dashboard.js`; C `js/components/dashboard-views.js`. (`css/components/dashboard.css` is
owned and not edited.)

Depends on: F1, F2, F4, F5, F9 (the prefs origin wiring). Atlas page content comes from the view task.

Tests first: keep the controller's decisions pure and test them in `js/components/dashboard-views.test.js`:
`chooserVisible({ prefs, rowCount, square, state, generating, remoteState })`;
`applyGenerationStatus(rows, tripId, status)` returning new rows; `etaMinutes(daysTotal, daysDone)` including a
null total; `leadOrder(liveCards, offlineIds)` with every tie-break; `canReuseRoot(prev, next)`;
`needsBriefingRefetch(lastFetchAt, lastDeviceDate, now)`; `entryInputWithTimeout(...)`.

Done when (all against the stub view and the harness):
- The ten edits in blueprint 4.1 are in place and `dashboard.js` has not grown by more than 60 lines.
- Every row of the state table in blueprint 4.1 renders and every hook in 3.3 works by mouse and keyboard.
- A re-render (import, Try again, failed-trip retry, delete, a generation finishing) never shows the skeleton
  and never moves the scroll; the generating card turns into a linked card in place.
- First paint uses the saved briefings and the profile summary; with `--delay briefings=1000` nothing in the
  first viewport moves and the focused search field keeps focus. An open month group stays open through two
  progress polls and the cover image nodes are the same nodes.
- Timers: after ten direct re-renders there is one progress poll and one minute tick; leaving the route clears
  both. With `--now` moved past a stop's time and the page made visible again, "Next stop" moves on.
- The dashboard's requests are exactly those of blueprint 9.4 item 10.
- Navigating away during any pending request writes nothing into `#app`.
- Square mode renders classic exactly as before, and a generating card now updates in the visible deck.
- A view module that fails to load reloads once when online, then gives classic plus one toast.
- The one-time chooser appears only under the conditions of blueprint 6.8, sits in the chooser slot after the
  `h1`, applies a view under itself without a skeleton or a fetch, keeps focus on the radio through arrow-key
  changes, offers Undo to the baseline, and never reappears after its button.
- `#/atlas` works on a direct load (handlers bound, own token), with its skeleton, error, stale and empty
  states, and renders `renderAtlasPage` from the same model.

### F12. Settings page

Owns: C `js/settings/settings-page.js`, `js/settings/sections.js`, `js/settings/notify.js`, with tests; E
`css/components/settings.css` (from the F0 stub).

Depends on: F1, F2, F5 (`view-picker.js`, `confirm-dialog.js`, `credits.js`), F9 (route), FX (`city-search.js`,
`currency-list.js`).

Tests first: `sections.test.js` renders each of the eight sections in its normal, offline and error state and
checks: every input has a label; groups are fieldsets with legends; the city field carries the combobox
attributes; the currency select always contains the stored value; the Data section's empty list; the delete
control is disabled offline; no banned glyphs. `notify.test.js`: the five states of blueprint 6.5, including
the installed iPhone.

Done when:
- Every control in blueprint 6.1 to 6.7 exists and does what its row says, or is not shown. Each row of the
  table in blueprint 5.3 is checked by changing the setting and looking at the page that row names, including
  the classic parts under the landing (now knob, leg times, day thumbnails, Spending total, smooth scrolls).
- The page works before the migration (status line "Saved on this device") and with it (`--state migrated`), and
  opens offline from the precache.
- Profile-backed fields save on change, show "Saved" or the error line, and roll back on failure. A name of 100
  characters is accepted.
- Changing Square layout keeps focus on that control. The "On this page" chips and the Done link work.
- "Delete all my trips" needs the typed word (any case), calls `clearAllUserData({ keepProfile: true })`, clears
  ticks for the user's own trips only and the offline copies, and leaves the profile, role and prefs in place.
- The view picker applies at once, offers Undo to the baseline, and reports a failed load without changing the
  selection. Until the picker images exist it shows the designed placeholder in the reserved boxes.
- The notification row matches blueprint 6.5 on each platform; the test notification arrives on desktop Chrome.
- The whole page is usable with the keyboard alone and at 320 px width; it scrolls normally in square mode.
- The profile wizard behaves exactly as before (it is FX's file and is not edited here).

---

## View tasks

Each view is built in two parts by one builder (short names VA1 and VA2, VB1 and VB2, VC1 and VC2). Part 1
(wave 3) is everything that can be built and checked on
fixtures: both renderers, the skin, the restyle of the classic cards. Part 2 (wave 4) is the view on the real
controllers and its acceptance. This removes the circle in which a view was "done" only with F10 and F11, and
F10 and F11 only "with each real view".

Common to VA, VB and VC:

- Owns only its own folder `js/views/<id>/**` (including tests there) and `css/views/<id>.css`. It replaces the
  F0 placeholder renderers. It edits no shared component, no shared CSS, no controller and no fixture: if
  something is missing, the view asks the standing owner (ground rule 8) for an option rather than copying it.
- Reads blueprint section 3 (the contract and the patching rules), section 8 (the three CSS tiers, variables,
  photo frame, themes, motion), section 4.3 (the trip bar is the only chrome on a trip page) and section 10
  (what not to copy from the preview).
- CSS rules every view follows: every selector starts with `[data-view="<id>"][data-view]`; no bare element
  right after the scope; no `position: fixed`; layout by width uses container queries on `.tv-landing`, not
  viewport queries, for anything inside the trip page; entry motion only when `ctx.animate` is true; sets
  `--tv-pinned-h` per breakpoint and keeps pinned chrome within 112 px on phones.
- States every view must render. Dashboard: ready with one live plan, with two, with none; nothing upcoming;
  empty; load error; stale list; generating (with and without a known day total); failed, own and shared;
  shared as viewer and as editor; a plan without a cover; a plan without dates; a plan in the home city; no
  home currency; a currency without a rate; a briefing still pending (reserved space). Trip landing: upcoming,
  tomorrow, live (with and without a next stop), past, no dates; generating over an old plan, failed, no days;
  viewer, editor, owner; imported trip (no Regenerate, no pace or stay facts); ground journey; multi-city with
  a long title; no cover; no map points; offline copy; entry check still running; venue photos off.

**Part 1 (wave 3).** Depends on F0, F5, F6, F7, F11a, F13b.

- Tests first: `js/views/<id>/dashboard.test.js` and `trip.test.js` render every fixture and assert the sections
  listed below are present for the states that have them and absent for the states that do not; plus any pure
  helper of its own. The four rule tests from F0 must pass for the view at all times.
- Checked on the fixture page (`previews/tools/render-fixture.html`), where the trip screen is the view's
  landing around the real classic section and day cards, so the card restyle is part of this part.
- Done when: every state above renders on the fixture page at phone (390 px), small phone (320 px), tablet
  (820 px) and desktop (1280 px and 1440 px), in dark and light, with reduced motion, with no failure from the
  harness checks that do not need a controller (overflow, clipped text, glyphs, 44 px targets, reserved image
  boxes, one `h1`, the sticky check, the pinned-chrome cap); the first screens sit beside the preview PNGs for
  review; both renderer files are under 400 lines each (split by section into more files in the same folder
  if needed); the view's JS and CSS are within the budgets of blueprint 9.4 item 11.

**Part 2 (wave 4).** Depends on part 1, F10, F11b, F12 (for the picker).

- Done when: the whole acceptance checklist in blueprint 9.4 passes for the view on the real app with the mock
  backend, at the same widths and themes, against the dev server and against the gate build under
  `vite preview`; switching to the view and booting in it give the same computed styles; the screenshots sit
  beside the preview PNGs for review. Defects in a controller or a shared component go to its standing owner.

### VA. Departures

Owns: `js/views/departures/**`, `css/views/departures.css`.

Preview to reproduce: `previews/a-departures/dashboard.html`, `trip.html`, `src/*.css`, and the PNGs
`dashboard-phone.png`, `dashboard-desktop.png`, `dashboard-phone-light.png`, `trip-phone.png`, `trip-desktop.png`.
Character: a departures board. Mono type for dates, times, counts and money; flap digits for countdowns; the
boarding-pass shape (perforation and notches) for the two lead cards and the trip hero only.

Dashboard sections, in order:

| # | Section | Phone | Desktop | Shared components |
|---|---------|-------|---------|-------------------|
| 1 | Greeting row (`h1` "Good morning, Ty", date in mono, Plan a trip, Import a trip) | one row plus buttons; first trip content within 150 px of the nav | adds the summary sentence and two clocks (trip time from the lead plan's `timezone`, home time from `user.homeTimezone`, ticking from `now.iso` through `formatClock` in `mountDashboard`; the home clock is left out when the home timezone is unknown) | `html`, `icons` |
| 2 | Happening now, with count | boarding pass for the lead plan: cover with "Live now" pill and credit chip, "Day [1][0] of 12" in flaps, typical weather, day segments, dates and days left, today's date, next stop with time, how many more today, Open today (`todayHref`), Whole trip (`wholeHref`). Other live plans as compact rows with Open today. | the pass gains a second column: Later today (up to 3), tomorrow, plan end date, activities estimate | `photo-frame`, `flap`, `segments`, `readiness-list` (chip) |
| 3 | Next departure, with date | boarding pass: cover with "3 to do" pill, flap countdown "days to departure", route line, Departs, Returns, Length, Travellers, typical weather, "Left to do before you leave" (todo items), "Open <title>" | sits beside section 2 | `photo-frame`, `flap`, `route-line`, `readiness-list` |
| 4 | Your trips, with count: search, filter (All, Now, Upcoming, Past, Shared with me), then board sections Happening now, Upcoming ("Soonest first. Costs are per person, activities only."), Past plans | rows: thumbnail, title and flag, flap countdown or day number, dates and length, readiness chip, cost | tables with column headers (Departs, Destination, Departs in, Length, Activities estimated, Readiness) and explicit `table`, `row`, `columnheader` and `cell` roles, because CSS turns them into rows on phones; past plans in two columns | `filter-bar`, `photo-frame` (thumb), `flap`, `state-cards` |
| 5 | Past plans show the latest 6 with "Show all 16 past plans" (`pastToggleHtml`). While a search or filter is active (`filter.expanded`) every past row is shown. | same | all shown | `state-cards` |
| 6 | Travel stats: four large mono numbers (plans, countries, cities, days planned), then rows (calendar days covered, activities planned, most planned, longest), then countries by number of plans as flag chips | stacked | numbers left, rows right | `html` (flag chip) |
| 7 | Short hops from the home city | horizontal rail of 4:5 tiles | row of seven | `photo-frame` (tile) |
| 8 | Foot: the estimate and typical-weather note, photo credits list | | | `credits` |

In-progress and edge states (preview "Other states"): "Still being planned" card with day segments, "4 of 13
days planned" (or "4 days planned so far" when the total is unknown), minutes to go and "Tell me when it is ready"; "Planning stopped" card with Try again and Delete
trip; shared row; offline and load-error banners; the empty dashboard ("Welcome, Ty", Plan your first trip,
Import a trip, the import hint, a short list of hops); route line variants for coach, train or ferry, several
cities, a suggested flight with no times, and a plan at home.

Trip landing:

| Part | Content | Notes |
|------|---------|-------|
| `bar` | Trips, title with dates beneath in mono, More. From 1024 px the bar also shows Share, Export PDF, Edit trip and holds the docked tab row (`tabsSlotFrom: 1024`). | `trip-topbar`, `menu`. On phones the bar is not sticky and scrolls away. From 1024 px it pins. `--tv-pinned-h` is the tab row height on phones and the bar height on desktop. |
| `hero` | Boarding-pass hero: cover with the status pill (`hero-status` region: "Upcoming, 3 to do") and credit chip, title and flag; perforation; flap countdown (or "Day N of M" when live, with Open today); route line; Departs, Returns, Length, Travellers; action row Share, Export PDF, Edit trip, More | desktop: cover left, pass details right. `photo-frame`, `flap`, `route-line` |
| `hero` | Facts card: Estimated cost (large, "per person, activities only"), Stops, Typical weather, Pace, Stay; then `ctx.slots.notes` | `glance` |
| `tabs` | The tab list, with a compact back arrow (`tabsHtml({ withBack: true })`) that shows only while the row is pinned. On phones this row pins after the hero scrolls away. From 1024 px the controller docks it in the bar. | `tabs`, `stuck` |
| `planIntro` | Before you go: header with "1 of 4 ready" and the meter; one row per area with status and one action; on desktop a table with Item, Status, Next step (explicit table roles) | `readiness-list`. On phones section cards are hidden while closed; a row opens its card below the list and scrolls to it (blueprint section 10, row 22). |
| `between` | Trip map: a row of day chips (All, 1 to n), the map slot, Open full map, the caption; then the "Day by day" heading with the day count and the typical-weather note | `day-index` (chips), one `[data-map-slot]` |
| day cards | Restyled as board rows: number chip in the day colour, title, date, stops, cost, typical weather; on desktop a table-like row with the same columns | CSS on the existing cards plus the inert block from `day-extras` |
| `planOutro` | The estimate and typical-weather foot note. No credits: the page foot prints them. | |

### VB. Concierge

Owns: `js/views/concierge/**`, `css/views/concierge.css`.

Preview to reproduce: `previews/b-concierge/dashboard.html`, `trip.html`, `src/*.css`, and the PNGs
`dashboard-phone.png`, `dashboard-desktop.png`, `dashboard-phone-light.png`, `trip-phone.png`, `trip-desktop.png`.
Character: a calm morning briefing. One sentence leads, large photography, large serif numerals, thin rules
instead of boxes, generous space.

Own pure helper, tested first: `briefingSentence(model)` in `js/views/concierge/briefing.js`, returning parts
(`[{ text, href }]`) for the cases the preview lists: nothing running; one plan running; two plans running;
leaving tomorrow; everything ready; nothing upcoming; planning in progress; brand-new account. It speaks about
plans, never about where the user is. A second helper, `tripBrief(model)`, builds the trip's "brief" sentence
from `model.brief` with the short form for imported trips (blueprint section 10, row 11).

Dashboard sections, in order:

| # | Section | Phone | Desktop | Shared components |
|---|---------|-------|---------|-------------------|
| 1 | Date eyebrow and the briefing sentence as the `h1`, with links to the plans it names. Clauses that depend on late data (the name, a readiness count) are `lead` region spans inside the `h1`; the `h1` element is never replaced. The chooser slot follows this block. | sentence fills the first screen's top half and counts as the first trip content | Plan a trip and Import a trip sit top right | `html` |
| 2 | Happening now, with count and one explaining line when two plans run | lead: large cover with title, flag, dates and "Day 10 of 12" in numerals over the scrim; day segments; rows Today, Next stop, Tonight, Typical weather; Open today (`todayHref`); "See the whole trip" (`wholeHref`). Other live plans: thumbnail row with Open today. | cover left, numerals and rows right | `photo-frame`, `segments` |
| 3 | Plan a trip, Import a trip (phone position), then search and filter chips (All, Now, Upcoming, Past, Shared with me) | chips scroll sideways | one row | `filter-bar` |
| 4 | Upcoming, with count and one line ("Soonest first.") | lead "Next departure": cover, title, dates and length, "12 days to go" numerals, typical weather, estimated cost, "Before you leave" with todo items and one "Settled" line. Other plans: cover, title, dates, one facts line, days numeral, readiness meter with "2 to do" or "Ready", cost. | lead as a wide two-column block; others three across | `photo-frame`, `readiness-list` |
| 5 | Stats as one sentence ("22 trips, 13 countries, 240 days planned.") with flags and country names | | sentence left, flags right | `html` |
| 6 | Past plans by month, newest first; the two latest months open, older months as `details` (with `data-key`) with "Show the 10 plans"; every month is open while `filter.expanded` is true | compact rows: thumbnail, title, dates and length, cost | month label in a left column | `photo-frame` (thumb) |
| 7 | Short hops from the home city | snap row of tiles | grid | `photo-frame` (tile) |
| 8 | Foot: estimate and typical-weather note, photo credits | | | `credits` |

In-progress and edge states: "Still being planned" card ("4 of 13 days planned", segments, "You can leave this
page and the planning carries on."); "Planning stopped" with Try again and "Delete this trip"; a shared plan
("Shared with you. You can view it."); "Nothing has been shared with you yet." under the Shared filter; load
error; stale line with Try again; the empty dashboard ("Welcome, Ty. Nothing is planned yet.") with Plan a trip,
Import a trip and three hop tiles.

Trip landing:

| Part | Content | Notes |
|------|---------|-------|
| `bar` | Trips and More, laid over the top of the hero on phones (the hero slides under it). From 1024 px one row: Trips, title, the docked tab list (`tabsSlotFrom: 1024`) and the labelled actions. | `trip-topbar`, `menu`. The bar pins at every width. |
| `hero` | Full-bleed hero: title in the heading face, sized by length (three steps chosen in the renderer from the title's character count and set as a data attribute), dates, "10 days, 9 nights. 2 travellers.", the countdown in numerals ("100 days to go") in the `hero-status` region, credit chip. Live: "Day 3 of 10" with Today, Next stop (from `model.live.today`) and Open today. No cover: the designed placeholder with the same text block. | `photo-frame` |
| `hero` | Actions row (Share, Export PDF, Edit trip), then `ctx.slots.notes` | |
| `tabs` | The tab list. On phones it is its own row after the actions and pins under the bar (bar and tabs together at most 112 px). From 1024 px the controller docks it in the bar. | `tabs` |
| `planIntro` | The brief: the sentence; facts (Stops with area count, Typical weather, Pace, Stay); planned spend against budget with a bar, both per person, and the local-currency line; a one-line readiness link that jumps to Before you go | `glance`, `readiness-list` (meter) |
| `planIntro` | The ten days (heading uses the real day count in words up to twelve): the map slot, then the day index as a list with thumbnails | one `[data-map-slot]`, `day-index` (list) |
| `planIntro` | Before you go: "1 of 4 ready", the meter, one sentence, the four rows; the Reservations row lists its items | `readiness-list`. On phones section cards are hidden while closed and open below the list (section 10, row 22). From 768 px of container width Flights, Entry requirements and Where to stay are sections of their own and start open (`openSections` with `openSectionsMinWidth: 768`). |
| `between` | Where you will be (area tiles that jump to the Discover tab), Ways to save (two tips and "See all 4 in Spending"), then the "Day by day" heading | `photo-frame` (tile) |
| day cards | Restyled: a large serif day numeral, title, date, typical weather, stops and cost, "Show the 5 stops" from the inert block | `day-extras` |
| `planOutro` | The foot note. No credits: the page foot prints them. | |

Phase rules from the preview: while live, Before you go collapses to one line; for a past plan the planned-spend
block leads the brief and readiness is gone.

### VC. Atlas

Owns: `js/views/atlas/**` (including `atlas-page.js`), `css/views/atlas.css`.

Preview to reproduce: `previews/c-atlas/dashboard.html`, `trip.html`, `trip-long-title.html`, `atlas.html`,
`build/*-css.mjs`, and the PNGs `dashboard-phone.png`, `dashboard-desktop.png`, `dashboard-phone-light.png`,
`trip-phone.png`, `trip-desktop.png`, `trip-desktop-day-selected.png`, `trip-phone-full-map.png`,
`trip-phone-long-title-fold.png`, `atlas-phone.png`, `atlas-desktop.png`.
Character: a map and a logbook. The world plate, a time rail with month marks, passport stamps, day colours.

Own pure helpers, tested first: `atlasPlates(pins)` (which of World, Europe, East Asia, Southeast Asia and
Australia to offer: a regional plate is offered only when it holds a pin; Europe is drawn from `LAND_EUROPE`, the
other three are crops of `LAND_APAC`); `stampRows(stats.byCountry)`;
`railGroups(sections)` (month marks for upcoming, month groups for past).

Dashboard sections, in order:

| # | Section | Phone | Desktop | Shared components |
|---|---------|-------|---------|-------------------|
| 1 | Briefing as the `h1`, two lines ("Day 10 of 12 in Norway." and, quieter, "Reykjavik is next, in 12 days.") | first lines of the page | Plan a trip and Import a trip to the right | `html` |
| 2 | Happening now, with count and today's date | lead card: cover with credit chip and title, "Day 10 of 12", days left and end date, day segments, a next-stop box (time, "Next stop today", title), Open today (`todayHref`), Open whole trip (`wholeHref`). Other live plans as rows. Then Plan a trip and Import a trip. | card in the right column beside the plate | `photo-frame` |
| 3 | The atlas plate: land, graticule, arcs from home, pins by phase, labels for live plans and the next departures, "Open atlas", the three stats (plans, countries, days planned), a row of flags and "Open passport" | a band about 170 px tall; the whole band is one link to `#/atlas` | a large plate with the stats down its left edge and a legend (Happening now, Upcoming, Past, Home). The plate is one link to `#/atlas` here too and its pins are decorative (blueprint section 10, row 23). | `world-map` |
| 4 | Trips, with count: search and filter chips (All, Upcoming, Past, Shared with me) | | search and chips on one row | `filter-bar` |
| 5 | The time rail, Upcoming ("Soonest first"), with month marks: the next departure expanded (thumbnail, "12 days to go", "Next departure", title and flag, readiness chip, dates, length and cost, typical weather line, todo items, a "Settled" line, "Open checklist"); other plans as rows with days to go and readiness chip; the rail ends with "Nothing planned after 8 Mar 2027." and a Plan a trip link | one column | rail left; the Passport panel right (a stamp per country with its `code3`, name and "3 plans" or "now"; the name alone when there is no code; "Coming up" stamps with their date) | `photo-frame` (thumb), `readiness-list`, `flap` (optional) |
| 6 | Past plans on the same rail, by month, the two latest months open and older ones collapsed with their flags (all open while `filter.expanded` is true); compact rows; the rail ends with "First plan, 25 May 2026" | one column | rows in three columns | `photo-frame` (thumb) |
| 7 | Short hops from the home city, nearest first, each with its distance | snap row | a rail marked in kilometres | `photo-frame` (tile) |
| 8 | Foot: photo credits, "Map outline: Natural Earth, public domain." | | | `credits` |

In-progress and edge states: a plan being planned sits on the rail ("Planning now", "4 of 13 days planned",
segments, "Tell me when it is ready"); a stopped plan ("Planning stopped", "Stopped after day 4 of 13", Try
again, Delete trip, no Delete when shared); a shared plan; a plan with no photo uses the placeholder with its
flag; the empty dashboard ("Your atlas starts in Singapore": a plate with the home pin, zeroed stats, Plan a
trip, Import a trip); load-error and offline banners. Without a home city the plate draws pins and no arcs.

The Atlas page (`#/atlas`, `atlas-page.js`): `h1` "Atlas" with the date span of all plans and the three stats;
plate switcher as a radio group (the regional outlines come from a dynamic import of
`js/views/shared/world-land-regions.js`, with the world plate shown until they arrive and if they fail); legend;
the plate, drawn with `interactive: true` (a labelled group; pins are pointer targets with 44 px hit circles and
are not tab stops); a Places list (`placesListHtml`: one button per place, coincident places grouped, "Singapore,
3 plans"), which is the keyboard and touch path to every place; a place card for the selected place, filled
from `model.pins` and `model.cardsById` (cover, city, title, status line, dates, Open today or Open trip as
plain links, and Previous and Next buttons when the place has several plans or to step through places);
Passport stamps (past and current plans, then "Coming up"); "Calendar days with a plan" as bars by month with
the total and "overlaps counted once"; a facts list (furthest north, furthest south, furthest from home, most
planned), distances in kilometres. Its states: skeleton, load error, stale banner, and the empty atlas. All
wording follows blueprint section 10, row 3.

Trip landing:

| Part | Content | Notes |
|------|---------|-------|
| `bar` | Trips, More; from 1024 px also Share, Export PDF, Edit trip. Once the cover scrolls away the trip name joins the bar and wraps instead of cutting off. | `trip-topbar`, `menu`, `stuck`. The bar pins at every width. |
| `hero` | Cover: countdown chip in flaps ("100 days to go", or "Day 3 of 10") in the `hero-status` region, credit chip, flag and title, dates in mono, "10 days, 9 nights", "2 travellers". From 1024 px a map slot beside the cover. | `photo-frame`, `flap`, `[data-map-slot data-map-from="1024"]` |
| `hero` | Actions row on phones (Share, Export PDF, Edit trip); the glance grid: Ready (links to Before you go), Stops, Estimated cost, Typical weather, Pace, Stay; then `ctx.slots.notes` | `glance` |
| `tabs` | The tab list as its own row, with in-page links (Day by day, Before you go, Flights, Entry, Stay) from 1024 px | `tabs`. Not pinned. |
| `planIntro` | Day by day: intro line; below 1024 px the second map slot with "Open full map"; then the day strip (a cell per day: number in the day colour, date, title, typical weather, stops, cost, "Show on map"; the selected cell shows "Open day N") | `[data-map-slot data-map-below="1024"]`, `day-index` (strip). The controller keeps the one map node in whichever slot matches, so the phone order (heading, intro, map, strip) and the tab order agree, and the map is inside the Plan panel on phones. |
| `planIntro` | Before you go: "1 of 4 ready", meter, one sentence, rows with tags and one action each | `readiness-list` |
| section cards | Shown as titled sections (Flights, Entry requirements, Where to stay), open on first render (`openSections`, min width 0) | CSS on the existing cards |
| `between` | "The days" heading | |
| day cards | Restyled: day-colour edge, number chip, date, title, theme sentence, typical weather, first to last time, cost, up to four photos (none when venue photos are off), "Show 5 stops" | `day-extras` |
| `planOutro` | Nothing, or a short note. The credits and the map attribution are in the page foot. | |

Extra states for this view: the map when tiles cannot load (the drawn fallback with its note); full-screen map
on a phone with the day row; a long multi-city title in the cover and in the pinned bar.

---

## Integration and QA tasks

### Gates G0 to G4 (the integrator)

One integrator closes each wave. A gate is not a task with files of its own; it is the only moment when the
whole tree is required to be green.

At every gate:
- `npx vitest run` (everything) and `npx vite build`. Both green, or the gate stays open and the failing file's
  owner fixes it.
- A snapshot build is written to a directory outside the tree's `dist/` (`npx vite build --outDir <dir>`), so
  later screenshots have a fixed target under `vite preview`.

Extra at single gates:
- G0: `capture-baseline.mjs` output equals the F13a files (FX and F11x changed nothing visible). No moved
  function is defined twice.
- G2: with no view, the classic trip page equals the baseline apart from the listed tab ARIA diff. The private
  weather helpers and the mutating transport normalisation are gone from `trip-detail.js`.
- G3: the integrator runs `shoot-app.mjs --task picker` (sample fixtures) and writes the first six picker
  images to `public/img/views/`. The cascade probe and a first list of real shared components give equal
  computed styles for boot-in-view and switch-to-view on the gate build.
- G4: the same computed-style check for each real view; budgets of blueprint 9.4 item 11 measured.

### Q1. Integration pass

Owns: nothing new; it asks standing owners for fixes. It removes nothing from classic.

Depends on: gate G4.

Steps:
- `npx vitest run` and `npx vite build` on the whole tree. No stub is left: search for the F0 stub comment
  (the frozen stub view is the one allowed exception).
- Size check against the budgets in blueprint 9.4 item 11 (a miss is a defect, not a note): no new JS file over
  800 lines, list any over 400 with the reason; view chunk and CSS sizes; shared size; Leaflet and the regional
  outlines only in their own chunks; entry growth.
- Both server states: `--state premigration` (default) and `--state migrated` through the screenshot tool for
  the dashboard, a trip and Settings. Two-device prefs: run the interleavings of blueprint 9.1 by hand with two
  browser profiles against the `migrated` mock.
- Fallbacks: square layout shows classic on both screens; a blocked view chunk reloads once, then shows classic
  and one toast; offline dashboard and offline trip open from saved copies with a view applied; offline
  `#/settings` opens.
- Service worker: build, serve with `npx vite preview`, load once, go offline, reload: the dashboard and a saved
  trip open in the chosen view, and a switch to another view works offline.
- Requests: record the network log of the dashboard and of a trip page for each view and compare it with
  blueprint 9.4 item 10.
- Every setting: the table in blueprint 5.3, row by row, on the real app.

Done when: all of the above pass and the open items are routed to their owners and closed.

### Q2. Visual acceptance against the previews

Owns: C `previews/acceptance/**` (screenshots and contact sheets only).

Depends on: Q1.

Steps:
- Run the matrix against the gate build under `vite preview`, and once more against the dev server: 3 views x
  (dashboard, trip, and for Atlas the atlas page) x (phone, desktop) x (dark, light) x the states listed under
  "View tasks". Add Settings and the chooser in both themes, and each trip page with the chat open at 1440 px.
- Build side-by-side sheets: preview PNG next to the app screenshot for the first screen and for the full page.
- Record each visible difference as either "documented in blueprint section 10" (rows 1 to 28) or a defect for
  the owner of the file that causes it.

Done when: every defect is fixed or accepted in writing by the owner, and the sheets are in
`previews/acceptance/` for him to look through. The sheets are made from his data and stay out of git with the
rest of `previews/`.

### Q3. Accessibility, copy and motion audit

Owns: nothing new.

Depends on: Q1.

Steps:
- Keyboard walk of each view's dashboard and trip page, Settings, the chooser (arrow keys keep focus in the
  group; Undo returns to the baseline), the More menu and phone sheet, the avatar menu (menu mode with a screen
  reader), the confirm dialog, the Atlas page (Places list and place card) and the full-screen map: order,
  visible focus, Escape, focus return to a visible control.
- Headings and landmarks: one `h1`, ordered `h2` and `h3` (the chooser's `h2` comes after the `h1`), labelled
  sections; live regions announce saves, view changes, PDF progress and readiness changes; flap numbers are read
  as numbers; board tables keep their roles on phones.
- Contrast in both themes for every text and control colour each view introduces (4.5 to 1, or 3 to 1 for
  large text and control borders).
- Targets of 44 px at phone width (the tool reports them), including zoom buttons and plate pins.
- Reduced motion through the OS setting and through the pref: no flap animation, no map fly-to, no smooth
  scrolling anywhere (including the chat, the wizard, back to top and the square itinerary), no shimmer.
- Copy: the rule tests pass; read every new string once for sentence case, "typical", "about", "per person",
  "planned" and "past plans"; long titles at 320 px.

Done when: no open item of severity high or medium remains.

### Q4. Devices and the owner gate (run by the integrator)

Owns: `public/img/views/*.webp` (regenerated from the finished views with `shoot-app.mjs --task picker`, sample
fixtures only).

Depends on: Q2, Q3.

Steps:
- On the owner's iPhone as an installed app: safe areas, the trip bar as the only chrome under the status bar,
  the open day header under the pinned bar, the chat button, the full-screen map, the bottom-sheet More menu
  inside the glass bar, a rotation (the map and the tab list change slots), the notification row's wording in
  Settings.
- On desktop at 1280 and 1440 px, and with the chat panel open.
- On the square Android phone: classic on both screens, the visible back button, the square toggle in the nav,
  no Atlas link in the nav, Settings scrolling normally.
- Hand the owner a short list of what waits for his word, and do none of it:
  1. committing the work;
  2. before any commit, two `.gitignore` changes: anchor line 14 as `/ARCHITECTURE.md` (the bare pattern also
     ignores `docs/redesign/ARCHITECTURE.md`, so the blueprint would be left out of the commit), and add
     `previews/fixtures/`, `previews/baseline/` and `previews/acceptance/` (they hold his real trips, profile and
     dates);
  3. applying `supabase/migrations/022_profile_prefs.sql`;
  4. deploying;
  5. confirming that "Delete all my trips" keeps the profile (blueprint risk 1);
  6. confirming OpenStreetMap tiles as the map source for now (risk 4);
  7. confirming that activity costs are shown as per person (risk 13);
  8. allowing the read-only capture of five more trips for the test fixtures, if not given yet (risk 14);
  9. real push notifications as a later backend task (risk 16).

Done when: the owner has the list and the acceptance sheets. Nothing has been committed, pushed, deployed or
applied.

---

## Build order

Seven waves (0a, 0b and 1 to 5). Inside a wave every listed task runs in parallel; a wave starts only when the gate before it is
closed. The file ownership table guarantees that no two tasks of one wave touch the same file.

| Wave | Runs in parallel | Why these can run together | Gate |
|------|------------------|----------------------------|------|
| 0a | F13a | Alone: it records the untouched tree. | none (its files are the reference) |
| 0b | F0, FX, F11x | F0 only creates new files and edits the two package files. FX and F11x move code out of files that only they own (FX: the transport card, the entry card, the two advisors, the profile wizard; F11x: `trip-detail.js`) into their own new modules. No common file. | G0 |
| 1 | F1, F2, F3, F5, F13b | Each owns its own modules. All need only wave 0. F3 uses today's rate table, so it does not wait for F2. | G1 |
| 2 | F4, F6, F7, F8, F9, F11a | F4 needs F1, F2, F3. F6, F7 and F8 need F5. F9 needs F1 and F2. F11a works against the stub view and needs none of the other wave 2 tasks. | G2 |
| 3 | F10, F11b, F12, VA1, VB1, VC1 | F10 and F11b integrate against the frozen stub view, so the three views can replace their own renderers at the same time. Views work on fixtures and the fixture page. F12 needs the route from F9. | G3 (first picker images) |
| 4 | VA2, VB2, VC2 | Each view is checked on the real controllers; each owns only its own folder. Defects elsewhere go to standing owners, who are on call in this wave. | G4 |
| 5 | Q1, then Q2 and Q3 in parallel, then Q4 | Q2 and Q3 read the same gate build and own different outputs. Q4 needs both. | owner gate |

Dependencies at a glance (a task needs every task in its right-hand cell to have passed its gate):

| Task | Needs |
|------|-------|
| F13a | nothing |
| F0, FX, F11x | F13a |
| F1, F2, F5 | F0 |
| F3 | F0, FX, F11x |
| F13b | F0, F13a |
| F4 | F1, F2, F3, FX |
| F6 | F0, F5 |
| F7 | F0, F3, F5 |
| F8 | F1, F2, F5 |
| F9 | F1, F2 |
| F11a | F11x, FX, F1, F5, F0 (stub view) |
| F10 | F1, F2, F4, F5, F9 |
| F11b | F11a, F3, F4, F6, F7 |
| F12 | F1, F2, F5, F9, FX |
| VA1, VB1, VC1 | F0, F5, F6, F7, F11a, F13b |
| VA2, VB2, VC2 | its own part 1, F10, F11b, F12 |
| Q1 | gate G4 |
| Q2, Q3 | Q1 |
| Q4 | Q2, Q3 |

Critical path: F13a, F11x, F3, F4, F11b, a view's part 2, Q1, Q2, Q4. The highest-risk task is F11 (all three
parts); it has the baseline comparison at G0 and G2 and the stub-view acceptance at G3 before any real view depends on
it.

What may slip without blocking others: the fixture capture in F13b (synthetic rows stand in), the picker images
(the placeholder stands in until G3), the regional Atlas outlines (the world plate stands in).
