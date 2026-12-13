// The Dashboard card of the glasses, phase by phase. Invented trips only.
import { describe, it, expect } from 'vitest';
import { deflateSync } from 'node:zlib';
import { widgetPictures } from './trip-widget-art.mjs';
import { WIDGET_ICONS, WIDGET_IMAGE_KEYS, WIDGET_KEYS, WIDGET_TEXT_KEYS, WIDGET_VERSION, widgetAnswer, widgetNotLinked } from './trip-widget.mjs';
import { MUST, PICTURE_KEYS, SINGAPORE, WIDGET_TRIP_ID, at, bytes, sizeOf, widgetTrip, withExtras, wordsOf } from './trip-widget.test-kit.mjs';

const HOME = at('2026-12-13', '14:05', SINGAPORE);
// The whole answer, and its words alone: the phases below read the words, the last part the pictures.
const whole = (trips, nowMs, more = {}) => widgetAnswer(trips, { nowMs, zone: SINGAPORE, ...more });
const card = (trips, nowMs, more = {}) => wordsOf(whole(trips, nowMs, more));
const notLinked = (more = {}) => wordsOf(widgetNotLinked({ nowMs: HOME, zone: SINGAPORE, ...more }));
const pairs = (answer) => [[answer.k1, answer.v1], [answer.k2, answer.v2], [answer.k3, answer.v3]];
const rowsOf = (answer) => [answer.r1, answer.r2, answer.r3, answer.r4, answer.r5];
const BLANKS = { k1: ' ', v1: ' ', k2: ' ', v2: ' ', k3: ' ', v3: ' ', facts: ' ', r1: ' ', r2: ' ', r3: ' ', r4: ' ', r5: ' ' };

describe('the shape of the answer', () => {
  it('always carries every key, in one order, each a string with something in it', () => {
    expect(WIDGET_VERSION).toBe(2);
    expect(WIDGET_TEXT_KEYS).toEqual(['title', 'k1', 'v1', 'k2', 'v2', 'k3', 'v3', 'facts', 'r1', 'r2', 'r3', 'r4', 'r5', 'asof']);
    expect(WIDGET_IMAGE_KEYS).toEqual(PICTURE_KEYS);
    expect(WIDGET_KEYS).toEqual(['v', 'state', ...WIDGET_TEXT_KEYS, ...WIDGET_IMAGE_KEYS]);
    const answers = [whole([widgetTrip()], HOME), whole([widgetTrip()], at('2027-01-20', '13:02')), whole([widgetTrip()], at('2027-01-27', '09:10')), whole([], HOME), widgetNotLinked({ nowMs: HOME, zone: SINGAPORE })];
    for (const answer of answers) {
      expect(Object.keys(answer)).toEqual(WIDGET_KEYS);
      expect(answer.v).toBe(2);
      for (const key of WIDGET_KEYS.slice(1)) {
        expect(typeof answer[key], key).toBe('string');
        expect(answer[key].length, key).toBeGreaterThan(0);
      }
      expect(JSON.parse(JSON.stringify(answer))).toEqual(answer);
    }
    expect(answers.map((answer) => answer.state)).toEqual(['upcoming', 'live', 'ended', 'no-trip', 'not-linked']);
  });

  it('needs an instant: the clock is never read', () => {
    for (const nowMs of [undefined, null, NaN, '2027-01-20']) {
      expect(() => widgetAnswer([widgetTrip()], { nowMs })).toThrow(TypeError);
      expect(() => widgetNotLinked({ nowMs })).toThrow(TypeError);
    }
    expect(() => widgetAnswer([widgetTrip()])).toThrow(TypeError);
  });
});

