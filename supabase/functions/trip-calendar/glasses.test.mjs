import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { tokenFromUrl, etagOf } from './feed.mjs';
import { GLASSES_CORS, GLASSES_HEADERS, GLASSES_TRIP_COLUMNS, feedRequest } from './glasses.mjs';
import { NOT_LINKED_BODY } from '../_shared/trip-glasses.mjs';

const TOKEN = 'a'.repeat(31) + '0123456789abcdef' + 'f'.repeat(17);
const BASE = 'https://project.supabase.co/functions/v1/trip-calendar';

describe('feedRequest', () => {
  it('reads <token>.json as the glasses answer', () => {
    expect(feedRequest(`${BASE}/${TOKEN}.json`)).toEqual({ kind: 'json', token: TOKEN });
    expect(feedRequest(`${BASE}/${TOKEN}.json?x=1#top`)).toEqual({ kind: 'json', token: TOKEN });
    expect(feedRequest(new URL(`http://localhost:9000/trip-calendar/${TOKEN}.json`))).toEqual({ kind: 'json', token: TOKEN });
  });

  it('keeps the .json kind with an empty token when the token is missing or malformed', () => {
    const other = 'b'.repeat(64);
    const bad = [`${BASE}/.json`, `${BASE}/feed.json`, `${BASE}/${TOKEN.slice(1)}.json`, `${BASE}/${TOKEN.toUpperCase()}.json`, `${BASE}/${TOKEN}.ics.json`,
      `${BASE}/${TOKEN}.json.json`, `${BASE}/feed.json?t=${other}`, `${BASE}/${TOKEN.slice(0, 32)}%0a${TOKEN.slice(32)}.json`];
    for (const url of bad) expect(feedRequest(url), url).toEqual({ kind: 'json', token: '' });
  });

  it('reads everything else as the calendar, with the token tokenFromUrl gives', () => {
    const urls = [`${BASE}/${TOKEN}.ics`, `${BASE}/${TOKEN}`, `${BASE}?t=${TOKEN}`, `${BASE}/feed.ics?t=${TOKEN}`, BASE, `${BASE}/`, `${BASE}/${TOKEN}.txt`,
      `${BASE}/${TOKEN}.JSON`, `${BASE}/${TOKEN}.json/more`, `${BASE}/${TOKEN}.ics?f=.json`, `${BASE}/x.json/${TOKEN}.ics`];
    for (const url of urls) expect(feedRequest(url), url).toEqual({ kind: 'ics', token: tokenFromUrl(url) });
    expect(feedRequest(`${BASE}/${TOKEN}.ics`).token).toBe(TOKEN);
  });

  it('never throws on something that is not a URL', () => {
    for (const value of ['', 'not a url', null, undefined, 42, {}, `/${TOKEN}.json`]) expect(feedRequest(value)).toEqual({ kind: 'ics', token: '' });
  });

  it('leaves tokenFromUrl as it was: a .json path carries no calendar token', () => {
    expect(tokenFromUrl(`${BASE}/${TOKEN}.json`)).toBe('');
  });
});

describe('the headers of the .json answer', () => {
  it('lets any origin read it, with no credentials', () => {
    expect(GLASSES_CORS).toEqual({
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'if-none-match',
      'Access-Control-Expose-Headers': 'ETag',
      'Access-Control-Max-Age': '86400',
    });
    expect(Object.keys(GLASSES_HEADERS).map((name) => name.toLowerCase())).not.toContain('access-control-allow-credentials');
  });

  it('is JSON that is checked again on every read and never sniffed', () => {
    expect(GLASSES_HEADERS).toMatchObject({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff', ...GLASSES_CORS });
    expect(Object.isFrozen(GLASSES_HEADERS) && Object.isFrozen(GLASSES_CORS)).toBe(true);
  });

  it('gives the answer of a missing link one tag that never changes', async () => {
    expect(await etagOf(NOT_LINKED_BODY)).toBe(await etagOf('{"v":1,"linked":false}'));
  });
});

describe('the columns the .json answer reads', () => {
  it('names each column, with no star and no user id', () => {
    expect(GLASSES_TRIP_COLUMNS).not.toContain('*');
    expect(GLASSES_TRIP_COLUMNS).not.toMatch(/user_id|cover_image|budget|travelers|photo|description|place_id|booking_url|subtitle|emoji/);
    expect(GLASSES_TRIP_COLUMNS).toMatch(/^id, title, status, start_date, end_date, timezone, wizard_state, extras, updated_at, itinerary_days\(id, day_number, date, title, activities\(.+\)\)$/);
  });
});

// index.ts needs Deno and a database, so what it must and must not do is read from its text.
describe('index.ts, read as text', () => {
  const source = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');

  it('reads the glasses trip with the named columns and answers with the shared headers', () => {
    expect(source).toContain('GLASSES_TRIP_COLUMNS');
    expect(source).toContain('GLASSES_HEADERS');
    expect(source).toContain('NOT_LINKED_BODY');
    expect(source).toContain('"OPTIONS"');
  });

  it('never logs the request, its URL, the token or an error message', () => {
    const logged = source.split('\n').filter((row) => /console\.\w+\(/.test(row));
    expect(logged).toHaveLength(1);
    expect(logged[0]).toContain('console.error("trip-calendar:", what,');
    expect(source).not.toMatch(/console\.(log|info|warn|debug)/);
    expect(source).not.toMatch(/\.message\b/);
  });

  it('writes nothing but the stamp of the last read', () => {
    const writes = source.match(/\.(insert|upsert|update|delete|rpc)\(/g) ?? [];
    expect(writes).toEqual(['.update(']);
    expect(source).toContain('.update({ last_fetched_at:');
  });
});
