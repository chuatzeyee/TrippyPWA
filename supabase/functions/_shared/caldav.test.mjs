import { describe, it, expect } from 'vitest';
import {
  CALDAV_ROOT, allowedHost, basicAuth, calendarHomeUrl, calendarRequest, deleteRequest, eventUrl, homeSetRequest, mkcalendarRequest,
  principalRequest, principalUrl, putRequest, resolveHref, retryAfterSeconds, withSlash, xmlEscape,
} from './caldav.mjs';

const AUTH = basicAuth('jo@example.com', 'abcd-efgh-ijkl-mnop');
const HOME = 'https://p42-caldav.icloud.com/1234567/calendars/';
const CAL = `${HOME}0A1B2C3D-0000-4000-8000-ABCDEFABCDEF/`;

// Shaped like the answers iCloud and other CalDAV servers give; every value is invented.
const PRINCIPAL_LOWER = `<?xml version="1.0" encoding="UTF-8"?>
<multistatus xmlns="DAV:">
  <response>
    <href>/</href>
    <propstat>
      <prop>
        <current-user-principal>
          <href>/1234567/principal/</href>
        </current-user-principal>
      </prop>
      <status>HTTP/1.1 200 OK</status>
    </propstat>
  </response>
</multistatus>`;

const PRINCIPAL_D = `<?xml version='1.0' encoding='UTF-8'?><d:multistatus xmlns:d="DAV:"><d:response><d:href>/</d:href><d:propstat><d:prop><d:current-user-principal><d:href>/1234567/principal/</d:href></d:current-user-principal></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response></d:multistatus>`;

const PRINCIPAL_UPPER = `<D:multistatus xmlns:D="DAV:">
  <D:response>
    <D:href>/</D:href>
    <D:propstat>
      <D:prop><D:current-user-principal>
        <D:href>https://caldav.icloud.com/1234567/principal/</D:href>
      </D:current-user-principal></D:prop>
      <D:status>HTTP/1.1 200 OK</D:status>
    </D:propstat>
  </D:response>
</D:multistatus>`;

const PRINCIPAL_MISSING = `<multistatus xmlns="DAV:"><response><href>/</href><propstat><prop><current-user-principal/></prop><status>HTTP/1.1 404 Not Found</status></propstat></response></multistatus>`;

const homeSet = (href, p = '', c = '') => `<?xml version="1.0" encoding="UTF-8"?>
<${p}multistatus xmlns${p ? `:${p.slice(0, -1)}` : ''}="DAV:" xmlns${c ? `:${c.slice(0, -1)}` : ':cal'}="urn:ietf:params:xml:ns:caldav">
  <${p}response>
    <${p}href>/1234567/principal/</${p}href>
    <${p}propstat>
      <${p}prop>
        <${c || 'cal:'}calendar-home-set>
          <${p}href>${href}</${p}href>
        </${c || 'cal:'}calendar-home-set>
      </${p}prop>
      <${p}status>HTTP/1.1 200 OK</${p}status>
    </${p}propstat>
  </${p}response>
</${p}multistatus>`;

describe('allowedHost', () => {
  it('accepts iCloud CalDAV hosts over https only', () => {
    expect(allowedHost('https://caldav.icloud.com/')).toBe(true);
    expect(allowedHost('https://p42-caldav.icloud.com/1/calendars/')).toBe(true);
    expect(allowedHost('https://p07-caldav.icloud.com:443/1/')).toBe(true);
    expect(allowedHost('https://CALDAV.ICLOUD.COM/')).toBe(true);
  });

  it('refuses every other host, scheme, port and shape', () => {
    const refused = [
      'http://caldav.icloud.com/', 'https://caldav.icloud.com.evil.example/', 'https://evil.example/caldav.icloud.com',
      'https://xcaldav.icloud.com/', 'https://p-caldav.icloud.com/', 'https://p42-caldav.icloud.com.evil.example/',
      'https://www.icloud.com/', 'https://caldav.icloud.com:8443/', 'https://user:pw@caldav.icloud.com/',
      'https://caldav.icloud.com@evil.example/', 'https://p42x-caldav.icloud.com/', 'ftp://caldav.icloud.com/',
      '//caldav.icloud.com/', '/1234/principal/', '', 'not a url', null, undefined, 42, {},
    ];
    for (const url of refused) expect(allowedHost(url), String(url)).toBe(false);
  });
});