describe('before the trip', () => {
  it('leads with the start, the count to book and the nearest date that has not passed', () => {
    expect(card([widgetTrip()], HOME)).toEqual({
      v: 2, state: 'upcoming', title: 'Northern Lakes Winter',
      k1: 'Starts', v1: 'In 31 days   Wed 13 Jan',
      k2: 'To book', v2: '7 of 10',
      k3: 'Book by', v3: '15 Dec Harbour Glass Museum timed entry tickets',
      facts: 'In 31 days   Wed 13 Jan   To book 7 of 10',
      r1: 'Flights   1 of 2 to book',
      r2: 'Stays   5 of 6 to book',
      r3: '15 Dec   Harbour Glass Museum timed entry tickets',
      r4: '22 Dec   Lakeside Onsen Hotel dinner course',
      r5: 'More   5',
      asof: 'As of 14:05 Sun 13 Dec',
    });
  });

  it('never leads with a date that has passed: it counts them once no date is ahead', () => {
    const late = card([widgetTrip()], at('2026-12-23', '09:00', SINGAPORE));
    expect(pairs(late)).toEqual([['Starts', 'In 21 days   Wed 13 Jan'], ['To book', '7 of 10'], ['Overdue', '4']]);
    expect(rowsOf(late)).toEqual(['Flights   1 of 2 to book', 'Stays   5 of 6 to book', 'Snow festival grandstand', 'Ice fishing morning', 'More   5']);
    expect(JSON.stringify(late)).not.toMatch(/\d Dec {3}/);
    expect(JSON.stringify(card([widgetTrip()], HOME))).not.toMatch(/\b1 Dec|\b5 Dec/);
  });

  it('falls back to the stays, then the flights, when no date is stored', () => {
    const undated = (change = (extras) => extras, over = {}) => withExtras((extras) => change({ ...extras, bookingChecklist: [{ group: MUST, items: [{ label: 'Tower lift' }, { label: 'Tea house' }] }] }), over);
    expect(pairs(card([undated()], HOME))).toEqual([['Starts', 'In 31 days   Wed 13 Jan'], ['To book', '2 of 2'], ['Stays', '5 of 6 to book']]);
    expect(pairs(card([undated((extras) => ({ ...extras, accommodation: [] }))], HOME))[2]).toEqual(['Flights', '1 of 2 to book']);
    const sorted = undated((extras) => ({ ...extras, accommodation: [] }), { wizard_state: { flights: { settled: true } } });
    expect(pairs(card([sorted], HOME))).toEqual([['Starts', 'In 31 days   Wed 13 Jan'], ['To book', '2 of 2'], [' ', ' ']]);
    expect(rowsOf(card([sorted], HOME))).toEqual(['Tower lift', 'Tea house', ' ', ' ', ' ']);
  });

  it('drops the count for a trip with no checklist and moves the next fact up', () => {
    const none = card([withExtras((extras) => ({ ...extras, bookingChecklist: [] }))], HOME);
    expect(pairs(none)).toEqual([['Starts', 'In 31 days   Wed 13 Jan'], ['Stays', '5 of 6 to book'], ['Flights', '1 of 2 to book']]);
    expect(none.facts).toBe('In 31 days   Wed 13 Jan');
    expect(rowsOf(none)).toEqual(['Flights   1 of 2 to book', 'Stays   5 of 6 to book', ' ', ' ', ' ']);
    const bare = card([widgetTrip({ extras: null, itinerary_days: null })], HOME);
    expect(bare).toEqual({ v: 2, state: 'upcoming', title: 'Northern Lakes Winter', ...BLANKS, k1: 'Starts', v1: 'In 31 days   Wed 13 Jan', facts: 'In 31 days   Wed 13 Jan', asof: 'As of 14:05 Sun 13 Dec' });
  });

  it('shows nothing to book once the one quick tick is set', () => {
    const ticked = card([withExtras((extras) => ({ ...extras, prep: { ticks: { quick: { reservations: true, flights: true, accommodation: true } } } }))], HOME);
    expect(pairs(ticked)).toEqual([['Starts', 'In 31 days   Wed 13 Jan'], ['To book', '0 of 10'], [' ', ' ']]);
    expect(rowsOf(ticked)).toEqual([' ', ' ', ' ', ' ', ' ']);
  });

  it('lists up to five rows whole, and past five the first four and a count of the rest', () => {
    const items = (n) => Array.from({ length: n }, (unused, i) => ({ label: `Item ${i + 1}` }));
    const of = (n) => rowsOf(card([withExtras((extras) => ({ ...extras, flights: {}, accommodation: [], bookingChecklist: [{ group: MUST, items: items(n) }] }))], HOME));
    expect(of(5)).toEqual(['Item 1', 'Item 2', 'Item 3', 'Item 4', 'Item 5']);
    expect(of(6)).toEqual(['Item 1', 'Item 2', 'Item 3', 'Item 4', 'More   2']);
    expect(of(1)).toEqual(['Item 1', ' ', ' ', ' ', ' ']);
  });

  it('says tomorrow and today in the words of the app', () => {
    expect(card([widgetTrip()], at('2027-01-11', '09:00', SINGAPORE)).v1).toBe('In 2 days   Wed 13 Jan');
    expect(card([widgetTrip()], at('2027-01-12', '09:00', SINGAPORE)).v1).toBe('Tomorrow   Wed 13 Jan');
    expect(card([widgetTrip()], at('2027-01-12', '09:00', SINGAPORE)).facts).toBe('Tomorrow   Wed 13 Jan   To book 7 of 10');
  });
});

