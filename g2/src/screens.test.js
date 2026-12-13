import { describe, it, expect } from 'vitest';
import { nowScreen, listScreen, detailScreen, fixedScreen, SCREEN_WORDS } from './screens.js';
import { toPage } from './render.js';
import { fitter } from './text-fit.js';
import { buildHud } from '../../js/lib/hud-model.js';
import { byteLength, HUD_LIMITS } from '../../js/lib/hud-text.js';
import { sampleFeed, tokyo, TOKYO } from '../../js/lib/hud-test-kit.js';
import { fakeMeasure } from './test-kit.js';

const at = (date, time, feed = sampleFeed(), more = {}) => buildHud({ feed, now: tokyo(date, time), deviceZone: TOKYO, syncedAt: tokyo(date, time) - 120000, ...more });
// Macron vowels the font has, then a check mark and a Thai letter it lacks.
const MACRONS = `${String.fromCodePoint(0x14c)}d${String.fromCodePoint(0x14d)}ri`;
const ODD = `${MACRONS} ${String.fromCodePoint(0x2713)} ${String.fromCodePoint(0xe01)}`;
const BANNED = new RegExp(`[.]{3}|[${String.fromCodePoint(0x2014, 0x2013, 0xb7, 0x2022, 0x2026, 0x2192)}]`);
const VIEW = { page: 0, syncing: false, synced: '09:58' };
const box = (spec, name) => spec.containers.find((entry) => entry.name === name);
const linesOf = (spec, name) => box(spec, name).content.split('\n');

// An invented day far longer and wider than a real one: 24 stops, long kanji and accented names,
// glyphs the font lacks, and very long facts.
function longFeed() {
  const kanji = String.fromCodePoint(0x672d, 0x5e4c).repeat(30);
  const activities = Array.from({ length: 24 }, (_, i) => ({
    id: `long-${i}`, sort_order: i, time_slot: 'morning', start_time: i % 5 === 4 ? '' : `${String(6 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`,
    title: i % 3 === 0 ? `${kanji} ${i}` : `A stop with a very long name that goes on and on past the edge of the display number ${i} ${ODD}`,
    category: 'sightseeing', venue_name: `Venue ${'wide '.repeat(40)}`, venue_address: `${kanji}, ${'1-2-3 Long Street, '.repeat(12)}`,
    getting_there: 'Walk '.repeat(120), tips: `${'Tip '.repeat(200)}${kanji}`, notes: 'Unbrokenwordwithoutanyspaces'.repeat(20),
    duration_minutes: 90, booking: { booked: true, time: '12:30', party: 2, ref: 'REF-123456' },
  }));
  return sampleFeed({ refs: true }, { title: `Kyushu ${'in spring '.repeat(12)}`, itinerary_days: [
    { id: 'd1', day_number: 1, date: '2027-03-10', title: 'Arrive', activities: [] },
    { id: 'd2', day_number: 2, date: '2027-03-11', title: `South ${'and further south '.repeat(8)}`, activities },
  ] });
}

function everySpec(model) {
  const specs = [];
  const pagesOf = (screen, view) => {
    const first = screen(model, { ...VIEW, ...view }, fakeMeasure);
    return Array.from({ length: first.pages }, (_, page) => screen(model, { ...VIEW, ...view, page }, fakeMeasure));
  };
  if (model.state !== 'ready') return pagesOf(fixedScreen, {});
  specs.push(...pagesOf(nowScreen, {}), ...pagesOf(listScreen, {}));
  model.rows.forEach((_, rowIndex) => specs.push(...pagesOf(detailScreen, { rowIndex, hasNext: true })));
  return specs;
}