describe('basicAuth', () => {
  it('encodes the pair as Basic, UTF-8 safe', () => {
    expect(basicAuth('jo@example.com', 'abcd-efgh-ijkl-mnop')).toBe(`Basic ${Buffer.from('jo@example.com:abcd-efgh-ijkl-mnop').toString('base64')}`);
    expect(basicAuth('jö@example.com', 'x')).toBe(`Basic ${Buffer.from('jö@example.com:x', 'utf8').toString('base64')}`);
  });
});

describe('xmlEscape', () => {
  it('escapes the five characters and drops control characters', () => {
    expect(xmlEscape(`<a href="x">Tom & 'Jo'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;Tom &amp; &apos;Jo&apos;&lt;/a&gt;');
    expect(xmlEscape('a\u0000b\u0008c')).toBe('abc');
    expect(xmlEscape(null)).toBe('');
  });
});

describe('request builders', () => {
  it('asks the root for the principal at depth 0', () => {
    const req = principalRequest({ auth: AUTH });
    expect(req.method).toBe('PROPFIND');
    expect(req.url).toBe(CALDAV_ROOT);
    expect(req.headers).toMatchObject({ Authorization: AUTH, Depth: '0', 'Content-Type': 'application/xml; charset=utf-8' });
    expect(req.body).toContain('current-user-principal');
  });

  it('asks the principal for the calendar home at depth 0', () => {
    const req = homeSetRequest({ auth: AUTH, url: 'https://caldav.icloud.com/1234567/principal/' });
    expect(req.method).toBe('PROPFIND');
    expect(req.url).toBe('https://caldav.icloud.com/1234567/principal/');
    expect(req.headers.Depth).toBe('0');
    expect(req.body).toContain('calendar-home-set');
    expect(req.body).toContain('urn:ietf:params:xml:ns:caldav');
  });

  it('asks one calendar whether it is still there, at depth 0, on an allowed host only', () => {
    const req = calendarRequest({ auth: AUTH, url: CAL });
    expect(req.method).toBe('PROPFIND');
    expect(req.url).toBe(CAL);
    expect(req.headers).toEqual({ Authorization: AUTH, Depth: '0', 'Content-Type': 'application/xml; charset=utf-8' });
    expect(req.body).toContain('<D:resourcetype/>');
    expect(() => calendarRequest({ auth: AUTH, url: 'https://evil.icloud.com/1/calendars/X/' })).toThrow('caldav_host');
    expect(() => calendarRequest({ auth: '', url: CAL })).toThrow('caldav_auth');
  });

  it('makes a calendar named Trippy, in orange, for events only, under an upper-case id', () => {
    const req = mkcalendarRequest({ auth: AUTH, homeUrl: HOME, id: '0a1b2c3d-0000-4000-8000-abcdefabcdef' });
    expect(req.method).toBe('MKCALENDAR');
    expect(req.url).toBe(CAL);
    expect(req.body).toContain('<D:displayname>Trippy</D:displayname>');
    expect(req.body).toContain('xmlns:A="http://apple.com/ns/ical/"');
    expect(req.body).toContain('<A:calendar-color>#EA580CFF</A:calendar-color>');
    expect(req.body).toContain('<C:comp name="VEVENT"/>');
    expect(req.body).not.toContain('VTODO');
  });

  it('escapes a calendar name and refuses an id that is not a UUID', () => {
    const req = mkcalendarRequest({ auth: AUTH, homeUrl: HOME, id: '0a1b2c3d-0000-4000-8000-abcdefabcdef', name: 'A <b> & c' });
    expect(req.body).toContain('<D:displayname>A &lt;b&gt; &amp; c</D:displayname>');
    expect(() => mkcalendarRequest({ auth: AUTH, homeUrl: HOME, id: '../other' })).toThrow('caldav_id');
  });

  it('puts one event with no conditions', () => {
    const req = putRequest({ auth: AUTH, calendarUrl: CAL, uid: 'stop-abc', ics: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n' });
    expect(req).toEqual({
      method: 'PUT', url: `${CAL}stop-abc.ics`,
      headers: { Authorization: AUTH, 'Content-Type': 'text/calendar; charset=utf-8' },
      body: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n',
    });
    expect(Object.keys(req.headers).map((h) => h.toLowerCase())).not.toContain('if-match');
    expect(Object.keys(req.headers).map((h) => h.toLowerCase())).not.toContain('if-none-match');
  });

  it('deletes an event or a calendar', () => {
    expect(deleteRequest({ auth: AUTH, url: eventUrl(CAL, 'stop-abc') })).toEqual({ method: 'DELETE', url: `${CAL}stop-abc.ics`, headers: { Authorization: AUTH }, body: null });
    expect(deleteRequest({ auth: AUTH, url: CAL }).url).toBe(CAL);
  });

  it('keeps a uid inside the calendar whatever it holds', () => {
    expect(eventUrl(CAL, 'a/b')).toBe(`${CAL}a%2Fb.ics`);
    expect(eventUrl(CAL, '../x')).toBe(`${CAL}..%2Fx.ics`);
    expect(eventUrl(CAL, 'a?b#c d')).toBe(`${CAL}a%3Fb%23c%20d.ics`);
    expect(() => eventUrl(CAL, '')).toThrow('caldav_uid');
    expect(() => eventUrl(CAL, '..')).toThrow('caldav_uid');
  });

  it('never builds a request that would carry the password to another host', () => {
    const elsewhere = 'https://evil.example/1234567/calendars/';
    expect(() => principalRequest({ auth: AUTH, url: 'http://caldav.icloud.com/' })).toThrow('caldav_host');
    expect(() => homeSetRequest({ auth: AUTH, url: elsewhere })).toThrow('caldav_host');
    expect(() => mkcalendarRequest({ auth: AUTH, homeUrl: elsewhere, id: '0a1b2c3d-0000-4000-8000-abcdefabcdef' })).toThrow('caldav_host');
    expect(() => putRequest({ auth: AUTH, calendarUrl: elsewhere, uid: 'a', ics: 'x' })).toThrow('caldav_host');
    expect(() => deleteRequest({ auth: AUTH, url: elsewhere })).toThrow('caldav_host');
    expect(() => deleteRequest({ auth: AUTH, url: null })).toThrow('caldav_host');
  });

  it('refuses to build a request with no credentials', () => {
    expect(() => principalRequest({ auth: '' })).toThrow('caldav_auth');
    expect(() => putRequest({ auth: 'Bearer x', calendarUrl: CAL, uid: 'a', ics: 'x' })).toThrow('caldav_auth');
  });
});

describe('resolveHref', () => {
  const base = 'https://caldav.icloud.com/';
  it('resolves root-relative, relative and absolute hrefs against the request', () => {
    expect(resolveHref('/1234567/principal/', base)).toBe('https://caldav.icloud.com/1234567/principal/');
    expect(resolveHref('https://p42-caldav.icloud.com:443/1234567/calendars/', base)).toBe(HOME);
    expect(resolveHref('  /1234567/principal/\n', base)).toBe('https://caldav.icloud.com/1234567/principal/');
    expect(resolveHref('calendars/', 'https://p42-caldav.icloud.com/1234567/principal/')).toBe('https://p42-caldav.icloud.com/1234567/principal/calendars/');
  });

  it('refuses a host that is not Apple, and anything that is not a link', () => {
    expect(resolveHref('https://evil.example/1234567/calendars/', base)).toBe('');
    expect(resolveHref('//evil.example/1234567/', base)).toBe('');
    expect(resolveHref('http://caldav.icloud.com/1234567/', base)).toBe('');
    expect(resolveHref('https://caldav.icloud.com@evil.example/', base)).toBe('');
    expect(resolveHref('javascript:alert(1)', base)).toBe('');
    expect(resolveHref('', base)).toBe('');
    expect(resolveHref(null, base)).toBe('');
    expect(resolveHref('/1234567/', 'https://evil.example/')).toBe('');
  });
});

describe('principalUrl', () => {
  const at = CALDAV_ROOT;
  it('reads the principal whatever the namespace prefix', () => {
    expect(principalUrl(PRINCIPAL_LOWER, at)).toBe('https://caldav.icloud.com/1234567/principal/');
    expect(principalUrl(PRINCIPAL_D, at)).toBe('https://caldav.icloud.com/1234567/principal/');
    expect(principalUrl(PRINCIPAL_UPPER, at)).toBe('https://caldav.icloud.com/1234567/principal/');
  });

  it('takes the href inside the property, not the href of the response', () => {
    const xml = PRINCIPAL_D.replace('<d:href>/</d:href>', '<d:href>/other/</d:href>');
    expect(principalUrl(xml, at)).toBe('https://caldav.icloud.com/1234567/principal/');
  });

  it('gives nothing for an empty property, an error page or no text', () => {
    expect(principalUrl(PRINCIPAL_MISSING, at)).toBe('');
    expect(principalUrl('<html><body>Unauthorized</body></html>', at)).toBe('');
    expect(principalUrl('', at)).toBe('');
    expect(principalUrl(null, at)).toBe('');
    expect(principalUrl('<d:current-user-principal><d:unauthenticated/></d:current-user-principal>', at)).toBe('');
  });

  it('refuses a principal on a host that is not Apple', () => {
    const xml = PRINCIPAL_D.replace('/1234567/principal/', 'https://evil.example/1234567/principal/');
    expect(principalUrl(xml, at)).toBe('');
  });

  it('reads entities, CDATA and attributes, and skips comments', () => {
    expect(principalUrl('<x:current-user-principal xmlns:x="DAV:"><x:href>/1/a&amp;b/</x:href></x:current-user-principal>', at)).toBe('https://caldav.icloud.com/1/a&b/');
    expect(principalUrl('<current-user-principal><href><![CDATA[/1/principal/]]></href></current-user-principal>', at)).toBe('https://caldav.icloud.com/1/principal/');
    expect(principalUrl('<!-- <current-user-principal><href>/9/</href></current-user-principal> --><current-user-principal><href>/1/</href></current-user-principal>', at)).toBe('https://caldav.icloud.com/1/');
  });
});

describe('calendarHomeUrl', () => {
  const at = 'https://caldav.icloud.com/1234567/principal/';
  it('reads a home on another pNN host, absolute with a port', () => {
    expect(calendarHomeUrl(homeSet('https://p42-caldav.icloud.com:443/1234567/calendars/'), at)).toBe(HOME);
    expect(calendarHomeUrl(homeSet('https://p42-caldav.icloud.com:443/1234567/calendars/', 'd:', 'c:'), at)).toBe(HOME);
    expect(calendarHomeUrl(homeSet('https://p42-caldav.icloud.com/1234567/calendars/', 'D:', 'C:'), at)).toBe(HOME);
  });

  it('reads a root-relative home against the request, and ends it with a slash', () => {
    expect(calendarHomeUrl(homeSet('/1234567/calendars'), at)).toBe('https://caldav.icloud.com/1234567/calendars/');
  });

  it('refuses a home on a host that is not Apple', () => {
    expect(calendarHomeUrl(homeSet('https://evil.example/1234567/calendars/'), at)).toBe('');
    expect(calendarHomeUrl(homeSet('https://p42-caldav.icloud.com.evil.example/1234567/calendars/', 'd:', 'c:'), at)).toBe('');
    expect(calendarHomeUrl(homeSet('http://p42-caldav.icloud.com/1234567/calendars/'), at)).toBe('');
  });

  it('gives nothing for the body of a 401', () => {
    expect(calendarHomeUrl('<html><head><title>401 Unauthorized</title></head></html>', at)).toBe('');
    expect(calendarHomeUrl('', at)).toBe('');
  });

  it('is not fooled by a very long hostile text', () => {
    const big = `${'<a>'.repeat(50_000)}<calendar-home-set>${'<href>'.repeat(10_000)}`;
    const started = Date.now();
    expect(calendarHomeUrl(big, at)).toBe('');
    expect(Date.now() - started).toBeLessThan(2000);
  });
});

describe('withSlash', () => {
  it('ends a link with one slash', () => {
    expect(withSlash('https://caldav.icloud.com/a')).toBe('https://caldav.icloud.com/a/');
    expect(withSlash('https://caldav.icloud.com/a/')).toBe('https://caldav.icloud.com/a/');
  });
});

describe('retryAfterSeconds', () => {
  const now = Date.parse('2026-12-12T10:00:00Z');
  it('reads seconds, clamped to between one minute and two hours', () => {
    expect(retryAfterSeconds('120', now)).toBe(120);
    expect(retryAfterSeconds(' 600 ', now)).toBe(600);
    expect(retryAfterSeconds('5', now)).toBe(60);
    expect(retryAfterSeconds('0', now)).toBe(60);
    expect(retryAfterSeconds('99999', now)).toBe(7200);
  });

  it('reads a date', () => {
    expect(retryAfterSeconds('Sat, 12 Dec 2026 10:10:00 GMT', now)).toBe(600);
    expect(retryAfterSeconds('Sat, 12 Dec 2026 09:00:00 GMT', now)).toBe(60);
    expect(retryAfterSeconds('Sun, 13 Dec 2026 10:00:00 GMT', now)).toBe(7200);
  });

  it('waits half an hour when the header is missing or unreadable', () => {
    for (const value of [null, undefined, '', 'soon', '-5', '1.5e3x', {}]) expect(retryAfterSeconds(value, now), String(value)).toBe(1800);
  });
});
