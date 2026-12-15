// The find of where a planned journey starts, under fakes: what is asked, what is remembered and
// what is forgotten. Invented names and places.
import { describe, it, expect } from 'vitest';
import { createStart, mayRetry, MEMORY } from './start.js';

const NEAR = { lat: 43.0621, lng: 141.3544 };
const GAP = 15000;
const way = (name, more = {}) => ({ tripId: 't1', key: 'stop:a', opt: 0, name, mode: 'train', near: NEAR, place: { lat: 43.07, lng: 141.36 }, ...more });
function setup(answers = []) {
  const sent = [];
  let at = { lat: 43.05, lng: 141.35, accuracy: 9, ageMs: 0 };
  let ms = 1000000;
  const start = createStart({
    fix: () => at, readOnce: async () => {}, now: () => ms,
    fetchStart: async (asked) => { sent.push(asked); return answers.shift() ?? { kind: 'refused', reason: 'unfound' }; },
  });
  // The tap that opens the page (never sends the position), and the tap on the page (may).
  const find = async (target) => { start.open(target); return start.find(); };
  const seek = async (target) => { start.open(target); return start.find({ wide: true }); };
  return { start, sent, find, seek, lose: () => { at = null; }, move: (lat, lng) => { at = { lat, lng, accuracy: 9, ageMs: 0 }; }, pass: (by) => { ms += by; } };
}
const found = (name) => ({ kind: 'found', to: { lat: 43.0687, lng: 141.3508, name } });

describe('the starts of a sitting', () => {
  it('a start that was found is not asked for again: not by another way, another stop, nor a place of the plan next door', async () => {
    const { start, sent, find, seek } = setup([found('Elm Park')]);
    expect(await find(way('Elm Park Station'))).toBe(true);
    expect(await find(way('Elm Park Station'))).toBe(false);
    expect(await seek(way('Elm Park Station', { key: 'stop:b', opt: 2 }))).toBe(false);
    expect(await find(way('elm park station', { key: 'stop:c', near: { lat: 43.0643, lng: 141.3511 } }))).toBe(false);
    expect(start.current(way('Elm Park Station', { key: 'stop:b', opt: 2 }))).toMatchObject({ state: 'found', to: found('Elm Park').to, againAt: null });
    expect(sent).toHaveLength(1);
  });

  it('is asked for again by another mode, in another trip, or round a place far from the first', async () => {
    const { sent, find } = setup([found('Elm Park'), found('Elm Park'), found('Elm Park'), found('Elm Park')]);
    for (const target of [way('Elm Park Station'), way('Elm Park Station', { mode: 'bus' }), way('Elm Park Station', { tripId: 't2' }), way('Elm Park Station', { near: { lat: 43.2, lng: 141.3544 } })]) await find(target);
    expect(sent).toHaveLength(4);
  });

  it('a start not found round a place of the plan is remembered; one not found round the wearer is not, for the wearer moves', async () => {
    const { start, sent, find, seek } = setup();
    await find(way('Old Market'));
    await find(way('Old Market'));
    expect([sent.length, start.current(way('Old Market')).state]).toEqual([1, 'unfound']);
    await seek(way('Mill Lane', { near: null }));
    expect([start.current(way('Mill Lane', { near: null })).state, start.remembered()]).toEqual(['unfound', 1]);
    expect(sent[1].near).toEqual({ lat: 43.05, lng: 141.35 });
  });

  it('a failure is never remembered: Failed, Busy and Offline are asked again by a later tap', async () => {
    const { start, sent, find, pass } = setup([{ kind: 'refused', reason: 'service' }, { kind: 'refused', reason: 'busy' }, { kind: 'offline' }, found('Elm Park')]);
    const states = [];
    for (let turn = 0; turn < 4; turn += 1) { await find(way('Elm Park Station')); states.push(start.current(way('Elm Park Station')).state); pass(GAP); }
    expect(states).toEqual(['failed', 'busy', 'offline', 'found']);
    expect(sent).toHaveLength(4);
  });

  it(`remembers ${MEMORY} starts at most, and drop forgets them all`, async () => {
    const { start, sent, find } = setup();
    for (let n = 0; n < MEMORY + 5; n += 1) await find(way(`Stop ${n}`));
    expect(start.remembered()).toBe(MEMORY);
    start.drop();
    expect(start.remembered()).toBe(0);
    await find(way(`Stop ${MEMORY + 4}`));
    expect(sent).toHaveLength(MEMORY + 6);
  });

  it('without a place of the plan and without a reading nothing is sent', async () => {
    const { start, sent, seek, lose } = setup();
    lose();
    await seek(way('Mill Lane', { near: null }));
    expect([sent, start.current(way('Mill Lane', { near: null })).state]).toEqual([[], 'no-position']);
  });
});

