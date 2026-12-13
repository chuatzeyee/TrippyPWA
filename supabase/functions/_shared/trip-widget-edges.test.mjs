// The Dashboard card at its edges: the zone on a server that runs in UTC, the privacy tier, and
// the byte limits of a widget box with long and Japanese text. Invented trips only.
import { describe, it, expect } from 'vitest';
import { WIDGET_TEXT_KEYS, widgetAnswer, widgetNotLinked } from './trip-widget.mjs';
import { BANNED, MUST, PICTURE_KEYS, PRIVATE, SINGAPORE, TOKYO, WIDGET_TRIP_ID, at, bytes, widgetTrip, withExtras, wordsOf } from './trip-widget.test-kit.mjs';

const utc = (iso) => Date.parse(`${iso}:00Z`);
const pairs = (answer) => [[answer.k1, answer.v1], [answer.k2, answer.v2], [answer.k3, answer.v3]];

describe('the zone of the trip, on a machine in UTC', () => {
  it('is on the Tokyo day at 00:30 Tokyo time, when UTC is still on the day before', () => {
    const answer = widgetAnswer([widgetTrip()], { nowMs: utc('2027-01-19T15:30'), zone: SINGAPORE });
    expect(answer.state).toBe('live');
    expect(pairs(answer)).toEqual([['Day', '8 of 14   Wed 20 Jan'], ['Next', '09:00 Morning soak'], ['Left', '5 stops   6 days']]);
    expect(answer.asof).toBe('As of 00:30 Wed 20 Jan');
  });

  it('is on the Tokyo day at 08:30 Tokyo time, when UTC is still on the day before', () => {
    const answer = widgetAnswer([widgetTrip()], { nowMs: utc('2027-01-19T23:30'), zone: SINGAPORE });
    expect(pairs(answer)).toEqual([['Day', '8 of 14   Wed 20 Jan'], ['Next', '09:00 Morning soak'], ['Left', '5 stops   6 days']]);
    expect(answer.asof).toBe('As of 08:30 Wed 20 Jan');
    expect(widgetAnswer([widgetTrip()], { nowMs: utc('2027-01-20T00:01'), zone: SINGAPORE }).v2).toBe('11:00 Snow sculpture park');
  });

  it('answers the same whatever zone the machine is set to', () => {
    const saved = process.env.TZ;
    const run = () => JSON.stringify([
      widgetAnswer([widgetTrip()], { nowMs: utc('2027-01-19T15:30'), zone: SINGAPORE }),
      widgetAnswer([widgetTrip()], { nowMs: utc('2026-12-13T16:30') }),
      widgetNotLinked({ nowMs: utc('2026-12-13T16:30'), zone: SINGAPORE }),
    ]);
    try {
      const seen = ['UTC', 'Asia/Tokyo', 'America/Los_Angeles', 'Pacific/Kiritimati'].map((zone) => {
        process.env.TZ = zone;
        return run();
      });
      expect(new Set(seen).size).toBe(1);
    } finally {
      if (saved === undefined) delete process.env.TZ; else process.env.TZ = saved;
    }
  });

  it('goes live at midnight in the zone of the trip, not of the phone', () => {
    const before = widgetAnswer([widgetTrip()], { nowMs: at('2027-01-12', '23:59'), zone: SINGAPORE });
    expect(before.state).toBe('upcoming');
    expect(before.v1).toBe('Tomorrow   Wed 13 Jan');
    expect(before.asof).toBe('As of 22:59 Tue 12 Jan');
    const after = widgetAnswer([widgetTrip()], { nowMs: at('2027-01-13', '00:00'), zone: SINGAPORE });
    expect(after.state).toBe('live');
    expect(after.asof).toBe('As of 00:00 Wed 13 Jan');
  });

  it('reads the day of departure on the clock of the trip', () => {
    // 07:30 at home in Singapore is 08:30 in Tokyo: the stops of day 1 are placed by the Tokyo clock.
    const morning = widgetAnswer([widgetTrip()], { nowMs: at('2027-01-13', '07:30', SINGAPORE), zone: SINGAPORE });
    expect(pairs(morning)).toEqual([['Day', '1 of 14   Wed 13 Jan'], ['Next', '15:00 Airport train'], ['Left', '2 stops   13 days']]);
    expect(morning.asof).toBe('As of 08:30 Wed 13 Jan');
    expect(morning.r3).toBe('Check in   Hotel Snowline');
    const landed = widgetAnswer([widgetTrip()], { nowMs: at('2027-01-13', '15:01'), zone: SINGAPORE });
    expect(pairs(landed)).toEqual([['Day', '1 of 14   Wed 13 Jan'], ['Next', '19:30 Welcome dinner'], ['Left', '1 stop   13 days']]);
  });

  it('counts the days to go on the date of the phone, and never below today', () => {
    const nowMs = utc('2026-12-13T15:30'); // 23:30 in Singapore, 00:30 on the 14th in Tokyo
    expect(widgetAnswer([widgetTrip()], { nowMs, zone: SINGAPORE }).v1).toBe('In 31 days   Wed 13 Jan');
    expect(widgetAnswer([widgetTrip()], { nowMs, zone: TOKYO }).v1).toBe('In 30 days   Wed 13 Jan');
    // A phone a day ahead of the trip: still upcoming in Tokyo, already the 13th in Auckland.
    const ahead = widgetAnswer([widgetTrip()], { nowMs: utc('2027-01-12T12:00'), zone: 'Pacific/Auckland' });
    expect(ahead.state).toBe('upcoming');
    expect(ahead.v1).toBe('Starts today   Wed 13 Jan');
    expect(ahead.asof).toBe('As of 01:00 Wed 13 Jan');
  });

  it('counts in the zone of the trip and writes the clock in UTC when the phone sent no zone, or a bad one', () => {
    const nowMs = utc('2026-12-13T15:30');
    for (const zone of [undefined, '', 'Mars/Phobos', 'Asia/Tokyo; drop', 42]) {
      const answer = widgetAnswer([widgetTrip()], { nowMs, zone });
      expect(answer.v1, String(zone)).toBe('In 30 days   Wed 13 Jan');
      expect(answer.asof, String(zone)).toBe('As of 15:30 UTC Sun 13 Dec');
    }
    expect(widgetAnswer([], { nowMs }).asof).toBe('As of 15:30 UTC Sun 13 Dec');
    expect(widgetAnswer([widgetTrip()], { nowMs: at('2027-01-27', '09:10') }).asof).toBe('As of 00:10 UTC Wed 27 Jan');
  });

  it('holds a book-by date as not passed through its own day on the phone', () => {
    const lastHour = widgetAnswer([widgetTrip()], { nowMs: at('2026-12-15', '23:30', SINGAPORE), zone: SINGAPORE });
    expect(lastHour.v3).toBe('15 Dec Harbour Glass Museum timed entry tickets');
    const nextDay = widgetAnswer([widgetTrip()], { nowMs: at('2026-12-16', '00:30', SINGAPORE), zone: SINGAPORE });
    expect(nextDay.v3).toBe('22 Dec Lakeside Onsen Hotel dinner course');
  });

  it('reads a trip that names no zone in UTC, and says so on the clock, when the phone sent no zone either', () => {
    const noZone = widgetTrip({ timezone: null, wizard_state: {} });
    const answer = widgetAnswer([noZone], { nowMs: utc('2027-01-20T13:02') });
    expect(answer.v1).toBe('8 of 14   Wed 20 Jan');
    expect(answer.v2).toBe('14:30 Old Brewery Museum and beer garden');
    expect(answer.asof).toBe('As of 13:02 UTC Wed 20 Jan');
  });

  it('reads a trip that names no zone on the clock of the phone, as the plugin does', () => {
    const noZone = widgetTrip({ timezone: null, wizard_state: {} });
    // 13:02 in Singapore is 05:02 UTC: the 09:00 stop has passed on the phone, not yet in UTC.
    const midday = widgetAnswer([noZone], { nowMs: at('2027-01-20', '13:02', SINGAPORE), zone: SINGAPORE });
    expect(midday.v1).toBe('8 of 14   Wed 20 Jan');
    expect(midday.v2).toBe('14:30 Old Brewery Museum and beer garden');
    expect(midday.asof).toBe('As of 13:02 Wed 20 Jan');
    // 07:00 in Singapore on day 8 is still the 19th in UTC.
    const early = widgetAnswer([noZone], { nowMs: at('2027-01-20', '07:00', SINGAPORE), zone: SINGAPORE });
    expect(early.v1).toBe('8 of 14   Wed 20 Jan');
    expect(early.asof).toBe('As of 07:00 Wed 20 Jan');
    // The zone of the trip still wins when it names one.
    expect(widgetAnswer([widgetTrip()], { nowMs: at('2027-01-20', '13:02'), zone: SINGAPORE }).asof).toBe('As of 13:02 Wed 20 Jan');
  });
});

