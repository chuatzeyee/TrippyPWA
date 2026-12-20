// The trip-diag function: which body is accepted, that nothing named like a position or a token
// gets through, the order of the checks from a request to its answer, and what the entry file
// may log. Invented values only.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { TOKEN_PATTERN } from '../trip-calendar/feed.mjs';
import { ROUTE_TOKEN_PATTERN } from './route-request.mjs';
import { ROUTE_HEADERS, ROUTE_OPTIONS_HEADERS, NOT_LINKED_BODY } from './route-answer.mjs';
import {
  DIAG_LIMITS, DIAG_TOKEN_PATTERN, DIAG_FORBIDDEN_KEY, DIAG_HEADERS, DIAG_OPTIONS_HEADERS, DIAG_STORED_BODY, DIAG_NOT_LINKED_BODY,
  DIAG_BAD_REQUEST_BODY, DIAG_REASONS, readDiag, diagRefusedBody, putVerdict, diagAnswer,
} from './diag-request.mjs';

const TOKEN = 'ab'.repeat(32);
const USER = '11111111-2222-3333-4444-555555555555';
const ENV = { ua: 'Mozilla/5.0 (invented)', lang: 'en-SG', online: true, sdk: '0.0.16', width: 576, tz: null };
const EVENT = { at: 1200, k: 'locate.answer', d: { ms: 340, keys: 'a:number,b:number', finite: true, inRange: true, zero: false, accuracyM: 36, error: null } };
const whole = (over = {}) => ({ v: 1, t: TOKEN, ver: '1.1.8', sid: 'k3j9x0aa71', seq: 0, env: ENV, events: [EVENT], ...over });
const body = (over = {}) => JSON.stringify(whole(over));
const BAD = { ok: false, reason: 'request' };
const FORBIDDEN = ['lat', 'lng', 'lon', 'latitude', 'longitude', 'coord', 'coords', 'position', 'token', 't'];

describe('DIAG_LIMITS', () => {
  it('holds the numbers of the contract and cannot be changed', () => {
    expect(DIAG_LIMITS).toEqual({ bodyBytes: 48000, events: 100, keys: 24, keyChars: 64, textChars: 200, kindChars: 40, seqMax: 1000000, userDay: 300, allDay: 3000, userBytes: 2000000, allBytes: 10000000, keepDays: 14 });
    expect(Object.isFrozen(DIAG_LIMITS)).toBe(true);
  });
});

describe('the token pattern', () => {
  it('is the one of the calendar link and of trip-route', () => {
    for (const other of [TOKEN_PATTERN, ROUTE_TOKEN_PATTERN]) {
      expect(DIAG_TOKEN_PATTERN.source).toBe(other.source);
      expect(DIAG_TOKEN_PATTERN.flags).toBe(other.flags);
    }
  });
});