function expectWithinLimits(spec) {
  const page = toPage(spec);
  const all = [...page.textObject, ...(page.listObject ?? [])];
  expect(page.containerTotalNum).toBe(all.length);
  expect(all.length).toBeLessThanOrEqual(8);
  expect(all.filter((entry) => entry.isEventCapture === 1)).toHaveLength(1);
  expect(new Set(all.map((entry) => entry.containerName)).size).toBe(all.length);
  expect(new Set(all.map((entry) => entry.containerID)).size).toBe(all.length);
  for (const entry of all) {
    expect(entry.containerName.length).toBeLessThanOrEqual(HUD_LIMITS.nameChars);
    expect(entry.xPosition + entry.width).toBeLessThanOrEqual(HUD_LIMITS.width);
    expect(entry.yPosition + entry.height).toBeLessThanOrEqual(HUD_LIMITS.height);
  }
  for (const entry of page.textObject) {
    expect(byteLength(entry.content)).toBeLessThanOrEqual(HUD_LIMITS.textBytes);
    expect(entry.content.length).toBeGreaterThan(0);
    const lines = entry.content.split('\n');
    expect(lines.length).toBeLessThanOrEqual(entry.height > 27 ? HUD_LIMITS.bodyLines : 1);
    for (const line of lines) {
      expect(fakeMeasure.width(line)).toBeLessThanOrEqual(entry.width);
      expect([...line].every((char) => fakeMeasure.hasGlyph(char.codePointAt(0)))).toBe(true);
      expect(BANNED.test(line)).toBe(false);
    }
  }
  for (const list of page.listObject ?? []) {
    expect(list.itemContainer.itemCount).toBe(list.itemContainer.itemName.length);
    expect(list.itemContainer.itemName.length).toBeGreaterThan(0);
    expect(list.itemContainer.itemName.length).toBeLessThanOrEqual(HUD_LIMITS.listItems);
    for (const item of list.itemContainer.itemName) {
      expect(byteLength(item)).toBeLessThanOrEqual(HUD_LIMITS.listItemBytes);
      expect(item.length).toBeGreaterThan(0);
    }
  }
}

describe('Now', () => {
  const model = at('2027-03-11', '10:00');
  const spec = nowScreen(model, VIEW, fakeMeasure);
  const second = nowScreen(model, { ...VIEW, page: 1 }, fakeMeasure);

  it('heads the rail with the day line, the date, the plan and the clock of the phone', () => {
    expect(box(spec, 'head').content).toBe('Day 2 of 5   Thu 11 Mar   Kyushu in spring');
    expect(box(spec, 'clock').content).toBe('10:00');
  });

  it('shows what is ahead first, the next row with its facts, then what has passed', () => {
    expect(spec.pages).toBe(2);
    const words = [...linesOf(spec, 'rail'), ...linesOf(second, 'rail')];
    const times = [...linesOf(spec, 'times'), ...linesOf(second, 'times')];
    const next = words.findIndex((line) => line.startsWith('Hakata to Kumamoto'));
    expect(times[next]).toBe('10:30');
    expect(words[next]).toContain('About 1h 35m');
    expect(words).toContain(SCREEN_WORDS.earlier);
    expect(words.indexOf(SCREEN_WORDS.earlier)).toBeGreaterThan(next);
    expect(words.slice(words.indexOf(SCREEN_WORDS.earlier) + 1).some((line) => line.startsWith('Kushida Shrine'))).toBe(true);
    expect(times).toHaveLength(words.length);
  });

  it('keeps the two columns line for line and takes input on the rail alone', () => {
    expect(spec.containers.filter((entry) => entry.capture).map((entry) => entry.name)).toEqual(['rail']);
    expect(box(spec, 'times').y).toBe(box(spec, 'rail').y);
  });

  it('says Synced with the time on the footer, and Sync failed over a cached trip', () => {
    expect(box(spec, 'foot').content).toBe('Tap Today   Double tap Exit   Page 1 of 2   Synced 09:58');
    const failed = nowScreen(at('2027-03-11', '10:00', sampleFeed(), { syncFailed: true }), VIEW, fakeMeasure);
    expect(box(failed, 'foot').content).toContain('Sync failed   Synced 09:58');
    expect(box(nowScreen(model, { ...VIEW, syncing: true }, fakeMeasure), 'foot').content).toContain('Syncing');
  });

  it('previews the first day of a plan that has not started, with nothing marked as passed', () => {
    const before = nowScreen(at('2027-02-07', '10:00'), VIEW, fakeMeasure);
    expect(box(before, 'head').content).toBe('In 31 days   Wed 10 Mar   Kyushu in spring');
    expect(linesOf(before, 'rail')).not.toContain(SCREEN_WORDS.earlier);
    expect(linesOf(before, 'rail')[0]).toBe('Ohori Park');
    expect(linesOf(before, 'times')[0]).toBe('15:00');
  });

  it('starts a fact too long for the line, on the rail and in the list, so no row stands bare', () => {
    const name = 'The Very Long Named Lakeside Onsen Resort And Spa Of Kyushu';
    const label = 'Tickets for the early morning boat across the crater lake and back';
    const extras = {
      accommodation: [{ name, checkIn: '2027-03-10', checkOut: '2027-03-11' }, { name, checkIn: '2027-03-11', checkOut: '2027-03-12' }],
      bookingChecklist: [{ group: 'Must book', items: [{ label, by: '2027-03-11' }] }],
    };
    const long = at('2027-03-11', '10:00', sampleFeed({}, { extras, itinerary_days: [] }));
    const rail = linesOf(nowScreen(long, VIEW, fakeMeasure), 'rail');
    expect(rail).toHaveLength(3);
    expect(rail[0]).toMatch(/^Book by today {3}Tickets for the early morning boat/);
    expect(rail[1]).toMatch(/^Check out {3}The Very Long Named Lakeside Onsen/);
    expect(rail[2]).toMatch(/^Check in {3}The Very Long Named Lakeside Onsen/);
    for (const line of rail) expect(fakeMeasure.width(line)).toBeLessThanOrEqual(496);
    const items = box(listScreen(long, VIEW, fakeMeasure), 'list').items;
    expect(items[0]).toMatch(/^Book by today, Tickets for the early/);
    expect(items[1]).toMatch(/^Check out, The Very Long Named/);
    for (const item of items) expect(byteLength(item)).toBeLessThanOrEqual(63);
  });

  it('says so when the day holds nothing, and offers a retry', () => {
    const empty = nowScreen(at('2027-03-13', '10:00'), VIEW, fakeMeasure);
    expect(linesOf(empty, 'rail')).toEqual(['Stops   None']);
    expect(box(empty, 'foot').content).toContain('Tap Retry');
  });
});

