// trip-glasses-link.js: the controller of the "Glasses link" row of a trip page. No DOM in this run:
// the host is a stand-in that records innerHTML, hidden, dataset and listeners; the feed calls, the
// clipboard, the clock and the account are handed in.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { feedUrls, FEED_MADE_EVENT } from '../data/calendar-repository.js';
import { feedState } from '../settings/calendar.js';
import { parseLink } from '../../g2/src/link.js';

const BASE = 'https://abc.supabase.co';
const TOKEN = '9f3a6c0e52d14b7a8e1f0c9b3d2a4e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0bc41e';
const OTHER = 'b'.repeat(64);
const ADDRESS = `${BASE}/functions/v1/trip-calendar/${TOKEN}.ics`;
const row = (token = TOKEN) => ({ token, show_refs: false });
const tick = () => new Promise((resolve) => { setImmediate(resolve); });

/** A stand-in for the host element and for what the controller finds inside it. */
function fakeHost() {
  const listeners = {};
  const host = {
    innerHTML: '', hidden: true, dataset: {}, focused: [],
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    contains: () => false,
    querySelector(selector) {
      const key = /data-focus-key="([\w-]+)"/.exec(selector)?.[1];
      if (!key || !host.innerHTML.includes(`data-focus-key="${key}"`)) return null;
      const disabled = key === 'glasses-link' && /<button[^>]* disabled>/.test(host.innerHTML);
      const el = { key, disabled, focus: () => host.focused.push(key) };
      return key === 'glasses-url' ? { ...el, select: () => host.focused.push(`${key}:selected`) } : el; // only a field can be selected
    },
    listeners,
    /** Presses the row's button, as the page would: the listener finds it through closest(). */
    async press() {
      const act = /data-glasses-act="(\w+)"/.exec(host.innerHTML)?.[1];
      const disabled = /<button[^>]* disabled>/.test(host.innerHTML);
      const button = { disabled, dataset: { glassesAct: act } };
      for (const fn of listeners.click || []) fn({ target: { closest: (sel) => (sel === '[data-glasses-act]' ? button : null) } });
      await tick();
    },
  };
  return host;
}

const words = (host) => host.innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

let mountGlassesLink;
let online;
let win;
let warn;
let user;

function deps(over = {}) {
  return {
    readFeed: vi.fn(async () => ({ data: row(), error: null })),
    startFeed: vi.fn(async () => ({ data: row(), error: null })),
    feedUrls: (token) => feedUrls(token, BASE),
    feedState,
    getUser: () => user,
    isOnline: () => online,
    win,
    warn,
    ...over,
  };
}

async function mount(over = {}, copyText = vi.fn(async () => true), signal = new AbortController().signal) {
  const host = fakeHost();
  const d = deps(over);
  mountGlassesLink(host, { signal, copyText, deps: d });
  const first = { html: host.innerHTML, hidden: host.hidden };
  await tick();
  return { host, d, copyText, first };
}

beforeEach(async () => {
  vi.resetModules();
  ({ mountGlassesLink } = await import('./trip-glasses-link.js'));
  online = true;
  user = { id: 'user-1' };
  warn = vi.fn();
  const heard = {};
  win = { addEventListener: (type, fn) => { (heard[type] ||= []).push(fn); }, fire: (type) => (heard[type] || []).forEach((fn) => fn()) };
});
afterEach(() => { vi.useRealTimers(); });

describe('who gets the row', () => {
  it('does nothing without a host or without an account', async () => {
    const d = deps();
    expect(() => mountGlassesLink(null, { deps: d })).not.toThrow();
    user = null;
    const { host, d: d2 } = await mount();
    expect(d.readFeed).not.toHaveBeenCalled();
    expect(d2.readFeed).not.toHaveBeenCalled();
    expect(host.hidden).toBe(true);
    expect(host.innerHTML).toBe('');
  });
  it('stays hidden on a server that does not have the link yet, and when the session has gone', async () => {
    for (const error of ['unavailable', 'not-signed-in']) {
      const { host } = await mount({ readFeed: async () => ({ data: null, error }) });
      expect(host.hidden, error).toBe(true);
      expect(host.innerHTML, error).toBe('');
    }
  });
});

