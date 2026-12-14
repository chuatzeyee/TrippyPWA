import { describe, it, expect } from 'vitest';
import { createPosition, ASK_GAP_MS, QUICK_GAP_MS, GUARD_MS, LOCATE_TIMEOUT_MS } from './position.js';

// An invented reading, distinctive enough to look for.
const READING = { latitude: 43.123456, longitude: 141.987654, accuracy: 18.4, heading: 214, altitude: 30, speed: 1.2, timestamp: 1 };
const never = () => new Promise(() => {});

function setup({ answers = [READING], guard = never } = {}) {
  const clock = { ms: 1000000 };
  const calls = [];
  const done = [];
  const queue = [...answers];
  const locate = async (timeoutMs) => {
    calls.push(timeoutMs);
    const next = queue.length > 1 ? queue.shift() : queue[0];
    if (next instanceof Error) throw next;
    return typeof next === 'function' ? next() : next;
  };
  const position = createPosition({ locate, now: () => clock.ms, wait: guard, onFix: (kept) => done.push(kept) });
  return { position, clock, calls, done };
}

describe('the position of the phone', () => {
  it('is off until switched on: no call is made and nothing is held', async () => {
    const { position, calls } = setup();
    expect(position.stats()).toEqual({ state: 'off', firstFixMs: null, accuracy: null, heading: null, ageMs: null });
    expect(await position.ask()).toBe(false);
    expect(await position.ask(QUICK_GAP_MS)).toBe(false);
    expect(calls).toEqual([]);
    expect(position.current()).toBeNull();
  });

  it('asks once when asked, with the timeout of the reading, and holds what came', async () => {
    const { position, clock, calls, done } = setup();
    position.enable(true);
    expect(position.stats().state).toBe('waiting');
    const asked = position.ask();
    expect(position.stats().state).toBe('waiting');
    clock.ms += 3200;
    expect(await asked).toBe(true);
    expect(calls).toEqual([LOCATE_TIMEOUT_MS]);
    expect(LOCATE_TIMEOUT_MS).toBe(10000);
    expect(done).toEqual([true]);
    expect(position.current()).toEqual({ lat: 43.123456, lng: 141.987654, accuracy: 18.4, heading: 214, ageMs: 0 });
    clock.ms += 12000;
    expect(position.current().ageMs).toBe(12000);
    expect(position.stats()).toEqual({ state: 'fix', firstFixMs: 3200, accuracy: 18.4, heading: 214, ageMs: 12000 });
  });

  it('asks no second time within a minute, and again once the minute is over', async () => {
    const { position, clock, calls } = setup();
    position.enable(true);
    await position.ask();
    clock.ms += ASK_GAP_MS - 1;
    expect(await position.ask()).toBe(false);
    expect(calls).toHaveLength(1);
    clock.ms += 1;
    expect(await position.ask()).toBe(true);
    expect(calls).toHaveLength(2);
    expect(ASK_GAP_MS).toBe(60000);
  });

  it('the short gap of the Display test and of switching on is five seconds', async () => {
    const { position, clock, calls } = setup();
    position.enable(true);
    await position.ask(QUICK_GAP_MS);
    clock.ms += 4999;
    await position.ask(QUICK_GAP_MS);
    expect(calls).toHaveLength(1);
    clock.ms += 1;
    await position.ask(QUICK_GAP_MS);
    expect(calls).toHaveLength(2);
    expect(QUICK_GAP_MS).toBe(5000);
  });

  it('has one request in flight at most', async () => {
    let release;
    const { position, clock, calls } = setup({ answers: [() => new Promise((resolve) => { release = resolve; })] });
    position.enable(true);
    const first = position.ask();
    clock.ms += 5 * ASK_GAP_MS;
    expect(await position.ask()).toBe(false);
    expect(await position.ask(0)).toBe(false);
    expect(calls).toHaveLength(1);
    release(READING);
    expect(await first).toBe(true);
  });

  it('a host that never answers ends as no reading after the guard of twelve seconds', async () => {
    const waits = [];
    const { position, done } = setup({ answers: [never], guard: async (ms) => { waits.push(ms); } });
    position.enable(true);
    expect(await position.ask()).toBe(true);
    expect(waits).toEqual([GUARD_MS]);
    expect(GUARD_MS).toBe(12000);
    expect(position.current()).toBeNull();
    expect(done).toEqual([false]);
    expect(position.stats()).toMatchObject({ state: 'none', firstFixMs: null });
  });

  it('a call that throws, a null (refused, or no fix) and a reading that is no point all give nothing', async () => {
    for (const answer of [new Error('no bridge'), null, undefined, {}, { latitude: 0, longitude: 0 }, { latitude: 95, longitude: 10 }, { latitude: '43.1', longitude: 141.9 }, 'here']) {
      const { position, done } = setup({ answers: [answer] });
      position.enable(true);
      await position.ask();
      expect([answer, position.current(), done, position.stats().state]).toEqual([answer, null, [false], 'none']);
    }
  });

  it('a bad answer keeps the reading before it, which only grows older', async () => {
    const { position, clock, done } = setup({ answers: [READING, null] });
    position.enable(true);
    await position.ask();
    clock.ms += ASK_GAP_MS;
    await position.ask();
    expect(done).toEqual([true, false]);
    expect(position.current()).toMatchObject({ lat: 43.123456, ageMs: ASK_GAP_MS });
    expect(position.stats()).toMatchObject({ state: 'fix', ageMs: ASK_GAP_MS });
  });

  it('a reading without accuracy or heading holds them as unknown', async () => {
    const { position } = setup({ answers: [{ latitude: 43.1, longitude: 141.9, accuracy: -1, heading: NaN }] });
    position.enable(true);
    await position.ask();
    expect(position.current()).toEqual({ lat: 43.1, lng: 141.9, accuracy: null, heading: null, ageMs: 0 });
  });

  it('drop forgets the reading and the gap; switching off forgets it too and stops every call', async () => {
    const { position, calls } = setup();
    position.enable(true);
    await position.ask();
    position.drop();
    expect(position.current()).toBeNull();
    expect(position.stats()).toEqual({ state: 'waiting', firstFixMs: null, accuracy: null, heading: null, ageMs: null });
    expect(await position.ask()).toBe(true);
    position.enable(false);
    expect(position.current()).toBeNull();
    expect(position.stats().state).toBe('off');
    expect(await position.ask(0)).toBe(false);
    expect(calls).toHaveLength(2);
  });

  it('a reading that arrives after it was switched off or dropped is thrown away', async () => {
    let release;
    const { position, done } = setup({ answers: [() => new Promise((resolve) => { release = resolve; })] });
    position.enable(true);
    const asked = position.ask();
    position.enable(false);
    release(READING);
    await asked;
    expect(position.current()).toBeNull();
    position.enable(true);
    expect(position.current()).toBeNull();
    expect(done).toEqual([]);
  });

  it('an answer that comes after the guard is still kept (a slow answer to the permission prompt)', async () => {
    let release;
    let guard;
    const { position, clock, done } = setup({ answers: [() => new Promise((resolve) => { release = resolve; })], guard: () => new Promise((resolve) => { guard = resolve; }) });
    position.enable(true);
    const asked = position.ask(QUICK_GAP_MS);
    await Promise.resolve();
    clock.ms += GUARD_MS;
    guard();
    await asked;
    expect([position.current(), done, position.stats().state]).toEqual([null, [false], 'none']);
    clock.ms += 3000;
    release(READING);
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    expect(position.current()).toMatchObject({ lat: 43.123456, ageMs: 0 });
    expect(done).toEqual([false, true]);
    expect(position.stats()).toMatchObject({ state: 'fix', firstFixMs: 15000 });
  });

  it('a late answer of a round that was dropped is thrown away', async () => {
    let release;
    const { position, done } = setup({ answers: [() => new Promise((resolve) => { release = resolve; })], guard: async () => {} });
    position.enable(true);
    await position.ask();
    position.drop();
    release(READING);
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    expect(position.current()).toBeNull();
    expect(done).toEqual([false]);
  });

  it('the gap counts from the end of a request, so a slow reading is not followed by another at once', async () => {
    let release;
    const { position, clock, calls } = setup({ answers: [() => new Promise((resolve) => { release = resolve; })] });
    position.enable(true);
    const first = position.ask(QUICK_GAP_MS);
    clock.ms += 8000;
    release(READING);
    await first;
    expect(await position.ask(QUICK_GAP_MS)).toBe(false);
    clock.ms += QUICK_GAP_MS - 1;
    expect(await position.ask(QUICK_GAP_MS)).toBe(false);
    clock.ms += 1;
    expect(position.ask(QUICK_GAP_MS)).toBeInstanceOf(Promise);
    expect(calls).toHaveLength(2);
  });

  it('the stats for the Display test hold no latitude and no longitude', async () => {
    const { position } = setup();
    position.enable(true);
    await position.ask();
    const stats = position.stats();
    expect(Object.keys(stats).sort()).toEqual(['accuracy', 'ageMs', 'firstFixMs', 'heading', 'state']);
    expect(JSON.stringify(stats)).not.toMatch(/43\.12|141\.98|lat|lng|long/);
  });
});
