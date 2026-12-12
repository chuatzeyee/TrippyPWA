import { describe, it, expect } from 'vitest';
import { tripEvents, eventLines, calendarIcs, eventIcs, eventHash } from './trip-calendar.mjs';
import { foldLine } from './trip-calendar-ics.mjs';
import { sampleTrip, BANNED, octets, physicalLines, unfold, unescapeText, parseIcs } from './trip-calendar.test-kit.mjs';

const STAMP = Date.parse('2026-12-01T08:30:00Z');
const event = (over = {}) => ({
  uid: 'stop-abc', kind: 'stop', allDay: false, start: Date.UTC(2027, 0, 13, 6, 0), end: Date.UTC(2027, 0, 13, 6, 40), summary: 'Airport train',
  location: '', description: '', geo: null, url: '', alarmMinutes: null, stamp: STAMP, ...over,
});
const prop = (lines, name) => lines.find((line) => line.startsWith(`${name}:`) || line.startsWith(`${name};`));

describe('eventLines', () => {
  it('writes a zoned event in UTC with no zone name, and only the facts it has', () => {
    expect(eventLines(event())).toEqual([
      'BEGIN:VEVENT', 'UID:stop-abc@trippy.app', 'DTSTAMP:20261201T083000Z', 'LAST-MODIFIED:20261201T083000Z',
      'DTSTART:20270113T060000Z', 'DTEND:20270113T064000Z', 'SUMMARY:Airport train', 'END:VEVENT',
    ]);
  });
  it('writes every optional fact, and an alarm that repeats the summary', () => {
    const lines = eventLines(event({ location: 'Platform 1, North Station', description: 'Seats: 3A; 3B\nNotes: back\\slash', geo: { lat: 43.0621, lng: 141.3544 }, url: 'https://example.test/#/trip/t1', alarmMinutes: 30 }), { domain: 'cal.example' });
    expect(lines).toEqual([
      'BEGIN:VEVENT', 'UID:stop-abc@cal.example', 'DTSTAMP:20261201T083000Z', 'LAST-MODIFIED:20261201T083000Z',
      'DTSTART:20270113T060000Z', 'DTEND:20270113T064000Z', 'SUMMARY:Airport train', 'LOCATION:Platform 1\\, North Station',
      'DESCRIPTION:Seats: 3A\\; 3B\\nNotes: back\\\\slash', 'GEO:43.0621;141.3544', 'URL:https://example.test/#/trip/t1',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Airport train', 'TRIGGER:-PT30M', 'END:VALARM', 'END:VEVENT',
    ]);
  });
  it('writes a point in time with a start only, and a floating time with no suffix', () => {
    const point = eventLines(event({ end: null }));
    expect(prop(point, 'DTSTART')).toBe('DTSTART:20270113T060000Z');
    expect(prop(point, 'DTEND')).toBeUndefined();
    const floating = eventLines(event({ start: '2027-01-13T06:10', end: '2027-01-13T14:05' }));
    expect(prop(floating, 'DTSTART')).toBe('DTSTART:20270113T061000');
    expect(prop(floating, 'DTEND')).toBe('DTEND:20270113T140500');
    expect(floating.join('\n')).not.toMatch(/TZID|VTIMEZONE/);
  });
  it('writes an all-day event as dates with an exclusive end, marked transparent', () => {
    const day = eventLines(event({ allDay: true, start: '2027-01-31', end: '2027-02-01' }));
    expect(prop(day, 'DTSTART')).toBe('DTSTART;VALUE=DATE:20270131');
    expect(prop(day, 'DTEND')).toBe('DTEND;VALUE=DATE:20270201');
    expect(day).toContain('TRANSP:TRANSPARENT');
    expect(prop(eventLines(event({ allDay: true, start: '2027-12-31', end: null })), 'DTEND')).toBe('DTEND;VALUE=DATE:20280101');
    expect(eventLines(event())).not.toContain('TRANSP:TRANSPARENT');
  });
  it('takes its stamp from the event or the option, never from a clock', () => {
    expect(prop(eventLines(event({ stamp: 0 })), 'DTSTAMP')).toBe('DTSTAMP:19700101T000000Z');
    expect(prop(eventLines(event({ stamp: undefined })), 'DTSTAMP')).toBe('DTSTAMP:19700101T000000Z');
    const lines = eventLines(event(), { stamp: Date.UTC(2027, 1, 3, 4, 5, 6) });
    expect(prop(lines, 'DTSTAMP')).toBe('DTSTAMP:20270203T040506Z');
    expect(prop(lines, 'LAST-MODIFIED')).toBe('LAST-MODIFIED:20270203T040506Z');
  });
  it('escapes text, turns every newline form into \\n and strips other control characters', () => {
    const lines = eventLines(event({ summary: 'a,b;c\\d', description: 'one\r\ntwo\rthree\nfour\u0000\u0007\u001b\u007f\tend' }));
    expect(prop(lines, 'SUMMARY')).toBe('SUMMARY:a\\,b\\;c\\\\d');
    expect(prop(lines, 'DESCRIPTION')).toBe('DESCRIPTION:one\\ntwo\\nthree\\nfour end');
  });
  it('leaves out an empty summary, a pin out of range and a link with spaces, control characters or anything outside ASCII', () => {
    const lines = eventLines(event({ summary: '', geo: { lat: 91, lng: 0 }, url: 'https://example.test/a b\r\nX-EVIL:1', alarmMinutes: 15 }));
    expect(prop(lines, 'SUMMARY')).toBeUndefined();
    expect(prop(lines, 'GEO')).toBeUndefined();
    expect(prop(lines, 'URL')).toBeUndefined();
    expect(lines.filter((line) => line.startsWith('X-EVIL'))).toEqual([]);
    expect(lines).toContain('DESCRIPTION:Reminder');
    expect(prop(eventLines(event({ url: 'https://example.test/caf\u00e9' })), 'URL')).toBeUndefined();
    expect(prop(eventLines(event({ url: 'https://example.test/a,b;c' })), 'URL')).toBe('URL:https://example.test/a,b;c');
  });
  it('refuses an event with no uid or no real start: no lines, no calendar, no place in the feed', () => {
    const broken = [event({ uid: '' }), event({ uid: ' \n' }), event({ uid: undefined }), event({ start: 'nope' }), event({ start: NaN }), event({ start: null }),
      event({ start: '2027-01-01T25:99' }), event({ start: '2027-02-30T10:00' }), event({ allDay: true, start: 'nope' }), event({ allDay: true, start: '2027-02-30' }),
      event({ start: 8.64e15 }), null, undefined];
    for (const bad of broken) {
      expect(eventLines(bad)).toEqual([]);
      expect(eventIcs(bad)).toBe('');
    }
    const feed = calendarIcs([event(), ...broken, event({ uid: 'stop-two' })]);
    expect(parseIcs(feed)[0].children.map((c) => c.props.UID)).toEqual(['stop-abc@trippy.app', 'stop-two@trippy.app']);
  });
  it('writes an end only when it is after the start and the same kind of time', () => {
    const end = (over) => prop(eventLines(event(over)), 'DTEND');
    expect(end({ end: Date.UTC(2027, 0, 13, 5, 59) })).toBeUndefined();
    expect(end({ end: Date.UTC(2027, 0, 13, 6, 0) })).toBeUndefined();
    expect(end({ end: '2027-01-13T07:00' })).toBeUndefined();
    expect(end({ start: '2027-01-13T06:00', end: '2027-01-13T05:00' })).toBeUndefined();
    expect(end({ start: '2027-01-13T06:00', end: '2027-01-13T24:00' })).toBeUndefined();
    expect(end({ start: '2027-01-13T06:00', end: Date.UTC(2027, 0, 14) })).toBeUndefined();
    expect(end({ start: '2027-01-13T06:00', end: '2027-01-13T06:01' })).toBe('DTEND:20270113T060100');
  });
  it('writes a stamp outside the four-digit years as the epoch', () => {
    for (const stamp of [8.64e15, -8.64e15, Date.UTC(10000, 0, 1), -62135596800001, Infinity, '5']) expect(prop(eventLines(event({ stamp })), 'DTSTAMP')).toBe('DTSTAMP:19700101T000000Z');
    expect(prop(eventLines(event({ stamp: -62135596800000 })), 'DTSTAMP')).toBe('DTSTAMP:00010101T000000Z');
    expect(prop(eventLines(event({ stamp: Date.UTC(9999, 11, 31, 23, 59, 59) })), 'LAST-MODIFIED')).toBe('LAST-MODIFIED:99991231T235959Z');
  });
  it('strips C1 control characters and turns the other Unicode line breaks into a space', () => {
    const lines = eventLines(event({ summary: 'Nel\u0085here\u2028and\u2029there\u0080\u009f.', location: 'a\u0085b', description: 'one\u2028two\nthree' }));
    expect(prop(lines, 'SUMMARY')).toBe('SUMMARY:Nel here and there.');
    expect(prop(lines, 'LOCATION')).toBe('LOCATION:a b');
    expect(prop(lines, 'DESCRIPTION')).toBe('DESCRIPTION:one two\\nthree');
    expect(eventIcs(event({ summary: 'x\u0085y\u2028z', uid: 'a\u0085b\u2028c' }))).not.toMatch(/[\u0080-\u009f\u2028\u2029]/);
  });
  it('writes no alarm for minutes that are negative or not whole, and a pin to six places', () => {
    for (const alarmMinutes of [-30, 1.5, '30', NaN]) expect(eventLines(event({ alarmMinutes }))).not.toContain('BEGIN:VALARM');
    expect(eventLines(event({ alarmMinutes: 0 }))).toContain('TRIGGER:-PT0M');
    expect(prop(eventLines(event({ geo: { lat: 43.06212345678, lng: -141.35449999999 } })), 'GEO')).toBe('GEO:43.062123;-141.3545');
    expect(prop(eventLines(event({ geo: { lat: '43', lng: 141 } })), 'GEO')).toBeUndefined();
  });
  it('takes null for its options', () => {
    expect(eventLines(event(), null)).toEqual(eventLines(event()));
    expect(eventIcs(event(), null)).toBe(eventIcs(event()));
    expect(calendarIcs([event()], null)).toBe(calendarIcs([event()]));
    expect(eventHash(event(), null)).toBe(eventHash(event()));
  });
});

