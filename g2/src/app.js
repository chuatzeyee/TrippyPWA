// The plugin itself: what is linked, what is cached, which screen is up and what an input does.
// Everything it touches comes in (bridge, measure, fetch, clock, zone), so it runs under a fake
// bridge in tests. Read only: nothing here writes trip data anywhere but its own cache.
//
// Now --tap--> Today --tap--> Stop detail; double tap goes back one level; double tap on Now or a
// fixed screen opens the system exit dialog. A launch draws from the cache before any fetch.
// Once the system has closed the page nothing is drawn until someone opens the plugin again.
import { buildHud } from '../../js/lib/hud-model.js';
import { dateLine } from '../../js/lib/hud-rows.js';
import { zonedToday } from '../../js/lib/trip-status.js';
import { readEvent } from './events.js';
import { parseLink, feedUrl } from './link.js';
import { fetchFeed } from './sync.js';
import { loadEnvelope, saveEnvelope, clearEnvelope } from './store.js';
import { nowScreen, listScreen, detailScreen, fixedScreen } from './screens.js';
import { createRenderer } from './render.js';

const EXIT_WITH_DIALOG = 1;   // the system asks before closing; never 0 (close at once)
// Hardware may report one tap through two envelopes; a second tap this soon is the same tap.
const TAP_GAP_MS = 250;
const ROOT = Object.freeze({ screen: 'now', page: 0 });
// Coming back to the front reads the feed again when the last read is older than this.
const STALE_MS = 15 * 60000;
const SYNCING_ROWS = Object.freeze([{ label: 'Sync', value: 'Syncing' }]);

/**
 * @param {object} given
 * @param {object} given.bridge        create, rebuild, upgrade, exit, getItem, setItem, onEvent
 * @param {object} given.measure       { width(text), hasGlyph(codePoint) }
 * @param {Function} given.fetchImpl   fetch
 * @param {string} given.origin        the one origin the feed is read from
 * @param {() => number} given.now     epoch ms
 * @param {string} given.deviceZone    the IANA zone of the phone
 * @param {object|null} [given.backup] the WebView's own storage, a second copy of the cache
 * @param {(status: object) => void} [given.onChange] called after every draw, for the phone page
 */
