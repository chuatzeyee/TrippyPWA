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
 * A font in the shape of the real one, for the tests that are about pixels: a space is 5 px, a
 * Latin glyph 10, anything outside Latin 20. "Day 13 of 13" is 105 px, as on the glasses.
 */
export const shapedMeasure = Object.freeze({
  width: (text) => [...String(text)].reduce((sum, char) => sum + (char === ' ' ? 5 : char.codePointAt(0) > 0x24ff ? 20 : 10), 0),
  hasGlyph: defaultHasGlyph,
});

/**
 * The digits as the glasses draw them: 12 px, the 1 is 8 and the 4 and the 7 are 13 (measured on
 * the firmware font); a colon 4, a space 5, other Latin 10, anything outside Latin 20. For tests
 * about a layout that must not follow the digits of a page.
 */
const DIGIT_PX = Object.freeze({ 1: 8, 4: 13, 7: 13, ':': 4, ' ': 5 });
export const digitMeasure = Object.freeze({
  width: (text) => [...String(text)].reduce((sum, char) => sum + (DIGIT_PX[char] ?? (/\d/.test(char) ? 12 : char.codePointAt(0) > 0x24ff ? 20 : 10)), 0),
  hasGlyph: defaultHasGlyph,
});

/**
 * @param {{ stored?: Record<string, string>, maxBytes?: number, createResult?: number, locate?: unknown }} [given]
 *   maxBytes: values longer than this are refused, like a store with a size limit
 *   locate: what the host answers when asked where the phone is (a reading, null, or a function
 *   giving either); without it the bridge has no such call at all, like a host that never had one
 *   stream: whether the host has the stream of readings (watch and unwatch)
 */
export function fakeBridge({ stored = {}, maxBytes = Infinity, createResult = 0, time = null, locate, stream = false } = {}) {
  const streamed = { listener: null };
  const items = new Map(Object.entries(stored));
  const listeners = [];
  const calls = [];
  const writes = [];
  const pictures = new Map();
  let page = null;
  const put = (next) => { page = structuredClone(next); pictures.clear(); return true; };
  return {
    calls,
    items,
    /** Every value ever handed to setItem, kept or refused, as [key, value]. */
    writes,
    ...(locate === undefined ? {} : { async locate(timeoutMs) { calls.push(['locate', timeoutMs]); return typeof locate === 'function' ? locate() : locate; } }),
    // The stream of readings: `stream.listener` is what the host would call, null while stopped.
    ...(stream ? {
      stream: streamed,
      watch(listener, options) { calls.push(['watch', options]); streamed.listener = listener; },
      unwatch() { calls.push(['unwatch']); streamed.listener = null; },
    } : {}),
    /** What a picture send answers, and how long it takes on the fake time (see fakeTime). */
    imageResult: true,
    imageDelayMs: 0,
    /** The bytes last sent to each image container of the page now up, by container name. */
    pictures,
    async image(data) {
      calls.push(['image', data.containerName]);
      if (this.imageDelayMs && time) time.advance(this.imageDelayMs);
      const box = page?.imageObject?.find((entry) => entry.containerID === data.containerID && entry.containerName === data.containerName);
      if (!box || this.imageResult !== true) return false;
      pictures.set(data.containerName, data.imageData);
      return true;
    },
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
      writes.push([key, value]);
      if (byteLength(value) > maxBytes) return false;
      items.set(key, value);
      return true;
    },
    onEvent(listener) { listeners.push(listener); return () => {}; },
  };
}

/** A clock that moves only when told: `wait` passes the time it is asked to wait at once. */
export function fakeTime(start = 0) {
  let at = start;
  const waits = [];
  return { waits, clock: () => at, advance: (ms) => { at += ms; }, wait: async (ms) => { waits.push(ms); at += ms; } };
}

/**
 * A painter that draws nothing: the bytes are the size of the picture and of its ops. `opsOf`
 * gives the ops a picture was made of, for the bytes the bridge was sent.
 */
export function fakePainter() {
  const painted = [];
  const made = new Map();
  return {
    painted,
    opsOf: (bytes) => made.get(bytes) ?? null,
    async paint({ w, h, ops }) {
      painted.push({ w, h, ops });
      const bytes = [w, h, JSON.stringify(ops).length % 256];
      made.set(bytes, ops);
      return bytes;
    },
  };
}

const jsonResponse = (body) => ({ status: 200, headers: new Headers({ 'content-type': 'application/json; charset=utf-8' }), json: async () => structuredClone(body) });

/**
 * A feed server. `answer` is a feed body, 'offline' (the request fails), 'down' (503) or
 * 'calendar' (an older function answering with a calendar). Set `server.answer` to change it.
 * A POST is a request for a walking route: its body is recorded in `server.bodies` and answered
 * with `server.route` (a body of the route function, or one of the same three words).
 */
export function fakeFeed(answer) {
  const server = { answer, urls: [], bodies: [], route: { v: 1, linked: true, ok: false, reason: 'none' } };
  server.fetch = async (url, init) => {
    server.urls.push(url);
    if (init?.method === 'POST') {
      server.bodies.push(init.body);
      if (server.route === 'offline') throw new TypeError('Load failed');
      if (server.route === 'down') return { status: 503, headers: new Headers({ 'content-type': 'text/plain' }), json: async () => { throw new Error('no body'); } };
      return jsonResponse(server.route);
    }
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
// A long press and its release, as the simulator sends them: system events with no source.
export const LONG_PRESS = Object.freeze({ sysEvent: { eventType: 9 } });
export const LONG_RELEASE = Object.freeze({ sysEvent: { eventType: 10 } });
export const listTap = (index) => ({ listEvent: { containerID: 3, containerName: 'list', ...(index ? { currentSelectItemIndex: index } : {}) } });
