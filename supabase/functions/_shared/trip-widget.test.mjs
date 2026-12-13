// The Dashboard card of the glasses, phase by phase. Invented trips only.
import { describe, it, expect } from 'vitest';
import { WIDGET_KEYS, WIDGET_VERSION, widgetAnswer, widgetNotLinked } from './trip-widget.mjs';
import { MUST, SINGAPORE, WIDGET_TRIP_ID, at, widgetTrip, withExtras } from './trip-widget.test-kit.mjs';

const HOME = at('2026-12-13', '14:05', SINGAPORE);
const card = (trips, nowMs, more = {}) => widgetAnswer(trips, { nowMs, zone: SINGAPORE, ...more });
const pairs = (answer) => [[answer.k1, answer.v1], [answer.k2, answer.v2], [answer.k3, answer.v3]];
const rowsOf = (answer) => [answer.r1, answer.r2, answer.r3, answer.r4, answer.r5];
const BLANKS = { k1: ' ', v1: ' ', k2: ' ', v2: ' ', k3: ' ', v3: ' ', facts: ' ', r1: ' ', r2: ' ', r3: ' ', r4: ' ', r5: ' ' };

describe('the shape of the answer', () => {
  it('always carries every key, in one order, each a string with something in it', () => {
    expect(WIDGET_VERSION).toBe(1);
    expect(WIDGET_KEYS).toEqual(['v', 'state', 'title', 'k1', 'v1', 'k2', 'v2', 'k3', 'v3', 'facts', 'r1', 'r2', 'r3', 'r4', 'r5', 'asof']);
    const answers = [card([widgetTrip()], HOME), card([widgetTrip()], at('2027-01-20', '13:02')), card([widgetTrip()], at('2027-01-27', '09:10')), card([], HOME), widgetNotLinked({ nowMs: HOME, zone: SINGAPORE })];
    for (const answer of answers) {
      expect(Object.keys(answer)).toEqual(WIDGET_KEYS);
      expect(answer.v).toBe(1);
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
      v: 1, state: 'upcoming', title: 'Northern Lakes Winter',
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
    expect(bare).toEqual({ v: 1, state: 'upcoming', title: 'Northern Lakes Winter', ...BLANKS, k1: 'Starts', v1: 'In 31 days   Wed 13 Jan', facts: 'In 31 days   Wed 13 Jan', asof: 'As of 14:05 Sun 13 Dec' });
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
      v: 1, state: 'live', title: 'Northern Lakes Winter',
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
    expect(last).toEqual({ v: 1, state: 'live', title: 'Northern Lakes Winter', ...BLANKS, k1: 'Day', v1: '14 of 14   Tue 26 Jan', facts: 'Day 14 of 14   Tue 26 Jan', asof: 'As of 22:00 Tue 26 Jan' });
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
      v: 1, state: 'ended', title: 'Northern Lakes Winter', ...BLANKS,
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
    const none = { v: 1, state: 'no-trip', title: 'Trippy', ...BLANKS, k1: 'Trip', v1: 'None upcoming', facts: 'Trip   None upcoming', asof: 'As of 14:05 Sun 13 Dec' };
    expect(card([], HOME)).toEqual(none);
    for (const trips of [null, undefined, 'x', [null, 7], [widgetTrip({ status: 'generating' })], [widgetTrip({ start_date: null })], [widgetTrip({ wizard_state: { compareOf: 'x' } })]]) {
      expect(card(trips, HOME)).toEqual(none);
    }
  });
});

describe('not linked', () => {
  it('shows the two steps, with no trip in it', () => {
    expect(widgetNotLinked({ nowMs: HOME, zone: SINGAPORE })).toEqual({
      v: 1, state: 'not-linked', title: 'Trippy',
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
