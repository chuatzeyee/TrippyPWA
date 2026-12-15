import { describe, it, expect } from 'vitest';
import { fakeMeasure, shapedMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { ICON, SEP, WORDS } from './words.js';
import { daysScreen, tripsScreen } from './views.js';
import { WINTER_TRIPS } from './test-winter.js';
import { winterAt, midMorning, longDay, otherDay, beforeTrip, LOOKS, DRAWN, DOTS, VIEW, box, lines, headParts, rowsOf, picture } from './test-models.js';

const LIST_FOOT = `${ICON.swipe} Move${SEP}${ICON.tap} Open${SEP}${ICON.double} Back`;
// The name column is as wide as the widest of the four invented names needs, the others follow it.
const TRIP_COLUMNS = [[29, 201], [236, 84], [324, 248]];
const NO_TAP_FOOT = `${ICON.swipe} Move${SEP}${ICON.double} Back`;

const MODELS = { midMorning, longDay, otherDay, beforeTrip, night: () => winterAt('2027-02-09', '23:30'), lastDay: () => winterAt('2027-02-13', '09:00') };
const LONG_TRIPS = Array.from({ length: 20 }, (unused, n) => ({
  id: `trip-${n}`, title: `${n % 2 ? 'Kyūshū の春 九州一周' : 'A journey with a name that is far longer than one line of the list'} ${n}`,
  start: '21 May', state: n % 3 ? 'In 101 days' : 'Not stored', phase: 'upcoming', shown: false, stored: false, openable: n % 3 !== 0,
}));
const SCREENS = {
  days: (model, look, view = VIEW) => daysScreen(model, view, fakeMeasure, look),
  trips: (model, look, view = VIEW) => tripsScreen(model, { ...view, trips: WINTER_TRIPS }, fakeMeasure, look),
  manyTrips: (model, look, view = VIEW) => tripsScreen(model, { ...view, trips: LONG_TRIPS }, fakeMeasure, look),
};
const names = (spec) => spec.containers.map((entry) => entry.name);

describe('the limits of the display', () => {
  it('holds on every list screen, in both rail modes, dim on and off, at every focus', () => {
    for (const [screen, make] of Object.entries(SCREENS)) {
      for (const [name, model] of Object.entries(MODELS)) {
        for (const look of LOOKS) {
          for (const focus of [undefined, 0, 3, 7, 8, 19]) expect([screen, name, look.rail, focus, specProblems(make(model(), look, { ...VIEW, focus }), fakeMeasure)]).toEqual([screen, name, look.rail, focus, []]);
        }
      }
    }
  });

  it('is seven texts, none of them a native list', () => {
    for (const [screen, make] of Object.entries(SCREENS)) {
      const spec = make(midMorning(), DRAWN);
      expect(spec.containers.every((entry) => entry.kind === 'text')).toBe(true);
      expect([screen, names(spec)]).toEqual([screen, ['head', 'clock', 'focus', 'col0', 'col1', 'col2', 'foot']]);
    }
  });

  it('takes the input in the first column alone, which never holds more than eight lines in its box of eight', () => {
    for (const [screen, make] of Object.entries(SCREENS)) {
      for (const focus of [0, 5, 12, 19]) {
        const spec = make(longDay(), DRAWN, { ...VIEW, focus });
        expect([screen, spec.containers.filter((entry) => entry.capture).map((entry) => entry.name)]).toEqual([screen, ['col0']]);
        for (const name of ['focus', 'col0', 'col1', 'col2'].filter((entry) => box(spec, entry))) {
          expect([screen, name, lines(spec, name).length]).toEqual([screen, name, 8]);
          expect(box(spec, name)).toMatchObject({ y: 30, h: 216 });
        }
      }
    }
  });

  it('has the logo and the status picture, and no picture in dots mode', () => {
    for (const [screen, make] of Object.entries(SCREENS)) {
      expect(make(midMorning(), DOTS).images).toEqual([]);
      expect([screen, make(midMorning(), DRAWN).images.map((image) => image.name)]).toEqual([screen, ['logo', 'status']]);
    }
  });

  it('has the sync mark alone beside the clock: Days and Trips have no pips', () => {
    for (const model of Object.values(MODELS)) {
      for (const screen of ['days', 'trips']) expect(picture(SCREENS[screen](model(), DRAWN), 'status')).toMatchObject({ x: 486, w: 20 });
    }
  });

  it('starts every header with Trippy in dots mode, the sync mark before the time', () => {
    for (const make of Object.values(SCREENS)) {
      const spec = make(midMorning(), DOTS);
      expect(headParts(spec)[0]).toBe('Trippy');
      expect(box(spec, 'clock').content).toBe(`${ICON.sync} 10:05`);
    }
  });

  it('ends every list with the same three hints, and says nothing of sync', () => {
    for (const [screen, make] of Object.entries(SCREENS)) {
      for (const [name, model] of Object.entries(MODELS)) {
        for (const view of [VIEW, { ...VIEW, syncing: true }]) {
          const words = box(make(model(), DRAWN, view), 'foot').content;
          // The first of the many invented trips cannot be opened: no tap hint while it is in focus.
          expect([screen, name, words.startsWith(screen === 'manyTrips' ? NO_TAP_FOOT : LIST_FOOT)]).toEqual([screen, name, true]);
          expect(words).not.toMatch(/Sync|Swipe|Tap|Home|Exit/);
        }
      }
    }
    const offline = winterAt('2027-02-10', '09:00', { syncFailed: true });
    expect(box(SCREENS.trips(offline, DRAWN), 'foot').content).toBe(LIST_FOOT);
    expect(picture(SCREENS.trips(offline, DRAWN), 'status').ops.at(-1).rows).not.toBe(picture(SCREENS.trips(midMorning(), DRAWN), 'status').ops.at(-1).rows);
  });
});

describe('the days', () => {
  it('lists the days in plain order in three columns, the row of today leading with Today', () => {
    const spec = SCREENS.days(midMorning(), DRAWN);
    expect(headParts(spec)).toEqual(['Days 6', 'Shinshū winter']);
    expect([box(spec, 'col0'), box(spec, 'col1'), box(spec, 'col2')].map(({ x, w }) => [x, w])).toEqual([[29, 75], [110, 124], [240, 332]]);
    expect(rowsOf(spec)).toEqual([
      'Day 1  Mon 8 Feb  Arrive Nagano', 'Today  Tue 9 Feb  Nagano to Matsumoto', 'Day 3  Wed 10 Feb  Kamikōchi gateway and Azumino',
      'Day 4  Thu 11 Feb  Snow monkeys and Shibu Onsen', 'Day 5  Fri 12 Feb  Nozawa Onsen', 'Day 6  Sat 13 Feb  Back to Tokyo',
    ]);
    expect(spec.picks).toEqual(['2027-02-08', '2027-02-09', '2027-02-10', '2027-02-11', '2027-02-12', '2027-02-13']);
    expect(box(spec, 'foot').content).toBe(LIST_FOOT);
  });

  it('opens on the day on screen, and keeps a focus it is given', () => {
    expect(SCREENS.days(midMorning(), DRAWN).focus).toBe(1);
    expect(lines(SCREENS.days(midMorning(), DRAWN), 'focus')[1]).toBe(`${ICON.focus} Today`);
    expect(SCREENS.days(otherDay(), DRAWN).focus).toBe(3);
    expect(SCREENS.days(otherDay(), DRAWN, { ...VIEW, focus: 5 }).focus).toBe(5);
    expect(SCREENS.days(otherDay(), DRAWN, { ...VIEW, focus: 0 }).focus).toBe(0);
  });

  it('fits a long trip title to the room before the sync mark', () => {
    const spec = daysScreen(winterAt('2027-02-09', '10:05', { trip: { title: 'A winter trip with a name much longer than the header of the glasses has room for' } }), VIEW, fakeMeasure, DRAWN);
    expect(headParts(spec)[1].startsWith('A winter trip with a name')).toBe(true);
    expect(box(spec, 'head').x + box(spec, 'head').w).toBeLessThanOrEqual(picture(spec, 'status').x);
  });

  it('cuts the title of the day, never the day or the date', () => {
    const title = '渋温泉 九湯めぐり and the long forest path to the pools of the snow monkeys';
    const days = Array.from({ length: 6 }, (unused, n) => ({ id: `x${n}`, day_number: n + 1, date: `2027-02-${String(8 + n).padStart(2, '0')}`, title, activities: [] }));
    const spec = daysScreen(winterAt('2027-02-09', '10:05', { trip: { itinerary_days: days } }), VIEW, fakeMeasure, DRAWN);
    for (const entry of rowsOf(spec)) expect(entry).toMatch(/^(Today|Day \d) {2}\w{3} \d+ Feb {2}渋温泉 九湯めぐり and the long/);
    for (const line of lines(spec, 'col2').slice(0, 6)) expect(fakeMeasure.width(line)).toBeLessThanOrEqual(332 - 8);
  });
});

describe('the trips', () => {
  it('stands in three columns: the name, the first day and where each trip stands', () => {
    const spec = SCREENS.trips(midMorning(), DRAWN);
    expect(headParts(spec)).toEqual(['Trips 4', 'Shinshū winter']);
    expect([box(spec, 'col0'), box(spec, 'col1'), box(spec, 'col2')].map(({ x, w }) => [x, w])).toEqual(TRIP_COLUMNS);
    expect(lines(spec, 'focus')[0]).toBe(`${ICON.focus} Shinshū winter`);
    expect(lines(spec, 'col0').slice(0, 4)).toEqual([' ', 'Kyūshū spring', 'Taipei long weekend', 'Busan new year']);
    expect(lines(spec, 'col1').slice(0, 4)).toEqual(['8 Feb', '3 Apr', '21 May', '30 Dec']);
    expect(lines(spec, 'col2').slice(0, 4)).toEqual(['Day 2 of 6', 'In 53 days', 'In 101 days', 'Ended 3 Jan']);
    expect(spec.picks).toEqual(WINTER_TRIPS.map((trip) => trip.id));
    expect(box(spec, 'foot').content).toBe(LIST_FOOT);
  });

  it('cuts a long name at a whole word and keeps the date and the state whole, a Japanese name kept', () => {
    const spec = tripsScreen(midMorning(), { ...VIEW, trips: LONG_TRIPS }, shapedMeasure, DRAWN);
    expect(spec.picks).toHaveLength(20);
    expect(lines(spec, 'focus')[0]).toBe(`${ICON.focus} A journey with a name that is`);
    expect(lines(spec, 'col0')[1]).toBe('Kyūshū の春 九州一周 1');
    expect(lines(spec, 'col1')).toEqual(Array(8).fill('21 May'));
    expect(lines(spec, 'col2').slice(0, 3)).toEqual(['Not stored', 'In 101 days', 'In 101 days']);
    for (const line of [...lines(spec, 'col0'), lines(spec, 'focus')[0].slice(2)]) expect(shapedMeasure.width(line)).toBeLessThanOrEqual(301 - 8);
  });

  it('narrows the name column to the widest name, the same on every page, and never past its full width', () => {
    const widths = (spec) => [box(spec, 'col0'), box(spec, 'col1'), box(spec, 'col2')].map(({ x, w }) => [x, w]);
    const short = WINTER_TRIPS.map((trip) => ({ ...trip, title: 'Oslo' }));
    expect(widths(tripsScreen(midMorning(), { ...VIEW, trips: short }, fakeMeasure, DRAWN))).toEqual([[29, 141], [176, 84], [264, 308]]);
    expect(widths(SCREENS.manyTrips(midMorning(), DRAWN))).toEqual([[29, 301], [336, 84], [424, 148]]);
    expect(widths(SCREENS.manyTrips(midMorning(), DRAWN, { ...VIEW, focus: 19 }))).toEqual(widths(SCREENS.manyTrips(midMorning(), DRAWN)));
  });

  it('leaves the tap hint out while the trip in focus cannot be opened, and only then', () => {
    const offline = WINTER_TRIPS.map((trip, i) => (i === 2 ? { ...trip, state: 'Not stored', openable: false } : trip));
    const at = (focus) => box(tripsScreen(midMorning(), { ...VIEW, trips: offline, focus }, fakeMeasure, DRAWN), 'foot').content;
    expect([at(1), at(2), at(3)]).toEqual([LIST_FOOT, NO_TAP_FOOT, LIST_FOOT]);
  });

  it('turns by pages of eight: twenty trips are three pages, the last with four rows', () => {
    const at = (focus) => SCREENS.manyTrips(midMorning(), DRAWN, { ...VIEW, focus });
    expect(box(at(0), 'foot').content).toBe(`${NO_TAP_FOOT}${SEP}Page 1 of 3`);
    expect(box(at(8), 'foot').content).toBe(`${LIST_FOOT}${SEP}Page 2 of 3`);
    expect(rowsOf(at(19))).toHaveLength(4);
    expect(lines(at(19), 'focus')[3].startsWith(ICON.focus)).toBe(true);
    expect(at(40).focus).toBe(19);
    const changed = at(8).containers.filter((entry, i) => JSON.stringify(entry) !== JSON.stringify(at(7).containers[i])).map((entry) => entry.name);
    // The dates of these invented trips are all the same, so the date column has nothing to change.
    expect(changed).toEqual(['focus', 'col0', 'col2', 'foot']);
  });

  it('works from a model with no trip at all, and with no trips', () => {
    const fixed = { state: 'no-trip', clock: '10:05', synced: '', syncFailed: true, pips: null, fixed: [] };
    const spec = tripsScreen(fixed, { syncing: false, trips: WINTER_TRIPS }, fakeMeasure, DRAWN);
    expect(specProblems(spec, fakeMeasure)).toEqual([]);
    expect(box(spec, 'foot').content).toBe(LIST_FOOT);
    expect(headParts(spec)).toEqual(['Trips 4', 'Shinshū winter']);
    const none = tripsScreen(fixed, { syncing: true }, fakeMeasure, DOTS);
    expect(rowsOf(none)).toEqual(['None']);
    expect(headParts(none)).toEqual(['Trippy', 'Trips 0']);
    expect(box(none, 'clock').content).toBe(`${ICON.syncBroken} 10:05`);
    expect(specProblems(none, fakeMeasure)).toEqual([]);
    expect(WORDS.none).toBe('None');
  });
});