describe('a picked trip that has ended', () => {
  const SECOND_ID = 'bbbbbbbb-2222-4333-8444-555555555555';
  const second = (over = {}) => widgetTrip({ id: SECOND_ID, title: 'Second Trip', start_date: '2027-01-28', end_date: '2027-02-02', ...over });

  it('gives way to the trip going on', () => {
    const answer = widgetAnswer([widgetTrip(), second()], { nowMs: at('2027-01-29', '10:00'), tripId: WIDGET_TRIP_ID, zone: SINGAPORE });
    expect([answer.state, answer.title, answer.k1, answer.v1]).toEqual(['live', 'Second Trip', 'Day', '2 of 6   Fri 29 Jan']);
  });

  it('gives way to the next trip to start', () => {
    const answer = widgetAnswer([widgetTrip(), second({ start_date: '2027-02-10', end_date: '2027-02-12' })], { nowMs: at('2027-01-29', '10:00'), tripId: WIDGET_TRIP_ID, zone: SINGAPORE });
    expect([answer.state, answer.title, answer.k1]).toEqual(['upcoming', 'Second Trip', 'Starts']);
  });

  it('still shows as ended when no other trip is going on or coming up', () => {
    const answer = widgetAnswer([widgetTrip()], { nowMs: at('2027-01-29', '10:00'), tripId: WIDGET_TRIP_ID, zone: SINGAPORE });
    expect([answer.state, answer.title, answer.k1, answer.v1]).toEqual(['ended', 'Northern Lakes Winter', 'Ended', 'Tue 26 Jan']);
  });

  it('keeps a picked trip that has not ended ahead of the automatic one', () => {
    const answer = widgetAnswer([widgetTrip(), second()], { nowMs: at('2027-01-20', '10:00'), tripId: SECOND_ID, zone: SINGAPORE });
    expect([answer.state, answer.title]).toEqual(['upcoming', 'Second Trip']);
  });
});