describe('readDiag: a well-formed body', () => {
  it('reads to the token and a clean batch with the keys of the contract and no other', () => {
    const read = readDiag(body());
    expect(read).toEqual({ ok: true, token: TOKEN, batch: { ver: '1.1.8', sid: 'k3j9x0aa71', seq: 0, env: ENV, events: [EVENT] } });
    expect(Object.keys(read.batch)).toEqual(['ver', 'sid', 'seq', 'env', 'events']);
    expect(JSON.stringify(read.batch)).not.toContain(TOKEN);
  });

  it('hands back new objects and changes nothing given', () => {
    const given = whole();
    const text = JSON.stringify(given);
    const read = readDiag(text);
    expect(read.batch.env).not.toBe(given.env);
    expect(JSON.stringify(given)).toBe(text);
  });

  it('takes an empty env, an event without d (an empty map) and an empty d', () => {
    expect(readDiag(body({ env: {} })).batch.env).toEqual({});
    expect(readDiag(body({ events: [{ at: 0, k: 'boot' }, { at: 1, k: 'boot.done', d: {} }] })).batch.events).toEqual([{ at: 0, k: 'boot', d: {} }, { at: 1, k: 'boot.done', d: {} }]);
  });

  it('takes the edges: 100 events, 24 keys, 200 characters, a key of 64, a kind of 40, sid of 8 and 24', () => {
    const many = Object.fromEntries(Array.from({ length: 24 }, (_, i) => [`k${i}`, i]));
    expect(readDiag(body({ events: Array.from({ length: 100 }, (_, i) => ({ at: i, k: 'tick', d: {} })) })).ok).toBe(true);
    expect(readDiag(body({ env: many })).ok).toBe(true);
    expect(readDiag(body({ events: [{ at: 0, k: 'x', d: many }] })).ok).toBe(true);
    expect(readDiag(body({ env: { text: 'x'.repeat(200), ['k'.repeat(64)]: 1 } })).ok).toBe(true);
    expect(readDiag(body({ events: [{ at: 0, k: 'a'.repeat(40), d: {} }] })).ok).toBe(true);
    expect(readDiag(body({ sid: 'a'.repeat(8) })).ok).toBe(true);
    expect(readDiag(body({ sid: '0'.repeat(24) })).ok).toBe(true);
    expect(readDiag(body({ seq: 1000000 })).ok).toBe(true);
  });

  it('refuses what a coordinate looks like as a value: a number with a fraction, a text with a decimal of three places or more', () => {
    for (const value of [31.2304, -0.5, 121.47, '31.2304,121.4737', 'near 31.230', '-121,4737', 'at 1.2345678']) {
      expect(readDiag(body({ env: { where: value } })), JSON.stringify(value)).toEqual(BAD);
      expect(readDiag(body({ events: [{ at: 0, k: 'x', d: { a: value } }] })), JSON.stringify(value)).toEqual(BAD);
    }
    // What the plugin does send: whole numbers, versions, a time zone, the parts of a user agent.
    for (const value of [31, -1, 0, 1e6, '1.1.8', '0.0.16', 'Asia/Shanghai', 'Etc/GMT+8', 'Android 14; V2309A; wv; Chrome 131; WebKit 537', 'no fix ? #.#, #.#', '12.34']) {
      expect(readDiag(body({ env: { a: value }, events: [{ at: 0, k: 'x', d: { a: value } }] })).ok, JSON.stringify(value)).toBe(true);
    }
  });

  it('counts a string by its characters: 200 emoji are 200', () => {
    expect(readDiag(body({ env: { text: '\u{1F600}'.repeat(200) } })).ok).toBe(true);
    expect(readDiag(body({ env: { text: '\u{1F600}'.repeat(201) } })).ok).toBe(false);
  });

  it('reads a malformed or missing token as no link, not as a bad body', () => {
    for (const t of ['', 'AB'.repeat(32), 'ab'.repeat(31), `${TOKEN}0`, 7, null, { a: 1 }]) expect(readDiag(body({ t })), JSON.stringify(t)).toMatchObject({ ok: true, token: '' });
    const { t: _t, ...without } = whole();
    expect(readDiag(JSON.stringify(without))).toMatchObject({ ok: true, token: '' });
  });
});