describe('during the trip', () => {
  it('shows the day, the next stop by its clock time, and what is left', () => {
    expect(card([widgetTrip()], at('2027-01-20', '13:02'))).toEqual({
      v: 2, state: 'live', title: 'Northern Lakes Winter',
      k1: 'Day', v1: '8 of 14   Wed 20 Jan',
      k2: 'Next', v2: '14:30 Old Brewery Museum and beer garden',
      k3: 'Left', v3: '3 stops   6 days',
      facts: 'Day 8 of 14   Wed 20 Jan   Left 3 stops   6 days',
      r1: '14:30   Old Brewery Museum and beer garden',
      r2: '16:15   Clock tower and old town walk',
      r3: '19:00   Crab dinner at the harbour market',
      r4: 'Tonight   Lakeside Onsen Hotel',
      r5: ' ',
      asof: 'As of 13:02 Wed 20 Jan',
    });
  });

  it('says nothing about what is still to book', () => {
    const text = JSON.stringify(card([widgetTrip()], at('2027-01-20', '13:02')));
    for (const gone of ['To book', 'Book by', 'Overdue', 'Stays', 'Flights', 'Harbour Glass']) expect(text, gone).not.toContain(gone);
  });

  it('turns to tomorrow in the evening, once no stop is left', () => {
    const evening = card([widgetTrip()], at('2027-01-20', '21:30'));
    expect(pairs(evening)).toEqual([['Day', '8 of 14   Wed 20 Jan'], ['Tomorrow', '09:00 Morning market breakfast walk'], ['Left', '6 days']]);
    expect(evening.facts).toBe('Day 8 of 14   Wed 20 Jan   Left 6 days');
    expect(rowsOf(evening)).toEqual(['Tomorrow   09:00 Morning market breakfast walk', 'Tonight   Lakeside Onsen Hotel', ' ', ' ', ' ']);
  });

  it('shows the day alone on the last evening', () => {
    const last = card([widgetTrip()], at('2027-01-26', '22:00'));
    expect(last).toEqual({ v: 2, state: 'live', title: 'Northern Lakes Winter', ...BLANKS, k1: 'Day', v1: '14 of 14   Tue 26 Jan', facts: 'Day 14 of 14   Tue 26 Jan', asof: 'As of 22:00 Tue 26 Jan' });
  });

  it('counts one stop and one day without an s, and drops a part that is zero', () => {
    expect(card([widgetTrip()], at('2027-01-20', '18:00')).v3).toBe('1 stop   6 days');
    expect(card([widgetTrip()], at('2027-01-25', '09:00')).v3).toBe('1 day');
    expect(pairs(card([widgetTrip()], at('2027-01-26', '09:00')))).toEqual([['Day', '14 of 14   Tue 26 Jan'], ['Next', '10:00 Souvenir street'], ['Left', '1 stop']]);
  });

  it('names a check in on its day, and keeps the stay on screen when the day is full', () => {
    expect(card([widgetTrip()], at('2027-01-18', '12:00')).r1).toBe('Check in   Lakeside Onsen Hotel');
    const full = card([widgetTrip()], at('2027-01-20', '08:00'));
    expect(rowsOf(full)).toEqual(['09:00   Morning soak', '11:00   Snow sculpture park', '14:30   Old Brewery Museum and beer garden', 'More   2', 'Tonight   Lakeside Onsen Hotel']);
    const noStay = card([withExtras((extras) => ({ ...extras, accommodation: [] }))], at('2027-01-20', '08:00'));
    expect(rowsOf(noStay)).toEqual(['09:00   Morning soak', '11:00   Snow sculpture park', '14:30   Old Brewery Museum and beer garden', '16:15   Clock tower and old town walk', '19:00   Crab dinner at the harbour market']);
  });

  it('writes a stop with no time by its title alone, and never as the next one', () => {
    const loose = widgetTrip({ itinerary_days: [{ day_number: 8, date: '2027-01-20', activities: [{ id: 'a', sort_order: 0, start_time: null, time_slot: 'evening', title: 'Evening walk' }] }] });
    const answer = card([loose], at('2027-01-20', '13:02'));
    expect(pairs(answer)).toEqual([['Day', '8 of 14   Wed 20 Jan'], ['Left', '1 stop   6 days'], [' ', ' ']]);
    expect(answer.r1).toBe('Evening walk');
  });
});