describe('Today and Stop detail', () => {
  const model = at('2027-03-11', '10:00');

  it('lists the rows of the day in a native list with the row behind each item', () => {
    const spec = listScreen(model, VIEW, fakeMeasure);
    const list = box(spec, 'list');
    expect(list.kind).toBe('list');
    expect(list.capture).toBe(true);
    expect(list.items).toHaveLength(model.list.length);
    expect(spec.rowIndexes).toEqual(model.list.map((entry) => entry.rowIndex));
    expect(box(spec, 'head').content).toBe('Day 2 of 5   Thu 11 Mar   South to Kumamoto');
    expect(box(spec, 'foot').content).toBe('Tap Open   Double tap Back   Synced 09:58');
  });

  it('lays a stop out as labels beside values, a missing fact having no row', () => {
    const rowIndex = model.rows.findIndex((row) => row.key === 'stop:b3');
    const spec = detailScreen(model, { ...VIEW, rowIndex, hasNext: true }, fakeMeasure);
    expect(box(spec, 'head').content).toBe('12:30   Ramen lunch');
    const labels = linesOf(spec, 'labels');
    expect(labels.filter((label) => label.trim())).toEqual(['Time', 'Booking', 'Venue', 'Address', 'Getting there', 'Tips', 'Notes']);
    expect(linesOf(spec, 'values')[labels.indexOf('Booking')]).toBe('Booked 12:30 for 2');
    expect(box(spec, 'values').content).not.toContain('RM-77');
    expect(box(spec, 'foot').content).toBe('Tap Next   Double tap Back   Synced 09:58');
  });

  it('shows a reference only when the feed carries them', () => {
    const withRefs = at('2027-03-11', '10:00', sampleFeed({ refs: true }));
    const rowIndex = withRefs.rows.findIndex((row) => row.key === 'stop:b3');
    const spec = detailScreen(withRefs, { ...VIEW, rowIndex }, fakeMeasure);
    expect(linesOf(spec, 'values')[linesOf(spec, 'labels').indexOf('Reference')]).toBe('RM-77');
  });

  it('gives a stop with no facts one plain row', () => {
    const rowIndex = model.rows.findIndex((row) => row.key === 'stop:b4');
    const spec = detailScreen(model, { ...VIEW, rowIndex }, fakeMeasure);
    expect(box(spec, 'labels').content).toBe('Details');
    expect(box(spec, 'values').content).toBe('None');
  });
});

