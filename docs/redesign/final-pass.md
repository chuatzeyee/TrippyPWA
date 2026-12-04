# Final pass list (for the integrator)

## Hand-overs from the review-fix builders (files they could not touch)
- Owner of js/components/dashboard-views.js (line 544), main half of finding 1: make liveUntil the latest of the live plans' end dates and the end date of the next departure (m.model.next?.trip.dates.end ?? m.model.next?.trip.dates.start), so a plan about to go live is saved with all its stops. Until then my guard only turns the false line into the pending state; offline that pending state stays until a fetch succeeds.
- Owner of js/components/trip-detail.js (line 1520), rest of finding 2: after updateProfile({ nationality }) succeeds (result.error is null), call mergeProfileSummary({ nationality }), a new export of js/data/profile-cache.js. It does exactly the merge the finding asks for: getProfileSummary(), and if there is one, saveProfileSummary(s.userId, { ...s, nationality }).
- Owner of js/views/contract.js (line 134): the doc of TripCardModel.briefingPending should now read: true while the plan's briefing has not arrived, and also while a live plan's saved briefing has no stops row for today. In that second case readiness and weather are non-null on the same card.
- View owners (js/views/**): a live card can now have briefingPending true together with a filled readiness and a filled `today`. Views that test briefingPending first draw the waiting state (Atlas rail chip, Departures today block and side column, Concierge 'Next stop' and 'Tonight' rows), which is the intended result. Nothing needs changing unless a view assumes pending means readiness is null.
- Owner of js/views/fixtures/dashboard-models.js (line 185): the hand-built stats fixture can still produce spendHome with amount 0 when no card has a countable cost. The real model now gives null there; align the fixture if any fixture account has a home currency and no priced plan.
- Owner of js/main.js: no change needed, for information only. handlePrefsChange now also hears origin 'remote' for a change made in another tab of the same browser (through the storage event or just before a local write), and treats it like a change from another device.

Already fixed there:
- 1 (major, guard half) A live plan no longer states 'nothing more is planned today' from a briefing saved before the plan reached today. js/lib/dashboard-model.js: new liveDay() finds today's day row and stops row once; when the day row is dated today and the briefing has no stops row for that date, the card gets briefingPending: true, so all three views draw their pending state. The flag is set on
- 2 (major) Profile summary refreshed after onboarding. js/profile/profile-wizard.js: saveProfile() calls saveProfileSummary(getCurrentUser()?.id, fields) after a successful updateProfile, next to setHomeCurrency. Test: new js/profile/profile-wizard.test.js (drives the page through a small DOM stand-in with the real profile cache on a memory storage): 'refreshes the profile summary, so the views hav
- 2 (major, wizard half) js/wizard/wizard.js: the nationality-only write is now saveOwnPassport(nationality) (a new export; nothing renamed or removed). It awaits updateProfile, and only when the result has no error merges the nationality into the existing summary. A thrown error is now logged with logger.warn instead of being swallowed. Test: new js/wizard/wizard.passport.test.js, 3 tests, seen fai
- Helper for both nationality writes: new export mergeProfileSummary(patch) in js/data/profile-cache.js. It merges summary columns into the saved summary of the signed-in user, writes nothing when no summary is saved, and never touches another user's. Test: 4 new tests under 'mergeProfileSummary' in js/data/profile-cache.test.js, seen failing first.
- 3a (minor, real) Two tabs overwriting each other's preferences. js/data/prefs-store.js: new absorbDeviceCopy() re-reads trippy_prefs_v1 and merges it per key by timestamp (same account only) before setPrefs() stamps and writes, and before a sync merges with the server. It also runs on the window storage event (new optional dep onStorageChange, registered once in initPrefs), so the other tab follow
- 3b (minor, real: JPY and CNY both carry the yen sign in currency-list.js) js/lib/money.js: costEstimate() prints both figures with ISO codes when the trip currency and the home currency are different but share one clear symbol ('about CNY 4,645 per person, activities only. JPY 100,000'). I took the narrower option from the finding: a currency printed alone keeps its symbol, so moneyText(…, 'JPY', 
- 3c (minor, real) js/lib/travel-stats.js: spendOf() returns spendHome: null when no plan was counted into the total or the total rounds to 0; spendUnconverted is kept. Departures already draws nothing for a null spendHome (dash-stats.js:16). Test: 'shows no total when no plan has a cost it can count: nothing was planned for free' in js/lib/travel-stats.test.js, seen failing first.

Skipped there:
- Adding the yen sign to AMBIGUOUS_SYMBOLS (the wider option for 3b): not done on purpose. It would change every yen figure in the app to 'JPY 96,400', also for users with one currency on screen, and money.test.js pins the symbol form.
- Prefs, remaining overwrite windows not closed: adoptUser() tagging an untagged copy and setDirty() after a server write still persist the in-memory copy without re-reading storage first. In a browser the storage event keeps the copy current, so the window is the few milliseconds before the event is 
- Undated day rows of a live plan (no date on the briefing's day rows): their stops can never be matched by date, so the model still gives nextStop null and remainingToday 0 for them, as before. Marking them pending would never resolve. Not part of the finding.
- js/lib/trip-overview-model.js: no change needed for any of the assigned findings.
- Whole test suite: not run, as instructed.
- Owner of js/router.js or js/main.js: to let Done return to the previous trip on browsers without the Navigation API, record in the router whether the current entry was reached by an in-app navigation (for example stamp history.state on push) and expose it; js/settings/actions.js cameFromInside() can then use it instead of returning false.
- Owner of js/services/town-mapper.js: CACHE_PREFIX 'towns-v1-' is now duplicated as TOWN_GROUPS_PREFIX in js/settings/actions.js, with a test that fails if the two drift. Exporting a clearTownCache(ids) would remove the duplicate. Sign-out and deleting a single trip still leave towns-v1-<id> entries behind; only Delete all my trips removes them.
- Owner of js/data/user-prefs.js: setHomeCurrency() still throws when localStorage is full or blocked (saveUserPrefs has no guard). Settings now guards its own call, but other callers such as the profile wizard are still exposed.
- Owner of css/views/shared/common.css: the dashboard chooser (compact picker) still uses the native radio, which is a white disc on dark cards; Settings overrides it only under .st-page. Parts (a) and (d) of the light-theme contrast minor are also in that file, and part (c) is in css/views/atlas.css.

Already fixed there:
- Minor 1 (security), Settings Done can leave Trippy: cameFromInside() in js/settings/actions.js no longer falls back to `history.length > 1`. Back is used only when the Navigation API shows the previous entry has this origin and path; without the API, or when its entries cannot be read, Done goes to the dashboard. Proof: js/settings/actions.test.js, 'Done always lands on a page of Trippy' (7 cases;
- Minor 2, control stuck on Saving: afterProfileSave() in js/settings/actions.js now runs each device write (home currency, locale, profile summary) in its own guard and logs a warning, so the summary save, the Saved status and the page refresh still run. Proof: js/settings/actions.test.js, 'a profile save whose device copy cannot be written' (2 cases failed before with the QuotaExceededError reject
- Minor 3, town groups left after Delete all my trips: deleteTrips() now removes 'towns-v1-<id>' for each own trip id, next to clearTicksFor(). Keys are matched whole, shared trips keep theirs, and nothing is removed when the delete fails. Proof: js/settings/actions.test.js, 'Delete all my trips' (4 cases; the removal case failed before). One case reads js/services/town-mapper.js and fails if its ke
- Part (b) of the light-theme contrast minor, the one part in my files: the Home city placeholder in css/components/settings.css now uses --ink-secondary. It measured 3.72 to 1 on the field background in the light theme, the reviewer's figure. Proof: js/settings/settings-css.test.js computes the contrast from css/tokens.css for both themes and requires 4.5 (the light case failed before).
- View picker at 640 px and up: the radio was drawn over the preview image, on top of the avatar in the screenshot. The card is now a grid with the radio beside the view name. Proof: js/settings/settings-css.test.js 'lays the radio out beside the name, not over the preview' (failed before), and the shots.
- View picker radio in both themes: an unselected native radio was a solid white disc on the dark card and read as selected. settings.css now draws it as an empty ring, filled in terracotta when chosen, with the native radio restored under forced colours. Proof: js/settings/settings-css.test.js 'the radio of a view card' (2 cases failed before), and the shots.
- You and Money sections when the profile read fails while online: the notice said 'This needs a connection.', which is untrue with a connection. js/settings/controls.js now says 'Your details could not be loaded.' and 'Your home currency could not be loaded.' for the error status; offline keeps the blueprint wording. Proof: js/settings/sections.test.js, the two offline/error tables (the error rows 

Skipped there:
- Done on browsers without the Navigation API (older Safari, Firefox, WebViews) now always goes to the dashboard, even when the user came from a trip. I took the reviewer's fix because actions.js loads after the hashchange that opened Settings and cannot tell a push from a Back traversal, so any flag 
- The 'On this page' rail and chips do not mark the section in view. It is outside the picker and the sections, so I left it for time; it is the main thing I would still add to this page.
- The money example 'about €749, then HK$6347' has no thousands separator. The figure comes from costFigures in js/lib/money.js, which prints costs across the app and is not my file.
- Parts (a), (c) and (d) of the light-theme contrast minor are in css/views/shared/common.css and css/views/atlas.css, not my files.
- The view-picker markup, the 'Current' pill and the status sentence are in js/views/shared/view-picker.js and common.css, not my files; I only restyled from settings.css.
- No change to js/settings/notify.js, sections.js or settings-page.js: no finding touched them, and the shots (ready, offline, after a pick) showed nothing unfinished there.
- The whole test suite was not run, as instructed.

## Confirmed review findings still open (majors)
- [major] A live plan says "nothing more is planned today" when the saved briefing was taken before the plan started (js/lib/dashboard-model.js:134)
  Fix: Main fix, js/components/dashboard-views.js:544: make liveUntil the latest of the live plans' end dates and the end date of the next departure (m.model.next?.trip.dates.end ?? .start), so the plan about to go live is saved with all its stops.

Guard, js/lib/dashboard-model.js:134-140: when todayRow exists but briefing.stops has no row dated today, treat the stops as unknown rather than zero, for example `trip: { ...card, briefingPending: true }` for that live briefing so the views draw their pending state. Adjust the test at dashboard-model.briefing.test.js:104 to match.
- [major] The profile summary is not refreshed after onboarding, so views run without home city, home currency or passport for the rest of the session (js/profile/profile-wizard.js:328)
  Fix: js/profile/profile-wizard.js, after the error check that follows updateProfile(fields) (next to setHomeCurrency at :328): call `saveProfileSummary(getCurrentUser().id, fields)`, importing it from '../data/profile-cache.js'. `fields` carries every summary column.

For the nationality-only writes at js/components/trip-detail.js:1520 and js/wizard/wizard.js:920: after updateProfile succeeds, merge into the existing summary, `const s = getProfileSummary(); if (s) saveProfileSummary(s.userId, { ...s, nationality })`.
- [major] Section jump lands under the pinned bar in the Concierge and Atlas trip pages, with focus on the hidden header (css/views/shared/trip-reset.css:55)
  Fix: In css/views/shared/trip-reset.css:55 add `.td-day-card-header` to the :where(.td-day-card, .td-section-card, .td-tab-panel) list that sets scroll-margin-top. View mode only, classic untouched; in Departures the sticky header then stops at its natural line instead of relying on sticky. js/views/shared/trip-css.test.js:196-201 only requires the three existing hooks to be present and the value to be calc(PINNED + 8px), so the test still passes with the added selector.
- [major] One-time chooser: the selected and focused card scrolls out of sight after every pick of the second or third view at phone width (js/components/dashboard-views.js:414)
  Fix: In mountRoot, after `again?.focus({ preventScroll: true })` at js/components/dashboard-views.js:414, add `inChooser?.closest('.ui-picker-card')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });`. To also cover a pick where focus is not inside the chooser, read `chooser.node.querySelector('[data-keep-scroll]')?.scrollLeft` before `chooser.node.remove()` at line 394 and set it back after placeChooser(m) at line 412.

## Minor review findings (unverified; fix the real, small ones)
- Trip page, view mode: "Try again" on a failed plan leaves the landing on the failed state (js/components/trip-detail.js:2256)
  Trigger: Open a failed plan in a view (not square mode) as its owner and press "Try again" in the status card. bindTripStatus sets trip.status = 'generating' and redraws only the status slot; it never calls landingChanged(). The 'failed' branch at line 2231 does call it, so the two directions are not symmetric.
  Fix: After line 2257 (slot.innerHTML = renderStatusCard(trip)) call landingChanged(view, 'failed'), or add a 'status' change with the same parts (hero-status, bar-actions, readiness, glance) and call that.
- Dashboard handlers rebuild whatever route is open when their request returns (js/components/dashboard.js:623)
  Trigger: On the dashboard press "Try again" on a failed plan (three awaited requests before rerender() at line 722) or confirm a delete (line 744), then open a trip, the wizard or Settings before the request returns. rerender() is `isDashboardRoute() ? renderDashboard() : reloadCurrentRoute()`, so on any other route it reloads that route. At HEAD these calls were renderDashboard(), which returns when the r
  Fix: Reload only the route that shares these handlers: `const rerender = () => { if (isDashboardRoute()) renderDashboard(); else if (location.hash.replace(/^#/, '').split('?')[0] === '/atlas') reloadCurrentRoute(); };`
- A dashboard view that classic replaces in place is never torn down (js/components/dashboard-views.js:251)
  Trigger: With a view dashboard on screen, flip to square mode (resize, rotate, or the Square layout control). reloadCurrentRoute() runs onLeave(), which keeps `mounted` because isCurrent() is still true and clears offLeave. renderDashboard() then takes the classic branch and writes app.innerHTML without reaching begin(). The same happens on the session-wait skeleton path, and when the user leaves the route
  Fix: Export a small release function from dashboard-views.js (`if (mounted && !mounted.root?.isConnected) destroy(mounted)`) and call it through _viewsMod from dashboard.js after every write that is not a view (classic, landing, skeleton, reconnect). In onLeave(), keep the leave handler registered when the page is kept.
- A rebuild that overtakes the first trip render still counts as a reload, so the today and open= jumps are lost (js/components/trip-detail.js:802)
  Trigger: Cold start on #/trip/<id>?today=1 or ?open=flights (or a live plan with openTodayFirst on) while (a) prefs changed on another device arrive: prefs-store.js:235 commits with origin 'remote' before firstRead resolves, and main.js:347 calls reloadCurrentRoute() because the page is untouched; or (b) the session is restored after the boot timeout, main.js:268. The first renderTripDetail is still awaiti
  Fix: Treat reload as true only when a render of this trip completed since the last navigation: keep a module flag set at the end of renderDayPicker's first-render branch and cleared in the route-leave handler, and compute `reload = reload && thatFlag` at the top of renderTripDetail.
- confirmDialog stays open, and still acts, after the route changes under it (js/views/shared/confirm-dialog.js:46)
  Trigger: Open "Delete this trip?" from the trip page or a dashboard card, then use the browser or Android Back gesture. The dialog is appended to <body> and has no hashchange listener (the import modal closes itself on hashchange; the native confirm() this replaces blocked navigation).
  Fix: In confirmDialog add `window.addEventListener('hashchange', () => finish(false), { once: true })` and remove it in finish().
- A throw inside renderDashboardView is swallowed with no log and no toast (js/components/dashboard.js:877)
  Trigger: Any exception in renderDashboardView outside paint()'s own try: buildModel(m) at dashboard-views.js:629 on an unexpected row shape, begin(), or bootWait(). The caller is `.catch(() => false)`.
  Fix: Replace the catch with `.catch((err) => { logger.error('ui', 'Dashboard view failed', { view: viewId, error: err?.message }); return false; })`, and wrap buildModel and paint in renderDashboardView in one try that runs the existing destroy(m) and viewFailed() path.
- A view picked in the chooser during a list reload is saved but not drawn (js/components/dashboard-views.js:662)
  Trigger: On the dashboard with the one-time chooser showing, cause a list reload (delete a plan, finish an import, "Try again" on the list) and pick another view before loadTrips() returns. The new renderDashboard() has bumped the token, so alive(m, m.run) is false and switchDashboardView returns after setActiveView() stored the pref. The in-flight render then uses the viewId captured before its await (das
  Fix: In renderDashboardView read `activeViewId()` after the awaits on every call, not only on the first one. In switchDashboardView replace the alive() test with `m.root?.isConnected`.
- Day jump leaves keyboard focus on a control that has scrolled off screen (js/components/trip-detail.js:1479)
  Trigger: Any view, trip page, keyboard. Focus a day control of the landing (Departures day chip "Day 1, Arrive and the medina at dusk", Concierge day row) and press Enter. jumpToDay() opens the card and scrolls to it but, unlike jumpToSection(), never moves focus.
  Fix: Pass the control that asked into jumpToDay (as jumpToSection does with `from`) and, inside the existing 100 ms timeout, call `card.querySelector('.td-day-card-header').focus({ preventScroll: true })` when it is set.
- Concierge section headings and regions are named with the count glued on: "Upcoming3", "Past plans7", "The seven days31" (js/views/concierge/parts.js:28)
  Trigger: Concierge view with a screen reader: dashboard with upcoming and past plans, or any trip page with days. secHead() writes `<h2>${title}<span class="con-n">${count}</span></h2>` with no space, and the section is aria-labelledby that h2.
  Fix: Keep the count out of the name: emit `${esc(title)} <span class="con-n" aria-hidden="true">${esc(count)}</span>` (the line under the heading already says "31 stops in all"), or move the span after the closing h2 tag as the Departures sectionHead does.
- Amber focus indicators fall to about 2.2 to 1 in the light theme (css/views/departures.css:148)
  Trigger: Light theme, keyboard. Departures: Tab to "Plan a trip", "Open today" or any .ui-btn--primary (outline-color: var(--amber), line 148), or to the trip search field (line 433: outline none, a 1 px amber border and a 10 percent amber glow). Atlas page: Tab to the World / Europe plate radios (css/views/atlas.css:568) or a map pin (css/views/shared/maps.css:284).
  Fix: Use a colour that holds in both themes for these four rules, for example `outline-color: var(--ink)` on the primary buttons (the shared sheet already does this at common.css:84) and `border-color: var(--ink)` plus a real `outline: 2px solid var(--terracotta-hover)` on the search field in the light theme.
- Atlas skin shrinks the section card toggles (Flights, Entry requirements, Where to Stay) to 34 px tall (css/views/atlas.css:912)
  Trigger: Atlas view, any trip page at 390 px (also 38 px tall at 1280 px). The rule sets `padding: 0` on .td-day-card--section > .td-day-card-header, which is the role=button that opens and closes the section.
  Fix: Add `min-height: 44px` (the header is already a centred flex row) to that rule.
- Concierge live cover: the 13 px "Day" label sits on the photo above the scrim (css/views/concierge.css:217)
  Trigger: Concierge dashboard at phone width with a live plan whose cover is bright where the label sits (the sample Seville cover: sunlit stone and sky). .con-lead-day is laid over the photo (grid-area 1 / 1, bottom right) at 500 13px; the scrim is already under 30 percent at that height.
  Fix: Give the block its own backing, for example `background: linear-gradient(to top, color-mix(in srgb, var(--con-shade) 70%, transparent), transparent)` with a small radius on .con-lead-day, or raise the scrim's 28 percent stop for .con-lead-frame.
- Small ghost-coloured text and placeholders under 4.5 to 1 in the light theme (css/views/shared/common.css:132)
  Trigger: Light theme. (a) Atlas dashboard search placeholder "Search trips, cities or countries" (common.css:132, --ink-ghost on --surface-inset; Departures and Concierge override it, Atlas does not). (b) Settings, Home city placeholder "Search for a city" (css/components/settings.css:219). (c) Atlas page, year labels under the month bars "2025", "2026", "2027" at 10.5 px (css/views/atlas.css:631). (d) Fil
  Fix: Use var(--ink-secondary) for the two placeholders and for .atl-mo > small (4.69 on inset, 5.05 on parchment), and drop `opacity: 0.85` from .ui-chip-count.
- Readiness changes are not announced: "Before you go" has no live region (js/views/shared/readiness-list.js:81)
  Trigger: Any view, trip page, screen reader. Tick a booking item (Prep tab or the quick checklist) so the trippy:ticks event patches the readiness region from "1 of 4 ready" to "2 of 4 ready". The Q3 list asks for live regions on readiness changes; the only live regions on the page are the PDF status, the photo status, the map note and the chat log.
  Fix: Render the headline as a polite status that stays in the DOM across patches: `<span class="ui-ready-count" role="status">` in readinessListHtml (and the matching .ui-prep-count in prepCardHtml), keyed so patchRegions updates its text in place and does not replace the node.
- T16 / D8: a route rebuild drops the jump to today (and open=<section>) even when no earlier draw of the trip made it (js/components/trip-detail.js:2676)
  Trigger: Any reloadCurrentRoute() on #/trip/<id>?today=1, or on a live trip with the default openTodayFirst pref. Three callers reach it: (1) main.js:268 onUserChanged, when the session is restored after the 8 s boot wait (300 ms offline) and the first draw is still waiting on the token refresh, so it is dropped by the render token and the reload draw is the only one that paints; (2) main.js:347, prefs tha
  Fix: Suppress the jump on reload only when an earlier draw of the same trip already jumped: keep a module variable such as _jumpedTripId, set where the today or section jump runs and cleared in the leave handler when the hash names another trip, and compute `reload && _jumpedTripId === trip.id` instead of the bare `reload`. For the case where the earlier draw did jump, hand the open days to the rebuild
- T7: Try again on a failed plan updates the status card but not the landing (hero status and action set stay on 'failed') (js/components/trip-detail.js:2257)
  Trigger: View mode, owner opens a plan whose status is failed and presses Try again in the status card. The retry handler in bindTripStatus sets trip.status = 'generating' and redraws the status slot, but does not call landingChanged. The opposite transition at line 2231 does call landingChanged(view, 'failed').
  Fix: After `trip.status = 'generating'` at line 2257, call `landingChanged(view, 'failed')`. That change already names hero-status, bar-actions, readiness and glance; a clearer name such as 'status' in CHANGES of trip-landing.js would also do.
- D8: the delegated [data-now-trip] handler also navigates the current tab when 'Open today' is a link opened in a new tab (js/components/dashboard.js:747)
  Trigger: View-mode dashboard with a live plan: Ctrl-click, Cmd-click or Shift-click 'Open today'. The views now emit it as <a href=todayHref data-now-trip> (departures/dash-live.js:94 and :111, concierge/dashboard-now.js:16); the classic page used a <button>. The handler written for the button calls navigate() for every click event, with no check for modifier keys or for a real link.
  Fix: At line 748, let real links work natively: `if (nowBtn && !nowBtn.matches('a[href]')) { ... }`, or return early when e.metaKey, e.ctrlKey, e.shiftKey or e.button !== 0.

## First-look defects seen on the G3 snapshot with the owner's trips (the final-wave builders may have fixed some: check before acting)

### departures
- Origin city label missing on the Hong Kong pass: under the SIN code it says 'SIN' again where the mockup says 'Singapore' (departures-trip-hk-phone-dark.png, departures-trip-hk-desktop-dark.png, light too). The dashboard's Reykjavik pass does show 'Singapore'.
- Live trip landing miscounts today's stops: 'Next stop at Grådi. 3 more after it, the last at 1:15 PM' (departures-trip-oslo-phone-dark-top.png, departures-trip-oslo-desktop-dark-top.png). The fixture day has 8 stops ending 18:45, and the dashboard card says '7 more after it, the last at 6:45 PM' (departures-dashboard-phone-dark.png).
- Concierge floating button covers the end of the Typical weather value and text on the phone trip page (departures-trip-hk-phone-dark.png, bottom right).
- 'about S$1,099' is set entirely in the large mono figure style; the mockup had a small 'about' before the number (departures-trip-hk-phone-dark.png vs a-departures/trip-phone-fold.png). Cosmetic.
- Weather text 'Pt. Cloudy, typical early March' uses the raw abbreviation from the data (departures-trip-hk-phone-dark.png, departures-trip-hk-desktop-dark.png).
- Blank band of about 40 px between the next-stop text and the Open today button on the phone live card (departures-dashboard-phone-dark.png).
- Desktop dashboard: the live card photo is about 430 px tall, so the first screen is mostly photo and the day data starts at the fold (departures-dashboard-desktop-dark.png).
- Past plans: two rows show a cost without 'about' (S$4,628 and S$1,661) next to rows that all say 'about' (departures-dashboard-desktop-dark-full.png). May be intended for settled trips; not verified.
- Short hops: 'Genting Highlands' wraps to two lines and pushes that card's rows out of line with the other six (departures-dashboard-desktop-dark-full.png).
- Tool check failure, not visible in the still: style-drift on the phone trip page, 75 computed styles differ between booting in Departures and switching to it (.tv-map-fallback display none at boot and block after the switch, .tv-map-canvas the reverse). Reported on 5 of the 7 phone trip shots (shoot-log.txt), so after a view switch the phone trip map appears to fall back to the drawn map.

### concierge
- A grey strip reading 'We couldn't find photos for these places.' sits between the hero actions and the tabs on the Oslo trip (concierge-trip-oslo-phone-dark-top.png, concierge-trip-oslo-desktop-dark-top.png). Looks like a leftover classic notice.
- Desktop Oslo hero: the title breaks into three very large lines ('Oslo, / Tromsø / & Bergen') and pushes The brief to the bottom edge of the first screen (concierge-trip-oslo-desktop-dark-top.png).
- The brief for Oslo reads 'from Ullensaker out to Håpet', obscure district names taken from the data (concierge-trip-oslo-desktop-dark-top.png). The Hong Kong one reads 'from Central and Western District out to Tsim Sha Tsui' where the mockup had 'from Central out to Tai O' (concierge-trip-hk-phone-dark.png).
- Day numbers printed in white over the day thumbnails in The ten days are hard to read on busy photos (concierge-trip-hk-desktop-dark-full.png, roughly 1160 to 1950 px down).
- A stray green bar on the left edge of the day 9 row only, in The ten days (concierge-trip-hk-desktop-dark-full.png, about 1850 px down). Cause not checked.
- Flights, Entry requirements and Where to Stay further down the trip page are still the classic cards with classic styling, including the raw text 'arriving HKG at 13:40 PM' (concierge-trip-hk-desktop-dark-full.png). Expected to be part 2.
- The small map beside The ten days is the busy OpenStreetMap drawing with overlapping day markers (concierge-trip-hk-desktop-dark-full.png).
- Wording: the stats line says '22 trips, 13 countries, 240 days planned' while the same page says 'Past plans' and the other views say '22 plans' (concierge-dashboard-desktop-dark-full.png).
- Phone dashboard: Plan a trip and Import a trip are not on the first screen; they come after the two live trips (concierge-dashboard-phone-dark.png, concierge-dashboard-phone-dark-full.png). Same as the mockup, noted for the owner.
- Concierge floating button overlaps the Stay cell area at the bottom right of the phone trip page (concierge-trip-hk-phone-dark.png).

### atlas
- Trip map background is the standard OpenStreetMap tile set tinted dark: peak triangles, ferry routes, local-script labels (Chinese in Hong Kong, Cyrillic near Norway) and visible thin dark tile-edge lines. Much busier than the calm dark map of c-atlas/trip-desktop.png (atlas-trip-hk-desktop-dark.png, atlas-trip-oslo-desktop-dark-top.png).
- Day markers 1, 2, 3, 5, 7, 9 and 10 pile on top of each other over Kowloon and Central at the default zoom (atlas-trip-hk-desktop-dark.png).
- Oslo: the facts say 'Stops 103, about 9 a day' and the intro line says '46 stops across 12 days' on the same screen (atlas-trip-oslo-phone-dark-top.png). 46 is the number of stops with coordinates in the fixture.
- Oslo map: day markers 6 and 8 (Tromsø days) sit in the middle of Norway, far from both Tromsø and Oslo (atlas-trip-oslo-desktop-dark-top.png). Probably a centroid of a day with stops in two cities or missing coordinates; not verified.
- Desktop day strip is cut off at day 10 ('Mon 8 Ma', 'History & Fina', 'typica') with no sign that it scrolls (atlas-trip-hk-desktop-dark-full.png, about 990 px down).
- Phone trip page: the map is below the first screen (the mockup showed it starting on the first screen) and the concierge floating button covers words of the intro text, 'Central and W[estern]' (atlas-trip-hk-phone-dark.png, atlas-trip-oslo-phone-dark-top.png).
- Phone facts grid is uneven: the Estimated cost cell wraps to five lines ('about / S$1,099 / per person, / activities only. / HKD 6,347') and leaves the Ready and Stops cells half empty (atlas-trip-hk-phone-dark.png).
- 'We couldn't find photos for these places.' strip under the facts on the Oslo trip (atlas-trip-oslo-phone-dark-top.png, atlas-trip-oslo-desktop-dark-top.png).
- On the Oslo desktop top shot the last section link ('Entry') is hidden behind the concierge floating button (atlas-trip-oslo-desktop-dark-top.png, bottom right).
- 'Ready 1 of 4, 3 things left' is shown on a trip that is already on day 10 of 12 (atlas-trip-oslo-phone-dark-top.png).
- Weather text 'Pt. Cloudy, typical for early March' (atlas-trip-hk-phone-dark.png, atlas-trip-hk-desktop-dark.png).
- Dashboard map labels crowd each other over Europe: 'Reykjavik in 12 days' butts against the Norway pin and label (atlas-dashboard-desktop-dark.png); on phone the two live labels cover the route lines (atlas-dashboard-phone-dark.png).
- Collapsed past months (Jun 2026, May 2026) show only a row of small flags with no names (atlas-dashboard-desktop-dark-full.png, about 1930 px down).
- Photos arriving late in full-page captures: the first take of the desktop dashboard had an empty box for the Hong Kong photo in the Upcoming rail (retaken, the saved file shows it), and days 5 and 6 have an empty fourth thumbnail in atlas-trip-hk-desktop-dark-full.png (about 1600 and 1780 px down) while Concierge shows four photos for the same days. Intermittent; cause not checked.
- Tool check failure: style-drift on every Atlas trip shot (10 of 10): .ui-frame-img[2] opacity is 1 at boot and 0 after switching to Atlas, and on the Oslo trip .tv-bar-title opacity too. After a view switch one framed photo, and the title in the bar, stay invisible (shoot-log.txt).

### atlas page (#/atlas)
- 'Reykjavik in 12 days' label touches the selection ring and the Norway label (atlas-atlas-page-desktop-dark.png).
- Fewer labels than the mockup (no Hong Kong or Helsinki label) and the place card says 'Oslo, Norway' where the mockup followed the current city (atlas-atlas-page-desktop-dark.png vs c-atlas/atlas-desktop.png). Difference, not necessarily a defect.
- Region chips and Places chips run off the right edge on phone ('Southeast Asia', 'Bergen, 1 p') with no fade or hint that they scroll (atlas-atlas-page-phone-dark.png).

### settings
- Dark theme: the two unselected radio buttons are solid white discs and read as selected; in light they are thin rings (settings-phone-dark.png, settings-desktop-dark.png vs settings-phone-light.png).
- Desktop cards: the radio button sits on top of the avatar in the small preview picture (settings-desktop-dark.png, settings-desktop-light.png).
- Phone: the 'On this page' chips run off the right edge ('Tr') with no hint that they scroll (settings-phone-dark.png).

### classic (comparison)
- The tool gets classic by blocking the view module, so the app shows a toast 'That view could not load, so this is the standard layout.' I dismissed it with --click .toast-close before the saved shots; a real classic user never sees it.
- The top bar shows an Atlas tab in the classic shots because the stored view is Atlas and only its module was blocked (classic-dashboard-phone-dark.png).
- The concierge floating button also sits over the day list in the classic trip shot (classic-trip-hk-phone-dark.png).

### all three views (shared)
- A live trip opens scrolled to today's day, so the first screen is the classic day card, not the view's landing. The sticky day header covers the top of the first stop: the time '8:30' and the price 'kr190' are cut (departures-trip-oslo-phone-dark.png, atlas-trip-oslo-phone-dark.png), and in Concierge the stop title 'Breakfast at Grådi' is cut (concierge-trip-oslo-phone-dark.png; desktop versions too). I added -top shots (--scroll 1) so the owner can see the live landing.
- Placeholder where a photo should be: the cup drawing on 'Breakfast at Grådi' in all three views (the three *-trip-oslo-*-dark.png). Fixture facts: of 103 Oslo stops, 52 have no photo and 39 have only a street-view photo, which these pages do not show.
- Photo credit shows the source only ('Pexels', 'Wikimedia Commons'); classic and the mockups show 'Photo: Nextvoyage, Pexels' (any *-trip-hk-phone-dark.png vs classic-trip-hk-phone-dark.png).
- The Oslo trip is titled 'Oslo, Tromsø & Bergen' everywhere, classic included, while the fixture title and the mockups say 'Oslo, Bergen & Tromsø'. Existing app behaviour, not a view defect.
- In full-page shots the fixed concierge button appears part way down the page; that is a capture artefact.

## From the final-wave builders (what is still wrong, and their requests to other owners)

### VA (status partial)
Still wrong:
- Not run against the gate build under vite preview, so the style-drift and switch checks of part 2 are not proven for this wave's changes. I built only to measure the budgets.
- Edge states were not looked at on the real app in this wave (empty, load error, offline, generating, failed, shared). My --state list was taken as one combined state. The two-live run at phone, desktop and 320 px passed the harness checks, but I did not open those images.
- capture-baseline.mjs --check was not run. I touched no file the classic page uses (only view-scoped CSS and view JS).
- The phone short hops rail shows exactly two tiles with no hint that it scrolls to five more. Left alone because the gate checker called a cut tile a defect in Concierge; needs a design call.
- 320 px leftovers: 'Export PDF' takes two lines in the hero action row, 'Sat 27 Feb 2027' wraps under Departs, the count beside 'Short hops from Singapore' drops to its own line, and '1 of 4 ready' sits under 'Before you go'.
- A day estimate of five digits or more can run a few pixels past its column in a 390 px Day by day row, now that it never breaks.
- The trip facts card shows the stored label 'Pt. Cloudy' as is ('Pt. Cloudy, typical for early March'). It comes from the shared glance or the model, not from this view.
- On the desktop trip bar a long title ('Oslo, Tromsø & Bergen', 'A long weekend at home') takes two lines and makes the bar taller. The bar is the shared one.
- Sample account only: the classic day cards print the date in the fixture's locale ('sexta, 19/03') beside the view's English dates, and Travel stats shows 'about €6150' with no thousands separator. Both come from outside the view.
- Tests for titleHtml and smallAbout were written in the same step as the code, not red first. Only the route region test was red first.
Requests to other owners:
- SH (js/views/shared/glance.js): give the cost value a hook for the word 'about' (for example a span around it inside .tv-fact-value), so Departures can drop the string replace in trip-hero.js smallAbout().
- SH (glance) or the model owner: the weather note on the trip facts card shows the stored condition label raw ('Pt. Cloudy, typical for early March'); pass it through conditionPhrase() as the day index does.
- SH (js/views/shared/trip-topbar.js): on desktop a long plan title wraps to two lines in the bar and makes it taller; consider a wider name column or a smaller face from 1024 px.
- SH (carried over from wave 3, still open): an option on generatingCardHtml and failedCardHtml for trusted markup after the status line would remove the insertAfterStatus splice in departures/parts.js.
- F11 (trip-landing-mount.js): no change needed for R41. The route is now inside hero-status, which setLandingProfile already refreshes. Please keep 'hero-status' in that refresh list.
- F11 or the classic card owner: the classic day card date follows the account locale ('sexta, 19/03' in the sample account) while the landing's dates are English; the two sit in the same row of Day by day.
- Model or fixtures owner: the sample account's Travel stats sum reads 'about €6150' with no thousands separator, while the owner's reads 'about S$47,800'.
Notes: Stopped at the 45 minute limit. On the owner's real plans the view was already close to the preview at phone and desktop; most of the work was the VA open points, R41 and the 320 px width. Not touched: F11's open point about .tv-tabs-back differing between boot and switch on a live plan. One more thing to know: the live Oslo trip opens scrolled to today's day card, so its first screen is the pinned tabs and the open classic day card, not the hero (controller behaviour, looks fine in both themes). Working shots are in /tmp/va2/ and will not survive a reboot; the eight review shots are in /home/dmgadmin/travel/dev/previews/gates/g4-shots/departures/.

### VB (status done)
Still wrong:
- Desktop dashboard finder row is still mirrored against the preview (search left, chips right). Blueprint 8.3 forbids reordering by CSS and the markup order belongs to the shared filter bar, so I left it; see the request to SH.
- Desktop trip page still shows Flights, Entry requirements and Where to stay before 'Where you will be' and 'Ways to save'. That is the contract's nesting, not the skin's; left for the design review.
- The three places where the wide layout differs from markup order (Before you go beside the brief, the map right of the day list, the lead's two links after its four lines) still have no ruling. The new two-column brief for running and past plans places text only; no control is reordered.
- The floating concierge bell (classic chat button) sits over brief text on phones, for example over the Stay fact on Hong Kong at 390 px. It is classic chrome outside my files.
- The scroll-margin fix for an open day is in the Concierge skin only; Departures and Atlas presumably have the same overlap on a live trip (not checked).
- At 680x900 the app goes into square mode and draws classic, so there is no Concierge view at that size; the harness still reports the shot as passing.
- A sample trip shoot with --state generating at phone,desktop in light,dark hung once with no output for about six minutes; I stopped it by PID. A phone-light re-run passed and the earlier sweep had passed generating at both widths in light. Dark generating was never captured, so that card is unseen in dark.
- The owner's 'Where you will be' first tile (Ullensaker) is a nearly black photo. It is the stored image, not a layout fault.
- Not run: the full state sweep in dark or on the gate build, and owner fixtures on the gate build beyond the live Oslo trip.
Requests to other owners:
- SH (js/views/shared/filter-bar.js): add an option to filterBarHtml that puts the chips before the search in the markup (for example { searchLast: true }). Concierge would use it from 900 px to match the preview (chips left, search right) without reordering by CSS. If the phone must keep search first, the orchestrator needs to rule on a CSS reorder instead.
- SH (css/views/shared/trip-reset.css): consider adding scroll-margin-top: calc(var(--tv-top) + var(--tv-pinned-h) + var(--sp-2)) to .td-day-card.td-day-card--open > .td-day-card-header for every view. trip-detail.js scrolls to that sticky header with scrollIntoView({ block: 'start' }), so without the margin the first stop of the opened day starts under the pinned bar and the header. Concierge now sets it in its own skin.
- F11 (js/components/trip-landing.js, statusCardHtml): the status card button carries only classic classes (btn btn--primary btn--pill btn--sm). Adding ui-btn ui-btn--primary in view mode would let each skin style it without reaching for .btn; Concierge styles it through .con-notes .td-status-card > .btn for now.
- F11 (js/components/trip-detail.js): carried over from the fix round, still true: the section card title reads 'Where to Stay'; the copy rule asks for 'Where to stay'.
- F11 or the classic chat owner: in view mode the floating bell covers brief text on phones. A bottom inset or a smaller offset on a view-mode trip page would clear it.
- Orchestrator: rule on the three wide-screen places where the Concierge visual order differs from markup order (see stillWrong); each is a one-rule change if overruled.
- F13b (previews/tools/shoot-app.mjs): one run of --state generating with --theme light,dark and --viewport phone,desktop on '#/trip/:id' hung with an empty log and no timeout. A per-shot timeout that exits 2 would stop a stuck page from blocking a sweep.
Notes: The Concierge view already matched the preview closely on the real app, so this pass was finishing work: two of the four open points are closed and the other two are left with reasons.

The eight final first screens (owner fixtures, dashboard and Hong Kong trip, phone and desktop, dark and light) are in /home/dmgadmin/travel/dev/previews/gates/g4-shots/concierge/, taken after the last edit.

Housekeeping: no git command, deploy or migration; nothing built into dist/; no request to Supabase. The dev server on 5287 was not touched and still answers 200. I started one preview server on port 4391 for the style-drift check and stopped it. One slip: my pkill pattern for that server also matched my own shell command (exit 144); the pattern named my own /tmp/trippy-build-vb folder, so no other builder's process was hit. /tmp/vb2 (which held owner-fixture shots) and /tmp/trippy-build-vb are deleted.

The system clock read 01:20 at the start and 01:48 at the last check, so the work stayed inside the 45 minutes.

### VC (status partial)
Still wrong:
- JS budget is still missed on an honest count: 25.42 kB gzip against 25. The bundler (Rolldown) put the modules that both the view and the page chunk use into a chunk of their own named passport-*.js (15.90 kB: world outline, world-map.js, plates, parts, passport, words), and the view loads it statically. So the view costs 9.52 + 15.90 = 25.42 kB, down from 26.97. A gate that reads only assets/view-*.js will see 9.52 kB and should not take that as the answer.
- The two rule tests now see less of the Atlas page. copy-rules.test.js and view-contract.test.js call renderAtlasPage() without the page chunk loaded, so for ready fixtures they check only the head, stats, waiting box and foot. My atlas-page.test.js loads the chunk and checks the full page for sound markup, one h1 and banned glyphs, but the hostile-text injection check on the full page no longer runs anywhere.
- 'Open passport' (#/atlas?open=passport): I found no scroll handling in dashboard-views.js (grep only). On a direct load section#atl-passport also arrives after the first paint now.
- Not looked at, only machine-checked: the 320 px shots (owner dashboard dark and light, Hong Kong trip dark; all passed), the light phone dashboard, the Oslo phone shot, and the lower half of the Atlas page (passport, calendar bars, facts) after the split.
- Not done: the 320 px Atlas page; the sample trip page; '#/atlas' sample in light.
- Not fixed, G3 minor: on a failed trip page the classic status card in the hero keeps its classic look (pill button, red outline).
- Not fixed, cosmetic: in past rows a long title pushes the flag onto a line of its own ('Geneva, Zurich & Basel' on the owner dashboard).
- Phone Atlas page, owner data: the Reykjavik and Netherlands labels are dropped for lack of room. The places list still reaches them.
- css-rules.test.js fails on css/views/concierge.css (VB's file, mid-edit). The atlas.css case passes.
Requests to other owners:
- SH (js/views/shared/world-map.js): move placesListHtml() and the interactive pin drawing (targetSvg and the interactive branch of worldPlateSvg) into a module that only the Atlas page imports. They now ship with the dashboard; I estimate about 0.5 kB gzip, which would bring the Atlas view under 25 kB on the honest count. Estimate only, not measured.
- SH (world-map.js placeLabels): a live label (priority 0) should never be dropped because it cannot clear another pin's mark; let it overlap a lesser mark instead. The owner's map lost 'Norway, day 10 of 12' after the 01:26 change. I work around it in atlas/plates.js plateSvg() with a second call without pins; with the rule in placeLabels that fallback can go.
- SH (placeLabels): take a keep-out area (for example a clearLeft share) so a view can keep labels off an overlay. I do it now by passing a plate cut on the left.
- F0 steward (js/views/copy-rules.test.js, js/views/view-contract.test.js): before the 'atlas page' blocks, await loadAtlasBody() from js/views/atlas/atlas-page.js, so both rule tests cover the full page again.
- F10 (js/components/dashboard-views.js): on '#/atlas?open=passport' scroll to #atl-passport, and do it after the section exists. On a direct load it arrives after mountAtlasPage, when [data-atl-wait] has left the root.
- Orchestrator / final gate: count the Atlas view as view-*.js plus passport-*.js (25.42 kB), or rule that the shared chunk is counted apart. If it must be under 25 on the sum, SH's first request above is the remaining step.
Notes: I stopped at the 45 minute mark. Atlas is right on the real app for the first screens I looked at (owner dashboard desktop dark and light, phone dark; Hong Kong trip phone and desktop dark, phone light; Atlas page owner desktop light and phone dark, sample desktop dark; Oslo trip desktop dark), but the JS budget is still missed by 0.42 kB on an honest count.

How the page split works, for whoever touches it next:
- renderAtlasPage() stays synchronous. It returns the full page once atlas-page-body.js is loaded; before that a ready page is the head, the stats region, the stale banner, an empty plate box ([data-atl-wait], aria-busy) and the foot. Empty and error states are always drawn in full, so the controller's hooks (h1, retry-trips, new-trip) are there on the first call.
- mountAtlasPage() fills the waiting box when the chunk arrives and then runs the stage. The box carries a count of pins and cards, so a model that changes while it waits (the home pin arriving with the profile) is a new frame and the controller mounts again with the new model.
- New exports: loadAtlasBody() and atlasPageHtml(model, ctx, body) from atlas-page.js. placeEntries moved to atlas-places.js and spanText to words.js; both are still re-exported from where they were. PLATE_IDS, atlasPlates, plateFrame and plateLook moved from plates.js to region-plates.js with no re-export, because a re-export would pull them back into the view chunk. Nothing outside js/views/atlas imported them.

No CSS changed and 

### SH (status partial)
Still wrong:
- Thousands separators: no shared component formats money; they print what js/lib/money.js returns. 'MAD 4200' most likely comes from formatNumber() in js/lib/locale.js using the home-flag locale, where some locales do not group four-digit numbers. Not confirmed in a browser. Not fixable in my files; see requests.
- On the phone world plate the Home label is dropped when home sits inside a selected place's ring and no side is free. The legend still names Home.
- The takeover rule gives a live map after a view switch but not the old zoom, pan or selected day: the controller mounts a fresh map. Keeping those means carrying the node across the switch (F11).
- Other style-drift on live plans is not a shared-component matter: .tv-tabs-back (Departures) and .tv-bar-title opacity (Atlas) differ between boot and switch because the scroll position differs. Still failing: Atlas desktop and phone, Departures phone on --state live.
- Declined: table form of readinessListHtml (VA) is too large for this wave, Departures keeps its builder. Row data-key stays the bare area (renaming is a hook change).
- Declined: 'Show the 5 stops' wording (TASKS line 768 vs current 'Show 5 stops'). Not additive and never ruled; needs a ruling.
- Declined: full Concierge generating/failed card layout (flag, large numeral); VB keeps its own card with the same hooks, only deleteLabel, subtitle and statusLabel were added.
- Declined: patch.js carrying unloaded images (only bites the stub, exempt under R38); thumbHtml taking a CoverModel (optional).
- Declined: setPoints refit when a stop moved or was removed is intended; zoom and pan are kept when no stop moved. The Done-when line should say so. syncCaption attribute robustness not done.
- Not done for time: placeLabels option to label past pins quietly on regional plates (VC); map-only day chips for the Departures map board (needs a contract decision).
- Not looked at by eye: gallery phone shots and the dark desktop shot (mechanical checks passed). The compact chooser scroll and the creditAt top placement are covered by unit and CSS tests only, no browser shot.
- trip-map.js is 708 lines and common.css 633; no file was split in this wave.
Requests to other owners:
- Data layer (js/lib/locale.js formatNumber, or moneyText in js/lib/money.js): format money with grouping always on, e.g. toLocaleString(locale, { useGrouping: 'always' }), so 'MAD 4200' becomes 'MAD 4,200' in locales that do not group four-digit numbers. Fixes the glance note and the Spending ring line in one place.
- VA (departures): pass splitAbout: true to glanceHtml and style .tv-fact-about / .tv-fact-figure instead of the smallAbout() regex; use subtitle / afterStatus on generatingCardHtml and failedCardHtml instead of insertAfterTitle / insertAfterStatus; .tv-between is now a tv-landing container; .tv-cost-sep can be hidden to stack the local amount.
- VB (concierge): readinessListHtml(..., { head: false }) removes the hidden duplicate heading; coverFrameHtml(..., { creditAt: 'top' }) replaces the hand-hung chip; failedCardHtml deleteLabel: 'Delete this trip'.
- VC (atlas): statusLabel: 'Planning now' and failedCardHtml progress: true; creditAt: 'top'; icon('ring') and icon('check-circle') can replace the two CSS masks; the skin's own centring of .tv-fact-jump::after can go. placeLabels now drops or moves labels near other pins and the selection ring: check the regional plates once by eye.
- F11 (trip-landing-mount.js): the map now goes live by itself after a view switch. To also keep zoom, pan and selected day, carry the map node across the switch as holdLanding does for a silent refresh, or pass eager: true. The remaining boot-versus-switch style-drift (.tv-tabs-back, .tv-bar-title) is scroll position, yours or the harness's.
- F10 / F12: the compact chooser scrolls its current card into view at mount; mountViewPicker must run after the chooser is in the document. The settings.css rule removing the radio ring inside .st-page is now redundant.
- Orchestrator: rule on 'Show 5 stops' versus 'Show the 5 stops' (TASKS line 768), and whether day index rows must print 'per person' on each row (dayIndexHtml basis: true exists) or once per index. Reword the silent-refresh Done-when line to 'keeps zoom and pan when no stop moved'.
Notes: Shots are in /tmp/sh-shots (atlas/, atlas-dash/, gallery/, trip/). The snapshot build used for the switch and baseline checks is /tmp/trippy-build-sh; nothing was built into dist/. No export or markup hook was renamed or removed; every new option is off by default, so default markup is unchanged except the inner .tv-cost-sep span in the day card cost (same text). I stopped at roughly the 45 minute mark.

### F10 (status done)
Still wrong:
- A plan finishing (and an import, on departures and atlas) is a full render in place, not a region patch, on all three real views: the root element is replaced because each view has a fact outside its regions that changes. No skeleton and no scroll move, but every node is rebuilt. I did not measure whether photos blink on that swap. See the requests to VA, VB and VC.
- No unit test covers the two fixes: keepFocus and placeChooser need a DOM and dashboard-views.test.js runs in Node on the pure exports. They are proven only by the browser runs above, and the scripts are deleted.
- In the retry proof the mock cannot run a generation, so the card goes back to failed a moment later; focus then follows to that card's 'Try again'. The generating state itself was captured at the turn.
- Not looked at: the departures and concierge phone shots, the light theme, 320 px and tablet sizes, and edge states with owner fixtures (the tool's checks passed on the six shots it took).
- The import proof ran at desktop width only, where the control is at the top (scroll 0), so 'scroll kept' is weak evidence there; the retry and finish proofs cover it at 250 px and beyond.
Requests to other owners:
- VA (js/views/departures dashboard): the summary sentence span.dep-hello-sum ('... and <plan> departs in N days') sits outside every region. When a plan finishes or is imported it changes, so the controller must replace the whole root. Put it in a data-region (R41), with the section counts and the next departure date.
- VA (departures dashboard, owner fixtures, desktop): the hello line reads 'Thu 19 Nov.Two trips are happening now' with no visible gap after the full stop between the mono date and the sentence. Also the sentence says 'trips' where Concierge says 'plans'.
- VB (js/views/concierge dashboard): the photo credits (details.ui-credits) are outside every region and their order follows the cards, so a plan finishing reorders them and costs a full render. Wrap them in a data-region or keep a stable order.
- VC (js/views/atlas dashboard): the Passport section head ('11 countries: 9 in plans so far, 2 coming up') and the stamps are outside every region, so a plan finishing or an import costs a full render. Put them in a data-region.
- VC (atlas plate, owner fixtures, desktop 1280): the map label 'Reykjavik in 12 days' overlaps the '22 plans' statistic at the left of the plate, and the lead plan has no label ('Netherlands, day 10 of 12' is shown, 'Norway, day 10 of 12' is not, though the phone band shows both).
- VC (atlas dashboard, sample fixtures, phone 390): the only [data-action="open-atlas"] in the root has zero width and is not visible; with owner fixtures the phone band shows a visible 'Open atlas'. Please check that the sample phone layout has a visible control (the nav link does work).
Notes: Stopped at about 45 minutes. Both fixes are small: dashboard.js +3 lines in the retry handler; dashboard-views.js gained a CARD_CONTROL constant, a wider keepFocus(root, { region, trip }), chooser tracking (shown, picking) in placeChooser, and one line in mountRoot so a redrawn chooser takes focus on its checked radio. No export or markup hook was renamed or removed. No git write, deploy, migration or production request; the dev server on 5287 was left running; my scratch folder /tmp/f10w4 is deleted (the older /tmp/f10 and /tmp/f10chk from wave 3 were left as found; I reused a copy of /tmp/f10/lib.mjs with the hot-update socket shut, because other builders' saves were reloading the page mid-run).

### F11 (status partial)
Still wrong:
- Point 3 (ring reads 'MAD 4200'): not changed, because it is not a second formatter. The ring, the glance and the classic total all go through formatNumber(getLocale()). The sample account's home flag is Portugal, and pt-PT does not group four-digit numbers. 'MAD 4,200' was printed under the browser's en-US before the late profile set the locale; with the profile cached, every figure reads 'MAD 4200' from the first paint (/tmp/f11/probe3.mjs, lines 'late' and 'again'). What remains: on a device's first start, numbers the classic cards printed before the profile arrived keep the browser locale until the next re-render. A fix would be a silent re-render when the locale changes on a late profile; I did not have time to do it safely.
- Point 4 is only partly done. I looked at both owner trips in the three views at boot (stock checks clean, shots read for Oslo). I did not exercise an editor save, a tab switch by hand, or focus after a menu action on the owner trips, so 'landing and classic cards disagree after a save' and 'focus lost after a menu action' are unchecked in this wave.
- The style-drift check itself was not rerun: it needs --server preview and I built no snapshot. Parity is shown by my own probes on the dev server, not by the tool.
- Carried over unchanged: the DOM half of the landing still has no test in the tree (R34 defers it to Q1); the realtime row path and flap numbers are unproven in a browser.
- The resume path keeps the entry animation on a rebuild in place (animate is still true on reload); with animations frozen in the harness this cannot be seen, so a real-device look is worth one minute.
- Not addressed: Discover town photos still shown with showVenuePhotos off; .td-accom-links nowrap overflow of 5 px with three stays; the 'Where to Stay' title case in the classic section card.
Requests to other owners:
- VA, VB, VC (answer to VA's question, ruling R41): you can rely on any [data-region] in your parts being patched when the profile summary arrives late and when the entry check answers or times out, whatever the region's name. For changes made on the page (save, ticks, clock, role, failed, photos) only the named regions are patched: hero-status, glance, dayindex, readiness, bar-actions, map-caption. In the hero and the bar a region must be in the markup from the first render, also when empty, because those two parts are never redrawn whole. Regions in planIntro, between and planOutro may come and go. Do not emit 'prep-card'. VA's route line inside hero-status is patched correctly as it stands (probe4).
- VA, VB, VC: a jump to a day or section card in a view now scrolls the card itself, so it rests at the scroll-margin-top that trip-reset.css sets on .td-day-card, .td-section-card and .td-tab-panel (--tv-top + --tv-pinned-h + 8px). Keep --tv-pinned-h true to what your view pins at each width, or the jumped-to card will sit under your bar.
- SH (js/views/shared/trip-map.js, optional): an eager option on mountTripMap, or a load() on the handle, would let the controller keep a map live across a view switch directly. Today I delay the scroll restore by one frame so the IntersectionObserver sees the top of the page as at boot; that works but depends on the map being near the top.
- F13b (previews/tools/shoot-app.mjs): the style-drift switch run on a live trip should now match the boot. If it still differs, compare scrollY first: a boot jumps 500 ms after render, a switch restores two frames after render.
- Orchestrator, for a ruling: on a device's first start (no cached profile) the locale changes when the profile arrives, and numbers already printed by the classic cards keep the browser locale until the next re-render. Say whether a silent re-render on a late locale change is wanted. 'MAD 4200' itself is correct pt-PT formatting.
Notes: Status is partial because point 4 was only checked at boot and point 3 was explained, not changed; I stopped at the 45 minute mark.

How the switch fix works, for whoever reads the code next:
- trip-detail.js, ensureLeaveHandler(): before teardownView() the handler stores _leftAt = { tripId, tab, open days, open sections, place }. It must be read before the teardown, which unpins the bar and destroys the map.
- renderTripDetail(reload) takes _leftAt for the same trip and passes it to renderDayPicker as `resume`. A normal navigation drops it.
- renderDayPicker: `resume` is separate from `restore` (the silent refresh), so a rebuild in place still claims invitations, resumes photo resolution and requests a cover as before.
- Behaviour change to know about: a rebuild in place now also keeps the user's place on a square flip and on an auth change, in classic as well. The classic baseline (boot only) is byte-identical.

Scratch files are in /tmp/f11 (harness.mjs, probe1 to probe4, shots/); nothing of the owner's fixtures was copied into the tree. No git command, deploy, migration or production request was made, and the dev server was left running.

## Orchestrator decisions for the last pass
- A live trip opening at today's day card is by design (the "jump to today" preference; "Open whole trip" shows the landing). The defect to fix is the pinned day header covering the first stop's time and price.
- The trip map keeps OpenStreetMap tiles. Make it calm: tune the tile filter in both themes (desaturate, lower contrast, so labels and symbols recede behind the day markers and route line) and keep day markers from piling on top of each other at the default zoom (small offsets or a fit that separates them).
- A day's map point is where most of that day's stops are (the largest cluster or the medoid), never the mean of stops in two cities.
- Stop counts agree everywhere: every line that says how many stops a plan or a day has uses the same count as the facts (all stops), and "N more after it" on the trip page equals the dashboard's figure for the same moment.
- For a live plan the facts do not lead with "Ready 1 of 4": readiness is collapsed to one line below, as blueprint 7.3 says for live plans.
- Weather inside a sentence or note uses conditionPhrase (ruling R30) everywhere, including the glance.
- The classic "We couldn't find photos for these places" notice does not show inside a view landing.
- The floating chat button is existing behaviour and stays; give the page foot enough bottom space that the last content can scroll clear of it.
- Settings: in the dark theme an unselected radio must not look selected; the radio must not sit on the preview picture; chip rows that scroll sideways get a fade at the cut edge (also the Atlas page chips).
