// Start-up: the phone page first, then the bridge, what is stored, and one read of the feed.
import './style.css';
import { connectBridge } from './bridge.js';
import { measure } from './measure.js';
import { painter } from './canvas.js';
import { createApp } from './app.js';
import { mountPhone, bindPhone } from './phone.js';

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

async function main() {
  mountPhone();
  const bridge = await connectBridge();
  let draw = () => {};
  const app = createApp({
    bridge, measure, painter,
    fetchImpl: (url, init) => fetch(url, init),
    origin: __FEED_ORIGIN__,
    now: () => Date.now(),
    deviceZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    backup: ownStorage(),
    onChange: (status) => draw(status),
  });
  draw = bindPhone(app);
  // Opened again from the phone or the glasses menu while this page was kept alive.
  bridge.onLaunch(() => { app.reopen(); });
  await app.start();
  // The one timer of the plugin (SDK 0.0.16 shares timer ids with the Even app: never clear it).
  setInterval(() => { app.tick(); }, TICK_MS);
  if (import.meta.env.DEV) {
    // Development only, for the simulator's automation, which cannot press the phone page:
    // ?link=<code> links without typing, ?rail= ?tapGap= ?dim= set a setting, ?probe starts the
    // Display test, ?show=<id> scrolls the phone page to a part. A built plugin has no such door.
    const seed = new URLSearchParams(window.location.search);
    for (const name of ['rail', 'tapGap', 'dim']) if (seed.has(name)) await app.setSetting(name, seed.get(name));
    if (seed.get('link')) await app.link(seed.get('link'));
    if (seed.has('probe')) await app.startProbe();
    if (seed.has('show')) document.getElementById(seed.get('show'))?.scrollIntoView();
  }
}

main().catch(() => {
  // Nothing is logged: an error text could hold the link.
  document.getElementById('message').textContent = 'Could not start';
});
