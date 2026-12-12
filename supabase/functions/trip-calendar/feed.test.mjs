import { describe, it, expect } from 'vitest';
import { calendarIcs } from '../_shared/trip-calendar.mjs';
import { parseIcs, sampleTrip, REFS } from '../_shared/trip-calendar.test-kit.mjs';
import { TOKEN_PATTERN, etagMatches, etagOf, feedEvents, stampDue, tokenFromUrl, utcDate } from './feed.mjs';

const TOKEN = 'a'.repeat(31) + '0123456789abcdef' + 'f'.repeat(17);
const BASE = 'https://project.supabase.co/functions/v1/trip-calendar';

describe('tokenFromUrl', () => {
  it('reads the token from the last part of the path, with or without .ics', () => {
    expect(TOKEN).toHaveLength(64);
    expect(tokenFromUrl(`${BASE}/${TOKEN}.ics`)).toBe(TOKEN);
    expect(tokenFromUrl(`${BASE}/${TOKEN}`)).toBe(TOKEN);
    expect(tokenFromUrl(`http://localhost:9000/trip-calendar/${TOKEN}.ics`)).toBe(TOKEN);
    expect(tokenFromUrl(`${BASE}/${TOKEN}.ics?x=1#top`)).toBe(TOKEN);
  });

  it('reads ?t= when the path holds no token, and the path wins when both do', () => {
    const other = 'b'.repeat(64);
    expect(tokenFromUrl(`${BASE}?t=${TOKEN}`)).toBe(TOKEN);
    expect(tokenFromUrl(`${BASE}/?t=${TOKEN}`)).toBe(TOKEN);
    expect(tokenFromUrl(`${BASE}/feed.ics?t=${TOKEN}`)).toBe(TOKEN);
    expect(tokenFromUrl(`${BASE}/${TOKEN}.ics?t=${other}`)).toBe(TOKEN);
  });

  it('gives an empty string for a missing or malformed token', () => {
    const bad = [
      BASE, `${BASE}/`, `${BASE}/.ics`, `${BASE}/${TOKEN.slice(1)}.ics`, `${BASE}/${TOKEN}0.ics`,
      `${BASE}/${TOKEN.toUpperCase()}.ics`, `${BASE}/${'g'.repeat(64)}.ics`, `${BASE}/${TOKEN}.ics.ics`,
      `${BASE}/${TOKEN}.txt`, `${BASE}/${TOKEN}/more`, `${BASE}?t=`, `${BASE}?t=${TOKEN}.ics`, `${BASE}?t=%20${TOKEN}`,
      `${BASE}/${TOKEN.slice(0, 32)}%0a${TOKEN.slice(32)}.ics`,
    ];
    for (const url of bad) expect(tokenFromUrl(url), url).toBe('');
  });

  it('never throws on something that is not a URL', () => {
    for (const value of ['', 'not a url', null, undefined, 42, {}, `/${TOKEN}.ics`]) expect(tokenFromUrl(value)).toBe('');
  });

  it('accepts a URL object', () => {
    expect(tokenFromUrl(new URL(`${BASE}/${TOKEN}.ics`))).toBe(TOKEN);
  });

  it('shares its pattern, which holds 64 lower-case hex characters and nothing else', () => {
    expect(TOKEN_PATTERN.test(TOKEN)).toBe(true);
    expect(TOKEN_PATTERN.test(`${TOKEN}\n`)).toBe(false);
    expect(TOKEN_PATTERN.flags).toBe('');
  });
});

describe('etagOf', () => {
  it('is a strong tag: 32 hex characters in double quotes, the same for the same body', async () => {
    const tag = await etagOf('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n');
    expect(tag).toMatch(/^"[0-9a-f]{32}"$/);
    expect(await etagOf('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n')).toBe(tag);
  });

  it('is the start of the SHA-256 of the UTF-8 body', async () => {
    expect(await etagOf('')).toBe('"e3b0c44298fc1c149afbf4c8996fb924"');
    expect(await etagOf('abc')).toBe('"ba7816bf8f01cfea414140de5dae2223"');
  });

  it('changes with any change of the body, a non-ASCII one included', async () => {
    const tags = await Promise.all(['a', 'b', 'a ', 'caf\u00e9', 'cafe'].map(etagOf));
    expect(new Set(tags).size).toBe(5);
  });
});