describe('after the trip, and with no trip', () => {
  const later = () => widgetTrip({ id: 'bbbbbbbb-2222-4333-8444-555555555555', title: 'Spring in Riverton', start_date: '2027-03-01', end_date: '2027-03-04' });

  it('shows the trip that just ended, for 14 days', () => {
    expect(card([widgetTrip()], at('2027-01-27', '09:10', SINGAPORE))).toEqual({
      v: 2, state: 'ended', title: 'Northern Lakes Winter', ...BLANKS,
      k1: 'Ended', v1: 'Tue 26 Jan', k2: 'Days', v2: '14', facts: 'Ended Tue 26 Jan   Days 14', asof: 'As of 09:10 Wed 27 Jan',
    });
    expect(card([widgetTrip()], at('2027-02-09', '23:00')).state).toBe('ended');
    expect(card([widgetTrip()], at('2027-02-10', '00:30')).state).toBe('no-trip');
  });

  it('shows the next trip instead when one is coming', () => {
    const answer = card([widgetTrip(), later()], at('2027-01-27', '09:10', SINGAPORE));
    expect(answer.state).toBe('upcoming');
    expect(answer.title).toBe('Spring in Riverton');
    expect(answer.v1).toBe('In 33 days   Mon 1 Mar');
  });

  it('shows the most recent of two ended trips', () => {
    const earlier = widgetTrip({ id: 'cccccccc-2222-4333-8444-555555555555', title: 'New Year in Hilltown', start_date: '2027-01-01', end_date: '2027-01-20' });
    expect(card([earlier, widgetTrip()], at('2027-01-28', '09:00')).title).toBe('Northern Lakes Winter');
  });

  it('says so when there is no trip', () => {
    const none = { v: 2, state: 'no-trip', title: ' ', ...BLANKS, k1: 'Trip', v1: 'None upcoming', facts: 'Trip   None upcoming', asof: 'As of 14:05 Sun 13 Dec' };
    expect(card([], HOME)).toEqual(none);
    for (const trips of [null, undefined, 'x', [null, 7], [widgetTrip({ status: 'generating' })], [widgetTrip({ start_date: null })], [widgetTrip({ wizard_state: { compareOf: 'x' } })]]) {
      expect(card(trips, HOME)).toEqual(none);
    }
  });
});

describe('not linked', () => {
  it('shows the two steps, with no trip in it', () => {
    expect(notLinked()).toEqual({
      v: 2, state: 'not-linked', title: ' ',
      k1: 'Glasses', v1: 'Not linked',
      k2: 'Step 1', v2: 'Trippy, Settings, Calendar, Copy link',
      k3: 'Step 2', v3: 'Phone, this app, Paste link',
      facts: 'Glasses   Not linked',
      r1: 'Step 1   Trippy, Settings, Calendar, Copy link',
      r2: 'Step 2   Phone, this app, Paste link',
      r3: ' ', r4: ' ', r5: ' ',
      asof: 'As of 14:05 Sun 13 Dec',
    });
  });

  it('writes the clock in UTC, and says so, when the phone sent no zone', () => {
    const nowMs = Date.parse('2026-12-13T06:05:00Z');
    for (const zone of [undefined, '', 'Mars/Phobos', 42, null]) expect(widgetNotLinked({ nowMs, zone }).asof, String(zone)).toBe('As of 06:05 UTC Sun 13 Dec');
    expect(widgetNotLinked({ nowMs }).asof).toBe('As of 06:05 UTC Sun 13 Dec');
  });
});