describe('folding', () => {
  const tricky = 'Caf\u00e9 \u5317\u6d77\u9053\u306e\u96ea\u307e\u3064\u308a, \u6771\u4eac; back\\slash \ud83c\udf63\ud83c\udf5c\ud83d\ude85 '.repeat(6) + 'line one\nline two';
  it('keeps every physical line within 75 octets and never cuts a character', () => {
    for (let pad = 0; pad < 8; pad += 1) {
      const line = `SUMMARY:${'x'.repeat(pad)}${'\u96ea\ud83c\udf63\u00e9a'.repeat(40)}`;
      const parts = foldLine(line);
      for (const part of parts) expect(octets(part)).toBeLessThanOrEqual(75);
      expect(parts.slice(1).every((part) => part.startsWith(' '))).toBe(true);
      expect(parts.map((part, i) => (i ? part.slice(1) : part)).join('')).toBe(line);
      // A cut inside a character would leave a lone surrogate or a replacement character behind.
      for (const part of parts) expect(Buffer.from(part, 'utf8').toString('utf8')).toBe(part);
    }
    expect(foldLine('SHORT:1')).toEqual(['SHORT:1']);
    expect(foldLine(`A:${'b'.repeat(73)}`)).toHaveLength(1);
    expect(foldLine(`A:${'b'.repeat(74)}`)).toEqual([`A:${'b'.repeat(73)}`, ' b']);
  });
  it('unfolds back to the content lines, and the text back to what went in', () => {
    const e = event({ summary: tricky.replace(/\n/g, ' '), location: tricky.replace(/\n/g, ' '), description: tricky, alarmMinutes: 30 });
    const ics = eventIcs(e);
    for (const line of physicalLines(ics)) expect(octets(line)).toBeLessThanOrEqual(75);
    expect(physicalLines(ics).length).toBeGreaterThan(unfold(ics).length);
    expect(unfold(ics).slice(4, -1)).toEqual(eventLines(e));
    const [calendar] = parseIcs(ics);
    const [vevent] = calendar.children;
    expect(unescapeText(vevent.props.DESCRIPTION)).toBe(tricky);
    expect(unescapeText(vevent.props.SUMMARY)).toBe(e.summary);
    expect(unescapeText(vevent.props.LOCATION)).toBe(e.location);
    expect(unescapeText(vevent.children[0].props.DESCRIPTION)).toBe(e.summary);
  });
});