describe('etagMatches', () => {
  const tag = '"ba7816bf8f01cfea414140de5dae2223"';

  it('matches the same tag, alone, in a list, or marked weak', () => {
    expect(etagMatches(tag, tag)).toBe(true);
    expect(etagMatches(`"other", ${tag}`, tag)).toBe(true);
    expect(etagMatches(`"other" ,  ${tag} , "third"`, tag)).toBe(true);
    expect(etagMatches(`W/${tag}`, tag)).toBe(true);
    expect(etagMatches('*', tag)).toBe(true);
  });

  it('does not match another tag, a part of the tag, an unquoted tag or no header', () => {
    expect(etagMatches('"other"', tag)).toBe(false);
    expect(etagMatches(tag.slice(0, -2) + '"', tag)).toBe(false);
    expect(etagMatches(tag.replaceAll('"', ''), tag)).toBe(false);
    for (const header of ['', null, undefined, 7]) expect(etagMatches(header, tag)).toBe(false);
    expect(etagMatches(tag, '')).toBe(false);
    expect(etagMatches('*', '')).toBe(false);
  });
});

describe('stampDue', () => {
  const now = Date.parse('2026-12-12T10:00:00Z');

  it('is due when the link was never fetched or the stamp cannot be read', () => {
    expect(stampDue(null, now)).toBe(true);
    expect(stampDue(undefined, now)).toBe(true);
    expect(stampDue('', now)).toBe(true);
    expect(stampDue('yesterday', now)).toBe(true);
  });

  it('is due only once 10 minutes have passed', () => {
    expect(stampDue('2026-12-12T09:50:01Z', now)).toBe(false);
    expect(stampDue('2026-12-12T09:50:00Z', now)).toBe(true);
    expect(stampDue('2026-12-12T09:59:59+00:00', now)).toBe(false);
    expect(stampDue('2026-12-11T10:00:00Z', now)).toBe(true);
  });

  it('is due when the stamp is in the future, so a wrong clock cannot freeze it', () => {
    expect(stampDue('2026-12-12T10:30:00Z', now)).toBe(true);
  });
});

describe('utcDate', () => {
  it('is the UTC date of an instant', () => {
    expect(utcDate(Date.parse('2026-12-12T23:59:59Z'))).toBe('2026-12-12');
    expect(utcDate(Date.parse('2026-12-13T00:00:00+08:00'))).toBe('2026-12-12');
  });

  it('refuses something that is not an instant', () => {
    expect(() => utcDate(NaN)).toThrow(TypeError);
    expect(() => utcDate('2026-12-12')).toThrow(TypeError);
  });
});

describe('feedEvents', () => {
  const trip = sampleTrip();
  const today = String(trip.start_date).slice(0, 10);
  const appUrl = 'https://example.test/app/';

  it('gives the events of every trip the calendar should hold, and none of the others', () => {
    const second = sampleTrip({ id: '99999999-2222-4333-8444-555555555555' });
    const failed = sampleTrip({ id: '88888888-2222-4333-8444-555555555555', status: 'failed' });
    const one = feedEvents([trip], { today, appUrl, refs: false });
    const all = feedEvents([failed, second, trip], { today, appUrl, refs: false });
    expect(one.length).toBeGreaterThan(0);
    expect(all).toHaveLength(one.length * 2);
    expect(all.slice(0, one.length)).toEqual(one);
    expect(all.some((event) => event.uid.includes('88888888'))).toBe(false);
  });

  it('leaves out a trip that ended before yesterday', () => {
    expect(feedEvents([trip], { today: '2999-01-01', appUrl, refs: false })).toEqual([]);
  });

  it('writes booking references only when refs is true', () => {
    const text = (refs) => calendarIcs(feedEvents([trip], { today, appUrl, refs }));
    const shown = text(true);
    const hidden = text(false);
    expect(REFS.some((ref) => shown.includes(ref))).toBe(true);
    for (const ref of REFS) expect(hidden).not.toContain(ref);
    for (const ref of REFS) expect(text('yes')).not.toContain(ref);
  });

  it('links each event back to the app, and makes a calendar a strict reader accepts', () => {
    const events = feedEvents([trip], { today, appUrl, refs: false });
    expect(events.every((event) => event.url.startsWith(`${appUrl}#/trip/`))).toBe(true);
    expect(() => parseIcs(calendarIcs(events, { name: 'Trippy' }))).not.toThrow();
  });

  it('gives no events for no trips or for something that is not a list', () => {
    expect(feedEvents([], { today, appUrl, refs: false })).toEqual([]);
    expect(feedEvents(null, { today, appUrl, refs: false })).toEqual([]);
  });

  it('does not change the rows it is given', () => {
    const rows = [sampleTrip()];
    const before = JSON.stringify(rows);
    feedEvents(rows, { today, appUrl, refs: true });
    expect(JSON.stringify(rows)).toBe(before);
  });
});