describe('the fixed screens', () => {
  it('not linked: the two steps', () => {
    const spec = fixedScreen(buildHud({ feed: null, now: tokyo('2027-03-11', '10:00'), deviceZone: TOKYO }), { page: 0, synced: '' }, fakeMeasure);
    expect(box(spec, 'head').content).toBe('Trippy');
    expect(linesOf(spec, 'labels')).toEqual(['Glasses', 'Step 1', 'Step 2']);
    expect(linesOf(spec, 'values')).toEqual(['Not linked', 'Trippy, Settings, Calendar, Copy link', 'Phone, this app, Paste link']);
    expect(box(spec, 'foot').content).toBe('Tap Retry   Double tap Exit');
  });

  it('no trip and sync failed', () => {
    const none = fixedScreen(at('2027-03-11', '10:00', sampleFeed({ trip: null })), VIEW, fakeMeasure);
    expect([box(none, 'labels').content, box(none, 'values').content]).toEqual(['Trip', 'None upcoming']);
    expect(box(none, 'foot').content).toContain('Synced 09:58');
    const failed = fixedScreen(buildHud({ feed: null, now: tokyo('2027-03-11', '10:00'), deviceZone: TOKYO, syncFailed: true }), { page: 0, synced: '' }, fakeMeasure);
    expect([box(failed, 'labels').content, box(failed, 'values').content]).toEqual(['Sync', 'Failed 10:00']);
  });
});

describe('limits of the display', () => {
  it('every screen and page of the sample trip stays within them, all day', () => {
    for (const time of ['00:30', '08:30', '10:00', '13:00', '23:59']) {
      for (const day of ['2027-02-07', '2027-03-10', '2027-03-11', '2027-03-12', '2027-03-14', '2027-03-20']) everySpec(at(day, time)).forEach(expectWithinLimits);
    }
  });

  it('a long invented day stays within them: 8 lines, 999 bytes, 20 items of 63 bytes', () => {
    const model = at('2027-03-11', '10:00', longFeed());
    expect(model.state).toBe('ready');
    expect(model.rows.length).toBeGreaterThan(24);
    const specs = everySpec(model);
    expect(specs.length).toBeGreaterThan(40);
    specs.forEach(expectWithinLimits);
    const now = nowScreen(model, VIEW, fakeMeasure);
    expect(now.pages).toBeGreaterThan(1);
    expect(box(now, 'foot').content).toMatch(/Page 1 of \d+.*Synced 09:58$/);
    expect(box(listScreen(model, VIEW, fakeMeasure), 'list').items).toHaveLength(HUD_LIMITS.listItems);
  });

  it('a glyph the font lacks is drawn as a question mark, never dropped', () => {
    const model = at('2027-03-11', '10:00', longFeed());
    const rowIndex = model.rows.findIndex((row) => row.key === 'stop:long-1');
    expect(box(detailScreen(model, { ...VIEW, rowIndex }, fakeMeasure), 'head').content).toBe('06:30   A stop with a very long name that goes on and');
    const rail = nowScreen(model, { ...VIEW, page: 1 }, fakeMeasure);
    expect(fitter(fakeMeasure).one(ODD)).toBe(`${MACRONS} ? ?`);
    expect(rail.page).toBe(1);
  });

  it('the footer always ends with Synced, whatever has to go', () => {
    const model = at('2027-03-11', '10:00', longFeed(), { syncFailed: true });
    const spec = nowScreen(model, { page: 0, syncing: false, synced: 'Wed 10 Mar 22:10' }, fakeMeasure);
    expect(box(spec, 'foot').content.endsWith('Synced Wed 10 Mar 22:10')).toBe(true);
    expect(fakeMeasure.width(box(spec, 'foot').content)).toBeLessThanOrEqual(568);
  });
});

describe('fitter', () => {
  const t = fitter(fakeMeasure);
  it('cuts by pixels at a space and adds nothing', () => {
    expect(t.fit('Sapporo to Otaru', 90)).toBe('Sapporo to');
    expect(t.fit('Sapporo', 900)).toBe('Sapporo');
    expect(t.fit('Unbrokenword', 45)).toBe('Unbro');
  });
  it('wraps at spaces and breaks a word wider than the column', () => {
    expect(t.wrap('Walk 8 min from the station', 90)).toEqual(['Walk 8 min', 'from the', 'station']);
    expect(t.wrap('abcdefghijkl', 45)).toEqual(['abcde', 'fghij', 'kl']);
    expect(t.wrap('', 45)).toEqual(['']);
  });
});