describe('a link that exists', () => {
  it('waits with a disabled Copy, then shows the row on', async () => {
    const { host, first } = await mount();
    expect(first.hidden).toBe(false);
    expect(first.html).toContain('tv-glink-short--wait');
    expect(first.html).toMatch(/<button[^>]* disabled>/);
    expect(host.hidden).toBe(false);
    expect(host.dataset.state).toBe('on');
    expect(words(host)).toBe('Glasses link trip-calendar/ 9f3a c41e .ics Copy');
    expect(host.innerHTML).not.toContain(TOKEN);
  });
  it('Copy hands the https address to the clipboard, says Copied, and is Copy again after 2 seconds', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { host, copyText } = await mount();
    await host.press();
    expect(copyText).toHaveBeenCalledTimes(1);
    expect(copyText.mock.calls[0]).toEqual([ADDRESS]);
    expect(host.dataset.state).toBe('copied');
    expect(words(host)).toContain('Glasses link copied Copied');
    vi.advanceTimersByTime(1999);
    expect(host.dataset.state).toBe('copied');
    vi.advanceTimersByTime(1);
    expect(host.dataset.state).toBe('on');
    expect(words(host)).not.toContain('Copied');
  });
  it('what is copied is a link the glasses plugin accepts', async () => {
    const { host, copyText } = await mount();
    await host.press();
    expect(parseLink(copyText.mock.calls[0][0], new URL(BASE).origin)).toEqual({ ok: true, token: TOKEN });
    expect(parseLink(feedUrls(TOKEN, BASE).https, new URL(BASE).origin)).toEqual({ ok: true, token: TOKEN });
  });
  it('a second press does not have its Copied cut short by the first timer, and a page that has gone is left alone', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const page = new AbortController();
    const { host } = await mount({}, vi.fn(async () => true), page.signal);
    await host.press();
    vi.advanceTimersByTime(1500);
    await host.press();
    vi.advanceTimersByTime(600);
    expect(host.dataset.state).toBe('copied');
    page.abort();
    const before = host.innerHTML;
    vi.advanceTimersByTime(5000);
    expect(host.innerHTML).toBe(before);
  });
  it('a blocked clipboard: the whole address in a field, focused and selected', async () => {
    const copyText = vi.fn(async () => false);
    const { host } = await mount({}, copyText);
    await host.press();
    expect(copyText).toHaveBeenCalledTimes(2);
    expect(copyText.mock.calls[0]).toEqual([ADDRESS]);
    expect(copyText.mock.calls[1][0]).toBe(ADDRESS);
    expect(copyText.mock.calls[1][1]).toMatchObject({ key: 'glasses-url' });
    expect(host.dataset.state).toBe('blocked');
    expect(words(host)).toBe('Glasses link Copy blocked Copy');
    expect(host.innerHTML).toContain(`value="${ADDRESS}"`);
    expect(host.focused.slice(-2)).toEqual(['glasses-url', 'glasses-url:selected']);
  });
  it('a clipboard that only works through the field: Copied', async () => {
    const copyText = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const { host } = await mount({}, copyText);
    await host.press();
    expect(copyText).toHaveBeenCalledTimes(2);
    expect(host.dataset.state).toBe('copied');
    expect(host.innerHTML).not.toContain(TOKEN);
  });
});

describe('no link yet', () => {
  it('reads Off, and Make link makes it once without copying', async () => {
    const { host, d, copyText } = await mount({ readFeed: vi.fn(async () => ({ data: null, error: null })) });
    expect(host.dataset.state).toBe('off');
    expect(words(host)).toBe('Glasses link Off Make link');
    host.contains = () => true; // the button holds the focus when it is pressed
    vi.stubGlobal('document', { activeElement: {} });
    try {
      const pressed = host.press();
      expect(host.dataset.state).toBe('making');
      expect(words(host)).toBe('Glasses link Off Making');
      vi.stubGlobal('document', { activeElement: null, body: null }); // a disabled button gives the focus up
      host.contains = () => false;
      await pressed;
    } finally { vi.unstubAllGlobals(); }
    expect(d.startFeed).toHaveBeenCalledTimes(1);
    expect(copyText).not.toHaveBeenCalled();
    expect(host.dataset.state).toBe('on');
    expect(words(host)).toContain('9f3a c41e');
    expect(host.focused.at(-1)).toBe('glasses-link');
  });
  it('a connection that comes back while the link is made does not leave the row on Making', async () => {
    for (const made of [{ data: row(), error: null }, { data: null, error: 'failed' }]) {
      let answer;
      const readFeed = vi.fn(async () => ({ data: null, error: null }));
      const { host } = await mount({ readFeed, startFeed: () => new Promise((resolve) => { answer = resolve; }) });
      await host.press();
      expect(host.dataset.state).toBe('making');
      win.fire('online');
      await tick();
      expect(readFeed).toHaveBeenCalledTimes(1); // no read is started over the making
      answer(made);
      await tick();
      expect(host.dataset.state).toBe(made.data ? 'on' : 'unmade');
      expect(words(host)).not.toContain('Making');
    }
  });
  it('a link made elsewhere on the page (the calendar card) turns the row on', async () => {
    const readFeed = vi.fn().mockResolvedValueOnce({ data: null, error: null }).mockResolvedValueOnce({ data: row(), error: null });
    const { host } = await mount({ readFeed });
    expect(host.dataset.state).toBe('off');
    win.fire(FEED_MADE_EVENT);
    await tick();
    expect(readFeed).toHaveBeenCalledTimes(2);
    expect(host.dataset.state).toBe('on');
  });
  it('a link that could not be made says so and offers it again', async () => {
    const { host, d } = await mount({ readFeed: async () => ({ data: null, error: null }), startFeed: vi.fn(async () => ({ data: null, error: 'failed' })) });
    await host.press();
    expect(host.dataset.state).toBe('unmade');
    expect(words(host)).toBe('Glasses link Not made Make link');
    d.startFeed.mockResolvedValueOnce({ data: row(), error: null });
    await host.press();
    expect(host.dataset.state).toBe('on');
  });
});

