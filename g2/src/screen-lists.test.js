import { describe, it, expect } from 'vitest';
import { byteLength } from '../../js/lib/hud-text.js';
import { fakeMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { menuScreen, stopsScreen, daysScreen, tripsScreen } from './views.js';
import { WINTER_TRIPS } from './test-winter.js';
import { winterAt, midMorning, longDay, otherDay, beforeTrip, LOOKS, DRAWN, DOTS, VIEW, box, lines } from './test-models.js';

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
});

describe('the menu', () => {
  const spec = SCREENS.menu(midMorning(), DRAWN);

  it('is a narrow native list that takes the input, with one pick for each item', () => {
    expect(box(spec, 'list')).toMatchObject({ id: 3, kind: 'list', x: 0, y: 32, w: 236, h: 5 * 40 + 4, itemWidth: 232, capture: true });
    expect(box(spec, 'list').items).toEqual(['Next stop', 'Tomorrow', 'Stops', 'All days', 'Trips']);
    expect(spec.picks).toEqual(['next', 'nextDay', 'stops', 'days', 'trips']);
    expect(spec.name).toBe('menu');
  });

  it('shows the day in a card beside it: labelled pairs and when it was synced', () => {
    expect(box(spec, 'card')).toMatchObject({ id: 4, x: 244, y: 34, w: 330, h: 200, border: 1, borderColor: 8, radius: 10 });
    expect(lines(spec, 'cardLabels')).toEqual(['Trip', 'Day', 'Next', ' ', 'Ahead', 'Synced']);
    expect(lines(spec, 'cardValues')).toEqual(['Shinshū winter', '2 of 6   Tue 9 Feb', '10:40   In 35 min', 'Nagano to Matsumoto', '6', '10:02']);
    expect(box(spec, 'head').content).toBe('Today   Tue 9 Feb   Day 2 of 6');
    expect(box(spec, 'foot').content).toBe('Tap Open      Double tap Back');
  });

  it('on another day opens on the next day and has no next stop', () => {
    const other = SCREENS.menu(otherDay(), DRAWN);
    expect(other.picks).toEqual(['nextDay', 'stops', 'days', 'trips']);
    expect(box(other, 'list')).toMatchObject({ h: 4 * 40 + 4, items: ['Next day', 'Stops', 'All days', 'Trips'] });
    expect(lines(other, 'cardLabels')).toEqual(['Trip', 'Day', 'Synced']);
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
    expect(box(spec, 'head').content).toBe('Today   Tue 9 Feb   Stops 8');
    // Without pips (dots mode) the header says the day of the trip itself.
    expect(box(SCREENS.stops(midMorning(), DOTS), 'head').content).toBe('Today   Tue 9 Feb   Day 2 of 6   Stops 8');
    expect(box(spec, 'list')).toMatchObject({ x: 0, y: 32, w: 576, h: 204, itemWidth: 572, capture: true });
    expect(box(spec, 'list').items.slice(0, 2)).toEqual(['Check out, Nagano Station Inn', '10:40  Nagano to Matsumoto, JR Central']);
    expect(spec.picks).toEqual(['checkout:0', 'train:b2', 'stop:b3', 'stop:b4', 'stop:b5', 'checkin:1', 'send:0', 'stop:b1']);
    expect(box(spec, 'foot').content).toBe('Tap Open      Double tap Back      Ahead 6      Earlier 2');
  });

  it('a row that has passed starts with Earlier, so it cannot be read as one ahead', () => {
    expect(box(spec, 'list').items.slice(-2)).toEqual(['Earlier  08:30  Luggage, Send by 08:30', 'Earlier  09:00  Zenkō-ji morning visit']);
    expect(box(SCREENS.stops(otherDay(), DRAWN), 'list').items.some((entry) => entry.startsWith('Earlier'))).toBe(false);
  });

  it('on another day counts nothing as ahead or earlier', () => {
    expect(box(SCREENS.stops(otherDay(), DRAWN), 'foot').content).toBe('Tap Open      Double tap Back');
  });

  it('a day without rows has one labelled line in place of the list', () => {
    const empty = stopsScreen(winterAt('2027-02-09', '10:05', { trip: { itinerary_days: [], extras: {} } }), VIEW, fakeMeasure, DRAWN);
    expect(box(empty, 'list')).toMatchObject({ kind: 'text', content: 'Stops   None', capture: true });
    expect(empty.picks).toEqual([]);
    expect(specProblems(empty, fakeMeasure)).toEqual([]);
  });
});

describe('the days', () => {
  it('lists today first, then the days after it, then the days before', () => {
    const spec = SCREENS.days(midMorning(), DRAWN);
    expect(box(spec, 'head').content).toBe('Days 6   Shinshū winter');
    expect(box(spec, 'list').items).toEqual([
      'Today  Tue 9 Feb  Nagano to Matsumoto', 'Day 3  Wed 10 Feb  Kamikōchi gateway and Azumino', 'Day 4  Thu 11 Feb  Snow monkeys and Shibu Onsen',
      'Day 5  Fri 12 Feb  Nozawa Onsen', 'Day 6  Sat 13 Feb  Back to Tokyo', 'Day 1  Mon 8 Feb  Arrive Nagano',
    ]);
    expect(spec.picks).toEqual(['2027-02-09', '2027-02-10', '2027-02-11', '2027-02-12', '2027-02-13', '2027-02-08']);
    expect(box(spec, 'foot').content).toBe('Tap Open day      Double tap Back');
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
    expect(box(spec, 'head').content).toBe('Trips   4');
    expect(box(spec, 'list').items).toEqual(['Shinshū winter  8 Feb  Day 2 of 6', 'Kyūshū spring  3 Apr  In 53 days', 'Taipei long weekend  21 May  In 101 days', 'Busan new year  30 Dec  Ended 3 Jan']);
    expect(spec.picks).toEqual(WINTER_TRIPS.map((trip) => trip.id));
    expect(box(spec, 'foot').content).toBe('Tap Show trip      Double tap Back      Synced 10:02');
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
    expect(box(spec, 'foot').content).toBe('Tap Show trip      Double tap Back      Sync failed');
    const none = tripsScreen(fixed, { syncing: true }, fakeMeasure, DOTS);
    expect(box(none, 'list')).toMatchObject({ kind: 'text', content: 'Trips   None' });
    expect(box(none, 'head').content).toBe('Trips   0');
    expect(specProblems(none, fakeMeasure)).toEqual([]);
  });
});