describe('the privacy tier', () => {
  const moments = [at('2026-12-13', '14:05'), at('2026-12-30', '09:00'), at('2027-01-13', '08:00'), at('2027-01-14', '08:00'), at('2027-01-20', '08:00'),
    at('2027-01-20', '13:02'), at('2027-01-20', '18:30'), at('2027-01-20', '21:30'), at('2027-01-26', '09:00'), at('2027-01-27', '09:10')];

  it('never shows a reference, an address, a note, a venue, a cost or a coordinate', () => {
    for (const nowMs of moments) {
      // The words are searched; a picture is base64 of a fixed drawing, proven next.
      const text = JSON.stringify(wordsOf(widgetAnswer([widgetTrip()], { nowMs, zone: SINGAPORE })));
      for (const secret of PRIVATE) expect(text, `${secret} at ${new Date(nowMs).toISOString()}`).not.toContain(secret);
    }
  });

  it('draws the same pictures for a trip with none of the private text in it', () => {
    const bare = (trip) => JSON.parse(JSON.stringify(trip, (key, value) => (['bookingRef', 'ref', 'address', 'note', 'notes', 'tips', 'venue_name', 'venue_address', 'getting_there', 'cost_amount', 'cost_currency', 'latitude', 'longitude', 'booking', 'flightNumber', 'route'].includes(key) ? undefined : value)));
    for (const nowMs of moments) {
      const full = widgetAnswer([widgetTrip()], { nowMs, zone: SINGAPORE });
      const plain = widgetAnswer([bare(widgetTrip())], { nowMs, zone: SINGAPORE });
      for (const key of PICTURE_KEYS) expect(full[key], `${key} at ${new Date(nowMs).toISOString()}`).toBe(plain[key]);
    }
  });

  it('has no switch for references: a link that shows them gets the very same card', () => {
    for (const nowMs of moments) {
      const plain = widgetAnswer([widgetTrip()], { nowMs, zone: SINGAPORE });
      expect(widgetAnswer([widgetTrip()], { nowMs, zone: SINGAPORE, refs: true, show_refs: true })).toEqual(plain);
    }
  });

  it('shows of another trip of the account nothing at all', () => {
    const other = widgetTrip({ id: 'bbbbbbbb-2222-4333-8444-555555555555', title: 'Spring in Riverton', start_date: '2027-03-01', end_date: '2027-03-04' });
    expect(JSON.stringify(wordsOf(widgetAnswer([other, widgetTrip()], { nowMs: moments[0], zone: SINGAPORE })))).not.toContain('Riverton');
  });

  it('holds no trip and no id when the link is not there', () => {
    const text = JSON.stringify(wordsOf(widgetNotLinked({ nowMs: moments[0], zone: SINGAPORE })));
    for (const gone of ['Northern', 'aaaaaaaa', 'Tokyo', 'Singapore']) expect(text).not.toContain(gone);
  });
});

