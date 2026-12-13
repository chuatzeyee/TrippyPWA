import { describe, it, expect } from 'vitest';
import { parseLink, feedUrl, TOKEN_PATTERN, TRIP_ID_PATTERN } from './link.js';
import { TOKEN_PATTERN as SERVER_PATTERN } from '../../supabase/functions/trip-calendar/feed.mjs';
import { feedRequest, glassesQuery, TRIP_ID_PATTERN as SERVER_TRIP_PATTERN } from '../../supabase/functions/trip-calendar/glasses.mjs';
import { feedUrls } from '../../js/data/calendar-repository.js';
import { ORIGIN, TOKEN } from './test-kit.js';

const PATH = `${ORIGIN}/functions/v1/trip-calendar/${TOKEN}`;

describe('parseLink', () => {
  it('takes the https link, the webcal link, the glasses address and the bare code', () => {
    for (const pasted of [`${PATH}.ics`, `webcal://project.example/functions/v1/trip-calendar/${TOKEN}.ics`, `${PATH}.json`, TOKEN, `  ${PATH}.ics\n`]) {
      expect(parseLink(pasted, ORIGIN)).toEqual({ ok: true, token: TOKEN });
    }
  });

  it('takes the links Settings hands out', () => {
    const urls = feedUrls(TOKEN, ORIGIN);
    expect(parseLink(urls.https, ORIGIN)).toEqual({ ok: true, token: TOKEN });
    expect(parseLink(urls.webcal, ORIGIN)).toEqual({ ok: true, token: TOKEN });
  });

  it('refuses a link on any other host, so nothing is ever read from elsewhere', () => {
    for (const pasted of [`https://evil.example/functions/v1/trip-calendar/${TOKEN}.ics`, `https://project.example.evil.example/functions/v1/trip-calendar/${TOKEN}.ics`,
      `http://project.example/functions/v1/trip-calendar/${TOKEN}.ics`, `https://user@evil.example/${TOKEN}.ics`]) {
      expect(parseLink(pasted, ORIGIN)).toEqual({ ok: false, reason: 'host' });
    }
    expect(parseLink(`${PATH}.ics`, '')).toEqual({ ok: false, reason: 'host' });
  });

  it('refuses what is not a calendar link', () => {
    expect(parseLink('', ORIGIN)).toEqual({ ok: false, reason: 'empty' });
    expect(parseLink(null, ORIGIN)).toEqual({ ok: false, reason: 'empty' });
    for (const pasted of ['hello', TOKEN.slice(1), TOKEN.toUpperCase(), `${TOKEN}0`, `${PATH}.txt`, `${PATH}.ics?x=1`, `${PATH}.ics#a`,
      `${ORIGIN}/functions/v1/other/${TOKEN}.ics`, `${ORIGIN}/functions/v1/trip-calendar/${TOKEN}.ics/more`]) {
      expect(parseLink(pasted, ORIGIN).ok).toBe(false);
    }
  });
});

describe('feedUrl', () => {
  it('builds the one address the plugin reads, which the function reads as the glasses kind', () => {
    const url = feedUrl(TOKEN, ORIGIN);
    expect(url).toBe(`${PATH}.json?v=2`);
    expect(feedRequest(url)).toEqual({ kind: 'json', token: TOKEN });
    expect(glassesQuery(url)).toEqual({ version: 2, tripId: '' });
  });

  it('asks for one trip by its id, and leaves a malformed id out', () => {
    const id = 'abcdef01-1111-4111-8111-111111111111';
    const url = feedUrl(TOKEN, ORIGIN, id);
    expect(url).toBe(`${PATH}.json?v=2&trip=${id}`);
    expect(feedRequest(url)).toEqual({ kind: 'json', token: TOKEN });
    expect(glassesQuery(url)).toEqual({ version: 2, tripId: id });
    for (const bad of ['trip-1', id.toUpperCase(), `${id}&x=1`, `${id}0`, null, 7, '']) expect(feedUrl(TOKEN, ORIGIN, bad)).toBe(`${PATH}.json?v=2`);
  });

  it('gives nothing for a malformed code or a missing origin', () => {
    expect(feedUrl('nope', ORIGIN)).toBe('');
    expect(feedUrl(TOKEN, '')).toBe('');
  });

  it('holds the same code pattern as the function', () => {
    expect(TOKEN_PATTERN.source).toBe(SERVER_PATTERN.source);
    expect(TOKEN_PATTERN.flags).toBe(SERVER_PATTERN.flags);
    expect(TRIP_ID_PATTERN.source).toBe(SERVER_TRIP_PATTERN.source);
    expect(TRIP_ID_PATTERN.flags).toBe(SERVER_TRIP_PATTERN.flags);
  });
});
