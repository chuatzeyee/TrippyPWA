// The Dashboard card's route: /functions/v1/trip-calendar/widget.json?t=<token>&trip=<id>&z=<zone>.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { tokenFromUrl } from './feed.mjs';
import { deflateSync } from 'node:zlib';
import { widgetPictures } from '../_shared/trip-widget-art.mjs';
import { WIDGET_IMAGE_KEYS, WIDGET_KEYS, widgetAnswer, widgetNotLinked } from '../_shared/trip-widget.mjs';
import { GLASSES_CORS, WIDGET_HEADERS, feedRequest, glassesQuery, widgetQuery } from './glasses.mjs';

const TOKEN = 'a'.repeat(31) + '0123456789abcdef' + 'f'.repeat(17);
const OTHER = 'b'.repeat(64);
const BASE = 'https://project.supabase.co/functions/v1/trip-calendar';
const CARD = `${BASE}/widget.json`;
const ID = 'a1b2c3d4-2222-4333-8444-5555555555ef';

describe('feedRequest, the widget path', () => {
  it('reads widget.json as the card, with the token of ?t=', () => {
    expect(feedRequest(`${CARD}?t=${TOKEN}`)).toEqual({ kind: 'widget', token: TOKEN });
    expect(feedRequest(`${CARD}?z=Asia%2FTokyo&trip=${ID}&t=${TOKEN}#top`)).toEqual({ kind: 'widget', token: TOKEN });
    expect(feedRequest(new URL(`http://localhost:9000/trip-calendar/widget.json?t=${TOKEN}`))).toEqual({ kind: 'widget', token: TOKEN });
  });

  it('keeps the widget kind with an empty token when t is missing, empty or malformed', () => {
    const bad = [CARD, `${CARD}?`, `${CARD}?t=`, `${CARD}?t`, `${CARD}?t=${TOKEN.slice(1)}`, `${CARD}?t=${TOKEN.toUpperCase()}`, `${CARD}?t=${TOKEN}0`, `${CARD}?T=${TOKEN}`,
      `${CARD}?t=%20${TOKEN}`, `${CARD}?t=${TOKEN}%0a`, `${CARD}?t=bad&t=${TOKEN}`, `${CARD}?token=${TOKEN}`, `${CARD}#t=${TOKEN}`, `${CARD}?t=${TOKEN}.json`];
    for (const url of bad) expect(feedRequest(url), url).toEqual({ kind: 'widget', token: '' });
  });

  it('reads only the first t', () => {
    expect(feedRequest(`${CARD}?t=${TOKEN}&t=${OTHER}`)).toEqual({ kind: 'widget', token: TOKEN });
  });

  it('takes no other path as the card', () => {
    for (const url of [`${BASE}/Widget.json?t=${TOKEN}`, `${BASE}/mywidget.json?t=${TOKEN}`, `${BASE}/widget.json.json?t=${TOKEN}`, `${BASE}/widget%2ejson?t=${TOKEN}`]) {
      expect(feedRequest(url).kind, url).not.toBe('widget');
    }
    expect(feedRequest(`${BASE}/widget.json/more?t=${TOKEN}`)).toEqual({ kind: 'ics', token: TOKEN });
    expect(feedRequest(`${BASE}/widget.ics?t=${TOKEN}`)).toEqual({ kind: 'ics', token: TOKEN });
    expect(feedRequest(`${BASE}/widget?t=${TOKEN}`)).toEqual({ kind: 'ics', token: TOKEN });
  });

  it('leaves every other answer as it was', () => {
    expect(feedRequest(`${BASE}/${TOKEN}.json`)).toEqual({ kind: 'json', token: TOKEN });
    expect(feedRequest(`${BASE}/${TOKEN}.json?v=2&trip=${ID}&t=${OTHER}`)).toEqual({ kind: 'json', token: TOKEN });
    expect(feedRequest(`${BASE}/feed.json?t=${TOKEN}`)).toEqual({ kind: 'json', token: '' });
    expect(feedRequest(`${BASE}/${TOKEN}.ics`)).toEqual({ kind: 'ics', token: TOKEN });
    expect(feedRequest(`${BASE}?t=${TOKEN}`)).toEqual({ kind: 'ics', token: TOKEN });
    expect(tokenFromUrl(`${BASE}/${TOKEN}.json`)).toBe('');
    expect(glassesQuery(`${CARD}?t=${TOKEN}&v=2&trip=${ID}`)).toEqual({ version: 2, tripId: ID });
  });
});