describe('a read that fails', () => {
  it('reads "Not loaded", and Retry reads again', async () => {
    const readFeed = vi.fn().mockResolvedValueOnce({ data: null, error: 'failed' }).mockResolvedValueOnce({ data: row(), error: null });
    const { host } = await mount({ readFeed });
    expect(host.dataset.state).toBe('error');
    expect(words(host)).toBe('Glasses link Not loaded Retry');
    await host.press();
    expect(readFeed).toHaveBeenCalledTimes(2);
    expect(host.dataset.state).toBe('on');
  });
  it('offline with nothing held reads "Offline", and reads again when the connection is back', async () => {
    online = false;
    const readFeed = vi.fn().mockResolvedValueOnce({ data: null, error: 'failed' }).mockResolvedValueOnce({ data: row(), error: null });
    const { host } = await mount({ readFeed });
    expect(host.dataset.state).toBe('offline');
    expect(words(host)).toBe('Glasses link Offline Retry');
    online = true;
    win.fire('online');
    await tick();
    expect(readFeed).toHaveBeenCalledTimes(2);
    expect(host.dataset.state).toBe('on');
  });
  it('offline with a link read earlier: the row is on and still copies', async () => {
    await mount();
    online = false;
    const copyText = vi.fn(async () => true);
    const { host, first } = await mount({ readFeed: async () => ({ data: null, error: 'failed' }) }, copyText);
    expect(first.html).toContain('9f3a');
    expect(host.dataset.state).toBe('on');
    await host.press();
    expect(copyText).toHaveBeenCalledWith(ADDRESS);
    expect(host.dataset.state).toBe('copied');
  });
});

describe('what is remembered between trips', () => {
  it('draws the link at once on the next mount and still reads again', async () => {
    await mount();
    const readFeed = vi.fn(async () => ({ data: row(OTHER), error: null }));
    const { host, first } = await mount({ readFeed });
    expect(first.html).toContain('9f3a');
    expect(first.html).not.toContain('tv-glink-short--wait');
    expect(readFeed).toHaveBeenCalledTimes(1);
    expect(words(host)).toContain('bbbb bbbb'); // the link was reset in Settings
  });
  it('turns off when the link was removed in the meantime', async () => {
    await mount();
    const { host, first } = await mount({ readFeed: async () => ({ data: null, error: null }) });
    expect(first.html).toContain('9f3a');
    expect(host.dataset.state).toBe('off');
  });
  it('does not redraw when the read answers what is already shown', async () => {
    await mount();
    const { host } = await mount();
    const marked = `${host.innerHTML}<!-- same -->`;
    host.innerHTML = marked;
    const again = await mount();
    expect(again.first.html).toBe(again.host.innerHTML);
    expect(host.innerHTML).toBe(marked);
  });
  it('is dropped for another account', async () => {
    await mount();
    user = { id: 'user-2' };
    const { first, host } = await mount({ readFeed: async () => ({ data: null, error: null }) });
    expect(first.html).not.toContain('9f3a');
    expect(first.html).toContain('tv-glink-short--wait');
    expect(host.dataset.state).toBe('off');
  });
  it('is dropped when a trip is opened with no account', async () => {
    await mount();
    user = null;
    await mount();
    user = { id: 'user-1' };
    const { first } = await mount();
    expect(first.html).not.toContain('9f3a');
    expect(first.html).toContain('tv-glink-short--wait');
  });
  it('an answer for a page that has gone is not drawn', async () => {
    const page = new AbortController();
    let answer;
    const host = fakeHost();
    mountGlassesLink(host, { signal: page.signal, copyText: async () => true, deps: deps({ readFeed: () => new Promise((resolve) => { answer = resolve; }) }) });
    const before = host.innerHTML;
    page.abort();
    answer({ data: row(), error: null });
    await tick();
    expect(host.innerHTML).toBe(before);
  });
});

describe('the secret', () => {
  it('is never handed to the logger, also when a press throws', async () => {
    const copyText = vi.fn(async () => { throw new Error(`cannot copy ${ADDRESS}`); });
    const { host } = await mount({}, copyText);
    await host.press();
    expect(warn).toHaveBeenCalledTimes(1);
    const { host: failing } = await mount({ readFeed: async () => ({ data: null, error: 'failed' }) });
    await failing.press();
    const logged = JSON.stringify(warn.mock.calls);
    expect(logged).not.toContain(TOKEN);
    expect(logged).not.toContain('trip-calendar');
    expect(host.dataset.state).toBe('on');
  });
});