describe('readDiag: the second lock', () => {
  it('names every key the contract refuses, in any case, and no near miss', () => {
    for (const key of FORBIDDEN) for (const form of [key, key.toUpperCase(), key[0].toUpperCase() + key.slice(1)]) expect(DIAG_FORBIDDEN_KEY.test(form), form).toBe(true);
    for (const key of ['latency', 'hasLat', 'lat_ok', 'accuracyM', 'positionAgeMs', 'tokenSet', 'at', 'ts', 'k']) expect(DIAG_FORBIDDEN_KEY.test(key), key).toBe(false);
  });

  it('refuses a body with a forbidden key in env, whatever its value', () => {
    for (const key of FORBIDDEN) for (const value of [31.2304, 'x', true, null]) expect(readDiag(body({ env: { ...ENV, [key]: value } })), key).toEqual(BAD);
    expect(readDiag(body({ env: { Latitude: 1 } }))).toEqual(BAD);
    expect(readDiag(body({ env: { LNG: 1 } }))).toEqual(BAD);
  });

  it('refuses a body with a forbidden key in the data of any event, the last of many too', () => {
    const fine = { at: 0, k: 'tick', d: { n: 1 } };
    for (const key of FORBIDDEN) {
      expect(readDiag(body({ events: [{ at: 0, k: 'x', d: { [key]: 1 } }] })), key).toEqual(BAD);
      expect(readDiag(body({ events: [fine, fine, { at: 5, k: 'x', d: { ok: true, [key.toUpperCase()]: 'x' } }] })), key).toEqual(BAD);
    }
  });

  it('refuses a forbidden key, or any unknown key, at the top and in an event', () => {
    for (const key of [...FORBIDDEN.filter((k) => k !== 't'), 'from', 'to', 'trip', 'name']) {
      expect(readDiag(body({ [key]: 1 })), key).toEqual(BAD);
      expect(readDiag(body({ events: [{ ...EVENT, [key]: 1 }] })), key).toEqual(BAD);
    }
    expect(readDiag(body({ events: [{ ...EVENT, t: TOKEN }] }))).toEqual(BAD);
  });

  it('refuses an object or a list as a value, so nothing can hide a level down', () => {
    const nested = [{ lat: 1, lng: 2 }, { a: 1 }, {}, [1, 2], [], [[31.2, 121.4]]];
    for (const value of nested) {
      expect(readDiag(body({ env: { reading: value } })), JSON.stringify(value)).toEqual(BAD);
      expect(readDiag(body({ events: [{ at: 0, k: 'x', d: { reading: value } }] })), JSON.stringify(value)).toEqual(BAD);
    }
  });

  it('refuses env or d that is no map', () => {
    for (const value of [null, [], [1], 'x', 7, true]) {
      expect(readDiag(body({ env: value })), JSON.stringify(value)).toEqual(BAD);
      expect(readDiag(body({ events: [{ at: 0, k: 'x', d: value }] })), JSON.stringify(value)).toEqual(BAD);
    }
    const { env: _env, ...without } = whole();
    expect(readDiag(JSON.stringify(without))).toEqual(BAD);
  });

  it('refuses, and never cuts, what is over a limit', () => {
    const many = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`k${i}`, i]));
    expect(readDiag(body({ env: many }))).toEqual(BAD);
    expect(readDiag(body({ events: [{ at: 0, k: 'x', d: many }] }))).toEqual(BAD);
    expect(readDiag(body({ env: { text: 'x'.repeat(201) } }))).toEqual(BAD);
    expect(readDiag(body({ events: [{ at: 0, k: 'x', d: { text: 'x'.repeat(201) } }] }))).toEqual(BAD);
    expect(readDiag(body({ env: { ['k'.repeat(65)]: 1 } }))).toEqual(BAD);
    expect(readDiag(body({ env: { '': 1 } }))).toEqual(BAD);
    expect(readDiag(body({ events: [] }))).toEqual(BAD);
    expect(readDiag(body({ events: Array.from({ length: 101 }, (_, i) => ({ at: i, k: 'tick', d: {} })) }))).toEqual(BAD);
  });

  it('refuses a number that is not finite and text Postgres cannot hold', () => {
    expect(readDiag(body().replace('"width":576', '"width":1e999'))).toEqual(BAD);
    expect(readDiag(body().replace('"ms":340', '"ms":-1e999'))).toEqual(BAD);
    for (const text of ['a\u0000b', 'cut \ud83d', '\ude00 cut']) {
      expect(readDiag(body({ env: { text } })), JSON.stringify(text)).toEqual(BAD);
      expect(readDiag(body({ env: { [text]: 1 } })), JSON.stringify(text)).toEqual(BAD);
    }
  });
});

