// position.js and the phone page out of sight (1.1.9): a null taken out of sight holds no later
// request back, and the stream that is held beside that of the Route page. Invented readings.
import { describe, it, expect } from 'vitest';
import { createPosition, ASK_GAP_MS, QUICK_GAP_MS } from './position.js';

const READING = { latitude: 43.123456, longitude: 141.987654, accuracy: 18.4 };
const never = () => new Promise(() => {});
const ROUTE = { intervalMs: 5000, distanceFilter: 5 };
const GENTLE = { intervalMs: 15000, distanceFilter: 25 };

function setup({ answers = [null], hidden = true } = {}) {
  const made = { ms: 1000000, hidden, calls: 0, notes: [], host: [], listener: null, queue: [...answers] };
  made.position = createPosition({
    locate: async () => { made.calls += 1; return made.queue.length > 1 ? made.queue.shift() : made.queue[0]; },
    now: () => made.ms, wait: never, hidden: () => made.hidden, note: (kind, data) => made.notes.push([kind, data]),
    watch: (listener, options, tell) => { made.host.push(['watch', options]); made.listener = listener; made.tell = tell; },
    unwatch: () => { made.host.push(['unwatch']); made.listener = null; },
  });
  made.position.enable(true);
  made.kinds = (kind) => made.notes.filter(([name]) => name === kind).map(([, data]) => data);
  return made;
}

describe('a reading asked for while the phone page is out of sight', () => {
  it('that gave nothing does not hold back the next one asked in front: neither the quick gap nor the minute', async () => {
    for (const gap of [QUICK_GAP_MS, ASK_GAP_MS]) {
      const made = setup({ answers: [null, READING] });
      expect(await made.position.ask(gap)).toBe(true);
      made.ms += 2010;
      // Still out of sight: the gap stands, as it always did.
      expect(await made.position.ask(gap)).toBe(false);
      made.hidden = false;
      expect(await made.position.ask(gap)).toBe(true);
      expect([gap, made.calls, made.position.current()?.lat]).toEqual([gap, 2, READING.latitude]);
      // A reading that was kept counts as any other.
      expect(await made.position.ask(gap)).toBe(false);
    }
  });

  it('that gave a reading counts, and so does a null taken in front', async () => {
    const kept = setup({ answers: [READING] });
    await kept.position.ask(QUICK_GAP_MS);
    kept.hidden = false;
    expect(await kept.position.ask(QUICK_GAP_MS)).toBe(false);
    const front = setup({ answers: [null], hidden: false });
    await front.position.ask(QUICK_GAP_MS);
    expect(await front.position.ask(QUICK_GAP_MS)).toBe(false);
    expect([kept.calls, front.calls]).toEqual([1, 1]);
  });

  it('a host that says nothing of the page is the host of 1.1.8: the gap stands', async () => {
    const calls = [];
    let ms = 0;
    const position = createPosition({ locate: async () => { calls.push(ms); return null; }, now: () => ms, wait: never });
    position.enable(true);
    await position.ask(QUICK_GAP_MS);
    ms += QUICK_GAP_MS - 1;
    expect(await position.ask(QUICK_GAP_MS)).toBe(false);
    expect(calls).toEqual([0]);
  });
});

describe('the stream that is held beside that of the Route page', () => {
  it('runs alone, gives way to the stream of the Route page, and comes back after it: one stream at a time', () => {
    const made = setup({ hidden: false });
    made.position.hold(true, GENTLE);
    made.position.hold(true, GENTLE);
    expect(made.host).toEqual([['watch', GENTLE]]);
    made.position.stream(true, ROUTE);
    expect(made.host).toEqual([['watch', GENTLE], ['unwatch'], ['watch', ROUTE]]);
    // The held stream ending under the Route page changes nothing that runs.
    made.position.hold(false);
    made.position.hold(true, GENTLE);
    expect(made.host).toHaveLength(3);
    made.position.stream(false);
    expect(made.host.slice(3)).toEqual([['unwatch'], ['watch', GENTLE]]);
    made.position.hold(false);
    expect(made.host.at(-1)).toEqual(['unwatch']);
    expect(made.position.streamed().running).toBe(false);
  });

  it('feeds its readings in like any stream, and counts them by whether the page was in front', () => {
    const made = setup({ hidden: false });
    made.position.hold(true, GENTLE);
    made.tell('stream.start', { started: true, type: 'boolean', ...GENTLE });
    made.listener(READING);
    made.hidden = true;
    made.listener(READING);
    made.listener({ latitude: 'x' });
    expect(made.position.current()).toMatchObject({ lat: READING.latitude, lng: READING.longitude });
    expect(made.position.streamed()).toEqual({ running: true, gentle: true, started: true, heard: 3, kept: 2 });
    made.position.hold(false);
    expect(made.kinds('stream.count')).toEqual([{ heard: 3, visN: 1, hidN: 2 }]);
    expect(made.kinds('stream.stop')).toEqual([{ heard: 3, kept: 2 }]);
    // Never a figure of the reading.
    expect(JSON.stringify(made.notes)).not.toMatch(/43\.12|141\.98/);
  });

  it('is counted once a minute at most, and the watchdog never asks a reading or starts it anew', () => {
    const made = setup();
    made.position.hold(true, GENTLE);
    for (let tick = 0; tick < 20; tick += 1) { made.ms += 15000; made.position.watchdog(20000, 60000); }
    expect(made.kinds('stream.count')).toHaveLength(5);
    expect(made.kinds('stream.count')[0]).toEqual({ heard: 0, visN: 0, hidN: 0 });
    expect([made.calls, made.host, made.kinds('stream.quiet'), made.kinds('stream.restart')]).toEqual([0, [['watch', GENTLE]], [], []]);
    // The stream of the Route page is still looked after, and is not counted.
    made.position.stream(true, ROUTE);
    made.ms += 20000;
    made.position.watchdog(20000, 60000);
    expect([made.calls, made.kinds('stream.quiet').length, made.kinds('stream.count').length]).toEqual([1, 1, 6]);
  });

  it('the stream of the Route page is started anew without the held one coming in between, and a held one that runs is left alone', () => {
    const made = setup({ hidden: false });
    made.position.hold(true, GENTLE);
    made.position.restart();
    expect(made.host).toEqual([['watch', GENTLE]]);
    made.position.stream(true, ROUTE);
    const before = made.kinds('stream.count').length;
    made.position.restart();
    expect(made.host.slice(3)).toEqual([['unwatch'], ['watch', ROUTE]]);
    expect([made.kinds('stream.count').length, made.position.streamed().gentle]).toEqual([before, false]);
    // With no stream running nothing is started.
    made.position.stream(false);
    made.position.hold(false);
    made.position.restart();
    expect(made.host.at(-1)).toEqual(['unwatch']);
  });

  it('ends with Location, and is never started while Location is off', () => {
    const made = setup();
    made.position.hold(true, GENTLE);
    made.position.enable(false);
    expect(made.host).toEqual([['watch', GENTLE], ['unwatch']]);
    made.position.hold(true, GENTLE);
    made.position.enable(true);
    expect(made.host).toHaveLength(2);
    expect(made.position.streamed()).toMatchObject({ running: false });
  });
});
