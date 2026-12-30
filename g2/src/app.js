// The plugin itself: which screen is up and what an input does. Everything it touches comes in
// (bridge, measure, painter, fetch, clock, zone), so it runs under a fake bridge in tests.
// Read only: nothing here writes trip data anywhere but the plugin's own storage (data.js).
//
// The glasses: a day view in pages (Home is the opening page of the home day), its select mode, its
// menu, a stop in detail with the planned ways to it, the days and the trips (nav.js says what each
// gesture does on each, gate.js which gestures count). A launch draws from storage before any read of the feed, and its
// first page of a trip is the Menu over Home. Once the system has closed the page nothing is drawn
// until someone opens the plugin again. The Display test (probe.js) is entered and left from the phone page; the tutorial (tutorial.js) plays over whatever page is up.
// Location: off until the wearer switches it on. Then the phone is asked where it is only while a
// screen that shows a distance is up (position.js holds the reading and the rule). The reading goes
// into the model and comes back as words; it reaches no storage, no address and no status.
// With the phone page in front a reading is asked for at once, on any screen; out of sight the pages say when they have none (app-sight.js).
// Directions (off too, and needing Location): a Stop or a planned way to it opens a Route page, and the
// tap there asks for a walking route (app-route.js); the tap on the Transit page for a journey by public transport. Each carries a position. A stop at a theme park lists its rides and their queues (app-park.js), asked for with the stop alone. Diagnostics (off too, for testers): how the phone answers is noted and sent, never a reading (diag.js).
import { buildHud, stopFacts, HUD_WORDS as W } from '../../js/lib/hud-model.js';
import { readEvent } from './events.js';
import { parseLink, DEMO_LINK } from './link.js';
import { createData } from './data.js';
import { listRows, pickerRows } from './choice.js';
import { lookOf } from './settings.js';
import { startStack, launchStack, topOf, shownDate, shownPage, isListView, navStep, settle } from './nav.js';
import { startGate, gate } from './gate.js';
import { dayPages } from './day-pages.js';
import { selectStart } from './select-rows.js';
import { dayScreen, selectScreen, menuScreen, daysScreen, tripsScreen, detailScreen, fixedScreen, probeScreen, optionsScreen, optionScreen, tutorialScreen } from './views.js';
import { createTutorial } from './tutorial.js';
import { probeStart, probeStep, probeResults, PROBE_PAGES } from './probe.js';
import { createPosition, QUICK_GAP_MS } from './position.js';
import { createRouting } from './app-route.js';
import { createDiag } from './diag.js';
import { createSight } from './app-sight.js';
import { imageTrouble } from './images.js';
import { createRenderer } from './render.js';

const EXIT_WITH_DIALOG = 1;   // the system asks before closing; never 0 (close at once)
const STALE_MS = 15 * 60000;   // coming back to the front reads the feed again when the last read is older than this
// A swipe that moved the day view reads the feed again after the page is drawn, at most this often: nothing else reads it while the plugin stays in front.
const REFRESH_MS = 60000;
const NO_TROUBLE = Object.freeze({ slow: 0, verdict: '' });
const SCREENS = Object.freeze({ day: dayScreen, select: selectScreen, menu: menuScreen, days: daysScreen, options: optionsScreen });
// The frames that stand on one stop (nav.js): its page, a way to it, the route, the journey by public transport.
const STOP_VIEWS = new Set(['detail', 'route', 'option', 'options', 'start', 'transit', 'rides', 'ride']);
const ROUTED = new Set(['route', 'start', 'transit', 'rides', 'ride']);   // drawn by app-route.js
const fixedRows = (key, label, value) => [{ key, label, value }];
/**
 * @param {object} given
 * @param {object} given.bridge        create, rebuild, upgrade, image, exit, getItem, setItem, onEvent
 * @param {object} given.measure       { width(text), hasGlyph(codePoint) }
 * @param {object|null} [given.painter]  canvas.js; without one no picture is sent
 * @param {Function} given.fetchImpl   fetch
 * @param {string} given.origin        the one origin the feed is read from
 * @param {() => number} given.now     epoch ms
 * @param {string} given.deviceZone    the IANA zone of the phone
 * @param {object|null} [given.backup] the WebView's own storage, a second copy of what is stored
 * @param {{ wait: Function, clock: Function }} [given.pace]  the timer that paces and times the pictures (tests)
 * @param {(status: object) => void} [given.onChange] called after every draw, for the phone page
 * @param {string} [given.version]  the version of the plugin: a new release plays the tutorial once (tutorial.js)
 * @param {(ms: number) => Promise<void>} [given.guard]  the wait that ends a reading of the position the host never answers (tests); `nav` (the navigator of the WebView) and `sdk` (the version of the SDK) are for Diagnostics alone (diag.js)
 * @param {{ visible: () => boolean, listen: Function }|null} [given.sight]  whether the phone page is in front, and a listener for when that changes (app-sight.js)
 */