describe('readDiag: the rest of the contract', () => {
  it('refuses what is no JSON text of an object of version 1', () => {
    for (const text of [null, undefined, 7, {}, '', 'x', '[]', 'null', '"a"', '{"v":1', body({ v: 2 }), body({ v: '1' })]) expect(readDiag(text), String(text).slice(0, 20)).toEqual(BAD);
  });

  it('refuses a body longer than 48000 bytes, counted in bytes', () => {
    const pad = (bytes) => { const base = body({ env: {} }); return base + ' '.repeat(bytes - base.length); };
    expect(readDiag(pad(48000)).ok).toBe(true);
    expect(readDiag(pad(48001))).toEqual(BAD);
    const wide = body({ events: Array.from({ length: 100 }, (_, i) => ({ at: i, k: 'x', d: { a: 'é'.repeat(200), b: 'é'.repeat(200) } })) });
    expect(wide.length).toBeLessThan(48000);
    expect(readDiag(wide)).toEqual(BAD);
  });

  it('refuses a bad version, session or batch number', () => {
    for (const ver of ['', 'x'.repeat(21), '1.1.8 beta', 'V1', '.1', 118, null]) expect(readDiag(body({ ver })), JSON.stringify(ver)).toEqual(BAD);
    for (const sid of ['', 'a'.repeat(7), 'a'.repeat(25), 'ABCDEFGH', 'abc-defg1', 12345678, null]) expect(readDiag(body({ sid })), JSON.stringify(sid)).toEqual(BAD);
    for (const seq of [-1, 0.5, '0', null, 1000001]) expect(readDiag(body({ seq })), JSON.stringify(seq)).toEqual(BAD);
    expect(readDiag(body({ ver: '1.1.8-beta.2' })).ok).toBe(true);
  });

  it('refuses a bad event', () => {
    const bad = [null, 'x', [], { k: 'x', d: {} }, { at: -1, k: 'x', d: {} }, { at: 1.5, k: 'x', d: {} }, { at: '1', k: 'x', d: {} }, { at: 1, d: {} },
      { at: 1, k: '', d: {} }, { at: 1, k: 'a'.repeat(41), d: {} }, { at: 1, k: 'Locate', d: {} }, { at: 1, k: 'a b', d: {} }, { at: 1, k: 7, d: {} }];
    for (const event of bad) expect(readDiag(body({ events: [EVENT, event] })), JSON.stringify(event)).toEqual(BAD);
    expect(readDiag(body({ events: 'x' }))).toEqual(BAD);
    expect(readDiag(body({ events: { 0: EVENT } }))).toEqual(BAD);
  });
});

describe('the answers', () => {
  it('are the bodies of the contract, with the headers trip-route sends', () => {
    expect(DIAG_STORED_BODY).toBe('{"v":1,"ok":true}');
    expect(DIAG_NOT_LINKED_BODY).toBe(NOT_LINKED_BODY);
    expect(DIAG_BAD_REQUEST_BODY).toBe('{"v":1,"ok":false,"reason":"request"}');
    expect(diagRefusedBody('busy')).toBe('{"v":1,"ok":false,"reason":"busy"}');
    expect(DIAG_REASONS).toEqual(['busy', 'setup', 'service']);
    expect(diagRefusedBody('anything')).toBe('{"v":1,"ok":false,"reason":"service"}');
    expect(DIAG_HEADERS).toEqual(ROUTE_HEADERS);
    expect(DIAG_OPTIONS_HEADERS).toEqual(ROUTE_OPTIONS_HEADERS);
  });

  it('reads what glasses_diag_put() said', () => {
    expect(putVerdict(true, undefined)).toBe('ok');
    expect(putVerdict(false, undefined)).toBe('busy');
    expect(putVerdict(null, undefined)).toBe('service');
    expect(putVerdict('true', undefined)).toBe('service');
    expect(putVerdict(null, 'PGRST202')).toBe('setup');
    expect(putVerdict(null, '42883')).toBe('setup');
    expect(putVerdict(true, '23503')).toBe('service');
  });
});