describe('calendarIcs and eventIcs', () => {
  const events = tripEvents(sampleTrip(), { appUrl: 'https://example.test/', refs: true });
  const feed = calendarIcs(events);
  it('writes the feed header, every event and nothing that names a method or a zone', () => {
    expect(unfold(feed).slice(0, 8)).toEqual([
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Trippy//Trip calendar//EN', 'CALSCALE:GREGORIAN', 'NAME:Trippy', 'X-WR-CALNAME:Trippy',
      'REFRESH-INTERVAL;VALUE=DURATION:PT60M', 'X-PUBLISHED-TTL:PT60M',
    ]);
    expect(feed.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(feed).not.toMatch(/METHOD|TZID|VTIMEZONE/);
    expect(feed).not.toMatch(BANNED);
    expect(feed.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  });
  it('takes a name, a refresh time and a domain', () => {
    const named = unfold(calendarIcs(events.slice(0, 1), { name: 'Trips; mine, all', refreshMinutes: 15, domain: 'cal.example' }));
    expect(named).toContain('NAME:Trips\\; mine\\, all');
    expect(named).toContain('X-WR-CALNAME:Trips\\; mine\\, all');
    expect(named).toContain('REFRESH-INTERVAL;VALUE=DURATION:PT15M');
    expect(named).toContain('X-PUBLISHED-TTL:PT15M');
    expect(named).toContain(`UID:${events[0].uid}@cal.example`);
    expect(unfold(calendarIcs(events.slice(0, 1), { refreshMinutes: 'soon' }))).toContain('X-PUBLISHED-TTL:PT60M');
  });
  it('names a zone for the calendar only when given one that Intl accepts', () => {
    const header = (options) => unfold(calendarIcs(events.slice(0, 1), options)).slice(0, 9);
    expect(header({ zone: 'Asia/Tokyo' })[8]).toBe('X-WR-TIMEZONE:Asia/Tokyo');
    for (const zone of [undefined, '', null, 'Mars/Phobos', 'Asia/Tokyo\r\nX-EVIL:1']) expect(header({ zone }).join('\n')).not.toMatch(/X-WR-TIMEZONE|X-EVIL/);
    expect(() => parseIcs(calendarIcs(events, { zone: 'Asia/Tokyo' }))).not.toThrow();
  });
  it('parses back with the strict reader: nesting, required properties and one event per uid', () => {
    const [calendar] = parseIcs(feed);
    const vevents = calendar.children;
    expect(vevents.every((c) => c.name === 'VEVENT')).toBe(true);
    expect(vevents.map((c) => c.props.UID)).toEqual(events.map((e) => `${e.uid}@trippy.app`));
    expect(vevents.every((c) => c.props.DTSTAMP === '20261201T083000Z' && c.props['LAST-MODIFIED'] === '20261201T083000Z')).toBe(true);
    vevents.forEach((c, i) => {
      const e = events[i];
      expect(c.params.DTSTART).toBe(e.allDay ? ';VALUE=DATE' : '');
      expect(c.props.DTSTART).toMatch(e.allDay ? /^\d{8}$/ : typeof e.start === 'number' ? /^\d{8}T\d{6}Z$/ : /^\d{8}T\d{6}$/);
      expect('DTEND' in c.props).toBe(e.allDay || e.end !== null);
      expect(c.props.TRANSP).toBe(e.allDay ? 'TRANSPARENT' : undefined);
      expect(unescapeText(c.props.SUMMARY)).toBe(e.summary);
      expect(unescapeText(c.props.DESCRIPTION ?? '')).toBe(e.description);
      expect(unescapeText(c.props.LOCATION ?? '')).toBe(e.location);
      expect(c.children.map((a) => a.props.TRIGGER)).toEqual(e.alarmMinutes ? [`-PT${e.alarmMinutes}M`] : []);
    });
    expect(parseIcs(calendarIcs([]))[0].children).toEqual([]);
  });
  it('wraps one event in a calendar of its own, with no feed header', () => {
    const one = eventIcs(events[3], { domain: 'cal.example' });
    expect(unfold(one).slice(0, 5)).toEqual(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Trippy//Trip calendar//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT']);
    expect(one).not.toMatch(/X-WR-CALNAME|REFRESH-INTERVAL|METHOD/);
    expect(parseIcs(one)[0].children).toHaveLength(1);
    expect(one).toContain(`UID:${events[3].uid}@cal.example`);
    for (const e of events) expect(() => parseIcs(eventIcs(e))).not.toThrow();
  });
  it('is the same bytes for the same data', () => {
    const again = tripEvents(sampleTrip(), { appUrl: 'https://example.test/', refs: true });
    expect(calendarIcs(again)).toBe(feed);
    expect(again.map((e) => eventIcs(e))).toEqual(events.map((e) => eventIcs(e)));
  });
});

describe('eventHash', () => {
  const base = event({ location: 'Platform 1', description: 'Notes: x', geo: { lat: 1.5, lng: 2.5 }, url: 'https://example.test', alarmMinutes: 30 });
  it('is a short hex digest that is stable for the same event', () => {
    expect(eventHash(base)).toMatch(/^[0-9a-f]{16}$/);
    expect(eventHash({ ...base })).toBe(eventHash(base));
    expect(eventHash(JSON.parse(JSON.stringify(base)))).toBe(eventHash(base));
  });
  it('changes with every field that changes what the calendar shows', () => {
    const changes = [{ uid: 'stop-abd' }, { start: base.start + 60000 }, { end: null }, { summary: 'Airport bus' }, { location: 'Platform 2' }, { description: 'Notes: y' },
      { geo: null }, { geo: { lat: 1.5, lng: 2.6 } }, { url: '' }, { alarmMinutes: 60 }, { alarmMinutes: null }, { allDay: true, start: '2027-01-13', end: '2027-01-14' }];
    const hashes = changes.map((change) => eventHash({ ...base, ...change }));
    expect(new Set([eventHash(base), ...hashes]).size).toBe(changes.length + 1);
  });
  it('leaves the stamp out unless asked, so an edit elsewhere in the trip rewrites nothing', () => {
    expect(eventHash({ ...base, stamp: STAMP + 1000 })).toBe(eventHash(base));
    expect(eventHash({ ...base, stamp: STAMP + 1000 }, { withStamp: true })).not.toBe(eventHash(base, { withStamp: true }));
    expect(eventHash({ ...base, kind: 'other' })).toBe(eventHash(base));
  });
  it('keeps its value from one version to the next, so a stored hash still matches', () => {
    // Counted: the content lines with a bare uid (no domain), so one event has one hash on any server name.
    expect(eventHash(base)).toBe('14c2f0dd543ea057');
  });
});

describe('the caldav option', () => {
  const SILENT = ['BEGIN:VALARM', 'ACTION:NONE', 'TRIGGER;VALUE=DATE-TIME:19760401T005545Z', 'END:VALARM'];
  const REAL = ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Airport train', 'TRIGGER:-PT30M', 'END:VALARM'];
  const events = tripEvents(sampleTrip(), { appUrl: 'https://example.test/', refs: true });
  const caldav = (over, options) => eventLines(event(over), { caldav: true, ...options });
  it('changes nothing unless it is exactly true', () => {
    for (const e of [...events, event(), event({ end: null }), event({ alarmMinutes: 30 })]) {
      for (const off of [undefined, false, null, 0, 1, 'true']) {
        expect(eventIcs(e, { caldav: off })).toBe(eventIcs(e));
        expect(eventLines(e, { caldav: off })).toEqual(eventLines(e));
      }
    }
  });
  it('gives a timed event with no end one a quarter of an hour after its start', () => {
    expect(prop(caldav({ end: null }), 'DTEND')).toBe('DTEND:20270113T061500Z');
    expect(prop(caldav({ start: '2027-01-13T09:50', end: null }), 'DTEND')).toBe('DTEND:20270113T100500');
    expect(prop(caldav({ start: '2027-12-31T23:50', end: null }), 'DTEND')).toBe('DTEND:20280101T000500');
    expect(prop(caldav({ start: '2028-02-28T23:59', end: null }), 'DTEND')).toBe('DTEND:20280229T001400');
    // An end that is refused (before the start, or another kind of time) counts as no end.
    expect(prop(caldav({ end: event().start - 1 }), 'DTEND')).toBe('DTEND:20270113T061500Z');
    expect(prop(caldav({ end: '2027-01-13T09:50' }), 'DTEND')).toBe('DTEND:20270113T061500Z');
  });
  it('keeps a real end and the exclusive end of an all-day event', () => {
    expect(prop(caldav(), 'DTEND')).toBe('DTEND:20270113T064000Z');
    expect(caldav({ allDay: true, start: '2027-01-13', end: null }).slice(4, 6)).toEqual(['DTSTART;VALUE=DATE:20270113', 'DTEND;VALUE=DATE:20270114']);
    expect(caldav({ allDay: true, start: '2027-01-13', end: '2027-01-16' })[5]).toBe('DTEND;VALUE=DATE:20270116');
  });
  it('gives a length where the last writable minutes leave no room for an end', () => {
    const lines = caldav({ start: Date.UTC(9999, 11, 31, 23, 50), end: null });
    expect(lines.filter((l) => /^(DTEND|DURATION)/.test(l))).toEqual(['DURATION:PT15M']);
    expect(caldav({ start: '9999-12-31T23:50', end: null }).filter((l) => /^(DTEND|DURATION)/.test(l))).toEqual(['DURATION:PT15M']);
  });
  it('closes every event with the silent alarm, after the real one when there is one', () => {
    expect(caldav().slice(-5)).toEqual([...SILENT, 'END:VEVENT']);
    expect(caldav().filter((l) => l === 'BEGIN:VALARM')).toHaveLength(1);
    expect(caldav({ alarmMinutes: 30 }).slice(-10)).toEqual([...REAL, ...SILENT, 'END:VEVENT']);
  });
  it('still refuses what no calendar would accept', () => {
    for (const bad of [null, {}, event({ uid: '' }), event({ start: null }), event({ start: NaN })]) {
      expect(eventLines(bad, { caldav: true })).toEqual([]);
      expect(eventIcs(bad, { caldav: true })).toBe('');
    }
  });
  it('writes every event of a trip with an end or a length, one silent alarm, and the same uid and domain', () => {
    for (const e of events) {
      const text = eventIcs(e, { domain: 'g2.trippy.app', caldav: true });
      const lines = unfold(text);
      expect(() => parseIcs(text)).not.toThrow();
      expect(lines.filter((l) => /^(DTEND|DURATION)[:;]/.test(l))).toHaveLength(1);
      expect(lines.filter((l) => l === 'ACTION:NONE')).toHaveLength(1);
      expect(lines.slice(-6)).toEqual([...SILENT, 'END:VEVENT', 'END:VCALENDAR']);
      expect(lines).toContain(`UID:${e.uid}@g2.trippy.app`);
      expect(lines.filter((l) => l === 'ACTION:DISPLAY')).toHaveLength(e.alarmMinutes ? 1 : 0);
      expect(physicalLines(text).every((l) => octets(l) <= 75)).toBe(true);
    }
  });
  it('leaves the feed and the hash alone: the hash is of the event, not of the option', () => {
    expect(calendarIcs(events, { caldav: true })).toBe(calendarIcs(events));
    expect(eventHash(event(), { caldav: true })).toBe(eventHash(event()));
    // What the option adds follows the start, which the hash already counts.
    expect(eventHash(event({ end: null, start: event().start + 60000 }))).not.toBe(eventHash(event({ end: null })));
  });
});
