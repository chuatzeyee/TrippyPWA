# Hand-offs between tasks

Kept by the orchestrator. Builders: read "Rulings" in full, then search this file for your task id
(for example `grep -n "F5" docs/redesign/HANDOFFS.md`) to find requests addressed to you and the API notes of
the tasks you depend on. A ruling here overrides TASKS.md and the blueprint where they differ.

## Rulings

R1. Gate G0 is closed (wave 0: 1,507 tests pass, build passes, the classic pages equal the baseline byte for
    byte). The check "the app build emits one CSS file per view" moves to gate G2, because only F9's edit of
    `js/main.js` (blueprint 4.4 items 1 and 3: the static import of `preloadActiveView` AND the call
    `if (hasLocalSession()) preloadActiveView();`) puts the views into the app build. Until then the proof is
    `node js/views/fixtures/checks/view-css-build.mjs` (exit 0). From G2 on it is
    `node js/views/fixtures/checks/view-css-build.mjs --dir <gate build dir>`.
R2. Accepted from F0: the contract field `TripCardModel.briefingPending` (F4 sets it); the extra files under
    `js/views/fixtures/`; the fixture `DASHBOARD_FIXTURES.filtered` (F4 confirms that `applyDashboardFilter`
    narrows `sections` and `pastByMonth` only and leaves `cardsById`, `live` and `next` whole, or asks the F0
    steward for a fixture change); the stricter rules in `css-rules.test.js` and `view-contract.test.js`. These
    tests are the law for every view and shared component.
R3. The frozen stub view pins these interfaces; F5 (`menu.js`), F6 (`tabs.js`) and F11a follow them: menu trigger
    `button[data-menu-open="<id>"]` with `aria-haspopup`, `aria-expanded`, `aria-controls`; panel
    `dialog#<id>[data-menu]` holding `[role=menu]` and `[role=menuitem]`; tab ids `td-tab-<key>` with
    `aria-controls="td-panel-<key>"` for plan, spending, prep, towns.
R4. Pending lists in `js/views/boundaries.test.js`: a builder who moves a reduced-motion read, a smooth scroll or
    an AM/PM site into `js/lib/motion.js` or `js/lib/locale.js` says so in its report. The F0 steward prunes the
    list at the gate (`RULES_STRICT=1 npx vitest run js/views/boundaries.test.js` shows stale entries).
    Nobody but the F0 steward edits the four rule tests, `js/views/contract.js` or `js/views/fixtures/**`.
R5. `'trippy:ticks'` has one home: `TICKS_EVENT` in `js/data/tick-store.js` (F2). FX switches
    `js/components/entry-card.js` to import it at a later gate; until then the literal must stay identical.
R6. `QUICK_KEYS` in `js/lib/tick-keys.js` stays. F11a switches `renderTripQuickChecklist` to use it.
R7. Ownership additions: `css/components/entry-card.css` and `css/components/transport-card.css` belong to FX.
    `js/lib/pdf/logistics-page.js` belongs to FX for the one import-path change to `../journey.js` (done at Q1).
    `previews/tools/capture-baseline.mjs` and `previews/baseline/**` are looked after by the F13b builder from
    wave 1 on (small tool fixes only; the baseline files themselves are never re-captured without the
    orchestrator saying so).
R8. The briefing query (blueprint 7.2, risk 2) was run once, read-only, by the orchestrator on 2026-11-20 against
    the project's PostgREST: the two-alias form with `stops.date=gte.` and `stops.date=lte.` WORKS (HTTP 200;
    the filter applies to the `stops` alias only, `days` stays whole; 3.6 to 10 KB per plan, 34 KB for five
    plans). F2 uses that form, keeps the normaliser able to read the single-embed fallback, and writes the
    comment. F2 does not need to call the real project.
R9. Owner-data fixtures now in `previews/fixtures/` (never committed, never copied into `js/`, `css/`, `public/`
    or a test file): `trips-list.json` (22 plans, old list select), `profile.json`, and one full row each
    (`select=*,itinerary_days(*,activities(*))`, an array with one row): `trip-hk.json` (upcoming, flights),
    `trip-live-oslo.json` (live until 21 Nov 2026, three cities), `trip-multicity-helsinki.json` (three cities,
    past), `trip-ground-genting.json` (bus journey, `extras.transport`), `trip-homecity-singapore.json` (home
    city), `trip-imported-hokkaido.json` (`wizard_state.imported` true, booked flights),
    `trip-settled-melbourne.json` (flights settled, 9 itinerary days over a 10 day span). A test may READ these
    only if it skips itself when the folder is missing (the folder does not exist in CI), and may hold only
    derived values (status texts, counts), never names, places or dates copied from the rows.
R10. `supabase/migrations/` is git-ignored: migration 022 needs `git add -f` at hand-over (Q4 list). Nobody
    applies it.
R11. Pace: finish the task, prove it with its own tests, report. Do not build extra tooling or documents the
    task does not ask for. Leave no owner data in /tmp.

## Requests and API notes from wave 0 (verbatim from the builders' reports)

### From: F13a baseline capture (status done)
Notes:

NORMALISATIONS: none. The saved file is the outerHTML of #app plus one trailing newline, unedited. Variance is removed at the source instead (listed in the script header as pinned inputs): frozen clock, timezone Asia/Singapore, locale en-SG, dark theme, forced 4G connection type, seeded storage (session, home currency from the profile fixture as a signed-in device has it, theme, and trippy-square-mode=on for square), 0 s CSS animations and transitions, a fresh browser context and one direct page load per screen. I checked that the 0 s rule changes nothing: a run with real animation timings gave the same bytes. The only ids not from fixtures are td-chat-title-1 and td-chat-drawer-1 (a per-load counter, stable); #app holds no blob URL or cache-busting query.

THINGS THAT DIFFER FROM WHAT WAS ASKED OR FROM shoot-current.mjs (please read):
1. --force guard. A plain run refuses to overwrite captures that already exist (exit 2) unless --force is given. Reason: the tree is not a git repository, so an accidental re-run by a later builder would destroy the reference with no way back. First-time writes and --out to an empty dir behave as specified.
2. previews/baseline/http-cache/ (95 files, 16 MB). The tool does not let Chrome fetch from other hosts. Chrome runs with a resolver rule that fails every host but the dev server, and external GETs (covers, venue photos, fonts, flags) are fetched by the script once, recorded, and replayed. I added this because it proved necessary: an image that fails changes the HTML (the dashboard swaps src to the fallback and drops srcset), and Wikimedia answered bursts with 429, which made an early run differ by 1,300 characters. With the recording a check needs no network. A check never writes into previews/baseline; anything new it has to fetch goes to its temp dir.
3. Production Supabase. auth, rest, functions are answered from fixtures and the realtime WebSocket is refused at the resolver (shoot-current.mjs lets that socket connect; request interception cannot see it). What does reach the production project: anonymous GETs of public storage objects (/storage/v1/object/public/, cover and venue photos), exactly as shoot-current.mjs allows and as the cover-image requirement needs. 43 such objects, fetched without credentials, twice in total during this task (exploration and the baseline recording) and never again by a check. If rule 1 is meant to exclude even these, say so: the recording already makes them unnecessary for every later run.
4. The app issues one write on trip load, PATCH /rest/v1/trip_collaborators (claimInvitations). It is answered locally with an empty body; the run summary counts it.
5. Locale and timezone are pinned to en-SG and Asia/Singapore, so dates read "Sat, 27 Feb" and the dashboard shows the converted "about S$" totals. The older previews/current shots were en-US and UTC without a home currency, so they look slightly different. This is intended, not a regression.
6. Script length is 654 lines: over the 400 target, under the 800 limit. It could not be split because the task owns a single tool file.
7. Extra file capture-info.json records the Chrome version (148.0.7778.96) and clock; --check prints a note if its Chrome differs, since Chrome serialises inline styles (for example animation: none) in a version-specific way.
8. The run stops with exit 2 if the page reloads mid-capture (the dev server pushes a reload when a source file changes). So --check must run while no file in the tree is changing, or it reports an error rather than a false diff. CSS-only hot updates are not detected.

FACTS ABOUT THE BASELINE WORTH KNOWING:
- The three dashboard html files are identical to each other, and trip-phone equals trip-desktop (also the two scrolled files): today's markup does not depend on width, only square mode adds to it. Kept separate so a change that makes markup size-dependent shows.
- A full run or check takes about 1.5 minutes.
- Not covered: Discover tab (geocodes on first open), opened section cards, modals, edit mode, light theme, a live trip (the now marker; the Hong Kong fixture is 99 days away at the frozen clock). --now with --out can capture other dates without touching the baseline.
- Observation only, not a request: in dashboard-square.png at 416 px the trip card and the 22 pager dots run past the right edge. I did not investigate whether that is the app's own layout at this width; the baseline records it as it is.
- For whoever builds shoot-app.mjs (F13b): Wikimedia serves uncached thumbnails to HTTP/2 clients but answers HTTP/1.1 clients (Node fetch) with 429 and Retry-After 120; the recorder uses node:http2 for that reason.

LEFT BEHIND, NEEDS A PERSON: /tmp/f13a (96 MB) holds my scratch runs: copies of captures containing the owner's real trip data, an earlier response cache, logs and debug scripts. I did not delete it. An earlier compound command of mine that included a removal inside it was blocked by the harness safety check, and I chose not to retry a removal of that directory. Please delete /tmp/f13a. Nothing from previews/fixtures was copied into public/, js/, css/ or a test file.

previews/baseline/ is not git-ignored yet (TASKS already lists that as a step for the owner before any commit); it now also contains the 16 MB recording.

### From: F11x move helpers out of trip-detail (status done)
Requests:
- F13a (previews/tools/capture-baseline.mjs): a --check run that ends with exit 2 (page reloaded, or a capture error) leaves its temp folder /tmp/trippy-baseline-check-XXXXXX in place with partial captures of the owner's real trips; only a passing check removes it (line 640). Please remove the temp folder on the failure paths too, or print its path so the caller can. Not blocking.
- F11a (my own later part, for the orchestrator to schedule or drop): renderTripQuickChecklist in trip-detail.js still spells the four trip-quick keys inline; switch it to QUICK_KEYS from js/lib/tick-keys.js so the names are stated once, or tell me to remove QUICK_KEYS.
Notes:

WHAT MOVED. js/lib/cost-sum.js: tripCurrencyCode, sumCosts, plus the two private helpers sumCosts needs, foreignCurrency and costInTripCurrency. Both helpers are still used elsewhere in trip-detail.js (activityCostLabel and the Spending category totals), so they are exported and imported back; there is no second copy. js/lib/tick-keys.js: checklistKey, legacyChecklistKey. js/lib/trip-shape.js: hasEntryCard. A script (/tmp/f11x/verify-move.mjs) confirms each function's text in the new module equals the original with only `export ` in front, that none is still defined in trip-detail.js, and that the only code lines added to trip-detail.js are the three imports.

NO RE-EXPORT WAS NEEDED. None of the five names was exported from trip-detail.js, and nothing in the repo imports them (searched js, mjs, html, json outside node_modules and dist). trip-detail.js still exports exactly renderTripDetail, bindModalA11y (used by trip-edit.js) and nextDayToAutoOpen.

THINGS THAT GO BEYOND A PURE CUT AND PASTE (please read):
1. QUICK_KEYS. Blueprint 1.1 lists it in the public API of tick-keys.js, but the TASKS scope sentence does not, and no such constant existed: the four names are inline literals in renderTripQuickChecklist. I added `QUICK_KEYS` to tick-keys.js as a frozen object { flights, transport, accommodation, reservations } (each value equal to its name) with a literal test, so a later import of it links. I did not touch renderTripQuickChecklist, so the four names are now stated in two places until F11a switches the classic card to the constant. If you would rather not have it, removing it is a 6-line deletion plus its two tests. The shape is my choice; the blueprint does not give one.
2. In trip-detail.js the 4-line section header "===== Per-activity currency =====" stays, because activityCostLabel is still under it (TASKS gives the range from :265, below the header). With the functions gone it ran straight into the comment of activityCostLabel, so I kept one blank line between them. That blank line is the only line in the file that is neither an original line nor an import.
3. QUICK_KEYS carries a `/* @__PURE__ */` annotation. Without it the bundler kept the unused Object.freeze call in the trip-detail chunk (115 bytes of dead code). With it the built chunk is 149,574 bytes, the same as before the move.

BUILD (to /tmp only, not dist): `npx vite build --outDir /tmp/trippy-build-f11x --emptyOutDir` succeeds. Compared with a build made before the edit: same chunk and asset names, no new chunk (the three modules are inlined into trip-detail), same 23 names in PRECACHE_ASSETS.

TESTS. tick-keys.test.js holds literal keys recorded from the original code (for example ck-1f8vjdl, ck-wmhhqj, and legacy keys such as book-dinner-at-sushi-saito and teamlab-planets--timed-entry-), including non-Latin labels, missing fields and the bar-joining collision. cost-sum.test.js covers same currency, convertible (expected values stated through convert(), so the test follows the rate table) and not convertible (activity currency without a rate, trip currency without a rate), plus per-activity rounding and no mutation (frozen inputs). All labels and trips are invented; I checked that none of them occurs in previews/fixtures.

BASELINE TOOL, WORTH KNOWING. Other builders were editing during my run, so 7 of my 9 check runs stopped with exit 2 (page reloaded mid-capture). Each such run leaves its temp folder /tmp/trippy-baseline-check-XXXXXX behind with partial captures of the owner's real trips (the tool deletes the folder only on a pass). I removed the seven folders my runs created; none is left. Other builders who hit exit 2 will leave the same behind.

SCRATCH LEFT IN /tmp (no owner data): /tmp/f11x (308 KB: scripts, logs, and trip-detail.orig.js, the only copy of the file as it was before the move, sha256 7cd57777...; the tree has no git, so keep it until G0), /tmp/trippy-build-f11x and /tmp/trippy-build-f11x-before.

ALSO: `grep` in this shell is a wrapper that skips ignored paths, so a plain recursive grep can miss files; I used `command grep` for the importer search.

Nothing outside my Owns list was edited. No git command, no deploy, no migration, no call to the production project (the checks replayed the recording).

### From: FX extraction and entry plumbing (status done)
Requests:
- F3 (js/lib/readiness.js, summariseEntry): take the rule for the 'I have this' tick from js/lib/entry-rules.js instead of writing it again: mergeRows(country.rows), then needsHaveTick(row), entryHaveKey(tripId, country.iso2, row.passports) and entryDoneKey(tripId, country.iso2, row.passports, item.id). Skip countries with role 'transit' (the card draws no visa line and no box there). plan.checked is false when the steps table, a passport file or the authorisations table could not be fetched.
- F11a / F11b (js/components/trip-detail.js): mountEntryCard now accepts onPlan and haveTick. Calls are onPlan(plan, null) for a drawn plan and just before onEmpty, onPlan(null, 'no-passport'), onPlan(null, 'failed'): decide on `plan` being null, not on the reason being set. The tick event is dispatched from the slot element and bubbles; detail is { tripId, store: 'entry-done', key, checked }. normaliseTransportExtras(extras, mode) from js/lib/journey.js replaces normaliseTransport: pass trip.wizard_state?.transport?.mode; it returns the same object when nothing moves and never mutates.
- F2 (js/data/currencies.js, js/data/tick-store.js): when NOK has its rate, tell FX so I remove 'NOK' from awaitingRate in js/data/currency-list.test.js (the test passes either way). TICKS_EVENT in tick-store.js must be exactly 'trippy:ticks'; entry-card.js dispatches that literal today and I can switch it to an import of TICKS_EVENT on request once the file exists.
- F1 (js/lib/locale.js): keep `to12h` exported when formatClock arrives, as the blueprint says; js/components/transport-card.js now imports to12h for frequency, terminal note, border note, tips and step text.
- F4 (js/lib/dashboard-model.js, trip-overview-model.js): routeEnds(leg) returns { from: { code, label }, to: { code, label }, via: string[] } or null; code is null for every ground or sea leg and for flights stored by city name. If RouteLine needs a different shape from it, ask FX rather than parsing routes again.
- F0 / integrator (optional): js/lib/pdf/logistics-page.js line 3 imports groundJourney and journeyMode from '../../components/transport-card.js' and is grandfathered in LIB_BEFORE_THE_REDESIGN in boundaries.test.js. Those two functions now live in js/lib/journey.js, so the import could become '../journey.js' and the entry could go. The file has no owner in the ownership table, so I did not touch it.
- Integrator: css/components/entry-card.css has no owner in the ownership table. The 'I have this' label uses the existing classes ec-check, ec-item-name and ec-sr and looks right as it is; the new hook class ec-have has no rule. If a skin wants to style it, someone has to own that file.
- Integrator or a person: /tmp/fx-scratch and /tmp/trippy-build-fx can be deleted.
Notes:

ORDER OF WORK, AS ASKED. (1) Pin tests written against the old paths and seen passing: 72 tests (48 new, 24 existing). Private code (routeCodes, the tick key template, CURRENCIES, searchCities) was read out of the old source text for that run. (2) Code moved. (3) Same tests against the new modules: 72 pass, and the four moved-module test bodies were byte-identical to phase 1 (only the import header changed). The entry card's inline snapshot was written by the old code and is unchanged. (4) Each new behaviour had a failing test first (routeEnds, normaliseTransportExtras, entryHaveKey, needsHaveTick, currencyOptions, lookupRequirement, checked, onPlan, trippy:ticks, haveTick, the to12h change). One later cosmetic change to the journey pin tests: route strings holding an arrow or an en dash are now written as \u escapes (same runtime strings).

WHAT THE NEW API LOOKS LIKE (the blueprint names these but does not define their shapes):
- journey.js: routeEnds(leg) returns { from: { code, label }, to: { code, label }, via: string[] } or null. code is set only for a flight whose stored route has a capital three-letter code for that end ('SIN > TPE > CTS', 'Singapore (SIN) to Sapporo (CTS)'). Ground and sea legs, raw or normalised, always get code null, so 'Kuala Lumpur (TBS)' is never read as an airport. The `note` of RouteLine is left to the model builder. normaliseTransportExtras(extras, mode) returns the same object when nothing moves; checked equal to the old mutating function in trip-detail.js in 11 cases, and it never changes its argument. TRANSPORT_MODES is the frozen list bus, train, ferry, car, taxi.
- entry-rules.js: entryDoneKey gives 'tripId:iso2:PASSPORT+PASSPORT:itemId' (pinned by literals, and by the keys the old card rendered). entryHaveKey gives 'tripId:iso2:PASSPORT+PASSPORT:have' (every item id in entry-steps.json starts with a country prefix, so 'have' cannot collide). Two exports beyond the blueprint's list: needsHaveTick(row), the single rule for when the box is drawn (vr always; eta or ev without a required item of that kind), and addDays.
- visa-advisor.js: lookupRequirement(passport, dest, date) returns { requirement, failed }; checkRequirement is now a one-line wrapper with the same signature and results.
- entry-advisor.js: entryPlan returns checked. False when the steps table, a passport file or the authorisations table could not be fetched; true otherwise, including for an empty passport group. Failures are not cached.
- entry-card.js: onPlan(plan, null) when the card drew the plan and just before onEmpty; onPlan(null, 'no-passport'); onPlan(null, 'failed'). A listener that throws is logged and does not break the card. Each tick dispatches CustomEvent 'trippy:ticks' from the slot, bubbling, after the store is written, with detail { tripId, store: 'entry-done', key, checked }. haveTick: true draws <label class="ec-check ec-have"> with a checkbox carrying data-entry-done=<entryHaveKey>, the text 'I have this' and a screen-reader-only suffix (' for Australia, India passport'). Checked in real Chrome on the dev server: the box renders with the existing checkbox style in both themes, the event reaches a parent element, the tick is stored.
- currency-list.js: currencyOptions(storedCode, storedSymbol = '') returns a new array; a stored code not in the list is appended exactly as stored, shown by its code.

DEVIATIONS AND JUDGEMENT CALLS:
1. One behaviour difference in the moved code, on purpose: a stored leg mode of 'constructor' or '__proto__' used to be accepted as a mode (the old check was a lookup on an object literal) and then made the transport card throw; it is now treated as unknown and falls back as any other word. A differential run of the old helpers against js/lib/journey.js over 300,000 generated calls found 0 other differences.
2. searchCities(null or undefined) now behaves as an empty query; the old private function threw. Strings behave as before.
3. to12h is applied to frequency, terminal note, border note, tips and step text. It is NOT applied to duration, fare, operator, service or place names, because '1:30' as a duration would turn into '1:30 AM'. Stored text stays 24-hour.
4. The 'every entry has a rate' test in currency-list.test.js lets NOK through, since NOK has no rate until F2 adds it; it passes before and after that change. It should be tightened then (one line, my file).
5. entry-card.js holds the literal 'trippy:ticks' because js/data/tick-store.js did not exist during this wave.
6. journey.js writes arrows and dashes in its regexes as \u escapes so the coming copy-rules test (which scans new js/lib files) finds no banned glyph. No user-visible string I added contains one.
7. profile-wizard.js still has its old copy ('Search your city...', 'Saving...', emoji). Left alone because the wizard must behave exactly as before.
8. New test files rather than additions to existing ones: transport-card-clock.test.js, visa-advisor-lookup.test.js, entry-advisor-checked.test.js, entry-card.test.js.

SIZES: journey.js 184 lines, entry-rules.js 101, currency-list.js 47, city-search.js 27; largest test file 387. Build: journey.js lands in the existing transport-card chunk, the entry rules in the trip-detail chunk, the currency list stays in the profile-wizard chunk.

NETWORK AND DATA: no request reached the production Supabase project from my own runs (Chrome started with a resolver rule that fails every host but localhost; Supabase requests answered in the script with invented rows). The baseline tool ran as F13a describes (95 GETs replayed, 0 fetched). Nothing from previews/fixtures was copied anywhere.

LEFT BEHIND: /tmp/fx-scratch (13 MB: scratch scripts, copies of my five files as they were before the task, output dumps from invented plans, logs, three screenshots; no owner data) and /tmp/trippy-build-fx (12 MB build output). I did not delete them.

### From: F0 scaffold and contracts (status partial)
Requests:
- F9 (js/main.js): call the registry from the entry (preloadActiveView, as blueprint 4.4 item 3 plans). Until then no view chunk or view CSS is in the production build, and the G0 line 'emits one CSS file per view' cannot be met by a plain `npx vite build`.
- Integrator at G0: either accept the proof build command in my notes as the evidence for 'one CSS file per view', or move that check to gate G2 when F9 has wired main.js.
- F4 (js/lib/dashboard-model.js): set TripCardModel.briefingPending (true while a plan is in briefingIds and its briefing has not arrived), and confirm that applyDashboardFilter narrows sections and pastByMonth only, leaving cardsById, live and next whole. js/views/fixtures/shape.js exports checkDashboardModel and checkTripModel for the F4 shape check.
- F5 (js/views/shared/menu.js): mountMenus must drive the markup the frozen stub view emits (trigger button[data-menu-open="<id>"], panel dialog#<id>[data-menu] with role=menu and role=menuitem), or ask me for a stub change at gate G1.
- F6 (js/views/shared/tabs.js) and F11a (trip-detail.js panels): use tab id td-tab-<key> and panel id td-panel-<key> for plan, spending, prep, towns, as the stub view does, or ask me for a stub change.
- F1, F8, F9, F10, F11a: when your reduced-motion read, smooth scroll or AM/PM site is moved into js/lib/motion.js or js/lib/locale.js, tell the orchestrator so I can remove your entry from the pending lists in js/views/boundaries.test.js. Check with `RULES_STRICT=1 npx vitest run js/views/boundaries.test.js`.
- F13b (harness): once real views replace the placeholders, inject your own `.ui-probe` element inside the view root before reading its computed outline-style; only the stub and the placeholders emit one.
- F1 (owner of supabase/migrations/022_profile_prefs.sql) and the integrator's Q4 hand-over list: .gitignore line 7 ignores supabase/migrations/, so the migration needs a forced add or a .gitignore change before any commit.
- F12 and F13b: the export names I had to guess (the seven Settings section builders after lookSectionHtml, notificationState's return type, mockResponse in previews/tools/app-fixtures.mjs) are yours to rename; nothing else imports them yet.
Notes:

STATUS IS PARTIAL for one reason: the plain `npx vite build` cannot emit view CSS at G0 (doneWhen 1). Everything else in the task is delivered. Proof command, run from the repo root, verified:
node --input-type=module -e "import { build } from 'vite'; const id = '\0f0-proof'; await build({ logLevel: 'warn', plugins: [{ name: 'f0-proof', resolveId: (s) => (s === 'f0-proof' ? id : null), load: (i) => (i === id ? 'import { preloadActiveView } from \"/js/views/registry.js\"; preloadActiveView();' : null) }], build: { outDir: '/tmp/trippy-build-f0-proof', emptyOutDir: true, rolldownOptions: { input: { main: 'index.html', proof: 'f0-proof' } } } });"

DECISIONS THAT GO BEYOND THE LETTER OF THE TASK. Each needs the orchestrator to accept it or send it back.
1. Contract addition. TripCardModel gained `briefingPending: boolean` (js/views/contract.js). Blueprint 3.3 requires data-briefing="pending" on a card whose briefing is awaited, but no revision 2 field lets a view tell that apart from "no readiness applies". F4 must set it.
2. Files not named in the Owns list, all inside js/views/fixtures/ (which ground rule 8 puts under my stewardship): stub-view/stub.css (one rule, position: relative on the stub's cards, because dashboard.css stretches .trip-card-link over its card; without it the link covers the first screen); parts.js, dashboard-models.js, trip-models.js (models.js re-exports them, to stay under 400 lines); shape.js; checks/*.js (HTML reader, CSS reader, source scanner, contract checks); models.test.js (a fifth test file).
3. One extra fixture, DASHBOARD_FIXTURES.filtered, so filter.expanded has a true case. It assumes applyDashboardFilter leaves cardsById, live and next whole and narrows only sections and pastByMonth. F4 should confirm or correct.
4. css-rules.test.js is stricter than blueprint 8.1 in four places: `!important` fails outside trip-reset.css and outside Leaflet overrides in maps.css; @layer, @scope, @import, @namespace fail under css/views; a nested rule fails (the checker cannot weigh it); banned td-chat style classes fail even inside :has(). A skin's weight is read as no ids and 2 to 6 classes, so 0,6,1 passes (it cannot tie with a 0,7,0 reset).
5. view-contract.test.js adds rules the hook tables imply but do not state: a style attribute may only set custom properties; no script, style, link, iframe, object, embed, base or meta elements; ids unique; data-region names unique; bar is exactly one header.tv-bar and tabs exactly one .td-tabs (so both are direct children of .td-wrap); every in-progress, live, upcoming and undated plan is drawn, and every past plan when filter.expanded; markup must be balanced with no bare & or raw <.
6. boundaries.test.js uses an allowlist for js/lib (js/lib itself plus js/data/currencies.js and currency-list.js), which also shuts out js/wizard, js/profile and the router. Four existing js/lib files break the blueprint rule today and are pinned as exact pairs: card-deck.js -> data/day-builder.js, pdf-export.js -> data/user-prefs.js, pdf/photos.js -> services/generate.js, pdf/logistics-page.js -> components/transport-card.js (plus the two package imports). Test files are exempt from every scan.
7. Motion and clock rules carry pending lists with a maximum per file: reduced-motion reads in itinerary-chat.js, wizard.js, nav.js, dashboard.js (1 each); smooth scrolls in square-itinerary.js 1, main.js 1, trip-detail.js 7, dashboard.js 1 kept for good; AM/PM building in trip-detail.js 2. A listed file may not add a site. Fixed sites do not turn the test red; `RULES_STRICT=1` fails on stale entries. Only I can prune the list.
8. The frozen stub view pins three interfaces that the blueprint leaves unnamed, because F11a's done list needs a More menu and tab ARIA in the stub: menu trigger `button[data-menu-open="<id>"]` with aria-haspopup, aria-expanded, aria-controls, and panel `dialog#<id>[data-menu]` holding [role=menu] and [role=menuitem]; tab ids td-tab-<key> with aria-controls td-panel-<key>. Both are written into the menu.js and tabs.js stub headers. The stub hand-writes data-filter, data-trip-search, show-all-past and notify-ready (it uses no shared component) and does not emit open-atlas.
9. Stub and placeholders emit `<span class="ui-probe" hidden>` so F9 can read the cascade probe. Real views will not, so the harness must add its own probe element.
10. Three stubs do slightly more than return empty: registry.js has the real loaders (needed for the build to emit view chunks) and offers the stub view only when import.meta.env.DEV; settings-page.js writes a one-heading page into #app so the route never stays on the skeleton; renderAtlasRoute sets the hash to #/.
11. supabase/migrations/022_profile_prefs.sql is seeded with the exact SQL of blueprint 5.2 rather than an empty file, so an accidental apply would be the intended migration. Nothing was applied.
12. Guessed names and shapes where the blueprint gives none: the seven section builders after lookSectionHtml (youSectionHtml, moneySectionHtml, tripsSectionHtml, notificationsSectionHtml, dataSectionHtml, accountSectionHtml, aboutSectionHtml); mockResponse in app-fixtures.mjs; readTicks returns { quick, checklist, entryDone }; summariseEntry returns null; notificationState returns a string; VIEW_META entries are { id, name, sentence }.

KNOWN LIMITS
- The three placeholder views are copies of the stub but their skins hold only the probe rule, as the task says. Their trip cards are therefore not position: relative and the stretched card link is not contained in a browser. Click-test against the stub view, not the placeholders.
- js/views/contract.js is 423 lines (typedef comments only). Every other new file is under 400.
- Fixture covers for the `ready` account are the public destination catalogue's Wikimedia thumbnails (so picker images can show photos); v2 covers and venue photos use photos.example.test and will not load.
- copy-rules scans the 13 modules of the blueprint's "New" table in js/lib, not the moved ones: js/lib/journey.js carries arrow and en dash characters in a route-splitting regex moved verbatim from transport-card.js.

OBSERVATIONS
- supabase/migrations/ is git-ignored (.gitignore:7), so the migration file will not be in a plain commit.
- My package-lock.json change alters the lockfile hash; the dev server will re-optimise dependencies on its next restart. It is serving normally now.
- The first baseline --check I started hung for over 6 minutes with no output and an empty temp dir; I killed it. I do not know the cause. The rerun passed in under 170 s.

LEFT IN /tmp (no owner data): /tmp/f0-scratch (two one-off scripts, a sample text, an empty-run log), /tmp/trippy-build-f0, /tmp/trippy-build-f0-views, /tmp/trippy-build-f0-proof (build output), /tmp/trippy-baseline-check-xCZVS2 (empty). I deleted one file of my own, /tmp/f0-scratch/baseline-verbose.log, because its request lines held the owner's user id and trip id.

### From: gate fix F0 r1 (status partial)
Requests:
- Orchestrator (decision): move the check 'npx vite build emits one CSS file per view' from G0 to the gate that closes F9's wave (G2). It cannot hold before js/main.js imports js/views/registry.js. Proposed wording: at G0 and G1, `node js/views/fixtures/checks/view-css-build.mjs` exits 0 (it does today); from G2 on, `node js/views/fixtures/checks/view-css-build.mjs --dir <gate build dir>` exits 0. TASKS.md line 121 would need that edit; it is not my file.
- F9 (js/main.js): the planned edit of blueprint 4.4 items 1 and 3 (static import of preloadActiveView from './views/registry.js' and the call next to the trip prefetch) is what puts the three view chunks and their stylesheets into the app build. No extra input in vite.config.js is needed, and a bare extra input would not work (the integrator showed it yields an empty chunk). After the edit, run the tool with --dir on the build; it must exit 0.
- F1 (js/views/registry.js, wave 1): when replacing the stub keep every loader a literal import('./<id>/view.js'), keep the exports VIEW_IDS and loadView, and keep the stub loader behind import.meta.env.DEV. js/views/fixtures/checks/view-css.test.js builds through them and fails otherwise. The stub's header comment was corrected by F0 in this round.
- A person: delete /tmp/trippy-build-f0 (27 MB of scratch builds and copies of js/views and css/views; no owner data) when it is no longer wanted as evidence.
Notes:

VERDICT ON THE PROBLEM: correct in both parts. (a) The registry comment was untrue: fixed. (b) The app's own build emits zero view stylesheets and F0 cannot change that: no F0 file is in the module graph of index.html, and main.js, index.html and vite.config.js are F9's. The criterion at TASKS.md line 121 is still unmet as written and needs the orchestrator decision the integrator asked for. I did not touch any F9 file and did not add an extra build input.

WHAT I ADDED SO THE CRITERION HAS A REPEATABLE CHECK (all under js/views/fixtures/**, F0's stewardship; none of the three is in blueprint section 1's file list, so say if you want them elsewhere or gone):
- js/views/fixtures/checks/view-css.js (80 lines, pure, no imports): viewCssReport({ sheets, chunks }) returns { skins, shared, problems }. A skin is recognised by its scope [data-view="<id>"] (quoted or minified), the shared styles by the permanent cascade probe. Fails on: a view with no stylesheet; one skin in two stylesheets; two or more skins in one stylesheet; the dev-only stub view in the build; no shared component styles; and, when chunk data is given, a view without a chunk of its own, a view chunk that does not bring its skin or the shared styles, or that brings another view's skin. Exports SKINNED_VIEWS and DEV_ONLY_VIEWS; the test pins SKINNED_VIEWS to the registry's VIEW_IDS.
- js/views/fixtures/checks/view-css-build.mjs (129 lines): the gate tool. `node js/views/fixtures/checks/view-css-build.mjs` runs the probe build and exits 0 today. `node js/views/fixtures/checks/view-css-build.mjs --dir <build output>` judges a finished build: exit 1 today on previews/gates/g0 (4 problems), and it is the mechanical check for the literal criterion once main.js reaches the registry. Exit 2 means it could not run. It writes nothing (build.write false; no temp dir; node_modules/.vite-temp empty afterwards; dist/ untouched).
- js/views/fixtures/checks/view-css.test.js (212 lines, 30 tests).

THINGS TO KNOW:
1. registry.js is listed under F1 from wave 1 (TASKS line 166). I edited it because the finding was filed against F0 for that file, it is F0's seed (mtime was 14:00, untouched since), and wave 1 has not started. The change is the header comment only. If that file already counts as F1's, this is the one edit to review.
2. --dir mode judges stylesheets only; the chunk-to-stylesheet link is checked in probe mode only, where the bundler's metadata is available.
3. The test file runs three Vite builds in memory (about 30 to 190 ms each) and starts six child Node processes; timeouts are 120 s. The suite was pure Node until now. If you want it to stay that way, drop the last two describe blocks ('a build of the view layer in the tree', 'the tool'); the 19 pure tests stand alone, but then nothing in `npx vitest run` proves the emission.
4. The probe forces production only in the CLI (process.env.NODE_ENV = 'production' at start of main); in the test it uses vi.stubEnv and restores it. Under NODE_ENV=test or development a Vite build includes the stub view, which is why this matters; tested for all three values.
5. The probe goes through VIEW_IDS and loadView, the final export names. When F1 replaces the registry the probe will also bundle whatever the registry imports (prefs store); still in memory.
6. Baseline check not run: reason above. I ran no git command. (FYI only: the tree has a .git directory, mtime 14:39 today, although F13a describes the tree as not a git repository.)

LEFT BEHIND: /tmp/trippy-build-f0 (27 MB), not deleted. It held the first pass's build from 14:08 when I arrived; I added stock/ (my build of the app), mut/ (six copies of js/views and css/views used for the mutation run; invented fixture data only), probe1.mjs and mutate.mjs. Nothing from previews/fixtures was read or copied.

### From: gate fix F0 r2 (status blocked)
Requests:
- Integrator or orchestrator (ruling needed): accept `node js/views/fixtures/checks/view-css-build.mjs` (exit 0) and js/views/fixtures/checks/view-css.test.js as the G0 proof of 'one CSS file per view', and move the real-build check, `node js/views/fixtures/checks/view-css-build.mjs --dir <gate build>`, to gate G2. The alternative is to let F9 bring the js/main.js edit forward, which breaks G0 check 5.
- F9 (js/main.js, wave 2): add both lines of blueprint 4.4, the import `import { preloadActiveView } from './views/registry.js';` (item 1) and the call `if (hasLocalSession()) preloadActiveView();` (item 3). The import without the call leaves the build with no view chunk and no view stylesheet. With both, the --dir check on the gate build should exit 0.
Notes:

The finding is correct, and it cannot be closed inside F0's files. I changed no code. It needs the ruling the integrator asked for.

Evidence:
- Reproduced: the --dir check on previews/gates/g0 and on a fresh build to /tmp/trippy-build-f0 both exit 1 with the same 4 problems. The two builds have the same 9 stylesheet names.
- The app's production build has 87 modules of its own. None is under js/views or css/views, and js/views/registry.js is not among them. The 13 that changed since the baseline are all FX or F11x files; none is a file F0 created.
- The registry is sound when reached. I applied the two lines of blueprint 4.4 (items 1 and 3) to js/main.js in memory only, with no file written, and built the app. It then emits three view chunks, one stylesheet each (view-BVRK69KX.css, view-CSMmSXWc.css, view-1lidzZsB.css) plus the shared styles-C4ooJLiq.css, and the check reports 0 problems. These are the same four files the probe build emits. The other 9 stylesheets keep their names.
- An import of the registry without a call is not enough. With only the import line, the bundler drops the unused loaders: the registry is in the graph, but there are 0 view chunks and the same 4 problems. The call `preloadActiveView()` must be there.

Why this belongs elsewhere:
- The plan contradicts itself. TASKS.md lines 120 to 121 ask for one CSS file per view from `npx vite build` at G0. Blueprint 4.4 and 4.6 and the ownership table put the registry import in js/main.js, which F9 owns and edits in wave 2 (gate G2).
- F9's own "Done when" already requires this proof on the real build with F0's placeholder views (TASKS.md lines 466 to 471).
- js/views/registry.js is itself only seeded by F0; its owner is F1 (TASKS.md line 166).

My recommendation is to accept the probe build as the G0 proof and run the --dir check on the gate build at G2. Bringing the main.js edit forward would break G0 check 5 and F9's ownership, and it would change the entry chunk and make the classic app load a placeholder view chunk at every signed-in boot.

Left in /tmp: /tmp/f0-g0 (scratch scripts and module listings) and /tmp/trippy-build-f0 (the app build). Neither holds anything from previews/fixtures. To re-run the simulation: `node /tmp/f0-g0/graph.mjs --wire`.

### From: gate fix F0 r3 (status blocked)
Requests:
- F9 (js/main.js): land blueprint 4.4 items 1 and 3: the static import `import { preloadActiveView } from './views/registry.js';` and the call `if (hasLocalSession()) preloadActiveView();` next to the trip deep-link prefetch. That alone makes the app build emit one stylesheet per view plus the shared sheet (shown on /tmp/trippy-build-f0-f9line). Afterwards `node js/views/fixtures/checks/view-css-build.mjs --dir <build output>` must exit 0.
- Orchestrator / integrator (gate G0 ruling): decide between (a) accepting the probe form of view-css-build.mjs (exit 0 today) as the G0 evidence for TASKS.md:121 and moving the --dir check on the gate build to the gate that closes F9's wave, or (b) authorising F9 to bring the registry import in js/main.js forward into wave 0, with the baseline check rerun. F0 recommends (a).
- Owner of docs/redesign/TASKS.md: line 121 asks F0 for a result that only F9's edit to js/main.js can produce (lines 50, 449 and 974 forbid F0 that edit). Suggested rewording if (a) is chosen: at G0 the probe form passes; the app build emits one CSS file per view once F9 has wired main.js.
Notes:

RESULT: no code changed. The problem is real, and it is not F0's to fix: the fix is two lines in js/main.js, which F9 owns. It needs the ruling the integrator asked for. I agree with the integrator's analysis in full.

WHY F0 CANNOT FIX IT INSIDE ITS FILES
- The build's only entry is index.html -> js/main.js (both F9's). A stylesheet reaches the build only through a module the entry reaches.
- Nothing reachable from the entry imports js/views/registry.js. The only mentions outside js/views are comments and test strings; js/components/dashboard.js imports ../data/registry.js, a different file.
- F0 owns new files plus package.json and package-lock.json. No new file is picked up by Vite unless an existing file imports it, and vite.config.js is F9's. package.json could only do it by changing the build script, which is not the edit F0 is allowed there (leaflet only) and would be a workaround, not the design.
- Blueprint 4.4 items 1 and 3 give exactly this wiring to F9; blueprint 4.6 says "the registry [is a] static import of main.js". TASKS.md:121 (F0 Done-when) asks for the result at G0, while TASKS.md:50, :449 and :974 forbid F0 the edit. The two lines of the plan contradict each other for wave 0.

EVIDENCE THAT THE VIEW LAYER IS SOUND AND ONE F9 EDIT IS ENOUGH
- I built the real app (index.html entry, the project's vite.config.js with its service-worker plugin) to /tmp/trippy-build-f0-f9line, with a transform hook that adds, in memory only, `import { preloadActiveView } from './views/registry.js';` at the top of js/main.js and `if (hasLocalSession()) preloadActiveView();` at its end. js/main.js on disk was not written.
- Result: 13 stylesheets instead of 9. The four new ones are one per view plus the shared sheet; `view-css-build.mjs --dir /tmp/trippy-build-f0-f9line` exits 0 ("one stylesheet per view (3 of 3), the shared component styles are there, the stub view is not").
- The same build's sw.js lists all four new sheets in PRECACHE_ASSETS, and its index.html links none of them (they load with the view chunk, as blueprint 8.2 wants). The three view JS chunks are not precached yet; that is the PRECACHE_CHUNKS edit blueprint 4.6 already gives F9.
- The four file names and hashes are identical to those of the probe form, so the probe form (exit 0 today) predicts the app build exactly.

RULING NEEDED (not mine to make). My recommendation is the integrator's first option: accept the probe form (and, if wanted, the spliced build above) as the G0 evidence for TASKS.md:121, and require `node js/views/fixtures/checks/view-css-build.mjs --dir <gate build>` to exit 0 at the gate that closes F9's wave. Reason: the second option puts a ninth modified existing file into wave 0, makes every signed-in boot fetch a placeholder view chunk before any view exists, and needs the baseline check rerun. If the second option is chosen anyway, the edit is F9's to make, not F0's.

NOT DONE / NOT RUN
- Full `npx vitest run` and the baseline check (`capture-baseline.mjs --check`): not run. I changed no file, and both are the integrator's at the gate.
- The 1 skipped test is by design (it runs only with RULES_STRICT=1).

SCRATCH LEFT OUTSIDE THE TREE (no owner data: builds copy public/ only; safe to delete): /tmp/trippy-f0-evidence/ (the splice build script and two path lists), /tmp/trippy-build-f0, /tmp/trippy-build-f0-f9line.

## Rulings after wave 1 (gate G1 closed on 2026-11-20)

R12. Gate G1 is closed: 2,497 tests pass, the build passes, the six classic trip page captures equal the
     baseline byte for byte. The three classic dashboard captures changed in exactly three lines each (a
     converted home total on the NOK plan and the MNT plan, from F2's planned rates); after that attribution the
     orchestrator re-recorded the three dashboard baseline files. From now on
     `node previews/tools/capture-baseline.mjs --check` must exit 0 again, and any difference is a defect.
R13. Accepted from the F0 steward: `tickKey` is null on the entry row and on part-booked travel and stay rows
     (draw no checkbox); stay `actionLabel` is "See stays" or "Compare stays"; entry can be "Add passport"; the
     s-vancouver fixture row is an open stay. The fixture weather conditions will be changed to values that
     `weatherLabel()` can return at gate G2: do not pin 'Mostly sunny' and the like in a test.
R14. Accepted from F3 (read F3's API notes below before calling these): `summariseEntry` takes `homeFlag` as a
     fourth argument; `readiness()` requires `now`; `costEstimate` takes `home` as an object; the added exports
     `tripStatus`, `tripReadinessInput`, `costFigures`, `COST_BASIS_TEXT`. F3's readiness results for the seven
     owner fixtures were read by the orchestrator and accepted as pinned.
R15. `public/data/visa/entry-steps.json` marks two items as required for a Singapore passport entering
     Australia, so such a plan needs both ticks to read as done. That is the data and it stays.
R16. Harness rulings: anonymous GETs of public storage photos are allowed (nothing else may reach the real
     project). On a page with no view root the six view-only failure conditions are printed as not counted.
     Small-target failures on the STUB view are a known exception until the stub's controls are sized at gate
     G2: read the failure names on stub shots. Inside a view-mode trip page, a classic control under 44 px
     that sits inside a classic section card or day card is not a failure; anything in the landing (`tv-` and
     `ui-` elements, the top bar, the tabs) is.
R17. Controllers (F10, F11) render the view named by `activeViewId()` of `js/views/registry.js`, not
     `getPrefs().view`, so `shoot-app.mjs --view stub` works on app routes (dev key `trippy-dev-view`).
R18. `js/data/trip-repository.js` is over 800 lines (it was an existing file). Moving the briefing code into
     `js/data/trip-briefings.js` is deferred to Q1. Import `fetchTripBriefings` and friends from
     `trip-repository.js`.
R19. New owner fixtures (same rules as R9): `previews/fixtures/trips-list-new-select.json` (22 rows taken with
     F2's `TRIP_LIST_SELECT`, 131,827 characters, well under the 300,000 cap) and three more rows in
     `previews/fixtures/briefings.json` (10 rows now; the three added ones carry every day in `stops`).
     `trips-list.json` (old select) stays as it is because the baseline tool reads it.
R20. From wave 2 on, the integrator at a gate may edit any file to fix a small, unambiguous defect, acting for
     the standing owner, and also does the F0 steward's chores. It lists every edit in its report. During a
     wave the one-owner rule is unchanged.
R21. Done by the orchestrator at G1: `js/lib/cost-sum.test.js` uses QQQ as its no-rate example (LAK has a rate
     now); `js/data/currency-list.test.js` no longer exempts NOK.

## Requests and API notes from wave 1 (verbatim from the builders' reports)

### From: F2 data layer (status partial)
Requests:
- F11 (js/lib/cost-sum.test.js), needed before the gate's full suite can be green: LAK now has a rate (planned, blueprint 7.4), so 3 tests fail: 'has rates for JPY, USD, SGD, EUR and GBP and none for LAK or XYZ', 'counts every activity it leaves out and still converts the ones it can', 'leaves out a foreign amount when the trip currency itself has no rate'. Replace LAK with KHR (no rate, not in the catalogue) in 6 places: lines 7, 19, 21, 105, 151, 159. Verified on a scratch copy outside the tree: 28 of 28 pass.
- FX (js/data/currency-list.test.js line 36): NOK has its rate now (9.7). Remove 'NOK' from awaitingRate; the test passes before and after. My currencies.test.js also checks that every CURRENCY_LIST entry passes canConvert.
- FX (js/components/entry-card.js), ruling R5: TICKS_EVENT now exists in js/data/tick-store.js and is exactly 'trippy:ticks'. The local literal can become an import at the gate you choose.
- F13b and orchestrator (previews/baseline, ruling R7): the three dashboard baseline files differ from the current tree in lines 353, 629 and 953 each (the converted total on the MNT plan, drawn twice, and on the NOK plan). Planned by blueprint 7.4. Re-capture or accept on the orchestrator's word; until then --check exits 1 on those 9 lines.
- F13b (previews/fixtures/briefings.json and app-fixtures.mjs): the app's briefing request is GET trips with id=in.(...), stops.date=gte.<device yesterday> and stops.date=lte.<liveUntil>, select as in blueprint 7.2. The rows in briefings.json may be in either raw form (days plus stops, or days carrying activities); the repository normalises both and applies the date range itself, so the mock need not filter by date.
- F9 (js/main.js hydrateProfile, blueprint 4.4 items 4 and 5): call saveProfileSummary(user.id, row) before the promise you hand to trackProfileFetch() resolves. That promise may resolve with the row or with { profile: row } (used only when storage could not be written); anything else is ignored. clearProfileSummary() on sign-out also forgets the tracked fetch. Call trackProfileFetch() while the user is known, because it records whose fetch it is.
- F4 and F10 (models and dashboard controller): the list row and briefing row shapes are in notes. Read wizard_state.imported and wizard_state.dates?.duration with optional chaining (absent when the plan has neither). fetchTripBriefings returns { data, error, stale?, cachedAt? } and never throws. Pass liveUntil as YYYY-MM-DD.
- F11a (trip page): cachedListRole(tripId) returns 'viewer', 'editor' or null. fetchMyRole(tripId) resolves { data: role or null, error }; on an error keep the cached role or viewer (risk 17).
- Orchestrator: js/data/trip-repository.js is now 1,031 lines and its test 1,019. If the 800 line limit should hold for these existing files, I need a ruling that F2 may own a new js/data/trip-briefings.js (and a second test file) to move the briefing code into; trip-repository.js would re-export it.
- Orchestrator: /tmp/trippy-baseline-check-xCZVS2 holds captures of the owner's data from another builder's check run (it existed before mine). Whoever owns that run should remove it.
Notes:

Everything in F2's own files is finished. Status is partial for one reason only: the LAK rate turns 3 tests red in F11's js/lib/cost-sum.test.js, and only F11 may edit that file.

API AS BUILT (where the blueprint left a name or shape open)

js/lib/day-order.js (pure, no imports): startMinutes(value), normStartTime(value), sortDayActivities(list). Lines 59 to 116 of the old trip-repository.js, moved byte-identical (checked with diff).

js/data/tick-store.js: TICKS_EVENT is exactly 'trippy:ticks'. readTicks(tripId) returns { quick, checklist, entryDone }: the three stored maps as they are (key to true or false), new objects on every call, {} for corrupt JSON, a non-object value, no id or no storage. Legacy checklist label keys are simply present in checklist; the reader applies the rule "new key decides when present, else the legacy key" (a test shows it). clearTicksFor(tripIds) takes an array or one id and removes trip-quick-<id>, checklist-<id>, entry-done-<id> by whole key, so an id that starts like another is safe.

js/data/profile-cache.js: key trippy_profile_cache. Stored shape, in this order: { userId, home_flag, home_city, home_country, home_currency, home_currency_symbol, display_name, is_nomad, nationality }; text fields are a string or null, is_nomad a boolean. getProfileSummary() returns it only when userId equals getUser()?.id, else the user id of the stored supabase session; otherwise null. saveProfileSummary(userId, profile) returns the summary saved, or null and writes nothing when there is no user id or the value is not a profile row (null, {}, { onboarded, profile: null }). clearProfileSummary() also forgets the tracked fetch. trackProfileFetch(promise) returns the same promise. profileSummaryReady() never rejects: cache first; else it awaits the tracked fetch and reads the cache again; if the summary could not be stored it builds it from the resolved value when that is a row or { profile: row }; else null. It follows a newer tracked fetch and never hands one user's row to another. Extra export: storedSessionUserId(), moved here from trip-repository.js, which now imports it (one definition; no new chunk in the build).

js/data/trip-repository.js:
- List rows: timezone, cover_credit and cover_none stay on the row as selected. wizard_state.imported is true or ABSENT; wizard_state.dates is { duration: <number above 0> } or ABSENT. They are conditional, not always present, because the existing test compares wizard_state with toEqual and had to keep passing unedited. Read them with optional chaining. Activities carry cost_amount and cost_currency.
- fetchAllTrips(): cachedAt (the saved list's savedAt) on its three stale paths; absent on a fresh result.
- fetchTripBriefings(ids, { liveUntil, now }) resolves { data, error, stale?, cachedAt? }. now is an optional extra (Date, ms or ISO string; default the clock) from which the device date is read. liveUntil defaults to the device's tomorrow, also when it is not a YYYY-MM-DD string. ids are de-duplicated and non-strings dropped. Empty ids: { data: [], error: null }, no request, saved copy untouched. Rows come back in the order of ids. Row shape, every key always present: { id, timezone, extras: { flights, transport, accommodation, bookingChecklist }, wizard_state: { passports, transport: { mode }, flights: { settled }, accommodation: { settled } }, days: [{ day_number, date, title, weather }], stops: [{ day_number, date, activities: [{ start_time, time_slot, sort_order, title, venue_name }] }] }. Missing parts are null, settled is a boolean, lists are []. extras and wizard_state use the names of the full trip row, so normaliseTransportExtras and the trip page's passport read work on a briefing unchanged. days are in day order without activities; stops are the days from the device's yesterday to liveUntil, activities in sortDayActivities order. The range is applied client side for both select forms.
- Failures: offline or network failure with a saved copy gives the saved rows with stale: true and cachedAt (all saved rows, not filtered by ids). With nothing saved: { data: [], error: 'offline' }, or the error message, or 'Not authenticated'. A non-network error never serves the copy. Timeout 8 s when a copy exists, 20 s on the first briefing of a device (my choice, so a hanging request cannot leave cards pending for ever).
- Saved copy: key trippy-offline-trip-briefings, { userId, savedAt, rows }, at most 120,000 characters. Trim order: drop stops of plans that are not live, last plan first; then whole rows from the end. "Live" for trimming is derived from the row's own days: first day on or before the device's tomorrow and last day on or after yesterday (one day of slack for the plan's zone). The trip-copies budget is now 1,580,000 (2,000,000 less 300,000 less 120,000). A test fills all three stores and checks the total stays at or under 2,000,000 and that a fourth 420,000 character trip no longer fits.
- readSavedBriefings(): synchronous, the saved rows for the signed-in or stored-session user, else [].
- cachedListRole(tripId): 'viewer', 'editor' or null (own plan, unknown plan, no saved list, another user's list).
- clearOfflineTripCache() also removes the briefing key. deleteTrip() also drops that plan's row from the saved briefings (small addition, not in the blueprint).
- clearAllUserData({ keepProfile }): with a truthy keepProfile no request goes to profiles at all; default unchanged.

js/data/collab-repository.js: fetchMyRole(tripId) resolves { data: 'viewer' | 'editor' | null, error: string | null }, with exactly the blueprint's query. It has no test file of its own in my ownership, so its three tests sit in trip-repository.test.js.

js/data/currencies.js: NOK 9.7, MNT 3600, LAK 22400 per US dollar, rounded from open.er-api.com mid-market rates of 2026-11-20 (9.73, 3,605, 22,369), recorded in a comment. I made one GET to that public rates API to take real figures; it is not Supabase. Every CURRENCY_LIST entry and all 38 currencies of the destination catalogue now have a rate.

BASELINE CHECK (planned change only)
dashboard-phone.html, dashboard-desktop.html and dashboard-square.html differ from the baseline in the same 3 lines each: 353, 629 and 953. On each an empty line became a span of class trip-card-budget-home holding the converted total. Lines 353 and 953 are the one plan priced in MNT, drawn twice by the classic dashboard (2,908,000 at 3600 and 1.35 gives about S$1,091). Line 629 is the one plan priced in NOK (21,846 at 9.7 and 1.35 gives about S$3,040). No plan in the list is in LAK. No other line differs. The six trip-*.html files are byte-identical. The baseline will keep differing in these 9 lines until it is re-captured on the orchestrator's word.

OTHER THINGS TO KNOW
- File sizes: trip-repository.js is 1,031 lines (865 before, already over 800) and its test 1,019 (487 before). The blueprint puts the briefing code in this file and I own no other file for it.
- R4: I moved no reduced-motion read, smooth scroll or AM/PM site; nothing to prune.
- /tmp: my baseline capture folder is removed. /tmp/trippy-baseline-check-xCZVS2 existed before my run, is not mine and holds another builder's captures of owner data; I left it alone in case that check is still running. /tmp/f2 holds no owner data: the pre-edit copies of my five edited files and two stubs (the only ones, the tree has no git) and measure-list.mjs.
- No git command, no deploy, no migration, no request to the Supabase project. Nothing outside my ownership list was edited.

### From: fix F2 (status partial)
Requests:
- F11 (js/lib/cost-sum.test.js): replace LAK, the file's example of a currency with no rate, in 6 places: lines 7 (comment), 19 (test title), 21, 105, 151 and 159. LAK has a rate from now on (blueprint 7.4), which turns lines 21, 154 and 159 red (3 failed, 25 passed). KHR works today (no rate, checked against the real sumCosts and canConvert); an invented code such as QQQ, next to the XYZ already there, is the durable choice because it can never be given a rate. No change to js/lib/cost-sum.js is needed.
- FX (js/data/currency-list.test.js): NOK has its rate now (js/data/currencies.js line 16). Remove 'NOK' from awaitingRate at line 36 and update the comment at line 34, so that every entry of CURRENCY_LIST must pass canConvert. The test passes before and after. TICKS_EVENT in js/data/tick-store.js is exactly 'trippy:ticks', ready for entry-card.js to import at a later gate.
- Orchestrator / F13b (previews/baseline, gate G2): the classic dashboard now differs from the baseline in exactly 3 lines per dashboard file (353, 629, 953 in dashboard-desktop.html, dashboard-phone.html and dashboard-square.html): a trip-card-budget-home span with the converted figure on the two MNT plans and the NOK plan. This is the planned change from the new rates. The baseline either gets re-captured on the orchestrator's say (ruling R7) or the gate accepts these 9 lines. An empty leftover dir /tmp/trippy-baseline-check-xCZVS2 (created 14:11 UTC, not by F2) can be removed by whoever made it.
Notes:

FINDING: confirmed, and it is not fixable inside F2's files. I changed no file in this pass.
- Reproduced: npx vitest run js/lib/cost-sum.test.js gives 3 failed, 25 passed. The failing assertions are at lines 21, 154 and 159 of that file. Line 105 also uses LAK but still passes (same-currency sum).
- Cause: js/data/currencies.js line 16 has NOK: 9.7, MNT: 3600, LAK: 22400, as blueprint 7.4 and the F2 task section require. js/lib/cost-sum.test.js (mtime 13:32, before F2's edits at 15:34) uses LAK as its "no rate" example. Removing LAK from the rate table would break the blueprint and F2's own currencies test, so the change belongs to F11.
- KHR is a safe replacement today: it has no rate in currencies.js and is not in the destination catalogue (js/wizard/destinations.js). It does appear in js/wizard/currency-map.js and js/profile/profile-wizard.js as a real currency, so it could get a rate one day. An invented code (for example QQQ, next to the XYZ already used) can never collide. I checked both against the real functions; both make all 4 assertions hold.
- No other test in the tree is turned red by the three rates: money.test.js, currency-list.test.js, currency-map.test.js and city-resolver.test.js (the only other tests mentioning NOK, MNT or LAK) pass, 60 of 60.

FOR FX: NOK has its rate now (9.7 per US dollar). 'NOK' can come out of awaitingRate in js/data/currency-list.test.js. TICKS_EVENT in js/data/tick-store.js is exactly 'trippy:ticks' (ruling R5).

BASELINE CHECK (node previews/tools/capture-baseline.mjs --check, run at about 15:57 UTC): exit 1, 3 of 9 files differ, all from the planned rate change, nothing else.
- dashboard-desktop.html, dashboard-phone.html, dashboard-square.html: the same three lines in each, 353, 629 and 953. Each was an empty line in the baseline and is now a span with class trip-card-budget-home holding the converted home figure: lines 353 and 953 are two plans budgeted in MNT (now followed by "≈ S$1,091"), line 629 is the plan budgeted in NOK (now "≈ S$3,040"). Before the rates these cards had no home figure. No LAK plan is in the fixtures.
- trip-desktop, trip-desktop-scrolled, trip-phone, trip-phone-scrolled, trip-square, trip-square-day2: byte-identical.
- Note for the gate: the classic card prints "≈" before the converted figure; that is existing classic markup in a file F2 does not own, unchanged by F2.
- Cleanup: the capture dir the check kept (/tmp/trippy-baseline-check-Ei7cSV) and my log are deleted. /tmp/trippy-baseline-check-xCZVS2 is not mine (created 14:11 UTC, before F2's first edits, and empty), so I left it. A second dir, /tmp/trippy-baseline-check-sLB3PL, appeared while I worked and was gone again a few minutes later: another process's check run.

API AS BUILT (unchanged in this pass; for later builders):
- js/data/trip-repository.js
  - fetchAllTrips() -> { data, error, stale?, cachedAt? }. cachedAt (ISO time the list was saved) comes only with stale: true. List rows now also carry timezone, cover_credit, cover_none, wizard_state.imported (only when true) and wizard_state.dates.duration (only when a positive number); each activity in itinerary_days carries cost_amount and cost_currency.
  - fetchTripBriefings(ids, { liveUntil, now } = {}) -> { data, error, stale?, cachedAt? }. ids: trip ids, live plans first; rows come back in that order. liveUntil: 'YYYY-MM-DD', latest end date among the live plans (default: the device's tomorrow). now: optional clock for tests. error is 'offline' when offline with nothing saved, 'Not authenticated' with no user and nothing saved. Row shape: { id, timezone, extras: { flights, transport, accommodation, bookingChecklist }, wizard_state: { passports, transport: { mode }, flights: { settled }, accommodation: { settled } }, days: [{ day_number, date, title, weather }], stops: [{ day_number, date, activities: [{ start_time, time_slot, sort_order, title, venue_name }] }] }. stops covers the device's yesterday up to liveUntil, activities already in display order.
  - readSavedBriefings() -> rows in the same shape, synchronous, [] when nothing is saved for this user.
  - Saved briefing copy: at most 120,000 characters (OFFLINE_MAX_BRIEFING_CHARS), taken out of the 2,000,000 total with the list's 300,000; trimming order: stops of plans that are not live (last plan first), then whole rows from the end.
  - cachedListRole(tripId) -> 'viewer' | 'editor' | null (null for an own trip, an unknown trip, or no saved list).
  - clearOfflineTripCache() also removes the briefing key. clearAllUserData({ keepProfile }) skips the profile delete when keepProfile is true; with no argument it behaves as before.
  - startMinutes, normStartTime, sortDayActivities are re-exported from js/lib/day-order.js.
- js/data/collab-repository.js: fetchMyRole(tripId) -> Promise<{ data: 'viewer' | 'editor' | null, error: string | null }>.
- js/data/tick-store.js: TICKS_EVENT = 'trippy:ticks'; readTicks(tripId) -> { quick, checklist, entryDone } (three fresh objects, empty on corrupt JSON or no id); clearTicksFor(tripIds) takes an array or one id and removes trip-quick-<id>, checklist-<id>, entry-done-<id> by whole key.
- js/data/profile-cache.js: storedSessionUserId(); getProfileSummary() -> { userId, home_flag, home_city, home_country, home_currency, home_currency_symbol, display_name, is_nomad, nationality } or null (only for the user it was saved for); saveProfileSummary(userId, profileRow) -> the summary or null; clearProfileSummary(); trackProfileFetch(promise) -> the same promise; profileSummaryReady() -> Promise of the summary or null, never rejects. Storage key 'trippy_profile_cache', home_flag at the top level.
- js/lib/day-order.js: startMinutes(value), normStartTime(value), sortDayActivities(list); pure, no imports from data modules.
- File lengths: tick-store.js 62, profile-cache.js 129, day-order.js 63 lines. trip-repository.js is an existing file, now 1,031 lines.

### From: F1 prefs, formatters, registry (status partial)
Requests:
- F0 steward (js/views/boundaries.test.js, ruling R4): the three F1 motion edits are in. Please remove from PENDING: motionQuery 'js/components/itinerary-chat.js', motionQuery 'js/wizard/wizard.js', smoothScroll 'js/components/square-itinerary.js'. `RULES_STRICT=1 npx vitest run js/views/boundaries.test.js` lists exactly these three as stale.
- F13b (previews/tools/shoot-app.mjs, app-fixtures.mjs): (1) `--view stub` must set localStorage['trippy-dev-view'] = 'stub' (DEV_VIEW_KEY in js/views/registry.js); writing 'stub' into trippy_prefs_v1.values.view does not work, the prefs schema refuses it and activeViewId() falls back to atlas. (2) `--view departures|concierge|atlas` and `--prefs`: write localStorage['trippy_prefs_v1'] = { v: 1, values: {...}, at: {}, userId: null, dirty: [] }; unstamped values are applied on the device, but a stamped value in a `migrated` server row beats them, so add at[key] (an ISO time) for any value that must win. Also set 'trippy-view' if the boot skeleton matters. (3) `premigration`: answer the read `profiles?select=prefs` with an error body whose code is '42703' and a write with code 'PGRST204'; the store then goes local only for the session. (4) capture-baseline.mjs --check leaves its captures (owner data) in /tmp/trippy-baseline-check-* whenever it finds a difference; consider removing them or saying so loudly.
- F9 (js/main.js, index.html): API as in blueprint 4.4. Notes: preloadActiveView() may run before initPrefs(). For the visibility sync use syncPrefs({ minIntervalMs: 60000 }); for `online` use syncPrefs(). syncPrefs never rejects. shouldReloadForRemotePrefs({ path: location.hash, changedKeys, touched, busy }) accepts the raw hash. Boot script: 'trippy-view' holds a view id, 'trippy-motion' holds 'reduce' or is absent, 'trippy-theme' holds 'dark' or 'light' or is absent. The store sets html[data-view-pref] itself on every change. adoptUser() calls subscribers with origin 'local' when it resets another account's copy. The by-eye Fahrenheit check of the shared page and the PDF (F1 Done-when line 4) becomes possible once initPrefs() is wired.
- F11a (js/components/trip-detail.js): js/lib/weather.js is ready; weatherLabel and weatherText give byte-identical Celsius output to the two private helpers (10,827 input combinations compared), so the switch should leave the baseline equal. Use scrollBehavior() from js/lib/motion.js for the seven smooth scrolls and formatClock from js/lib/locale.js for the two AM/PM sites.
- F8 (js/components/nav.js, js/auth/auth-ui.js): write the theme with setPref('theme', 'dark'|'light'|'system') from js/data/prefs-store.js and read the current one with effectiveTheme() from js/lib/theme.js. Remove nav.js's own writes of html[data-theme], 'trippy-theme' and the theme-color meta (nav.js:132-138): once F9 calls initPrefs(), a theme written only to 'trippy-theme' is overwritten from the prefs copy on the next start. The reduced-motion read at nav.js:98 can use prefersReducedMotion() if it survives.
- F6 (js/views/shared/trip-map.js): the theme event is THEME_EVENT ('trippy:theme') from js/lib/theme.js, dispatched on window with detail { theme: 'dark'|'light' }, only when the theme on screen changes (including a live OS change while the pref is system).
- F12 (Settings): the three status lines come from remotePrefsState() and pendingPrefKeys(): 'unavailable' -> "Saved on this device"; 'available' with no pending keys -> "Saved on this device and to your account"; otherwise -> "Saved on this device. Syncing when you are back online". setActiveView(id) rejects when the view cannot load (then show the "could not load" line and keep the old selection); when online it may also have triggered the one-shot page reload. Subscribe with onPrefsChange to refresh the status after a sync.
- F4 (js/lib/dashboard-model.js, trip-overview-model.js): typicalWeather(days, startDate) from js/lib/weather.js returns the TypicalWeather shape of the contract or null; for today's and tomorrow's weather pass a one-day list. `condition` is '' for stored conditions outside the label table and `range` already follows the temperature pref.
- F5 (js/views/shared/view-picker.js): VIEW_META stays exported from js/views/registry.js with the same three entries. The registry now imports the prefs store, so a shared component must keep taking the names as arguments (the boundary rule forbids the import anyway); only its test file may import the registry, and it should mock js/lib/supabase.js when it does.
- Integrator (gate G1 and Q4): F1 added test files not named in TASKS (js/lib/prefs.merge.test.js, js/data/prefs-store.sync.test.js, js/data/prefs-store.account.test.js, js/data/prefs-store.test-kit.js, js/lib/pdf/day-page.test.js, js/components/shared-trip.test.js). capture-baseline --check currently differs in the three dashboard captures by converted totals only (F2's new NOK, MNT and LAK rates); the six trip captures are identical. Migration 022 still needs `git add -f` at hand-over (R10).
Notes:

Nothing is open inside F1's files; status is partial only because Done-when line 5 needs the F0 steward to prune three entries.

WHAT LATER BUILDERS NEED (names and shapes the blueprint left open)

js/lib/prefs.js (pure). Exports: DEFAULT_PREFS, VIEW_IDS (both frozen), RERENDER_KEYS, PREFS_VERSION (1), emptyEnvelope(), normalisePrefs(values), normaliseEnvelope(raw), validatePatch(patch) -> { ok, errors }, stampPatch(envelope, patch, nowIso), mergeEnvelopes(local, remote), envelopeForServer(merged, remote), sameEnvelope(a, b), migrateLegacy({ theme }), envelopeForNewUser(envelope), changedPrefKeys(before, after), shouldReloadForRemotePrefs({ path, changedKeys, touched, busy }).
- normalisePrefs takes the `values` object, not the envelope. An envelope keeps values as they came (unknown keys, and known keys with a value this build does not know), so an older build never erases a newer one; only normalisePrefs decides what is applied.
- Merge decisions beyond the table: (1) an unstamped value never leaves its device and an unstamped server value is never taken by a device (this is what stops two legacy themes from overwriting each other on every sync); envelopeForServer = everything the server holds plus every stamped key of the merged envelope, and the store writes only when that differs from what it read. (2) viewChooserSeen: true on either side wins; when the server's is true its entry is kept, so two devices settle on one timestamp and stop writing. (3) Timestamps are compared as times, a tie keeps local.
- shouldReloadForRemotePrefs accepts the path with or without '#' and with a query ('#/trip/abc?today=1' works); true only for '/' and '/trip/:id' (not '/trip/:id/read', not '/atlas').

js/data/prefs-store.js. Named exports as in blueprint 1.2, bound to one app instance: initPrefs, getPrefs, setPref, setPrefs, onPrefsChange, syncPrefs, prefsReady, adoptUser, remotePrefsState. Added: pendingPrefKeys() (keys changed here and not yet stored in the account; Settings needs it for its three status lines), createPrefsStore({ storage, client, getUserId, hasSession, apply }) for tests, PREFS_KEY ('trippy_prefs_v1'), MIRROR_KEYS.
- getPrefs() returns a frozen object and works before initPrefs() (it reads storage and applies nothing), so preloadActiveView() may run before initPrefs().
- setPref and setPrefs return { ok, errors }; a refused patch changes nothing. Picking the value that is already set is stamped and synced but subscribers are not called.
- syncPrefs(options) never rejects and resolves to 'synced', 'signed-out', 'unavailable', 'error', 'read-only' (server envelope has a higher v) or 'skipped'. Option { minIntervalMs }: skip when the last run started less than that long ago (for the once-a-minute visibility sync). A call during a running sync is folded into one more pass. It reads the user from getUser() and adopts that user before reading, so another account's copy can never be pushed even if adoptUser was not called.
- adoptUser(userId): on a reset (another account's copy) subscribers are called with origin 'local', the server state returns to 'unknown' (unless the column is known to be missing) and prefsReady waits again.
- No profile row (maybeSingle gives null): the read counts as 'available', nothing is written, keys stay pending.
- Mirrors: 'trippy-theme' = 'dark' or 'light', key removed for system; 'trippy-view' = the view id, always written; 'trippy-motion' = 'reduce', key removed for system.
- The store's apply step also sets html[data-view-pref] (init, local and remote changes), so setActiveView needs no DOM code.

js/lib/theme.js. applyTheme(theme) returns the theme now on screen and always sets html[data-theme] to 'dark' or 'light' (the boot script leaves it absent for system plus dark OS; no CSS depends on absence). THEME_EVENT ('trippy:theme') is dispatched on window with detail { theme }, only when the theme on screen changes. effectiveTheme() reads the attribute. The localStorage key is written by the store, not here.

js/lib/motion.js. applyMotion, prefersReducedMotion, scrollBehavior as in the blueprint. Both answers are read live on every call (pref, the boot attribute, the OS query).

js/lib/locale.js. New: setDisplayPrefs(next) (unknown values ignored), formatClock(text) with `export const to12h = formatClock`, formatTemp(celsius), formatTempRange(lowC, highC, { celsiusLetter = true, style = 'range' }), isTemperature(value).
- 12-hour mode is the old to12h code unchanged. 24-hour mode: '6:10 PM' -> '18:10', '7 PM' and '7pm' -> '19:00', stored '9:05:00' -> '09:05' (two-digit hours, no seconds). A range that marks only its end ('7 to 9 PM', '7-9 PM') is left as it is rather than half converted.
- formatTempRange options exist so Celsius output of the classic pages does not change: celsiusLetter false prints '12 to 18°' (classic day card, PDF) while Fahrenheit always prints '°F'; style 'slash' prints the shared page badge, high first, '18/10°C'.
- isTemperature: a finite number or numeric text. Booleans, blank text and arrays are missing values.

js/lib/weather.js. weatherLabel(condition), weatherText(w), typicalWeather(days, startDate) -> { lowC, highC, range, condition, season } or null.
- In Celsius weatherLabel and weatherText equal the private helpers in trip-detail.js: I ran both over 10,827 input combinations with 0 differences (throwaway script). Only difference by design: a boolean, a blank string or an array as a temperature is now missing (the old code read true as 1). Fahrenheit prints '54 to 64°F Sunny'.
- typicalWeather takes itinerary day rows { day_number, date, weather }; only days with a temperature count; null when none has one; lowC and highC stay Celsius numbers, `range` follows the pref; `condition` is the most common weatherLabel (first seen wins a tie, '' when none is known, so 'Mostly sunny' gives ''); `season` is 'typical for early|mid|late <Month>' (to the 10th, to the 20th, after) from the middle of the dates that carry weather, with dates taken from day.date or startDate plus day_number; 'typical for the season' when no date is known. For one day call typicalWeather([day], startDate).

js/views/registry.js. Exports VIEW_IDS (the same frozen array as prefs.js), DEFAULT_VIEW, VIEW_META, loadView, activeViewId, preloadActiveView, setActiveView, plus createRegistry(deps) for tests and DEV_VIEW_KEY. Loaders are still literal imports and the stub is still behind import.meta.env.DEV (the probe build and view-css.test.js pass).
- loadView(id): caches successes, shares one import between concurrent calls, never caches a failure, never throws. On a failed import while online and with sessionStorage['chunk-reload'] unset it sets the key to 'view' and reloads once; a later success clears the key only if its value is 'view' (so main.js's own mark is never cleared and a later release can heal again). If sessionStorage cannot be written it does not reload.
- setActiveView(id) rejects (and stores nothing) for an unknown id, a failed load, or a store refusal; on success it calls setPref('view', id).
- The stub is not a pref: validatePatch refuses view 'stub'. On the dev server it is selected by localStorage['trippy-dev-view'] = 'stub', or setActiveView('stub'), which writes that key and leaves prefs.view alone. Picking a real view removes the key. A production build never reads it.

CHANGES TO EXISTING BEHAVIOUR (all in files F1 owns)
- js/wizard/wizard.js is more than one line: the module-level REDUCE_MOTION constant is gone and its three uses call prefersReducedMotion(), so a motion change in Settings takes effect without a page reload.
- js/lib/pdf/day-page.js: the weather text moved into the exported dayWeatherSuffix(weather). Celsius output is the same except that equal low and high print once ('18°' instead of '18 to 18°') and decimals are rounded.
- js/components/shared-trip.js: weatherBadge goes through formatTempRange (same text in Celsius, including both values when equal); the private temp() helper is removed; "Back to full view" goes to /trip/<id>?today=0, which today's trip page already treats as no jump.
- css/base.css: one rule block for html[data-motion="reduce"] with the same declarations as the existing OS media block, also on html itself so scroll-behavior is covered. Checked in Chrome: durations 0.01ms, one iteration, scroll-behavior auto, and back to normal when the pref is system.

FILES BEYOND THE TASK LIST
To stay under 400 lines the prefs tests are two files (prefs.test.js, prefs.merge.test.js) and the store tests are three plus a shared helper (prefs-store.test.js, .sync.test.js, .account.test.js, prefs-store.test-kit.js; the kit is not a test file and nothing in the app imports it). Two small test files prove the Fahrenheit line: js/lib/pdf/day-page.test.js and js/components/shared-trip.test.js.

HOUSEKEEPING
- .env.local holds the real project URL, so Vitest gives it to js/lib/supabase.js. Every F1 test that reaches the store or the registry mocks that module. js/views/fixtures/checks/view-css.test.js (F0) now reaches it through the registry and constructs a client object without calling it; several older test files already do the same.
- capture-baseline.mjs --check keeps its captures (owner data) in /tmp when it finds a difference. I deleted both of mine. /tmp/trippy-baseline-check-xCZVS2 (14:11, empty) is not mine. My scratch folder and build output in /tmp are deleted.
- Test strings are invented; three weather phrases that also occur in the captured trips were replaced before finishing.

### From: F5 shared components (status done)
Requests:
- F13b (render-fixture gallery): close F5's last Done-when line. Builders to call with fixtures from js/views/fixtures/models.js: coverFrameHtml/tileFrameHtml/thumbHtml (card.cover, hop.cover, day.thumb), flapDigitsHtml, segmentsHtml, emptyStateHtml, loadErrorHtml, staleBannerHtml, generatingCardHtml, failedCardHtml, pastToggleHtml, filterBarHtml(model.filter), routeLineHtml(model.next.route), readinessListHtml/readinessChipHtml/readinessMeterHtml/prepCardHtml(card.readiness), menuHtml({ id, label, items: trip.actions }), creditsListHtml(model.credits), tripFootHtml, viewPickerHtml, viewChooserHtml, confirmDialogHtml, icon over ICON_NAMES. The root needs a [data-view] ancestor and css/components/dashboard.css (flap cells). After render call mountPhotoFrames(root), mountMenus(root), mountFlaps(root, { animate }), mountViewPicker(pickerRoot, { onPick }). If the picker and the chooser are on one page, give one of them another radio group name (viewPickerHtml({ name: 'view-full' })), or they uncheck each other. My throwaway version is /tmp/f5-scratch/harness.html if useful.
- F10 (dashboard-views.js, dashboard.js): (1) call mountPhotoFrames(root) once per mounted dashboard root; the classic error listener in dashboard.js also handles data-fallback and runs first, which is tolerated, but it is cleaner if it skips img.ui-frame-img. (2) call rememberRegions(root) right after the first render and pass { openFromMarkup: model.filter.expanded } to patchRegions, otherwise a month group the user closed stays closed when a search starts. (3) patchRegions returns { patched, skipped, deferred, unmatched }: render again when unmatched is not empty. (4) mount the chooser with mountViewPicker(chooserNode, { onPick, onDone }) on the chooser node itself so the listeners travel with it; the button is data-action="chooser-done"; pass views from the registry's VIEW_META and baseUrl. (5) data-action="notify-ready" sits inside the element that carries data-trip-id. (6) staleBannerHtml needs opts.savedText already formatted. (7) confirmDialog({ title, danger: true, confirmLabel }) can replace window.confirm for delete.
- F11 (trip-detail.js, trip-landing.js): (1) the Prep card's tick writers bind to input[data-tick-key] (value is ReadinessItem.tickKey) and dispatch trippy:ticks; (2) readiness and Prep rows emit button[data-section-jump][aria-controls=td-section-<target>][aria-expanded=false]: keep aria-expanded in step; (3) call mountMenus(wrap) once on .td-wrap (delegated; a patch of bar-actions is deferred by patchRegions while the menu is open); (4) import PHOTO_SOURCES_HTML from js/views/shared/credits.js instead of the literal in renderTripFooter, and emit tripFootHtml(model.credits, { map }) as footer.tv-foot; (5) carryOver(oldWrap, newWrap) carries the hero frame only while data-carry-id (the cover src) is unchanged.
- F6 (css/views/shared/trip.css, trip-topbar.js): (1) the layout of footer.tv-foot is yours; I style only its children (.ui-foot-line, .ui-credits). (2) --gutter and --dv-max are set on [data-view] in common.css; if trip.css sets --gutter too, use the same values (16 px, 24 px from 768 px). (3) moreMenuHtml can reuse menuHtml() from menu.js, or emit the R3 markup itself: mountMenus adds class ui-menu on open, and the look is keyed on .ui-menu [role=menu] and [role=menuitem]. (4) Ask me for any icon that is missing from ICON_NAMES.
- F8 (nav.js, nav.css): a menu mounted outside a [data-view] root (the nav) gets its placement from mountMenus (inline) but no look from common.css, because every shared rule is scoped to [data-view]. nav.css needs its own rules for dialog.ui-menu (background, border, radius, item size at least 44 px, ::backdrop). Note that base.css resets margin and padding on every element, dialog included.
- F7a, F7b, F7c (views): a card that holds a stretched .trip-card-link must be position: relative; shared buttons, readiness actions and the credit chip already sit above the link. Set the hero ratio on .ui-frame--free in the skin. Use filterBarHtml outside any region, pastToggleHtml for show-all-past, generatingCardHtml/failedCardHtml for in-progress plans, button('Open atlas', { action: 'open-atlas' }) from html.js for the atlas control. Pass ctx.animate to the frame builders and to mountFlaps, and re-run mountFlaps through ctx.onPatched. Give readinessListHtml an `id` when a page draws more than one, and `href: card.href` on the dashboard.
- F12 (Settings): the picker and its styles need the page root to be .st-page[data-view="settings"] with js/views/shared/styles.js imported; use viewPickerHtml({ size: 'full', current, theme, baseUrl, views }) with mountViewPicker, and confirmDialog({ typed: 'DELETE', danger: true }) for 'Delete all my trips'. Until the preview images exist (gate G3) the picker shows its placeholder; pass images: false to avoid six 404 requests.
- F1 (js/views/registry.js): keep VIEW_META entries as { id, name, sentence } with the current names and sentences; js/views/shared/view-picker.test.js compares them with VIEW_CHOICES and fails on drift. flap.js imports prefersReducedMotion from js/lib/motion.js.
- F0 steward: no stub or contract change is needed for F5 (mountMenus drives the frozen stub's More menu as it is; checked in Chrome). For the record in the contract notes: patchRegions takes openFromMarkup and returns a result object, and frame images carry data-carry-key.
Notes:

STATUS: everything inside F5's files is delivered and proven. The one open Done-when line (shown on the fixture page) waits for F13b's gallery, as the task text says.

WHAT WAS CHECKED HOW
- By eye in Chrome: the whole component gallery (dark 1280 in full, light 1280 first third, dark 390 first quarter), the menu as sheet and as panel, the confirm dialog plain and typed in dark and light, the Prep card after a layout fix.
- By script in Chrome: patchRegions, carryOver, rememberRegions, mountMenus, confirmDialog, mountFlaps, mountPhotoFrames, mountViewPicker, target sizes, clipping, focus rings (counts under testsRun).
- By unit test only: all markup, escaping, hooks, the pure functions.
- Not tested: Safari, Firefox, iOS. CSS uses :has() in three picker rules and color-mix() for the placeholder tint.

API WHERE THE BLUEPRINT LEFT IT OPEN (all stub export names kept; these are additions)
html.js: esc (0 stays "0"), attr(name, value) with leading space (null/undefined/false omit, true bare, refuses bad names and on* handlers), attrs(map), cls(...) returns the bare class list, safeHref (hash route or http(s), else ''), safeSrc (http(s) or a public path), flagChip(code, { size, label }), link(href, label, { cls, focusKey, attrs, html }) (outside links get target=_blank rel="noopener noreferrer"; unsafe href gives a span), button(label, { cls, action, focusKey, attrs, html, disabled, pressed }) (focusKey defaults to action), visuallyHidden. Own escaper: js/data/day-builder.js is not imported.
icons.js: icon(name, size=20), ICON_NAMES (41 stroke icons: plane train bus ferry car taxi walk home search close check chevron-right chevron-down plus import refresh warning info clock calendar people bed passport ticket pin map image more share file edit trash bell offline expand back sun cloud wallet settings device undo). Unknown name gives ''.
photo-frame.js: coverFrameHtml(cover, { ratio: '16x9'|'3x2'|'4x5'|'1x1'|'free', eager, priority, animate, sizes, alt, name, flag, tone 1..7, carry, scrim, over, credit, cls }); tileFrameHtml (4:5; also takes a bare photo URL, for area tiles); thumbHtml({src, alt}|null, { size, animate, eager, tone, cls }); creditChipHtml. New: mountPhotoFrames(root, { signal }) (delegated in capture: data-fallback swap, a dead image is removed and the frame becomes data-frame="none", data-fade images fade in). Markup: .ui-frame.ui-frame--<ratio>[data-frame=v2|legacy|photo|none] style="--focus-y:N%[;--tone:var(--day-N)]" > .ui-frame-none (placeholder, aria-hidden, shown only for data-frame=none) + img.ui-frame-img[data-carry-key] + .ui-frame-over + a.ui-credit. `carry` adds data-carry and data-carry-id (the src). referrerpolicy=no-referrer on every http(s) image. A skin sets the hero ratio on ratio 'free'. The tone filter of presentation rule 5 is applied to thumbnails only.
flap.js: flapDigitsHtml(value, { minDigits 1..6, cls }) gives .ui-flap[data-flap] > .ui-flap-cells[aria-hidden] (classic .flap-cell markup) + .ui-vh number; mountFlaps(root, { animate }); pure flapFrames(digits, { maxSteps }). The cells are a dark board in both themes (--ink is redefined on .ui-flap-cells, so no rule competes with dashboard.css).
segments.js: segmentsHtml(done, total, current, { label, cls }) gives .ui-segs[role=img][aria-label] > i.ui-seg[data-seg=done|now|todo]; more than 60 are folded into 60.
state-cards.js: emptyStateHtml(model, { title, text, actions, cls }), loadErrorHtml({ message }), staleBannerHtml(stale, { savedText }) (the caller formats the time; '' when stale is null), generatingCardHtml(card, { tag: article|li|div, notify, cls }) (role=status on the card root, data-action=notify-ready inside it), failedCardHtml(card, { tag, cls }), pastToggleHtml(total).
filter-bar.js: filterBarHtml(filter, { label, cls }): .dv-filter > label.dv-search > input[data-trip-search] and div.dv-chips[data-region=filters] > button.ui-chip[data-filter][data-key][aria-pressed]. Place it outside any region.
route-line.js: routeLineHtml(route, { cls }): .ui-route[data-kind][data-mode][data-booked][role=img][aria-label=the whole route in words]; kind home is one place; kind none or an unknown mode draws no mode icon; times only when both are present.
readiness-list.js: readinessListHtml(readiness, { region, heading: h2|h3|h4, id, href, only: 'todo', max, cls }). Default root is section[aria-labelledby] with an h2; region:true adds data-region="readiness"; `href` (dashboard) turns each row action into a link to the plan; without it rows carry button[data-section-jump][aria-controls=td-section-<target>][aria-expanded=false]. Collapsed form is one line plus the action of the first to-do row. readinessChipHtml, readinessMeterHtml, prepCardHtml(readiness, { cls }). All roots carry data-ready-done and data-ready-total. Prep card checkboxes carry data-tick-key="<ReadinessItem.tickKey>" (checked when done, disabled when done from data); the entry row has no box and a data-section-jump button.
menu.js: mountMenus(root, { signal }) (delegated from root, survives patches, adds class ui-menu to the dialog on open, sets geometry inline and data-menu-mode=sheet|panel); new menuHtml({ id, label, items:[{ key, label, hint, href, danger, icon }], icon, showLabel, cls }), pure menuPlacement, nextMenuIndex, SHEET_BELOW=640. A click on an item closes the menu in the capture phase, before the item's own handlers.
patch.js: patchRegions(root, html, { onPatched, openFromMarkup }) returns { patched, skipped, deferred, unmatched }; carryOver(oldRoot, newRoot) returns the carried keys; diffRegions; planKeyedMorph returns steps { op: remove|keep|move|insert, key, before } in application order, or null when a key is empty or repeats; new decideOpen and rememberRegions(root). Details rule: the user's open state stands while the markup says what it said before; when the markup changes, the markup wins; openFromMarkup:true makes the markup win outright.
confirm-dialog.js: confirmDialog({ title, body, confirmLabel, cancelLabel, danger, typed }) resolves true or false; new confirmDialogHtml, typedMatches. Uses classic .btn classes plus modal- classes, role=alertdialog when danger.
credits.js: PHOTO_SOURCES_HTML (same words and links as renderTripFooter, inline, no wrapper), new MAP_ATTRIBUTION_HTML, creditsListHtml(credits, { open, key, cls }) (details[data-key]), tripFootHtml(credits, { map }) (footer.tv-foot holding p.ui-foot-line and the list).
view-picker.js: viewPickerHtml({ current, theme, size: full|compact, views, baseUrl, images, status, name }), viewChooserHtml({ current, theme, views, baseUrl, images, changed, name }), mountViewPicker(root, { onPick(id, { via: 'pick'|'undo' }), onDone, views, now }), undoBaseline(state, event) with startUndo(current), UNDO_QUIET_MS, VIEW_CHOICES. State is { baseline, current, open, lastAt }; events change/focus/blur/settle/undo/revert. I read blueprint 6.8 as: a change that comes after 1.5 s of quiet, or after focus left the group, starts a new Undo step; a wait alone never removes the ability to undo. Chooser button is data-action="chooser-done"; a rejected onPick puts the selection back and says "That view could not load, so nothing changed."

DECISIONS TO ACCEPT OR SEND BACK
1. view-picker.js cannot import js/views/registry.js (boundary rule), so it holds VIEW_CHOICES with the same names and sentences; a test compares it with the registry's VIEW_META.
2. common.css sets --dv-max and --gutter on [data-view] but does not lay out .dv-root (it would tie with classic .container and .dashboard at 0,1,0). It does not style .tv-foot either.
3. .ui-btn, .ui-menu-btn, .ui-ready-action and a.ui-credit sit at z-index 3 so they are above a stretched .trip-card-link.
4. Primary buttons use dark text on the orange (white on #EA580C is 3.6 to 1). The destructive button in modal.css is #B23B3B, because white on var(--error) is under 4.5 to 1.
5. Ruling R4: I moved no reduced-motion read, smooth scroll or AM/PM site; nothing to prune for F5.
6. PHOTO_SOURCES_HTML is a copy until F11 switches trip-detail.js to import it.
7. confirmDialog mounts plain divs on body, so it must not be opened while another modal <dialog> is open; the menu closes itself first, so menu items are safe.

SCRATCH: /tmp/f5-scratch (3.6 MB: five scripts, the harness page, 12 screenshots of invented fixture data). No owner data: the preview PNGs were only viewed, nothing from previews/ was copied anywhere.

### From: F3 core rules (status partial)
Requests:
- F0 steward (js/views/fixtures/parts.js, contract.js): the part-booked fixture rows ('1 of 2 stays booked', '1 of 3 stays booked') carry tickKey 'accommodation'; the rule gives tickKey null there (decision 1 in the notes). Either set those fixture rows to tickKey null and widen the typedef comment ('null when the area has no such checkbox: entry, and a part-booked travel or stay row'), or tell F3 to keep the key. Also: actionLabel can be 'See stays' and 'Add passport'; summariseEntry returns { reason: 'failed' } rather than null; a legacy cover credit's full text is 'Photo: Wikimedia Commons' (the fixture has 'Wikimedia Commons', which still conforms).
- F5 (js/views/shared/readiness-list.js, prepCardHtml): draw no checkbox for a row whose tickKey is null (Entry, and part-booked Travel or Stay rows); a done row with source 'data' is the checked and disabled case; expect actionLabel 'See stays' and 'Add passport' and due.text like 'by Tue 2 Mar'. For money text use costText(cost) or costFigures(cost) from js/lib/money.js.
- F4 (js/lib/dashboard-model.js, trip-overview-model.js): use tripStatus(trip, days, now, deviceZone) for phase, daysToGo, live and statusText; listCover(row) and heroCoverModel(trip); costEstimate({ activities, tripCode, tripSymbol, home, homeFirst, budgetDaily, dayCount }). For readiness on a full trip use tripReadinessInput(trip, { phase, now, ticks, entry, homeCity, countryName }); for a briefing row build the input by hand: extras { flights, transport, accommodation, bookingChecklist: row.checklist } through normaliseTransportExtras(extras, ws_transport_mode), settled { flights: ws_flights_settled, accommodation: ws_stay_settled }, destinations from the list row's wizard_state, days: row.days, entry: summariseEntry(plan, ticks.entryDone, id, profile.home_flag). readiness() throws without a valid now. Pass days to dayOfTrip in display order.
- F2 (js/data/trip-repository.js): listCover reads row.cover_credit and row.cover_none (JSON true) next to cover_small, cover_large and cover_focus, and tripZone reads row.timezone: the list select of blueprint 7.1 and toListRow must leave them on the row. readTicks(tripId) is consumed as { quick, checklist, entryDone }.
- F1 (js/lib/locale.js): js/lib/money.js imports formatNumber and its test calls setLocaleFromFlag('sg'); keep both exported.
- F11a and F10 (controllers): pass nationalityName as countryName to readiness() so Entry details name the passport; pass the same now you give the models.
- Orchestrator or owner: (1) read the owner fixture table in the notes and accept or correct it (the one open Done-when line). (2) public/data/visa/entry-steps.json marks au-incoming-passenger-card as required, so a Singapore to Australia plan needs two ticks to read as done, not the one the blueprint text assumes; that file has no owner in the redesign.
Notes:

STATUS IS PARTIAL for one reason: the Done-when line about the owner fixtures asks for a human look, which I cannot give. Everything else is built and green. Nothing more for F3 to build unless a value in the table below is judged wrong.

OWNER FIXTURE TABLE (now 2026-11-20T04:00:00Z, device Asia/Singapore, no ticks, profile nationality as the passport, home city from the profile). Four of the seven plans are past on that date, so readiness() is null for them today; the test also reads the rule with the phase taken as upcoming, so the ground, home-city and settled plans are exercised. Columns: phase today | what readiness() returns today | Travel | Stay | Entry | Reservations | headline.
- trip-hk.json | upcoming | the list | todo "Not booked yet" | todo "None booked" | done "Nothing to file" | todo "2 to book" | "1 of 4 ready"
- trip-live-oslo.json | live | the same list with collapsed true | todo "Not booked yet" | todo "None booked" | done "Nothing to file" | todo "7 to book" | "1 of 4 ready"
- trip-multicity-helsinki.json | past | null | todo "Not booked yet" | todo "None booked" | done "Nothing to file" | todo "8 to book" | "1 of 4 ready"
- trip-ground-genting.json | past | null | todo "Not arranged yet" (label Transport) | todo "None booked" | done "Nothing to file" | todo "7 to book" | "1 of 4 ready"
- trip-homecity-singapore.json | past | null | left out | left out | left out | todo "10 to book" | "0 of 1 ready"
- trip-imported-hokkaido.json | upcoming | the list | done "Booked" | todo "None booked" | done "Nothing to file" | todo "10 to book" | "2 of 4 ready"
- trip-settled-melbourne.json | past | null | done "Sorted" | done "Sorted" | todo "2 things to do" | todo "8 to book" | "2 of 4 ready"
perDevice is true and pending 0 in all seven. Also seen, not pinned: tripStatus text "In 99 days" (hk), "Day 11 of 12" (oslo), "In 54 days" (hokkaido); the 22 rows of trips-list.json give 2 live, 4 upcoming, 16 past, which is what blueprint 9.1 expects F4 to find.
Points for the person who looks: (a) Melbourne reads "2 things to do" because public/data/visa/entry-steps.json marks both au-eta and au-incoming-passenger-card as required for a Singapore passport, so the blueprint sentence "once the required ETA item is ticked, those plans read as done" does not hold for Australia: both must be ticked. That is the data, not the rule. (b) Hokkaido has six imported stays and none carries booked or a bookingRef, hence "None booked". (c) The live Oslo plan still says "Not booked yet" on day 11 of 12, since nothing in the data or the (empty) ticks says otherwise.

API, WHERE THE BLUEPRINT LEFT A NAME OR SHAPE OPEN. All stub export names are kept. Four exports are added: tripStatus, tripReadinessInput, costFigures, COST_BASIS_TEXT.

trip-status.js. Every function takes an optional last argument deviceZone (tests pass it). now is a Date, an ISO string or milliseconds.
- tripZone(trip, deviceZone?): trips.timezone, else the first destination's (destinations[0] when multiCity), else the device zone; a zone Intl rejects is skipped, so the result can always be handed to Intl.
- zonedToday(now, tz, deviceZone?): 'YYYY-MM-DD'; falls back to the device zone, then UTC.
- tripPhase(trip, now, deviceZone?): reads trip.start_date and trip.end_date (a timestamp is cut to its date; an impossible date counts as none; an end before the start is read as a one-day plan).
- daysUntilStart(startDate, now, deviceZone?): the raw difference from the device date. It can be 0 or negative while the phase is still upcoming (destination a day behind). Clamp it, or use tripStatus.
- dayOfTrip(trip, days, now, deviceZone?): { dayNumber, dayCount, dayIndex, daysLeft } or null unless live. dayIndex is the position in the days array as passed (pass the rows in display order; the raw fixture rows are not sorted by day_number).
- statusText({ phase, daysToGo, dayNumber, dayCount, status }): "In 100 days", "Tomorrow", "Starts today" (daysToGo 0 or less), "Day 3 of 10", "Past plan", "No dates yet", "Planning stopped" when status is 'failed'; "Upcoming" and "Happening now" when a number is missing; '' for any other phase.
- tripStatus(trip, days, now, deviceZone?) (added): { zone, phase, daysToGo (upcoming only, never negative), live (the dayOfTrip object or null), text }. Meant for both of F4's models so the parts are combined one way.

readiness.js.
- readiness(input): input is { phase, status?, extras, settled: { flights, accommodation }, destinations, homeCity, ticks: { quick, checklist }, entry, now (required), deviceZone?, days?, countryName? }. The typedef ReadinessInput is in the file. extras is the plan's extras after normaliseTransportExtras (flights, transport, accommodation, bookingChecklist). destinations is the wizard's list ([destination] for a single city); an empty list means no entry area (the hasEntryCard fact). entry is 'checking' (also when undefined or null), { reason: 'no-passport' }, { reason: 'failed' } or a summariseEntry result; anything else reads "Could not check". days ([{ day_number, date }]) lets a reservation say "(for day 4, Tue 2 Mar)". countryName(iso2) is a lookup for "Singapore passport: visa-free, up to 90 days."; without it the code is printed ("SG passport"). js/lib may not import js/data/nationalities.js, so the controller passes nationalityName. Returns exactly the contract fields (checked against js/views/fixtures/shape.js in the test). Throws TypeError without a valid now.
- tripReadinessInput(trip, rest) (added): builds status, extras (through normaliseTransportExtras), settled, destinations (through hasEntryCard) and days from a full trip row; the caller adds phase, now, ticks, entry, homeCity.
- summariseEntry(plan, entryDone, tripId, homeFlag = ''): a fourth argument was needed, because "the card would hide itself" depends on the home country. Returns { reason: 'failed' } when there is no plan (not null, as the F0 stub comment guessed), else { checked, passports, hidden, rows, restricted, required, open: [{ key, name, iso2, by, item }], haveNeeded, haveOpen: [{ key, iso2, passports, line }] }. Built as FX asked: mergeRows per country, transit countries skipped, needsHaveTick, entryHaveKey, entryDoneKey, visaLine and timingLine from entry-rules.js; checked is plan.checked !== false.
- stayGroups(accommodation): each entry alone when any entry has checkIn or checkOut; else by city. With at most one city named all entries are one group (that is how the card draws them); with several cities, entries without a city form one more group.
- reservationItems(checklist): [{ group, item }] (the group name is needed for the tick key), in the checklist's own order (sortChecklistItems).
- Wording I chose where the tables give none: Stay with exactly two groups booked reads "Both stays booked" (the table only gives "Booked" and "All 3 stays booked"); Entry row 7 with one unnamed item reads "1 thing to do"; due.text is "by Tue 2 Mar" and due.state comes from deadlineInfo on the device date; details are built from stored fields only ("Suggested SQ892 out and SQ895 back, about 4h 00m each way.", "Aeroline bus, about 5h 30m.", "3 options to compare. The Putman in Sheung Wan is the recommended pick.", "Still open: Tampere and Rovaniemi.").

DECISIONS TO ACCEPT OR SEND BACK.
1. tickKey is null on the two part-booked rows (Travel row 4 "1 of 2 legs booked", Stay row 4 "1 of 3 stays booked"), not only on Entry. Those rows come before the tick rows in the tables, so a tick cannot change them; with a key the Prep card would draw a box that unticks itself. Two small deletions in readiness.js undo it.
2. Travel row 6 reads the area's own tick only (flights for flights, transport for a ground journey), the key its Prep row writes, not either key.
3. actionLabel has two values beyond the contract's examples: "See stays" (when there is nothing to compare: a booked, sorted or ticked stay, or a sequence of single stays) and "Add passport" (Entry row 3, as the table says).
4. A stored booked or bookingRef on a ground leg is honoured (rows 3 and 4 apply to transport legs too), although today no code writes one.
5. A checklist tick is read as the store's own key only, so an item labelled "constructor" is not read as ticked through its old label key (the classic card has that quirk).
6. money: moneyText prints the ISO code when the symbol is $, kr or empty (blueprint), and also when the symbol is the code itself (stored "CHF" gives "CHF 1,108") or is written right to left (the stored AED and MAD symbols), since those reorder around digits. costText(cost) gives "about S$1,099 per person, activities only. HKD 6,347", or "HKD 6,347 per person, activities only. About S$1,099" when not home first, or the local figure alone; '' with no cost. costFigures(cost) (added) gives { lead, other, budget } for views that lay the parts out themselves (glance value and note, "of a budget of ..."). costEstimate also accepts activities directly. budget is budgetDaily times dayCount in the trip currency; travellers never enter.
7. cover-model: which image a plan shows is decided by heroCover() of trip-cover.js for full trips and for list rows alike (the row's cover_small, cover_large, cover_focus, cover_credit, cover_none are put back into a v2 record), so the card and the hero cannot disagree. A v2 pick with one valid copy stays kind 'v2' with its crop and credit. Every address goes through safeUrl; an unsafe cover_image counts as none. A list row gets src at 500 px with srcset 500, 960, 1280 and the original as fallbackSrc; a hero gets 1280 px. The legacy credit is { chip: 'Wikimedia Commons', full: 'Photo: Wikimedia Commons', link: file page }; a file kept on one Wikipedia (the catalogue's Dubai image) links to that Wikipedia with chip 'Wikipedia'. coverChipText falls back to the link's host, then "Photo credit".
8. geo: points are read as { lat, lng }, { lat, lon }, { latitude, longitude } (activity rows) or [lat, lon]; numbers only. kmBetween returns NaN for an unreadable point (never 0). World units are the preview's: x = lon * 10, y = Miller * 10 with north negative. arcPath returns '' under about 64 km apart, and draws an arc that crosses the 180th meridian as two pieces instead of a line across the map. cleanPoints(points, anchor, maxKm = 300): anchor is one point or a list (near any is near); with no usable anchor there is no distance check; it returns the same objects.

OBSERVATIONS.
- Two captured plans have a stored budget_daily far below their activity sum (one digit for Melbourne, three for Oslo in NOK); a view that draws spend against budget must cope with spend above budget.
- NOK already converts in the tree (F2's rate is in); none of my tests depends on which codes have rates (the no-rate cases use XTS).
- readiness.test.js is 659 lines (over the 400 target, under 800): one test per table row plus the named cases share one set of builders. readiness.js is 399 lines.
- One scratch run of mine (vitest with the root set to /) ran out of memory and aborted before running anything; it wrote nothing. /tmp/f3-scratch is removed; I left nothing in /tmp, made no build, copied nothing from previews/fixtures, ran no git command and edited no file outside my list.

### From: F13b harness and fixture page (status partial)
Requests:
- F1 (js/views/registry.js, js/data/prefs-store.js): say how the app selects the stub view on the dev server. The harness stores `values.view = 'stub'` in `trippy_prefs_v1` and `trippy-view = 'stub'`; if normalisePrefs drops it, `--view stub` can never show in the app. Keep `sessionStorage['chunk-reload']` as the one-shot reload flag (the harness pre-sets it for --view classic). For the preview switch check: run `syncPrefs()` on the window `online` event and update the `trippy-view` mirror when a remote change is applied.
- F9 (js/main.js, vite.config.js): after wiring, `--view <id>` on '#/' must pass view-not-rendered and cascade-probe on dev and preview, and '#/settings' and '#/atlas' must stop showing the not-found page. Keep the view chunks named `view-*.js` (the classic block matches `/assets/view-[\w-]+\.js`), or tell F13b the name. The switch check needs a remote `view` change to re-render '/' on an untouched page.
- F7 (js/views/shared/trip-map.js): marker convention for the 44 px exemption: a marker inside `.leaflet-marker-pane` or `.leaflet-overlay-pane` carries `data-day="<n>"` (on itself or an ancestor) and is exempt only while a `[data-map-day="<n>"]` control exists. Zoom buttons are never exempt.
- F10 (js/components/dashboard-views.js): the generating-hold check needs two `generation_jobs` polls within 150 s of the dashboard settling, `data-key` on every month `<details>`, and cover `<img>` nodes kept across a progress patch. The delay check focuses `[data-trip-search]` and expects it to keep focus.
- F5 and F6 (shared components): the gallery calls your builders with these shapes; tell F13b if one differs: coverFrameHtml(cover, { animate: false }), tileFrameHtml(cover, { animate: false }), thumbHtml(photo, { animate: false }), flapDigitsHtml(n, { minDigits }), segmentsHtml(done, total, current), emptyStateHtml(model), staleBannerHtml(model.stale), generatingCardHtml(card), failedCardHtml(card), filterBarHtml(model.filter), routeLineHtml(route), readinessListHtml(readiness), viewPickerHtml({ current, theme, size: 'large' }), viewChooserHtml({ current, theme }), topbarHtml(model, {}), tabsHtml('plan', {}), glanceHtml(facts), dayIndexHtml(rows, { variant }), dayCardExtrasHtml(row), mapFallbackSvg(points), tripMapHtml(map, {}), placesListHtml(pins). Icons are listed from the first array or object icons.js exports.
- F11a (js/components/trip-landing.js): right after G2 I need the signature of `assemblePlanPanel` to build the full trip screen on the fixture page.
- F0 steward (js/views/fixtures/stub-view): decide whether the stub should pass small-target (min sizes in stub.css) or integration tasks read the failure names on stub shots. No change needed for the harness either way.
- Orchestrator / owner: (1) take the list fixture with the new select after G1. (2) Four of the six live or upcoming plans in the list have no full row and so no briefing; rows captured with the blueprint 7.2 select can be appended to previews/fixtures/briefings.json and the mock will serve them as they are. (3) Rule on the anonymous public storage photo GETs this tool sends (hard rule 1 against the F13b line that allows them); a recording like F13a's would remove them if you want none. (4) Rule on whether classic controls under 44 px inside a view-mode trip page count as failures. (5) The baseline dashboard check now differs because of F2's rates: decide at G1.
Notes:

STATUS IS PARTIAL for one line: the list fixture with the new select is not taken (the task says it follows after G1). Also still to do by plan: the full trip screen right after G2, the picker images at G3, and a re-run of the view options once the app can render views.

API OF previews/tools/app-fixtures.mjs (pure; `mockResponse` kept its name, second argument is now a world)
- `loadBase(kind, read)`: 'owner' reads through the injected reader, 'sample' never calls it. Returns `{ kind, now, timezone, locale, email, profile, list, listOnlyIds, trips: { upcoming, live, multiCity, ground, homeCity, imported, settled }, briefings }`. `OWNER_FILES` maps the roles to file names.
- `sampleBase()`: the `ready` model fixture's world as database rows (Sam, Lisbon, 11 plans plus a train plan and a home-city plan). Clock 2027-03-10T09:10Z, Europe/Lisbon, en-GB. The owner set runs at 2026-11-19T10:10+08:00, Asia/Singapore, en-SG.
- `buildWorld(base, { states, now })`; `STATES` documents each state. States combine with commas (`--state ground,viewer`).
- `mockResponse({ method, url, headers, body }, world)` returns `{ status, kind, body }` or null. Kinds (also the names for --delay): auth, function, rpc, write, profile, prefs, list, shared-list, trip, briefings, role, jobs, other.
- Also exported: `parseSelect`, `projectRow`, `briefingRow`, `TRIP_BRIEFING_SELECT`, `fromListRow`, `moveTrip`, `afterFirstLoad`, `withProgress`, `withServerPrefs`, `storageSeed`.

DECISIONS WHERE THE BLUEPRINT WAS OPEN (accept or send back)
1. The mock applies the request's `select` (columns, aliased JSON paths, embedded tables, embedded filters such as `stops.date=gte.`) to whole rows, so list, trip, briefings and role answers follow whatever the app asks.
2. `id=in.` answers only ids that are in briefings.json. A plan known from the list fixture only is never served as a whole trip (a select with `*` gets nothing).
3. State meanings I chose: `live` and `two-live` take any other plan that is live at the clock out of the list (the owner list has a second live plan with no full row); `two-live` moves the upcoming fixture plan to day 2; `ground`, `multi-city`, `home-city` and `imported` move their plan to start 7 days after --now so readiness applies; `generating` keeps the first 4 days and reports chunk 1 of size 4, and the tool advances it to chunk 2 after the first poll; `stale` and `offline` are two loads (the app saves its own copies first); offline keeps this origin and fonts already seen, as the service worker does.
4. View selection: the tool seeds `trippy_prefs_v1` as `{ v: 1, values, at, userId, dirty: [] }` (stamped one day before the clock; in `chooser` the view and viewChooserSeen are unstamped) plus the mirrors `trippy-theme`, `trippy-view`, `trippy-motion`. `--view classic` sets `trippy-square-mode=off` and `sessionStorage['chunk-reload']=1`, and aborts requests for `/js/views/**/view.js` and `/assets/view-*.js` (the dev block is proved; the build pattern is by chunk-name convention).
5. On a page with no view root (classic, square mode) overflow-x, clipped-text, banned-glyph, image-box, h1-count and small-target are printed as notes and not counted. On a trip page in view mode the classic cards ARE counted: baseline mode with data-view reports 11 classic controls under 44 px (38 px action buttons and others).
6. small-target passes a small box when the four corners of a 44 px square around its centre still hit it. image-box removes the source for a moment and requires the box to keep its size.
7. The preview switch check boots in another view, changes the mocked `profiles.prefs` envelope, dispatches `online`, and waits for `localStorage['trippy-view']`. The cascade probe is the tool's own injected `.ui-probe`: the stub must read dotted, a real view neither none nor dotted.
8. Additions not in blueprint 9.3: `--base <url>`; comma lists for --view, --viewport, --theme (every combination); `--route fixture:<screen>[/<fixture>][?query]`; `--task briefings` (rebuilds briefings.json; rerun gives the same bytes); refusal to write owner captures under public/, js/ or css/; exit 2 when the page reloads mid-shot.
9. Picker: a 360x780 phone viewport at 2x, cropped to the top 720x900 px (a 360x450 viewport would switch the app to square mode). Only view-not-rendered, page-error, picker-size and supabase-request stop the images; nothing is written unless all six are right.

FIXTURE PAGE (render-fixture.js header lists the parameters)
- `?view=&screen=dashboard|trip|gallery|baseline&fixture=`, plus theme, motion, prefs, chooser=1, and `then=<fixture>&after=<ms>` which patches through F5's `patchRegions`. `window.__fixture.patch(name)` does the same by hand.
- It does a controller's minimum: `mountMenus`, `mountFlaps`, and the `data-fallback` image swap.
- Baseline mode has no nav, so it is not comparable with previews/baseline/*.png. Screenshots with and without the view styles loaded differ by 25 anti-aliased pixels although no computed style differs (0 of 4,664 elements). The exact check is `window.__fixture.styleDigest()`, which the tool prints: plain and attr=0 gave the same digest (36aed5e0).

THINGS THE INTEGRATOR SHOULD KNOW
- `capture-baseline.mjs --check --only dashboard-phone` FAILS in the current tree: a card now shows a converted home total that the baseline does not have (F2's new rates, blueprint 7.4). Expected by the plan, but it changes classic HTML against the baseline.
- capture-baseline.mjs fix (F11x's request): a check that cannot finish now removes its temp folder (proved with a dead server); a check that differs keeps it and prints the path. The baseline was not re-captured. I removed the two temp folders my own check runs left.
- The stub view fails small-target on every shot (unstyled 18 to 28 px controls) and `moved` under late data, so stub shots exit 1 by construction.
- Trips with unresolved photos show 'We couldn't find photos for these places.' for 4 seconds, because functions are answered `{ ok: true, remaining: 0 }`.
- Twice a run gave a transient result (one shifted screenshot, one different digest) while other builders' files were changing; repeats were stable. Shoot acceptance from a gate build.
- shoot-app.mjs is 760 lines and app-fixtures.mjs 556: over the 400 target, under 800, not split because the task owns exactly these files.

HOUSEKEEPING: no git command, no deploy, no migration. /tmp/f13b (which held screenshots of the owner's trips), /tmp/trippy-build-f13b and my two servers (ports 4317, 4318) are gone; the dev server was not touched. /tmp/trippy-baseline-check-xCZVS2 is F0's older leftover, left as it is.

### From: fix F13b (status done)
Requests:
- F10 and F11 (wave 2): have the dashboard and trip controllers render the view named by registry.activeViewId() (not getPrefs().view), so that `shoot-app.mjs --view stub` on `#/` and `#/trip/:id` shows the stub. Today no file outside js/views/registry.js calls the registry, so every `--view` on an app route reports view-not-rendered.
- F0 steward (js/views/fixtures/stub-view): `shoot-app.mjs --fixtures sample --route fixture:dashboard/ready --view stub --viewport phone` reports small-target for 20 controls of the stub view (for example button "Plan a trip" 76x28, button "All 11" 37x28, a "Open today" 83x18). F10 and F11 proofs against the stub will exit 1 on that check until the stub's controls reach 44 by 44 px, or the integrator rules that small-target on the stub is a known exception.
Notes:

The finding was correct and is fixed in F13b files only.

What changed
- `previews/tools/app-fixtures.mjs`: two new exports, `DEV_VIEWS` (frozen `['stub']`) and `DEV_VIEW_KEY` (`'trippy-dev-view'`). `storageSeed(world, { view })` for a dev view now writes `trippy-dev-view = <view>` and nothing else about the view: no `view` in `trippy_prefs_v1` values or stamps, and no `trippy-view` mirror. The app's prefs then hold their default (atlas) underneath, and the store writes the mirror itself at boot. Seeds for departures, concierge, atlas and classic are unchanged and never carry the dev key.
- The key is kept as text in the tool because `js/views/registry.js` cannot be imported under plain Node (it and `js/lib/supabase.js` read `import.meta.env` at module scope). The test pins it instead: `DEV_VIEW_KEY` must equal the registry's export, and a seed booted through the real `createPrefsStore` and `createRegistry` (default loaders and dev views) must answer `activeViewId()` = stub in the ready, chooser and migrated states. If F1 renames the key or the dev view, this test fails.
- `previews/tools/shoot-app.mjs`: the `--view` header documents how the stub is seeded; `VIEWS` is built from `DEV_VIEWS`.

One addition beyond the finding: under `--server preview`, a view-not-rendered failure for the stub now ends with "The stub view is on the dev server only: a production build does not have it". It is a message only (exit code unchanged), added because the corrected seed can never work against a production build.

For F10 and F11 (wave 2)
- `--view stub` on `#/` and `#/trip/:id` passes view-not-rendered once the controller renders `registry.activeViewId()`. The stub is active only through `trippy-dev-view`; `getPrefs().view` stays a real view id (atlas by default) while the stub shows.
- `setActiveView(<real view>)` removes the dev key (F1's behaviour), so a shot that clicks a view in the picker leaves the stub.
- `--prefs '{"view":"departures"}'` together with `--view stub` gives the stub on top of a stored departures pref.

Other observations
- The stub view itself fails small-target on the fixture page (see requests); this is separate from the finding.
- shoot-app.mjs is now 763 lines (limit 800) and app-fixtures.mjs 567.
- No owner data was copied anywhere; the scratch probe used the sample account and was deleted from /tmp. Nothing was built into dist/, and no git command was run.

### From: F0 steward (status partial)
Requests:
- Orchestrator: the request list in my task text was cut off mid-sentence in F5's request to F10 ('the classic error listener in dashbo'). If F5 or F13b addressed anything to F0, the contract, the fixtures, the stub view or a rule test after that point, send it again.
- Orchestrator: accept or send back my handling of the s-vancouver fixture row. I rewrote it as an open 'None booked' stay instead of setting tickKey null, because null would break F5's test 'leaves an open row unticked and writable' in js/views/shared/readiness-list.test.js.
- Orchestrator: rule on the fixture weather conditions ('Mostly sunny', 'Partly cloudy', 'Mostly clear', 'Light rain'), which weatherLabel() in js/lib/weather.js can never return. On your word I will change them to label-table values (Sunny, Pt. Cloudy, Clear, Rain and so on).
- F5 (js/views/shared/readiness-list.test.js), optional: add a prepCardHtml case for a part-booked row using TRIP_FIXTURES.imported.readiness, whose stay row is '1 of 3 stays booked' with tickKey null: no checkbox, and a jump button to the stay card. The code already does this. If a part-booked row is wanted back on the dashboard fixture s-vancouver, first point the 'open row unticked and writable' test at another open row, then tell the F0 steward.
- F3 (js/lib/readiness.js): ruling on your either/or: keep tickKey null on part-booked travel and stay rows. The contract comment now says so. No change needed on your side.
- F4 (js/lib/dashboard-model.js, trip-overview-model.js): the fixtures now follow the real readiness rule. Part-booked rows have tickKey null, stay actionLabel is 'See stays' or 'Compare stays', and a legacy cover credit's full text is 'Photo: Wikimedia Commons'. The fixture weather conditions are still not label-table values; do not copy them into expectations.
Notes:

Status is partial for one reason: the request list I was given is truncated (see the second doneWhen line). Everything I could read is handled, and all required tests are green.

CHANGED

1. js/views/boundaries.test.js (F1's request, ruling R4): the three stale PENDING entries are gone. Nothing else in the file changed.

2. js/views/contract.js (F3's request; comments only, no field added, renamed or retyped; 425 lines):
- ReadinessItem.tickKey: null "when the row has no such checkbox: entry, and a part-booked travel or stay row ('1 of 2 legs booked', '1 of 3 stays booked'), which a tick cannot settle".
- ReadinessItem.actionLabel examples now include "See stays" and "Add passport".
- Ruling on F3's either/or: F3 keeps tickKey null. Blueprint 7.3 decides a part-booked row (row 4) before the tick (row 6), so a checkbox there would do nothing. F5's prepRowHtml already draws no box for any row without a tick key.

3. Fixtures (js/views/fixtures/parts.js, dashboard-models.js, trip-models.js), made to match what js/lib/readiness.js and js/lib/cover-model.js return. I probed the real modules with invented inputs.
- legacyCover().credit.full is now 'Photo: Wikimedia Commons' (chip stays 'Wikimedia Commons'). This flows into every legacy card cover, the hops and the credits lists.
- Stay rows default to actionLabel 'See stays'. The five open rows with options to choose from carry 'Compare stays' through a new export COMPARE. The done stay rows used to say 'Compare stays', which the rule never gives.
- New exports from parts.js, additive: COMPARE = { actionLabel: 'Compare stays' } and PART_BOOKED = { tickKey: null }.
- TRIP_FIXTURES.imported: the '1 of 3 stays booked' row now has tickKey null. This is the fixture a Prep card is drawn from.

4. js/views/fixtures/models.test.js: 3 new tests, written first and seen failing. They check that a readiness row has tickKey null exactly when it is an entry row or a part-booked row; that 'Compare stays' appears only on open stay rows; and that legacy covers carry the real credit text.

5. Removed /tmp/trippy-baseline-check-xCZVS2 with rmdir. It was empty and was F0's own leftover from the wave 0 baseline check that hung (HANDOFFS, F0 notes). This answers F2's "whoever made it". My scratch folder /tmp/f0-steward is also gone; it held two probe scripts with invented inputs only.

ONE DECISION TO ACCEPT OR SEND BACK

F3 asked for tickKey null on both part-booked fixture rows. On the dashboard row (s-vancouver, '1 of 2 stays booked') that would break F5's test: js/views/shared/readiness-list.test.js, 'leaves an open row unticked and writable', reads that exact row and expects a checkbox with data-tick-key 'accommodation'. So I did not set it to null. Instead I rewrote the row as an ordinary open stay, which the real rule does produce with a tick key: status 'None booked', detail 'Options to compare in Vancouver and Tofino.', action 'Compare stays', tickKey 'accommodation'. F5's test stays green and now tests a row that really is writable.

The cost: the dashboard fixtures no longer hold a part-booked row; the trip fixture 'imported' does. If you want one back on the dashboard, F5 must first point that test at another open row (the Marrakech stay row would do), then tell me.

DECLINED OR NO ACTION
- F3, "summariseEntry returns { reason: 'failed' } rather than null": nothing to change. No F0 file refers to it; it only replaces a guess in F0's wave 0 notes.
- All requests addressed to F13b, F9, F11/F11a, F8, F6, F12, F4, F5, F10, FX, F2, F1, the integrator or the orchestrator: ignored as instructed. None needs a contract, fixture, stub view or rule-test change as written.

OBSERVATIONS, NOT ACTED ON (nobody asked; say if you want them fixed)
- Weather conditions: the fixtures use 'Mostly sunny', 'Partly cloudy', 'Mostly clear' and 'Light rain'. The real weatherLabel() in js/lib/weather.js can only return Sunny, Clear, Pt. Cloudy, Pt. Sunny, Cloudy, Overcast, Rain, Showers, Storm, Snow, Fog, Windy or ''. The shapes conform, but views and picker images would show labels the app never prints. The contract's example "Mostly clear" is the blueprint's own text. About 12 fixture strings and one comment would change.
- Trip fixtures use the card form of a legacy cover (500 px src with a 500/960/1280 srcset). The real heroCoverModel() offers 1280 px only, with an empty srcset. The shape conforms.
- Some invented readiness detail sentences are not word for word what the rule builds (for example 'Lisbon to Vancouver with one stop, booked both ways.' against the rule's 'TP1 out and TP2 back.'). Detail is free text, so I left them.
- Checked with the real modules and conforming to shape.js: DEFAULT_PREFS, typicalWeather(), costEstimate(), readiness(), listCover(), heroCoverModel().

API NOTES FOR LATER BUILDERS
- A ReadinessItem with tickKey null is either the entry row or a part-booked travel or stay row. Draw no checkbox for it. TRIP_FIXTURES.imported.readiness is the fixture with such a row; F5 may want a prepCardHtml test on it.
- Stay actionLabel is 'See stays', or 'Compare stays' when an open group has more than one option. Entry can be 'Add passport'.
- CoverModel.credit.full for a legacy Wikimedia cover is 'Photo: Wikimedia Commons'.

### From: gate fix F13b r1 (status done)
Requests:
- F5: shoot-app reports small-target on fixture:gallery for `.ui-credit` chips (104x18 and 38x18 px at phone width) and for the links of the credits list (for example 148x18 px). Please confirm whether these are meant to reach a 44 px hit area by themselves (a padded pseudo-element counts) or only inside a view skin; until then the gallery shot exits 1 on that check.
Notes:

THE FINDING: correct, and fixed in /home/dmgadmin/travel/dev/previews/tools/render-fixture.js only (339 lines). Nothing changed in F5's photo-frame.js.

WHAT CHANGED (internal to the page module, no export involved):
- New `behaviours()`: loads the photo-frame, menu and flap modules and returns `{ frame, menu, flap }`. The dashboard and trip screens await it BEFORE they write their markup; the gallery already had the modules loaded before its markup.
- `mountShared(root, ctx, { frame, menu, flap })` is now synchronous (it no longer awaits imports) and is called in the same task that wrote the markup, so no image can fail before the listener exists. Order: `frame.mountPhotoFrames(root)`, `menu.mountMenus(root)`, `flap.mountFlaps(root, { animate })`, each cleanup pushed; then the page's own capture listener for `img[data-fallback]`, kept unchanged.
- Why the page's own listener stays: the placeholder views (departures, concierge, atlas) emit their own `<img data-fallback>` that is not a `.ui-frame-img`, which mountPhotoFrames ignores. For a frame image mountPhotoFrames runs first and consumes data-fallback, so the page listener is then a no-op.

OBSERVATIONS OUTSIDE THE FINDING (nothing changed for them):
- shoot-app still exits 1 on fixture:gallery in all four shots for small-target: 12 targets under 44 by 44 px, namely the bare `link('#/', 'Trips')` and `button('Plan a trip')` samples of html.js, the `.ui-credit` chips and the links of the credits list. They are F5 builders shown without a skin; whether that counts against F5 or the gallery should exempt bare builders is the integrator's call.
- The frozen stub view's dashboard does not use photo frames: it emits `img.stub-cover`. On dashboard fixture twoLive its v2 cover address (photos.example.test) fails and stays a failed image with an empty alt (2 per page). mountPhotoFrames does not touch it. I did not judge it visually. Owner: F0 steward.

DISCLOSURE: one smoke load of `render-fixture.html?screen=baseline` was made in plain headless Chrome, outside shoot-app's replay. The captured page references public images on their hosts, including public storage objects of the Supabase project, so Chrome will have fetched the few that were in view (anonymous image GETs only; no auth, rest or functions request; nothing written). That is the kind of read the task allows the tool, but it did not go through the tool. Not repeated.

HOUSEKEEPING: temporary scripts, shots (including three owner-data screenshots used for the classic comparison), the build in /tmp/trippy-build-f13b and its preview server on port 4317 are all removed; no f13b file is left in /tmp. The dev server on 5287 was not touched and answers 200. Nothing was built into dist/, nothing written to public/, no git command run.

### From: gate fix F3 r2 (status done)
Requests:
- Orchestrator (blueprint docs/redesign/ARCHITECTURE.md, section 7.3): lines 1785, 1805 and 1807 quote values equal to the owner's rows (the two flight numbers, the hotel and its district, the three cities of the multi-city plan). docs/ is outside R9's list, but any builder who copies those example lines into js/ or a test (F5 readiness-list tests, F6 and F7 views, the F0 fixtures) will repeat this defect. Replace them with invented examples, for instance the ones now in js/lib/readiness.test.js: 'Suggested TG412 out and TG415 back, about 1h 35m each way.' and '3 options to compare. Riad Dar Zitoun in Medina is the recommended pick.'
- Orchestrator / gate G1 integrator: decide whether the catalogue city labels in js/lib/cover-model.test.js (line 70 'Oslo' and 'Bergen', line 15 'Kyoto') and the Hong Kong and Norway sample coordinates and titles in js/lib/geo.test.js (lines 137 to 139, 165 to 172) count as generic. I left both files untouched because the gate ruled them clean; if not generic, send them back to F3.
Notes:

FINDING: correct, fixed inside js/lib/readiness.test.js. No source module changed, no export changed, no API change.

WHERE THE VALUES CAME FROM: they were not read from previews/fixtures. They are the example detail lines of blueprint 7.3, which the first pass copied to match the "exact text": docs/redesign/ARCHITECTURE.md line 1785 ("Suggested SQ892 out and SQ895 back"), line 1805 ("The Putman in Sheung Wan is the recommended pick"), line 1807 ("a Helsinki, Tampere and Rovaniemi plan"). The blueprint still holds them (see requestsToOtherOwners).

WHAT CHANGED (my own cross-check of every string literal in the file against every string in previews/fixtures found more than the finding listed, all fixed):
- Listed in the finding: the flight leg (route, airline, both flight numbers, both durations), the coach routes (also the two 'Singapore to Genting' legs), the first stay option with its area and city.
- Not listed, same class: the three cities of the multi-city plan (Helsinki, Tampere, Rovaniemi), Sapporo as the city of the imported stays, Oslo and Bergen, Kuala Lumpur and Malacca, Sydney (now Perth), Malaysia as the companion passport (now PH, Philippines), the taxi operator 'Grab', and four dates that equalled days of captured plans (2027-03-02, 03-04, 03-06 and 2027-01-18).
- New sample account, as the model fixtures use: at home in Lisbon (device zone Europe/Lisbon), flights LIS > RAK on invented 'Tagus Air' TG412 and TG415 at 1h 35m, coach 'Sul Express' Lisbon to Seville at 6h 30m, stays 'Riad Dar Zitoun' in Medina, 'Hotel Gueliz Garden', 'Kasbah Palm Lodge', imported stays 'Riad Laksour', 'Ourika Lodge', 'Airport Inn', three cities Vienna, Bratislava, Budapest, reservations 'Hammam session', 'Ourika valley day trip', 'Balloon flight at sunrise'.
- Every date moved 13 weeks later (NOW is 2027-04-11T11:00:00Z, noon in Lisbon), so weekdays are unchanged and none of the file's dates occurs anywhere in previews/fixtures. I checked each invented value against the folder before using it.
- Entry rows: visited countries JP and TH became MA and EG. The Singapore passport going to Australia stays, because blueprint 9.1 and TASKS.md line 257 name that case.

WHAT STILL MATCHES A FIXTURE STRING IN readiness.test.js, exact and case-insensitive, after the fix:
- 'Singapore', 'SG', 'sg', 'AU', 'au': the blueprint's named case only.
- App vocabulary: bus, taxi, train, ferry, travel, transport, accommodation, Booked, hotel, none, generated; the badges Recommended, Best Value, Best Location, Pre-booked; the group names 'Must Book Ahead' and 'Good to Book'.
- 'India' (a passport name) occurs only as part of longer text in the folder.

OTHER F3 FILES: NOT CHANGED. The gate ruled them clean; my cross-check agrees on string values but found these, for the orchestrator to decide:
- js/lib/cover-model.test.js line 70 labels two destinations 'Oslo' and 'Bergen', line 15 'Kyoto'. All three are catalogue cities that also appear as values in the fixtures.
- js/lib/geo.test.js lines 137 to 139 and 165 to 172 use Hong Kong and Oslo, Bergen, Tromso city-centre coordinates, the titles 'Central' and 'Kowloon', and a comment naming Hong Kong. No string equals a fixture value.
- js/lib/trip-status.test.js uses the zones Asia/Singapore, Asia/Tokyo, Europe/Oslo, Europe/Helsinki and dates around the fixed now 2026-11-20. One captured plan happens to start on 2026-12-01; none has the test's start and end pair.
- js/lib/money.test.js: currency codes only.
Swapping the labels in cover-model.test.js and geo.test.js is a few lines if wanted. Moving the geo anchors means recomputing the distance cases.

OWNER TEST TABLE (readiness.owner.test.js, now 2026-11-20T04:00:00Z, device zone Asia/Singapore, no ticks; areas are the rule read as if before departure; for a past plan nothing is drawn today, for the live plan the same list collapsed):
| file | phase | headline | travel | stay | entry | reservations |
| trip-hk.json | upcoming | 1 of 4 ready | todo, Not booked yet | todo, None booked | done, Nothing to file | todo, 2 to book |
| trip-live-oslo.json | live | 1 of 4 ready | todo, Not booked yet | todo, None booked | done, Nothing to file | todo, 7 to book |
| trip-multicity-helsinki.json | past | 1 of 4 ready | todo, Not booked yet | todo, None booked | done, Nothing to file | todo, 8 to book |
| trip-ground-genting.json | past | 1 of 4 ready | todo, Not arranged yet (Transport) | todo, None booked | done, Nothing to file | todo, 7 to book |
| trip-homecity-singapore.json | past | 0 of 1 ready | left out | left out | left out | todo, 10 to book |
| trip-imported-hokkaido.json | upcoming | 2 of 4 ready | done, Booked | todo, None booked | done, Nothing to file | todo, 10 to book |
| trip-settled-melbourne.json | past | 2 of 4 ready | done, Sorted | done, Sorted | todo, 2 things to do | todo, 8 to book |
All seven: pending 0, perDevice true.

Hygiene: all checks ran as inline scripts; I wrote nothing to /tmp and copied no fixture content anywhere. No git write command was run.

### Open minor gaps found by the wave 1 checkers (for the standing owners)
- [F2] (major) Done-when 1 is not met for the tree: the planned LAK rate (blueprint 7.4) turns 3 tests red in /home/dmgadmin/travel/dev/js/lib/cost-sum.test.js, which belongs to F11. That file uses LAK as its 'no rate' example (lines 7, 19, 21, 105, 151, 159). Ground rule 3 allows a red test only in the builder's own files. Nothing in F2's files should change; F11 must replace LAK with KHR in those 6 places.
  Evidence: npx vitest run js/lib/cost-sum.test.js -> 3 failed, 25 passed (for example 'has rates for JPY, USD, SGD, EUR and GBP and none for LAK or XYZ', and sumCosts(activities, 'LAK') expected { total: 1000, excluded: 1 } but received { total: 1121000, excluded: 0 }). Fix checked on a scratch copy outside the tree (sed s/LAK/KHR/g, imports made absolute): 28 of 28 pass. grep -c KHR js/data/currencies.js -> 0. The file's mtime is 13:32, so F2 did not touch it.
- [F2] (minor) The classic dashboard no longer equals previews/baseline byte for byte. Cards of the NOK and MNT plans now carry a home-currency figure. This is the planned effect of 7.4, but capture-baseline.mjs --check will exit 1 on the dashboard files until the orchestrator rules on a re-capture (R7).
  Evidence: I did not run the check myself. I diffed the captures of another agent's concurrent --check run (/tmp/trippy-baseline-check-bribKE, since removed) against previews/baseline. dashboard-desktop.html: exactly 3 differing lines, each an empty line replaced by a span with class trip-card-budget-home. dashboard-phone.html differs. trip-phone.html and trip-desktop.html are identical. The fixture has 1 NOK and 1 MNT plan of 22; one of them is drawn twice. js/components/dashboard.js:88-90 draws the span only when canConvert(tripCode) is true.
- [F2] (minor) One new test cannot fail for the behaviour its title names: 'converts 100 units of every entry into every other without falling back to the same number by mistake' in /home/dmgadmin/travel/dev/js/data/currencies.test.js asserts only that the result is an integer that is 0 or more. It would still pass if convert() returned the amount unchanged. The requirement itself is covered by the test before it.
  Evidence: js/data/currencies.test.js:108-116 has only expect(Number.isInteger(out)).toBe(true) and expect(out).toBeGreaterThanOrEqual(0). The preceding test 'has a rate for every entry of CURRENCY_LIST' (lines 103-106) covers canConvert for every entry.
- [F1] (minor) Done-when line 5, second half, is still open: js/views/boundaries.test.js still lists the three F1 pending entries. The three edits themselves are in. Under ruling R4 only the F0 steward may prune the list, so this is a hand-off to F0, not an F1 defect.
  Evidence: `RULES_STRICT=1 npx vitest run js/views/boundaries.test.js`: 61 passed, 1 failed, with exactly these three lines: "js/components/itinerary-chat.js: motionQuery allows 1, the file now has 0", "js/wizard/wizard.js: motionQuery allows 1, the file now has 0", "js/components/square-itinerary.js: smoothScroll allows 1, the file now has 0". The entries are at /home/dmgadmin/travel/dev/js/views/boundaries.test.js lines 108, 109 and 114. The non-strict run passes.
- [F1] (minor) One test cannot fail for the condition it names: "3: resolves at once when the server state is already known" in js/data/prefs-store.account.test.js. The already-settled first read (condition 4a) resolves prefsReady() in the same tick, so the test passes without condition 3. The case it leaves uncovered is server state 'unavailable' followed by adoptUser() for another account, where prefsReady() would wait 300 ms if the condition were lost.
  Evidence: Mutation run on copies in /tmp (the tree was not touched): changing /home/dmgadmin/travel/dev/js/data/prefs-store.js line 294 from `Object.keys(copy.at).length > 0 || !hasSession() || remote !== 'unknown'` to drop `|| remote !== 'unknown'` left all 175 prefs and prefs-store tests green. The other 26 single-line mutations each failed at least one test (tie rule, sticky chooser key, unstamped values sent, 42703, PGRST204, higher v, other user's copy, skipped write, mirrors, 800 ms delay, the other three prefsReady conditions, origin, persist, apply).
- [F1] (minor) In 24-hour mode formatClock converts half of a range whose start has no marker and whose end has minutes. The builder's own rule (leave a range that marks only its end alone) is applied to the hour-only form but not to this one.
  Evidence: Run against /home/dmgadmin/travel/dev/js/lib/locale.js with setDisplayPrefs({ timeFormat: '24h' }): formatClock('11 to 11:30 PM') gives '11 to 23:30' and formatClock('7 - 9:30 PM') gives '7 - 21:30', while '7 to 9 PM' is left as it is (locale.test.js, 'leaves a range that marks only its end as it is'). The guard is only in HOUR_MARKED (locale.js line 107), not in CLOCK_MARKED (line 104). 12-hour mode is not affected.
- [F1] (minor) The PDF day header in Celsius is not byte-for-byte what it was for two kinds of input, although the test title says it is: fractional values are now rounded and an equal low and high print once. This follows blueprint 5.4 (formatTempRange gives one value when both ends match), so it is a planned side effect, but it is a visible change in the export.
  Evidence: git diff /home/dmgadmin/travel/dev/js/lib/pdf/day-page.js: the old code printed `${w.lowC} to ${w.highC}°` raw (so '12.4 to 18.6°' and '18 to 18°'); dayWeatherSuffix now goes through formatTempRange (rounds, and prints '18°' for 18 and 18). js/lib/pdf/day-page.test.js line 8 is titled 'in Celsius prints what the PDF printed before prefs existed' and line 26 pins the new single value.
- [F3] (minor) The Done-when line about the captured plans is still open: the expected values in /home/dmgadmin/travel/dev/js/lib/readiness.owner.test.js were written without a person looking at them. The code side is done, and my own cross-check agrees with all seven rows, so what remains is the owner's or orchestrator's acceptance; F3 has nothing more to build.
  Evidence: `npx vitest run js/lib/readiness.owner.test.js --reporter=verbose`: 7 passed, one per trip-*.json. I derived the inputs separately from previews/fixtures (counts and flags only) and they match the pinned table. Phases at 2026-11-20T04:00Z: hk upcoming, oslo live, hokkaido upcoming, the other four past. Flight legs booked: hk 0 of 2, oslo 0 of 2, helsinki 0 of 2, hokkaido 2 of 2, melbourne 0 of 2 with both settled flags true. Genting has 2 bus legs under transport, none booked. Stays booked: 0 in every plan; hokkaido has 6 dated stays, helsinki 9 options in 3 cities. Singapore is a single-city plan in the profile's home city with no legs. Items in the 'must' groups: 2, 7, 8, 7, 10, 10, 8, equal to the pinned 'N to book'. Entry: public/data/visa/SG.json gives vf for HK, NO, FI, JP, MY and eta for AU, and entry-steps.json marks both au-eta and the incoming passenger card as required, which 
- [F3] (minor) /home/dmgadmin/travel/dev/js/lib/readiness.test.js holds values that equal fields of the owner's captured Hong Kong plan, while its header says 'Everything here is invented'. Ruling R9 allows a test file derived values only. They came through the blueprint's own example sentences, not from reading the fixture, and no trip date is among them. The blueprint is due to be committed with the same strings, so the added exposure is small; either F3 swaps them for invented values (only the status texts must be exact) or the orchestrator rules that blueprint examples are acceptable.
  Evidence: readiness.test.js:24-25: the default flight legs (route 'SIN > HKG', 'Singapore Airlines', 'SQ892', 'SQ895', '4h 00m') equal extras.flights of previews/fixtures/trip-hk.json field for field, except the price. readiness.test.js:129: the first stay option ('The Putman', area 'Sheung Wan', badge Recommended) equals that plan's recommended stay; the other two options and the checklist labels do not occur in the fixtures. readiness.test.js:26-27: the two coach route strings equal the routes in trip-ground-genting.json. Source of the strings: docs/redesign/ARCHITECTURE.md:1785 and :1805. `grep -rl 'Putman\|SQ892'` over js, css and public finds only js/lib/readiness.test.js. The plan's start and end dates are not in any F3 file.
- [F3] (minor) Three inputs go beyond the blueprint signatures and fail silently or loudly if a caller follows the blueprint: summariseEntry needs a fourth argument homeFlag, readiness() requires `now`, and costEstimate's `home` must be { code, symbol }. I could not see the end of the builder's notes, so I do not know whether this was handed to F4, F10 and F11; it should be in HANDOFFS.
  Evidence: readiness.js:218 `summariseEntry(plan, entryDone, tripId, homeFlag = '')`; blueprint 1.1 lists three arguments. Probe with a home-country plan ({ passports: ['SG'], countries: [] }): the three-argument call gives an entry row [done, 'Nothing to file'], so the area counts as done; with 'sg' as the fourth argument the area is left out, as table row 5 requires. readiness.js:358: readiness() throws TypeError when input.now is missing, also for a past plan; blueprint 7.3's input list does not name now, deviceZone, days or countryName. money.js:77: a home currency passed as the string 'SGD' gives home: null with no error.
- [F3] (minor) Four small departures from the 7.3 tables and the ReadinessItem typedef, each pinned by a test, so later tasks will see them as fact: a 'Both stays booked' status, a 'See stays' action label, a null tickKey on part-booked rows, and travel row 6 reading only the tick of its own kind. None changes a state or a count for the owner's plans.
  Evidence: readiness.js:184: two fully booked stay groups read 'Both stays booked'; the table gives 'Booked' or 'All 3 stays booked' (readiness.test.js:171). readiness.js:17 and :182: the stay action is 'See stays' unless an open group has alternatives; the contract lists only 'Compare stays' (readiness.test.js:161, :201). readiness.js:124 and :189: tickKey is null on '1 of 2 legs booked' and '1 of 3 stays booked'; js/views/contract.js:89 says null only where the area has no checkbox (entry). js/views/shared/readiness-list.js:107 already draws no checkbox for a null key. readiness.js:126: a flights plan ignores a `transport` tick and the reverse (readiness.test.js:80-81); the table row says '`flights` or `transport` ticked'. This matches what the classic Prep card writes (trip-detail.js:1392-1396).
- [F5] (minor) patchRegions skips a region wrongly after a full re-render into a reused root. The 'last applied markup' cache is keyed by the root element, so when a controller replaces the root's content (blueprint 4.1 step 4: 'replace the root's content') and late data then restores the markup that was applied before the re-render, the region is reported as skipped and the screen keeps the older content. The only mitigation is rememberRegions(root) after every full render, but its doc comment calls it optional and 'right after the first render'. Reach in production is narrow (for example ready, load error, ready on the same .dv-root), and it heals on the next real change. Suggested fix for the F5 owner before F10 and F11a build on it: key the cache by region element, or compare against the live DOM when the remembered markup is not what is on screen; otherwise state in the API note that rememberRegions is required after every full render.
  Evidence: node /tmp/f5-verify/stale.mjs (Chrome, modules from the dev server): render 'Checking', patch to 'Nothing to file' (patched ["next"]), root.innerHTML re-render with 'Checking', patch to 'Nothing to file' again returns {"patched":[],"skipped":["next","trips"]} and the DOM still reads 'Entry requirements: Checking'. Same sequence with rememberRegions(root) after the re-render patches correctly. Code: /home/dmgadmin/travel/dev/js/views/shared/patch.js:76 (applied = WeakMap keyed by root), :275-276 (before = known.get(name) ?? el.outerHTML), :249-250 (doc: 'Optional: call it right after the first render').
- [F5] (minor) A deferred patch can be applied stale. While a region holds an open dialog, patch B is deferred; if a later patch brings the markup back to what is already applied, the region is 'skipped' but the waiting job for B is not dropped, so B is applied when the dialog closes and the region shows content the latest model no longer wants (until the next patch).
  Evidence: node /tmp/f5-verify/patch.mjs: 'FAIL patch: staleDeferredDropped [shows "More D" after revert; second result {"patched":[],"deferred":[],"skipped":["lead","next","trips","bar-actions"],"unmatched":[]}]'. Code: /home/dmgadmin/travel/dev/js/views/shared/patch.js:284-291 (the skipped branch never clears waiting for that region), :301-306.
- [F5] (minor) coverFrameHtml and tileFrameHtml interpolate an undocumented opts.size raw into width and height (ground rule 5: every interpolated value is escaped). thumbHtml validates its size; the cover and tile builders pass it through unvalidated. It is a caller option, not model data, so reach is low.
  Evidence: node /tmp/f5-verify/adv.mjs with size = '"><img src=x onerror=alert(1)>': 'RAW coverFrameHtml opts.size hostile', 'RAW tileFrameHtml opts.size hostile' (every other hostile input across all builders came out escaped). Code: /home/dmgadmin/travel/dev/js/views/shared/photo-frame.js:56 (size destructured from opts), :60, :71 (width="${width}" height="${height}").
- [F5] (minor) Links emitted by credits.js carry no data-focus-key (blueprint 3.5 rule 4: the shared builders put data-focus-key on every control they emit; task 'Tests first': data-key and data-focus-key on what the builders emit). If a view places the credits list inside a region, a focused credit link loses focus on a patch. Every other builder is clean.
  Evidence: node /tmp/f5-verify/keys.mjs: 'MISSING creditsListHtml: 13 controls, 12 without data-focus-key', 'MISSING tripFootHtml: 7 controls, 6 without data-focus-key'; all 15 other builder samples ok. Code: /home/dmgadmin/travel/dev/js/views/shared/credits.js:5 and :28 (link(href, label) called without focusKey).
- [F5] (minor) The inline links in the foot lines (Wikimedia Commons, Openverse, Pexels, OpenStreetMap) are 14 to 16 px tall, against the literal Done-when 'every interactive part is at least 44 by 44 px'. They are links inside a sentence (the usual target-size exception, and the classic footer does the same); every other control measured 44 px or more, including the credit chip through its ::before target.
  Evidence: node /tmp/f5-verify/gallery.mjs, all four runs (dark and light, 390 and 1280): 'a "Wikimedia Commons" 111x14 | a "Openverse" 55x14 | a "Pexels" 31x14 | a "OpenStreetMap" 82x14 in credits'. Code: /home/dmgadmin/travel/dev/css/views/shared/common.css:462-464 (.ui-credits-list a has min-height: var(--ui-target); .ui-foot-line a does not).
- [F5] (minor) The status text for a pick that could not be applied differs from the blueprint wording. Blueprint 5.5 has the picker say 'That view could not load. You are still on Atlas.'; the component says 'That view could not load, so nothing changed.' and does not name the view that is still on.
  Evidence: /home/dmgadmin/travel/dev/js/views/shared/view-picker.js:167 versus /home/dmgadmin/travel/dev/docs/redesign/ARCHITECTURE.md:1497-1498. Seen in Chrome in /tmp/f5-verify/misc.mjs: status 'That view could not load, so nothing changed.'
- [F13b] (major) `--view stub` on app routes seeds the wrong storage key, so the app will never render the stub view. F1's registry (written in this wave) picks the stub only from localStorage `trippy-dev-view`. The tool's `storageSeed` writes `view: 'stub'` into `trippy_prefs_v1` and `trippy-view = 'stub'` instead. Wave 2's F10 and F11 must be proven against the stub (ground rule 9) with exactly this option. The builder's report says nothing needs changing in its files for this. Fix: seed `trippy-dev-view` for dev views in `storageSeed`, keep 'stub' out of the prefs values, and add a test. No existing test covers the stub seed.
  Evidence: previews/tools/app-fixtures.mjs:437 (`values = { ...(classic ? {} : { view }), ...}`) and :447 (`{ 'trippy-view': view }`). js/views/registry.js:34 (`DEV_VIEW_KEY = 'trippy-dev-view'`) and :124-131, where `activeViewId()` returns a dev view only from that key and otherwise `VIEW_IDS.includes(id) ? id : DEFAULT_VIEW`. `grep -rn trippy-dev-view previews/` gives no hit. Scratch vitest probe (outside the repo, since removed) feeding `storageSeed(world, { view })` into `createRegistry`: "--view stub: seeded keys trippy-theme, trippy_prefs_v1, trippy-view, trippy_user_prefs; has trippy-dev-view: false; activeViewId() = atlas"; control "--view departures: ... activeViewId() = departures".
- [F13b] (minor) Done-when line 4 is not fully met, as the builder reported: the list fixture taken with the new select does not exist. The mock stands in by applying the request's select to whole rows, so 16 of the 22 list plans answer null for the new fields. Only 2 of the 6 live or upcoming plans at the default clock have a briefing row (risk 14 partly open). This needs a read-only capture by the orchestrator or owner; the builder may not make it.
  Evidence: Node script against the mock with the app's current TRIP_LIST_SELECT (js/data/trip-repository.js:264-283), counts only: timezone non-null on 6 of 22 rows, ws_duration 6 of 22, cover_credit 5 of 22, ws_imported 0 of 22, cover_none 0 of 22, cost_currency non-null on 6 rows; "live or upcoming plans at the default clock: 6; with a briefing row: 2". previews/fixtures/trips-list.json is dated 10:36 and its row keys are the old select plus user_id. The builder's claim that every old-select field of all 22 rows is answered unchanged holds (only the unrequested user_id differs).
- [F13b] (minor) Latent false failure: `--view classic --route '#/settings'` will report view-not-rendered once the Settings page exists, because the classic check treats the Settings root (`.st-page[data-view="settings"]`, blueprint line 1512) as a view root. Not reachable in the app today (the route shows not-found, exit 2).
  Evidence: previews/tools/shoot-app.mjs:621 `if (shot.view === 'classic' && facts.view) fail('view-not-rendered', ...)`. Crafted page with `<div class="st-page" data-view="settings">`, one h1 and a 44 px button, shot with `--view classic`: "FAIL view-not-rendered: asked for classic, the page has the settings view", exit 1.
- [F13b] (minor) One test cannot fail for half of what it documents. The `live` state says any other plan that is live at --now leaves the list, but the sample account has only one live plan, and the owner block only checks that the plan in focus answers by id.
  Evidence: Mutation in a scratch copy: `live` changed to return `focusOn(...)` without `onlyLive(...)`. Result with the owner rows linked in: 51 of 52 pass, and the one failure is a scratch-tree artefact (the `--out public/img/views` guard resolves against the cwd, and it also fails on the unmutated copy). Test: 'live: exactly one live plan, and it is the one in focus' in previews/tools/app-fixtures.test.mjs. Ten other mutations were each caught by a named test: id=eq, id=in, prefs error, shared role, sample reading the reader, embedded date filter, picker refusing owner, list own-only, input mutation, error state.
- [F13b] (minor) Deviation from blueprint 9.3 for the orchestrator to accept or reject: on a page with no view root (classic, square mode) six failure conditions are printed as 'not counted' and do not change the exit code (overflow-x, clipped-text, banned-glyph, image-box, h1-count, small-target). The blueprint says the tool exits non-zero on them after each shot. It is documented in the script header.
  Evidence: previews/tools/shoot-app.mjs:89 `UNCOUNTED_ON_CLASSIC` and :653-657. Run `--route '#/' --view classic --viewport desktop`: "not counted (no view root on this page): small-target: 6 smaller than 44 by 44 px ...", then "checks passed", exit 0.

## Rulings after wave 2 (gate G2 closed on 2026-11-20)

R22. Gate G2 is closed: 3,226 tests pass, the build passes and carries three view chunks (`assets/view-*.js`)
     with one stylesheet each plus the shared sheet, and `capture-baseline.mjs --check` exits 0 (the tool forces
     the classic layout; the four phone and desktop trip files were re-recorded with the planned roving
     `tabindex` on the tabs; square mode binds no tab keys and equals the first recording). Any difference from
     now on is a defect.
R23. Links inside a sentence (the foot line's credit links, the OpenStreetMap attribution) are exempt from the
     44 px target check, as WCAG 2.5.8 allows for inline links. F13b applies this in the harness; F5 does not
     rebuild the foot line.
R24. On a view-mode trip page the harness does not count small-target, clipped-text or banned-glyph inside the
     classic section cards, the classic day cards and the classic tab panels (Spending, Prep, Discover): that
     is classic chrome and stored plan text. Everything in the landing, the top bar and the tabs counts
     (`tv-` and `ui-` elements). A classic hero or classic action row that is still visible on a view-mode page
     is an F11 defect, not an exemption.
R25. `previews/tools/shoot-app.mjs` is at its size limit: F13b moves the in-page check functions into their own
     file under `previews/tools/` before adding anything.
R26. `js/main.js`: the preload becomes `if (hasLocalSession() && !isSquareMode()) preloadActiveView();` (F9), so
     a square phone does not download a view it never draws.
R27. The Hong Kong plan's cost reads "about S$1,099 per person" at the app's rate table; that is accepted in
     place of the S$1,090 in TASKS. F4's model table for the seven owner fixtures was read by the orchestrator
     and accepted as pinned.
R28. The entry check: a controller passes `null` only while the check is running ("Checking"), and
     `{ reason: 'failed' }` when it failed or timed out ("Could not check"). This corrects blueprint 4.1 step 6.
     `sections.past` is ordered by start month, then the later end, as the F0 rule test requires.
R29. Map options: a view sets them as attributes on its map slot and F11b passes them on to `tripMapHtml`:
     `data-map-full="off"` (no full-map button in the slot), `data-map-caption="<element id>"` (the view's own
     caption element). No attribute means the default. F11b splits `js/components/trip-landing.js` (631 lines)
     before adding to it: the pure parts stay, the DOM mounting goes to `js/components/trip-landing-mount.js`
     (F11 owns both).
R30. Weather wording inside a sentence: the label is spelled out and in lower case ("partly cloudy", "partly
     sunny", "sunny"); `Pt. Cloudy` style labels are for chips and table cells only. F6 exports
     `conditionPhrase(label)` from `js/views/shared/day-index.js` and views use it.
R31. The trip bar: a long title may wrap in the bar; the bar's real height is published as `--tv-bar-h` on the
     wrap by the mount code (F6, a ResizeObserver in `stuck.js`), so the pinned tab row and every offset follow
     it and nothing is covered. Views keep bar plus tabs within 112 px on phones by keeping the phone bar to
     one line (Trips, More, and the title only where the view's table says so).
R32. F7: "Open full map" comes before the map stage in the markup, so the tab order follows the visual order.
     The world plate is always drawn with `cssW` equal to the width it is really shown at, so the 44 px hit
     circles hold at every width (F13b's gallery sample and the Atlas view both do this).
R33. `public/sw.js` (F9): cache lookups for precached, hashed assets ignore `Vary`, so `#/settings` opens
     offline on a host that sends `Vary: Origin`. Nothing else in the service worker changes.
R34. Deferred to Q1: exporting `TRIP_LIST_SELECT` (F2), exporting the registry's healing-reload rule (F1), the
     `trip-repository.js` split, unit tests for the remaining DOM helpers of `trip-landing.js`.
R35. Fixed at G2 and waiting for a deploy: in square mode the built app never paged the Spending and Discover
     panels (the bundler dropped `wrapChildrenIntoDeck`). The tree has a static import now.

## Requests and API notes from wave 2 (verbatim from the builders' reports)

### From: F13b pass 1: classic forcing, fixtures (status partial)
Requests:
- F11a (js/components/trip-detail.js): as of 18:51 the classic trip page no longer equals the baseline. All six trip captures (phone, desktop, square, and their second states) differ in lines 6 to 9: the four `.td-tab` buttons carry tabindex ("0" on the active tab, "-1" on the others). It also happens in square mode, where no view is asked. Keep the classic markup byte-equal, or ask the orchestrator for a ruling on re-recording. Check with `node previews/tools/capture-baseline.mjs --check --only trip`.
- F11a and F10: on a forced-classic capture the registry's loadView() answers null without a reload; the fallback path must then produce the classic #app markup byte for byte. The toast is fine (it is outside #app). Any attribute or node added inside #app on fallback will show as a baseline difference.
- F9 (vite.config.js, js/main.js): keep view chunks named /assets/view-<hash>.js in the build. capture-baseline.mjs and shoot-app.mjs --view classic refuse `/assets/view-[\w-]+\.js`. A different chunk whose name also starts with view- (for example one named after view-picker.js) would be refused too; tell F13b if the build produces one.
- F2 (js/data/trip-repository.js), optional: export TRIP_LIST_SELECT. previews/tools/app-fixtures.test.mjs currently reads it from the source text with a regular expression, which breaks if the constant is renamed or reshaped.
- Orchestrator: rule on whether clipped-text inside classic day cards on a view-mode trip page counts (R16 names small-target only), and whether classic controls under 44 px outside the section and day cards count (I count them).
Notes:

The four follow-up items are done. Status is partial for two reasons: the baseline check is red right now because of a change in F11a's file, and three Done-when lines of F13b are scheduled later (full trip screen after G2, picker images at G3, view options on app routes once F9, F10 and F11a land).

COMMANDS FOR BUILDERS
- Classic baseline check: `node previews/tools/capture-baseline.mjs --check` (all 9 files, about 90 s). Narrow it with `--only trip` (six trip files), `--only dashboard` (three) or `--only trip-phone`. Exit 0 equal, 1 different, 2 could not run. On exit 1 the captures stay in the /tmp/trippy-baseline-check-* folder it names: delete that folder after reading, it holds owner data. 'the page reloaded during the capture' means a file changed mid-run: run it again.
- Stub-view shot of the trip page: `node previews/tools/shoot-app.mjs --route '#/trip/:id' --view stub --viewport phone,desktop --theme dark,light --fixtures sample --out /tmp/<task>-shots/`. `:id` opens the plan the state is about (add `--state live`, `ground` and so on); a literal id also works. Without `--fixtures sample` it uses the owner set, and the output folder must then be removed afterwards. Stub shots exit 1 on small-target by the known exception: read the failure names.
- Fixture-page shot: `node previews/tools/shoot-app.mjs --route 'fixture:trip/upcoming' --view stub --viewport phone --fixtures sample --out /tmp/<task>-shots/`. Other screens: `fixture:dashboard/ready`, `fixture:gallery`, `fixture:baseline?capture=trip-desktop-scrolled` (the last one is owner data).

HOW TO TELL THAT CLASSIC WAS FORCED (capture-baseline.mjs)
- Every finished run prints one line starting with `classic forced on all N page loads (chunk-reload pre-set, no view root found). View modules refused:` followed by the refused paths with counts, or `none, the app did not ask for one`. `--verbose` prints `refused view module <path>` as each happens.
- If a capture still holds `#app .dv-root[data-view]` or `#app .td-wrap[data-view]`, the run stops with exit 2 and names the view it found. The dashboard and trip waits end early on a view root, so this does not take the 60 s timeout.
- No new option: forcing is always on, there is no switch to turn it off. previews/baseline/README.txt has a paragraph on it.
- The fallback toast is mounted on document.body, outside #app, so it does not change the compared HTML (it can show in the PNGs, which are not compared).
- Also changed: a reload that surfaces as 'Execution context was destroyed' is now reported as the reload message.

WHAT CHANGED ELSEWHERE
- app-fixtures.mjs: `OWNER_FILES.list` is 'trips-list-new-select.json'. `fromListRow` also puts back ws_imported, ws_duration, cover_credit and cover_none, and no longer coerces: a null ws_multi or ws_destinations stays null, so the app's select returns the captured row exactly. `loadBase('owner')` gives list-only rows `user_id` from the profile (the new select has none). `listOnlyIds` is 15 now. The `imported` state no longer adds a plan (the list keeps 22), because the imported plan is in the new list.
- shoot-app.mjs (776 lines): `smallTargets()` returns `{ fails, classic }`. My reading of R16: exempt only when the control is inside `.td-wrap[data-view] .td-day-card` or `.td-section-card` with no tv- or ui- element between card and control. Classic controls outside those cards on a view-mode trip page still fail.
- shoot-app.mjs `--task briefings` now keeps rows captured for plans with no full row; before, it would have dropped the three R19 rows. I did not run it. briefings.json was not touched (it has no final newline; a rebuild would add one and keep the same data).
- app-fixtures.test.mjs reads F2's TRIP_LIST_SELECT from the source text of js/data/trip-repository.js, because the constant is not exported.

FOR THE ORCHESTRATOR TO RULE
- R16 covers small-target only. On the view-mode baseline page, clipped-text still fails for 22 classic photo credit links inside day cards (`a.td-activity-photo-credit`).
- The 11 remaining small-target failures there are classic controls outside the cards (38 px action buttons, hero credit, 'Back to Trips', 'Delete Trip'). If a view-mode page keeps any of them, they count.

HOUSEKEEPING
- No git command, no deploy, nothing built into dist/, baseline not re-recorded.
- For the build proof I served F0's leftover /tmp/trippy-build-f0-f9line read-only with vite preview on port 5391 and stopped it. My `pkill -f` for that server also matched and killed my own shell command once (exit 144); the dev server on 5287 was not affected and answers 200.
- Three kept check folders of mine and my scratch folder were removed from /tmp. Diff excerpts with a few owner values appeared in my own command output only.

### From: F5 pass: checker gaps (status partial)
Requests:
- F13b or orchestrator: rule on small-target for links inside a sentence. 8 remain on fixture:gallery in all four shots (the bare link('#/', 'Trips') sample and the 7 links of PHOTO_SOURCES_HTML and the foot lines). The same 3 or 4 foot links will be on every view-mode trip page, where R16 counts ui- elements. Either shoot-app exempts links whose display is inline with sibling text in the same block, or F5 is told to rebuild the foot line as separate 44 px items, which changes its look.
- F13b (shoot-app.mjs): three phone shots failed to run while other builders' files were changing: 'Target.disposeBrowserContext timed out', 'Execution context was destroyed' and 'Cannot read properties of undefined (reading length)'. The last looks like a tool error on a mid-shot reload; each passed on a rerun.
- F0 steward (stub view): the stub's buttons are raw classless <button> markup, so they still show the browser's light face with light ink in the dark theme. Nothing in F5's files can reach them. Give them class="ui-btn" or style them in stub.css when the stub's controls are sized at G2.
- F0 steward (stub view), observation only: on fixture:dashboard/briefingPending?then=ready the stub moves 19 of 34 elements when the late data arrives. The stub reserves no space; the first patch after a render behaves as it did before this pass.
- F0 steward (contract notes): patch.js adds planPatch, view-picker.js adds pickFailedText, the patch memory is per region element, and common.css adds --ui-credit-face and --ui-credit-radius.
- F10 (dashboard.js, wave 3): a full render into the reused root no longer needs rememberRegions(root) for correctness. Still call it right after each full render, so a region a mount function or the user touched is not patched again for the same markup and a group the user closed stays closed. A deferred patch is dropped when the markup goes back to what is shown.
- F11a (trip-detail.js, trip-landing.js): keep the classic literal in renderTripFooter. PHOTO_SOURCES_HTML is not byte-equal to it (rel="noopener noreferrer", data-focus-key, one line), and the classic page must equal the baseline byte for byte. Use PHOTO_SOURCES_HTML or tripFootHtml in view mode only. This withdraws my wave 1 request (4) for the classic branch.
- F6 and F7 (shared trip and map components): the 762 px page overflow from the day strip at 390 px was caused by my .ui-vh class and is fixed in common.css; nothing to do for sideways scrollers. For a vertical scroller that holds visuallyHidden() text, give the scrolling item position: relative.
- F6 and F7: button() with no cls now emits class="ui-btn"; a call with its own cls is unchanged, and F7's trip-map.js calls all pass cls.
- F12 (Settings): the picker now says 'That view could not load. You are still on <name>.' by itself when onPick rejects. Pass the registry's views to mountViewPicker so the name is right.
- Views of wave 3 (departures, concierge, atlas skins): restyle the credit chip through --ui-credit-face and --ui-credit-radius on .ui-credit, plus color and font as usual. Do not set background, border-radius, padding, right or bottom on .ui-credit: on a linked chip those land on the 44 px box, not on the pill.
- Views of wave 3: a button() call with its own class must style background, border and color itself, or add ui-btn to the class list.
- Wave checkers: the focus ring of a.ui-credit is on its ::before. A script that reads the outline of the focused element must read getComputedStyle(el, '::before') for this one control.
Notes:

STATUS: partial for one reason only. The literal 44 px line is not met for links inside a sentence, and that needs a ruling (see doneWhen and the first request). All eight listed items are done.

DECISIONS TO ACCEPT OR SEND BACK
1. Item 7 changes markup, not CSS. A bare `<button>` has no class, and css-rules.test.js forbids a shared rule on a bare element, so no 0,1,0 class rule can reach it. `.ui-btn`, `.ui-menu-btn`, `.ui-chip` and `.ui-ready-action` already had a full neutral look, now pinned by a test. The fix is in html.js: `button()` with no class emits `class="ui-btn"`; a call with its own `cls` is unchanged. No current caller is affected except the gallery sample. This cannot fix the stub view or any raw `<button>` markup.
2. Item 5 moves the chip's focus ring. `a.ui-credit` is now the 44 px box, flush in the frame corner, and the pill is drawn by `::before` where the plain chip sits. The ring is on the pill, because around the box the frame would clip two sides of it.
3. Not on the list: `.ui-vh` gets `left: 0`. On the phone gallery F6's day strip produced 762 px of page overflow: absolutely placed hidden text with no positioned ancestor inside a sideways scroller escapes its clip. After the fix the overflow is 0. `top` stays auto, so a vertical scroller still needs `position: relative` on its item.

WHAT CHANGED, BY ITEM
1. patch.js: the "last applied markup" memory is a WeakMap keyed by the region element. A full render into the same root makes new elements, so they start from what is on the page.
2. patch.js: a region that is skipped or patched drops its waiting job. A dialog closed and reopened in the same task keeps the job waiting.
3. photo-frame.js: `coverFrameHtml` and `tileFrameHtml` ignore `opts.size`; width and height come from the ratio. Only `thumbHtml` sets a size, validated to 16 to 512.
4. credits.js: every link carries `data-focus-key`.
5. common.css: the chip as above. Against the plain chip the pill and text positions are equal to 0.05 px, with 0 differing pixels at 390 px and 39 to 40 of about 50,000 at 1280 px (edge smoothing at the frame's rounded corner).
6. view-picker.js: the status reads "That view could not load. You are still on <name>.", or "That view could not load." when no view name is known.
7. html.js, as in decision 1.
8. readiness-list.test.js: a `prepCardHtml` case on `TRIP_FIXTURES.imported.readiness` (no checkbox, one jump button, the other rows keep their boxes, counts equal the list).

API ADDITIONS (no export renamed or removed, no hook removed)
- patch.js: `planPatch(regions)`, pure. Input per region `{ name, applied, live, fresh, busy, waiting }`; output `{ name, action: 'skip'|'patch'|'defer', drop }`. `patchRegions` keeps its signature and result shape.
- patch.js: `rememberRegions(root)` is optional after any full render. Without it the first patch compares with the page as it is, which is correct but re-patches a region the user or a mount function touched.
- view-picker.js: `pickFailedText(name)`. `mountViewPicker` takes the name from the `views` it is given.
- credits.js focus keys: `source-commons`, `source-openverse`, `source-pexels`, `source-osm`. List links are `<key>-<href>`, with `-2`, `-3` when credits share a source page.
- common.css: `--ui-credit-face` and `--ui-credit-radius`, read by the plain chip and by the pill of the linked chip.

SCRATCH: /tmp/f5-fix, 152 KB of scripts and small crops of invented fixture data; no owner data. Running the checker's scripts rewrote its own PNGs in /tmp/f5-verify. No git command, no build into dist/, dev server untouched, no request to the Supabase project (my Chrome scripts refuse every host except localhost, the font hosts, flagcdn and Wikimedia).

### From: F4 models (status partial)
Requests:
- FX (js/lib/journey.js): routeEnds() does not split a flight route on the ASCII arrow "->". routeEnds({ route: 'Lisbon (LIS) -> Madrid (MAD) -> Vienna (VIE)' }) returns from.label 'Lisbon -' (it splits on '>' only and leaves the hyphen). One captured plan stores its routes this way. F4's routeLine() strips stray arrows and hyphens from the labels as a guard; please add '->' to the separators in flightStops() (and splitRoute()) so other callers get clean names.
- F3 (js/lib/trip-status.js): dayOfTrip() falls back to the row whose day_number equals dayNumber even when that row is dated another day. For a plan with fewer rows than calendar days (the captured 9 rows over 10 days), on the day that has no row dayIndex points at the next day's row. F4's models guard with rowOfToday() (live.today is null and no row has isToday), but live.dayIndex is passed through as the contract says. Consider using the fallback only when that row has no date, or rule that controllers must not open that card as today.
- F0 steward (js/views/fixtures/dashboard-models.js, trip-models.js, contract.js): no shape change is needed and DASHBOARD_FIXTURES.filtered is confirmed as it is. Values where the built model differs from the fixtures, to align or to rule on: (1) counts.all and counts.shared include plans that are generating or failed, so a chip count equals what its filter shows; (2) stats.byMonth runs without gaps, with days 0 for empty months; (3) stats.byCountry phase is live, else past once any plan there is past, else upcoming, ordered by firstDate (the fixture uses the most current phase); (4) pins are the home pin, then the most current place first; (5) dashboard credits include the covers of in-progress cards; (6) TRIP_FIXTURES.ground has placeLine '' under a title that is not the city name, where the rule gives 'Porto, Portugal'. Two contract comments worth adding: LiveBriefing.tomorrow.dayNumber is the calendar day, and sections.past is ordered by start month, then by later end.
- F10 (js/components/dashboard-views.js): call buildDashboardModel({ rows, briefings, now, prefs, profile, ticks: { [id]: readTicks(id) }, entries: { [id]: entry }, catalogue: DESTINATIONS, offlineIds: listOfflineTrips(), generation: { [id]: { daysDone, etaMinutes?, slow } }, loadError, stale, cachedAt, countryName: nationalityName }). An entry may be the raw entryPlan() result; the model applies summariseEntry with the ticks. Pass { reason: 'failed' } for the 8 second timeout: null or absent reads as 'checking'. The model already orders the live plans by the lead rule from offlineIds, so leadOrder() need not reorder. Keep the unfiltered model and call applyDashboardFilter(model, { q, filter }) on it. liveUntil for fetchTripBriefings is the latest dates.end in model.sections.live. Rebuild with a fresh now to move the next stop on. generation.error is already the user-facing sentence.
- F11 (js/components/trip-landing.js, part F11b): call buildTripOverviewModel({ trip, now, prefs, profile, ticks: readTicks(trip.id), entry, userId, role, stale, cachedAt, countryName: nationalityName }). model.role and model.actions equal actionAvailability() plus tripActions() today (384 combinations compared), so one of the two copies can go. entry may be the entryPlan() result, 'checking' or { reason }. On a day with no row, live.today is null and no day row has isToday while live.dayIndex can still point at the next row: use the isToday row for the today jump.
- F6 and F7 (shared trip components, maps): glance facts carry jump 'readiness', 'spending', 'accommodation' or ''. map.points[].order counts unplaced stops, so pin numbers can skip. DashboardModel.pins come home first, then most current first: draw them in reverse if the live pin should sit on top.
- Orchestrator or owner: (1) read the captured-trip table in the notes and accept or correct it (one open Done-when line); (2) accept "about S$1,099" for the HK plan or have F2 change the HKD or SGD rate (the other open line); (3) rule on whether the home city should be a second anchor for the 300 km map rule; (4) rule on whether single test dates that fall inside captured plans (the F0 fixture world) are acceptable.
Notes:

STATUS IS PARTIAL for two reasons. (1) The HK cost reads "about S$1,099", not the S$1,090 in the Done-when line. (2) The pinned values for the captured trips still need a person's read. Everything else is built and green.

TEST-FIRST, HONESTLY. The tests for travel-stats, the trip model and both dashboard test files were written and seen failing before their code. Later additions (the "arranged" flag on the route, the arranged stay, the today-row guard, the id-order fix in the filter) were red first too. One exception: trip-overview-model.parts.test.js (routeLine, todayStops, tripDates and the other shared helpers) was written minutes after those helpers, which the model's own first tests already exercised.

API AS BUILT

js/lib/dashboard-model.js
- buildDashboardModel({ rows, briefings, now, deviceZone?, prefs, profile, ticks, entries, catalogue, offlineIds, generation?, loadError?, stale?, cachedAt?, briefingMax?, countryName? }) returns an unfiltered DashboardModel.
  - rows: fetchAllTrips() rows. briefings: fetchTripBriefings() or readSavedBriefings() rows.
  - ticks: { [tripId]: readTicks(id) }.
  - entries: { [tripId]: entry }. An entry is 'checking' (also when absent or null), { reason: 'no-passport' | 'failed' }, an entryPlan() result (the model runs summariseEntry with that plan's ticks.entryDone and profile.home_flag), or a summariseEntry() result. A timeout must be passed as { reason: 'failed' }.
  - offlineIds: listOfflineTrips() as it comes (ids or { id } objects).
  - generation: { [tripId]: { daysDone?, etaMinutes?, slow? } }.
  - profile: the profile summary. catalogue: DESTINATIONS.
  - Throws TypeError without a valid now.
- applyDashboardFilter(model, { q, filter }). Ruling R2 is confirmed: it narrows sections and pastByMonth only; cardsById, live, next, counts, stats, pins, hops and credits are the same objects. The `filtered` fixture needs no change.
  - q matches when every word is in the title, a place name or a country; filter.q is kept as typed.
  - An unknown filter reads as 'all'. expanded is (q !== '' || active !== 'all').
  - It may be called on an already filtered model.
- briefingIds(rows, now, max = 8, deviceZone?): live plans (later start first), then upcoming by start date. Generating, failed, past and undated plans get none.

Decisions where the blueprint was open:
- sections.past is ordered by start month (newest first), then by later end. Month first keeps each month group in one piece, which is what lets pastByMonth equal sections.past in order (the shape rule) with the groups newest first. It differs from plain "latest end first" only when a plan that started in the month before ends after a plan of the later month.
- counts.all and counts.shared count what the filter shows, so plans still being planned are included. The F0 fixtures leave them out.
- Chip labels: All, Now, Upcoming, Past, Shared with me. All five are always present.
- cardsById is built in section order.
- now.partOfDay: morning before 12:00, afternoon before 17:00, else evening, on the device clock.
- Generating card: daysTotal is the date span, else wizard_state.dates.duration, else null. etaMinutes is the controller's value when given, else estimateGenerationMinutes(days left), null when the total is unknown or the plan failed. Failed: error is "Planning stopped after 6 of 9 days." or "Planning stopped."; the technical cause is never shown.
- briefingPending is true exactly for ids in briefingIds that have no briefing. Readiness and weather are null without a briefing.
- LiveBriefing: tomorrow.dayNumber is the calendar day (dayNumber + 1), not the row's day_number. today is null when no row is dated today.
- NextDeparture: lengthText is "12 days, 11 nights" or "1 day"; todo is at most 3.
- credits: every card's cover plus the hop covers, each once.
- In the error state rows are ignored and hops are empty; user and now are still filled.

js/lib/trip-overview-model.js
- buildTripOverviewModel({ trip, now, deviceZone?, prefs, profile, ticks, entry, userId, role, stale?, cachedAt?, countryName? }).
  - ticks is readTicks(trip.id). entry is as above.
  - role is 'editor' | 'viewer' | null for someone else's plan. offline is { savedAt: cachedAt } when stale.
  - Days are sorted by day_number and activities by sortDayActivities inside, so index equals the day card's data-day-index.
- displayTitle(trip): the cities of a multi-city plan, else trips.title, else the place name, else "My trip".
- Also exported and used by the dashboard model: tripPlaces, placeFlags, tripDates, homeCurrencyOf, planCost, entryInput, zonedMinutes, rowOfToday, todayStops, routeLine.

Decisions:
- status is 'empty' when there are no day rows and the plan is neither generating nor failed.
- placeLine is "City, Country" (the city alone when both are the same word) for a single-city plan whose title is not the city name, else ''.
- actions follow the same rule as F11a's actionAvailability, with the same labels and hints.
- glance emits ready, stops, cost, weather, pace, stay, each only when its data exists; never 'length' or 'travellers'.
  - jump is 'readiness', 'spending', 'accommodation' or ''.
  - Ready note: "3 things left", "Checking entry requirements" or "Nothing left to do".
  - Pace words: Relaxed, Easy, Balanced, Active, Packed.
  - Stay: the booked stay's name (or the single entry of a stay marked as arranged in the wizard), else "4-star hotel" (stars for hotels only), "Boutique stay", "Apartment", "Resort", "Hostel", "Traditional stay".
- Day rows:
  - date is '' when the row has none (never derived).
  - photos are the first four activities with a safe stored photo; thumb is the first.
  - firstTime and lastTime are the earliest and latest start.
  - cost has no budget.
  - isToday is true for at most one row.
- map.points[].order is the position in the day counting unplaced stops, so numbers can skip. map.dayCount is the number of day rows.
- brief.interests is every stored interest (a view takes three). firstArea and lastArea are the first and last of extras.towns in stored order.
- areas keeps only towns that belong to a day of the plan, as the Discover tab does.
- credits: the cover plus the stored credit of each photo handed out. A photo with no stored credit has no line.
- Stops (todayStops):
  - A timed stop is ahead until its start has passed.
  - An untimed stop is ahead while it is listed after the last passed timed stop and its part of the day has not ended (morning to 12:00, afternoon to 17:00). It is never nextStop and carries time null.
  - laterToday is the three stops after nextStop. tonight is the last timed stop from 17:00 on that is not nextStop. remainingToday counts nextStop and everything after it.
- RouteLine:
  - 'multi' for a plan with two or more cities: first city to last, "3 cities, via X". Its mode is that of the stored journey, since the mode between the cities is not stored.
  - 'ground' when groundJourney() is not null: "Operator, about 4h". from.note is the outbound terminal.
  - 'flight': "4h 00m, suggested", or the time alone when the leg is booked or the wizard marked travel as arranged; "Suggested, not booked" with no duration.
  - 'home': a single-city plan in the home city with no stored leg, "At home".
  - 'none': the two names.
  - When a route stores only codes, the home city and the destination name stand in beside them.
  - booked is isBookedLeg of the leg shown.
  - times: only a clock time found in leg.depart and leg.arrive, through formatClock; never from tips.

js/lib/travel-stats.js
- travelStats(cards, { homeFlag, homePoint, homeCurrency, now, deviceZone? }); throws without now.
  - byCountry: phase is 'live' if any plan there is live, else 'past' if any is past, else 'upcoming'. For the owner that gives 9 past, 2 live and 2 upcoming, the passport's "11 and 2". Ordered by firstDate; firstDate is '' when no plan there has dates.
  - byMonth runs from the first month to the last without gaps (days 0 where there is no plan), as the preview chart does.
  - extremes cover every counted plan, upcoming ones too.
  - mostPlanned and longest keep the first on a tie. cities are counted by name.
  - Owner values at the fixed now: 123 calendar days; spendHome S$48,652 from the old list select, S$47,800 from the new one, which converts activities priced in another currency; 0 unconverted.
- mapPins(cards, home): home pin first, then one pin per place (name plus country), most current first. A pin's tripIds are most current first. Undated plans read as 'up'. A plan in the home city gets its own pin beside the home pin. Owner: 28 pins.
- shortHops(cards, { home, catalogue, nomad }): note is "Planned Mar 2027" (the latest dated plan naming the place) or "New for you". Owner: 7 hops.
- Date wording: addDays, dayText(iso, withYear) "Sat 21 Nov", monthLabel(key, brief), dateRangeText "27 Apr to 8 May 2027" / "No dates yet". Fixed English, not Intl, so tests do not depend on the machine.

CAPTURED TRIPS, as the model reads them (now 2026-11-19T10:10+08:00, device Asia/Singapore, no ticks, owner signed in, real entry check). All seven pass checkTripModel.

| file | phase, status text | days (span / rows), stops | readiness | cost text, budget | route line |
|---|---|---|---|---|---|
| trip-hk.json | upcoming, "In 100 days" | 10 / 10, 61 stops | "1 of 4 ready": Flights: Not booked yet; Stay: None booked; Entry requirements: Nothing to file; Reservations: 2 to book | "about S$1,099 per person, activities only. HKD 6,347"; budget HKD 17,900 (about S$3,098) | flight: SIN Singapore to HKG Hong Kong, "4h 00m, suggested", no times |
| trip-live-oslo.json | live, "Day 10 of 12" | 12 / 12, 103 stops | "1 of 4 ready", collapsed: Not booked yet; None booked; Nothing to file; 7 to book | "about S$3,040 per person, activities only. NOK 21,846"; budget NOK 5,760 (about S$802; the stored daily budget is 480) | multi: Oslo to Bergen, "3 cities, via Tromsø" |
| trip-multicity-helsinki.json | past, "Past plan" | 12 / 12, 103 stops | none today; 30 days before: "1 of 4 ready", 8 to book | "about S$2,907 per person, activities only. €1,981"; budget €4,416 | multi: Helsinki to Rovaniemi, "3 cities, via Tampere" |
| trip-ground-genting.json | past, "Past plan" | 5 / 5, 44 stops | none today; before: "1 of 4 ready" with "Transport: Not arranged yet", 7 to book | "about S$593 per person, activities only. RM2,065"; budget RM5,170 | ground, bus: Singapore (note "Singapore Flyer Bus Terminal") to Genting Highlands, "Causeway Link, about 4-5 hours" |
| trip-homecity-singapore.json | past, "Past plan" | 12 / 12, 88 stops | none today; before: "0 of 1 ready", Reservations: 10 to book | "S$4,628 per person, activities only"; budget S$6,480 | home: Singapore, "At home" |
| trip-imported-hokkaido.json | upcoming, "In 55 days" | 14 / 14, 76 stops | "2 of 4 ready": Flights: Booked; Stay: None booked; Nothing to file; 10 to book | "about S$4,228 per person, activities only. ¥485,400"; budget ¥294,000 (about S$2,561, so spend is above budget) | flight: SIN Singapore to CTS Sapporo, "9h 50m, 1h 15m in Taipei", booked, times 6:10 AM to 5:00 PM |
| trip-settled-melbourne.json | past, "Past plan" | 10 / 9, 85 stops | none today; before: "2 of 4 ready": Flights: Sorted; Stay: Sorted; Entry requirements: 2 things to do; 8 to book | "about S$2,316 per person, activities only. A$2,659"; budget A$50 (the stored daily budget is 5) | flight: SIN Singapore to MEL Melbourne, "7h 30m", not called suggested because the wizard marked flights as arranged |

More on single rows:
- Oslo, live at 03:10 local: today's row is index 9, "Viking Past & Parks". Next stop 8:30 AM "Breakfast at Grådi"; later 9:30 AM Explore Vigeland Sculpture Park, 11:45 AM Visit the Vigeland Museum, 1:15 PM Lunch at Frogner House Cafe & Restaurant. At 20:30 Singapore time the next stop is 2:30 PM "Visit the Fram Museum".
- Hokkaido: title "Hokkaido in Winter", placeLine "Sapporo, Japan"; no Pace or Stay fact, no Regenerate.
- HK glance: Stops 61 (about 6 a day); Typical weather 16 to 23°C (Pt. Cloudy, typical for early March); Pace Relaxed; Stay 4-star hotel.
- Map points placed: hk 61, oslo 46 of 103, helsinki 103, genting 39 of 44, singapore 88, hokkaido 43 of 76, melbourne 84 of 85.

Dashboard with briefings (trips-list-new-select.json plus briefings.json, same now): both live plans have today, a next stop, tonight and tomorrow (day 11), with 8 and 6 stops remaining. The six live and upcoming cards read "0 of 4 ready" (five) and "1 of 4 ready" (the imported one) while the entry check is still 'checking'. The next departure draws as a suggested flight SIN Singapore to KEF Reykjavik, "17h 30m, layover, suggested", with three things to do.

THINGS TO RULE ON
- S$1,090 against S$1,099, as above.
- The 300 km map rule drops stops in the departure city: 5 of Genting's 44 and 1 of Melbourne's 85. That is the blueprint's rule; the home city is not an anchor.
- My hand-built tests use the F0 fixture world (today 2027-03-10). I checked every string literal in my files against every value in previews/fixtures. No name, place or stored text of a row is in them. What still coincides: app vocabulary, currency codes, clock times such as 08:30, and single calendar dates that fall inside captured plans (2027-03-01, 03-04, 03-05, 03-08; 2026-11-12, 11-15, 11-16, 11-20; 2026-12-05, 12-06, 12-28), as F0's own fixtures do. No start and end pair equals a captured plan's. I did not move the whole test world; say so if that is wanted.
- The action rule and its copy now exist twice (my model and F11a's trip-landing.js), identical today.

HOUSEKEEPING. No file outside my three modules and their seven test files was created or edited. No git command, no build, no deploy, no request to Supabase. Three temporary test files (exploration, stub render, action parity) were deleted. My scratch files in /tmp are removed and held no owner data. Nothing from previews/fixtures was copied anywhere.

### From: F11a trip page hosts a landing (status done)
Requests:
- F0 steward (js/views/boundaries.test.js, ruling R4): remove two PENDING entries, both now 0 in the file: smoothScroll 'js/components/trip-detail.js' (was 7, all through scrollBehavior()) and clockText 'js/components/trip-detail.js' (was 2, the now knob goes through formatClock).
- F0 steward (stub view): on the trip page at phone width the stub fails pinned-chrome (123 px) because its unstyled actions wrap the bar to two rows and the tab row pins too. Same cause as the small-target exception of R16; rule it an exception or size the stub at G2.
- F8 (css/components/nav.css): the trip page sets html[data-trip-view="<view id>"] before the skeleton paints and removes it on route leave, on the error screen, in square mode and when the page falls back to classic. Until nav.css hides the nav below 1024 px under that attribute, the fixed nav covers a pinned .tv-bar on phones (pointer clicks land on the nav).
- F9 (js/main.js): { reload } arrives and works. FYI: line 51 preloads the view at boot in square mode too, so a square device downloads a view chunk it never renders; the trip page itself asks for none. Gate it on !isSquareMode() if you agree with blueprint 3.1.
- F6 (shared trip components and CSS): (1) the controller inserts dayCardExtrasHtml(row, { animate }) unwrapped, right after .td-day-info inside .td-day-card-header; trip-detail.css now has `.tv-day-extras { display: none }`. (2) Each day card carries style --day-color: var(--day-N). (3) The active day is class is-active on every [data-day-jump]; a sideways strip is kept on it only if its scroll container carries data-keep-scroll. (4) In view mode the wrap carries data-active-tab, inactive panels carry hidden, and the edit bar is scrolled to the centre of the viewport. (5) The loading screen is .td-wrap.td-skel.td-skel--landing with .td-skel-bar and a.td-skel-back.
- F4 (js/lib/trip-overview-model.js): F11b will call buildTripOverviewModel. Please put its input shape in HANDOFFS. I can pass: trip (transport already normalised), now, prefs, userId, role ('editor', 'viewer' or null from cachedListRole), stale, cachedAt, and later the entry plan and ticks. My reading of the action rule, in actionAvailability (see notes), differs from the fixtures in one place: a failed plan that still has days keeps Reader view beside Delete. Say if yours differs; in view mode the page runs only actions that model.actions lists.
- F13b (render-fixture page): signatures are in my notes. For the full trip screen: wrap.innerHTML = assembleLandingWrap({ landing: parts, planPanelHtml: assemblePlanPanel({ landing: parts, sectionCardsHtml, dayCardsHtml, tz }), sidePanelsHtml: assembleSidePanels({ landing: parts, spendingHtml, quickChecklistHtml, bookingChecklistHtml }), footHtml: tripFootHtml(model.credits, { map }) }) inside <div class="td-wrap" data-trip-id data-view data-active-tab="plan">; then set id="td-section-<name>" on every [data-section] element, as the controller does.
- F1 (js/views/registry.js), optional: trip-landing.js viewLoadHeals() repeats the registry's rule for the one healing reload (online, sessionStorage 'chunk-reload' unset) so the 'could not load' toast is not spent just before that reload. An exported helper would remove the copy.
- Integrator: /tmp/f11a (452 KB, no owner data) holds my edit scripts, prove.mjs and orig/ (my four files as they were before this task). It can be deleted after G2; I would reuse prove.mjs in F11b.
Notes:

CLASSIC DIFF AGAINST THE BASELINE (complete): lines 6 to 9 of trip-phone, trip-phone-scrolled, trip-desktop, trip-desktop-scrolled, trip-square, trip-square-day2: the four .td-tab buttons gain tabindex="0" / "-1". Nothing else.

ASSEMBLY API (js/components/trip-landing.js, pure, every *Html argument is trusted markup)
- assemblePlanPanel({ landing = null, sectionCardsHtml = '', dayCardsHtml = '', tz = '', sidebarHtml = '', backButtonHtml = '', deleteButtonHtml = '' }) -> string, the whole Plan panel element.
  landing null: the classic panel byte for byte (square host, .td-body.scroll-only with sidebarHtml, .td-main > .td-day-grid[data-tz] holding sectionCardsHtml + dayCardsHtml, .td-plan-footer with the two buttons).
  with a landing, slot order: div.td-tab-panel.td-tab-panel--active[data-panel=plan][role=tabpanel]#td-panel-plan[aria-labelledby=td-tab-plan] > (1) div.tv-landing.tv-landing--intro = landing.planIntro, (2) div.td-body > div.td-main > div.td-day-grid[data-tz] = sectionCardsHtml, div.tv-between = landing.between (wrapper left out when between is blank), dayCardsHtml, (3) div.tv-landing.tv-landing--outro = landing.planOutro. No sidebar, square host or plan footer; the last three arguments are ignored.
- assembleSidePanels({ landing = null, spendingHtml, quickChecklistHtml, bookingChecklistHtml }) -> Spending, Prep, Discover panels; classic bytes without a landing; with one each gets role=tabpanel, id td-panel-<key>, aria-labelledby td-tab-<key>, hidden.
- assembleLandingWrap({ landing, planPanelHtml, sidePanelsHtml, footHtml }) -> children of .td-wrap in order: landing.bar, div.tv-landing.tv-landing--hero (landing.hero), landing.tabs, plan panel, side panels, foot. The controller writes the wrap itself: <div class="td-wrap[ td-fade-in]" data-trip-id data-view="<id>" data-active-tab="plan">, then appends the chat.
- notesHtml({ stale, cachedAt, statusHtml, locale }) -> stale note + .td-status-slot + .td-photo-status (ctx.slots.notes). With cachedAt the note reads "Offline, showing your copy saved 9 Mar at 6:05 PM"; classic passes no cachedAt and keeps its old text.
- statusCardHtml(trip, { canRetry }), classicSkeletonHtml(), landingSkeletonHtml(): the first two moved from trip-detail.js with the same bytes (pinned by tests).
- actionAvailability(trip, userId, role) -> { role: 'owner'|'editor'|'viewer', keys } in the order share, pdf, edit, read-view, regenerate, delete. Owner: all six; no regenerate when imported; delete and regenerate owner only; viewer: pdf, read-view; editor adds share, edit; failed: read-view (while it has days) and delete (owner); generating: no edit, no regenerate; no days: only regenerate and delete (owner). tripActions(tripId, keys) -> TripAction rows with the fixture labels and hints.
- shouldJumpToToday(query, prefs, phase, { reload }) (query is a string or URLSearchParams), openSectionFrom(query) -> one of SECTION_TARGETS or '', nextTabIndex(key, index, count).
- buildLanding(view, trip, opts) -> the view's parts or null; sets view.landing = { model, ctx, parts, dayExtras, patched }. opts: prefs, theme, reducedMotion, animate, baseUrl, notes, userId, role, title, dateText, now, stale, cachedAt, onError. Null (classic plus one toast a session) when there is no view, a renderer throws, or the parts are malformed.
- mountLanding(view): F11a does mountMenus(wrap, { signal }) and viewMod.mountTripLanding only. refreshLanding and swapLandingCover are still no-ops (F11b).
- DOM helpers used by trip-detail.js: setTripViewFlag, viewLoadHeals, claimFallbackNotice, menuTriggerFor(wrap, el), syncSectionJumps(wrap), showTab(container, key), bindTabKeys(container, { signal }), markActiveDay(container, dayIndex), pdfProgress(view, run).

NAMED ACTIONS (trip-detail.js, module level, all take (view, el) and read view.tripId / view.trip): openShare, openReader, exportPdf, toggleEdit (with leaveEditMode), openRegenerate, deleteThisTrip. Table ACTIONS = { back, share, 'read-view', pdf, edit, regenerate, delete }. One click listener on .td-wrap handles [data-action], [data-day-jump] (jumpToDay) and [data-section-jump] (jumpToSection(container, target, from)). In view mode an action runs only if model.actions lists it. open=<section> and the quick-checklist rows use jumpToSection; the classic sidebar day rows use jumpToDay. renderTripDetail(rawTripId, { reload } = {}); the view object gained viewMod, landing, entry ({ plan, reason } from onPlan).

DECISIONS TO ACCEPT OR SEND BACK
1. INTERIM model: F4 was writing trip-overview-model.js in this wave, so buildLanding uses interimModel() in trip-landing.js (title, dates, status and phase from trip-status.js, cover from cover-model.js, day rows, actions, role; no glance, readiness, map points, costs or photos). F11b swaps in buildTripOverviewModel. Role in F11a is owner or cachedListRole(); fetchMyRole is F11b.
2. Classic gets only the roving tabindex and the arrow keys. hidden on panels, data-active-tab, panel roles and the scroll back under the pinned bar are view mode only. Arrow, Home and End move focus; Enter, Space or a click shows the tab (so arrowing does not trigger the Discover tab's lookups).
3. I did not import PHOTO_SOURCES_HTML into the classic footer (F5's request): its markup differs in bytes, and F5 has since noted the same. View mode uses tripFootHtml.
4. Behaviour (not HTML) that changed on the classic page, all from blueprint 4.2: delete asks through confirmDialog; a live plan opened by a neutral link jumps to today when openTodayFirst is on; open=<section> works; aria-pressed on the edit button; ticks are read through readTicks() (a corrupt array now reads as empty) and both checklist writers dispatch trippy:ticks with detail { tripId, store: 'checklist' | 'trip-quick', key, checked }; a second tap on Edit while the editor loads is ignored. "Delete this activity" and "Stop sharing" still use window.confirm.
5. open=<section> wins over the today jump and is skipped on a reload. landing.openSections is applied on first render when neither jump ran and the width allows.
6. To keep trip-detail.js from growing I moved code out: countSectionCards and findActivity to js/lib/trip-shape.js (test first), the status card, the classic skeleton, tabs, PDF progress and the nav flag to trip-landing.js. trip-landing.js is 628 lines and its test 431: over the 400 target, under 800, and it is the only new component file I own. F11b removes about 50 lines (interimModel) but adds the landing behaviour, so the 800 limit will be tight; a second owned file may be needed then.
7. The trip-detail chunk grew from 149.6 to 195.4 kB raw (65.8 kB gzip) because it now bundles the registry, prefs and the shared components it calls; they should move to common chunks once the views import them. For the integrator's budget check.

NOT PROVEN IN A BROWSER: a silent refresh in view mode (the harness has no realtime path; the code passes view.viewMod and animate false; F11b owns that proof); the "I have this" box (haveTick is passed whenever a landing is drawn, but whether it shows depends on visa data); the square back button was seen in one 416 px screenshot only.

HOUSEKEEPING: no commit, deploy or migration; nothing reached the production project. Two slips, neither changed the tree: one `npx eslint` fetched eslint into the user npx cache (package.json and lockfile untouched, it found no config and did nothing), and one read-only `git status`. One run of `npx vitest run js/components` also ran other owners' tests there (all passed). Three kept baseline temp folders from my check runs were deleted after comparing; screenshots and logs are deleted.

### From: F6 trip landing components (status done)
Requests:
- F5 (js/views/shared/icons.js): please add three icons: `book` (Reader view), `compass` (Discover tab), `checklist` (Prep tab). trip-topbar.js and tabs.js pick them up by name as soon as ICON_NAMES has them; until then they fall back to `file`, `map` and `check`, so Export PDF and Reader view share one icon.
- F5 (js/views/shared/menu.js, css/views/shared/common.css): trip.css hides menu items by `li:has(> [data-focus-key="menu-<key>"])`, so please keep `data-focus-key="menu-<key>"` on every item and the `li > item` structure. Optional, at a gate: a per-item `cls` in menuHtml would let the Settings item carry an explicit narrow-only class; I would then drop the attribute selectors.
- F0 steward (js/views/shared/styles.js): keep common.css imported before trip.css. Two trip.css rules of equal weight rely on it: `.tv-bar-actions > .tv-action[data-in-menu] { display: none }` against `.ui-btn { display: inline-flex }`, and the bar button padding.
- F0 steward (js/views/fixtures/stub-view/stub.css, at gate G2): the shared defaults pin the bar and the tab row together. The stub's own bar is 56 px on a phone today (pinned total 110 of 112). When the stub's controls are sized to 44 px its bar will grow; stub.css should then set `--tv-pinned-h` to the real height or un-pin `.td-tabs`, or stub phone shots will fail pinned-chrome.
- F0 steward and F4 (fixtures, js/lib/trip-overview-model.js): GlanceFact.jump values other than flights, transport, accommodation, entry and checklist (the fixtures use 'readiness' and 'spending') have no controller hook. glanceHtml draws them as text unless a view passes `jumps` and handles `data-glance-jump` itself. Say if a controller hook is wanted instead.
- F11a/F11b (js/components/trip-landing.js, trip-detail.js): (1) call `observeStuck(bar, { past: wrap.querySelector('#td-hero') })` and `observeStuck(tabs)`, and re-run them after a patch or a re-render; (2) replace a day's block by its `[data-day-extras="<index>"]` node; (3) keep the update notice inside `.td-wrap` and the edit bar as the previous sibling of `.td-day-grid` (both are so today), the resets depend on it; (4) toggle `is-active` on `[data-day-jump]`, and for the strip set scrollLeft on `.tv-days--strip`; (5) `[data-pdf-label]` exists only on labelled buttons, not on the menu item; `aria-pressed` starts as "false" on labelled Edit buttons only; (6) a chip or list row can carry both `data-day-jump` and `data-map-day`: decide which wins on one click.
- F7 (js/views/shared/trip-map.js) and F11b: the `[data-map-day]` controls from dayIndexHtml carry `aria-pressed` ("All" is `data-map-day="0"` and starts "true", days start "false"). Whoever handles the map day selection keeps aria-pressed in step on every `[data-map-day]` in the wrap.
- F13b (previews/tools/render-fixture.js gallery): (1) the dayCardExtrasHtml sample is invisible, because trip-detail.css hides `.tv-day-extras` and the reset shows it only inside a day card header: wrap that sample in `<div class="td-day-card"><div class="td-day-card-header">...</div></div>`; (2) `topbarHtml(trip, {})` and `moreMenuHtml(trip.actions)` on one page both use dialog id `tv-more`: call `moreMenuHtml(trip.actions, { id: 'fx-more-2' })`; (3) pass `{ variant, mapDays: true }` to dayIndexHtml to show the map hooks; (4) the bar and tabs are sticky only as direct children of `.td-wrap`, and the glance grid and list rows widen only inside a `.tv-landing`, so the full trip screen is where to judge them.
- F13b and integrator (shoot-app.mjs, gate checks): for `fixture:baseline` against `?attr=0`, compare the style digest, not the PNGs. The PNG pairs differ with equal digests: 25 pixels on trip-desktop, and 7,000 to 53,000 pixels by 1 to 3 levels of 255 on the other three captures. A controlled run without the remote photos is pixel-identical, with and without my two sheets.
Notes:

API AS BUILT (where the blueprint left a name or shape open). All F0 stub export names are kept; added exports are marked NEW.

tabs.js
- `tabsHtml(activeKey, { withBack = false, label = 'Trip sections' })` returns exactly one `nav.td-tabs[role=tablist]`. Each tab is `button.td-tab[data-tab][role=tab]#td-tab-<key>[aria-controls=td-panel-<key>][aria-selected][tabindex 0 or -1][data-focus-key=tab-<key>]` holding an icon and `span.tv-tab-label`. An unknown key reads as plan.
- `withBack` adds `a.tv-tabs-back[href="#/"][aria-label="Trips"]` as the first child; CSS shows it only on `.td-tabs[data-stuck]`.
- NEW `TRIP_TABS` (frozen `{ key, label, icon }`).

stuck.js
- `observeStuck(el, { top, past })` sets `data-stuck` while `el` is sticky, sits on its line (computed `top`, or `opts.top` in px) and the page has scrolled. Returns a cleanup that also removes the attribute. Listens to window scroll and resize.
- NEW option `past` (an element, meant for `#td-hero`): stuck only once that element's bottom is above `el`'s bottom. Use `observeStuck(bar, { past: hero })` for "the trip name joins the bar once the cover has scrolled away"; a bar that sits at the top from the first pixel is otherwise stuck after 1 px of scroll.
- NEW pure `isStuck({ sticky, top, bottom, line, scrollY, pastBottom })`.

trip-topbar.js
- `topbarHtml(model, { barKeys = ['share','pdf','edit'], menuKeys, tabsSlotFrom, menuId })` returns one `header.tv-bar` holding: `a.tv-back[data-focus-key=back]`; `p.tv-bar-title` (`.tv-bar-flags`, `.tv-bar-name`, `.tv-bar-dates`); optional `div.tv-tabs-slot[data-tabs-slot][data-slot-from]` (only for a whole number); `div.tv-bar-actions[data-region=bar-actions]`; `p.tv-pdf-status[data-pdf-status][role=status]`.
- Split rule: `menuKeys` left out means More lists every action. An action named in neither list is added to More, so no split loses one.
- Width marks: a bar button that More also holds carries `data-in-menu` (hidden below 1024 px). The region carries `data-narrow-items="<keys> settings"` (those menu items are hidden from 1024 px) and `data-more="narrow"` when More has nothing left for a wide screen (its trigger is hidden from 1024 px). A bar-only button shows at every width; a view that wants it off the phone bar hides it in its skin and draws it elsewhere.
- `actionButtonsHtml(actions, { keys, where = 'bar', cls, inMenu })`: no wrapper. Each is `button.ui-btn.tv-action[data-action][data-focus-key=<where>-<key>]`. Export PDF holds `span[data-pdf-label]`; Edit trip starts `aria-pressed="false"`; Reader view is `a.ui-btn.tv-action`. For a hero row pass `where: 'hero'`.
- `moreMenuHtml(actions, { keys, id = 'tv-more', label = 'More', settings = true, cls })` is menu.js `menuHtml` plus a last Settings link (`#/settings`, focus key `menu-settings`).
- NEW `moreTriggerHtml({ menuId, where = 'hero', label })` (a second trigger for the same dialog), `BAR_KEYS`, `MORE_MENU_ID`.

glance.js
- `glanceHtml(facts, { keys, jumps = [], region = true, label = 'At a glance', cls })` returns `dl.tv-glance[data-region=glance]` of `div.tv-fact[data-key][data-fact]` with `dt.tv-fact-label` and `dd.tv-fact-body` (`.tv-fact-value`, `.tv-fact-note`). Facts without a label or value are skipped; '' when none is left.
- A cost fact that does not say "per person" gets "per person, activities only" added to its note.
- `jump` in flights, transport, accommodation, entry, checklist: the value becomes `button.tv-fact-jump[data-section-jump][aria-controls=td-section-<t>][aria-expanded=false]`. Any other jump is plain text unless the caller lists it in `jumps`; then it is `button[data-glance-jump=<t>]`, and the VIEW must handle the click (no controller hook exists). The fixtures use 'readiness' and 'spending', which are in this second group.
- `keys` picks and orders facts.

day-index.js
- `dayIndexHtml(rows, { variant = 'list', mapDays = false, region = true, label = 'Days', thumbs = true, animate, cls })`. Root is `.tv-days.tv-days--<variant>[data-region=dayindex]` with keyed children (`day-<index>`, `all`). Every day sets `style="--day-color:var(--day-N)"`; today has `aria-current="date"` and `is-today`.
- list: `ol > li.tv-day > button.tv-day-row[data-day-jump][data-focus-key=day-<i>]`; with mapDays the same button also has `data-map-day` and `aria-pressed`. Thumbnails are left out when no day has one.
- strip: `ol[data-keep-scroll=dayindex]`; with mapDays each cell has `button.tv-day-pick[data-map-day][aria-pressed]` ("Show on map") and `button.tv-day-open[data-day-jump]` ("Open day N"); without it, one `button.tv-day-pick[data-day-jump]`.
- chips: `div[role=group] > button.tv-day-chip[data-day-jump]`; with mapDays also `data-map-day` and a leading "All" chip (`data-map-day="0"`, `aria-pressed="true"`).
- Pass `mapDays: model.map.points.length > 0`.
- NEW `typicalText(weather)` ("10 to 23°C typical, mostly clear") and `stopsText(n)`.

day-extras.js
- `dayCardExtrasHtml(row, { animate })` returns one `div.tv-day-extras[data-day-extras=<row.index>]` (also for an empty day; '' only without a row). It is inert: no control, id, role or region.
- Parts: `.tv-day-theme`; `.tv-day-facts` (`.tv-day-weather`, `.tv-day-times`, `.tv-day-stops`, `.tv-day-cost` = `.tv-cost-lead` + `.tv-cost-basis` + `.tv-cost-other`, whose text equals `costText(row.cost)`); `.tv-day-photos` (up to 4 thumbs, alt '' and aria-hidden); `.tv-day-more` (`.tv-day-more-show` "Show N stops", `.tv-day-more-hide` "Hide stops").

trip.css
- Variables on `[data-view]:where(.td-wrap)`: `--tv-max` 1180px (the root's max-width), `--tv-top`, `--tv-bar-h` 56px, `--tv-tabs-h` 54px, `--tv-pinned-h` (bar + tabs, or the bar alone while the tabs are docked, through `:has(> .tv-bar .td-tabs)`), `--tv-edit-h` 52px, `--tv-day-gap` 12px, `--tv-day-pad` 0px, `--tv-day-shadow`, `--tv-app-pad`.
- A skin sets `--tv-pinned-h` per breakpoint (and `--tv-tabs-h` if its tab row is not 54 px). To un-pin the bar or the tabs it sets `position: static`. The day card shadow is set through `--tv-day-shadow`, not `box-shadow`; the block's display type through `--tv-day-extras-display`.
- Page box: `#app` already pads every page (12 px, 24 px from 768 px), so the root adds only `--gutter` minus that and the side padding is exactly `--gutter`. The bar is full bleed through a negative margin of one gutter. A test fails if base.css changes `#app`'s padding.
- `--gutter` and `--dv-max` are not set here.
- Also styles `footer.tv-foot` (layout only), `.tv-between`, the day index variants and a neutral layout for the day card block (full row under the classic header; one compact line while the card is open, because the open header is sticky).
- Sticky applies only to direct children of `.td-wrap`. The glance grid and the list rows widen only inside a `.tv-landing` container.

No reduced-motion read, smooth scroll or AM/PM site was added (ruling R4: nothing to prune). `/tmp` holds nothing of mine.

### From: F7 maps (status done)
Requests:
- F13b (previews/tools/render-fixture.js): mount the map on the fixture page. Trip screen: after render, put tripMapHtml(model.map) into the [data-map-slot] whose width range matches and call mountTripMap(node, { points: model.map.points, days: model.days }); nothing else is needed, the map finds the view root, its day controls and the caption itself. Gallery: add mapCaptionHtml(trip.map, { areas: trip.areas }), landDefsSvg() once, and worldPlateSvg({ label, view: plateView({ north: 79, south: -50, mid: 10, aspect: 16 / 10 }), cssW: 840, pins, labels: placeLabels(pins, plate) }) plain and with { interactive: true }. The marker convention is in: every marker element carries data-day itself. A click aimed at the map while it is centred in the viewport can land on a pinned bar; scroll the map's top below the pinned height first.
- F11 (js/components/trip-landing.js): build the one node with tripMapHtml(model.map), keep it in the matching slot, call mountTripMap(node, { points: model.map.points, days: model.days }) once and keep the handle. The map listens (one click listener on document, scoped to the nearest [data-view] root) for [data-map-day] and [data-action="map-full"], so do not toggle a day yourself; for data-day-jump call handle.focusDay(dayNumber). refreshLanding 'map' = handle.setPoints(points, { days }). After a slot move, a carryOver or a patch of dayindex or map-caption call handle.invalidate() (it re-syncs aria-pressed on the day controls and the caption, and refits only when the size changed). Mounting the carried node again returns the same handle. isEditorOpen can read [data-trip-map][data-map-full="on"]. Always put the node in a slot, also with no points: it is hidden then and setPoints() shows it. 'Open day N' inside the full-screen dialog closes the dialog before the click reaches your listener. Call handle.destroy() in the page cleanup.
- F6 (js/views/shared/day-index.js): no change needed. For your notes: the map sets aria-pressed and the class is-map-day on every button[data-map-day] in the view root, so a skin can show 'Open day N' on the selected cell with that state.
- VA, VB, VC (views): for the map-caption region use mapCaptionHtml(model.map, { areas: model.areas, days: model.days }); keep the map slot empty. The map box takes --tv-map-ratio (default 16 / 10), is never under 260 px and never over --tv-map-max-h (560 px); set both variables in the skin. The map's own controls are tv-map- classes (tv-map-btn, tv-map-zoom-btn, tv-map-day, tv-map-caption), not ui-btn. A view that draws its own Open full map button passes { fullButton: false } to the controller's tripMapHtml call and emits button('Open full map', { action: 'map-full' }).
- VC (Atlas): emit landDefsSvg() once inside the view root (pass { europe, apac } after the dynamic import of world-land-regions.js). Keep a Europe plate inside 36 to 78 N and -48 to 60 E and an Asia-Pacific plate inside -56 to 62 N and 60 to 180 E, or the clipped edge of the outline shows. cssW must be the width the plate is drawn at, since it sizes pins, the 44 px hit circles and label type. placeLabels labels live pins, then the first three 'up' pins in the order you pass, then home: sort the pins by days to go first, and put text on a pin for wording such as 'Norway, day 10 of 12'. Bind clicks on [data-place] on the plate and in placesListHtml; both use the same key.
- F5 (js/views/shared/icons.js), optional: add a 'minus' icon. trip-map.js draws the zoom-out sign inline until then.
- F9 (vite.config.js, public/sw.js): the chunks are named leaflet-src-<hash>.js and leaflet-<hash>.css, and world-land-regions-<hash>.js. Nothing needs changing for them; they should stay out of the precache list.
- Q1 integrator: trip-map.js with its imports (html, icons, geo, motion, theme) is 29.6 KB minified, 10.8 KB gzip; world-map.js with its imports is 11.1 KB, 4.5 KB gzip, plus LAND_WORLD 18.8 KB raw, 7.7 KB gzip. world-map.js and world-land.js are imported by Atlas only. Check the 20 KB shared budget with these numbers.
- Orchestrator: three things to accept or send back are listed under DECISIONS in the notes (the caption model, the attribution hidden while the drawing shows, the size of trip-map.js).
Notes:

Everything in F7's files is built and proven. One file is over the 400-line target, and three decisions need a ruling.

API WHERE THE BLUEPRINT LEFT IT OPEN (all stub export names kept)

js/views/shared/trip-map.js
- TILE_PROVIDER (frozen): { url, attribution, attributionHref, minZoom: 2, maxZoom: 19 }. MAP_CAPTION_ID = 'tv-map-caption'.
- tripMapHtml(map, { captionId, label = 'Trip map', fullButton = true, day = 0 }) always returns one node; with no placeable point it is hidden with data-map-state="empty".
  section.tv-map[data-trip-map][data-carry="map"][data-map-state][data-map-full="on|off"][data-map-focus="<day or 0>"][aria-describedby=<caption id>] holding:
  - .tv-map-box[data-map-box]: reserves the height and holds the stage plus button[data-action="map-full"].
  - .tv-map-stage[data-map-stage]: the single node that moves into the dialog. Inside it: [data-map-fallback], [data-map-canvas], [data-map-zoom] (data-action map-zoom-in and map-zoom-out), [data-map-attr], [data-map-note][role=status].
  - dialog[data-map-dialog]: button[data-action="map-close"], [data-map-days] with button[data-map-day] for 0 and each day that has a stop, [data-map-dialog-slot], [data-map-dialog-caption].
- mapCaptionHtml(map, { day, id, areas, days, cls }) (new): the whole region, div.tv-map-caption#tv-map-caption[data-region="map-caption"]; '' without points.
  - All days: "21 stops across 7 days. Each number marks a day. Pick a day to see its stops in order." plus "Busiest areas: A and B." when areas are passed (section 10 row 12).
  - A day: "Day 3, Sun 21 Mar. Title: 3 stops in order." with button[data-day-jump=<dayIndex>] "Open day 3" and button[data-map-day="0"] "Show all days".
- mapFallbackSvg(points, { day }): 400 by 250 drawing; '' for no points. For a selected day it draws only that day, numbered along its route.
- mountTripMap(el, { points, days, root, theme, day, onChange, signal }) returns { focusDay(n, { instant }), getState(), setPoints(points, { days }), setTheme(theme), invalidate(), destroy(), openFull(from), closeFull() }.
  - getState(): { status: empty|idle|loading|live|fallback, day, full, theme, points, days, failure: ''|library|tiles, tileFilter, zoom, center }.
  - root is an element or a selector for el.closest(); by default the nearest [data-view] ancestor, looked up on every use so it follows the node into a rebuilt page root.
  - setPoints with unchanged points keeps zoom and pan; renamed stops redraw without refitting. invalidate() refits only when the canvas size changed.
- Also exported for tests: mapDays(points), spreadApart(positions, min), tilesFailing({ loaded, failed }).

js/views/shared/world-map.js
- plateView({ north, south, mid, aspect }) gives { north, south, west, east }.
- worldPlateSvg(plate, { interactive }). plate = { id?, label, view, cssW, land?: 'world'|'europe'|'apac', pins?, arcs?: [{ from, to, kind: past|up|live }], labels?, grat?, scale?, selected? }.
  - Default: svg.wm-plate[role=img] with g.wm-pins[aria-hidden].
  - Interactive: role=group, one g.wm-pin[role=button][tabindex=-1][data-place][aria-label][aria-pressed] per place with a title and a circle.wm-hit of 44 px.
  - Pins without usable coordinates, at (0, 0), or more than 6 degrees of longitude or 4 of latitude outside the view are skipped.
- placeLabels(pins, plate) returns [{ key, text, kind, dir, priority, at, box: { x, y, w, h } }] in world units, never overlapping and always on the plate.
- groupPlaces(pins) and placeKey(pin) (new): one entry per coordinate pair rounded to 2 decimals. Labels read "Singapore, 3 plans", "Faro, 1 plan", "Lisbon, home", "Lisbon, home and 3 plans".
- placesListHtml(pins, { selected, label, cls }): ul.wm-places of button.wm-place[data-place][data-kind][aria-pressed].
- landDefsSvg({ europe?, apac? }); LAND_IDS.

scripts/build-world-land.mjs: `node scripts/build-world-land.mjs` writes, `--check` compares. Exports OUTLINES, DATA_DIR, landPath, buildWorldLand.

DECISIONS TO ACCEPT OR SEND BACK
1. The caption belongs to the view (the contract wants the region in the view's markup and the slot empty). While a day is selected the map writes that day's caption into the region and puts the view's words back afterwards; whatever a patch writes meanwhile is kept as the view's new words. Focus goes to the caption when the button that held it disappears.
2. The attribution is hidden while the drawing stands in, since no OpenStreetMap data is on screen then.
3. trip-map.js is 657 lines (under 800). The blueprint puts all three builders and the mount in this one file, and my task owns no second file to split into.
4. The fallback is drawn on a local kilometre grid from kmBetween() of geo.js, not with project(): Miller would squash a plan at 70 N by about 40 percent. No projection formula is copied.
5. The map box is sized by a padding rule with a 260 px floor and a 560 px cap. min-height beside aspect-ratio widened the box on a phone, and a page-wide 16 by 10 box was 738 px tall.
6. import('leaflet') resolves to Leaflet's main build, which sets window.L; the loader calls noConflict(), and window.L is undefined afterwards (checked on the build).
7. After a failed import of the library the map tries again on 'online', but this Chrome keeps a failed module fetch for the life of the page, so the drawing stays until a reload. Tile failures do recover.
8. Land is styled on the <use> element (class wm-land-use): a rule with an ancestor in it did not reach the copy inside <use> in Chrome and the land came out black.

CHECKED BY EYE (screenshots in /tmp/f7/shots, invented fixture data on real tiles)
- Inline map, dark and light, desktop and phone: tiles, dots, seven day badges, zoom buttons, attribution, caption.
- A selected day, inline and full screen, dark and light: numbered stops and the dashed route; the pressed chip of the dialog's day row scrolled into sight on the phone.
- Stand-ins for the chat panel, nav and a modal painting over the map.
- The drawing with its note after a tile failure, for all days and for one day, and while Leaflet is still loading.
- The map on the real fixture page under the stub's pinned bar.
- World, regional and phone plates in both themes, with the places list.
Fixed after looking: black land, a low-contrast route line, the too-short phone box, the label of Open full map covering badges in a narrow box (now icon only under 420 px, words kept for assistive technology), pale stop markers on light tiles.

SIDE EFFECTS AND HOUSEKEEPING
- The dev server pre-bundled Leaflet at 18:49 when trip-map.js was first requested with its import; connected dev pages got one full reload then. It will not recur.
- /tmp/f7 (16 MB) is left for a checker: five throwaway scripts, 27 screenshots and a cache of public map tiles. No owner data. About 130 tiles were fetched from OpenStreetMap in total and replayed from the cache afterwards.
- /tmp/trippy-build-f7 is removed and my preview server on port 5317 is stopped. F9's preview on 5391 and the dev server were not touched.
- Nothing was built into dist/, no git command was run, nothing was read from previews/fixtures, and only my nine files changed.

### From: F8 navigation and avatar menu (status done)
Requests:
- F0 steward (js/views/boundaries.test.js): remove 'js/components/nav.js' from PENDING.motionQuery. The reduced-motion read is gone with the logo cycling; RULES_STRICT=1 lists the entry as stale.
- F5 (js/views/shared/menu.js), not blocking: itemsOf and the close-on-click test match [role="menuitem"] only, so menuitemradio items are skipped by arrows, Home, End and letters. auth-ui.js covers this with a keydown handler on the dialog that stops those keys. If you widen the selector to [role^="menuitem"], say so at a gate and that handler can go. If the close-on-click is widened as well, a theme pick will close the menu; the state stays correct either way.
- F13b (previews/tools/shoot-app.mjs), optional: there is no signed-out state (the tool exits 2 on the signed-out landing), so the signed-out, shared-link and unconfirmed-session nav was checked with a throwaway script. A `signed-out` state would let Q2 shoot it.
- F11 (css/components/square-display.css), optional: the comment above .nav-square-toggle says the toggle is always visible; with an avatar menu it is now in the bar only while square layout is on. nav.css sets its size to 44 px and moves the dot (right and bottom 9 px) through `.app-nav .nav-square-toggle`, so nothing needs to change in your file.
- F9 (js/main.js), information only: nav.updateNavLinks and renderNav are in place under those names. Keep the renderNav() call after the auth wait in boot(): the first render draws the pending bar and depends on it.
Notes:

REDUCED MOTION: the read at nav.js:98 is gone, not moved. It only guarded the logo cycling, which is removed. nav.js now has zero prefers-reduced-motion reads, so the F0 steward can drop the nav.js entry from the pending list.

API AS BUILT

js/components/nav.js
- `renderNav()`: draws the whole bar. Unchanged name; main.js calls it as before.
- `updateNavLinks()`: replaces only `#nav-links`, and only when the markup differs. nav.js also calls it on `hashchange`, so `aria-current` follows the route without main.js.
- `navLinksHtml({ viewId, path, signedIn, square })`: Trips always; Atlas only when `viewId === 'atlas'`, `signedIn === true` and not square. `path` may be `location.hash` or a path, with or without a query; a hash that is not a route (empty, the sign-in callback) reads as home.
- `navActionsHtml({ account, pending, square, squareOverride, theme })`: the right side of the bar, ending with `#auth-slot`.
- Ids kept: `#square-toggle`, `#theme-toggle`, `#auth-slot`, `#auth-user-toggle`. F9's focus restore by id after a square flip relies on them and works.
- The bar passes `signedIn` as "confirmed user or stored session", so the Atlas link is there from the first paint.

js/auth/auth-ui.js
- `renderAuthButton(container, { onUserChange })`: draws Sign in or the avatar and menu. It subscribes to auth changes once (the old code added a listener per render) and redraws only when the user id, email, name or avatar changes.
- `unmountAuthButton()`: closes an open menu and drops listeners.
- `accountMenuHtml({ name, contextLine, theme, square, isAdmin })`: returns the whole `dialog#auth-menu[data-menu]`. `theme` is the stored pref (dark, light, system), `square` the stored override (auto, on, off). Radios are `button[role=menuitemradio][data-account-radio="theme|square"][data-value]`; Sign out is `[data-account-action="sign-out"]`.
- `accountButtonHtml({ name, avatarUrl })`, `accountContextLine(summary)`, `ACCOUNT_MENU_ID` ('auth-menu').
- `showAuthGate()` is unchanged.

DECISIONS THE BLUEPRINT LEFT OPEN
- Pending state: on the first render, when a session is stored but not yet confirmed, the bar draws neither the bare controls nor Sign in, so nothing appears and vanishes on a signed-in start. This relies on main.js calling `renderNav()` again after the auth wait, which boot() does.
- Narrow bars: a bar with the bare controls hides the links below 480 px (class `app-nav--bare`), because Trips plus two toggles plus Sign in do not fit 390 or 416 px. Below 360 px the wordmark letters are hidden and the plane alone is the home link.
- Bar controls are 44 px targets now. nav.css overrides the 36 px size of `.nav-square-toggle` from square-display.css with `.app-nav .nav-square-toggle`.
- Menu labels match Settings: Dark, Light, Match device; Auto, On, Off. Each group is one row of segments.
- A theme pick keeps the menu open. A square pick closes it and puts focus on the avatar first.
- The name prefers the profile's display_name, then the Google name, then the email. The context line names no home when is_nomad is true. Name, context line and checked radios are refreshed each time the menu opens.
- Only a true admin answer is remembered; a false or failed check is asked again at the next draw.
- The nav sheet may grow to the screen height less 32 px (the shared look uses 80dvh), so the whole account menu shows on the 416 px square phone.
- Removed dead CSS: `.nav-user-btn`, `.nav-admin-link`, all `.auth-dropdown*` rules, and one of two conflicting `.nav-theme-toggle` blocks.
- No icons in the menu items: the shared icon set has no shield or sign-out icon.

KNOWN EDGES
- With the view forced to classic by a failed import, the Atlas link still shows when the stored view is atlas; `#/atlas` then goes home.
- Dev server only: leaving the stub view with `setActiveView('atlas')` when prefs.view is already atlas notifies nobody, so the links refresh at the next route change. Production has no dev view.
- On a square flip the route is rebuilt twice (main.js's subscriber and the menu or toggle handler), as before.

### From: F13b pass 2: full trip screen (status partial)
Requests:
- F11b (js/components/trip-landing.js, mountLanding): the fixture page stands in for the mount step with these rules; say if the controller will differ, so the page can follow. (1) Tabs: the .td-tabs node moves into .tv-bar [data-tabs-slot] while window.innerWidth >= data-slot-from and back to right after .tv-landing--hero; a slot with no parsable width docks at every width. (2) Map: one node from tripMapHtml(model.map, {}) with default options, kept in the first [data-map-slot] whose data-map-from (inclusive) to data-map-below (exclusive) range holds the width, taken out of the page when no slot matches, mountTripMap(node, { points: model.map.points, days: model.days, theme, signal }), invalidate() after each move. (3) Stuck: observeStuck(bar, { past: #td-hero }) and observeStuck(tabs). The blueprint writes observeStuck(bar) without past; stuck.js describes past for exactly this case, so I used it.
- F11b and F7 (trip-landing.js, trip-map.js): nothing lets a view ask for tripMapHtml options (fullButton: false when the view draws its own Open full map button, or its own captionId). Decide the handshake (for example attributes on the map slot) and tell F13b; until then the fixture page always uses the defaults (the map's own button, caption id tv-map-caption).
- F7 (js/views/shared/trip-map.js), for information: shoot-app.mjs now forces .leaflet-tile-loaded to opacity 1 because the tool's frozen Date stops Leaflet's tile fade; no change is needed in your file. The gallery (fixture:gallery) now mounts your map with dayIndexHtml chips (mapDays: true) and mapCaptionHtml in one [data-view] box, and window.__fixture.map() returns the handle; fixture:trip/<name> mounts it in the view's map slot.
- Orchestrator (ruling needed before the views' Done-when): on a view-mode trip page, does clipped-text inside a classic section or day card count? Today an open day card fails the shot at desktop width for the classic photo credit chip (a.td-activity-photo-credit), which classic truncates on purpose. Ruling R16 covers small-target only. If it should not count, F13b applies the same card exemption to clipped-text in shoot-app.mjs.
- Orchestrator: previews/tools/shoot-app.mjs is at 790 lines against the 800 limit. The next addition needs a split (the in-page check functions into their own file under previews/tools); say at the gate whether F13b should do that.
- VA1, VB1, VC1 (the three view builders, wave 3): use fixture:trip/<fixture> as documented in the header of previews/tools/shoot-app.mjs. Shots of this screen show the owner's trip in the cards unless you add ?cards=none, so keep them out of public/, js/ and css/ (the tool refuses) and do not leave them in /tmp. The page does not call mountLanding: it docks the tabs, places the map and sets data-stuck by the rules listed in my notes.
Notes:

THIS PASS IS COMPLETE (the full trip screen). Status is partial only because two Done-when lines of F13b are scheduled for later gates (view options on app routes after G2, picker images at G3).

ROUTE AND OPTIONS (documented in the header of previews/tools/shoot-app.mjs, in previews/tools/render-fixture.js and in previews/tools/fixture-trip-screen.js)
- shoot-app route: fixture:trip/<fixture>[?cards=<capture>|none][&map=drawn][&then=<fixture>&after=<ms>]. Page: /previews/tools/render-fixture.html?view=<id>&screen=trip&fixture=<name>&theme=dark|light[&motion=reduce][&prefs=<json>]. <id> is stub, departures, concierge or atlas (--view classic is refused for this route). Dev server only.
- Stub on TRIP_FIXTURES.upcoming, phone and desktop, both themes:
  node previews/tools/shoot-app.mjs --fixtures sample --route fixture:trip/upcoming --view stub --viewport phone,desktop --theme dark,light --out <folder>
- The same for a named view (or a list: --view departures,concierge,atlas):
  node previews/tools/shoot-app.mjs --fixtures sample --route fixture:trip/upcoming --view atlas --viewport phone,desktop --theme dark,light --out <folder>
- Fixture names (default upcoming): upcoming, tomorrow, live, liveNoNextStop, past, undated, generating, failed, empty, viewer, editor, imported, ground, multiCity, noCover, noMap, offline, entryChecking, photosOff. A test pins this list in the tool header against TRIP_FIXTURES.
- Useful additions: --full; --scroll <px>; --viewport 320x700,820x1100,wide; --click '[data-day-jump="2"]' (opens day 3); --click '[data-section-jump="flights"]'; --click '.td-tab[data-tab="prep"]'; --click '[data-menu-open]' at phone width for the more-sheet check; --route 'fixture:trip/entryChecking?then=upcoming&after=800' for the moved check; --prefs '{"showVenuePhotos":false}' (adds td-photos-off to the wrap); --route 'fixture:trip/upcoming?cards=none&map=drawn' for a shot with invented data only and no tile requests. Use --fixtures sample (Lisbon clock and locale, never reads previews/fixtures).
- cards=<capture>: a trip capture in previews/baseline. Default trip-desktop-scrolled (venue photos loaded; trip-desktop has them still waiting). cards=none: no classic cards, Spending, Prep or chat button. map=drawn: the map node stays the drawn fallback.
- Expected exit code today: 1 on stub and on the three placeholder views, from small-target only (ruling R16). The stub also fails pinned-chrome at 320 px (125 px).

WHAT THE SCREEN IS
- main#app > div.td-wrap[.td-fade-in][data-trip-id][data-view][data-active-tab=plan] holding assembleLandingWrap({ landing: parts, planPanelHtml: assemblePlanPanel({ landing: parts, sectionCardsHtml, dayCardsHtml, tz }), sidePanelsHtml: assembleSidePanels({ landing: parts, spendingHtml, quickChecklistHtml, bookingChecklistHtml }), footHtml: tripFootHtml(model.credits, { map }) }), then the captured .td-chat-fab. html[data-trip-view] is set.
- ctx is CTX_FIXTURE (plus theme, motion, prefs from the query) with slots.notes replaced by the real notesHtml() around the real statusCardHtml(): offline shows the stale note with its saved time, generating, failed and empty show their status card.
- Cards: one captured day card per day row of the fixture, in order (cycling if the fixture had more days), each with data-day-index, data-day-date, --day-color, --i and --total as trip-detail.js sets them, dayCardExtrasHtml(row) before the chevron, and the header rewritten from the row (number, title, date, typical weather). Card bodies, Spending and Prep are the owner's Hong Kong trip as captured and do not match the fixture. Every card starts closed. The captured flights card answers to data-section="transport" for a fixture whose jumps ask for transport and not flights (ground). A fixture without days (failed, empty) gets no cards and empty side panels. The page throws a readable error when renderTripLanding returns something the app would refuse (names the wrong parts).
- Real code used by export name: showTab, bindTabKeys, markActiveDay, syncSectionJumps, setTripViewFlag, SECTION_TARGETS (trip-landing.js); dayCardExtrasHtml and observeStuck (F6); tripMapHtml and mountTripMap (F7); tripFootHtml, mountPhotoFrames, mountMenus, mountFlaps, patchRegions (F5); view.mountTripLanding.
- Stand-ins written in the page for trip-detail.js and for the mount step F11b still has to write (mountLanding is deliberately NOT called, so the page does not change under the view builders when F11b lands): card open and close from the header with aria-expanded; data-day-jump; data-section-jump with focus to the card header and back to the control on close; ids td-section-<name>; parts.openSections from openSectionsMinWidth; tab list moved into .tv-bar [data-tabs-slot] while innerWidth >= data-slot-from and back to right after .tv-landing--hero; one map node kept in the first [data-map-slot] whose data-map-from (inclusive) to data-map-below (exclusive) range holds the width; observeStuck(bar, { past: #td-hero }) and observeStuck(tabs). then=<fixture> patches the regions, calls map.setPoints and re-renders each day's extras block.
- Not on the page: the app nav (from 1024 px the app draws it above the bar), the actions (a click on a model action is logged to the console), Discover lookups, the chat drawer, editing, the today jump, the scroll spy.
- window.__fixture = { view, model, root, ctx, parts, cards, patch(name), map() }.

PURE MODULE previews/tools/fixture-trip.js (tested): DEFAULT_CARDS, LANDING_PARTS, cardsCapture(value), dayCardPlan(days, captured), jumpTargets(model), sectionCardPlan(model, capturedNames), fixtureNotes(model, { locale }), landingPartsProblems(parts), mapSlotAt(slots, width), tabsDockedAt(slotFrom, width). DOM half: prepareTripScreen({ view, model, ctx, query, fixtureOf, shared, cleanups }) in fixture-trip-screen.js returns { ctx, parts, capture, render(app), patchHtml(name), afterPatch(name), map() }; all fetching happens before render, so markup, binding and the shared mounts run in one task.

OTHER CHANGES IN MY FILES
- shoot-app.mjs: (1) the injected sheet now also holds .leaflet-tile-loaded{opacity:1!important}. Reason: the tool freezes Date, Leaflet times its tile fade with Date, so loaded tiles stayed at opacity 0 and every shot showed a map without a background. Tiles now show (seen in dark on the trip screen and in the gallery). This also covers app routes once F11b mounts the map. (2) A fixture route that draws the baseline (fixture:baseline, fixture:trip without cards=none) is treated as owner data whatever --fixtures says: writing under public/, js/ or css/ is refused. Tested. (3) Header documents the route. The file is now 790 lines (limit 800).
- Gallery (render-fixture.js): the trip map is now mounted with dayIndexHtml(rows, { variant: 'chips', mapDays: true }) and mapCaptionHtml() in one [data-view] box (map=drawn keeps it a drawing), which is what F7's Done-when line about the fixture page needs; added samples for landDefsSvg() with worldPlateSvg() and placeLabels(), glanceHtml with keys and jumps, moreTriggerHtml; the dayCardExtrasHtml sample now sits in a day card header, the only place it is displayed.

OBSERVATIONS (not judged as defects)
- With a day card open at desktop width the harness reports clipped-text for the classic photo credit chip (a.td-activity-photo-credit), which classic truncates by design. Ruling R16 exempts only small targets inside classic cards.
- In the gallery the interactive world plate is drawn about 40 px wider than its 720 px box on each side at desktop width; I did not look into it (F7's file, being finished).
- Under the frozen clock Leaflet tiles never become active, so after a zoom the previous zoom level's tiles are not pruned in tool shots.

HOUSEKEEPING AND DISCLOSURE
- No git command, no deploy, no migration, nothing built into dist/, the dev server on 5287 untouched (answers 200).
- One of my cleanup commands (cd into my scratch folder, then rm -rf ./*) was refused by the harness safety check because the target of the relative glob could not be resolved; it did not run and deleted nothing. I did not retry that form. At the end I removed my two scratch folders by their full paths (rm -r /tmp/f13b-shots /tmp/f13b-probe), which went through. They held screenshots with the owner's captured cards and a one-off probe script; both are gone. No owner data was copied into public/, js/, css/ or a test file (the new test reads the baseline only for counts and hook names and skips itself when the folder is missing).
- The probe loaded the fixture page in headless Chrome outside shoot-app, with every Supabase host unresolvable; see the last Done-when line for what it attempted.

### From: F9 app shell (status partial)
Requests:
- F0 steward (js/views/boundaries.test.js, ruling R4): remove `'js/main.js': { max: 1, owner: 'F9' }` from PENDING.smoothScroll. The back-to-top button now uses scrollBehavior() from js/lib/motion.js; RULES_STRICT=1 lists the entry as stale.
- Integrator or orchestrator (js/lib/square-mode.js, owned by no task): blueprint 4.5 wants a comment at STORAGE_KEY and QUERY saying the boot script in index.html copies both. The index.html side is done; I did not touch square-mode.js.
- F10 (js/components/dashboard.js, dashboard-views.js): (1) renderSkeleton() should emit the two blocks described in notes; the rules are already inline in index.html. (2) The static skeleton still contains `.dashboard-merged` inside the hidden classic block, so your guard `app.querySelector('.dashboard-merged, .dv-root')` keeps it on a first paint. (3) main.js calls `renderAtlasRoute()` with no arguments, after its own check; a throw from it is logged and answered with navigate('/'). (4) Keep the file name dashboard-views.js: the precache matches the chunk name. (5) F13b's check `--view <id>` on '#/' still fails view-not-rendered until you wire dashboard.js.
- F12 (js/settings/settings-page.js): main.js calls `renderSettings({ reload })` after ensureSignedIn({ requireOnline: false }) and a check that the route is still /settings. A throw from renderSettings replaces the page with the error card, so handle your own recoverable errors. Keep the file name settings-page.js for the precache.
- View builders and F10: the view skeleton's frame copies what `.dashboard.container` gives `.dv-root` today (max-width 1200px, 80% from 1024px, padding 16px 0). If a skin lays out the dashboard root differently, send me the numbers; one inline rule in index.html, which can be keyed by html[data-view-pref="<id>"], will mirror it.
- F13b (previews/tools): the view chunks are still named view-*.js. `--view <id>` on '#/' fails view-not-rendered until F10. A real service worker cannot be tested on `vite preview` (see notes); your simulated offline is the right tool there.
- F11a (js/components/trip-detail.js): for information, a full `capture-baseline.mjs --check` at 19:41 UTC showed the six trip captures differing from the baseline by a tabindex attribute on the four tab buttons. Nothing from main.js shows in the diff.
- Orchestrator (ruling on public/sw.js, which blueprint 4.6 says needs no change): `vite preview` answers every request with `Vary: Origin`. The worker's `caches.match(event.request)` then misses the requests Chrome sends with an Origin header (the crossorigin entry script and stylesheet), so on vite preview a controlled page cannot load offline. This predates my edits. A host that does not send that header is not affected. If you want it hardened, the change is `caches.match(event.request, { ignoreVary: true })` in handleAsset; I did not make it.
Notes:

Status is partial for one reason: 'no change of shape when the page arrives' needs F10 and the real views. Everything else is done and proven.

API AND SHAPES LATER BUILDERS READ

1. Boot attributes set by index.html before first paint: `html[data-view-pref]` (departures, concierge or atlas; anything else reads as atlas), `html[data-motion="reduce"]` when trippy-motion says so, `html[data-square-mode="on"]` by the same rule as square-mode.js.

2. Skeleton markup in index.html, which F10's renderSkeleton() should repeat without the outer wrapper:
   - `<div class="app-skel" id="app-shell">` holds two blocks.
   - Classic block: `<div class="dashboard container app-skel--classic">` with today's `.dashboard-merged` markup inside, unchanged.
   - View block: `<div class="app-skel--view">` with five children, each also carrying `skel-shimmer`: one `.app-skel-head`, one `.app-skel-lead`, three `.app-skel-row`.
   - Which block shows depends only on `html[data-view-pref]:not([data-square-mode="on"])`, not on `.has-session`, so the same two blocks work when drawn by JS after a sign-in. `.has-session` only shows the static wrapper.
   - Sizes: head min(280px, 70%) by 36px; lead 240px high, 300px from 768px; rows 76px with a 12px gap.
   - The view block deliberately has no `dashboard container` classes: the square rule `[data-square-mode="on"] .dashboard.container { display: flex }` would otherwise show it in square mode.

3. main.js behaviour:
   - startUserSession(userId) runs hydrateProfile(), adoptUser(userId), syncPrefs() in that order without awaiting. It is called in boot() before start(), not after as the blueprint's line reference suggests, so that adoptUser can reset another account's prefs before the first route picks a view. It is also called in onUserChanged() for both a sign-in and a late session, before reloadCurrentRoute().
   - hydrateProfile() resolves with the row or null, never rejects, drops the result if the user changed while it was out, and hands its promise to trackProfileFetch(). It does not feed checkProfile's memo.
   - Boot preload: `preloadActiveView()` whenever a session is stored (also in square mode, as R1 words it). `import('./components/dashboard-views.js')` only when the boot route is '/' and square mode is off.
   - handlePrefsChange: calls updateNavLinks() when `view` changed, for either origin. For origin 'remote' it rebuilds only when shouldReloadForRemotePrefs says so.
   - 'touched' means a pointerdown, keydown, wheel or touchstart since the last hashchange. Wheel and touchstart are my addition, so a scrolled page is not rebuilt.
   - 'busy' means any of: `dialog[open]`, `[aria-modal="true"]`, `.modal-backdrop`, `.td-edit-mode`, `.td-activity-card--editing`, `.td-chat-drawer--open`, `.td-alt-panel`, `[data-map-full="on"]`; text in `.td-chat-input`; a focused text field, select or contenteditable. A new kind of open panel needs one of these hooks to be protected.
   - Sync triggers: `online` calls syncPrefs(); `visibilitychange` to visible calls syncPrefs({ minIntervalMs: 60000 }) at top level, not inside the service worker registration.
   - The Settings error card: h1 'Settings', one line, and `[data-action="retry-settings"]`, which reloads the page when online and re-runs the route when offline.
   - main.js uses a plain named import `{ renderNav, updateNavLinks }`; F8's export landed during the wave. On a square flip the subscriber restores focus to the element with the same id inside #app-nav (F8's `#square-toggle` has one).

EDITS BEYOND THE LETTER OF THE BLUEPRINT (all in my files)

- main.js, the unhandledrejection handler. My offline run hit a real reload loop: two chunk imports failing in one page load made the old logic reload about every 350 ms, because the second failure cleared the flag and re-armed the reload. It now reloads at most once per 10 s burst of failures and never when navigator.onLine is false. The 'chunk-reload' key and its meaning for registry.js and the harness are unchanged. The trigger I saw (the old nav importing admin-repository with no catch, twice per load) is gone with F8's new nav, but the loop was open to any pair of failures.
- main.js, clearOfflineCopiesIfSignedOut() also calls clearProfileSummary(). A session that ended while the app was closed never reaches onUserChanged(null), and the summary holds a name, home and nationality.
- vite.config.js: the plugin now reads the bundle in writeBundle instead of generateBundle. The shared styles module is a CSS-only chunk that Vite drops late, and the old hook listed a styles-*.js file that is never written. Nothing listed is missing now.
- main.js is 708 lines (was 506); I own no other file to move code into.

THINGS THE ORCHESTRATOR SHOULD KNOW

- Until F10 lands, a signed-in start at phone or desktop size shows the view-shaped skeleton and then the classic dashboard. That is the wave order, not a defect to file.
- Editing vite.config.js made the shared dev server restart itself three times; it answered again within seconds each time. I did not stop or restart it myself.
- When stopping my preview server, a `pkill -f` pattern also matched my own shell. I checked afterwards: only my preview on port 5391 went down; the dev server on 5287 is still listening and answers 200.
- On a first-launch offline start the app's own fonts under /fonts are not in the cache (they are cached at run time, not precached). This predates my edits.
- Nothing of mine remains in /tmp except the build in /tmp/trippy-build-f9. No git command, no deploy, no request to the real Supabase project.

### From: gate G2 integrator (green True)

Edits:
- js/views/boundaries.test.js (for F0 steward): Removed the four stale PENDING entries the strict run named: motionQuery js/components/nav.js, smoothScroll js/main.js, smoothScroll and clockText js/components/trip-detail.js. No rule loosened.
- js/views/fixtures/dashboard-models.js (for F0 steward): Ruling R13: weather conditions are now label-table values (Mostly sunny to Sunny, Partly cloudy to Pt. Cloudy, Mostly clear to Clear, Light rain to Rain).
- js/views/fixtures/trip-models.js (for F0 steward): Ruling R13: day rows use Clear in place of Mostly clear, and the glance weather note reads 'Clear, typical for late March'.
- js/views/contract.js (for F0 steward): Comment only: the example for TypicalWeather.condition is now a real weatherLabel() value.
- js/views/fixtures/models.test.js (for F0 steward): One new test: every fixture weather condition and glance weather note is a label weatherLabel() can return. No existing fixture test pinned the old strings.
- js/views/fixtures/stub-view/stub.css (for F0 steward): Ruling R16 plus the F5 and F11a requests, CSS only (markup untouched, 3 to 57 lines): every stub control gets a 44 by 44 px minimum and a face that reads in both themes; the More dialog gets theme colours; the bar keeps one row (below 640 px only More stays, the title wraps); the cover keeps a 16 to 9 box. Stub shots now pass small-target and pinned-chrome for the stub's own controls.
- js/components/entry-card.js (for FX): Ruling R5: imports TICKS_EVENT from js/data/tick-store.js; the local literal is gone.
- js/lib/journey.js (for FX): F4's request: the flight route splitter accepts the two-character arrow '->', so routeEnds({ route: 'Lisbon (LIS) -> Madrid (MAD) -> Vienna (VIE)' }) gives Lisbon, Vienna and via MAD.
- js/lib/journey.test.js (for FX): One new case for the '->' route, written first and seen failing. Existing cases untouched.
- js/components/trip-landing.js (for F11a): showTab moves the roving tabindex only on a tab row that already has one, so a row that was never bound (square mode) keeps the classic markup. 631 lines.
- js/components/trip-detail.js (for F11a): (1) bindTabs skips bindTabKeys in square mode, so the square trip page equals the baseline again. (2) wrapChildrenIntoDeck is a static import in place of two dynamic imports: the bundler left the function out of every build, so a built app never paged the Spending panel or the Discover tab in square mode (also true of dist from 17 Nov, g0 and g1). 3,621 lines.
- js/components/trip-landing.test.js (for F11a): Four new tests for showTab and bindTabKeys on a classic tab row, including the never-bound row. The key one was seen failing first. 485 lines.
- js/views/shared/trip-map.js (for F7): destroy() resets the selected day before its closing render, so the view's caption stays back, no 'Show all days' button is left and data-map-focus is 0 (proved in a browser on the fixture page). JSDoc now says points must be passed on every first mount.
- js/views/shared/trip-topbar.js (for F6): JSDoc only: topbarHtml's menuKeys now says to leave it out for the previews' bar, because a bar key not listed there keeps its button at every width and overflows a phone bar.
- previews/tools/shoot-app.mjs (for F13b): (1) --full: a page that is not in square mode has the square layout pinned off before the capture. Chrome's full-page capture flashed a 1 by 1 px viewport, the app read it as a square phone and rebuilt the route twice, and three of four full-page view shots showed the loading skeleton. (2) Header: the stub is no longer a small-target exception. 794 lines.
- previews/baseline/trip-phone.html, trip-phone-scrolled.html, trip-desktop.html, trip-desktop-scrolled.html (with their png files and capture-info.json) (for F13b (ruling R7)): Re-recorded on the gate's instruction after every differing line was attributed to the planned tabindex diff. capture-info.json holds the same values as before.
- previews/baseline/README.txt (for F13b): Added a section 'Re-recorded since the first capture' recording the G1 dashboard re-record and this G2 trip re-record with the expected diff, which answers the checker's point that no expected diff was written down in the tree.

Open points:
- [F5 / F13b] (ruling) js/views/shared/credits.js, previews/tools/shoot-app.mjs: Links inside a sentence fail small-target on every view-mode trip page: the foot line's Wikimedia Commons, Openverse and Pexels links (plus OpenStreetMap when the map is on the page), 111x14 to 125x16 px. Every '#/trip/:id --view stub' and fixture:trip shot exits 1 on this alone, and fixture:gallery has 8. Rule one way: shoot-app exempts inline links with sibling text, or F5 rebuilds the foot line as 44 px items.
- [F11a (orchestrator to confirm)] (ruling) js/components/trip-detail.js: TASKS F11a allows the tab ARIA diff 'with no view (square mode, or a forced load failure)'; the gate text says the square captures must be equal. I followed the gate: square mode binds no tab keys and no roving tabindex. To reverse, remove the isSquareMode() test in bindTabs and re-record trip-square and trip-square-day2.
- [F13b / F11a] (ruling) previews/tools/shoot-app.mjs: Still open from the builders: whether clipped-text inside classic section and day cards counts on a view-mode trip page (R16 names small-target only; the classic photo credit chip a.td-activity-photo-credit is truncated on purpose), and whether classic controls under 44 px outside those cards count.
- [F13b] (ruling) previews/tools/shoot-app.mjs: New, same family: with the Spending tab open on a view-mode trip page the shot fails banned-glyph for stored plan text printed by the classic panel (U+2014 in 'distance traveled—the cheapest scen...'). That is trip data, not UI copy. Rule whether banned-glyph counts inside classic panels.
- [F13b] (ruling) previews/tools/shoot-app.mjs: The tool is at 794 of 800 lines after the --full fix. The next addition needs the split F11a suggested (the in-page check functions into their own file under previews/tools). Say whether F13b does it before wave 3.
- [F9] (ruling) js/main.js: Line 45 `if (hasLocalSession()) preloadActiveView();` also runs in square mode, so a square device downloads a view chunk it never draws (the baseline tool refused a view module on both square page loads). R1 quotes this exact call, so I did not change it. Rule whether to add `&& !isSquareMode()`, as the dashboard-views import two lines below already does.
- [F4] (ruling) docs/redesign/TASKS.md: Hong Kong cost reads 'about S$1,099 per person', not the S$1,090 in the Done-when line (6,347 HKD at the app's static rates is 1,098.5; the classic dashboard shows the same S$1,099). Accept S$1,099 or have F2 change the rate table. The 'a human has read and found true' line still needs a person's sign-off.
- [F4 / F10 / F11b] (ruling) js/lib/trip-overview-model.js: An entry check passed as null reads 'Checking', not 'Could not check', while blueprint 4.1 step 6 tells the controller to set a timed-out summary to null. Controllers must pass { reason: 'failed' }; put that in HANDOFFS or correct the blueprint line. Also accept or reject: sections.past is ordered by start month then later end, forced by the F0 rule, not strictly 'latest end first' (blueprint 2.3).
- [F11b / F7] (ruling) js/components/trip-landing.js, js/views/shared/trip-map.js: Nothing lets a view ask for tripMapHtml options (fullButton: false, its own captionId). Decide the handshake (for example attributes on the map slot) and tell F13b; the fixture page uses the defaults until then. Also plan a split: trip-landing.js is 631 lines before F11b adds the map and tab slots, refreshLanding, the role query and the tick listener.
- [F6] (defect) js/views/shared/day-index.js: typicalText lowercases only the first letter of the condition, so the real labels 'Pt. Cloudy' and 'Pt. Sunny' print as '5 to 14°C typical, pt. Cloudy'. Decide the wording (spell out 'partly cloudy', or keep the label unchanged) and add the case to day-index.test.js; its own test still feeds 'Mostly clear', which weatherLabel() never returns.
- [F6] (defect) css/views/shared/trip.css: The bar has min-height only, while the tab row's sticky top and every offset assume --tv-bar-h (56 px). A title over about 50 characters on a phone grows the bar and it (z 110) covers the top of the pinned tab row (z 109). Not fixed: needs a design choice.
- [F7] (defect) js/views/shared/trip-map.js: Tab order in the map does not follow the visual order: 'Open full map' sits top left but is the last tab stop, after the zoom buttons and the attribution link, because the button comes after the stage in tripMapHtml's markup.
- [F13b (and VC1 Atlas)] (defect) previews/tools/render-fixture.js: Line 283 draws the world plate sample with a fixed cssW of 720 inside a max-width 720 px box. At 390 px the plate is about 358 px wide, so the 13 interactive pins measure 20x20 px and fixture:gallery phone shots report 21 small-target failures (8 inline links plus 13 pins); desktop reports 8. cssW must be the width the plate is really drawn at; the Atlas view must do the same per width.
- [F9] (defect) public/sw.js: Not re-run by me; carried from the checker. '#/settings' does not open offline under the built service worker on vite preview from a fresh install, but does on a server that sends no Vary: Origin. The checker traces it to the precache lookups in sw.js as it was before the redesign (file unchanged); it suggests the cache matches for hashed assets should ignore Vary.
- [F11a] (defect) js/components/trip-landing.js, js/components/trip-detail.js: Minor. showTab and bindTabKeys now have tests, but markActiveDay, pdfProgress, menuTriggerFor, syncSectionJumps, the delegated listener, jumpToSection and jumpToDay still have none. The builder's browser proof (/tmp/f11a/prove.mjs) is outside the tree and its unscoped menu selectors now match F8's nav dialog first; scope them before reusing it in F11b.
- [F10 / F9 / F13b (gate G3)] (defect) js/components/dashboard.js, previews/tools/shoot-app.mjs: Expected until F10 lands; re-check at G3. '#/' and '#/atlas' with a view print view-not-rendered (the page is the classic dashboard, and '#/atlas' highlights Trips). On the gate build '#/atlas --view atlas' also prints style-drift: probe outline-style groove at boot, dotted after the switch. F9's 'no change of shape when the page arrives' and F13b's --task picker wait for the same gate.
- [F2 / F1] (defect) js/data/trip-repository.js, js/views/registry.js: Optional requests left for the owners, not acted on: export TRIP_LIST_SELECT (app-fixtures.test.mjs reads it from the source text with a regular expression), and export the registry's healing-reload rule so trip-landing.js viewLoadHeals() need not repeat it.
- [a person] (ruling) /tmp/f13a: /tmp/f13a (wave 0, about 96 MB, the owner's real trip captures) is still in /tmp; its builder asked for a person to delete it and I did not remove another task's folder. Also still there with no owner data: /tmp/f11a (F11a wants prove.mjs for F11b), /tmp/f11x, /tmp/fx-scratch, /tmp/trippy-build-*. Nothing of mine is left in /tmp.

Notes:

Gate G2 is green: B1 to B3 pass and B4 to B8 hold after my edits.

B5: trip-detail.js defines no weather helper and no normaliseTransport (it imports weatherText from js/lib/weather.js and normaliseTransportExtras from js/lib/journey.js); 3,621 lines against 3,696.
B6: 31 modified existing files, all in the owner table or package.json / package-lock.json. The three modified existing test files (currencies, trip-repository, locale) keep every case; the only removed lines are two import lines in locale.test.js.
B8: the owner's display name, user id and the seven fixture trip ids occur nowhere under public/, js/, css/ or in index.html.

Needs a person:
- Square mode in production. The built app has never paged the Spending panel or the Discover tab in square mode: the bundler dropped wrapChildrenIntoDeck from the build, in dist of 17 Nov as well as g0 and g1. It is fixed in the tree and proved on the gate build, but it reaches the Titan 2 only with the next deploy. I did not deploy.
- /tmp/f13a still holds the owner's trip captures from wave 0 (see the last failure entry).

Steward decisions:
- Declined, F5's 'contract notes' (planPatch, pickFailedText, the credit tokens): contract.js holds types only; these are API notes for HANDOFFS.
- Declined, F5's observation that the stub moves 19 of 34 elements on late data: the stub is contract-minimal and reserves no space by design.
- Accepted under R9: Oslo, Bergen and Singapore in world-map.test.js are public city pins, not copied plan rows.
- No change needed on F11a's question to F4: trip-overview-model.js and actionAvailability agree that a failed plan with days keeps Reader view; the 'failed' fixture has no days, so it lists Delete only.
- F8 already hides the nav under html[data-trip-view] below 1024 px.

What to look at in /home/dmgadmin/travel/dev/previews/gates/g2-shots/ (most folders show the owner's real trips):
- a-preview/, a-preview-menu/, a-dev-menu/: the classic dashboard under the new nav on the gate build and on dev, and the avatar menu open (a sheet on the phone, a popover on desktop). Check the wordmark tiles in the light theme.
- b-trip-stub/ and b-trip-stub-full/: the real trip route with the stub view, phone and desktop, dark and light. The bar is one row with a visible Trips link, and the stub landing sits above the classic Flights, Entry requirements and Where to Stay cards and the ten day cards. The stub is plain on purpose.
- b-trip-stub-tab-spending/: the Spending tab chosen in view mode; the classic panel shows under the landing.
- c-trip-classic-dev/, c-trip-classic-preview/: the forced-classic trip page with the toast 'That view could not load, so this is the standard layout'. Byte equality with the baseline is proved by the check, on dev and on the build.
- d-dev/, d-preview/: '#/settings' is a heading-only page until F12, and '#/atlas' lands on the classic dashboard until F10. No skeleton stays up.
- e-gallery/: the four full-page gallery shots plus viewport shots desktop-dark-at-9000 to 12380 of F6's and F7's sections. All 57 samples render, none empty, none threw, no clipped text. The world plate looks about 26 px wider than its box on each side.
- f-fixture-trip-stub/, f-fixture-trip-stub-live/: the full trip screen on the fixture page for the stub view; on desktop the tab list is docked in the bar and the map sits in the between slot.
- baseline-before-g2/: the four baseline html files as they were before the re-record.

### Open minor gaps found by the wave 2 checkers (for the standing owners)
- [F4] (minor) Done-when line 3 is not met to the letter: the Hong Kong cost reads "about S$1,099 per person", not "about S$1,090". This is a wrong figure in TASKS.md (taken from a preview mock), not a code defect. Needs a ruling: accept S$1,099, or have F2 change the rate table.
  Evidence: Model built from previews/fixtures/trip-hk.json (now 2026-11-19T10:10+08:00): 10 days, 61 stops, "1 of 4 ready", costText "about S$1,099 per person, activities only. HKD 6,347", budget HKD 17,900 (1,790 x 10, per person), about S$3,098. js/data/currencies.js:4,6 has SGD 1.35 and HKD 7.8, so 6347 / 7.8 * 1.35 = 1098.5. The classic app already shows this figure: `grep -rlo "1,099" previews/baseline` hits dashboard-desktop.html and four trip captures. F3's accepted notes (HANDOFFS.md line 553, ruling R14) also give "about S$1,099". Pinned in js/lib/trip-overview-model.owner.test.js:42.
- [F4] (minor) Done-when line 4 ("a model that a human has read and found true") still lacks a person's sign-off. The pinned values themselves hold up against the raw rows.
  Evidence: js/lib/trip-overview-model.owner.test.js:33-34 says "a person has yet to confirm them". My own recount from the seven raw rows matches the pinned table for stops (61/103/103/44/88/76/85), cost sums, days with a thumb and photo counts, areas and areas with a photo, tip totals, weather ranges, pace, interests and the imported flag. Map points differ from the raw coordinate count only for Genting (39 of 40) and Melbourne (84 of 85), which fits the 300 km rule dropping one stop each. Dashboard card and trip model also agree on readiness, title, cost, dates and weather for all seven plans, and on the route for the three plans that were the next departure, when both are built 20 days before depart
- [F4] (minor) Hand-off trap for F10 and F11b: an entry check passed as null reads "Checking", not "Could not check". Blueprint 4.1 step 6 tells the controller to set a timed-out summary to null. A controller that follows it would leave the row on "Checking" for good; it must pass { reason: 'failed' }.
  Evidence: js/lib/trip-overview-model.js:102 (`entry ?? 'checking'`) and js/lib/readiness.js:252. Probe: buildTripOverviewModel with entry null gives entry status "Checking"; with { reason: 'failed' } it gives "Could not check". The JSDoc at dashboard-model.js:209 and trip-overview-model.js:295 lists the accepted values, but HANDOFFS.md does not yet carry a note for F10 or F11b.
- [F4] (minor) sections.past is ordered by start month (newest first), then by later end, not strictly "latest end first" as blueprint 2.3 says. The F0 rule forces this.
  Evidence: js/lib/dashboard-model.js:48-51 (comparator `latest`). js/views/fixtures/shape.js requires "pastByMonth: must hold sections.past in the same order", which a pure latest-end order cannot always satisfy. Test "keeps a month together when a plan that started in the month before ends later" in dashboard-model.test.js pins the choice. The owner's 16 past plans come out the same either way.
- [F4] (minor) One helper test file was not written first, and two test files are over the 400-line target (under the 800 cap).
  Evidence: The builder's report admits js/lib/trip-overview-model.parts.test.js was written minutes after its helpers. `wc -l`: dashboard-model.test.js 437, trip-overview-model.test.js 450. The three source files are 265, 356 and 215 lines.
- [F11a] (minor) The builder's browser proof cannot be reproduced as written on the current tree. It is a scratch file outside the tree, and its unscoped menu selectors now match F8's new nav dialog first. This is a defect in the proof script, not in the trip page.
  Evidence: `node /tmp/f11a/prove.mjs` gave 25 PASS, then `FAIL [phone] Share from the menu ... [false body]`, then `TimeoutError: Waiting for selector dialog[data-menu][open]`. A DOM dump showed two menus on the page: `auth-menu:menu:closed:in-wrap=false` and `stub-more-menu:menu:closed:in-wrap=true`. With the five selectors scoped to `.td-wrap` in a scratch copy, the same script printed `67 of 67 checks passed`.
- [F11a] (minor) `capture-baseline.mjs --check --only trip` exits 1 and no expected diff is recorded anywhere in the tree. The Done-when line allows the tab ARIA difference, but ruling R12 calls any difference a defect, so gate G2 needs the orchestrator to accept it and re-record the six trip captures (or F13b to add an allowance).
  Evidence: `node previews/tools/capture-baseline.mjs --check --only trip` -> `check FAILED: 6 of 6 html files differ`, exit 1; the first two attempts exited 2 because the dev server reloaded mid-capture. All six files differ only in lines 6 to 9: `tabindex="0"` on the Plan tab and `tabindex="-1"` on the other three. After removing those with sed, `cmp` reports every file identical to previews/baseline. `grep -n -i 'tabindex|expected' previews/baseline/README.txt previews/tools/capture-baseline.mjs` finds no allowance.
- [F11a] (minor) The page behaviour this task added in the DOM has no test in the tree: `showTab`, `bindTabKeys`, `markActiveDay`, `pdfProgress`, `menuTriggerFor`, `syncSectionJumps`, the delegated listener, `jumpToSection` and `jumpToDay`. The task's "Tests first" line asks only for the pure parts, so this is not a miss against the task; a regression here would only be caught by a browser run.
  Evidence: js/components/trip-landing.test.js imports only notesHtml, assemblePlanPanel, assembleSidePanels, assembleLandingWrap, actionAvailability, tripActions, shouldJumpToToday, openSectionFrom, nextTabIndex, the two skeletons, statusCardHtml, buildLanding and interimModel (lines 4 to 7). The DOM half is covered only by /tmp/f11a/prove.mjs.
- [F11a] (minor) js/components/trip-landing.js is already 628 lines, over the 400-line guideline and under the 800 limit, before F11b adds the map and tab slots, refreshLanding, swapLandingCover, the role query and the tick listener.
  Evidence: `wc -l js/components/trip-landing.js` -> 628. TASKS ground rule 5: new files stay under 400 lines where possible and never go over 800.
- [F7] (minor) destroy() leaves a selected day's caption on the page with a dead "Show all days" button. destroy() first puts the view's caption back, then its closing render() writes the day caption again because `day` is never reset; data-map-focus also stays on the day.
  Evidence: /home/dmgadmin/travel/dev/js/views/shared/trip-map.js line 612 restores caption.base, line 620 calls render() -> syncCaption() with day still set. Chrome on render-fixture.html?view=stub&screen=trip&fixture=upcoming: handle.focusDay(3); handle.destroy() -> caption text before and after both 'Day 3, Sun 21 Mar. Majorelle garden and Gueliz: 3 stops in order.Open day 3Show all days', data-map-focus '3', data-map-state 'idle'; clicking the caption's [data-map-day="0"] afterwards changes nothing (listeners aborted). Fix: set day = 0 before the final render().
- [F7] (minor) mountTripMap(el) without opts.points hides a node that tripMapHtml() drew with points. The JSDoc marks points as optional, so a controller that mounts without repeating the points gets an empty, hidden map. F11 should be told that points is required in practice, or the mount should not go empty when the option is absent.
  Evidence: trip-map.js line 285 `let points = usablePoints(opts.points)`, line 288 status 'empty', line 376 `el.hidden = status === 'empty'`. Chrome: after destroy(), mountTripMap(el, { points: undefined }) on the node that showed 21 stops -> getState().status 'empty'.
- [F7] (minor) Tab order inside the map does not follow the visual order: "Open full map" sits top left but is the last tab stop, after the zoom buttons and the attribution link, because the button comes after the stage in the markup.
  Evidence: Chrome, live map on the fixture page: tab stops inside [data-trip-map] in DOM order are ['Zoom in', 'Zoom out', '© OpenStreetMap contributors', 'Open full map']. Markup order in tripMapHtml(), trip-map.js lines 227-232 (`</div>${full}</div>`); position from maps.css line 131 (.tv-map-full top/left).
- [F7] (minor) Ruling R9 (steward's call): world-map.test.js uses three real places that also occur in the owner's rows, with their public coordinates: Oslo, Bergen and Singapore. They are generic city pins, not a copied plan, and the task text itself asks for "Singapore, 3 plans"; the rest of the file uses places that do not occur there.
  Evidence: /home/dmgadmin/travel/dev/js/views/shared/world-map.test.js line 232 pin('Oslo', [59.9, 10.7]), line 294 'Bergen' [60.39, 5.32], line 259 'Singapore' [1.3521, 103.8198]. A script that only printed booleans found the names 'Oslo', 'Bergen', 'Singapore' and the strings '60.39', '1.3521', '103.8198' in previews/fixtures/*.json ('5.32' also matched but is too short to count; Oslo's 59.9 and 10.7 did not match).
- [F6] (minor) A split whose bar keys are not also in the menu overflows the phone bar, so More and some buttons sit off-screen. The file header documents "in the bar only: shows at every width", but the JSDoc of topbarHtml does not, and the builder's own test table calls this split "the previews: three in the bar, the rest in More". The default split (menuKeys left out) is correct at all five widths. Suggested: a hand-off note to the three view builders (leave menuKeys out to get the previews' bar), or a small CSS guard for bar-only buttons below 640 px.
  Evidence: Throwaway Chrome probe (deleted) on fixture page ?screen=baseline&view=stub, bar built with topbarHtml(TRIP_FIXTURES.editor, { barKeys:['share','pdf','edit'], menuKeys:['read-view','regenerate','delete'], tabsSlotFrom:1024 }) at 390 px: controls Trips@16-96, Share@208-295, Export PDF@303-424, Edit trip@432-532, More@540-626; document scrollWidth minus clientWidth = 236 px; bar height 71.4 px against --tv-bar-h 56 px. Screenshot showed "Export P" cut at the screen edge. Same probe with { barKeys: all six keys } and docked tabs: bar overflow 123 px at 1024 and 171 px at 1280 and 1440, bar height 73.8 to 103 px, Delete trip@1382-1505 on a 1440 px viewport, More hidden by data-more="narrow". js/
- [F6] (minor) The bar has min-height only, while the tab row's sticky top and every offset assume --tv-bar-h (56 px). A long title on a phone grows the bar past 56 px and the bar (z 110) then covers the top of the pinned tab row (z 109). Titles up to about 50 characters are fine.
  Evidence: Same probe, default split, 390 px: 33-char title gives bar 56 px (2 lines); 49 chars gives 56 px (3 lines); a 71-char multi-city title gives 71.4 px (4 lines); 83 chars of four 20-letter words gives 133.8 px. css/views/shared/trip.css: .tv-bar has min-height: var(--tv-bar-h) (line 57); the tab row has top: calc(var(--tv-top) + var(--tv-pinned-h) - var(--tv-tabs-h)) (line 172).
- [F6] (minor) trip-reset.css holds two rules beyond the bare list of blueprint 8.1 and 8.3, and the tab row's z-index is one under the blueprint's value. The builder disclosed all three and each sits inside a listed item, so this is a deviation from "exactly", not a defect.
  Evidence: css/views/shared/trip-reset.css: box-shadow: var(--tv-day-shadow) on the hovered day card (part of "no lift"); .td-edit-bar ~ .td-day-grid ... > .td-day-card-header moved down by --tv-edit-h, a fixed 52 px set in trip.css. css/views/shared/trip.css:173: z-index calc(var(--z-sticky) + 9) on > .td-tabs, where blueprint 8.3 says + 10 for both pinned elements. Measured: edit bar at 118 px (phone) and 64 px (desktop), open header 60 px below it.
- [F8] (minor) Below 480 px the bar without an avatar (signed out, shared link, unconfirmed session) hides the Trips link with CSS, while blueprint 4.3 says Trips is drawn always. The pure builder still emits it and the wordmark still leads home, so nothing is unreachable; it needs acceptance or a ruling, not a fix now.
  Evidence: /home/dmgadmin/travel/dev/css/components/nav.css:217-218 `@media (max-width: 479px) { .app-nav--bare .nav-links { display: none; } }`. My Chrome run, signed out at 390, 360, 320 and 416x416: visible links = [] (at 1280: ["Trips*"]).
- [F8] (minor) Below 360 px the TRIPPY flap cells are hidden for every state, including signed in, where they would still fit. Blueprint 4.3 asks for a static TRIPPY wordmark; on the smallest phones only the plane remains (still a 44 px home link).
  Evidence: /home/dmgadmin/travel/dev/css/components/nav.css:222-223 `@media (max-width: 359px) { .nav-logo-flaps { display: none; } ... }`. My Chrome run signed in at 320 px: flaps display none, logo 44 px wide, links end at x=164, avatar starts at x=266 (about 100 px free).
- [F8] (minor) The Atlas link follows activeViewId() only, so it is also drawn when the atlas view failed to load and the classic dashboard is on screen. This matches the spec for navLinksHtml (viewId === 'atlas'), so it is a note for F10/F9 (the #/atlas route must cope with the fallback), not an F8 defect.
  Evidence: `node previews/tools/shoot-app.mjs --fixtures sample --route '#/' --view classic --viewport desktop --click '#auth-user-toggle'`: shot shows 'Trips Atlas' in the bar above the classic dashboard (view module blocked: 1). /home/dmgadmin/travel/dev/js/components/nav.js:55 and :113.
- [F8] (minor) Stale pending entry in the boundaries rule test for nav.js (the reduced-motion read left with the city cycling). Chore for the F0 steward or the gate integrator (rulings R4, R20); the builder reported it.
  Evidence: `RULES_STRICT=1 npx vitest run js/views/boundaries.test.js` prints: "js/components/nav.js: motionQuery allows 1, the file now has 0. Lower or remove the entry (owner F8)."
- [F9] (minor) Done-when line 4 is only half provable in wave 2: "no change of shape when the page arrives" cannot hold until F10 lands. Today the view-shaped skeleton is followed by the classic dashboard on #/. The skeleton itself is correct. Re-check at G3.
  Evidence: `node previews/tools/shoot-app.mjs --server dev --fixtures sample --route '#/' --view atlas,stub` gives `FAIL view-not-rendered: asked for atlas, the page has no view root (classic)` on both shots. js/components/dashboard.js:787 keeps the static skeleton (`if (!app.querySelector('.dashboard-merged')) app.innerHTML = renderSkeleton()`) and then draws the classic page. Same cause on the preview build: `--server preview --route '#/atlas' --view atlas` reports `style-drift: probe outline-style: groove at boot, dotted after the switch`, because dashboard.js never loads the view after a remote switch. On the trip route the same check passes for all three views. With the entry script held back on t
- [F9] (minor) The builder's claim that `#/settings` opens offline under the build's real service worker does not reproduce on `vite preview` from a fresh install. It does reproduce on a server that sends no `Vary: Origin`. The cause is in public/sw.js as it was before F9 (the file is unchanged) and affects every precached chunk, including the entry. F9 owns sw.js; a ruling is needed on whether to add `ignoreVary` or accept.
  Evidence: `curl -sI http://127.0.0.1:4391/assets/index-YNS4Ky1E.js` on `vite preview` returns `Vary: Origin`. After the worker cached all 35 PRECACHE_ASSETS and the server was stopped, a reload failed with `FAILED net::ERR_FAILED script .../assets/index-YNS4Ky1E.js headers={"origin":"http://127.0.0.1:4391",...}`, and the same for settings-page-i6Z9KibG.js and settings-page-x1XGuNl0.css; the page stayed on the skeleton with an empty nav. public/sw.js:122-123 (`handleAsset`: `caches.match(event.request)`, no ignoreVary) misses because the precached request carries no Origin. The same build served by a plain Node static server with no Vary header: `ok server stopped: #/settings opens from the worker's ca
- [F9] (minor) Blueprint 4.5 asks for a comment in both places that hold the square-mode query. index.html has it; js/lib/square-mode.js does not. The file has no owner in this wave, and the builder raised it as a request.
  Evidence: `git status --short js/lib/square-mode.js` is empty. js/lib/square-mode.js:13-19 (STORAGE_KEY and QUERY) do not mention index.html. The query string in the index.html boot script is identical to QUERY: `(min-aspect-ratio: 0.72/1) and (max-aspect-ratio: 1.12/1) and (max-width: 768px)`.
- [F9] (minor) The diffs of F9's own files hold four changes beyond the text of blueprint 4.4 and 4.6. All four checked out in the browser; the integrator should know they are there. (1) The unhandledrejection chunk-reload handler is rewritten: one reload per 10 s burst, never offline. (2) The vite.config.js plugin now lists assets in writeBundle, not generateBundle. (3) The #/atlas route checks square mode and the active view in main.js before importing the controller; the blueprint puts that check in renderAtlasRoute(). (4) The Settings error card's Try again reloads the whole page when online.
  Evidence: `git diff -- js/main.js` hunks at the unhandledrejection listener (CHUNK_RELOAD_KEY, CHUNK_BURST_MS) and at addRoute('/atlas'); `git diff -- vite.config.js` (writeBundle(options, bundle)). No reload loop on the build with chunks refused: trip chunk alone, trip plus view chunks, and auth-ui plus trip chunks each gave 2 page loads after 7 s and still 2 after 16 s; view chunks refused on the dashboard gave one reload and then the classic page. The built sw.js: 35 PRECACHE_ASSETS and 56 BUILD_ASSETS, every one on disk and no file on disk unlisted; the precache list is the old 23 plus the three view chunks, dashboard-views, settings-page, menu and their CSS.

## Rulings after wave 3 (gate G3 closed on 2026-11-21)

R36. Gate G3 is closed: 5,607 tests pass, the build passes (three view chunks, Leaflet in its own chunk),
     `capture-baseline.mjs --check` exits 0, the six picker images are in `public/img/views/`, and every route
     renders its view on the gate build with no page error.
R37. The final wave runs everything at once on disjoint files: each view on the real app (owners VA, VB, VC),
     one owner for all shared components and shared CSS (`js/views/shared/**`, `css/views/shared/**`: called
     "SH" below, it stands in for F5, F6 and F7), one owner for the dashboard controller (F10) and one for the
     trip page controller (F11). A view that needs a change in a shared component writes the request in its
     report and works around it in its own folder; it does not wait.
R38. The frozen stub view is exempt from the "moved" and "generating-hold" harness checks; they are proven on
     the three real views.
R39. Stored plan text (titles, venue names, notes the plan itself holds) is exempt from the glyph rules wherever
     it is shown, including the landing. Only UI copy written by the app follows them. Models do not rewrite
     stored text.
R40. Atlas view JS must come under the 25 kB gzip budget (it is 26.97 kB): move code that only the Atlas page
     needs behind the page's own dynamic import, or drop duplication. In-page links follow the order of the
     section cards: Flights, Entry, Stay.
R41. A fact that depends on late data (the profile summary, a briefing, the entry check) must sit inside a
     region the controller can patch; a view that draws such a fact outside a region (for example the route line
     in the Departures hero for a home-city plan) moves it into one.
R42. No independent checker in the final wave: each builder proves its own work on the real app
     (`shoot-app.mjs` on '#/' and '#/trip/<id>' with --fixtures sample and --fixtures owner) and the final gate
     looks once more.

## Requests and API notes from wave 3 (verbatim from the builders' reports)

### From: F6 pass: wording, bar height (status done)
Requests:
- VA, VB, VC (css/views/departures.css, concierge.css, atlas.css): do not set --tv-bar-h (it is measured and written inline on the wrap). Set --tv-bar-min-h for the bar's least height. Build --tv-pinned-h from var(--tv-bar-h) and var(--tv-tabs-h), never from a px literal, wherever the bar is pinned. Keep the phone bar to one row: default split, and hide .tv-bar-title below 640 px where your table shows no name in the phone bar. Use conditionPhrase(label) from js/views/shared/day-index.js for a weather condition inside a sentence.
- F11b (js/components/trip-landing-mount.js): no new call is needed. observeStuck(bar, { past: hero }) now also publishes --tv-bar-h on the wrap. Call it before observeStuck(tabs), and keep calling the returned cleanups on re-render and on destroy.
- F13b (previews/tools/fixture-trip-screen.js): no change needed; the header comment about observeStuck publishing --tv-bar-h is now true. If a pinned-chrome message is ever reworded, note that a bar-only action split wraps to 149 px on a phone by design and is meant to fail the 112 px cap.
- F0 steward (js/views/fixtures/stub-view/stub.css), optional: the stub's .stub-bar-title wraps as before and the pinned tab row now follows it (76 px bar for a 90-character title at 390 px). Nothing to change unless the stub should hide its title on phones to stay under 112 px with long names.
Notes:

No export renamed or removed and no markup hook changed. topbarHtml, tabsHtml, glanceHtml, dayIndexHtml and dayCardExtrasHtml emit the same markup as at G2; only the weather wording inside .tv-day-weather changed.

NEW EXPORTS AND OPTIONS
- js/views/shared/day-index.js: `conditionPhrase(label)`. Views use it for any weather condition inside a sentence. It also reads a raw stored condition ('Partly Cloudy', 'pt cloudy').
- js/views/shared/stuck.js: `BAR_HEIGHT_VAR` ('--tv-bar-h'), `heightValue(px)` (pure: '71.4px', or '' for 0 or a non-number), and `observeBarHeight(bar, { on })`, which returns a cleanup.
- `observeStuck(el, { top, past, height })`: new option `height`. Left out, it is on for an element matching `.tv-bar` and off for anything else.

WHAT F11b AND F13b NEED TO KNOW (no change needed in their code)
- `observeStuck(bar, { past: hero })` now publishes the height by itself, on `bar.closest('.td-wrap')`. previews/tools/fixture-trip-screen.js already calls it that way and gets R31 with no edit.
- Call observeStuck(bar) before observeStuck(tabs), and call the returned cleanups on re-render and destroy, as already planned.
- Cleanup removes the inline variable only when no other observer on the same wrap is alive, so mounting the new bar before letting the old one go is safe. A bar that has left the page is ignored and does not reset the value.
- The count is a module-level WeakMap. On the dev server, after a hot edit of stuck.js, two module instances do not share it; a build has one instance.
- The tab row's data-stuck is re-read on scroll and resize only. After a bar height change with neither, the next scroll corrects it.

WHAT THE THREE VIEW BUILDERS NEED TO KNOW (css/views/shared/trip.css)
- `--tv-bar-h` is now measured. Read it, do not set it: the inline measured value beats any skin rule.
- New variable `--tv-bar-min-h` (56px). The bar's min-height reads it and no longer reads --tv-bar-h; otherwise a bar that grew could never shrink. A skin that wants a taller or shorter bar sets --tv-bar-min-h, or min-height on .tv-bar.
- Where the bar is pinned, build `--tv-pinned-h` from var(--tv-bar-h), never from a px number. The defaults already do: calc(var(--tv-bar-h) + var(--tv-tabs-h)), or var(--tv-bar-h) while the tabs are docked. For a bar that scrolls away use var(--tv-tabs-h). A px literal brings the covered tab row back.
- `.tv-bar` is now flex-wrap: wrap with a 4 px row gap. `.tv-bar-actions` wraps too, right-aligned, max-width 100%. One row wherever things fit (the title counts as 96 px for that). A skin can set flex-wrap: nowrap.
- The 112 px phone cap (R31, second sentence) is still the view's job. The default split (menuKeys left out) keeps one row: Trips, name, More. A long name still makes the bar taller, so hide .tv-bar-title in the skin on phones where the view's table shows no name. A bar-only split with three buttons wraps to 149 px on a phone and fails pinned-chrome.

Left as it was, for the orchestrator to accept: trip-reset.css and the tab row z-index (+9).

Nothing is left in /tmp from this pass. No git command beyond `git status`, no build, dev server untouched, no request to the Supabase project.

### From: F7 pass: map tab order (status done)
Requests:
- F11b (js/components/trip-landing-mount.js): pass the slot attributes through as read: tripMapHtml(model.map, { fullButton: slot.dataset.mapFull, captionId: slot.dataset.mapCaption }). 'off' or false removes the button; undefined, null and '' mean the defaults. Still pass points on every first mount: without the option a drawn node now stays a static picture (no live map) until setPoints(), where before it was hidden. Keep one mounted map per [data-view] root: every [data-action="map-full"] and [data-map-day] control in a root speaks to every map mounted in that root. No hook or export changed; [data-trip-map][data-map-full="on"] still means full screen.
- F13b (previews/tools/fixture-trip-screen.js, about line 258): the call tripMapHtml(model.map, {}) should pass the slot's attributes the same way, so a view's data-map-full="off" and data-map-caption are honoured on fixture:trip. The gallery plate needs nothing more: it already uses the real width (12 pins of 46 px at 334 and 720 px), and the plate now clips itself.
- VC (Atlas): build every plate with cssW = the measured clientWidth of its frame, give placeLabels() the same plate, and build it again when the width changes. Give the frame the shape of the view (plateView's aspect): the plate is fitted inside its box, so a frame of another shape draws it smaller. Hit circles are now 46 px at cssW, which keeps 44 px in a frame up to 4% off (a border, a rounded height) and no further. .wm-plate now has overflow: hidden, so the frame needs no clip of its own; a skin that wants land to bleed past the svg box must set overflow: visible itself. .wm-place is position: relative.
- VA, VB, VC (views): map slot options per R29. data-map-full="off" on the slot when the view draws its own button('Open full map', { action: 'map-full' }) inside the view root. data-map-caption="<id>" names the view's own caption element; the map writes a selected day's caption into it and puts the view's words back after.
- F9 (vite.config.js, minor and optional): once F11b imports trip-map.js the precache list will include the Leaflet stylesheet. In the probe build PRECACHE_ASSETS (39 entries) held assets/leaflet-vh-t_kPv.css (15,095 bytes), while leaflet-src and world-land-regions were in BUILD_ASSETS only. Leaflet's script is not precached, so the stylesheet is of no use offline; leave leaflet-*.css out of the precache list if that is cheap.
- G3 integrator: recheck the Done-when line about Leaflet's own chunk on the gate build once F11b has wired the map; a plain build of the tree today contains no Leaflet because nothing imports trip-map.js yet.
Notes:

No export was renamed or removed and no hook changed. Three things behave differently from wave 2 and were settled by me, not by a ruling: the hit circle size, the plate clipping and the mount without points.

WHAT I SETTLED

trip-map.js
- Markup order inside the box is now `button.tv-map-full` then `.tv-map-stage`. maps.css needed no change for this: the button was already absolutely positioned with z-index 2, and the stage has no z-index of its own. After full screen the stage goes back with `ui.box.append(ui.stage)` (it was `prepend`, which would have put it in front of the button again).
- `fullButton` leaves the button out only for `false` or `'off'`. Anything else, including null and '', draws it.
- Mount without the `points` option: a node whose data-map-state is "idle" keeps its drawing, stays in sight, reports status 'idle' with points 0, loads no Leaflet, and becomes a normal map on setPoints(). An explicit `[]` still means empty and hidden. A node drawn empty stays empty. In that picture-only state full screen still opens (with the drawing), but the dialog's day chips do nothing.

world-map.js
- HIT_RADIUS is 23, so the hit circle is 46 px at cssW, sized from the printed viewBox width and rounded up.
  - Why: with cssW exactly the frame's clientWidth, a 16:10 frame with a 1 px border drew the circles at 43.85 px, because the plate is fitted by height there. The real width alone does not hold 44 px, so ruling R32's wording is not quite enough on its own.
  - The selected and focus ring on .wm-hit is therefore 46 px across.
- `preserveAspectRatio` stays "meet", so no pin is ever cropped by the fit.
- An unusable cssW (missing, 0, negative, NaN, a string) is read as 360, as before; this is now pinned by a test and documented.

maps.css
- `.wm-plate` is `overflow: hidden` (it was `visible`). The grid lines and land ran about 24 px past a 720 px plate on each side; that was the "wider than its box" observation. In a frame of the view's shape nothing else changes.
- `.wm-place` is `position: relative`.

NOT DONE OR NOT RERUN
- The mounted behaviour still has no unit test (Vitest has no DOM here); it is covered by the browser proof only.
- Tile failure, paint-over against chat, nav and modal, and touch scrolling were not rerun; their code is unchanged.
- The Leaflet chunk line cannot be shown on a plain app build until F11b imports the map.

SIZES
- trip-map.js is 683 lines (661 before), over the 400 target and under 800.
- trip-map.test.js is 416 lines, world-map.js 267, world-map.test.js 391, maps.css 327.

HOUSEKEEPING
- /tmp/f7w3 (8.6 MB) is left for a checker: lib.mjs, gallery.mjs, prove.mjs, two logs and 14 screenshots of the gallery, all on invented fixture data. No owner data.
- /tmp/trippy-build-f7 is removed.
- OpenStreetMap tiles were replayed from the wave 2 cache in /tmp/f7/tiles; 6 new tiles were fetched once for the phone-width map and added to that cache.
- No git command, no preview server, nothing built into dist/, nothing read from previews/fixtures, and only my five files changed.

### From: F9 pass: square preload, offline settings (status partial)
Requests:
- G3 integrator or orchestrator (vite.config.js, my file; apply at the gate when nobody is shooting, or tell me to): assets/leaflet-<hash>.css is in PRECACHE_ASSETS now that the map is in the app graph (fresh build of the tree: 38 precached, one of them assets/leaflet-vh-t_kPv.css). F7 asked for the map files to stay out. Cause: the loop under the comment 'Stylesheets linked from index.html' adds every CSS asset of the bundle. Replace that one `for` line in listAssets with: `const page = byFile.get('index.html'); const html = page ? String(page.source) : null; for (const f of items) { if (f.type === 'asset' && f.fileName.endsWith('.css') && (html === null || html.includes(f.fileName))) wanted.add(f.fileName) }`. Verified on a copy of the config in /tmp against the same tree: PRECACHE_ASSETS loses only the leaflet stylesheet (38 to 37), BUILD_ASSETS and BUILD_ID are identical, styles-*.css, the three view sheets and settings-page css stay (they come in through their chunks). Not applied now because editing vite.config.js makes the shared dev server restart itself.
- F7 (information): 'nothing needs changing' was not right for the stylesheet, see above. leaflet-src-*.js and world-land-regions-*.js are not precached and need nothing.
- F10 (js/components/dashboard-views.js): main.js calls renderAtlasRoute() only when square mode is off and activeViewId() is 'atlas', but activeViewId() is the pref, so it is also 'atlas' when the atlas view failed to load (F8 draws the Atlas link in that case too). renderAtlasRoute must then go to '#/' itself, or throw: main.js answers a throw with navigate('/'). Also: main.js no longer preloads a view in square mode (R26); load the view yourself when a route is rebuilt after a flip out of square mode.
- F13b and the G3 checkers (previews/tools, information): do not prove anything offline under a real service worker with page.setOfflineMode alone on Chrome 148 with puppeteer-core 25.0.2. It does not stop the worker's own fetch() and a reload drops it, so the unfixed worker passes. /tmp/f9-proof/prove.mjs shows a way that holds (CDP Fetch.failRequest on the page and on the worker target, plus a round with the server stopped). The build has exactly three assets/view-*.js chunks and no other chunk whose name starts with view-.
- Integrator or orchestrator (js/lib/square-mode.js, no owner): still open from wave 2: blueprint 4.5 wants a comment at STORAGE_KEY and QUERY saying the boot script in index.html copies both.
- Orchestrator (decision, only if wanted): on the very first offline start after an install the app's own fonts under /fonts and /icons/favicon.svg are not cached, because the worker's runtime cache only fills on a load it controls. Old behaviour, outside R33; fixing it means precaching public files in sw.js or vite.config.js.
Unmet Done-when lines:
- A reload with a stored session paints the view-shaped skeleton with no change of shape when the page arrives; on the square phone (or `--viewport square`) it paints the classic skeleton. The skeleton's rules are in the inline style of `index.html`; `dashboard.css` is not edited. => Unchanged from G2: the skeleton parts are in place, but 'no change of shape when the page arrives' needs F10's dashboard. In my build snapshot '#/' still drew the classic dashboard. F10 must land; re-check at G3 as the task says. index.html not touched in this pass.
- Pass item 3: the [F9] entries under 'Open minor gaps found by the wave 2 checkers' and the small requests addressed to F9 in the wave 2 part. => Closed: the R26 ruling entry and F11a's request; both sw.js entries (R33); F13b's request (the build has exactly three assets/view-*.js chunks, no other chunk name starts with view-); F8's note (renderNav stays after the auth wait). Not closed: (1) F7's request that the map files stay out of the precache list: once F11b wired the map (it happened during this pass), assets/leaflet-*.css IS in PRECACHE_ASSETS, through the catch-all stylesheet loop in vite.config.js. I verified a fix on a copy of t
Notes:

Status is partial for two reasons: Done-when line 4 waits for F10 (G3, as planned), and one small F9 request (F7's, about the precache list) needs a vite.config.js change that I proved but held back. Everything else in the pass is done and proven.

WHAT CHANGED
- js/main.js:42-46: the boot preload is `if (hasLocalSession() && !isSquareMode()) preloadActiveView();` with one comment line. isSquareMode() is safe before initSquareMode() (it detects on first call). After a flip out of square mode nothing is preloaded; the controllers load the view on demand when the route is rebuilt. File still 708 lines.
- public/sw.js: `const HASHED_MATCH = { ignoreVary: true };` (with a comment) passed to `c.match(url, HASHED_MATCH)` in the install handler and to `caches.match(event.request, HASHED_MATCH)` in handleAsset. The shell lookup, handleRuntime, cache names, activation and messages are untouched.

WHY BOTH LOOKUPS (the ruling says 'lookups'; this is the choice I made)
handleAsset is the one that fixes offline. The install lookup is the same kind of lookup and without it a Vary: Origin host downloads files twice: on the unfixed worker, one online visit under the worker re-fetched 23 precached files and re-stored them under requests carrying an Origin header; with the fix only 1 file is stored that way (admin-repository, not precached). Chrome keeps one entry per URL in a cache, so there were never duplicates, only repeat downloads. On a host that sends no Vary, or Vary: Accept-Encoding (GitHub Pages), neither change alters any result.

HOW OFFLINE WAS PROVEN, AND A TRAP FOR CHECKERS
The task said to use puppeteer setOfflineMode. I call it, but on this machine (Chrome for Testing 148, puppeteer-core 25.0.2) it is not enough, and a check that relies on it alone passes on the UNFIXED worker:
- it does not reach the service worker's own fetch(), so a cache miss is quietly answered by the server;
- a page reload drops it (navigator.onLine reads true again), and a reload of the page also drops an offline emulation set on the worker's own CDP session.
So the proof also fails every network request of the page and of the worker at CDP Fetch level, pins navigator.onLine to false for new documents, checks from inside the worker before and after each round that the server cannot be reached, and then repeats the round with the preview server really stopped and the CDP blocks lifted. Only with that did the unfixed worker go red. Also: with puppeteer request interception on, puppeteer reports no request the worker answered; the proof reads raw Network events. And an open page gets the new controller while the new worker is still 'activating', before old caches are cleared: wait for 'activated' before reading the caches.

OBSERVED, NOT CHANGED
- First offline start after a fresh install: /fonts/GT-Eesti-Pro-Display-*.woff2 and /icons/favicon.svg fail (runtime cache only fills on a controlled load) and the nav's lazy admin-repository chunk fails quietly (not precached, the nav catches it). The app and Settings still open. This predates the redesign; the ruling said to change nothing else.
- In my build snapshot (taken mid-wave) the dashboard was still classic and Settings and renderAtlasRoute were still stubs. None of that is judged here.

LEFT IN /tmp (no owner data: invented sample account only)
/tmp/f9-proof/prove.mjs (modes offline, update, square, routes; it starts and stops its own vite preview on port 5391, F9_PORT overrides), /tmp/trippy-build-f9 (this pass's build), /tmp/trippy-build-f9-b (same tree built with a dummy anon key so hashes differ), /tmp/trippy-build-f9-old (copy of the first with the two lookups put back, for the red run). Delete them when the checker is done. No git write command, no deploy, no migration, no request to the real Supabase project, no file outside js/main.js and public/sw.js edited. vite.config.js and index.html were not touched in this pass.

### From: F13b pass: harness rulings (status partial)
Requests:
- VA, VB, VC (view builders): commands are in notes. A link that stands alone, sits between separators only, or is drawn as its own box (inline-block, flex item) is still held to 44 px; only an inline link with words next to it on its line is exempt.
- VA, VB, VC: for the map options of ruling R29, put data-map-full="off" and data-map-caption="<id>" on your first [data-map-slot]. The fixture page and F11b's mount (as it stood at 21:13 UTC) both take the first slot that carries each attribute, for every width; there is one map node.
- VC (Atlas): draw each plate with cssW equal to the measured width of its box, give the box the plate's aspect ratio, and draw it again when that width changes. drawWorldPlate() in previews/tools/render-fixture.js is the pattern. The plate has overflow visible (maps.css line 252), so the frame around it must clip.
- F11b (js/components/trip-landing-mount.js): if your final mount reads the map slot attributes differently from 'the first slot that carries one decides, one node for every width', tell F13b so the fixture page follows. The page keeps its own tested stand-ins (mapSlotAt, tabsDockedAt, mapSlotOptions in previews/tools/fixture-trip.js) and does not import your new exports mid-wave.
- Integrator at G3: run the picker command in notes once the three real views are on '#/'. It writes nothing unless all six images fit and no two views give the same image in a theme. Also re-prove F13b's first Done-when line on dev and on the gate build.
- Orchestrator: accept or reject two additions that go beyond the blueprint 9.3 table. (1) A new state, signed-out, from F8's optional request. (2) The tool now keeps the dev server's hot-update socket shut in its own pages, so a file saved by another builder no longer reloads a page mid-shot.
- F8: the signed-out state exists for your Q2 shots: node previews/tools/shoot-app.mjs --fixtures sample --state signed-out --route '#/' --viewport phone,desktop --out <folder>. No view is expected on that page and the view-only checks are printed as not counted.
- F7, for information: the gallery plate sample now uses plateView({ north: 79, south: -50, mid: 10, aspect: 16 / 10 }) in a clipping 16 by 10 box, so the earlier 'wider than its box' observation is gone there.
Unmet Done-when lines:
- Every option and state in blueprint 9.3 works, against the dev server and against a `vite preview` snapshot. => Not re-proved in this pass. No option name changed. On dev the fixture routes, '#/' classic and the new signed-out state ran clean. No preview snapshot was built or shot. '#/' and '#/atlas' with a view still wait for F10 (gate G3). '#/trip/:id --view stub' could not run at 21:12 UTC because trip-detail.js imported claimFallbackNotice, which trip-landing.js no longer exported during F11b's split. The integrator must re-prove this line at G3 on dev and on the gate build.
- `--task picker` writes the six picker images at the size and weight in blueprint 6.8, always from `--fixtures sample`. It refuses to run with `--fixtures owner`. => Scheduled for G3; no image was written and public/img/views does not exist. Ready: a dry run on the fixture dashboard into a scratch folder gave six 720x900 WebP files of 43,076 bytes (dark) and 44,104 bytes (light), 261,540 together; the folder is deleted. The three placeholder views gave byte-identical images, so the task now refuses that: the second dry run printed 'FAIL picker-same: concierge-dark, concierge-light, atlas-dark, atlas-light ...' and 'No picker image was written', exit 1, nothi
Notes:

THE PASS IS COMPLETE. Status is partial only because two Done-when lines of F13b wait for gate G3: the picker images, and view options on the '#/' and '#/atlas' app routes.

COMMANDS FOR THE VIEW BUILDERS (dev server, invented data; no --out means checks only)
- Dashboard fixture:
  node previews/tools/shoot-app.mjs --fixtures sample --route fixture:dashboard/ready --view <departures|concierge|atlas> --viewport phone,desktop --theme dark,light --out /tmp/<task>-shots
- Dashboard fixture names: ready, twoLive, noLive, nothingUpcoming, empty, error, stale, generating, generatingNoDates, failed, failedShared, sharedViewer, sharedEditor, noCover, noDates, homeCity, noHomeCurrency, briefingPending, filtered.
- Dashboard extras: 'fixture:dashboard/ready?chooser=1' for the one-time chooser; 'fixture:dashboard/briefingPending?then=ready&after=1000' for the moved and focus checks.
- Full trip screen:
  node previews/tools/shoot-app.mjs --fixtures sample --route fixture:trip/upcoming --view <id> --viewport phone,desktop --theme dark,light --out /tmp/<task>-shots
- Trip fixture names: upcoming, tomorrow, live, liveNoNextStop, past, undated, generating, failed, empty, viewer, editor, imported, ground, multiCity, noCover, noMap, offline, entryChecking, photosOff.
- Trip extras: --click '[data-day-jump="0"]', --click '[data-section-jump="flights"]', --click '.td-tab[data-tab="spending"]', --click '[data-menu-open]' (more-sheet check at phone width), --full, --scroll <px>, 'fixture:trip/entryChecking?then=upcoming&after=800'.
- Light theme: --theme light, or --theme dark,light for both.
- 320 px width: --viewport 320x700. Any WxH works; under 640 px wide it is a touch screen at 2x.
- Shared components: --route fixture:gallery --view <id>.
- --state applies to app routes only: ready, empty, error, stale, offline, generating, failed, failed-shared, viewer, editor, live, two-live, ground, multi-city, home-city, imported, no-cover, no-dates, chooser, premigration, migrated, signed-out.
- Trip screen shots show the owner's cards unless the route has ?cards=none (add &map=drawn for no tile requests). Keep them out of public/, js/ and css/ (the tool refuses) and delete them from /tmp.

G3 PICKER COMMAND (integrator)
- node previews/tools/shoot-app.mjs --task picker
- On the gate build: add --server preview --base http://localhost:<port>.
- It uses the sample account, route '#/', phone 360x780 at 2x, and writes public/img/views/<view>-<dark|light>.webp.

WHAT I SETTLED
- page-checks.mjs exports the pure rules classicChrome(chain), sentenceLink({ tag, display, around }) and chainOf(el, stop), plus RULES, withRules(check), reloadedMidShot(answer, key) and the in-page checks rendered, pageFacts, smallTargets, imageBoxes, layoutMark, holdMark, styleFacts.
- withRules() sends a check to the page with the rule sources in front of it, so the rules tested in Node are the ones the page runs.
- R24 rule: walking up from the element to the view-mode .td-wrap, whichever comes first decides. A tv- or ui- class or .td-tabs means counted. .td-day-card, .td-section-card or .td-tab-panel with data-panel spending, prep or towns means classic and not counted. The Plan panel alone is no exemption.
- R24 notes name elements without their text (for example 'U+2014 in div.td-savings-tip-desc'), so stored plan text of the owner's trip is not printed.
- R23 rule: an a element with computed display inline, whose line holds at least one letter or digit that is not inside a control or a nested box.
- pageFacts() now returns classic: { clipped, glyphs }; smallTargets() returns { fails, classic, inline }.
- New failure name picker-same (--task picker). New pure export pickerTwins in shoot-app.mjs.
- Fixture page: mapSlotOptions(slots) in fixture-trip.js passes data-map-full and data-map-caption to tripMapHtml as written. The bar height of ruling R31 needed no change: F6's observeStuck publishes --tv-bar-h for a .tv-bar (seen as 56px and 63px on the wrap).
- Gallery: the link sample now sits in a sentence; the second More menu has id fx-more-2.

OTHER TOOL CHANGES
- A page that never renders now prints its page errors in the COULD NOT RUN line.
- A reload between the two layout or hold marks is reported as 'the page reloaded during the shot' in place of 'Cannot read properties of undefined (reading length)'.
- Hot-update socket: in a plain Chrome page one save of a served file gave 2 page loads; with the pin, 1. A gallery --full shot finished clean while render-fixture.js was saved six times during it.
- rendered() recognises the signed-out landing once the app has taken over the prerendered markup. Without --state signed-out the tool now says 'it shows the signed-out landing' in place of 'splash, skeleton or nothing'.
- '--view classic' no longer reports view-not-rendered on the Settings root.

NOT DONE
- No vite preview run and no capture-baseline.mjs --check.
- The wave 1 note that the 'live' state test cannot fail for the sample account.
- capture-baseline.mjs, previews/baseline and previews/fixtures are untouched.

DISCLOSURE
- No git command, no deploy, no migration, nothing built; the dev server on 5287 was not touched.
- I ran four check runs on app routes to test the tool's own render detection, not to judge those screens: '#/' classic, '#/' signed-out at two widths, and '#/trip/:id' with the stub. The trip run is how I saw the missing claimFallbackNotice export; it is a mid-wave state of F11b's files, not filed as a defect.
- I changed only the modification time of previews/tools/render-fixture.js several times for the reload test.
- /tmp/f13b-proof, /tmp/f13b-probe and the picker dry-run folder are deleted. Nothing of mine is left in /tmp and no owner data was copied anywhere.

### From: F11b trip landing behaves (status done)
Requests:
- F0 steward (js/views/copy-rules.test.js): add 'js/components/trip-landing-mount.js' to SOURCES beside trip-landing.js. I checked it by hand (no banned glyph), but no rule test scans it yet.
- F0 steward (js/views/contract.js, comment only): reserve the region name 'prep-card' for the page; a view must not emit it. Also say that hero-status, bar-actions and a view's glance region must be present from the first render, because the controller never redraws the hero or the bar whole.
- F0 steward (js/views/fixtures/stub-view): offline, the stub's cover is a plain img and shows a broken image box. Views using coverFrameHtml do not have this. Size the box or rule it an exception.
- F2 (js/data/tick-store.js): export a writer for the trip-quick store, for example writeQuickTick(tripId, key, checked). The 'trip-quick-<id>' key is written inline in trip-landing-mount.js (writeTick) and in trip-detail.js (bindQuickChecklist) because the store exports only readers.
- F4 (js/lib/trip-overview-model.js), or a ruling: stored plan text reaches the landing with banned glyphs. On the owner 'imported' fixture shoot-app fails banned-glyph for U+00B7 in two day titles and U+2013 in a stay name, printed by the day index and the Stay fact. Either the model cleans stored titles and names (trip-detail.js has plainDashes() for this), or stored text in the landing is exempted as it is in the classic panels (R24).
- F7 (js/views/shared/trip-map.js), for information and one decision: (1) syncCaption compares the caption's innerHTML with what it wrote, so any attribute another party sets inside the caption makes it adopt the day caption as the view's words. I stopped doing that in markActiveDay; ignoring attributes on your own controls would make it robust. (2) setPoints refits whenever any stop moved, so a silent refresh after an edit that moves or removes a stop loses the user's zoom and pan (node, Leaflet and selected day are kept). Say if that is intended, since the Done-when line the views repeat says zoom and pan are kept.
- F13b (previews/tools): (1) The mount step is what the fixture page stands in for, with the same rules. You can import tabsDocked, mapSlotIndex and mapSlotOptions from js/components/trip-landing.js in place of the copies in fixture-trip.js; the R29 attributes are data-map-full="off" and data-map-caption="<id>", read from the first slot that carries each. (2) shoot-app's more-sheet check fails when a --click sequence goes through the menu to an action, because the menu is then closed by design. (3) capture-baseline --check exited 2 on four of seven attempts in this wave from dev-server reloads; a --retry option, or a note to run it against a preview build, would help the gate.
- Integrator at G3 (budget check): the trip-detail chunk is 165.22 kB raw, 54.07 kB gzip (65.8 kB gzip at G2). It statically reaches the trip-map chunk (9.71 kB gzip) and the patch chunk (13.66 kB gzip), also in square mode, where no landing is drawn. Leaflet stays in its own chunk. If that weighs on square devices, the mount file can become a dynamic import behind the !isSquareMode() test; I did not do it because mountLanding runs synchronously in the render.
- Orchestrator (TASKS, the Done-when line the view tasks repeat): word the silent refresh line as 'keeps the map node, its selected day, and its zoom and pan when no stop moved', or have F7 change setPoints. A remote update can be produced in the harness only through a plan finishing (no realtime socket); the collaborator path and the per-row photo path stay unproven in a browser until a realtime mock exists.
Notes:

All twelve Done-when lines are met on the stub view. Sizes: trip-detail.js 3,619 lines (limit 3,696), trip-landing.js 635, trip-landing-mount.js 496, trip-landing.test.js 733. Both landing files are over the 400 target and under 800; F11 owns no third component file to split into.

WHAT I SETTLED WHERE THE BLUEPRINT LEFT IT OPEN

1. The split (R29). trip-landing.js is the pure half: assembly, rules, buildLanding, redrawLanding, plus the five DOM helpers the fixture page imports (showTab, bindTabKeys, markActiveDay, syncSectionJumps, setTripViewFlag). trip-landing-mount.js is the page half and holds no rule.
- Removed from trip-landing.js, imported nowhere else: interimModel, actionAvailability, tripActions, ACTION_KEYS. The model's action rule is now the only copy.
- Moved to the mount file: viewLoadHeals, claimFallbackNotice, menuTriggerFor, pdfProgress.

2. New pure exports of trip-landing.js: LANDING_PARTS, REFRESH_PARTS, landingParts(change), ENTRY_TIMEOUT_MS, entryInputFrom(answer, elapsedMs), tabsDocked(slotFrom, width), mapSlotIndex(slots, width), mapSlotOptions({ full, caption }), sameCover(a, b), clockKey(model), spendingFigures(cost), budgetRingHtml(ring), prepSlotHtml(readiness), redrawLanding(view, { now, role, entry, ticks }, onError).
- buildLanding opts gained profile, ticks, countryName and lost title, dateText. It reads the entry answer from view.entry.
- view.landing is { model, parts, dayExtras, prepHtml, footHtml, ctx, facts, role, patched }.

3. Exports of trip-landing-mount.js: mountLanding(view, carry), refreshLanding(view, names, { when }), landingChanged(view, change, { settle }), setLandingRole, setLandingProfile, focusLandingDay, swapLandingCover(view), holdLanding(view).

4. landingParts: totals, photos, ticks, entry, role, clock are the blueprint table. One deviation: 'failed' also names 'glance', because the Ready fact is counted from readiness and would stay stale. 'map' includes the map-caption region and the foot's attribution; 'readiness' also redraws the Trip prep card.

5. A region that comes or goes cannot be patched, so its part is redrawn whole: planIntro, between or planOutro, with carryOver for data-carry nodes, focus by data-focus-key and ctx.onPatched for each region in it. A missing .tv-between wrapper is created before the first day card. Hero and bar are never redrawn whole (the page binds nodes inside them), so a view must emit hero-status, bar-actions and its glance region from the first render if they can ever be needed.

6. Page-owned region: div.td-prep-slot[data-region="prep-card"] in the Prep panel. Views must not use that region name.

7. Map handshake (R29): data-map-full="off" and data-map-caption="<id>" are read from the first slot that carries each. One node; it leaves the page when no slot fits and is not moved while full screen. A day jump also calls focusDay; a control with both data-day-jump and data-map-day does both.

8. Silent refresh: holdLanding(view) hands the next render the old root (for the hero frame), the map handle, the role with whether it is confirmed, and the entry answer. If the next render mounts no landing, a microtask destroys the map. A cover frame with no data-carry-id (the stub's) is carried only while sameCover() says the photo is the same.

9. Role: asked once per opening, only for someone else's plan, and kept across silent refreshes. On an error the cached role or viewer stands.

10. Entry: the 8 seconds run from the landing mount, measured with performance.now().

11. Spending in view mode: label 'Estimated trip total', amount is the lead figure, sub line 'Per person, activities only. N days, M activities', second line the other figure. The ring is per person (budget_daily times days), unlike the classic ring which multiplies by travellers. The burn chart and day rows keep the trip currency.

12. showVenuePhotos off adds td-photos-off to the wrap on the classic page too.

BEYOND THE TASK LIST, IN MY OWN FILES
- markActiveDay no longer marks the map's own 'Open day N' controls. Marking them made the map take its day caption for the view's words, so 'Show all days' could not bring the caption back.
- The scroll spy's reading line is 100 px or the day card's scroll margin plus 48 px. With a landing a day just jumped to sometimes lost its mark to the day before.
- The today jump uses the row the model marks isToday (F4's note).
- setLandingProfile refreshes the landing when the profile summary arrives after the first draw.
- 'Editing Itinerary' is now 'Editing itinerary'.
- trip-detail.css, view mode only: 44 px targets for Refresh on the update notice, the status card button and Done (a pseudo-element, so the edit bar keeps its 52 px); a larger ring, because 'about €386' overflowed the 132 px one, written with :where() so a skin can restyle it.

FOR WHOEVER REPEATS THE PROOFS PER VIEW
The scripts in /tmp/f11b take no view option and read stub markup in places. They fail at random when another builder saves a file and the dev server reloads the page, so rerun a section rather than trust one red run. capture-baseline --check exits 2 for the same reason.

HOUSEKEEPING
No git command, deploy, migration or request to the production project. /tmp/f11a, my screenshots, logs and scratch scripts are deleted; /tmp/f11b holds only the harness and the three proof scripts.

### From: F10 dashboard integration (status partial)
Requests:
- F0 steward (js/views/boundaries.test.js, ruling R4): remove PENDING.motionQuery['js/components/dashboard.js']. The read now goes through prefersReducedMotion(); RULES_STRICT=1 lists the entry as stale.
- F0 steward (stub view): the stub reserves no space for cards with data-briefing="pending", and its trips region is not a keyed list, so any change replaces the whole region. These two things are why `--delay briefings=1000` (fresh context) and generating-hold (owner fixtures) fail on the stub. Either change the stub or rule both as known exceptions.
- F13b (shoot-app.mjs): (1) holdMark marks images that have not loaded; on a long list these lazy images are replaced by a patch of an un-keyed region. Mark only images with complete and naturalWidth above 0, or the owner-fixture generating shot on the stub keeps failing. (2) The briefings delay check runs in a fresh context with no saved briefings, so it tests the view's reserved space and not the controller's first paint. A second-load variant would test 'first paint uses the saved briefings'; my /tmp/f10/life.mjs firstpaint does this. (3) The build now emits assets/view-picker-<hash>.js, a static import of dashboard-views shared with Settings. The classic-forcing pattern /assets/view-[\w-]+\.js refuses it too; matching exactly eight hash characters would not.
- F5 (patch.js): consider carrying an <img> with the same key when it has not loaded yet. Today only loaded images are kept, so a patch of an un-keyed region makes new nodes for lazy images far below the fold.
- F5 (view-picker.js): (1) in the compact row on a phone the current card (Atlas, third) is off screen when the chooser appears; bring it into view at mount. (2) For information: during a root swap the controller stops focusout and focusin at the chooser node, so a walk through the radios stays one Undo run. Keep the picker's focus listeners on the fieldset, below that node.
- VB Concierge (js/views/concierge/dashboard.js), seen at about 22:10 on DASHBOARD_FIXTURES.briefingPending against ready: <p class="con-say con-say-reserve"> sits beside the h1 outside every region and exists only while briefings are pending. The controller then sees a changed frame and renders the whole root again when the briefings arrive. Put the reserve inside the lead region or give it its own data-region. Departures and Atlas had equal frames.
- VA, VB, VC (views): (1) the controller calls mountPhotoFrames, mountMenus and mountFlaps(animate && !reducedMotion) after mountDashboard, as the fixture page does; do not call them again. (2) Anything that changes with late data, the clock or the filter must be inside a data-region; a change outside one costs a full render in place. (3) Give every control a data-focus-key. (4) 'Show all past plans' arrives as filter.expanded true with q '' and active 'all'.
- VC Atlas (atlas-page.js): the route calls renderAtlasPage(model, ctx) for ready, empty and error, with model.stale set on a saved list. The root is div.dashboard.container.dv-root[data-view="atlas"][data-page="atlas"]. If your markup has no data-action="retry-trips" (error, stale) or no data-action="new-trip" (empty), the controller appends the shared card; if it has no h1, it adds one. A throw in the ready state sends the user back to #/. The page gets saved briefings only, no briefing query.
- F9 (main.js, vite.config.js): nothing is needed for F10 to work. For information: dashboard.js now also exports loadTrips, bindDashboardHandlers and renderSkeleton; the precache follows dashboard-views to the new view-picker chunk, and the confirm-dialog chunk is in the list as well (checked in a build).
- FX (js/services/entry-advisor.js), optional: loadEntrySteps() does not share an in-flight fetch, so concurrent entryPlan() calls each fetch entry-steps.json. The dashboard runs its checks one after the other to avoid this.
Unmet Done-when lines:
- First paint uses the saved briefings and the profile summary; with `--delay briefings=1000` nothing in the first viewport moves and the focused search field keeps focus. An open month group stays open through two progress polls and the cover image nodes are the same nodes. => Controller half proven. On a second load with briefings and profile both held 1 s, the first paint already has the next stop, readiness lines and the name; 0 elements moved; the search field kept focus. generating-hold passes with sample fixtures at phone and desktop (2 polls, 2 open groups, 7 images kept). Two stock checks fail on the stub. (a) --delay briefings=1000 in a fresh context: 'moved' 17 of 30, focus kept; a fresh context has no saved briefings and the stub reserves no space for data-
Notes:

STATUS: partial for one Done-when line. Two stock checks fail on the stub: the briefings delay check in a fresh context, and generating-hold with owner fixtures. The controller side of both is proven; the fixes sit with the stub, the harness or patch.js (see requests).

WHAT I SETTLED WHERE THE BLUEPRINT WAS OPEN

dashboard-views.js
- renderDashboardView(app, viewId, loaded, { isCurrent }); loaded is { rows, trips, loadError, stale, cachedAt } from loadTrips(). It resolves after the first paint; late data follows unawaited.
- Every full render makes a new root element: div.dashboard.container.dv-root[data-view]. The atlas page adds data-page="atlas".
- Patch or full render: canReuseRoot compares { page, view, state, frame }. The frame is the markup outside the regions (each region cut to its name, the search field's value ignored), taken from an animate:false render. A frame change gives a full render in place with animate false. This is what removes a stale banner, which the stub draws outside any region.
- The minute tick and the visibility refresh only ever patch, so they cannot take focus or close a group. The cost: text outside regions (the greeting at noon) waits for the next full render.
- After view.mountDashboard the controller calls mountPhotoFrames, mountMenus and mountFlaps(animate && !reducedMotion), as the fixture page does. rememberRegions runs right after the markup is written.
- ctx: prefs, theme, reducedMotion, animate (true only on a fresh mount), baseUrl, slots { notes: '' }, onCleanup, onPatched.
- Focus: a full render restores focus by data-focus-key. When a paint removes the focused control, focus goes to the region that held it, else to the h1.
- Filter state is { q, filter, allPast }. It survives re-renders and resets when the route is left. show-all-past sets filter.expanded without narrowing.
- Entry checks: live plans in leadOrder, then upcoming; run one after the other, all against the same 8 s limit; cached per plan. No passport gives { reason: 'no-passport' }; a failure or timeout gives { reason: 'failed' } and is retried on the next render.
- leadOrder is used only for that order; the model already orders model.live by the same rule.
- Generation: done reloads the list and the root is reused; failed changes the row in memory; slow sets the progress entry. Progress is polled at once and then every 20 s while visible.
- Chooser: needs remotePrefsState() to be available or unavailable. Under the stub its radios show the stored pref. While the node moves to a new root, focusin and focusout are stopped at the node, so the picker's Undo run is not cut.
- The first render of a page load waits at most 300 ms for prefsReady, the profile summary and the prefs sync.
- #/atlas: renderAtlasPage gets every model state. atlasPageHtml adds an h1, the stale banner, the load error or the empty card only when the page's markup lacks that hook. No briefing query on this page. A throw in the ready state goes back to #/.
- A renderer that throws marks that view broken for the page load. The toast shows once per page load.

OTHER FACTS
- dashboard-views.js is 711 lines: over the 400 target, under 800. It is the only source file I own for the controller.
- /tmp/f10 holds my proof scripts and the pre-edit copies of the two files. No owner data, logs or screenshots remain; no server of mine is running.
- No git command, no deploy, no request to the Supabase project. Only my three files were touched.

### From: F12 Settings page (status done)
Requests:
- Orchestrator: accept or send back five source files beyond the three named in TASKS, all new and all inside js/settings/ (actions.js, controls.js, city-combobox.js, part-patch.js, profile-fields.js), plus their tests and sections.test-kit.js. They exist to keep every file under 400 lines (largest is sections.js at 333). Merging them back into settings-page.js and sections.js gives two files of about 700 lines.
- Orchestrator or F1: rule on a fourth status wording. When a change is pending or the first read is still out while the device is online, the line reads 'Saved on this device. Syncing to your account'. The blueprint's 'Syncing when you are back online' is used only when offline. With the three-line mapping an online user would see 'when you are back online' for about a second after every toggle. It is one branch in syncStatusText() in js/settings/sections.js.
- Integrator at G3 (acting for F12): set PICKER_IMAGES to true in js/settings/settings-page.js in the change that adds public/img/views/*.webp. Until then Settings asks for no image.
- F13b (previews/tools/shoot-app.mjs): VIEW_MODULE (/assets/view-[\w-]+\.js) also matches the shared chunk assets/view-picker-<hash>.js, which Settings imports statically. So `--server preview --view classic --route '#/settings'` blocks it and the shot is main.js's 'Settings could not load' card (reported as 'no view root'). Narrow it to the view chunks, for example /assets/view-[\w-]{8}\.js. The dev server is not affected.
- F13b (previews/tools/page-checks.mjs), for information: smallTargets() measures labels[0] in place of any input that has a label, also when the label does not contain the input. A text field with a separate 24 px label failed although the field is 44 px. I now wrap each field in its label, so nothing is needed for Settings.
- F11 (js/components/trip-detail.js, css/components/trip-detail.css): with showVenuePhotos off, the Discover tab's town photos (.td-town-photo) are still shown (8 on the owner's live plan, counted only). The Settings helper line, fixed by blueprint 6.4, says 'stops, day thumbnails and areas'. Either hide them under .td-photos-off or confirm that 'areas' means the landing's area tiles only.
- F5 (css/views/shared/common.css), optional: a focused .ui-picker-radio draws the global :focus-visible ring inside the card's own ring (two rings). settings.css removes the radio's ring inside .st-page; the dashboard chooser still shows both.
- F1 (js/data/prefs-store.js), optional: subscribers are not called when a sync only pushes local keys, so Settings polls pendingPrefKeys() every 700 ms (at most 20 times) after a change to refresh its status line. A 'sync settled' callback would replace the poll.
- F8 (nav, auth-ui), for information: after a profile save Settings refreshes the profile summary cache, setHomeCurrency and setLocaleFromFlag, but cannot redraw the avatar menu's context line; it updates at the next renderNav.
Notes:

The Settings page is built and every Done-when line is met. Five things need a ruling or an action from someone else; they are listed under requests. No commit, deploy, migration or production request was made, and /tmp is clean (driver scripts, screenshots, build and preview server removed; owner fixtures were read for counts only, nothing written).

DECISIONS YOU MAY WANT TO REVERSE
- Extra files: see the first request.
- Fourth status wording: see the second request.
- Picker placeholder: inside .st-page the placeholder icon is hidden and each card draws a CSS-only sketch in the reserved box (board rows for Departures, a text column for Concierge, a dotted map with a route for Atlas), so the three choices differ before the images exist. An image covers it. Removing the block under 'Until the preview images exist' in settings.css restores F5's plain placeholder.
- The picker's status line starts with '<View> is on.' so the reserved line is not empty.
- Sign out is disabled offline with 'Signing out needs a connection.', because signOut() cannot end the session offline. The nav's own Sign out has no such guard.
- Home city can be cleared only by a full-time traveller (empty the field and leave it); otherwise unchosen text goes back to the saved city.
- Passport select has a 'Not set' option; a stored code outside the list stays selectable. With no stored currency the select leads with 'Choose a currency'.

API AND MARKUP SETTLED
- js/settings/settings-page.js: renderSettings({ reload }) is the only export, unchanged for main.js. With reload and the page still mounted it patches in place; otherwise it mounts. The profile is drawn from the summary cache at once and refreshed by fetchProfile(). Profile states are ready, loading, offline, error. js/profile/city-search.js, generation-manager, admin-repository and auth are imported on demand; everything else is static and therefore precached.
- js/settings/sections.js: SECTIONS, sectionHtml(key, state), settingsPageHtml(state), the eight <name>SectionHtml(state) builders (F0's names kept), syncStatusText, exampleTexts, savedAtText, entryBuildId. The state typedef is at the top of the file.
- js/settings/notify.js: notificationState(env) returns 'ios-installed' | 'unsupported' | 'default' | 'granted' | 'denied'. Added NOTIFY_STATES, isAppleMobile, notificationRow(state), readNotificationEnv(win), and sendTestNotification({ win, baseUrl }) which resolves to a boolean.
- Page: root .st-page[data-view="settings"]; header with h1, a.st-done[data-st-done] and p.st-sync[role=status]; nav.st-toc with button[data-st-jump] chips (a row on phones, a sticky rail from 1024 px); eight section#st-<key>[data-st-section] each with h2#st-<key>-title[tabindex=-1].
- Parts: every redraw unit is [data-st-part]. A refresh replaces only parts whose markup changed and restores focus by id. A part with a focused text field is held until the field is left. The picker part is adopted, never replaced, after its own picks.
- Hooks: data-st-pref (radio value or checkbox checked goes to setPref), data-st-square, data-st-field (name, nationality, nomad, currency), data-st-action (retry-profile, clear-offline, delete-trips, notify-enable, notify-test, sign-out), data-st-status on each field's role=status line. Control ids are st-<name>.
- Controls: radios are fieldset.st-row--seg with a legend; switches are input[type=checkbox][role=switch] inside label.st-switch; text, select and combobox fields are wrapped by label.st-field and named with aria-labelledby. The combobox is input#st-city[role=combobox] with ul#st-city-list[role=listbox] and a role=status note.
- css/components/settings.css: 424 lines; every selector starts with .st-page and weighs at least 0,2,0.
- Money example comes from costEstimate and costFigures, so it prints what the app prints: with the app's rate table the SGD example is 'about S$1,099, then HK$6,347' (R27), not the blueprint's S$1,090 and HKD.
- R4: no reduced-motion read, smooth scroll or AM/PM site was added outside motion.js and locale.js; nothing to prune.

BUILD
- settings-page chunk is 35.2 KB (12.7 KB gzip), stylesheet 65 KB (10.8 KB gzip); the stylesheet also carries the four shared sheets, as it did at G2.

### From: VB1 Concierge on fixtures (status done)
Requests:
- Orchestrator: rule on the three places where the Concierge skin's visual order differs from markup order on wide screens (Before you go beside the brief, the map right of the day list, the dashboard lead's two links after all four lines). Blueprint 8.3 says nothing is reordered by CSS; the preview does all three. Details are at the top of my notes.
- F5 (js/views/shared/readiness-list.js): add a `title` option and a place for one sentence under the head (or `head: false`) to readinessListHtml. Concierge draws its own head and hides .ui-ready-head with CSS on both screens, which leaves a hidden duplicate heading in the markup.
- F5 (js/views/shared/state-cards.js): generatingCardHtml and failedCardHtml cannot give the Concierge card (flag and dates, the day count as a large numeral, the line that planning carries on, 'Delete this trip' as a quiet link). I draw my own with the same hooks. Either accept that, or add options and I switch back.
- F5 (js/views/shared/photo-frame.js, css/views/shared/common.css): an option to place the credit chip top right, as the Concierge preview does. Today I pass credit:false and hang creditChipHtml() in my own corner box; mountPhotoFrames cannot remove that chip when the image fails, so my skin hides it on data-frame="none".
- F6 (js/views/shared/day-extras.js, day-index.js): two wording points to rule on. The day card reads 'Show 5 stops' where TASKS says 'Show the 5 stops'. The day index rows print a day's cost with no 'per person'.
- F10 (js/components/dashboard-views.js): to host Concierge: call mountPhotoFrames(root); patch by region name without assuming the set (Concierge adds `planning` and `past`); patchRegions must keep syncing the region element's own attributes, because empty sections toggle `hidden`; p.con-say-reserve sits outside every region on purpose and goes on the next full render.
- F11b (js/components/trip-landing-mount.js): to host Concierge: run the ctx.onCleanup functions before mounting again on the same wrap (mountTripLanding adds one click listener per call); the map slot has no attributes, so use the defaults; my skin sets --tv-max: none and makes .td-body a size container, so tell me if the update notice or the edit bar should also keep the 1040 px column.
- F11 or FX (css/components/trip-detail.css): .td-accom-links is flex-wrap: nowrap, and with three stays side by side (content 688 to about 900 px wide) the links overflow the page by 5 px. My skin wraps them for now; a fix in the classic sheet would remove that rule from my file.
Notes:

NEEDS A RULING FIRST: on wide screens the skin shows three things in a different order from the markup, as the preview does. Blueprint 8.3 ends "nothing is reordered by CSS", so this is a knowing deviation, not an oversight.
1. Trip page, from 960 px of container width: Before you go stands beside the brief (grid placement). In the markup it comes after the days, because on a phone the section cards must open right under it (section 10 row 22). Consequence: keyboard focus goes brief, map, day list, then back up to Before you go.
2. Trip page, same width: the map is to the right of the day list but before it in the markup (the task says "the map slot, then the day index").
3. Dashboard lead, from 900 px: the two links come after all four lines (one `order: 1`); in the markup they follow the first two lines. No control is reordered relative to another, so tab order is unchanged.
If overruled, each is a one-rule change; say which order to keep at both widths. I did NOT mirror the preview for the finder: search is left and chips right on desktop, in markup order.

WORKAROUNDS INSIDE MY FILES (each has a request)
- Shared readiness list: its title is fixed and it has no place for a sentence. I draw my own head ("Before you leave" on the dashboard; "Before you go" with count, a full-width meter and one sentence on the trip page) and hide .ui-ready-head with CSS. The hidden heading is a duplicate in the markup.
- In-progress cards: I did not use generatingCardHtml or failedCardHtml, against F5's note to views. They cannot give the preview's card. Mine carry the same hooks (data-trip-id, data-key, data-trip-state, role=status, notify-ready through button() of html.js, data-retry-trip, data-delete-trip) and pass the contract test.
- Credit chip: drawn top right as in the preview, not bottom right as blueprint 8.5 says. I pass credit:false and hang creditChipHtml() in my own corner box (.con-credit). mountPhotoFrames cannot remove that chip when an image fails, so the skin hides it on data-frame="none".
- One rule reaches classic content: `.td-day-card-body .td-accom-links { flex-wrap: wrap }`. Without it the classic stay links overflowed the page by 5 px at 820 px, because my wider column fits three stays side by side.

NOT VERIFIED
- Nothing was run on the real controllers; that is part 2. Fixture covers on photos.example.test never load, so v2 covers were only seen as placeholders.
- Light theme with a dark photo under the hero title (dark ink over the fade): reasoned, with a halo text shadow and a slightly stronger fade than the preview, not tested with such a photo.
- After a tile opens Discover I scroll the panel into view; I saw this only on the fixture page, where that panel is nearly empty, so the scroll position on a long panel is unproven.
- Safari and Firefox. The skin uses :has(), container queries, cqw units, color-mix() and text-wrap.
- The stale banner's saved time uses the device clock through formatClock; tests assert the banner, not the time text.

API AND MARKUP SETTLED
- briefing.js: briefingSentence(model) returns [{ text, href, tone? }], greeting first with tone 'greeting'. It names plans by their title and reads cardsById, live and next, so a filter does not change it. briefingReserve(model) is the sentence with the longest readiness clause, drawn unseen in p.con-say-reserve (outside the lead region) while the next plan's briefing is awaited, so the h1 height holds. tripBrief(model) and readinessSentence(readiness, daysToGo).
- words.js: numberWord, countOf, wordList, capital, lowerFirst, longDate, titleStep, daysHeading, costLine, spendShare, settledLine. titleStep uses the character count AND the longest word (short up to 12 characters with no word over 9; mid up to 24 with no word over 13), so a long single word is not broken mid-word on a phone.
- Dashboard regions: lead (one span inside the h1 holding the whole sentence), live, next, trips, stats, hops, filters, plus two names of my own: planning (in-progress cards) and past. Section heads are keyed children inside their regions, so counts follow a patch. Empty live, next and past sections carry `hidden`.
- The lead plan always draws four lines (Today, Next stop, Tonight or Tomorrow, Typical weather) with fallback words, so the block has one height before and after a briefing.
- Past months: the two latest are plain open groups, older ones are details[data-key] ("Show the 10 plans"); while filter.expanded is true every month is details[open]. pastToggleHtml is drawn only when months are folded.
- Trip landing: topbarHtml(model, { tabsSlotFrom: 1024 }) with the default split; no title in the bar below 640 px (ruling R31); data-title-step on #td-hero; one map slot with no attributes; openSections [flights or transport, entry, accommodation], openSectionsMinWidth 768; planIntro, between and planOutro are '' for a plan with no days, facts or readiness. The glance region wraps the sentence, the facts and the planned spend. An undated plan says "No dates yet" once, in hero-status.
- mountTripLanding binds one click listener on the wrap for data-con-tab (clicks the real .td-tab, focuses it) and data-con-scroll="readiness", with cleanup through ctx.onCleanup. mountDashboard binds nothing.
- Skin: --con-max 1040 px and --gutter 20 px, 40 px from 768 px (the preview's column). On the trip page --tv-max is none: the page is as wide as #app so the bar and hero reach both edges, and panels and the foot keep the column. .td-body is a size container (con-body) because the cards and tv-between are outside .tv-landing. One viewport media query inside the trip page: the actions row hides from 1024 px to mirror the shared bar's own viewport rule.
- Copy that differs from the preview by section 10 or the copy rules: "Past plans", "Search by place or country" (the filter does not match months), hops show country, straight-line km and "New for you" or "Planned ...", costs say "per person".

HOUSEKEEPING: no git command, no deploy, no migration, nothing built into dist/, no request to the Supabase project. Only js/views/concierge/**, css/views/concierge.css and the eight PNGs were written. The dev server on 5287 was not touched and still answers 200; I started no preview server. /tmp/vb1 (which held slices of the preview PNGs and some shots with the captured cards) and /tmp/trippy-build-vb1 are removed.

### From: VC1 Atlas on fixtures (status done)
Requests:
- F9 (vite.config.js) and Q1 integrator: the atlas view chunk is 26.7 KB gzip because the bundler puts F7's world-map.js and world-land.js (18.8 KB outline) into it; my own modules are 16.2 KB gzip. Either count the outline and world-map.js on their own budget lines, or split them into a chunk of their own (manualChunks), or the 25 KB line reads as missed by about 1.7 KB.
- F7 (world-map.js): (1) see the chunk note above. (2) placeLabels labels live, three upcoming and home only; an option to label the other pins of a regional plate quietly would bring the Europe and Asia plates closer to the preview.
- F5 (state-cards.js): options on generatingCardHtml and failedCardHtml for the status label ("Planning now") and, on the failed card, segments with a "Stopped after day 4 of 13" line. Atlas uses the shared wording until then.
- F5 (common.css, photo-frame.js): I draw the cover's credit with creditChipHtml in my own row and set position: static on .ui-credit; this works only while a.ui-credit::before is placed against the chip's own box. Please keep that, or offer a top placement. Optional: a ring and a check-in-circle icon in icons.js would let me drop two CSS masks.
- F6 (trip.css): .tv-fact-jump::after is anchored at left: 0, so in a first column at the page edge the 44 px check fails (36x24). I centre it in my skin (left: 50%, translate -50% -50%); consider centring it in the shared sheet.
- F10 (dashboard-views.js): (1) "Open passport" links to #/atlas?open=passport and the page has section#atl-passport; a view may not read the URL, so please scroll to it when that query is present (without it the link just opens the Atlas page). (2) My dashboard has three regions beyond the contract (band, planning, past) and my mount redraws the plate inside plate and band; please keep patching regions by name and calling ctx.onPatched. (3) On the Atlas page everything interactive is outside regions (only stats is a region) and its state lives in the mount closure, so a change of that markup must be a full mount, as your frame comparison already does. (4) The filter chips I draw leave out "Now" unless it is active.
- F11b (trip-landing-mount.js): (1) mountTripLanding handles two things itself by a click listener on the wrap: [data-glance-jump="readiness"] and [data-atl-jump]; they scroll to [data-atl-target] and focus it. Please do not also bind them. (2) The in-page links include buttons with data-section-jump and aria-expanded inside nav.atl-jump: syncSectionJumps should cover them. (3) Slots: hero data-map-from="1024", planIntro data-map-below="1024", no option attributes. (4) openSections is all four at width 0.
- F13b (render-fixture.js, shoot-app.mjs): please add a screen for the Atlas page (renderAtlasPage + mountAtlasPage on a dashboard fixture, root div.dashboard.container.dv-root[data-view=atlas][data-page=atlas]) so it gets the harness checks; I had to use a throwaway script. Note for the trip route: with map=drawn a click on [data-action="map-full"] opens nothing, so the full-screen map can only be shot with live tiles.
- F0 steward (js/views/fixtures/dashboard-models.js): stats.byMonth in the fixtures lists only months that hold a plan, while F4's model is gapless. The calendar chart copes with both (it prints the year wherever it changes), but the fixture does not show the real 29-month case that wraps into rows of twelve.
Notes:

WHAT IS BUILT
- Dashboard (dashboard.js with dashboard-now.js, dashboard-plate.js, dashboard-rail.js): the eight sections of the task table in order, plus empty, load error, stale, generating (with and without a total), failed (own and shared), shared, no cover, no dates, pending briefing, filtered.
- Trip landing (trip.js with trip-hero.js, trip-plan.js): bar, hero, tabs, planIntro, between, planOutro. The classic section cards read as titled sections; the day cards have the day-colour edge, number chip, date over title, theme, facts, photos and "Show N stops".
- Atlas page (atlas-page.js with atlas-stage.js, logbook.js): h1 with the date span and stats, plate switcher, legend, interactive plate, Places list, place card with Previous and Next, passport, calendar bars, facts; empty atlas, load error, stale banner.
- Pure helpers, each with tests: atlasPlates, plateFrame, worldWindow, plateArcs, labelPins, packData/unpackPlate, stampRows, passportLine, railGroups, monthRows, factRows, placeEntries, stepEntry, placeStatus, titleSize, statusParts, readySentence, jumpItems, and the wordings in words.js.

TEST-FIRST, HONESTLY
Each test file was written and seen failing before its module. Three exceptions: the packData test was added in the same step as its code; four tests had wrong expectations of mine and were corrected after the first green run (footer in the error state, the "about" check scoped to drawn rows, a selector, a test title); the DOM halves (plate-mount.js, mountAtlasPage, mountTripLanding) have no unit test and were proven in Chrome only.

DECISIONS WHERE THE BLUEPRINT WAS OPEN
1. Two plates in the dashboard markup: a wide plate (region plate, with region stats beside it) placed before Happening now, and a phone band (region band) after the actions. The skin shows one. Tab order then equals visual order at both widths, as the preview also did. Plan a trip and Import a trip are likewise emitted twice (focus keys new-trip-top and new-trip).
2. cssW (ruling R32): a plate is drawn in the markup for a default size, then plate-mount.js measures each frame and draws it again for its real width, on mount, on resize (ResizeObserver) and after a patch of plate or band. What a plate is drawn from travels in the markup as data-atl-pins (compact JSON on the wide plate's frame), because onPatched hands a view no model.
3. Extra dashboard regions beside the contract's: band, planning, past. The rail is five flat regions in page order (planning, next, trips, then the passport panel outside any region, then past). Every direct child of a region is keyed. The next departure is in next only while the filter leaves it in.
4. Filter chips: All, Upcoming, Past, Shared with me, as the task table says. "Now" is dropped unless it is the active filter. A search that matches only a live plan prints "1 match is under Happening now." on the rail.
5. Past months are details groups at every width, two latest open. No "Show all past plans" button is drawn; the groups open themselves and filter.expanded opens all.
6. The world plate zooms out north and south only as far as needed when pins are wider than the frame; a regional plate zooms in on its pins and never leaves its outline. Five plates: World, Europe, East Asia, Southeast Asia, Australia. A region is offered only for a pin of a plan; the bare home pin does not count.
7. Regional radios are disabled until the outlines arrive, and hidden if the import fails. Stepping to a place outside the current regional plate switches back to World.
8. Trip: the tab row is not pinned (--tv-pinned-h is the bar alone). No data-map-full or data-map-caption on the slots (defaults). Slots are emitted whenever the plan has days. The map caption sits in Day by day above the narrow slot at every width; the hero map has no caption of its own.
9. Before you go: the region readiness is my own wrapper, holding the count, meter and one sentence plus readinessListHtml (its own head hidden), so a tick refreshes the count too.
10. The in-page links are the first element of planIntro, placed on the tab row from 960 px of container width; they are built from the readiness items, so a past plan has none.
11. The credit chip sits in my own top row of the cover (creditChipHtml with position: static), not inside the frame, so a carried frame never carries old words and a long title cannot reach the chip.
12. Hop tiles keep the component's 4:5 (blueprint 8.5), not the preview's 4:3.
13. The lead card's next-stop box has one fixed height and two lines (label and stop title, no venue line), so "Open today" does not move when the briefing arrives.
14. openSections is all four at min width 0, as the task table says; on a phone that puts Flights, Entry and Stay open above "The days".

DIFFERENCES FROM THE PREVIEW THAT A REVIEWER WILL SEE
- In-progress cards use the shared wording "Still being planned" and "Planning stopped", not "Planning now" and "Stopped after day 4 of 13", and the failed card has no segments (see the request to F5).
- Regional plates label live plans, the next departures and home only, not every city.
- The passport panel on the dashboard has no facts list; the facts are on the Atlas page.
- Sample venue photos point at a test host, so day-card and strip thumbnails show placeholders in every shot.

NOT CHECKED
Safari, Firefox and iOS. The skin uses :has() in about a dozen rules, color-mix(), CSS mask and container queries. The real controllers and the app routes are part 2.

HOUSEKEEPING
No git command except one read-only git status. No deploy, no migration, nothing built into dist/, dev server untouched (answers 200), no preview server started. Scratch folders /tmp/vc1 and /tmp/trippy-build-vc1 are removed; they held crops of the preview PNGs and trip shots with the owner's cards. One slip: a wait loop of mine matched its own command line and ran until I killed it; nothing in the tree was affected.

### From: VA1 Departures on fixtures (status done)
Requests:
- F5 (js/views/shared/readiness-list.js): add a table form of readinessListHtml (role=table, row, columnheader, cell; header row Item, Status, Next step; an area icon per row; the status as its own element), so Departures can drop its own builder in js/views/departures/trip-plan.js. Keep data-key values page-unique: a row keyed by the bare area ("stay") collides with the facts card key "stay", and the harness moved check then reports a false move when the region is replaced.
- F5 (js/views/shared/state-cards.js): give generatingCardHtml and failedCardHtml an option for a line under the title (the plan's dates). Departures inserts it after the first </h3> for now (insertAfterTitle in js/views/departures/parts.js).
- F5 (js/views/shared/photo-frame.js), optional: thumbHtml drops srcset and data-fallback, so for a legacy cover I pass the 250 px fallbackSrc as the thumbnail source. An option to take a CoverModel would remove that.
- F6 (js/views/shared/day-index.js) and F11b (js/components/trip-detail.js): a chip with both data-map-day and data-day-jump picks the day on the map and also opens and scrolls to the day card (trip-detail.js around line 2566), so on the Departures map board the page scrolls away from the map it just filtered. Either offer map-only chips (the contract test would then need another data-day-jump per day, a point for the F0 steward), or let the map win when the control sits in a map board.
- F6 (css/views/shared/trip.css): make .tv-between a query container like the other three wrappers (container-type: inline-size, name tv-landing). Departures makes its own (.dep-between) for now.
- F6 (js/views/shared/glance.js): mark up the cost value so "about" and the figure can be styled apart. Today the whole "about €390" is one span, so Departures sets all of it in large mono.
- F6 (js/views/shared/day-extras.js), minor: .tv-cost-other starts with ". " inside the span, so a view cannot stack the local amount under the lead figure. Departures hides it in the day rows.
- F10 (js/components/dashboard-views.js): Departures adds the region "clocks" and ticks it itself in mountDashboard; your minute patch and my tick agree. The summary sentence, the section counts and the next departure date are outside every region, so they rely on your frame comparison to trigger a full render. The next pass's visible "Open <title>" button is the a.trip-card-link, so the click guard should treat it as the card link.
- F11b (js/components/trip-landing-mount.js, trip-detail.js): Departures hides a closed section card while a [data-section-jump] for it exists, so jumpToSection must add td-day-card--open before it scrolls and focuses (the fixture page does). hero-status is display: contents with two children; ctx.slots.notes sits inside div.dep-notes; the map slot is absent while the plan has no points, so points that arrive later need the between part redrawn.
- F13b (previews/tools): the fixture page has no app nav, so "first trip content within 150 px of the nav" could only be measured from the top of the root (147 px at 390 px). The moved check looks a replaced element up by data-key alone, which is why page-unique keys matter.
Notes:

Both Departures renderers, the skin and the card restyle are built and pass on the fixture page; nothing was tried on a real controller.

DECISIONS TO ACCEPT OR SEND BACK
1. "Before you go" on the trip page is my own builder (beforeYouGoHtml in trip-plan.js), not readinessListHtml. The shared list cannot give table roles, a header row or an area icon. Mine emits the same hooks: data-region="readiness", data-ready-done and data-ready-total, button[data-section-jump][aria-controls=td-section-<target>][aria-expanded=false][data-focus-key=ready-<area>]. Rows are keyed gate-<area>, because the facts card also uses the key "stay". The live one-line form and the dashboard list still use the shared component. Request to F5 below.
2. A closed section card is hidden at every width, not only on phones, while a [data-section-jump] for it exists on the page (CSS :has). A card that no control leads to stays visible, so nothing becomes unreachable on a live or past plan. The preview does the same on desktop.
3. A day chip on the map board carries both data-map-day and data-day-jump, which is all dayIndexHtml offers. On the real controller a click will pick the day on the map and also open and scroll to the day card. Request below.
4. The skin sets container-type: inline-size on .td-day-card for the table-like day row. The open day header still sticks (seen in Chrome). A position: fixed child of a day card would be placed against the card; I found none.
5. Viewport media queries inside the trip page are only those that follow the bar's own 1024 px switch (the pinned bar, hiding the hero action row) plus two phone rules (tab icons, bar dates). Everything else uses container queries: .tv-landing, and my own containers .dep-between, .dep-pass-photo and .td-day-card.
6. To keep the layout still when a briefing arrives, pending blocks hold fixed space. On the live pass the weather is one line under the day counter, not beside it, and "Today" shows the date only. The next pass keeps the height of a three-line route and a weather slot, which leaves some blank space in common cases.
7. Copy: a past plan's dates are labelled "Planned start" and "Planned end"; every board that prints a cost says "Costs are per person, activities only."; day numbers in flaps are not zero-padded.
8. generatingCardHtml and failedCardHtml get the plan's dates inserted after the first </h3> (insertAfterTitle in parts.js, tested). This is string surgery on shared output until F5 offers an option.

MARKUP SETTLED WHERE THE BLUEPRINT LEFT IT OPEN
- Dashboard adds a region "clocks" (keyed children trip and home; [data-dep-clock=<zone>] holding [data-dep-clock-face]). mountDashboard only ticks the clocks, from model.now.iso plus elapsed time, with cleanup through ctx.onCleanup.
- The next pass's "Open <title>" button is the a.trip-card-link itself; its ::after is the stretched part.
- Trip hero: id td-hero is the pass only. The title and status pill are siblings of the photo frame, so a carried or swapped frame takes no words with it. hero-status is one element with display: contents holding the pill and the countdown (or "Day N of M", Open today and the next stop when live). The notes are wrapped in div.dep-notes.
- The map slot is emitted only when points exist; without points the day chips sit under "Day by day" and only jump.
- Entry motion is a .dep-enter class on blocks outside every region, written only when ctx.animate is true and ctx.reducedMotion is false.

NOT PROVEN
- Entry motion and the lamp pulse were not watched: the harness zeroes animation time. The clock tick is unit-tested with fake timers only.
- Hover and focus looks, keyboard order, Safari and Firefox. The skin relies on :has(), container query units, color-mix and display: contents.
- Contrast was computed, not measured on screen: text colours are 4.5 to 1 or better in both themes; the large countdown digit is 4.35 (dark) and 3.55 (light), which passes as large text.

HOUSEKEEPING
- No git command, no deploy, nothing built into dist/, dev server untouched, no preview server started. /tmp/va1 and /tmp/trippy-build-va1 are removed.
- One slip: while stopping my own sweep I ran pkill -f with a pattern that matched any "shoot-app.mjs --fixtures sample --route fixture" process. A concierge run was still listed straight after, so I believe nothing of another builder was killed, but I cannot prove it. Later stops were by PID.

### From: fix VB (status done)
Requests:
- F11 (js/components/trip-detail.js, low priority, for the orchestrator to decide): the classic section card title reads "Where to Stay". On a view-mode page it is now visible on phones in more states (and was already visible from 768 px). The copy rule asks for sentence case, "Where to stay", as the task table writes it. R24 treats the cards as classic chrome, so this is a wording request, not a harness failure.
- Orchestrator: /tmp/vb1-check/keep/ (left by the checker) holds fixture:trip screenshots with the owner's captured cards; hard rule 5 says no owner data stays in /tmp. I did not delete another agent's files.
Notes:

The finding was right and is fixed in css/views/concierge.css; no renderer changed.

WHAT CHANGED
- The unconditional rule that hid every closed section card under 688 px of content is replaced by four guarded selectors, one per card (flights, transport, entry, accommodation):
  [data-view="concierge"][data-view]:has(:where(.ui-ready-row) [data-section-jump="<x>"]) .td-day-card[data-section="<x>"]:not(.td-day-card--open) { display: none; }
  Each weighs 0,6,0. The rule test requires the td-day-card hook right after the scope, and :where() keeps the :has() argument at 0,1,0.
- One more rule in the same block: a closed section card that stays on a narrow page has a 22 px title (the size of a day title). At 28 px "Entry requirements" wrapped to two lines at 320 px. Open cards keep 28 px.

DECISION THE ORCHESTRATOR MAY WANT TO RULE ON
- The checker suggested hiding a card while any [data-section-jump] for it exists. I keyed it on a readiness row only. With the looser guard, a running plan showed a lone Entry requirements card while Flights hid behind the collapsed line's single action, and a past plan showed Flights and Entry but not Stay (hidden behind the Stay fact).
- Result: the task table line "on phones section cards are hidden while closed and open below the list" now holds exactly where the full Before you go list has a row for the card. Everywhere else (past, live, generating over an old plan, or a plan with no row for a card, such as the imported and ground fixtures with no entry row) the card stays in its classic place, closed.
- The Stay fact and the collapsed line's action still open and scroll to their card. The rule follows patches live: patching upcoming to live on the fixture page showed the cards, and patching back hid them.
- If the orchestrator would rather keep the cards hidden and add openers to the brief, the model would first have to say which section cards a plan has. The contract does not carry that today.

OTHER NOTES
- A browser with container queries but without :has() (Firefox 110 to 120) drops the rule and shows the cards closed, as classic does. The build wraps the four selectors in :is(), which keeps that behaviour.
- New tests read the skin with parseCss and parseSelector from js/views/fixtures/checks/css-spec.js (import only). They fail if any rule hides a section card without the row guard, without :not(.td-day-card--open), or outside the narrow container query.
- /tmp/vb1-check/ (the checker's folder) still holds trip screenshots that include the owner's captured cards. It is not mine, so I left it; someone should delete it (hard rule 5). My own scratch folders are deleted.

### From: fix VA (status done)
Requests:
- F13b (low priority, a suggestion): shoot-app.mjs has no check for a heading whose line ends inside a word. overflow-wrap: anywhere keeps such a title out of overflow-x and clipped-text, which is why the harness passed both defects fixed here. A check that swaps the blueprint's long title into each plan title at 320 px and reports a mid-word break would catch this class; /tmp/va1-fix/sweep.mjs shows the detection in about 20 lines.
- F5 (low priority): the Departures progress row puts the plan's dates inside the shared generating and failed cards by splicing markup after the first '</p>' that follows 'class="dv-card-status"' (parts.js insertAfterStatus; if that text is not found it falls back to after the title and the layout still holds). An option on generatingCardHtml and failedCardHtml for trusted markup after the status line would remove the string splice.
Notes:

The finding is correct and is fixed. I reproduced it first (320 px: 'Dubli / n' in a 52 px column, 'Istanb / ul' in 59 px, the long title in 8 lines).

What changed for the finding
- css/views/departures.css, the .dep-srow card: the two-column grid (minmax(0, 1fr) auto) is now a wrapping flex line, as the preview's own .s-top is (flex-wrap, space-between). The title and the status share the first line only when both fit whole; otherwise the status drops under the title and the title keeps the full card width. Every other child takes a full line. This depends on content, not on a breakpoint, so it also fixes the long title at 360 and 390 px, which the grid drew in 5 and 3 lines beside the status (now 2 lines at both).
- Markup I settled: the dates line (.dep-card-meta) now comes after the status line in the DOM, not after the title, so the reading order equals the drawn order (title, status, dates) with no CSS order. New pure helper insertAfterStatus(html, extra) in parts.js; insertAfterTitle is kept, still exported, and is the fallback.
- With the fixture titles, 360, 390, 820, 1280 and 1440 px are unchanged: the status sits at the same x as before and the row heights are the same (189/170 generating, 152 failed, 177/160 from tablet up).

Two further changes that were not in the finding (say so if you want either taken out)
1. Same defect class in the Upcoming board rows at 320 px, found by my long-title sweep. The countdown sat beside the title in an auto column; with three flap digits the title had 84 px, and the long title drew as 'Singapore / , Johor / Bahru & / Kuala / Lumpur'. Any word wider than 84 px would break the same way. Below 360 px the countdown now takes its own line under the title (one max-width 359 px block; live rows are excluded). The title has 194 px and the long title is 2 lines. 360 px and up are untouched. Crops: /tmp/va1-fix/crops/ready-320-dark-board.png and ready-320-light-board.png; long title: /tmp/va1-fix/board-after/board-320-long.png.
2. 'Tell me when it is ready' wrapped to two lines at 320 px because its words were 0.8 px wider than the room. Below 360 px that one button has 8 px side padding instead of 12 and is on one line, still 44 px high.

Things I saw and left alone
- When the status wraps, its lamp's 3 px glow ring sits 3 px left of the title's edge. The board rows' status lamps do the same, so it is consistent.
- At 320 px a flag or the 'Next' tag can wrap alone onto the line after a title that exactly fills the width ('Vancouver and the coast' then the flag). It is ordinary inline wrapping and happens at other widths too.
- In the compact log rows (past plans) the title column at 320 px is 194 px minus the cost. With a very wide cost a single word over about 100 px could still break. The sweep with the long title is clean there, so I did not change it.

/tmp/va1-fix holds only shots and scripts from the sample fixtures (no owner data). I deleted my own before-shots; the checker's /tmp/va1-check has the before state.

### From: fix VC (status partial)
Requests:
- Orchestrator / Q1 integrator (and F7): rule how blueprint 9.4 item 11 counts the Atlas view chunk. As built it is 26,662 bytes gzip against 25 KB and includes F7's world-map.js and the LAND_WORLD outline (the outline literal alone is about 7.3 KB gzip; the chunk without it is about 18.6 KB gzip). If the shipped chunk is what counts, the outline must move to a chunk of its own, which needs VC2 together with F7 (world-land.js) and F9 (vite.config.js).
- Orchestrator / the checker: /tmp/vc1-evidence still holds the checker's six shots. The four open-day-header-*.png files show the owner's stops under the day header (on the fixture trip page the classic cards are the owner's trip, per the header of shoot-app.mjs). Hard rule 5 says to leave no owner data in /tmp. They are not my files, so I did not delete them.
- F13b (previews/tools/page-checks.mjs), optional: the harness printed 'checks passed' on the broken open day header, as the checker noted. A check that would have caught it: after a --click that opens a day card, fail when a tv- element inside the card header has a text box narrower than its longest word (a word broken across lines) or a box under about 60 px wide holding more than two lines.
Unmet Done-when lines:
- the view's JS and CSS are within the budgets of blueprint 9.4 item 11 => CSS is within budget: the built Atlas view stylesheet is 81,171 bytes raw and 11,593 bytes gzip against 12 KB (source file 94,908 bytes, 1,029 lines). JS is over as the chunk is built: the Atlas view chunk is 71,716 bytes raw and 26,662 bytes gzip against 25 KB. That chunk contains F7's world-map.js and the world outline LAND_WORLD (the outline literal alone is about 7.3 KB gzip; the chunk without it gzips to about 18.6 KB). So the line is met only if the world map code and outline are counted u
Notes:

Status is partial for one reason only: the JS budget line needs a ruling (see doneWhen). Both findings are fixed.

What I settled, all in css/views/atlas.css, no markup or API change:

1. Open day header. From 600 px: number chip, then date over title with the weather and cost on one wrapping line under it, and the boxed 'Hide stops' at the right. Below 600 px: the date and 'Hide stops' share the first line, the title (19 px while open, 22 px closed) takes the whole text column, then the facts. Below 600 px 'Hide stops' is a plain label with a chevron, 80 by 16 px; it is not a control, the whole header is the classic toggle. The header stays sticky; I made it compact instead of un-pinning it. On a plan without dates the first line holds only 'Hide stops'. A skin that sets --tv-day-extras-display: contents has to give .tv-day-facts its own display in an open card; that is the trap the first pass fell into.

2. Desktop dashboard. The Trips grid is display: flow-root from 1024 px; .atl-ahead floats left, .atl-passport floats right with the 24 px gap as its left margin, .atl-rg--past has clear: left. The order in the markup and the tab order are unchanged. Months of Past that begin beside the Passport keep to the left column; months that begin below it take the page width. The widths are 0.6183 and 0.3816 of (100% minus the gap), which leaves about 0.1 px of slack so the right float can never drop under the left one.

3. Past rows now sit in fixed 342 px columns (a third of the 1280 px page), as many as fit: three across the page at 1280 and 1440, two from 1024 to about 1271, one beside the Passport. My first version of this fix let the columns stretch, and my own sweep showed the cost figures of neighbouring months ending at different places (x 771 and 507 in the noCover state at 1280); with fixed columns they end at the same x everywhere. What this costs, so the reviewer knows what to look at:
- Beside the Passport the rows use 342 px of a column that is 449 to 637 px wide, so up to about 290 px beside the list is unused. It is a compact list next to a panel, not a gap in the page flow.
- Across the page the columns are packed to the left and no longer stretch: at 1440 about 50 px stays free on the right, between 1024 and 1271 the two columns use 716 px of 836 to 1083.
- A month that begins within the 32 px margin under the Passport panel still keeps to one column. This occurs in the noCover and homeCity fixtures at 1280. With one plan per month it cannot be seen; with several plans in such a month they would be listed in one column where three would fit.

Not verified, or verified only indirectly:
- Months with several plans: the sample fixtures have one plan per month, so I checked columns, overlap and wrapping by cloning sample rows in the page (no file touched). No fixture covers this.
- The open header was checked on day 1 only, and by measurement on the upcoming, undated, multiCity and live fixtures.
- Nothing was checked on the real controllers.

Housekeeping: my scratch folder and temp build under /tmp are deleted and I started no preview server. The other modified files that git status shows in the tree are other builders' work.

### From: gate G3 integrator (green True)

Edits:
- js/views/boundaries.test.js (for F0 steward): Removed the stale PENDING.motionQuery entry for js/components/dashboard.js (F10 now reads prefersReducedMotion()). No rule loosened; the smoothScroll entry stays.
- js/views/copy-rules.test.js (for F0 steward): Added 'js/components/trip-landing-mount.js' to SOURCES beside trip-landing.js (F11b's request). The file passes the copy rules.
- js/views/contract.js (for F0 steward): Comment only, on TripLandingParts (F11b's request): hero-status, bar-actions and a glance region drawn in the hero or bar are in the markup from the first render; the region name prep-card belongs to the page and a view never emits it.
- vite.config.js (for F9): Applied F9's own fix as written: a stylesheet is precached only when a precached chunk imports it or index.html links it. PRECACHE_ASSETS loses only assets/leaflet-*.css. The dev server restarted itself and stayed on 5287.
- js/components/trip-detail.js (for F11): When the profile summary arrives after the landing was drawn, the Spending grid is now redrawn too (refreshTotals after setLandingProfile). Proven with --delay profile=1500 on the sample trip: the ring read MAD 4,200 before and 'about €386 of about €644' after, matching the landing. File is 3,620 lines.
- js/views/shared/world-land.test.js (for F7): The STATIC pattern also matched a dynamic import( that starts a line, so it failed on js/views/atlas/atlas-page.js, which loads the regional outlines dynamically as the blueprint wants. Added a lookahead that excludes import( and two cases to 'the check can fail'.
- js/settings/settings-page.js (for F12): PICKER_IMAGES set to true, as its own comment instructs for the change that adds the six images. Without it Settings drew the placeholders on the gate build.
- previews/tools/shoot-app.mjs (for F13b): (1) VIEW_MODULE now matches assets/view-<8 character hash>.js only; before, --view classic on a build also blocked view-picker-<hash>.js and Settings showed an error card while the tool printed 'checks passed'. (2) In the style-drift switch run for --route '#/atlas' --view atlas, the route is opened again after the switch, so the Atlas page is compared with the Atlas page; before, it was compared with the dashboard and could never pass.
- previews/tools/capture-baseline.mjs (for F13b): Same VIEW_MODULE narrowing as in shoot-app.mjs, so the two tools agree. The check exits 0 after the change.
- js/auth/auth-ui.test.js (for F8): The test's sample account used the owner's first name with his home city and currency (R9 forbids names from the fixture rows in a test file). Replaced with the sample account's (Sam, Lisbon, Portugal, EUR); 22 of 22 pass.
- public/img/views/ (six new .webp files) (for integrator (gate G3 task)): Written by `shoot-app.mjs --task picker` from the sample account: departures, concierge and atlas, each in dark and light.

Open points:
- [VC] (defect) js/views/atlas (view chunk): Atlas JS is over budget on the gate build: 26.97 kB gzip against 25 (71.71 kB raw). CSS is within (11.72 of 12). A miss fails Q1.
- [VC] (defect) js/views/atlas/trip-words.js: jumpItems() gives the in-page links in readiness order (Flights, Stay, Entry); the task table and the section cards are Flights, Entry, Stay.
- [VC] (defect) js/views/atlas, js/views/shared/world-map.js (F7): On the world plate the 'Home' label is overlapped by a nearby live pin and by the selection ring when home is close to a plan (seen again on the gate build, Lisbon and Seville). placeLabels() is F7's, so this may be a request to F7. The checker's point about the failed trip page's status card through ctx.slots.notes was cut off in my task text; carry it over from the checker's report.
- [VA] (defect) js/views/departures, css/views/departures.css: Checker's open points, not re-examined here: the filter row wraps raggedly at 320 px; a flag chip is orphaned after a title that fills its column; 'Open today' and 'Whole trip' float mid-card on desktop when the second column is taller; 'about' is set in the large mono figure on the trip facts card (may need a hook from F6's glance).
- [VA] (defect) js/views/departures/trip-hero.js: New at this gate. With --state home-city on the gate build, the trip hero has no .ui-route when the page boots and has one after a view switch. Likely cause: the route sits in the hero outside any region, so a profile summary that arrives after the first draw cannot add it. May be F11's to solve instead.
- [VB] (defect) js/views/concierge, css/views/concierge.css: Checker's open points, not re-examined here: in the light theme the day numeral on a pale placeholder thumbnail is white; the third short-hop tile is cut at 390 px on the empty dashboard; the desktop finder row is mirrored against the preview; the desktop trip page puts the section cards before 'Where you will be' and 'Ways to save' (the contract's nesting, for the design review).
- [F10] (defect) js/components/dashboard.js: Keyboard focus drops to BODY after 'Try again' on a failed plan in view mode: the handler disables the focused button before the re-render, so paint() holds nothing and keepFocus never runs. Not fixed here because there are several possible fixes (aria-disabled, re-focus before rerender, remembering focus in the controller).
- [F10] (defect) js/components/dashboard-views.js: New at this gate. With --state chooser on the gate build, when the view changes through synced prefs while the one-time chooser is shown, the dashboard switches but the chooser's selected card stays on the old view.
- [F10] (defect) js/components/dashboard-views.js: Still proven only indirectly: the import onChange re-render through a real import, and open-atlas on a real button. The builder's atlas proof script no longer matches the Atlas page text.
- [F11] (defect) js/components/trip-landing-mount.js: On a live trip the gate build gives different stuck-dependent styles between boot and switch: Departures .tv-tabs-back is flex at boot and none after; Atlas .tv-bar-title opacity is 1 at boot and 0 after. In two-live, Departures shows .tv-map-fallback after a switch where boot shows the live canvas. Concierge is equal. Needs a look at scroll position and map mount after a view switch on a live plan; it may also be the harness comparing two scroll positions.
- [F11] (defect) js/components/trip-landing-mount.js: Carried over: the DOM half of the landing has no test in the tree (R34 defers it to Q1); the realtime row path and flap numbers are unproven in a browser. Minor: the Spending ring's second line reads 'MAD 4200' without a thousands separator where the classic ring reads 'MAD 4,200'.
- [F13b] (defect) previews/tools/shoot-app.mjs: The style-drift switch run does not replay what the shot did, so it fails by construction with --click (menu open at boot, closed after the switch) and in the stale and offline states (the second load is not repeated). Also still open from the builders: holdMark counts images that have not loaded; --state takes a comma list as one combined state, which the header does not make plain; capture-baseline has no --retry.
- [F9] (defect) index.html, js/main.js: Done-when line not re-proved at this gate: a reload with a stored session paints the view-shaped skeleton with no change of shape when the page arrives. The dashboard it waited for is in now; the harness cannot shoot the skeleton.
- [orchestrator] (ruling) js/views/fixtures/stub-view: Three requests to change the frozen stub were declined: reserve space for data-briefing="pending" and key the trips region (F10), size or replace the plain cover img offline (F11b), hide the bar title on phones (F6, optional). The stub is dev-only and changes only with the contract. The checks they were meant to unblock pass on the three real views: --delay briefings=1000 at phone and desktop with sample and owner fixtures, and generating-hold with owner fixtures on dev and sample on the gate build. Rule the stub an exception for moved and generating-hold.
- [orchestrator] (ruling) js/lib/square-mode.js: The comment blueprint 4.5 wants at STORAGE_KEY and QUERY is still missing. Not added: the file has no owner in the table, and editing it would break gate check B5. Name an owner.
- [orchestrator] (ruling) js/lib/trip-overview-model.js (F4): Stored plan text reaches the landing with banned glyphs (U+00B7 and U+2013 on the owner's imported plan, per F11b). Decide: F4 cleans stored titles and names, or stored text in the landing is exempt as in the classic panels (R24).
- [orchestrator] (ruling) : Open decisions passed on unchanged: F13b's two additions beyond the 9.3 table (signed-out state; hot-update socket kept shut in the tool's pages), both of which worked here; F9's first offline start without cached fonts and favicon; F11b's wording of the silent-refresh Done-when line against F7's setPoints refit; F11b's request to F2 for a writeQuickTick export in tick-store.js.

Notes:

Gate G3 is green: B1 to B4 pass, B5, B6 and B8 hold, and every B7 route renders its view with no page error. One caveat on scope: the request list in my task text was cut off after F10's request to F13b, so any requests from VA, VB or VC to shared-component owners never reached me and none was acted on.

B5. 33 modified existing files, all in the owner table or package.json / package-lock.json; css/components/dashboard.css is untouched. trip-detail.js is 3,620 lines (cap 3,696). dashboard.js is 1,007 against 961 at HEAD, +46 (cap 60). New untracked this gate: public/img/.

B7, on the gate build served at port 5310 (stopped afterwards; the dev server on 5287 is still up):
- '#/' and '#/trip/<id>' with sample fixtures: 24 shots (three views, phone and desktop, dark and light), all 'checks passed', style-drift included.
- '#/settings': 12 shots pass; the real Settings page shows the three picker images of the current theme, so six across both themes.
- '#/atlas': draws the Atlas page with the atlas view and passes style-drift. With departures or concierge the shot is byte-identical to the '#/' dashboard. With the atlas pref and the view chunk blocked it goes to '#/' in classic with one toast.
- Square viewport with a view pref draws classic on both routes.

B8. No file under public/, js/ or css/ holds the owner's display name, his user id or any of the 658 uuids in previews/fixtures. The one hit for his first name as a whole word was js/auth/auth-ui.test.js, now replaced.

F13b's first Done-when line, re-proved in part:
- Gate build: every state except signed-out, run one at a time for the three views at phone width. 114 shots, 97 clean, 17 style-drift failures, no page-error and no view-not-rendered. The 17 are the tool limits and the findings listed in failures.
- Dev: ran clean for stub, classic, signed-out, fixture:dashboard, fixture:trip, fixture:gallery, --prefs, --now, --scroll, --full, wide and 320x700, and the More sheet on the trip bar for all three views.
- Not run: the full state list on dev, and owner fixtures beyond the two F10 checks.

Other requests:
- F7's Leaflet line: confirmed on the gate build.
- F7's request to F13b about slot attributes on fixture:trip: already in fixture-trip-screen.js.
- F9's request to F10 about a failed atlas view on '#/atlas': holds.

Housekeeping. No git write command, deploy or migration was run. My scratch folder in /tmp is deleted. Logs of the state runs and the two owner-fixture runs are in previews/gates/g3-shots/logs (check names only); shots are under previews/gates/g3-shots/gate-*. A pkill of mine once stopped my own preview server; it was restarted on the rebuilt snapshot and nothing else was affected.

### Gaps found by the wave 3 checkers (all severities; some were fixed in the fix round, check before acting)
- [F10] (minor) Done-when line 4 is not met by the letter: the stock check `--delay briefings=1000` fails `moved` on the stub in a fresh context. This is not an F10 defect. The frozen stub reserves no height for `data-briefing="pending"`, so the F0 steward must change the stub, or the orchestrator must rule the stub an exception for this check.
  Evidence: `node previews/tools/shoot-app.mjs --fixtures sample --route '#/' --view stub --viewport phone --state ready --delay briefings=1000` exits 1: "FAIL moved: 17 of 30 elements in the first viewport moved ... a "Open today" from 12,354 to 12,426 ... h2 "Your trips" from 12,612 to 12,780". The fixture page without the controller fails the same way with the same offsets (+72, +168): `--route 'fixture:dashboard/briefingPending?then=ready&after=1000' --view stub` gives "17 of 31 elements ... moved". Con
- [F10] (minor) Done-when line 4, second half: the stock generating-hold check fails with owner fixtures at phone and at desktop on the current code. The builder reported the phone failure only. This is not an F10 defect. The stub's trips region has unkeyed children, so patch.js replaces the whole region on each poll and carries only loaded images; the harness also counts unloaded lazy images. F0 steward, F5 or F13b must act.
  Evidence: `node previews/tools/shoot-app.mjs --fixtures owner --route '#/' --view stub --viewport phone --state generating` exits 1: "FAIL generating-hold: image nodes were replaced" (3 files); `--viewport desktop` exits 1 (2 files). Sample fixtures pass at both widths ("held for 2 progress polls with 2 open groups and 7 images marked"). /tmp/f10/hold.mjs owner, re-run by me: 12 images marked, 8 loaded; the 4 replaced nodes are all `loaded:false, lazy:true` at top 2003 to 2667 px; every loaded image is th
- [F10] (minor) Keyboard focus drops to BODY after "Try again" on a failed plan in view mode. The handler disables the button before the re-render, so paint() finds no held element and keepFocus never runs. The action itself works, with no skeleton and the scroll kept. The builder's hooks.mjs does not check focus for this hook.
  Evidence: /tmp/f10chk/probe2.mjs (stub, sample, state failed; focus `[data-retry-trip]`, press Enter): "PASS Try again by keyboard: generating card in place, no skeleton, same root, scroll kept [y0 624, y 624]" then "FAIL focus after Try again is still inside the page [active BODY, activeIn false]". Code: js/components/dashboard.js:712 (`retryBtn.disabled = true`) and js/components/dashboard-views.js paint(), where `held` is read from document.activeElement at paint time.
- [F10] (minor) The builder's atlas proof no longer reproduces as reported (15 of 15): 3 checks fail on the current tree. The cause is the script's text patterns against the Atlas builder's in-flight page text, not the route. The route behaviour holds under my own probe and the stock harness.
  Evidence: `node /tmp/f10/atlas.mjs` gives "3 FAILED" (log in /tmp/f10chk/builder-scripts.log): the script expects /\d+ trips planned, .../ and /trips planned/, while the page now reads "11 plans 12 countries 94 days planned". /tmp/f10chk/probe6.mjs passes 4 of 4: error state on a direct load has one h1, an alert and one retry; Try again by keyboard redraws in place with no skeleton, still on #/atlas, focus kept; statistics equal the dashboard's (11, 12, 94). Stock harness `--route '#/atlas' --view atlas` 
- [F10] (minor) Two hooks are proven only indirectly, as the builder disclosed: the import `onChange` re-render was not driven through a real import, and `open-atlas` was clicked on an injected button because the stub draws none.
  Evidence: js/components/dashboard.js:663 (`onChange: () => rerender()`) is the same call that retry-trips makes at :667, which is proven. /tmp/f10/hooks.mjs injects `<button data-action="open-atlas">` and passes "open-atlas asks for #/atlas".
- [F11b] (minor) When the profile summary arrives after the landing was first drawn (a device with no saved summary for this user: first sign-in on the device, or the first open after this release), the landing's cost switches to the home currency but the Spending tab keeps the trip-currency total and ring until the next edit or reload. setLandingProfile refreshes hero-status, glance, readiness, dayindex and days, and never redraws the Spending grid.
  Evidence: Probe /tmp/f11b-check/probe-profile.mjs (sample fixtures, stub view, trippy_profile_cache empty, profile answer held 4 s). Before the profile: glance cost "MAD 4,200 per person, activities only", Spending total "MAD 4,200". After: glance cost "about €386 per person, activities only. MAD 4200", Spending total still "MAD 4,200", ring still "MAD 4,200", no page error. Code: /home/dmgadmin/travel/dev/js/components/trip-landing-mount.js:347-352; the Spending grid is only redrawn in refreshTotals at /
- [F11b] (minor) The new file js/components/trip-landing-mount.js is not in the copy-rule test's file list, so its strings are not checked by the rule tests. That list belongs to the F0 steward, so this is a request for the steward, not an edit F11 could make.
  Evidence: /home/dmgadmin/travel/dev/js/views/copy-rules.test.js:93 lists 'js/components/trip-landing.js' and not the mount file. My own grep of both landing files and of the added lines in trip-detail.js for U+2014, U+2013, U+00B7, U+2022 and U+2026 found nothing.
- [F11b] (minor) The DOM half of the landing (mountLanding, refreshLanding, swapLandingCover, holdLanding, the tick writer, the minute tick, the entry timeout) has no test in the tree. Its only proof is the builder's scratch scripts in /tmp/f11b, which open the hot-update socket and so break whenever another builder saves a file. Ruling R34 defers DOM helper unit tests to Q1, so this is within the rulings, but a regression here would not turn any tree test red.
  Evidence: js/components/trip-landing.test.js imports only from ./trip-landing.js (88 tests, all on pure functions). The builder's scripts as shipped failed twice for me from page reloads: prove-b.mjs crashed at line 205 (card null) and prove-c.mjs printed "FAIL [desktop] Regenerate from the menu opens the edit dialog and focus returns to the More trigger [body]" then crashed. With the socket blocked in a scratch copy (/tmp/f11b-check/harness.mjs) the same sections passed: prove-c 25 of 25 and 51 of 51, pr
- [F11b] (minor) Not proven in a browser by anyone: the realtime row path (patchActivityPhoto with its 500 ms settle, and a collaborator's edit arriving over the socket) and flap numbers. The harness refuses the realtime socket and the stub view draws no flaps.
  Evidence: By reading only: /home/dmgadmin/travel/dev/js/components/trip-detail.js:2931 calls landingChanged(view, 'photos', { settle: true }), which ends in the same refreshLanding that applyPhotoSnapshot uses (that path passed: prove-a 'coords' 3 of 3). The collaborator path goes through handleActivityChange to the same isEditorOpen check that the generation-finish notice proof exercised (prove-b 'notice' 7 of 7).
- [F12] (minor) In the production build every view chunk now statically imports the whole Settings page chunk. Settings imports js/views/shared/styles.js as the blueprint requires, and the bundler folded the shared stylesheet module into the settings-page chunk. Opening any dashboard or trip view therefore loads and evaluates the Settings code and its CSS. Nothing breaks and both are precached, but it is a bundle regression since G2. Fix belongs to F9 (vite.config.js, a chunk group for the styles module), not to F12's files.
  Evidence: `npx vite build --outDir /tmp/f12chk/build` (deleted afterwards): assets/view-CpIGITjH.js, view-KkxsmzeA.js and view-se2k2bvC.js each contain `import"./settings-page-0S1OxCb9.js"`. settings-page-0S1OxCb9.js is 35,195 bytes and settings-page-Q-lrJBjx.css is 64,976 bytes, holding .ui-btn, .ui-picker and .st-page rules together; there is no styles-*.css. The G2 build /tmp/trippy-build-f9 has styles-NxQ3ASkk.css, a 246 byte settings-page chunk and no such import in the view chunks. /tmp/trippy-build
- [F12] (minor) The build now emits a chunk named view-picker-<hash>.js, because the picker is shared by dashboard-views and settings-page. It matches the tools' view-module pattern, which is the case F13b asked to be told about. On a preview build with `--view classic`, Settings cannot load and shows main.js's load-error card, yet the tool prints 'checks passed'. Acceptance shots from vite preview would silently capture an error card for classic Settings. Fix belongs to F13b (the pattern in shoot-app.mjs:109 and capture-baseline.mjs:92) or F9 (chunk name).
  Evidence: The pattern is `/assets/view-[\w-]+\.js$`. Static importers of assets/view-picker-vgnTxDNP.js: dashboard-views-CNkhVpjJ.js and settings-page-0S1OxCb9.js; the G2 build has no view-picker chunk. `node previews/tools/shoot-app.mjs --server preview --base http://localhost:5399 --route '#/settings' --view classic --viewport desktop --theme dark --fixtures sample` printed: 'note: view modules blocked: 2', 'not counted (no view root on this page): small-target: ... button.btn.btn--primary "Try again" 9
- [F12] (minor) While the device is online, a view that cannot load is never reported in the picker. The registry (F1, js/views/registry.js) reloads the page instead, and clears its once-per-session mark as soon as the active view loads after that reload, so every retry reloads again. The selection and stored pref stay correct. F12's own wiring is right: the line appears when the registry rejects. The fix is F1's (do not clear the mark on another view's success), or F12 could carry a note across the reload.
  Evidence: /tmp/f12chk/t2b-fail.mjs on the dev server, requests for /js/views/concierge/view.js aborted. First pick of Concierge: checked 'atlas', status 'Atlas is on.', chunk-reload flag null, page loads 1. Second pick: the same, page loads 2. /tmp/f12chk/t2c-fail.mjs with sessionStorage chunk-reload set to '1': status 'That view could not load. You are still on Atlas.', checked atlas, trippy-view atlas, no reload (shot /tmp/f12chk/picker-failed-phone.png). Offline gives the same line. Registry lines 88 t
- [F12] (minor) The click and change handlers have no automated test. js/settings/actions.js (275 lines) and settings-page.js (268 lines) hold the destructive delete path (own ids only, keepProfile true), the rollback on a failed save and the focus keeping; these were proven only by browser scripts the builder deleted. The Tests-first line asks only for sections.test.js and notify.test.js, so the requirement is met, but a later regression in the delete path would not turn a test red.
  Evidence: `ls js/settings/*.test.js` gives city-combobox, notify, part-patch, profile-fields, sections and sections.page; none imports actions.js or settings-page.js. The project has no jsdom or happy-dom in package.json. My own browser run of these paths passed (/tmp/f12chk/t5-data.mjs, t4-profile.mjs, t3-square-chips.mjs).
- [VB] (major) On a phone, the classic Flights, Entry requirements and Where to stay cards cannot be opened in any state where Before you go has no row for them. The view hides every closed section card below 688 px of content, and the only openers are the readiness rows and the Stay fact. Past plan: Flights and Entry have no opener (imported past plan: Stay neither). Live plan whose flights are booked, or with everything done: no opener for Flights. Generating over an old plan: no opener for Flights or Entry. Classic shows these cards closed at every width, so this loses access to stored content (suggested or booked legs, stay options) and touches blueprint 11 items T6 and T16. Entry stays reachable through the Prep tab (#td-visa-slot); Flights and Stay have no other place. It follows from two lines of the task table taken together (cards hidden while closed on phones; readiness collapsed while live and gone when past), so the orchestrator may want to rule, but the hiding rule is in VB's stylesheet and a guard there would fix it (hide a closed card only while a [data-section-jump] for it exists).
  Evidence: css/views/concierge.css:904-906: `@container con-body (max-width: 687px) { ... .td-day-card.td-day-card--section:not(.td-day-card--open) { display: none; } }`. `node /tmp/vb1-check/keep/reach.mjs` (section-jump targets emitted by renderTripLanding): upcoming [accommodation, flights, entry, checklist]; live fixture [accommodation, flights]; live with travel done [accommodation]; live all done [accommodation]; past [accommodation]; past imported []; generating [accommodation]. Cause of the live ca
- [VB] (minor) Light theme: the day numeral on a day-list thumbnail is white with a soft shadow even when the thumbnail is the pale placeholder (no photo, or a photo that failed, which is every row offline). It can still be made out, but white on pale peach or mint is far below any contrast target. Dark theme is fine.
  Evidence: css/views/concierge.css:772 `.tv-day-row > .ui-thumb + .tv-day-num { color: var(--on-photo); text-shadow: ... }` applies to placeholder frames too. Screenshot crop /tmp/vb1-check/keep/trip-upcoming-phone-light-daylist-crop.png (days 3 and 4); also visible in /tmp/vb1-check/keep/trip-upcoming-phone-light.png.
- [VB] (minor) Desktop trip page order differs from the preview: Flights, Entry requirements and Where to stay come before Where you will be and Ways to save; the preview puts the two landing sections first. This is the contract's nesting (section cards sit before the `between` part), so it is drift the view did not choose, noted for the design review.
  Evidence: Compare `node previews/tools/shoot-app.mjs --fixtures sample --route fixture:trip/upcoming --view concierge --viewport desktop --theme dark --full --out <dir>` with previews/b-concierge/trip-desktop.png. I deleted my own desktop shot because it shows the owner's classic cards (ruling R11).
- [VB] (minor) Empty dashboard on a 390 px phone: the third short-hop tile is cut at the right edge (a sideways rail), where the preview shows three tiles side by side inside the width.
  Evidence: /tmp/vb1-check/keep/dashboard-empty-phone-dark.png beside the empty-state block in previews/b-concierge/dashboard-phone.png.
- [VB] (minor) Desktop dashboard finder row is mirrored against the preview: search on the left and the filter chips on the right; the preview has chips left and search right.
  Evidence: /tmp/vb1-check/keep/dashboard-ready-desktop-dark.png beside previews/b-concierge/dashboard-desktop.png.
- [VB] (minor) Test-first was not kept for all of it (ground rule 2): parts.test.js and three later cases were written after their code. This is the builder's own statement; the tests themselves are sound.
  Evidence: Builder report, doneWhen item 1. Ten mutations I ran on a temporary copy were all caught by the task's tests and the rule tests (section order, wholeHref, past spend order, unescaped lead title, unescaped hero title, delete on a shared failed plan, motion ignoring ctx.animate, live readiness not collapsed, imported brief form, day heading in words): 1 to 53 failing tests each.
- [VC] (major) An open day card has a broken header at every width. The cost line is squeezed into the 36 px number column and wraps one word per line. At 320 px the title column is 47 px wide, so the day title breaks inside words. The header is sticky, so on a phone it covers a large part of the screen while the day's stops are read. The fix is in VC's own file: the skin sets --tv-day-extras-display: contents (css/views/atlas.css:675), and its open-state rules (atlas.css:963-966, 988) do not undo the shared rule that makes .tv-day-facts display: contents in an open card (css/views/shared/trip.css:434). The weather and cost spans therefore become unplaced items of the header grid.
  Evidence: Screenshots (sample data only): /tmp/vc1-evidence/open-day-header-phone320-dark.png, open-day-header-phone390-dark.png, open-day-header-desktop1280-dark.png, open-day-header-desktop1280-light.png. Reproduce: node previews/tools/shoot-app.mjs --fixtures sample --route 'fixture:trip/upcoming?map=drawn' --view atlas --viewport phone,320x700,desktop --theme dark --click '[data-day-jump="0"]' --scroll 4900 --out <dir> (the harness reports 'checks passed'; it does not catch this). Measured in Chrome o
- [VC] (major) Desktop dashboard: when the Upcoming rail is short or empty, the left column is a long empty stretch with only the dashed rail line, because Past starts only below the Passport panel in the right column. This shows in the required state 'nothing upcoming', and is worse when the Past filter chip is on (no heading at all in the left column, and the first result is about 750 px below the chips). I rated it major as dead space far beyond spacing drift; it is not an overlap or overflow, so the orchestrator may weigh it lower.
  Evidence: Screenshots (sample data): /tmp/vc1-evidence/dashboard-nothingUpcoming-desktop-dark.png and /tmp/vc1-evidence/dashboard-filtered-desktop-dark.png. Reproduce: node previews/tools/shoot-app.mjs --fixtures sample --route fixture:dashboard/nothingUpcoming (and fixture:dashboard/filtered) --view atlas --viewport desktop --theme dark --full --out <dir>. Measured at 1280x860 (page y in px): nothingUpcoming: rail end line bottom 893, passport panel 805 to 1307, Past region top 1339, so 446 px of empty c
- [VC] (minor) The in-page links beside the tabs read 'Day by day, Before you go, Flights, Stay, Entry'. The task table says Flights, Entry, Stay, and the section cards on the page are in the order Flights, Entry requirements, Where to stay, so the links do not follow the page.
  Evidence: js/views/atlas/trip-words.js:65-76 (jumpItems follows the order of readiness.items); pinned by js/views/atlas/trip.test.js:261-264. Seen in my desktop shots of fixture:trip/upcoming at 1280 px, dark and light (not kept: they showed the owner's cards).
- [VC] (minor) On the world plate the 'Home' label is overlapped by a nearby live pin and, on the Atlas page, by the selection ring, when home is close to a plan (Lisbon and Seville in the sample account). The label side is picked by the shared placeLabels() in js/views/shared/world-map.js (F7), so this may need a request to F7 rather than a skin change.
  Evidence: The builder's own shots: /home/dmgadmin/travel/dev/previews/gates/g3-shots/atlas/atlas-page-ready-phone-dark.png and fixture-dashboard-ready-atlas-desktop-dark-ready.png ('Home' sits under the ring and pin beside 'Spain, day 7 of 10').
- [VC] (minor) Failed trip page: the classic status card placed through ctx.slots.notes keeps its classic look inside the Atlas hero (pill-shaped 'Try again', red outline, heavier heading face) beside the skin's squared buttons.
  Evidence: node previews/tools/shoot-app.mjs --fixtures sample --route 'fixture:trip/failed?cards=none&map=drawn' --view atlas --viewport 320x700 --theme dark --full --out <dir>: the card 'We couldn't build this itinerary' with a pill button under the cover.
- [VC] (minor) The saved Atlas page shots for review are first screens only, so the passport stamps, the calendar bars and the facts list are not in the review set beside atlas-phone.png and atlas-desktop.png.
  Evidence: file previews/gates/g3-shots/atlas/atlas-page-ready-*.png: 780x1688 and 1280x860, against previews/c-atlas/atlas-phone.png at 780x5310. I rendered the full page myself (renderAtlasPage + mountAtlasPage in the fixture page root, sample 'ready', 'empty', 'error'; phone, 320 px, desktop; dark and light): it matches the preview and has no overflow, one h1, no page errors.
- [VA] (major) At 320 px the dashboard's 'Still being planned' and 'Planning stopped' cards squeeze the title into a 52 to 59 px column and break it mid-word, while the status beside it keeps 123 to 130 px. 'Dublin' draws as 'Dubli / n' and 'Istanbul' as 'Istanb / ul'. The blueprint's long-title string 'Singapore, Johor Bahru & Kuala Lumpur' (9.4 item 8) becomes 8 lines of fragments, 180 px tall. Both states and the 320 px width are required by the task. The harness does not catch it. At 360 and 390 px the title stays on one line.
  Evidence: Screenshots: /tmp/va1-check/edge/fixture-dashboard-generating-departures-320x700-dark-ready.png and /tmp/va1-check/edge/fixture-dashboard-failed-departures-320x700-dark-ready.png (crops: /tmp/va1-check/tiles/gen-320-dark.png, fail-320-dark.png, gennd-320-dark.png); long title: /tmp/va1-check/long-title-320-generating.png. Probe (/tmp/va1-check/probe.mjs, 320x700): generating {title 'Dublin', titleWidth 52, titleLines 2, statusWidth 130, cardWidth 194}; failed {title 'Istanbul', titleWidth 59, ti
- [VA] (minor) At 320 px the filter row wraps raggedly: 'All, Now, Upcoming' fill the first row with a square right end, and 'Past 7' drops to the second row beside 'Shared with me' as a separate box, shifted 1 px left by its negative margin. Usable, but it no longer reads as one segmented control.
  Evidence: /tmp/va1-check/fixture-dashboard-ready-departures-320x700-dark-ready.png (crop /tmp/va1-check/tiles/my-dash-320-dark-02.png). departures.css lines 435 to 450: '.dv-chips { flex-wrap: wrap }', '.ui-chip { margin-left: -1px; border-radius: 0 }', and the rounded end only on ':nth-child(4)'.
- [VA] (minor) A flag chip is orphaned on a line of its own after a title that just fills its column.
  Evidence: Desktop 1280: 'Vancouver and the coast' in the Upcoming table (/tmp/va1-check/tiles/my-dash-desk-dark-01.png) and 'Cape Town and the winelands' in Past plans (/tmp/va1-check/tiles/my-dash-desk-dark-02.png). 320 px: 'Rome in November', 'Athens long weekend', 'Vancouver and the coast' (/tmp/va1-check/tiles/my-dash-320-dark-02.png and -03.png).
- [VA] (minor) Desktop live pass: when the second column (Later today, Tomorrow, Plan ends, estimate) is taller than the first, 'Open today' and 'Whole trip' float mid-card with about 110 px of dead space under them. The preview pins the two buttons to the bottom of the stub.
  Evidence: /tmp/va1-check/tiles/my-dash-desk-dark-01.png against /home/dmgadmin/travel/dev/previews/a-departures/dashboard-desktop.png (crop /tmp/va1-check/tiles/pv-dash-desk-01.png).
- [VA] (minor) Trip facts card: the whole of 'about €390' is set in the large mono figure. The preview sets 'about' small in the body face beside the large figure. This may need a hook from the shared glance component (F6).
  Evidence: /tmp/va1-check/fold/fixture-trip-upcoming-departures-phone-dark-ready.png against /home/dmgadmin/travel/dev/previews/a-departures/trip-phone-fold.png.
- [VA] (minor) Tests-first is not strict and cannot be verified. The builder reports that tests for dayText, drawCtx, the clock tick and the small markup helpers were added with or after the code. The files are untracked, so there is no history showing the red phase.
  Evidence: Builder's own doneWhen evidence; 'git -C /home/dmgadmin/travel/dev status --short js/views/departures' prints '?? js/views/departures/'.