describe('widgetQuery', () => {
  const NONE = { tripId: '', zone: '' };

  it('reads the trip picked on the phone and the zone of the phone', () => {
    expect(widgetQuery(`${CARD}?t=${TOKEN}`)).toEqual(NONE);
    expect(widgetQuery(`${CARD}?t=${TOKEN}&trip=${ID}`)).toEqual({ tripId: ID, zone: '' });
    expect(widgetQuery(`${CARD}?t=${TOKEN}&z=Asia/Singapore`)).toEqual({ tripId: '', zone: 'Asia/Singapore' });
    expect(widgetQuery(`${CARD}?z=America%2FNew_York&trip=${ID}&t=${TOKEN}`)).toEqual({ tripId: ID, zone: 'America/New_York' });
    expect(widgetQuery(new URL(`${CARD}?z=Etc/GMT%2B8`))).toEqual({ tripId: '', zone: 'Etc/GMT+8' });
    expect(widgetQuery(`${CARD}?z=UTC`)).toEqual({ tripId: '', zone: 'UTC' });
  });

  it('takes a setting the phone never stored as none, sent empty or left out', () => {
    for (const url of [CARD, `${CARD}?trip=&z=`, `${CARD}?trip&z`, `${CARD}?t=&trip=&z=`]) expect(widgetQuery(url), url).toEqual(NONE);
  });

  it('reads a trip id only as a lower-case uuid', () => {
    for (const value of [ID.toUpperCase(), `${ID}0`, ID.slice(1), `${ID}%20`, ID.replace(/-/g, ''), `{${ID}}`, 'auto', "' or 1=1", `${ID}%0a`]) {
      expect(widgetQuery(`${CARD}?trip=${value}`), value).toEqual(NONE);
    }
  });

  it('reads a zone only when it is short, plain and one Intl knows', () => {
    const bad = ['Mars/Phobos', 'Asia/Tokyo%20', '%20Asia/Tokyo', 'Asia/Tokyo;x', 'Asia/Tokyo%0a', '<script>', '../../etc', `Asia/${'a'.repeat(70)}`, '%E6%9D%B1%E4%BA%AC', 'Asia Tokyo', '1', "'"];
    for (const value of bad) expect(widgetQuery(`${CARD}?z=${value}`), value).toEqual(NONE);
  });

  it('gives the name Intl has for the zone, never the spelling of the caller', () => {
    const spellings = Array.from({ length: 512 }, (_, n) => Array.from('asia/singapore', (char, i) => ((n >> (i % 9)) & 1 ? char.toUpperCase() : char)).join(''));
    expect(new Set(spellings).size).toBeGreaterThan(200);
    expect(new Set(spellings.map((value) => widgetQuery(`${CARD}?z=${value}`).zone))).toEqual(new Set(['Asia/Singapore']));
    expect(widgetQuery(`${CARD}?z=utc`).zone).toBe('UTC');
    expect(widgetQuery(`${CARD}?z=Etc/UTC`).zone).toBe('UTC');
  });

  it('remembers nothing of the zones it is sent: the check that keeps a list is not used on a request', () => {
    const route = readFileSync(new URL('./glasses.mjs', import.meta.url), 'utf8');
    expect(route).not.toMatch(/isZone\(|import [^;]*isZone/);
    expect(route).not.toMatch(/new (Map|Set)\(/);
  });

  it('reads only the first value of a repeated parameter', () => {
    expect(widgetQuery(`${CARD}?trip=${ID}&trip=${ID.replace('a1', 'ff')}&z=Asia/Tokyo&z=Europe/Oslo`)).toEqual({ tripId: ID, zone: 'Asia/Tokyo' });
    expect(widgetQuery(`${CARD}?trip=bad&trip=${ID}&z=bad&z=Asia/Tokyo`)).toEqual(NONE);
  });

  it('never throws on something that is not a URL', () => {
    for (const value of ['', 'not a url', null, undefined, 42, {}, '/widget.json?z=UTC']) expect(widgetQuery(value)).toEqual(NONE);
  });
});

describe('the headers of the card', () => {
  it('is JSON that is never stored and never sniffed, with no tag and no CORS', () => {
    expect(WIDGET_HEADERS).toEqual({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    expect(Object.isFrozen(WIDGET_HEADERS)).toBe(true);
    for (const name of Object.keys(GLASSES_CORS)) expect(WIDGET_HEADERS).not.toHaveProperty(name);
  });
});

// index.ts needs Deno and a database, so what it must and must not do is read from its text.
describe('the card in index.ts, read as text', () => {
  const source = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');
  const part = (name) => source.slice(source.indexOf(`function ${name}(`), source.indexOf('\n}\n', source.indexOf(`function ${name}(`)));

  it('answers the card from the rows read for the owner of the link, with the trip and zone of the query', () => {
    expect(source).toContain('widgetAnswer(trips.data ?? [], { nowMs, tripId: query.tripId, zone: query.zone, art: WIDGET_ART })');
    expect(source).toContain('widgetQuery(req.url)');
    expect(source).toContain('kind === "ics" ? TRIP_COLUMNS : GLASSES_TRIP_COLUMNS');
  });

  it('never passes the references switch to the card', () => {
    const call = source.slice(source.indexOf('widgetAnswer(trips.data'), source.indexOf(')', source.indexOf('widgetAnswer(trips.data')));
    expect(call).not.toMatch(/refs|show_refs/);
  });

  it('answers a link that is not there with the not linked card, before any read when there is no token', () => {
    expect(part('noLinkReply')).toContain('widgetNotLinked({ nowMs, zone: widgetQuery(req.url).zone, art: WIDGET_ART })');
    const feedReply = part('feedReply');
    expect(feedReply.indexOf('if (!token) return noLinkReply(')).toBeGreaterThan(-1);
    expect(feedReply.indexOf('if (!token) return noLinkReply(')).toBeLessThan(feedReply.indexOf('admin.from('));
  });

  it('sends the card with 200, its own headers and no tag: never a 304', () => {
    const reply = part('widgetReply');
    expect(reply).toContain('status: 200');
    expect(reply).toContain('WIDGET_HEADERS');
    expect(reply).not.toMatch(/ETag|etagOf|304|If-None-Match/);
  });

  it('stamps the read through the one stamp and writes nothing else', () => {
    expect(source.match(/await stampFetched\(row, nowMs\)/g)).toHaveLength(3);
    expect(source.match(/\.(insert|upsert|update|delete|rpc)\(/g)).toEqual(['.update(']);
  });

  it('makes the pictures once, when the function starts, and never on a request', () => {
    expect(source.match(/widgetPictures\(/g)).toHaveLength(1);
    expect(source.indexOf('const WIDGET_ART = widgetPictures(')).toBeLessThan(source.indexOf('function widgetReply('));
    for (const name of ['widgetReply', 'noLinkReply', 'feedReply']) expect(part(name), name).not.toContain('widgetPictures(');
  });

  it('keeps answering when the runtime has no zlib: the pictures are stored as they are', () => {
    expect(source).toContain('await import("node:zlib").catch(() => null)');
    expect(source).not.toMatch(/^import [^;]*node:zlib/m);
  });

  it('answers OPTIONS on the card like any other method it does not serve', () => {
    expect(source).toContain('if (kind === "json" && req.method === "OPTIONS")');
    expect(source).toContain('type Kind = "ics" | "json" | "widget";');
  });
});

// What index.ts sends is JSON.stringify of the card made with the pictures of the function.
describe('the reply of the card, as it is sent', () => {
  const art = widgetPictures({ deflate: (raw) => deflateSync(raw, { level: 9 }) });
  const nowMs = Date.parse('2026-12-13T06:05:00Z');
  const sizeOf = (picture) => { const png = Buffer.from(picture, 'base64'); return [png.readUInt32BE(16), png.readUInt32BE(20)]; };
  const trip = { id: ID, title: 'Lakes in winter', status: 'generated', start_date: '2027-01-13', end_date: '2027-01-15', timezone: 'Asia/Tokyo' };

  it('carries the six pictures beside the words, for a trip and for a link that is not there', () => {
    const replies = [widgetAnswer([trip], { nowMs, tripId: '', zone: 'Asia/Singapore', art }), widgetNotLinked({ nowMs, zone: widgetQuery(`${CARD}?t=${OTHER}&z=Asia/Singapore`).zone, art })];
    for (const reply of replies) {
      const sent = JSON.parse(JSON.stringify(reply));
      expect(Object.keys(sent)).toEqual(WIDGET_KEYS);
      expect(sent.v).toBe(2);
      expect(WIDGET_IMAGE_KEYS.map((key) => sizeOf(sent[key])), sent.state).toEqual([[100, 24], [24, 24], [24, 24], [24, 24], [24, 80], [24, 52]]);
      for (const key of WIDGET_IMAGE_KEYS) expect(sent[key], key).not.toMatch(/^data:/);
      expect(Buffer.byteLength(JSON.stringify(reply))).toBeLessThan(2560);
    }
    expect(replies.map((reply) => reply.state)).toEqual(['upcoming', 'not-linked']);
    expect(replies[1].title).toBe(' ');
    expect(replies[1].i1).toBe(art.picture('glasses'));
  });
});
