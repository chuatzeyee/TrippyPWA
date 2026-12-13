// Fakes for the plugin tests: a bridge that records what was drawn, a font of fixed-width glyphs,
// and a feed server. Nothing here is a real trip or a real link.
import { defaultHasGlyph, byteLength } from '../../js/lib/hud-text.js';

export const ORIGIN = 'https://project.example';
export const TOKEN = 'ab'.repeat(32);
export const OTHER_TOKEN = 'cd'.repeat(32);

/** Nine pixels a glyph, eighteen for anything outside Latin: close enough to lay pages out. */
export const fakeMeasure = Object.freeze({
  width: (text) => [...String(text)].reduce((sum, char) => sum + (char.codePointAt(0) > 0x2e7f ? 18 : 9), 0),
  hasGlyph: defaultHasGlyph,
});

/**
 * @param {{ stored?: Record<string, string>, maxBytes?: number, createResult?: number }} [given]
 *   maxBytes: values longer than this are refused, like a store with a size limit
 */
export function fakeBridge({ stored = {}, maxBytes = Infinity, createResult = 0 } = {}) {
  const items = new Map(Object.entries(stored));
  const listeners = [];
  const calls = [];
  let page = null;
  const put = (next) => { page = structuredClone(next); return true; };
  return {
    calls,
    items,
    /** The page now on the glasses, as the SDK was given it. */
    get page() { return page; },
    /** The words now on the glasses, container by container. */
    words() {
      const texts = (page?.textObject ?? []).map((box) => [box.containerName, box.content]);
      const lists = (page?.listObject ?? []).map((box) => [box.containerName, box.itemContainer.itemName]);
      return Object.fromEntries([...texts, ...lists]);
    },
    emit: (event) => Promise.all(listeners.map((listener) => listener(event))),
    async create(next) { calls.push(['create']); if (createResult === 0) put(next); return createResult; },
    async rebuild(next) { calls.push(['rebuild']); return put(next); },
    async upgrade(change) {
      calls.push(['upgrade', change.containerName]);
      const box = page?.textObject?.find((entry) => entry.containerID === change.containerID && entry.containerName === change.containerName);
      if (!box) return false;
      box.content = change.content;
      return true;
    },
    async exit(mode) { calls.push(['exit', mode]); return true; },
    async getItem(key) { return items.get(key) ?? ''; },
    async setItem(key, value) {
      if (byteLength(value) > maxBytes) return false;
      items.set(key, value);
      return true;
    },
    onEvent(listener) { listeners.push(listener); return () => {}; },
  };
}

const jsonResponse = (body) => ({ status: 200, headers: new Headers({ 'content-type': 'application/json; charset=utf-8' }), json: async () => structuredClone(body) });

/**
 * A feed server. `answer` is a feed body, 'offline' (the request fails), 'down' (503) or
 * 'calendar' (an older function answering with a calendar). Set `server.answer` to change it.
 */
export function fakeFeed(answer) {
  const server = { answer, urls: [] };
  server.fetch = async (url) => {
    server.urls.push(url);
    if (server.answer === 'offline') throw new TypeError('Load failed');
    if (server.answer === 'down') return { status: 503, headers: new Headers({ 'content-type': 'text/plain' }), json: async () => { throw new Error('no body'); } };
    if (server.answer === 'calendar') return { status: 200, headers: new Headers({ 'content-type': 'text/calendar; charset=utf-8' }), json: async () => { throw new SyntaxError('not json'); } };
    return jsonResponse(server.answer);
  };
  return server;
}

// The events of simulator 0.9.5: a zero is left out, so a tap has no type and item 0 no index.
export const TAP = Object.freeze({ sysEvent: { eventSource: 1 } });
export const DOUBLE_TAP = Object.freeze({ sysEvent: { eventType: 3, eventSource: 1 } });
export const SWIPE_DOWN = Object.freeze({ textEvent: { containerID: 4, containerName: 'rail', eventType: 2 } });
export const SWIPE_UP = Object.freeze({ textEvent: { containerID: 4, containerName: 'rail', eventType: 1 } });
export const listTap = (index) => ({ listEvent: { containerID: 3, containerName: 'list', ...(index ? { currentSelectItemIndex: index } : {}) } });