export function createApp({ bridge, measure, fetchImpl, origin, now, deviceZone, backup = null, onChange = () => {} }) {
  const renderer = createRenderer(bridge);
  let data = { link: '', feed: null, syncedAt: null, syncFailed: false, stored: 'none' };
  let nav = ROOT;
  let syncing = false;
  let lastTapAt = -Infinity;
  let shown = null;    // { model, spec } of the last draw
  let closed = false;  // the system took the page away (an exit); only an explicit opening draws again
  let lastSyncAt = -Infinity;

  const today = () => zonedToday(now(), deviceZone, deviceZone);

  // "09:38" on the day of the sync, "Sun 17 Jan 22:10" on any later day.
  function syncedWords(model) {
    if (!model.synced || data.syncedAt === null) return model.synced;
    const day = zonedToday(data.syncedAt, model.zone, deviceZone);
    return day === zonedToday(now(), model.zone, deviceZone) ? model.synced : `${dateLine(day)} ${model.synced}`;
  }

  function modelNow() {
    const model = buildHud({ feed: data.feed, now: now(), deviceZone, syncedAt: data.syncedAt, syncFailed: data.syncFailed });
    // Linked a moment ago and still reading: not "Not linked".
    return data.link && !data.feed && !data.syncFailed ? { ...model, fixed: SYNCING_ROWS } : model;
  }

  // Where the plugin can be, given what there is to show.
  function settle(model) {
    if (model.state !== 'ready') return { screen: 'fixed', page: 0 };
    if (nav.screen === 'fixed') return ROOT;
    if (nav.screen === 'detail') {
      const rowIndex = model.rows.findIndex((row) => row.key === nav.rowKey);
      const at = model.list.findIndex((entry) => entry.rowIndex === rowIndex);
      return at < 0 ? (model.list.length ? { screen: 'list', page: 0 } : ROOT) : { ...nav, rowIndex, hasNext: at < model.list.length - 1 };
    }
    return nav.screen === 'list' && !model.list.length ? ROOT : nav;
  }

  function status(model = shown?.model ?? modelNow()) {
    return {
      linked: Boolean(data.link), state: model.state, syncing, syncFailed: data.syncFailed,
      tripTitle: model.trip?.title ?? '', dayLine: model.trip?.dayLine ?? '', synced: syncedWords(model), stored: data.stored,
    };
  }

  async function render() {
    const model = modelNow();
    nav = settle(model);
    const view = { ...nav, syncing, synced: syncedWords(model) };
    const screen = { fixed: fixedScreen, now: nowScreen, list: listScreen, detail: detailScreen }[nav.screen];
    const spec = screen(model, view, measure);
    nav = { ...nav, page: spec.page };
    shown = { model, spec };
    onChange(status(model));
    return closed ? false : renderer.draw(spec);
  }

  async function sync() {
    if (syncing || !data.link) return render();
    const link = data.link;
    lastSyncAt = now();
    syncing = true;
    await render();
    const result = await fetchFeed(feedUrl(link, origin), fetchImpl);
    syncing = false;
    if (data.link !== link) return sync();   // unlinked or linked again while reading: that answer is dropped
    if (result.ok) {
      data = { ...data, feed: result.feed, syncedAt: now(), syncFailed: false };
      const stored = await saveEnvelope(bridge, backup, { v: 1, link, syncedAt: data.syncedAt, feed: data.feed }, today());
      if (data.link === link) data = { ...data, stored };
    } else {
      data = { ...data, syncFailed: true };
    }
    return render();
  }

  function forward(index) {
    const { model, spec } = shown;
    if (nav.screen === 'now') {
      if (!model.list.length) return sync();
      nav = { screen: 'list', page: 0 };
    } else if (nav.screen === 'fixed') {
      return sync();
    } else if (nav.screen === 'list') {
      const row = model.rows[spec.rowIndexes[index]];
      if (!row) return null;
      nav = { screen: 'detail', page: 0, rowKey: row.key };
    } else if (nav.page < spec.pages - 1) {
      nav = { ...nav, page: nav.page + 1 };
    } else {
      // Past the last page of a stop: the next stop of the list, then the list again.
      const at = model.list.findIndex((entry) => entry.rowIndex === nav.rowIndex);
      const next = model.rows[model.list[at + 1]?.rowIndex];
      nav = next ? { screen: 'detail', page: 0, rowKey: next.key } : { screen: 'list', page: 0 };
    }
    return render();
  }

  function back() {
    if (nav.screen === 'now' || nav.screen === 'fixed') return bridge.exit(EXIT_WITH_DIALOG);
    nav = nav.screen === 'detail' ? { screen: 'list', page: 0 } : ROOT;
    return render();
  }

  // Swipes only turn pages or refresh: nothing is reachable by swipe alone.
  function swipe(down) {
    if (nav.screen !== 'now' && nav.screen !== 'detail') return null;
    const page = nav.page + (down ? 1 : -1);
    if (page >= 0 && page < shown.spec.pages) { nav = { ...nav, page }; return render(); }
    return !down && nav.screen === 'now' ? sync() : null;
  }

  async function handle(event) {
    const input = readEvent(event);
    if (!input || !shown) return null;
    if (input.type === 'closed') { closed = true; renderer.close(); return null; }
    if (closed) return null;
    if (input.type === 'enter') {
      // The page may have been replaced while this one slept: draw it whole, not as a difference.
      // This also fires when the system menu opens, so the feed is read only when it has grown old.
      renderer.forget();
      return now() - lastSyncAt > STALE_MS ? sync() : render();
    }
    if (input.type === 'double') return back();
    if (input.type === 'up' || input.type === 'down') return swipe(input.type === 'down');
    // On the list only the list's own event names the item; any other tap there is ignored.
    if (nav.screen === 'list' && input.source !== 'list') return null;
    if (now() - lastTapAt < TAP_GAP_MS) return null;
    lastTapAt = now();
    return forward(input.index);
  }

  return {
    /** Draw from the cache, then read the feed once. */
    async start() {
      bridge.onEvent((event) => handle(event).catch(() => null));
      const kept = await loadEnvelope(bridge, backup);
      if (kept) data = { ...data, link: kept.link, feed: kept.feed, syncedAt: kept.syncedAt, stored: 'full' };
      await render();
      return sync();
    },
    event: handle,
    /** The minute tick: the clock and what is next, from the cache alone. */
    tick: () => (shown && !closed ? render() : null),
    /** Opened again (the launch signal of the Even app): draw, if the page had been closed. */
    reopen() {
      if (!closed || !shown) return null;
      closed = false;
      return render();
    },
    /** The Refresh button of the phone page: an opening too. */
    refresh() { closed = false; return sync(); },
    /** Link with what the user pasted. @returns {Promise<{ ok: boolean, reason?: string }>} */
    async link(input) {
      const parsed = parseLink(input, origin);
      if (!parsed.ok) return parsed;
      closed = false;
      // The link already held: keep its cached trip and read again.
      if (parsed.token === data.link) { await sync(); return { ok: true }; }
      await clearEnvelope(bridge, backup);
      data = { link: parsed.token, feed: null, syncedAt: null, syncFailed: false, stored: 'none' };
      nav = ROOT;
      const stored = await saveEnvelope(bridge, backup, { v: 1, link: parsed.token, syncedAt: null, feed: null }, today());
      data = { ...data, stored };
      await sync();
      return { ok: true };
    },
    async unlink() {
      data = { link: '', feed: null, syncedAt: null, syncFailed: false, stored: 'none' };
      nav = ROOT;
      await clearEnvelope(bridge, backup);
      return render();
    },
    status,
  };
}