describe('the byte limits of a widget box', () => {
  const JAPANESE = '\u5317\u6d77\u9053\u306e\u51ac\u3068\u96ea\u307e\u3064\u308a\u3092\u3081\u3050\u308b\u65c5';
  const longStop = (id, sort_order, start_time, title) => ({ id, sort_order, start_time, time_slot: 'afternoon', title });
  const heavy = () => withExtras((extras) => ({
    ...extras,
    flights: {},
    accommodation: [{ name: `${JAPANESE.repeat(6)} \u30db\u30c6\u30eb`, checkIn: '2027-01-13', checkOut: '2027-01-26' }],
    bookingChecklist: [{ group: MUST, items: [
      { label: JAPANESE.repeat(8), by: '2026-12-20' },
      { label: `A very long label about a timed entry ticket ${'that goes on and on '.repeat(12)}`, by: '2026-12-21' },
      { label: 'Caf\u00e9 \u00c5lesund \ud83c\udf7d dinner \u2014 window table \u2026', by: '2026-12-22' },
    ] }],
  }), {
    title: `${JAPANESE.repeat(5)} and a long English tail that keeps going past any box`,
    itinerary_days: [
      { day_number: 8, date: '2027-01-20', activities: [
        longStop('a', 0, '14:30', JAPANESE.repeat(9)),
        longStop('b', 1, '16:00', `Walk ${'through the old town and along the canal '.repeat(10)}`),
        longStop('c', 2, '19:00', '\uc11c\uc6b8 \ud83c\udf63 sushi \u2192 bar'),
      ] },
      { day_number: 9, date: '2027-01-21', activities: [longStop('d', 0, '09:00', JAPANESE.repeat(9))] },
    ],
  });
  const answers = () => [at('2026-12-13', '14:05'), at('2027-01-20', '13:02'), at('2027-01-20', '21:30'), at('2027-01-27', '09:10')]
    .map((nowMs) => widgetAnswer([heavy()], { nowMs, zone: SINGAPORE }));

  it('holds every field to 120 bytes, far inside the 512 a box takes', () => {
    for (const answer of answers()) {
      for (const key of WIDGET_TEXT_KEYS) {
        expect(bytes(answer[key]), `${answer.state} ${key}`).toBeLessThanOrEqual(120);
        expect(answer[key], key).not.toMatch(/\ufffd/);
        expect(answer[key].isWellFormed(), key).toBe(true);
      }
      expect(bytes(JSON.stringify(wordsOf(answer)))).toBeLessThan(4096);
      expect(bytes(JSON.stringify(answer))).toBeLessThan(12288);
    }
  });

  it('cuts a Japanese title at a whole character and keeps its start', () => {
    const [before, live] = answers();
    expect(before.title).toBe(JAPANESE.repeat(5).slice(0, 40));
    expect(bytes(before.title)).toBe(120);
    expect(live.v2.startsWith(`14:30 ${JAPANESE}`)).toBe(true);
    expect(live.r1.startsWith(`14:30   ${JAPANESE}`)).toBe(true);
    expect(before.v3.startsWith(`20 Dec ${JAPANESE}`)).toBe(true);
  });

  it('keeps the labels and the facts whole: only stored text is ever cut', () => {
    for (const answer of answers()) {
      for (const key of ['k1', 'k2', 'k3']) expect(Array.from(answer[key]).length, key).toBeLessThanOrEqual(8);
      expect(bytes(answer.asof)).toBeLessThanOrEqual(32);
      expect(bytes(answer.facts)).toBeLessThanOrEqual(64);
    }
  });

  it('leaves no banned glyph, and writes ? for what the font cannot draw', () => {
    const [before, live] = answers();
    for (const answer of answers()) for (const key of WIDGET_TEXT_KEYS) expect(answer[key], key).not.toMatch(BANNED);
    expect(before.r4).toBe('22 Dec   Caf\u00e9 \u00c5lesund ? dinner, window table');
    expect(live.r3).toBe('19:00   ?? ? sushi to bar');
  });

  it('cleans the title of the trip as any other stored text, and leaves it blank for a trip with none (the logo says Trippy)', () => {
    const answer = widgetAnswer([widgetTrip({ title: '  Lakes \u2013 winter\n2027 \u2022 ' })], { nowMs: at('2026-12-13', '14:05'), zone: SINGAPORE });
    expect(answer.title).toBe('Lakes, winter 2027');
    expect(widgetAnswer([widgetTrip({ title: '   ' })], { nowMs: at('2026-12-13', '14:05'), zone: SINGAPORE }).title).toBe(' ');
    expect(widgetAnswer([widgetTrip({ title: null })], { nowMs: at('2026-12-13', '14:05'), zone: SINGAPORE }).title).toBe(' ');
  });
});