describe('diagAnswer: from a request to its answer', () => {
  const depsOf = (over = {}) => {
    const calls = { lookup: [], put: [], log: [] };
    const deps = {
      configured: true,
      lookup: async (token) => { calls.lookup.push(token); return { userId: USER }; },
      put: async (userId, batch) => { calls.put.push([userId, batch]); return { data: true }; },
      log: (what, code) => { calls.log.push([what, code]); },
      ...over,
    };
    return { deps, calls };
  };
  const post = (text) => ({ method: 'POST', text });

  it('answers OPTIONS with 204 and no body, and any other method with 405, before anything is read', async () => {
    const { deps, calls } = depsOf();
    const options = await diagAnswer({ method: 'OPTIONS', text: null }, deps);
    expect(options).toEqual({ status: 204, headers: { ...DIAG_OPTIONS_HEADERS }, body: null });
    for (const method of ['GET', 'PUT', 'DELETE', 'HEAD']) {
      const answer = await diagAnswer({ method, text: body() }, deps);
      expect(answer.status).toBe(405);
      expect(answer.headers.Allow).toBe('POST, OPTIONS');
    }
    expect(calls).toEqual({ lookup: [], put: [], log: [] });
  });

  it('stores a good batch of a linked token: one lookup, one put with the clean batch, no log', async () => {
    const { deps, calls } = depsOf();
    const answer = await diagAnswer(post(body()), deps);
    expect(answer).toEqual({ status: 200, headers: { ...DIAG_HEADERS }, body: '{"v":1,"ok":true}' });
    expect(calls.lookup).toEqual([TOKEN]);
    expect(calls.put).toEqual([[USER, { ver: '1.1.8', sid: 'k3j9x0aa71', seq: 0, env: ENV, events: [EVENT] }]]);
    expect(JSON.stringify(calls.put)).not.toContain(TOKEN);
    expect(calls.log).toEqual([]);
  });

  it('answers 400 to a body that is not the contract, too long or unread, and looks nothing up', async () => {
    const { deps, calls } = depsOf();
    for (const text of [null, '', 'x', body({ env: { lat: 31.2 } }), body({ events: [{ at: 0, k: 'x', d: { reading: { a: 1 } } }] })]) {
      const answer = await diagAnswer(post(text), deps);
      expect(answer.status).toBe(400);
      expect(answer.body).toBe(DIAG_BAD_REQUEST_BODY);
    }
    expect(calls).toEqual({ lookup: [], put: [], log: [] });
  });

  it('answers "not linked" to a malformed token without a lookup, and to an unknown one without a put', async () => {
    const first = depsOf();
    expect(await diagAnswer(post(body({ t: 'nope' })), first.deps)).toMatchObject({ status: 200, body: '{"v":1,"linked":false}' });
    expect(first.calls).toEqual({ lookup: [], put: [], log: [] });
    const second = depsOf({ lookup: async () => ({ userId: null }) });
    expect(await diagAnswer(post(body()), second.deps)).toMatchObject({ status: 200, body: '{"v":1,"linked":false}' });
    expect(second.calls.put).toEqual([]);
    expect(second.calls.log).toEqual([]);
  });

  it('checks the body before the token: a bad body with a bad token is 400', async () => {
    const { deps } = depsOf();
    expect((await diagAnswer(post(body({ t: 'nope', env: { token: 'x' } })), deps)).status).toBe(400);
  });

  it('answers busy over a limit, and logs nothing: that is the function doing its work', async () => {
    const { deps, calls } = depsOf({ put: async () => ({ data: false }) });
    expect(await diagAnswer(post(body()), deps)).toMatchObject({ status: 200, body: '{"v":1,"ok":false,"reason":"busy"}' });
    expect(calls.log).toEqual([]);
  });

  it('answers setup when not configured or when migration 032 is not applied', async () => {
    const bare = depsOf({ configured: false });
    expect(await diagAnswer(post(body()), bare.deps)).toMatchObject({ status: 200, body: '{"v":1,"ok":false,"reason":"setup"}' });
    expect(bare.calls).toEqual({ lookup: [], put: [], log: [['not configured', '']] });
    const missing = depsOf({ put: async () => ({ data: null, code: 'PGRST202' }) });
    expect(await diagAnswer(post(body()), missing.deps)).toMatchObject({ status: 200, body: '{"v":1,"ok":false,"reason":"setup"}' });
    expect(missing.calls.log).toEqual([['put', 'PGRST202']]);
  });

  it('answers service on a fault of the database or a throw, with a short name and a code in the log', async () => {
    const link = depsOf({ lookup: async () => ({ userId: null, code: '57014' }) });
    expect(await diagAnswer(post(body()), link.deps)).toMatchObject({ status: 200, body: '{"v":1,"ok":false,"reason":"service"}' });
    expect(link.calls.log).toEqual([['link read', '57014']]);
    expect(link.calls.put).toEqual([]);
    const store = depsOf({ put: async () => ({ data: null, code: '23503' }) });
    expect(await diagAnswer(post(body()), store.deps)).toMatchObject({ body: '{"v":1,"ok":false,"reason":"service"}' });
    expect(store.calls.log).toEqual([['put', '23503']]);
    const odd = depsOf({ put: async () => ({ data: null, code: { secret: TOKEN } }) });
    await diagAnswer(post(body()), odd.deps);
    expect(odd.calls.log).toEqual([['put', '']]);
    const thrown = depsOf({ put: async () => { throw new TypeError(`failed for ${TOKEN}`); } });
    expect(await diagAnswer(post(body()), thrown.deps)).toMatchObject({ status: 200, body: '{"v":1,"ok":false,"reason":"service"}' });
    expect(thrown.calls.log).toEqual([['failed', 'TypeError']]);
  });

  it('never hands the log the token, a value of env or anything of an event, whatever happens', async () => {
    const marks = ['MARK-ENV', 'MARK-EVENT', 'mark.kind'];
    const text = body({ env: { note: marks[0] }, events: [{ at: 1, k: marks[2], d: { note: marks[1] } }] });
    const outcomes = [
      {}, { configured: false }, { lookup: async () => ({ userId: null }) }, { lookup: async () => ({ userId: null, code: 'XX000' }) },
      { lookup: async () => { throw new Error(text); } }, { put: async () => ({ data: false }) }, { put: async () => ({ data: null, code: 'PGRST202' }) },
      { put: async () => { throw new Error(text); } },
    ];
    for (const over of outcomes) {
      const { deps, calls } = depsOf(over);
      const answer = await diagAnswer(post(text), deps);
      const seen = JSON.stringify(calls.log) + String(answer.body);
      for (const word of [TOKEN, ...marks]) expect(seen).not.toContain(word);
    }
  });
});

