// Start-up: the phone page first, then the bridge, the cached trip, and one read of the feed.
import './style.css';
import { connectBridge } from './bridge.js';
import { measure } from './measure.js';
import { createApp } from './app.js';
import { mountPhone, bindPhone } from './phone.js';

const MINUTE_MS = 60000;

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
    bridge, measure,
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
  setInterval(() => { app.tick(); }, MINUTE_MS);
  if (import.meta.env.DEV) {
    // Development only: ?link=<code> links without typing, for the simulator's automation.
    const seed = new URLSearchParams(window.location.search).get('link');
    if (seed) await app.link(seed);
  }
}

main().catch(() => {
  // Nothing is logged: an error text could hold the link.
  document.getElementById('message').textContent = 'Could not start';
});