describe('the trip asked for', () => {
  const SECOND = 'bbbbbbbb-2222-4333-8444-555555555555';
  const second = () => widgetTrip({ id: SECOND, title: 'Spring in Riverton', start_date: '2027-03-01', end_date: '2027-03-04' });
  const both = () => [second(), widgetTrip()];

  it('shows the automatic trip without an id, and a listed trip with its id', () => {
    expect(card(both(), HOME).title).toBe('Northern Lakes Winter');
    expect(card(both(), HOME, { tripId: WIDGET_TRIP_ID }).title).toBe('Northern Lakes Winter');
    const asked = card(both(), HOME, { tripId: SECOND });
    expect(asked.title).toBe('Spring in Riverton');
    expect(asked.v1).toBe('In 78 days   Mon 1 Mar');
  });

  it('shows a listed trip that has ended when it is asked for, unless another is going on or coming up', () => {
    const alone = card([widgetTrip()], at('2027-01-28', '09:00'), { tripId: WIDGET_TRIP_ID });
    expect(alone.state).toBe('ended');
    expect(alone.title).toBe('Northern Lakes Winter');
    const answer = card(both(), at('2027-01-28', '09:00'), { tripId: WIDGET_TRIP_ID });
    expect(answer.state).toBe('upcoming');
    expect(answer.title).toBe('Spring in Riverton');
  });

  it('answers an id it does not list exactly as it answers no id', () => {
    const plain = JSON.stringify(card(both(), HOME));
    const hidden = widgetTrip({ id: 'dddddddd-2222-4333-8444-555555555555', title: 'Hidden draft', status: 'generating' });
    const old = widgetTrip({ id: 'eeeeeeee-2222-4333-8444-555555555555', title: 'Long ago', start_date: '2026-01-01', end_date: '2026-01-05' });
    const trips = () => [...both(), hidden, old];
    expect(JSON.stringify(card(trips(), HOME))).toBe(plain);
    for (const tripId of ['dddddddd-2222-4333-8444-555555555555', 'eeeeeeee-2222-4333-8444-555555555555', '00000000-0000-4000-8000-000000000000', 'not-an-id', '', null, 7, {}, WIDGET_TRIP_ID.toUpperCase()]) {
      expect(JSON.stringify(card(trips(), HOME, { tripId })), String(tripId)).toBe(plain);
    }
  });

  it('never writes an id into the answer', () => {
    const text = JSON.stringify(card(both(), HOME, { tripId: SECOND }));
    for (const gone of [SECOND, WIDGET_TRIP_ID, 'aaaaaaaa', 'bbbbbbbb']) expect(text).not.toContain(gone);
  });
});