// The entry file runs on Deno only, so its text is what a test can hold.
describe('trip-diag/index.ts', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const source = read('../trip-diag/index.ts');
  const code = source.split('\n').filter((line) => !line.trim().startsWith('//')).join('\n');
  const head = source.slice(0, source.indexOf('\nimport '));

  it('has one console call, the short name and code of logProblem, and hands it to diagAnswer alone', () => {
    expect(code.match(/console\.\w+\([^\n]*/g) || []).toEqual(['console.error("trip-diag:", what, typeof code === "string" || typeof code === "number" ? code : "");']);
    expect(code.match(/logProblem/g).length).toBe(2);
    expect(code).toContain('log: logProblem,');
    expect(read('./diag-request.mjs')).not.toMatch(/console\s*\./);
  });

  it('never reads the address, the headers or a message of an error', () => {
    for (const word of ['req.url', 'req.headers', '.message', '.stack', '.details', '.hint', 'String(err', 'JSON.stringify', 'req.json', 'req.text']) expect(code, word).not.toContain(word);
    expect(code).not.toMatch(/catch \((\w+)/);
  });

  it('reads the body with the byte cap of the contract before anything parses it', () => {
    expect(code).toContain('const text = req.method === "POST" ? await readCapped(req, DIAG_LIMITS.bodyBytes) : null;');
    expect(code).toContain('if (size > maxBytes) {');
    expect(code).not.toContain('JSON.parse');
  });

  it('finds the account as trip-route does, and uses the token for nothing else', () => {
    const lookupLine = 'const { data, error } = await admin.from("calendar_feeds").select("user_id").eq("token", token).maybeSingle();';
    expect(code).toContain(lookupLine);
    expect(read('../trip-route/index.ts')).toContain(lookupLine);
    expect(code.match(/\btoken\b/g).length).toBe(3);
  });

  it('writes through glasses_diag_put() alone, reads one table and asks no other service', () => {
    expect(code.match(/\.rpc\(/g).length).toBe(1);
    expect(code).toContain('admin.rpc("glasses_diag_put", {');
    for (const arg of ['p_user: userId', 'p_ver: batch.ver', 'p_sid: batch.sid', 'p_seq: batch.seq', 'p_env: batch.env', 'p_events: batch.events']) expect(code).toContain(arg);
    expect(code.match(/\.from\(/g).length).toBe(1);
    for (const word of ['.insert(', '.update(', '.upsert(', '.delete(', 'fetch(', '.storage']) expect(code, word).not.toContain(word);
    expect((code.match(/Deno\.env\.get\("(\w+)"\)/g) || [])).toEqual(['Deno.env.get("SUPABASE_URL")', 'Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")']);
  });

  it('says in its header how it is deployed, why, and what is never logged', () => {
    expect(head).toContain('Deployed with --no-verify-jwt: the plugin holds no Supabase key and no session');
    expect(head).toContain('NEVER LOGGED: the token, the body, an event');
    expect(head).toContain('never stored and never logged');
  });

  it('keeps to the house rules: no dash, middle dot or ellipsis character, under 400 lines', () => {
    for (const name of ['../trip-diag/index.ts', './diag-request.mjs', './diag-request.test.mjs']) {
      const text = read(name);
      expect(text, name).not.toMatch(new RegExp(`[${[0x2013, 0x2014, 0xb7, 0x2022, 0x2026].map((c) => String.fromCharCode(c)).join('')}]`));
      expect(text.split('\n').length, name).toBeLessThan(400);
    }
  });
});