describe('a tap that finds again', () => {
  it('is offered after a failure and after Not found, never after Found or Not set up', () => {
    expect(['failed', 'offline', 'busy', 'no-position', 'unfound', 'found', 'setup', 'asking'].map((state) => mayRetry(state))).toEqual([true, true, true, true, true, false, false, false]);
  });

  it('two taps within 15 seconds make one request; the third, after the pause, makes the second', async () => {
    const { start, sent, seek, pass } = setup([{ kind: 'refused', reason: 'unfound' }, found('Mill Lane')]);
    const target = way('Mill Lane', { near: null });
    expect(await seek(target)).toBe(true);
    expect(start.current(target)).toMatchObject({ state: 'unfound', askable: false, wide: true });
    pass(2500);
    expect(await seek(target)).toBe(false);
    expect(sent).toHaveLength(1);
    pass(GAP);
    expect(start.current(target).askable).toBe(true);
    expect(await seek(target)).toBe(true);
    expect([sent.length, start.current(target).state]).toEqual([2, 'found']);
  });

  it('the pause holds one way only: the start of another way is found at once', async () => {
    const { sent, find } = setup([found('Elm Park'), found('Old Market')]);
    await find(way('Elm Park Station'));
    expect(await find(way('Old Market', { opt: 1 }))).toBe(true);
    expect(sent).toHaveLength(2);
  });

  it('a busy function that says when is not asked at all until then, for any way', async () => {
    const { start, sent, find, seek, pass } = setup([{ kind: 'refused', reason: 'busy', again: 600, limit: 'hour' }, found('Elm Park')]);
    await find(way('Elm Park Station'));
    expect(start.current(way('Elm Park Station'))).toMatchObject({ state: 'busy', againAt: { at: 1600000, limit: 'hour' }, askable: false });
    pass(GAP * 2);
    expect([await seek(way('Elm Park Station')), await find(way('Old Market', { opt: 1 }))]).toEqual([false, false]);
    // Another way opened meanwhile reads Busy too, with the same time: nothing was sent for it.
    expect(start.current(way('Old Market', { opt: 1 }))).toMatchObject({ state: 'busy', againAt: { at: 1600000, limit: 'hour' } });
    expect(sent).toHaveLength(1);
    pass(600000);
    expect(start.current(way('Elm Park Station'))).toMatchObject({ state: 'busy', againAt: null, askable: true });
    expect(await seek(way('Elm Park Station'))).toBe(true);
    expect([sent.length, start.current(way('Elm Park Station')).state]).toEqual([2, 'found']);
  });
});

describe('a start not found round the place of the plan', () => {
  it('is looked for round the wearer by the tap on the page, and never by the tap that opens it', async () => {
    const { start, sent, find, seek, pass } = setup([{ kind: 'refused', reason: 'unfound' }, found('Old Market')]);
    const target = way('Old Market');
    await find(target);
    expect(sent[0].near).toEqual(NEAR);
    // The page is opened again, by this stop and by another: no position leaves the phone.
    pass(GAP);
    expect([await find(target), await find(way('Old Market', { key: 'stop:b' }))]).toEqual([false, false]);
    expect(start.current(target)).toMatchObject({ state: 'unfound', wide: true, askable: true });
    expect(await seek(target)).toBe(true);
    expect(sent.map((asked) => asked.near)).toEqual([NEAR, { lat: 43.05, lng: 141.35 }]);
    // What was found round the wearer is a station of that name: kept for the sitting.
    expect(start.current(way('Old Market', { key: 'stop:b' }))).toMatchObject({ state: 'found', to: found('Old Market').to });
  });

  it('and not round the wearer either stays Not found, and may be tried again where the wearer then stands', async () => {
    const { start, sent, find, seek, pass, move } = setup();
    const target = way('Old Market');
    await find(target);
    pass(GAP);
    await seek(target);
    expect([sent.length, start.current(target).state, start.remembered()]).toEqual([2, 'unfound', 1]);
    pass(GAP);
    move(43.06, 141.36);
    await seek(target);
    expect(sent[2].near).toEqual({ lat: 43.06, lng: 141.36 });
  });
});

describe('a wearer far from the trip', () => {
  const HOME = [1.3644, 103.9915];

  it('is offered no find round the wearer: the page reads how far, and nothing is sent', async () => {
    const { start, sent, seek, move } = setup();
    move(...HOME);
    const target = way('Lakeside Airport Station', { near: null });
    expect(start.current(target)).toMatchObject({ state: 'far', askable: false, far: true });
    expect(await seek(target)).toBe(false);
    expect(sent).toEqual([]);
  });

  it('is told so by the reading the find asks for, before anything is sent', async () => {
    let at = null;
    const sent = [];
    const start = createStart({ fix: () => at, readOnce: async () => { at = { lat: HOME[0], lng: HOME[1], accuracy: 9, ageMs: 0 }; }, now: () => 5, fetchStart: async (asked) => { sent.push(asked); return found('X'); } });
    const target = way('Lakeside Airport Station', { near: null });
    start.open(target);
    expect(start.current(target).state).toBe('idle');
    expect(await start.find({ wide: true })).toBe(false);
    expect([sent, start.current(target).state]).toEqual([[], 'far']);
  });

  it('still finds round the place of the plan (no position is sent), and a start not found there offers no retry from afar', async () => {
    const { start, sent, find, seek, move, pass } = setup();
    move(...HOME);
    const target = way('Old Market');
    expect(await find(target)).toBe(true);
    pass(GAP);
    expect(start.current(target)).toMatchObject({ state: 'unfound', askable: false, far: true });
    expect(await seek(target)).toBe(false);
    expect(sent).toHaveLength(1);
  });

  it('a stop that stores no place and has none before it cannot be judged: the find goes ahead', async () => {
    const { sent, seek, move } = setup([found('Mill Lane')]);
    move(...HOME);
    expect(await seek(way('Mill Lane', { near: null, place: null }))).toBe(true);
    expect(sent).toHaveLength(1);
  });
});