export function createApp({ bridge, measure, painter = null, fetchImpl, origin, now, deviceZone, backup = null, pace = null, onChange = () => {}, guard = null, version = '', nav = null, sdk = '', sight = null }) {
  const tour = createTutorial({ bridge, backup, version });
  const data = createData({ bridge, backup, fetchImpl, origin, now, deviceZone });
  const wait = guard ?? ((ms) => new Promise((resolve) => { setTimeout(resolve, ms); }));
  const redraw = () => { if (shown && !closed) render().catch(() => null); };
  const diag = createDiag({ fetchImpl, origin, now, wait, bridge, nav, trial: (ms) => seeing.trial(ms), env: { ver: version, sdk, tz: deviceZone }, state: () => data.state, page: () => (closed ? 'closed' : probe ? `test-${PROBE_PAGES[probe.page]}` : topOf(stack).view) });
  // A bridge without the call (an older host, a test) has no position: every screen is as without one (diag.js asks it, and says so when Diagnostics is on).
  const position = createPosition({
    locate: (timeoutMs) => diag.locate(timeoutMs), now, wait, watch: bridge.watch ?? null, unwatch: bridge.unwatch ?? null, note: diag.note, hidden: () => seeing.hidden(),
    // A reading that lands once the page is closed (Location switched on from the phone page) is forgotten.
    onFix: (kept) => { if (closed) position.drop(); else if (shown) { routing.fix(kept); render().catch(() => null); } },
  });
  const routing = createRouting({
    position, settings: () => data.state.settings, token: () => data.state.link, fetchImpl, origin, measure, now, deviceZone,
    redraw, onUnlinked: () => { sync().catch(() => null); }, note: diag.note, hidden: () => seeing.hidden(),
  });
  const seeing = createSight({ sight, position, ask: () => position.ask(QUICK_GAP_MS), settings: () => data.state.settings, closed: () => closed, wait, redraw, note: diag.note });
  let stack = startStack();
  let launching = true;        // a launch not yet drawn with a trip: the first such draw opens on the Menu
  let syncing = false, linking = 0;   // linking: a link is being saved and read (link below)
  let running = null;          // the read of the feed under way
  let gates = startGate();     // when the last swipe and the last tap counted (gate.js)
  let lastTripId = null;       // the trip of the last draw: another one starts at the root
  let shown = null;            // { model, spec, facts, trips } of the last draw
  let closed = false;          // the system took the page away (an exit); only an explicit opening draws again
  let trouble = NO_TROUBLE;    // this session's picture sends (imageTrouble)
  let probe = null;            // the state of the Display test while it runs
  let found = [];              // what the last Display test found, kept for the phone page after it ends
  let face = false;            // the display face has loaded (face.js); the large words use it from then on

  const look = () => lookOf(data.state.settings, trouble.verdict, face);
  function endProbe() {
    if (probe) found = probeResults(probe);
    probe = null;
    stack = startStack();
  }

  // A picture landed or failed. In the Display test it is a result to show; elsewhere one failure
  // or two slow sends turn the rail to dots for the session.
  function onImage(report) {
    if (probe) {
      // Drawn again only when the result is news: a picture that keeps failing is sent again by
      // every draw, and must not ask for one each time.
      const before = JSON.stringify(probeResults(probe));
      probe = probeStep(probe, { image: report }, now());
      if (JSON.stringify(probeResults(probe)) !== before) render().catch(() => null);
      return;
    }
    if (routing.image(report)) return;
    const before = trouble.verdict;
    trouble = imageTrouble(trouble, report);
    if (trouble.verdict && !before) render().catch(() => null);
  }
  const renderer = createRenderer(bridge, { painter, onImage, ...(pace ?? {}) });

  // The model of the trip wanted, and when what it shows was read.
  function modelOf(want) {
    const st = data.state;
    const base = { now: now(), deviceZone, syncFailed: st.syncFailed, tempUnit: st.list?.tempUnit, position: st.settings.location ? position.current() : null };
    if (!st.link) return { model: buildHud({ ...base, feed: null, syncFailed: false }), syncedAt: null };
    if (st.refused) return { model: buildHud({ ...base, feed: { linked: false } }), syncedAt: null };
    if (!st.list) {
      // Linked and never read: "Syncing" until the first answer, not "Not linked".
      const model = buildHud({ ...base, feed: null });
      return { model: st.syncFailed ? model : { ...model, state: 'waiting', fixed: fixedRows('sync', W.sync, W.syncing) }, syncedAt: null };
    }
    const syncedAt = want.slot?.syncedAt ?? st.list.syncedAt;
    if (!want.id || !want.slot) {
      const model = buildHud({ ...base, feed: { linked: true, trip: null }, syncedAt });
      return { model: want.id ? { ...model, state: 'not-stored', fixed: fixedRows('trip', W.trip, syncing ? W.syncing : W.notStored) } : model, syncedAt };
    }
    const feed = { linked: true, refs: want.slot.refs, trip: want.slot.trip };
    return { model: buildHud({ ...base, feed, syncedAt, date: shownDate(stack), showEnded: want.source !== 'auto' }), syncedAt };
  }

  // The rows of the Trips list (choice.js says which).
  const tripsNow = (want) => listRows(data.state, { now: now(), deviceZone }, want.id);

  // What is to be drawn now: the model, the screen of the top frame, and what the next input needs.
  function compose() {
    const want = data.resolved();
    let { model, syncedAt } = modelOf(want);
    const ready = model.state === 'ready';
    if (ready && launching) { stack = launchStack(); launching = false; }
    // The stack against the day it shows: its pages, and which of them is Home (nav.js, settle).
    const settledOn = (shownModel) => {
      const paged = ready ? dayPages(shownModel) : { pages: [[]], home: 0 };
      return settle(stack, {
        ready, sameTrip: !ready || lastTripId === null || shownModel.trip.id === lastTripId,
        homeDate: shownModel.day?.homeDate, start: shownModel.trip?.start, end: shownModel.trip?.end, rowKeys: shownModel.rows.map((row) => row.key),
        ...(ready ? routing.settleContext(shownModel) : {}),
        pages: paged.pages.length, homePage: shownModel.day?.isHome ? paged.home : -1,
      });
    };
    const settled = settledOn(model);
    const moved = shownDate(settled) !== shownDate(stack);
    stack = settled;
    if (moved) {
      // Another day than the model was built for (back at the root): build it, and settle on it.
      ({ model, syncedAt } = modelOf(want));
      stack = settledOn(model);
    }
    if (ready) lastTripId = model.trip.id;
    const synced = data.syncedWords(model, syncedAt);
    const top = topOf(stack);
    const view = { syncing, page: shownPage(stack), focus: top.focus, key: top.key, launch: top.launch === true };
    const trips = tripsNow(want);
    if (!ready) return { model, trips, synced, spec: fixedScreen(model, view, measure, look()) };
    const facts = STOP_VIEWS.has(top.view) ? stopFacts(model, top.stop ?? top.key) : undefined;
    const about = { ...view, facts, opt: top.opt, ...routing.context(top, facts) };
    if (facts && top.view !== 'options') {
      const stop = { ...about, page: top.page, under: view.page, frame: top };
      const spec = ROUTED.has(top.view) ? routing.screen(model, stop, look()) : (top.view === 'option' ? optionScreen : detailScreen)(model, stop, measure, look());
      // The Rides list says which ride is in focus, so the focus stays on it when a new answer orders the rides anew.
      stack = [...stack.slice(0, -1), { ...top, page: spec.page, ...(top.view === 'rides' ? { focus: spec.focus, key: spec.picks[spec.focus] } : {}) }];
      return { model, trips, facts, synced, spec };
    }
    const screenAt = (focus) => (top.view === 'trips' ? tripsScreen(model, { ...view, trips, focus }, measure, look()) : SCREENS[top.view](model, { ...about, focus }, measure, look()));
    let spec = screenAt(top.focus);
    // A selection says which row it stands on (a row no page shows gives way to the next one shown).
    if (top.view === 'select' && spec.key !== top.key) stack = [...stack.slice(0, -1), { ...top, key: spec.key }];
    if (!isListView(top.view)) return { model, trips, synced, spec };
    // The rows of a list may have moved under the focus (a stop passed, another order read): the focus stays on what it stood for, while that is still a row.
    const kept = top.key === undefined || spec.picks[spec.focus] === top.key ? -1 : spec.picks.indexOf(top.key);
    if (kept >= 0) spec = screenAt(kept);
    // A list says which row is in focus (where it opens, or the last row of a list that shrank).
    const key = spec.picks[spec.focus];
    if (spec.focus !== top.focus || key !== top.key) stack = [...stack.slice(0, -1), { ...top, focus: spec.focus, key }];
    return { model, trips, facts, synced, spec };
  }

  function status() {
    const st = data.state;
    const at = shown ?? compose();
    return {
      linked: Boolean(st.link), refused: st.refused, state: at.model.state, syncing, syncFailed: st.syncFailed,
      tripTitle: at.model.trip?.title ?? '', dayLine: at.model.trip?.dayLine ?? '', synced: at.synced, stored: st.stored,
      trips: pickerRows(st, { now: now(), deviceZone }, at.trips), choice: data.resolved().source, settings: st.settings, trouble: trouble.verdict,
      probe: { running: Boolean(probe), rows: probe ? probeResults(probe) : found },
      card: st.card, demo: st.link === DEMO_LINK,
    };
  }

  // Ask the phone where it is, when the screen now up shows a distance to a place the plan has:
  // a stop in detail, or Home (its select mode too) with a next stop. The Location page of the Display test asks too.
  // Nothing is asked on any other screen, with Location off or once the page is closed.
  function seek() {
    if (closed || !data.state.settings.location) return;
    if (probe) { if (PROBE_PAGES[probe.page] === 'location') position.ask(QUICK_GAP_MS); return; }
    const top = topOf(stack);
    const target = top.view === 'detail' || top.view === 'route' || top.view === 'transit' ? shown.facts?.point : (top.view === 'day' || top.view === 'select') && shown.spec.home ? shown.model.rows[shown.model.nextIndex]?.point : null;
    if (target) position.ask();
  }

  async function render() {
    shown = compose();
    // The Location page shows how the reading stands (never the reading itself).
    if (probe && PROBE_PAGES[probe.page] === 'location') probe = probeStep(probe, { location: position.stats() }, now());
    const spec = probe ? probeScreen(probe, measure, look()) : tour.slide !== null ? tutorialScreen(tour.slide, shown.model, measure, look(), tour.auto) : shown.spec;
    onChange(status());
    seek();
    routing.attend(topOf(stack), closed, shown.model.trip?.id ?? null);
    return closed ? false : renderer.draw(spec);
  }

  async function syncAll() {
    syncing = true;
    await render();
    let result = { stale: true };
    let extra = 1;
    // An answer for a link or a trip no longer wanted is dropped and the feed read again; one more read when the answer showed that the trip wanted is another one (askedId in data.js).
    while ((result.stale || (result.again && extra-- > 0)) && data.state.link) result = await data.read();
    syncing = false;
    return render();
  }
  function sync() {
    if (!data.state.link) return render();
    running ??= syncAll().finally(() => { running = null; });
    return running;
  }

  /**
   * Show a trip (null is automatic): from its stored copy at once, then read. When it is not
   * stored and the read fails, the choice is put back.
   * @param {{ fromList?: boolean }} [given]  fromList: chosen on the glasses, so a failure shows the Trips list again
   */
  async function chooseTrip(id, { fromList = false } = {}) {
    if (!data.state.link || data.state.refused) return { ok: false, reason: 'unlinked' };
    const before = await data.choose(id);
    stack = startStack();
    if (data.resolved().slot) await render();
    if (running) await running.catch(() => null);   // a read for the trip chosen before
    await sync();
    const want = data.resolved();
    if (!data.state.syncFailed || want.slot || !want.id) return { ok: true };
    await data.restore(before);
    // Back on the list, the focus on the trip that was asked for.
    const focus = Math.max(0, tripsNow(data.resolved()).findIndex((trip) => trip.id === id));
    stack = fromList ? [...startStack(), { view: 'trips', focus }] : startStack();
    await render();
    return { ok: false, reason: 'offline' };
  }

  function navContext() {
    const { model, spec, facts, trips } = shown;
    return {
      fixed: model.state !== 'ready', picks: spec.picks ?? [], focus: spec.focus ?? 0, pages: spec.pages ?? 1, page: spec.page ?? 0,
      date: model.day?.date ?? '', homeDate: model.day?.homeDate ?? '', nextDate: model.day?.nextDate ?? '', prevDate: model.day?.prevDate ?? '',
      selectStart: model.state === 'ready' ? selectStart(model, shownPage(stack)) : '', followKey: facts?.nextKey ?? '', prevKey: facts?.prevKey ?? '',
      openable: trips.filter((row) => row.openable).map((row) => row.id), ...routing.context(topOf(stack), facts),
    };
  }

  async function handle(event) {
    const input = readEvent(event);
    if (!input || !shown) return null;
    if (input.type === 'closed') { closed = true; renderer.close(); position.drop(); routing.drop(); seeing.check(); diag.closing(); return null; }
    if (closed) return null;
    if (input.type === 'enter') {
      // The page may have been replaced while this one slept: draw it whole, not as a difference.
      // This also fires when the system menu opens, so the feed is read only when it has grown old.
      renderer.forget();
      routing.enter();
      await data.checkPin();
      return !probe && now() - data.state.lastReadAt > STALE_MS ? sync() : render();
    }
    if (probe) {
      // The Display test sees every input as it arrives, with no tap gap. A tap on its Location page runs the probe of Diagnostics, when that is on.
      if (input.type === 'tap' && PROBE_PAGES[probe.page] === 'location') diag.probe();
      probe = probeStep(probe, input, now());
      if (probe.done) endProbe();
      return render();
    }
    const context = navContext();   // a swipe has nowhere to go on a fixed screen: there it is no input at all
    if ((input.type === 'up' || input.type === 'down') && context.fixed && tour.slide === null) return null;
    // Hardware may report one gesture twice, or a tap behind a swipe: gate.js folds them.
    const gated = gate(gates, input, now(), data.state.settings.tapGap);
    gates = gated.state;
    if (!gated.pass) return null;
    if (tour.slide !== null) { if (tour.auto && input.type === 'double') return bridge.exit(EXIT_WITH_DIALOG); tour.step(input); return render(); }   // a slide is up: the gesture is its own; played by itself it is the first page, where the double tap asks to exit   // a slide of the tutorial is up: the gesture is its own
    const step = navStep(stack, input, context);
    stack = step.stack;
    if (step.effect === 'exit') return bridge.exit(EXIT_WITH_DIALOG);
    if (step.effect === 'sync') return shown.model.state !== 'not-linked' ? sync() : linking ? null : link(DEMO_LINK);   // Not linked: the press takes the demo trip, never over a link being saved
    if (step.effect === 'tutorial') tour.replay();
    if (step.effect === 'ask' || step.effect === 'transit' || step.effect === 'find' || step.effect === 'seek') { await render(); return routing[step.effect](); }
    if (step.effect === 'rides') { await render(); return routing.rides(); }   // the rides of a park asked for again: trip data alone, no position
    if (step.effect === 'refresh') {
      await render();
      return now() - data.state.lastReadAt < REFRESH_MS ? null : sync();
    }
    if (step.effect?.trip) return chooseTrip(step.effect.trip, { fromList: true });
    return render();
  }

  /** Link with what the user pasted, or with the demo trip. @returns {Promise<{ ok: boolean, reason?: string }>} */
  async function linkNow(input) {
    const parsed = parseLink(input, origin);
    if (!parsed.ok) return parsed;
    if (closed) { closed = false; seeing.check(); }
    if (parsed.token !== data.state.link) {   // the link already held keeps its stored trips and is read again
      await data.link(parsed.token);
      stack = startStack();
      lastTripId = null;
      routing.drop();
    }
    await sync();
    return { ok: true };
  }
  const link = (input) => { linking += 1; return linkNow(input).finally(() => { linking -= 1; }); };
  // An action of the phone page is an opening too: the page is drawn again if it had been closed.
  const opened = (work) => (...args) => { if (closed) { closed = false; seeing.check(); } return work(...args); };

  return {
    /** Draw from storage, then read the feed once. */
    async start() {
      bridge.onEvent((event) => handle(event).catch(() => null));
      await data.load();
      position.enable(data.state.settings.location); diag.switched(); seeing.start();
      await data.checkPin();
      await tour.launch();
      await render();
      await tour.seen();
      return sync();
    },
    event: handle,
    /** The minute tick: the clock, the countdown and what is next, from storage alone. */
    async tick() {
      if (!shown || closed) { diag.tick(); return null; }   // what Diagnostics still holds goes out after the page closed too
      await data.checkPin();
      routing.tick(); diag.tick();
      return render();
    },
    /** Opened again (the launch signal of the Even app, which says from where): a launch like the first, if the page had been closed. */
    reopen(source = '') {
      diag.launched(source); if (!closed || !shown) return null;   // from where it was opened is for Diagnostics alone
      closed = false;
      position.drop(); seeing.check();
      launching = true;
      return render();
    },
    refresh: opened(() => sync()),
    unlink: async () => {
      await data.unlink();
      position.drop();
      routing.drop();
      stack = startStack();
      lastTripId = null;
      return render();
    },
    /** The trip picker of the phone page; null is automatic. */
    chooseTrip: opened((id) => chooseTrip(id)),
    /**
     * One of the settings; choosing the drawn rail again forgets this session's picture trouble.
     * Switching Location on asks the phone once at that moment (when its permission prompt may
     * show, while the wearer looks at the phone); switching it off forgets the reading.
     */
    setSetting: async (name, value) => {
      const changed = await data.setSetting(name, value);
      if (name === 'rail' && data.state.settings.rail === 'drawn') trouble = NO_TROUBLE;
      position.enable(data.state.settings.location);
      routing.settings(name); diag.switched(changed ? name : ''); seeing.check();
      if ((name === 'location' || name === 'diagnostics') && changed && data.state.settings[name] === true) position.ask(QUICK_GAP_MS);   // Diagnostics switched on: its first reading is asked for now
      return render();
    },
    /** The display face has loaded, or has not (main.js): what is on screen is drawn again in it. */
    setFace(loaded) { const was = face; face = loaded === true; return face !== was && shown && !closed ? render() : null; },
    startProbe: opened(() => { probe = probeStart(); return render(); }),
    endProbe() { endProbe(); return render(); },
    status, link,
    /** Resolves when no draw and no picture is on its way (for tests). */
    settled: () => renderer.settled(),
  };
}
