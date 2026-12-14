import { describe, it, expect } from 'vitest';
import { fakeMeasure, shapedMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { ICON, SEP, WORDS } from './words.js';
import { menuScreen, stopsScreen, daysScreen, tripsScreen } from './views.js';
import { WINTER_TRIPS } from './test-winter.js';
import { cardIconOps } from './art-card.js';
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
  menu: (model, look, view = VIEW) => menuScreen(model, view, fakeMeasure, look),
  stops: (model, look, view = VIEW) => stopsScreen(model, view, fakeMeasure, look),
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

  it('is seven texts (eight on the menu without pictures, where the card has its words), none of them a native list', () => {
    for (const [screen, make] of Object.entries(SCREENS)) {
      const spec = make(midMorning(), DRAWN);
      expect(spec.containers.every((entry) => entry.kind === 'text')).toBe(true);
      expect([screen, names(spec)]).toEqual([screen, screen === 'menu'
        ? ['head', 'clock', 'focus', 'col0', 'card', 'cardValues', 'foot']
        : ['head', 'clock', 'focus', 'col0', 'col1', 'col2', 'foot']]);
    }
    expect(names(SCREENS.menu(midMorning(), DOTS))).toEqual(['head', 'clock', 'focus', 'col0', 'card', 'cardLabels', 'cardValues', 'foot']);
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

  it('has the logo and the status picture (the menu its card icons too), and no picture in dots mode', () => {
    for (const [screen, make] of Object.entries(SCREENS)) {
      expect(make(midMorning(), DOTS).images).toEqual([]);
      const pictures = screen === 'menu' ? ['logo', 'status', 'cardIconsA', 'cardIconsB'] : ['logo', 'status'];
      expect([screen, make(midMorning(), DRAWN).images.map((image) => image.name)]).toEqual([screen, pictures]);
    }
  });

  it('keeps the pips on the menu and the stops, and the sync mark alone on Days and Trips', () => {
    for (const model of Object.values(MODELS)) {
      for (const screen of ['menu', 'stops']) expect(picture(SCREENS[screen](model(), DRAWN), 'status')).toMatchObject({ x: 382, w: 124 });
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

describe('the menu', () => {
  const spec = SCREENS.menu(midMorning(), DRAWN);

  it('is one narrow column with the focus on its first item, and one pick for each item', () => {
    expect(box(spec, 'col0')).toMatchObject({ id: 4, kind: 'text', x: 29, y: 30, w: 205, h: 216, capture: true, color: 2 });
    expect(box(spec, 'focus')).toMatchObject({ id: 3, x: 4, y: 30, w: 230, h: 216, capture: false, color: 4 });
    expect(lines(spec, 'focus')[0]).toBe(`${ICON.focus} Next stop`);
    expect(lines(spec, 'col0').slice(0, 4)).toEqual([' ', 'Stops', 'All days', 'Trips']);
    expect(rowsOf(spec)).toEqual(['Next stop', 'Stops', 'All days', 'Trips']);
    expect(spec.picks).toEqual(['next', 'stops', 'days', 'trips']);
    expect([spec.name, spec.focus]).toEqual(['menu', 0]);
  });

  it('shows the day in a card beside it: an icon for each fact, and no word of when it was synced', () => {
    expect(box(spec, 'card')).toMatchObject({ id: 6, x: 244, y: 34, w: 330, h: 200, border: 1, borderColor: 8, radius: 10 });
    expect(box(spec, 'cardLabels')).toBeUndefined();
    expect(box(spec, 'cardValues')).toMatchObject({ id: 8, x: 288, y: 46, w: 278, h: 162, color: 4 });
    expect(lines(spec, 'cardValues')).toEqual(['Shinshū winter', '2 of 6   Tue 9 Feb', '10:40   In 35 min', 'Nagano to Matsumoto', '6']);
    // The icons come as two pictures of three lines each (a picture is 144 px high at most); with
    // the logo and the status picture the page holds four, the most a page may.
    expect(spec.images.map((entry) => entry.name)).toEqual(['logo', 'status', 'cardIconsA', 'cardIconsB']);
    expect(picture(spec, 'cardIconsA')).toMatchObject({ id: 11, x: 258, y: 46, w: 20, h: 81 });
    expect(picture(spec, 'cardIconsB')).toMatchObject({ id: 12, x: 258, y: 127, w: 20, h: 81 });
    // Trip, Day, Next above; the second line of Next has no icon, Ahead stands on the line under it.
    expect(picture(spec, 'cardIconsA').ops).toEqual(cardIconOps(['Trip', 'Day', 'Next']));
    expect(picture(spec, 'cardIconsB').ops).toEqual(cardIconOps(['', 'Ahead']));
  });

  it('keeps the words of the card when the page has no picture (Rail set to Dots, or after a picture failed)', () => {
    const plain = SCREENS.menu(midMorning(), DOTS);
    expect(plain.images).toEqual([]);
    expect(box(plain, 'cardLabels')).toMatchObject({ id: 7, x: 258, y: 46, w: 84, h: 162, color: 2 });
    expect(box(plain, 'cardValues')).toMatchObject({ id: 8, x: 346, y: 46, w: 220, h: 162 });
    expect(lines(plain, 'cardLabels')).toEqual(['Trip', 'Day', 'Next', ' ', 'Ahead']);
    expect(lines(plain, 'cardValues')).toEqual(lines(spec, 'cardValues'));
  });

  it('never mixes words and icons: a card of two lines has one picture and no label text', () => {
    const other = SCREENS.menu(otherDay(), DRAWN);
    expect(other.images.map((entry) => entry.name)).toEqual(['logo', 'status', 'cardIconsA']);
    expect(picture(other, 'cardIconsA').ops).toEqual(cardIconOps(['Trip', 'Day']));
    expect(names(other)).not.toContain('cardLabels');
    // Before the trip: the trip and its first day.
    const before = SCREENS.menu(beforeTrip(), DRAWN);
    expect(picture(before, 'cardIconsA').ops).toEqual(cardIconOps(['Trip', 'Day']));
    expect(picture(before, 'cardIconsB')).toBeUndefined();
    // A value has the room the words left: a long name of a stop stands whole.
    const long = { ...midMorning(), summary: [['Trip', 'Shinshū winter'], ['Next', '10:40   In 35 min'], ['', 'Nagano to Matsumoto by train']] };
    expect(lines(menuScreen(long, VIEW, fakeMeasure, DRAWN), 'cardValues')[2]).toBe('Nagano to Matsumoto by train');
    expect(lines(menuScreen(long, VIEW, fakeMeasure, DOTS), 'cardValues')[2]).not.toBe('Nagano to Matsumoto by train');
  });

  it('heads the menu with the day and has the three hints', () => {
    expect(headParts(spec)).toEqual(['Menu', 'Tue 9 Feb', 'Day 2 of 6']);
    expect(box(spec, 'foot').content).toBe(LIST_FOOT);
  });

  it('on another day opens on Home, and is headed with the day it acts on', () => {
    const other = SCREENS.menu(otherDay(), DRAWN);
    expect(other.picks).toEqual(['home', 'stops', 'days', 'trips']);
    expect(rowsOf(other)).toEqual(['Home', 'Stops', 'All days', 'Trips']);
    expect(lines(other, 'cardValues')).toHaveLength(2);
    expect(headParts(other)).toEqual(['Menu', 'Thu 11 Feb', 'Day 4 of 6']);
  });

  it('on a page of today that is not Home opens on Home too, and on Home itself on the next stop', () => {
    const at = (page) => menuScreen(longDay(), { ...VIEW, page }, fakeMeasure, DRAWN).picks;
    expect([0, 2].map(at)).toEqual([['home', 'stops', 'days', 'trips'], ['home', 'stops', 'days', 'trips']]);
    expect(at(1)).toEqual(['next', 'stops', 'days', 'trips']);
    expect(at(null)).toEqual(['next', 'stops', 'days', 'trips']);
    expect(SCREENS.menu(beforeTrip(), DRAWN).picks).toEqual(['stops', 'days', 'trips']);
  });

  it('a minute later only the clock and the card values differ', () => {
    const later = SCREENS.menu(winterAt('2027-02-09', '10:06'), DRAWN);
    const changed = later.containers.filter((entry, i) => JSON.stringify(entry) !== JSON.stringify(spec.containers[i])).map((entry) => entry.name);
    expect(changed).toEqual(['clock', 'cardValues']);
    expect(later.images).toEqual(spec.images);
  });

  it('a move of the focus changes the focus text and the first column alone, in the same boxes', () => {
    const moved = SCREENS.menu(midMorning(), DRAWN, { ...VIEW, focus: 2 });
    const changed = moved.containers.filter((entry, i) => JSON.stringify(entry) !== JSON.stringify(spec.containers[i])).map((entry) => entry.name);
    expect(changed).toEqual(['focus', 'col0']);
    expect(lines(moved, 'focus')).toEqual([' ', ' ', `${ICON.focus} All days`, ' ', ' ', ' ', ' ', ' ']);
    expect(lines(moved, 'col0').slice(0, 4)).toEqual(['Next stop', 'Stops', ' ', 'Trips']);
    const frames = (made) => made.containers.map(({ content, ...frame }) => frame);
    expect(frames(moved)).toEqual(frames(spec));
    expect(moved.images).toEqual(spec.images);
    expect(moved.focus).toBe(2);
  });
});

describe('the stops', () => {
  const spec = SCREENS.stops(midMorning(), DRAWN);

  it('stands in three columns: the time, the title with its first fact, and where the row stands', () => {
    expect([box(spec, 'col0'), box(spec, 'col1'), box(spec, 'col2')].map(({ x, w }) => [x, w])).toEqual([[29, 75], [110, 380], [496, 76]]);
    // The focus box spans the time and the title: a focused row with no time reads the mark and
    // its title, bright, at the place of the title column, and that column leaves the line blank.
    expect(box(spec, 'focus')).toMatchObject({ x: 4, w: 486 });
    const untimed = lines(spec, 'focus')[0];
    expect(untimed).toMatch(new RegExp(`^${ICON.focus} +Check out, Nagano Station Inn$`));
    expect(Math.abs(4 + fakeMeasure.width(untimed.slice(0, untimed.indexOf('Check'))) - 110)).toBeLessThanOrEqual(fakeMeasure.width(' ') / 2);
    const timed = SCREENS.stops(midMorning(), DRAWN, { ...VIEW, focus: 1 });
    expect(lines(timed, 'focus')[1]).toBe(`${ICON.focus} 10:40`);
    expect(lines(timed, 'col1')[1]).toBe('Nagano to Matsumoto, JR Central');
    expect(lines(spec, 'col0')).toEqual([' ', '10:40', '12:30', '14:00', '16:00', ' ', '08:30', '09:00']);
    expect(lines(spec, 'col1').slice(0, 3)).toEqual([' ', 'Nagano to Matsumoto, JR Central', 'Soba lunch, Booked 12:30 for 2']);
    expect(lines(spec, 'col2')).toEqual([' ', 'Next', ' ', ' ', ' ', ' ', 'Earlier', 'Earlier']);
  });

  it('lists the open rows first, with the key of each row as its pick', () => {
    // The same header in both rail modes after the brand: the count first, then the day it belongs to.
    expect(headParts(spec)).toEqual(['Stops 8', 'Tue 9 Feb', 'Day 2 of 6']);
    expect(headParts(SCREENS.stops(midMorning(), DOTS))).toEqual(['Trippy', 'Stops 8', 'Tue 9 Feb', 'Day 2 of 6']);
    expect(spec.picks).toEqual(['checkout:0', 'train:b2', 'stop:b3', 'stop:b4', 'stop:b5', 'checkin:1', 'send:0', 'stop:b1']);
    expect(spec.focus).toBe(0);
    expect(box(spec, 'foot').content).toBe(`${LIST_FOOT}${SEP}Ahead 6${SEP}Earlier 2`);
  });

  it('on another day marks nothing as next or earlier, and counts nothing', () => {
    const other = SCREENS.stops(otherDay(), DRAWN);
    expect(lines(other, 'col2').every((line) => line === ' ')).toBe(true);
    expect(box(other, 'foot').content).toBe(`${LIST_FOOT}${SEP}Page 1 of 2`);
  });

  it('turns to a second page of eight on a long day, and says so after the hints', () => {
    const first = SCREENS.stops(longDay(), DRAWN, { ...VIEW, focus: 7 });
    const second = SCREENS.stops(longDay(), DRAWN, { ...VIEW, focus: 8 });
    expect(first.picks).toHaveLength(13);
    expect(box(first, 'foot').content).toContain(`${SEP}Page 1 of 2${SEP}Ahead`);
    expect(box(second, 'foot').content).toContain(`${SEP}Page 2 of 2${SEP}Ahead`);
    expect(lines(second, 'focus')[0].startsWith(ICON.focus)).toBe(true);
    expect(rowsOf(second)).toHaveLength(5);
    expect(second.focus).toBe(8);
    const frames = (made) => made.containers.map(({ content, ...frame }) => frame);
    expect(frames(second)).toEqual(frames(first));
  });

  it('a day without rows says so in its first line, which still takes the input', () => {
    const empty = stopsScreen(winterAt('2027-02-09', '10:05', { trip: { itinerary_days: [], extras: {} } }), VIEW, fakeMeasure, DRAWN);
    expect(lines(empty, 'col1')[0]).toBe(' ');
    expect(box(empty, 'focus').content).not.toContain(ICON.focus);
    expect(rowsOf(empty)).toEqual(['None']);
    expect(headParts(empty)[0]).toBe('Stops 0');
    expect(box(empty, 'col0').capture).toBe(true);
    expect(empty.picks).toEqual([]);
    expect(specProblems(empty, fakeMeasure)).toEqual([]);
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
