import { describe, it, expect } from 'vitest';
import { byteLength } from '../../js/lib/hud-text.js';
import { fakeMeasure, shapedMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { menuScreen, stopsScreen, daysScreen, tripsScreen } from './views.js';
import { WINTER_TRIPS } from './test-winter.js';
import { winterAt, midMorning, longDay, otherDay, beforeTrip, LOOKS, DRAWN, DOTS, VIEW, box, lines, headParts } from './test-models.js';

const LIST_FOOT = 'Swipe Move   Tap Open   Double tap Back';

const MODELS = { midMorning, longDay, otherDay, beforeTrip, night: () => winterAt('2027-02-09', '23:30'), lastDay: () => winterAt('2027-02-13', '09:00') };
const LONG_TRIPS = Array.from({ length: 20 }, (unused, n) => ({
  id: `trip-${n}`, title: `${n % 2 ? 'Kyūshū の春 九州一周' : 'A journey with a name that is far longer than one line of the list'} ${n}`,
  start: '21 May', state: n % 3 ? 'In 101 days' : 'Not stored', phase: 'upcoming', shown: false, stored: false, openable: n % 3 !== 0,
}));
const SCREENS = {
  menu: (model, look) => menuScreen(model, VIEW, fakeMeasure, look),
  stops: (model, look) => stopsScreen(model, VIEW, fakeMeasure, look),
  days: (model, look) => daysScreen(model, VIEW, fakeMeasure, look),
  trips: (model, look) => tripsScreen(model, { ...VIEW, trips: WINTER_TRIPS }, fakeMeasure, look),
  manyTrips: (model, look) => tripsScreen(model, { ...VIEW, trips: LONG_TRIPS }, fakeMeasure, look),
};

describe('the limits of the display', () => {
  it('holds on every list screen, in both rail modes, dim on and off', () => {
    for (const [screen, make] of Object.entries(SCREENS)) {
      for (const [name, model] of Object.entries(MODELS)) {
        for (const look of LOOKS) expect([screen, name, look.rail, specProblems(make(model(), look), fakeMeasure)]).toEqual([screen, name, look.rail, []]);
      }
    }
  });

  it('fits every item to 520 px and 63 bytes, so the firmware adds no dots of its own', () => {
    const items = Object.values(SCREENS).flatMap((make) => make(longDay(), DRAWN).containers.filter((entry) => entry.kind === 'list').flatMap((entry) => entry.items));
    expect(items.length).toBeGreaterThan(40);
    expect(Math.max(...items.map(byteLength))).toBeLessThanOrEqual(63);
    expect(Math.max(...items.map(fakeMeasure.width))).toBeLessThanOrEqual(520);
    expect(items.filter((entry) => entry.includes('.'.repeat(3)) || entry.includes('\u2026'))).toEqual([]);
  });

  it('has the pips as its only image, and none in dots mode or on Trips', () => {
    for (const [screen, make] of Object.entries(SCREENS)) {
      expect(make(midMorning(), DOTS).images).toEqual([]);
      expect(make(midMorning(), DRAWN).images.map((image) => image.name)).toEqual(/trips/i.test(screen) ? [] : ['pips']);
    }
  });

  it('keeps the pips at the same place on every screen of a trip', () => {
    for (const screen of ['menu', 'stops', 'days']) {
      for (const model of Object.values(MODELS)) expect(SCREENS[screen](model(), DRAWN).images[0]).toMatchObject({ x: 382, w: 122 });
    }
  });

  it('ends every list with the same three hints, and with none of the old ones', () => {
    for (const [screen, make] of Object.entries(SCREENS)) {
      for (const [name, model] of Object.entries(MODELS)) {
        const words = box(make(model(), DRAWN), 'foot').content;
        expect([screen, name, words.startsWith(LIST_FOOT)]).toEqual([screen, name, true]);
        expect(words).not.toMatch(/Tap Open day|Tap Show trip|Double tap Today|Double tap Home|Double tap Exit/);
      }
    }
  });
});

describe('the menu', () => {
  const spec = SCREENS.menu(midMorning(), DRAWN);

  it('is a narrow native list that takes the input, with one pick for each item', () => {
    expect(box(spec, 'list')).toMatchObject({ id: 3, kind: 'list', x: 0, y: 32, w: 236, h: 4 * 40 + 4, itemWidth: 232, capture: true });
    expect(box(spec, 'list').items).toEqual(['Next stop', 'Stops', 'All days', 'Trips']);
    expect(spec.picks).toEqual(['next', 'stops', 'days', 'trips']);
    expect(spec.name).toBe('menu');
  });

  it('shows the day in a card beside it: labelled pairs and when it was synced', () => {
    expect(box(spec, 'card')).toMatchObject({ id: 4, x: 244, y: 34, w: 330, h: 200, border: 1, borderColor: 8, radius: 10 });
    expect(lines(spec, 'cardLabels')).toEqual(['Trip', 'Day', 'Next', ' ', 'Ahead', 'Synced']);
    expect(lines(spec, 'cardValues')).toEqual(['Shinshū winter', '2 of 6   Tue 9 Feb', '10:40   In 35 min', 'Nagano to Matsumoto', '6', '10:02']);
    expect(headParts(spec)).toEqual(['Menu', 'Tue 9 Feb', 'Day 2 of 6']);
    expect(box(spec, 'foot').content).toBe(LIST_FOOT);
  });

  it('on another day opens on Home, and is headed with the day it acts on', () => {
    const other = SCREENS.menu(otherDay(), DRAWN);
    expect(other.picks).toEqual(['home', 'stops', 'days', 'trips']);
    expect(box(other, 'list')).toMatchObject({ h: 4 * 40 + 4, items: ['Home', 'Stops', 'All days', 'Trips'] });
    expect(lines(other, 'cardLabels')).toEqual(['Trip', 'Day', 'Synced']);
    expect(headParts(other)).toEqual(['Menu', 'Thu 11 Feb', 'Day 4 of 6']);
  });

  it('on a page of today that is not Home opens on Home too, and on Home itself on the next stop', () => {
    const at = (page) => menuScreen(longDay(), { ...VIEW, page }, fakeMeasure, DRAWN).picks;
    expect([0, 2].map(at)).toEqual([['home', 'stops', 'days', 'trips'], ['home', 'stops', 'days', 'trips']]);
    expect(at(1)).toEqual(['next', 'stops', 'days', 'trips']);
    expect(at(null)).toEqual(['next', 'stops', 'days', 'trips']);
    expect(SCREENS.menu(beforeTrip(), DRAWN).picks).toEqual(['stops', 'days', 'trips']);
  });

  it('a minute later only the card values differ', () => {
    const later = SCREENS.menu(winterAt('2027-02-09', '10:06'), DRAWN);
    const changed = later.containers.filter((entry, i) => JSON.stringify(entry) !== JSON.stringify(spec.containers[i])).map((entry) => entry.name);
    expect(changed).toEqual(['clock', 'cardValues']);
    expect(later.images).toEqual(spec.images);
  });
});

describe('the stops', () => {
  const spec = SCREENS.stops(midMorning(), DRAWN);

  it('lists the open rows first, with the key of each row as its pick', () => {
    // The same header in both rail modes: the count first, then the day it belongs to.
    expect(headParts(spec)).toEqual(['Stops 8', 'Tue 9 Feb', 'Day 2 of 6']);
    expect(headParts(SCREENS.stops(midMorning(), DOTS))).toEqual(['Stops 8', 'Tue 9 Feb', 'Day 2 of 6']);
    expect(box(spec, 'list')).toMatchObject({ x: 0, y: 32, w: 576, h: 204, itemWidth: 572, capture: true });
    expect(box(spec, 'list').items.slice(0, 2)).toEqual(['Check out, Nagano Station Inn', '10:40  Nagano to Matsumoto, JR Central']);
    expect(spec.picks).toEqual(['checkout:0', 'train:b2', 'stop:b3', 'stop:b4', 'stop:b5', 'checkin:1', 'send:0', 'stop:b1']);
    expect(box(spec, 'foot').content).toBe(`${LIST_FOOT}   Ahead 6   Earlier 2`);
  });

  it('a row that has passed starts with Earlier, so it cannot be read as one ahead', () => {
    expect(box(spec, 'list').items.slice(-2)).toEqual(['Earlier  08:30  Luggage, Send by 08:30', 'Earlier  09:00  Zenkō-ji morning visit']);
    expect(box(SCREENS.stops(otherDay(), DRAWN), 'list').items.some((entry) => entry.startsWith('Earlier'))).toBe(false);
  });

  it('on another day counts nothing as ahead or earlier', () => {
    expect(box(SCREENS.stops(otherDay(), DRAWN), 'foot').content).toBe(LIST_FOOT);
  });

  it('a day without rows has one labelled line in place of the list', () => {
    const empty = stopsScreen(winterAt('2027-02-09', '10:05', { trip: { itinerary_days: [], extras: {} } }), VIEW, fakeMeasure, DRAWN);
    expect(box(empty, 'list')).toMatchObject({ kind: 'text', content: 'Stops   None', capture: true });
    expect(empty.picks).toEqual([]);
    expect(specProblems(empty, fakeMeasure)).toEqual([]);
  });
});

describe('the days', () => {
  it('lists the days in plain order, the row of today leading with Today', () => {
    const spec = SCREENS.days(midMorning(), DRAWN);
    expect(headParts(spec)).toEqual(['Days 6', 'Shinshū winter']);
    expect(box(spec, 'list').items).toEqual([
      'Day 1  Mon 8 Feb  Arrive Nagano', 'Today  Tue 9 Feb  Nagano to Matsumoto', 'Day 3  Wed 10 Feb  Kamikōchi gateway and Azumino',
      'Day 4  Thu 11 Feb  Snow monkeys and Shibu Onsen', 'Day 5  Fri 12 Feb  Nozawa Onsen', 'Day 6  Sat 13 Feb  Back to Tokyo',
    ]);
    expect(spec.picks).toEqual(['2027-02-08', '2027-02-09', '2027-02-10', '2027-02-11', '2027-02-12', '2027-02-13']);
    expect(box(spec, 'foot').content).toBe(LIST_FOOT);
  });

  it('fits a long trip title to the room before the pips', () => {
    const spec = daysScreen(winterAt('2027-02-09', '10:05', { trip: { title: 'A winter trip with a name much longer than the header of the glasses has room for' } }), VIEW, fakeMeasure, DRAWN);
    expect(headParts(spec)[1]).toBe('A winter trip with a name');
    expect(box(spec, 'head').x + box(spec, 'head').w).toBeLessThanOrEqual(spec.images[0].x);
  });

  it('cuts the title of the day, never the day or the date', () => {
    const title = '渋温泉 九湯めぐり and the long forest path to the pools of the snow monkeys';
    const days = Array.from({ length: 6 }, (unused, n) => ({ id: `x${n}`, day_number: n + 1, date: `2027-02-${String(8 + n).padStart(2, '0')}`, title, activities: [] }));
    const spec = daysScreen(winterAt('2027-02-09', '10:05', { trip: { itinerary_days: days } }), VIEW, fakeMeasure, DRAWN);
    for (const entry of box(spec, 'list').items) {
      expect(entry).toMatch(/^(Today|Day \d)  \w{3} \d+ Feb  渋温泉/);
      expect(byteLength(entry)).toBeLessThanOrEqual(63);
    }
  });
});

describe('the trips', () => {
  it('lists the title, the first day and where each trip stands', () => {
    const spec = SCREENS.trips(midMorning(), DRAWN);
    expect(headParts(spec)).toEqual(['Trips 4', 'Shinshū winter']);
    expect(box(spec, 'list').items).toEqual(['Shinshū winter  8 Feb  Day 2 of 6', 'Kyūshū spring  3 Apr  In 53 days', 'Taipei long weekend  21 May  In 101 days', 'Busan new year  30 Dec  Ended 3 Jan']);
    expect(spec.picks).toEqual(WINTER_TRIPS.map((trip) => trip.id));
    expect(box(spec, 'foot').content).toBe(`${LIST_FOOT}   Synced 10:02`);
  });

  it('offline with a read from an earlier day: when it was read gives way, Sync failed never does', () => {
    const offline = winterAt('2027-02-10', '09:00', { syncFailed: true });
    const foot = (view) => box(tripsScreen(offline, { syncing: false, trips: WINTER_TRIPS, ...view }, shapedMeasure, DRAWN), 'foot').content;
    expect(foot({ synced: '10:05' })).toBe('Tap Open   Double tap Back   Sync failed   Synced 10:05');
    expect(foot({ synced: 'Tue 9 Feb 10:05' })).toBe('Tap Open   Double tap Back   Sync failed');
    expect(foot({ synced: 'Tue 9 Feb 10:05', syncing: true })).toBe(`${LIST_FOOT}   Syncing`);
  });

  it('cuts the title first and keeps the date and the state', () => {
    const spec = SCREENS.manyTrips(midMorning(), DRAWN);
    expect(box(spec, 'list').items).toHaveLength(20);
    for (const entry of box(spec, 'list').items) expect(entry).toMatch(/ {2}21 May {2}(In 101 days|Not stored)$/);
  });

  it('works from a model with no trip at all, and with no trips', () => {
    const fixed = { state: 'no-trip', clock: '10:05', synced: '', syncFailed: true, pips: null, fixed: [] };
    const spec = tripsScreen(fixed, { syncing: false, trips: WINTER_TRIPS }, fakeMeasure, DRAWN);
    expect(specProblems(spec, fakeMeasure)).toEqual([]);
    expect(box(spec, 'foot').content).toBe(`${LIST_FOOT}   Sync failed`);
    expect(headParts(spec)).toEqual(['Trips 4', 'Shinshū winter']);
    const none = tripsScreen(fixed, { syncing: true }, fakeMeasure, DOTS);
    expect(box(none, 'list')).toMatchObject({ kind: 'text', content: 'Trips   None' });
    expect(headParts(none)).toEqual(['Trips 0']);
    expect(specProblems(none, fakeMeasure)).toEqual([]);
  });
});
