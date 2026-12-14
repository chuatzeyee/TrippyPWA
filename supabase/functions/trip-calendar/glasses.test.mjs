import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { tokenFromUrl, etagOf } from './feed.mjs';
import { GLASSES_CORS, GLASSES_HEADERS, GLASSES_TRIP_COLUMNS, TRIP_ID_PATTERN, feedRequest, glassesQuery } from './glasses.mjs';
import { NOT_LINKED_BODY, NOT_LINKED_BODY_2 } from '../_shared/trip-glasses.mjs';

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
    expect(GLASSES_TRIP_COLUMNS).toMatch(/^id, title, status, start_date, end_date, timezone, wizard_state, extras, updated_at, itinerary_days\(id, day_number, date, title, weather, activities\(.+\)\)$/);
    expect(GLASSES_TRIP_COLUMNS.match(/weather/g)).toHaveLength(1);
    expect(GLASSES_TRIP_COLUMNS).not.toMatch(/prefs|profiles/);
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

describe('glassesQuery', () => {
  const URL_1 = `${BASE}/${TOKEN}.json`;
  const ID = 'a1b2c3d4-2222-4333-8444-5555555555ef';
  const V1 = { version: 1, tripId: '' };

  it('reads a request as version 1 unless v is exactly 2', () => {
    const urls = [URL_1, `${URL_1}?`, `${URL_1}?x=1`, `${URL_1}?v=1`, `${URL_1}?v=3`, `${URL_1}?v=`, `${URL_1}?v`, `${URL_1}?v=02`, `${URL_1}?v=2.0`, `${URL_1}?v=%202`, `${URL_1}?v=2+`,
      `${URL_1}?v=two`, `${URL_1}?V=2`, `${URL_1}?v=22`, `${URL_1}#v=2`, `${URL_1}?version=2`, `${BASE}/${TOKEN}.ics?v=1`];
    for (const url of urls) expect(glassesQuery(url), url).toEqual(V1);
  });

  it('never reads a trip id on a version 1 request', () => {
    for (const url of [`${URL_1}?trip=${ID}`, `${URL_1}?v=1&trip=${ID}`, `${URL_1}?v=3&trip=${ID}`, `${URL_1}?v=1&v=2&trip=${ID}`]) expect(glassesQuery(url), url).toEqual(V1);
  });

  it('reads version 2, with the trip id only when it is a lower-case uuid', () => {
    expect(glassesQuery(`${URL_1}?v=2`)).toEqual({ version: 2, tripId: '' });
    expect(glassesQuery(`${URL_1}?v=2&trip=${ID}`)).toEqual({ version: 2, tripId: ID });
    expect(glassesQuery(`${URL_1}?trip=${ID}&v=2&x=1#top`)).toEqual({ version: 2, tripId: ID });
    expect(glassesQuery(new URL(`http://localhost:9000/trip-calendar/${TOKEN}.json?v=2&trip=${ID}`))).toEqual({ version: 2, tripId: ID });
    const bad = ['', ID.toUpperCase(), `${ID}0`, ID.slice(1), `${ID}%20`, `%20${ID}`, ID.replace(/-/g, ''), `{${ID}}`, `${ID},${ID}`, 'auto', '1', `${ID}%0a`, `${ID.slice(0, 8)}_${ID.slice(9)}`,
      "' or 1=1", `${ID}.json`, 'g'.repeat(8) + ID.slice(8)];
    for (const value of bad) expect(glassesQuery(`${URL_1}?v=2&trip=${value}`), value).toEqual({ version: 2, tripId: '' });
  });

  it('reads only the first value of a repeated parameter', () => {
    const other = '99999999-2222-4333-8444-555555555555';
    expect(glassesQuery(`${URL_1}?v=2&v=1`)).toEqual({ version: 2, tripId: '' });
    expect(glassesQuery(`${URL_1}?v=2&trip=${ID}&trip=${other}`)).toEqual({ version: 2, tripId: ID });
    expect(glassesQuery(`${URL_1}?v=2&trip=bad&trip=${ID}`)).toEqual({ version: 2, tripId: '' });
  });

  it('never throws on something that is not a URL', () => {
    for (const value of ['', 'not a url', null, undefined, 42, {}, `/${TOKEN}.json?v=2`]) expect(glassesQuery(value)).toEqual(V1);
  });

  it('holds a trip id to the shape Postgres prints, whole', () => {
    expect(TRIP_ID_PATTERN.test(ID)).toBe(true);
    expect(TRIP_ID_PATTERN.source).toBe('^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
    expect(TRIP_ID_PATTERN.flags).toBe('');
    expect(TRIP_ID_PATTERN.test(`${ID}\n`)).toBe(false);
  });

  it('leaves feedRequest as it was: a query changes neither the kind nor the token', () => {
    for (const query of ['?v=2', `?v=2&trip=${ID}`, '?v=1']) expect(feedRequest(`${URL_1}${query}`)).toEqual({ kind: 'json', token: TOKEN });
  });
});

describe('version 2 in index.ts, read as text', () => {
  const source = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');

  it('gives the missing link of version 2 its own fixed body and tag', async () => {
    expect(NOT_LINKED_BODY_2).toBe('{"v":2,"linked":false}');
    expect(await etagOf(NOT_LINKED_BODY_2)).not.toBe(await etagOf(NOT_LINKED_BODY));
    expect(source).toContain('NOT_LINKED_BODY_2');
  });

  it('answers version 1 with the same call as before', () => {
    expect(source).toContain('glassesAnswer(trips.data ?? [], { nowMs, refs: row.show_refs === true })');
    expect(source).toContain('glassesAnswer2(trips.data ?? [], { nowMs, refs: row.show_refs === true, tripId: query.tripId, tempUnit: await tempUnitFor(row.user_id) })');
    expect(source).toContain('glassesQuery(req.url)');
  });

  it('reads the trips of the link owner alone: the id asked for never enters a database filter', () => {
    const filters = source.match(/\.(eq|in|or|match|filter|neq|contains)\([^)]*\)/g) ?? [];
    expect(filters).toEqual(['.eq("user_id", feed.user_id)', '.eq("id", userId)', '.eq("token", token)', '.eq("user_id", row.user_id)']);
    expect(source.match(/\.from\("trips"\)/g)).toHaveLength(1);
  });

  it('reads the temperature unit of the link owner for version 2 alone, and only the prefs column', () => {
    expect(source.match(/\.from\("profiles"\)/g)).toHaveLength(1);
    expect(source).toContain('admin.from("profiles").select("prefs").eq("id", userId).maybeSingle()');
    // One caller, on the version 2 side of the choice: version 1, the calendar and the card never reach it.
    expect(source.match(/tempUnitFor\(/g)).toHaveLength(2);
    const choice = source.slice(source.indexOf('query.version === 2'), source.indexOf(': glassesAnswer(trips.data'));
    expect(choice).toContain('await tempUnitFor(row.user_id)');
    const before = source.slice(0, source.indexOf('if (kind === "json") {\n    // Version 2 only'));
    expect(before.match(/tempUnitFor\(/g)).toHaveLength(1);
    expect(source.slice(source.indexOf(': glassesAnswer(trips.data'))).not.toContain('tempUnitFor(');
  });

  it('answers Celsius, never a 503, when the unit cannot be read, and logs a name and a code alone', () => {
    const reader = source.slice(source.indexOf('async function tempUnitFor'), source.indexOf('// What a link that is not there gets'));
    expect(reader).toContain('logProblem("prefs read", ');
    expect(reader).toContain('tempUnitOf(');
    expect(reader).toContain('catch');
    expect(reader).not.toMatch(/unavailable\(|throw |console\.|\.message\b|req\.|token/);
    expect(reader.match(/return "C";/g)).toHaveLength(2);
  });
});