describe('the pictures', () => {
  const art = widgetPictures();
  const BEFORE = () => whole([widgetTrip()], HOME);
  const LIVE = () => whole([widgetTrip()], at('2027-01-20', '13:02'));
  const ENDED = () => whole([widgetTrip()], at('2027-01-27', '09:10', SINGAPORE));
  const NO_TRIP = () => whole([], HOME);
  const NOT_LINKED = () => widgetNotLinked({ nowMs: HOME, zone: SINGAPORE });
  const all = () => [BEFORE(), LIVE(), whole([widgetTrip()], at('2027-01-20', '21:30')), ENDED(), NO_TRIP(), NOT_LINKED()];
  const icons = (answer) => [answer.i1, answer.i2, answer.i3];
  const named = (...names) => names.map((name) => art.picture(name));
  const strips = (answer) => [answer.e1, answer.e2];
  const stripped = (names) => [art.strip(names.slice(0, 3)), art.strip(names.slice(3, 5))];

  it('carries six pictures in every state, each a base64 PNG of the size of its box, with no prefix', () => {
    for (const answer of all()) {
      for (const key of PICTURE_KEYS) expect(answer[key], `${answer.state} ${key}`).toMatch(/^iVBORw0KGgo[A-Za-z0-9+/]+=*$/);
      expect(PICTURE_KEYS.map((key) => sizeOf(answer[key])), answer.state).toEqual([[100, 24], [24, 24], [24, 24], [24, 24], [24, 80], [24, 52]]);
      expect(answer.logo).toBe(art.picture('lockup'));
    }
  });

  it('names one icon for every label a fact can have', () => {
    expect(WIDGET_ICONS).toEqual({
      Starts: 'calendar', 'To book': 'ticket', 'Book by': 'clock', Overdue: 'warning', Stays: 'bed', Flights: 'flight', Day: 'sun', Next: 'pin', Tomorrow: 'sunrise',
      Left: 'hourglass', Ended: 'flag', Days: 'calendar', Trip: 'suitcase', Glasses: 'glasses', 'Step 1': 'one', 'Step 2': 'two',
    });
    expect(Object.isFrozen(WIDGET_ICONS)).toBe(true);
  });

  it('puts beside each fact the icon of its label', () => {
    expect(icons(BEFORE())).toEqual(named('calendar', 'ticket', 'clock'));
    expect(icons(whole([widgetTrip()], at('2026-12-23', '09:00', SINGAPORE)))).toEqual(named('calendar', 'ticket', 'warning'));
    expect(icons(whole([withExtras((extras) => ({ ...extras, bookingChecklist: [] }))], HOME))).toEqual(named('calendar', 'bed', 'flight'));
    expect(icons(LIVE())).toEqual(named('sun', 'pin', 'hourglass'));
    expect(icons(whole([widgetTrip()], at('2027-01-20', '21:30')))).toEqual(named('sun', 'sunrise', 'hourglass'));
    expect(icons(NOT_LINKED())).toEqual(named('glasses', 'one', 'two'));
  });

  it('gives a slot with no fact the blank picture, never a missing key', () => {
    expect(icons(ENDED())).toEqual(named('flag', 'calendar', 'blank'));
    expect(icons(NO_TRIP())).toEqual(named('suitcase', 'blank', 'blank'));
    expect(icons(whole([widgetTrip()], at('2027-01-26', '22:00')))).toEqual(named('sun', 'blank', 'blank'));
    for (const answer of [ENDED(), NO_TRIP(), whole([widgetTrip()], at('2027-01-26', '22:00'))]) expect(strips(answer)).toEqual(stripped(['', '', '', '', '']));
  });

  it('draws beside each row of the expanded view the icon of its kind', () => {
    expect(strips(BEFORE())).toEqual(stripped(['flight', 'bed', 'ticket', 'ticket', 'plus']));
    expect(strips(LIVE())).toEqual(stripped(['pin', 'pin', 'pin', 'bed', 'blank']));
    expect(strips(whole([widgetTrip()], at('2027-01-20', '21:30')))).toEqual(stripped(['sunrise', 'bed', 'blank', 'blank', 'blank']));
    expect(strips(whole([widgetTrip()], at('2027-01-20', '08:00')))).toEqual(stripped(['pin', 'pin', 'pin', 'plus', 'bed']));
    expect(strips(whole([widgetTrip()], at('2027-01-18', '12:00')))[0]).toBe(art.strip(['bed', 'blank', 'blank']));
    expect(strips(NOT_LINKED())).toEqual(stripped(['one', 'two', 'blank', 'blank', 'blank']));
    const undated = whole([withExtras((extras) => ({ ...extras, flights: {}, accommodation: [], bookingChecklist: [{ group: MUST, items: [{ label: 'Tower lift' }] }] }))], HOME);
    expect(strips(undated)).toEqual(stripped(['ticket', 'blank', 'blank', 'blank', 'blank']));
  });

  it('says nothing of the trip in a picture: every one is a fixed picture or a strip of them', () => {
    const fixed = new Set(Object.keys(WIDGET_ICONS).map((label) => art.picture(WIDGET_ICONS[label])).concat(art.picture('blank'), art.picture('lockup')));
    const renamed = widgetTrip({ title: 'Another name entirely', extras: { ...widgetTrip().extras, accommodation: widgetTrip().extras.accommodation.map((stay) => ({ ...stay, name: 'Elsewhere', address: 'x' })) } });
    for (const nowMs of [HOME, at('2027-01-20', '13:02'), at('2027-01-27', '09:10')]) {
      const one = whole([widgetTrip()], nowMs);
      const two = whole([renamed], nowMs);
      for (const key of PICTURE_KEYS) expect(two[key], key).toBe(one[key]);
      for (const key of ['logo', 'i1', 'i2', 'i3']) expect(fixed.has(one[key]), key).toBe(true);
    }
  });

  it('has the same words whatever makes the pictures, and smaller pictures with a compressor', () => {
    const packed = widgetPictures({ deflate: deflateSync });
    for (const nowMs of [HOME, at('2027-01-20', '13:02'), at('2027-01-27', '09:10')]) {
      const small = whole([widgetTrip()], nowMs, { art: packed });
      expect(wordsOf(small)).toEqual(card([widgetTrip()], nowMs));
      expect(PICTURE_KEYS.map((key) => sizeOf(small[key]))).toEqual(PICTURE_KEYS.map((key) => sizeOf(whole([widgetTrip()], nowMs)[key])));
      expect(bytes(JSON.stringify(small))).toBeLessThan(2560);
    }
    expect(widgetNotLinked({ nowMs: HOME, zone: SINGAPORE, art: packed }).i1).toBe(packed.picture('glasses'));
    for (const bad of [null, 7, 'x', {}, { picture: 'x', strip: 'y' }]) expect(whole([widgetTrip()], HOME, { art: bad })).toEqual(BEFORE());
  });

  it('stays under 12 KB whole with the rows stored as they are', () => {
    for (const answer of all()) expect(bytes(JSON.stringify(answer)), answer.state).toBeLessThan(12288);
  });
});
