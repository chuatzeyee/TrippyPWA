// Start-up: the phone page first, then the bridge, what is stored, and one read of the feed.
import './style.css';
import { connectBridge } from './bridge.js';
import { measure } from './measure.js';
import { painter } from './canvas.js';
import { createApp } from './app.js';
import { mountPhone, bindPhone } from './phone.js';
import { loadDisplayFace, FACE_WAIT_MS } from './face.js';
// The display face of the large words, as a data address inside the script itself: it is part of
// the package, works offline, and no request is ever made for it (so no host is whitelisted for it).
import displayFont from './fonts/TrippyDisplay-Regular.woff2?inline';

// The clock on the glasses shows minutes; looking four times a minute keeps it within 15 seconds
// of the phone. A look that changes nothing sends nothing.
const TICK_MS = 15000;

// The WebView's own storage, as a second copy; some WebViews refuse it.
function ownStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// Development only (see main): an invented walk in place of the stream of the phone. ?walk= holds
// points as <lat>,<lng> with a semicolon between them; the listener gets the next one every five
// seconds and the last one from then on. The timer is never cleared (see TICK_MS below). A single
// reading asked for during the walk answers the point the walk has reached (walkedTo), as a phone
// would, and not the fixed point of ?fix=.
let walkedTo = null;
function devWalk(host) {
  const given = new URLSearchParams(window.location.search).get('walk');
  if (!given) return host;
  const points = given.split(';').map((pair) => pair.split(',').map(Number));
  let run = 0;
  const start = (listener) => {
    run += 1;
    const mine = run;
    let at = 0;
    const step = () => {
      if (mine !== run) return;
      const [latitude, longitude] = points[Math.min(at, points.length - 1)];
      at += 1;
      walkedTo = { latitude, longitude, accuracy: 8 };
      listener(walkedTo);
      setTimeout(step, 5000);
    };
    step();
  };
  return { ...host, watch: start, unwatch: () => { run += 1; } };
}

// Development only (see main): the bridge with an invented reading in place of the phone's.
function withDevFix(phone) {
  const host = devWalk(phone);
  const given = new URLSearchParams(window.location.search).get('fix');
  if (!given) return host;
  const [latitude, longitude, accuracy, heading] = given.split(',').map(Number);
  return { ...host, locate: async () => walkedTo ?? ({ latitude, longitude, ...(Number.isFinite(accuracy) ? { accuracy } : {}), ...(Number.isFinite(heading) ? { heading } : {}) }) };
}

// The display face is asked for at once, beside the bridge. It answers within FACE_WAIT_MS, yes
// or no, and never holds the plugin back: without it the large words keep the face they had.
function startFace(onLate) {
  try {
    return loadDisplayFace({ bytes: displayFont, FontFace: window.FontFace, fonts: document.fonts, timeoutMs: FACE_WAIT_MS, onLate });
  } catch {
    return Promise.resolve(false);
  }
}

async function main() {
  mountPhone();
  let app = null;
  let lateFace = false;
  // A font that loads after its limit is used from then on: what is on the glasses is drawn again.
  // Development only: ?noface leaves the font out, to see the pages as they are when it cannot load.
  const skipFace = import.meta.env.DEV && new URLSearchParams(window.location.search).has('noface');
  const face = skipFace ? Promise.resolve(false) : startFace(() => { lateFace = true; app?.setFace(true); });
  const host = await connectBridge();
  // Development only: the simulator has no location, so ?fix=<lat>,<lng>,<accuracy>,<heading>
  // stands in for the reading of the phone (an invented place) and ?walk=<lat>,<lng>;<lat>,<lng>
  // for the stream of readings on the Route page. A built plugin has no such door.
  const bridge = import.meta.env.DEV ? withDevFix(host) : host;
  let draw = () => {};
  app = createApp({
    bridge, measure, painter,
    fetchImpl: (url, init) => fetch(url, init),
    origin: __FEED_ORIGIN__,
    now: () => Date.now(),
    deviceZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    backup: ownStorage(),
    version: typeof __PLUGIN_VERSION__ === 'string' ? __PLUGIN_VERSION__ : '',
    // For Diagnostics alone, and only once it is switched on (diag.js): what the WebView says of itself.
    nav: window.navigator, sdk: typeof __SDK_VERSION__ === 'string' ? __SDK_VERSION__ : '',
    // Whether this page is in front of the phone: the Even app gives a position only then (app-sight.js).
    sight: { visible: () => document.visibilityState === 'visible', listen: (heard) => { document.addEventListener('visibilitychange', heard); } },
    onChange: (status) => draw(status),
  });
  draw = bindPhone(app);
  // Opened again from the phone or the glasses menu while this page was kept alive.
  bridge.onLaunch((source) => { app.reopen(source); });
  // Known before the first picture is painted: a page is never drawn in one face and then the other
  // unless the font was slower than its limit.
  app.setFace((await face) || lateFace);
  await app.start();
  // The one timer of the plugin (SDK 0.0.16 shares timer ids with the Even app: never clear it).
  setInterval(() => { app.tick(); }, TICK_MS);
  if (import.meta.env.DEV) {
    // Development only, for the simulator's automation, which cannot press the phone page:
    // ?link=<code> links without typing, ?rail= ?tapGap= ?dim= ?location= ?directions= ?diagnostics= set a setting, ?probe starts the
    // Display test, ?show=<id> scrolls the phone page to a part. A built plugin has no such door.
    const seed = new URLSearchParams(window.location.search);
    for (const name of ['rail', 'tapGap', 'dim', 'location', 'directions', 'diagnostics']) if (seed.has(name)) await app.setSetting(name, seed.get(name));
    if (seed.get('link')) await app.link(seed.get('link'));
    if (seed.has('probe')) await app.startProbe();
    if (seed.has('show')) document.getElementById(seed.get('show'))?.scrollIntoView();
  }
}

main().catch(() => {
  // Nothing is logged: an error text could hold the link.
  document.getElementById('message').textContent = 'Could not start';
});
