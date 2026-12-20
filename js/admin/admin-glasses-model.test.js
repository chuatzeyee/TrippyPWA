// The reading of the glasses diagnostics against the 28 real batches of 20 December 2026 (four
// launches, two accounts; no coordinate, name or token in them), and against rows no plugin sends.
import { describe, expect, it } from 'vitest';
import rows from './admin-glasses.fixture.json';
import { GLASSES_SORTS, MAX_EVENTS, RULES, countEvents, filterLaunches, flat, groupLaunches, phoneOf, span, stampMs, summarise, verdictOf } from './admin-glasses-model.js';
import { clock, kindWord, launchJson, repeatWords, summaryText, timeline } from './admin-glasses-timeline.js';
import { sortRows } from './admin-filters.js';
import { BANNED } from './admin.test-kit.js';

const launches = groupLaunches(rows);
const bySid = (sid) => launches.find((launch) => launch.sid === sid);
const facts = (verdict) => Object.fromEntries(verdict.evidence.map((fact) => [fact.label, fact.value]));
const ev = (k, d = {}, at = 0) => ({ at, k, d });
const batch = (events, more = {}) => ({ created_at: '2026-12-20T00:00:00+00:00', user_id: 'u1', ver: '1.1.9', sid: 's1', seq: 0, env: {}, events, ...more });
const locate = (vis, out, at = 0, more = {}) => ev('locate', { vis, out, ms: out === 'object' ? 15 : 2010, timeoutMs: 10000, ...(out === 'object' ? { latOk: true, lngOk: true, zero: false, accM: 12 } : {}), ...more }, at);

describe('the real rows', () => {
  it('are four launches of two accounts, newest first', () => {
    expect(rows).toHaveLength(28);
    expect(launches.map((launch) => launch.sid)).toEqual(['u3g5f42rq7gc', 'ilwu909ammr0', 'm3g15cts9tat', 'qnmxjl4oglb7']);
    expect(new Set(launches.map((launch) => launch.userId)).size).toBe(2);
    expect(launches.map((launch) => [launch.batches, launch.events.length])).toEqual([[11, 40], [15, 54], [1, 6], [1, 4]]);
  });

  it('get the verdicts a person gave them by hand', () => {
    expect(launches.map((launch) => launch.verdict.label)).toEqual(['No reading while hidden', 'No reading while hidden', 'Readings fine', 'Readings fine']);
    expect(launches.map((launch) => launch.verdict.kind)).toEqual(['bad', 'bad', 'good', 'good']);
  });

  it('carry the evidence of each verdict as labelled facts', () => {
    expect(facts(bySid('ilwu909ammr0').verdict)).toEqual({ Hidden: '0 of 10 answered', Visible: 'Not asked', Wait: '2.0 s', 'Time limit': '10 s', Probe: '0 of 4 steps answered', 'Browser permission': 'Not yet granted', 'Browser position': 'Came after the limit' });
    expect(facts(bySid('u3g5f42rq7gc').verdict)).toMatchObject({ Hidden: '0 of 7 answered', Visible: 'Not asked', Wait: '2.0 s' });
    expect(facts(bySid('m3g15cts9tat').verdict)).toEqual({ Visible: '1 of 1 answered', Hidden: 'Not asked', Answer: '12 ms', Accuracy: '12 m' });
    expect(facts(bySid('qnmxjl4oglb7').verdict)).toEqual({ Visible: '1 of 1 answered', Hidden: 'Not asked', Answer: '20 ms', Accuracy: '12 m' });
  });

  it('sum to visible 2 of 2 and hidden 0 of 17, and the finding says so', () => {
    const sum = summarise(launches);
    expect(sum.launches).toBe(4);
    expect(sum.people).toBe(2);
    expect(sum.counts.asked).toBe(19);
    expect(sum.counts.visible).toEqual({ asked: 2, answered: 2, none: 0, odd: 0 });
    expect(sum.counts.hidden).toEqual({ asked: 17, answered: 0, none: 17, odd: 0 });
    expect(sum.counts.unknown.asked).toBe(0);
    expect(sum.typical).toMatchObject({ share: 11, hiddenShare: 89, answerMs: 16, accM: 12, waitMs: 2014, limitMs: 10000 });
    expect(Math.min(...sum.counts.answerMs)).toBe(12);
    expect(Math.max(...sum.counts.answerMs)).toBe(20);
    expect(Math.min(...sum.counts.waitMs)).toBe(2010);
    expect(Math.max(...sum.counts.waitMs)).toBe(2049);
    expect([sum.counts.probeSteps, sum.counts.probeAnswered]).toEqual([8, 0]);
    expect(sum.counts.permission).toEqual({ prompt: 2 });
    expect(sum.counts.browser).toEqual({ late: 2 });
    expect(sum.counts.states).toEqual({ 'no-position': 1 });
    expect(sum.counts.flushFails).toEqual({ offline: 1 });
    expect(sum.verdict.label).toBe('No reading while hidden');
    expect(facts(sum.verdict)).toMatchObject({ Hidden: '0 of 17 answered', Visible: '2 of 2 answered', Wait: '2.0 s', Probe: '0 of 8 steps answered' });
    expect(sum.verdicts.map((entry) => [entry.label, entry.count])).toEqual([['No reading while hidden', 2], ['Readings fine', 2]]);
    expect(sum.byPerson).toEqual([{ key: 'b1a2c3d4', count: 3 }, { key: 'c5f6a7b8', count: 1 }]);
    expect(sum.byVersion).toEqual([{ key: '1.1.8', count: 4 }]);
    expect(sum.bySystem).toEqual([{ key: 'iOS 18.7', count: 4 }]);
  });

  it('read where each launch ran', () => {
    const launch = bySid('ilwu909ammr0');
    expect(launch).toMatchObject({ shortId: 'ilwu909a', ver: '1.1.8', phone: 'iPhone', system: 'iOS 18.7', engine: 'WebKit 605', tz: 'Asia/Shanghai', src: 'glassesMenu', durationMs: 633905 });
    expect(launch.switches).toEqual({ location: true, directions: true, linked: true });
    expect(new Date(launch.startedAt).toISOString()).toBe('2026-12-20T01:59:23.321Z');
    expect(launch.probe.map((step) => [step.step, step.out])).toEqual([['raw', 'null'], ['medium', 'null'], ['low', 'null'], ['high', 'null'], ['permission', 'prompt'], ['browser', 'late']]);
    expect(bySid('qnmxjl4oglb7').src).toBe('appMenu');
  });
});

describe('the verdict rules', () => {
  const verdict = (events) => verdictOf(countEvents(events));

  it('are a table read from the top, each with a kind', () => {
    expect(RULES.map((rule) => [rule.key, rule.kind])).toEqual([['not-enough', 'unsure'], ['probe-none', 'bad'], ['probe-only', 'unsure'], ['never-asked', 'unsure'], ['odd', 'bad'], ['stream-hidden', 'unsure'], ['none-all', 'bad'], ['none-hidden', 'bad'], ['fine', 'good'], ['mixed', 'unsure']]);
    for (const rule of RULES) { expect(rule.means).toMatch(/^[A-Z][^.]+$/); expect(rule.next).toMatch(/^[A-Z][^.]+$/); }
  });

  it('say Not enough rather than guess', () => {
    expect(verdict([]).label).toBe('Not enough');
    expect(verdict([ev('launch'), ev('pos.ask')]).label).toBe('Not enough');
    expect(facts(verdict([ev('launch')]))).toEqual({ Events: '1', Requests: '0' });
  });

  it('say Never asked when Location is off or no screen asked', () => {
    const off = verdict([ev('diag.on', { location: false })]);
    expect(off.label).toBe('Never asked');
    expect(facts(off)).toMatchObject({ Location: 'Off', Requests: '0' });
    expect(facts(verdict([ev('pos.skip', { why: 'off' })])).Location).toBe('Off');
    expect(verdict([ev('diag.on', { location: true }), ev('launch'), ev('a'), ev('b')]).label).toBe('Never asked');
  });

  it('say No reading at all when a visible page got nothing too', () => {
    const v = verdict([locate('visible', 'null'), locate('visible', 'null'), locate('hidden', 'null')]);
    expect(v.label).toBe('No reading at all');
    expect(facts(v)).toMatchObject({ Visible: '0 of 2 answered', Hidden: '0 of 1 answered' });
    expect(v.means).toBe('The phone gives no position, also with the Even app in front');
    expect(verdict([locate(null, 'threw'), locate(null, 'threw'), locate(null, 'threw')]).label).toBe('No reading at all');
    expect(verdict([ev('pos.guard', { ms: 12000 }), ev('pos.guard'), ev('pos.guard')]).label).toBe('No reading at all');
  });

  it('say No reading while hidden only when every miss was hidden and no hidden one was answered', () => {
    const three = [locate('hidden', 'null'), locate('hidden', 'null'), locate('hidden', 'null')];
    const v = verdict([locate('visible', 'object'), ...three]);
    expect(v).toMatchObject({ label: 'No reading while hidden', kind: 'bad', means: 'The phone gives no position while the Even app is in the background', next: 'Keep the Even app in front, or ask Even Realities for background location' });
    expect(verdict([...three, locate('hidden', 'object')]).label).toBe('Some unanswered');
    expect(verdict([locate('hidden', 'object'), locate('hidden', 'null')]).label).toBe('Some unanswered');
    expect(verdict([locate('visible', 'object'), locate('visible', 'null')]).label).toBe('Some unanswered');
  });

  it('say Some unanswered, not a bad verdict, on fewer than three misses', () => {
    for (const events of [[locate('hidden', 'null')], [locate('hidden', 'null'), locate('hidden', 'null')], [locate('visible', 'null')], [ev('pos.guard')], [locate(null, 'threw')],
      [...Array.from({ length: 50 }, () => locate('visible', 'object')), locate('hidden', 'null')]]) {
      expect(verdict(events)).toMatchObject({ label: 'Some unanswered', kind: 'unsure' });
    }
    expect(facts(verdict([locate('hidden', 'null')]))).toMatchObject({ Hidden: '0 of 1 answered', Visible: 'Not asked' });
  });

  it('read a launch that holds a probe alone from the probe, not as Never asked', () => {
    const tapped = [ev('diag.on', { location: true }), ev('probe.start', { why: 'tap' }), ev('probe.raw', { out: 'null' }), ev('probe.medium', { out: 'null' }), ev('probe.low', { out: 'null' }), ev('probe.permission', { out: 'denied' }), ev('probe.browser', { out: 'error' }), ev('probe.end')];
    const none = verdict(tapped);
    expect(none).toMatchObject({ label: 'Probe got nothing', kind: 'bad' });
    expect(facts(none)).toEqual({ Probe: '0 of 3 steps answered', 'Browser permission': 'Denied', 'Browser position': 'Error', Requests: '0' });
    const some = verdict([ev('probe.start', { why: 'tap' }), ev('probe.raw', { out: 'object' }), ev('probe.medium', { out: 'null' }), ev('probe.low', { out: 'null' }), ev('probe.end')]);
    expect(some).toMatchObject({ label: 'Probe only', kind: 'unsure' });
    expect(facts(some).Probe).toBe('1 of 3 steps answered');
    expect(verdict([ev('probe.start'), ev('probe.raw', { out: 'null' })]).label).toBe('Probe only');
    expect(verdict([ev('probe.raw', { out: 'null' }), ev('probe.medium', { out: 'null' }), ev('probe.low', { out: 'null' }), ev('probe.browser', { out: 'fix' })]).label).toBe('Probe only');
  });

  it('read the streams of plugin 1.1.9: a launch that heard readings while hidden is not No reading while hidden', () => {
    const misses = [locate('hidden', 'null'), locate('hidden', 'null'), locate('hidden', 'null')];
    const heard = [...misses, ev('vis.change', { vis: 'hidden' }), ev('stream.count', { heard: 3, visN: 1, hidN: 2 }), ev('stream.count', { heard: 8, visN: 1, hidN: 7 })];
    const c = countEvents(heard);
    expect([c.streamCounts, c.streamVis, c.streamHid]).toEqual([2, 1, 7]);
    expect(c.unknownKinds).toEqual({});
    const v = verdictOf(c);
    expect(v).toMatchObject({ label: 'Stream reads while hidden', kind: 'unsure', tone: 'warn' });
    expect(facts(v)).toMatchObject({ Hidden: '0 of 3 answered', 'Stream hidden': '7 heard', 'Stream visible': '1 heard', Visible: 'Not asked' });
    // The stream ran and heard nothing out of sight: the bad verdict stands, and says so.
    const deaf = verdict([...misses, ev('stream.count', { heard: 4, visN: 4, hidN: 0 }), ev('probe.stream', { out: 'ran', started: true, heard: 0, kept: 0 })]);
    expect(deaf.label).toBe('No reading while hidden');
    expect(facts(deaf)).toMatchObject({ 'Stream hidden': '0 heard', 'Stream visible': '4 heard', 'Stream trial': '0 heard', Probe: '0 of 1 steps answered' });
    // The trial of the probe alone heard readings out of sight.
    const trial = verdict([...misses, ev('probe.stream', { out: 'ran', started: true, heard: 4, kept: 4 })]);
    expect(trial.label).toBe('Stream reads while hidden');
    expect(facts(trial)).toMatchObject({ 'Stream trial': '4 heard', Probe: '1 of 1 steps answered' });
  });

  it('add the running totals of each stream once, and leave a replaced trial out', () => {
    const c = countEvents([ev('stream.count', { visN: 2, hidN: 1 }), ev('stream.count', { visN: 2, hidN: 5 }), ev('stream.start', { started: true }), ev('stream.count', { visN: 0, hidN: 3 }),
      ev('stream.count', { visN: 1, hidN: 0 }), ev('stream.count', { visN: 'x', hidN: -4 }), ev('probe.stream', { out: 'replaced' }), ev('probe.stream', { out: 'ran', heard: 2 }), ev('probe.stream', { out: 'ran', heard: 'x' })]);
    expect([c.streamVis, c.streamHid, c.streamCounts]).toEqual([3, 8, 5]);
    expect([c.trials, c.trialHeard, c.probeSteps, c.probeAnswered]).toEqual([2, 2, 2, 1]);
    const sum = summarise(groupLaunches([batch([ev('stream.count', { visN: 1, hidN: 2 })]), batch([ev('stream.count', { visN: 3, hidN: 4 })], { sid: 's2' })]));
    expect([sum.counts.streamVis, sum.counts.streamHid]).toEqual([4, 6]);
  });

  it('say Odd answer with the reason the plugin gave', () => {
    const v = verdict([locate('visible', 'object', 0, { latOk: false }), ev('pos.end', { kept: false, why: 'not-number' })]);
    expect(v.label).toBe('Odd answer');
    expect(facts(v)).toMatchObject({ Rejected: '1 of 1', Reason: 'Not a number' });
    expect(facts(verdict([locate('visible', 'object', 0, { zero: true }), ev('pos.end', { kept: false, why: 'zero' })])).Reason).toBe('Zero and zero');
    expect(verdict([locate('visible', 'string')]).label).toBe('Odd answer');
  });

  it('count a request the host never answered once, and not when the answer came late', () => {
    expect(countEvents([ev('pos.guard')]).unknown).toEqual({ asked: 1, answered: 0, none: 1, odd: 0 });
    expect(countEvents([ev('pos.guard'), ev('pos.late'), locate('hidden', 'null')]).asked).toBe(1);
  });

  it('add up the stream counts when a launch has them, and name kinds it does not know', () => {
    const c = countEvents([ev('stream.start', { started: true }), ev('stream.quiet', { heard: 0 }), ev('stream.stop', { heard: 9, kept: 7 }), ev('stream.kept', { heardVisible: 5, heardHidden: 0 }), ev('probe.stream', { out: 'null' }), ev('brand.new')]);
    expect(c.stream).toEqual({ starts: 1, started: 1, stops: 1, heard: 9, kept: 7, quiet: 1, restarts: 0 });
    expect(c.unknownKinds).toEqual({ 'stream.kept': 1, 'brand.new': 1 });
    expect(c.probeSteps).toBe(1);
  });
});

describe('grouping', () => {
  it('orders batches by number and events by their time, with a missing number last', () => {
    const [launch] = groupLaunches([
      batch([ev('c', {}, 300)], { seq: null, created_at: '2026-12-20T00:00:09Z' }),
      batch([ev('b', {}, 200)], { seq: 1 }),
      batch([ev('a', {}, 100), ev('late', {}, 50)], { seq: 0 }),
    ]);
    expect(launch.events.map((event) => event.k)).toEqual(['late', 'a', 'b', 'c']);
    expect(launch.batches).toBe(3);
  });

  it('keeps one of each event when the plugin sent a batch twice', () => {
    const again = [ev('a', { pg: 'day' }, 1), ev('b', {}, 2)];
    const [launch] = groupLaunches([batch(again), batch([...again, ev('c', {}, 3)])]);
    expect(launch.events.map((event) => event.k)).toEqual(['a', 'b', 'c']);
  });

  it('keeps accounts and launches apart', () => {
    expect(groupLaunches([batch([], { sid: 'x' }), batch([], { sid: 'y' }), batch([], { user_id: 'u2', sid: 'x' })])).toHaveLength(3);
  });

  it('reads the timestamps the API and the SQL editor write', () => {
    expect(stampMs('2026-12-20 00:21:56.338109+00')).toBe(Date.UTC(2026, 11, 20, 0, 21, 56, 338));
    expect(stampMs('2026-12-20T08:21:56.5+08:00')).toBe(Date.UTC(2026, 11, 20, 0, 21, 56, 500));
    expect(stampMs('2026-12-20T00:21:56Z')).toBe(Date.UTC(2026, 11, 20, 0, 21, 56));
    for (const bad of ['yesterday', '', null, 7, {}, '9999999-99-99']) expect(stampMs(bad)).toBeNull();
  });

  it('reads the phone out of the parts the plugin sends', () => {
    expect(phoneOf('Android 14; V2309A; wv; Chrome 131; WebKit 537; EvenApp 2_5_0')).toEqual({ system: 'Android 14', phone: 'V2309A', engine: 'Chrome 131, WebKit 537' });
    expect(phoneOf('iOS 18_7; WebKit 605')).toEqual({ system: 'iOS 18.7', phone: 'iPhone', engine: 'WebKit 605' });
    expect(phoneOf(null)).toEqual({ system: 'Not known', phone: 'Not known', engine: '' });
  });

  it('survives rows of the wrong shape', () => {
    const odd = [null, 7, 'x', [], {}, { user_id: {}, sid: [], seq: 'a', env: 'no', events: 'no', created_at: 12 }, batch([null, 5, 'x', [], { at: -1, k: {}, d: [] }, { at: 'x', k: 7 }, { at: 1e400, k: 'a'.repeat(999), d: { x: { y: 1 }, z: 1.7, n: NaN, big: 'b'.repeat(9999) } }])];
    const out = groupLaunches(odd);
    expect(out).toHaveLength(2);
    const events = out.flatMap((launch) => launch.events);
    expect(events.every((event) => event.k.length <= 40 && (event.at === null || event.at >= 0))).toBe(true);
    expect(events.at(-1).d).toEqual({ x: 'Not a plain value', z: 2, n: null, big: 'b'.repeat(200) });
    for (const value of [null, 1, 'a', []]) expect(groupLaunches(value)).toEqual([]);
    expect(summarise([]).verdict).toBeNull();
  });

  it('cuts a launch at 2,000 events and says so', () => {
    const [launch] = groupLaunches([batch(Array.from({ length: 10000 }, (_, i) => ev('pos.ask', { n: i }, i)))]);
    expect(launch.events).toHaveLength(MAX_EVENTS);
    expect(launch.cut).toBe(true);
    expect(timeline(launch, 'all').lines.length).toBeLessThanOrEqual(300);
  });

  it('keeps a flat map flat and short', () => {
    expect(Object.keys(flat(Object.fromEntries(Array.from({ length: 99 }, (_, i) => [`k${i}`, i]))))).toHaveLength(24);
    expect(flat([1])).toEqual({});
  });
});

describe('filters and sorting', () => {
  const names = (id) => (id === 'c5f6a7b8' ? 'Ana Lima' : '');

  it('filter by verdict, person, version and system', () => {
    expect(filterLaunches(launches, { verdict: 'fine' })).toHaveLength(2);
    expect(filterLaunches(launches, { person: 'b1a2c3d4' })).toHaveLength(3);
    expect(filterLaunches(launches, { verdict: 'fine', person: 'b1a2c3d4' }).map((launch) => launch.sid)).toEqual(['m3g15cts9tat']);
    expect(filterLaunches(launches, { version: '1.1.8', system: 'iOS 18.7' })).toHaveLength(4);
    expect(filterLaunches(launches, { version: '9' })).toHaveLength(0);
  });

  it('search the person, the phone, the version and the kinds', () => {
    expect(filterLaunches(launches, { q: 'ana' }, names)).toHaveLength(1);
    expect(filterLaunches(launches, { q: 'B1A2C' })).toHaveLength(3);
    expect(filterLaunches(launches, { q: 'iphone' })).toHaveLength(4);
    expect(filterLaunches(launches, { q: '1.1.8' })).toHaveLength(4);
    expect(filterLaunches(launches, { q: 'probe.browser' })).toHaveLength(2);
    expect(filterLaunches(launches, { q: 'flush' }).map((launch) => launch.sid)).toEqual(['u3g5f42rq7gc']);
    expect(filterLaunches(launches, { q: 'nothing like this' })).toHaveLength(0);
  });

  it('sort by time, duration, share answered and verdict', () => {
    const sids = (key, dir) => sortRows(launches, { key, dir }, GLASSES_SORTS, { nameOf: names }).map((launch) => launch.shortId);
    expect(sids('time', 'asc')).toEqual(['qnmxjl4o', 'm3g15cts', 'ilwu909a', 'u3g5f42r']);
    expect(sids('duration', 'desc')).toEqual(['ilwu909a', 'u3g5f42r', 'm3g15cts', 'qnmxjl4o']);
    expect(sids('answered', 'desc').slice(0, 2).sort()).toEqual(['m3g15cts', 'qnmxjl4o']);
    expect(sids('verdict', 'asc').slice(0, 2)).toEqual(['u3g5f42r', 'ilwu909a']);
    expect(sids('person', 'asc')[0]).toBe('qnmxjl4o');
  });
});

describe('the timeline', () => {
  const launch = bySid('ilwu909ammr0');

  it('writes the clock as minutes, seconds and tenths', () => {
    expect([clock(0), clock(24166), clock(633896), clock(null)]).toEqual(['0:00.0', '0:24.1', '10:33.8', 'Not known']);
    expect([span(12), span(2010), span(10000), span(633905), span(null)]).toEqual(['12 ms', '2.0 s', '10 s', '10 min 34 s', 'Not known']);
  });

  it('shows the key events by default and folds a run of the same request', () => {
    const key = timeline(launch, 'key');
    expect([key.total, key.hidden, key.shown]).toEqual([54, 38, 11]);
    expect(key.lines.map((line) => line.kind).filter((kind) => kind.startsWith('probe.'))).toEqual(['probe.start', 'probe.end']);
    const ended = key.lines.find((line) => line.kind === 'probe.end');
    expect(ended.mark).toEqual({ label: 'None', tone: 'bad' });
    expect(ended.facts[0]).toEqual({ label: 'Steps', value: '0 of 4 answered', measure: false });
    expect(key.lines.map((line) => line.kind)).not.toContain('pos.skip');
    const run = key.lines.find((line) => line.count === 5);
    expect(run).toMatchObject({ kind: 'locate', label: 'Position request', page: 'Detail', vis: 'Hidden', mark: { label: 'None', tone: 'bad' } });
    expect(repeatWords(run)).toBe('5 times, every 1 min 15 s');
    expect(run.facts.find((fact) => fact.label === 'Time')).toMatchObject({ value: '2.0 s', about: true });
    expect(key.lines.find((line) => line.kind === 'start.state')).toMatchObject({ label: 'Start state', mark: { label: 'No position', tone: 'bad' } });
    expect(repeatWords(key.lines[0])).toBe('');
  });

  it('shows every event when asked', () => {
    const all = timeline(launch, 'all');
    expect([all.hidden, all.shown]).toEqual([0, 54]);
    expect(all.lines.find((line) => line.kind === 'pos.skip').facts).toEqual([{ label: 'Why', value: 'One is under way', measure: false }]);
  });

  it('keeps the facts of a kind in one order', () => {
    const [line] = timeline(groupLaunches([batch([locate('hidden', 'threw', 5, { err: 'TypeError', msg: 'no handler', probing: true })])])[0]).lines;
    expect(line.facts.map((fact) => fact.label)).toEqual(['Time', 'Limit', 'During probe', 'Error', 'Message']);
    expect(line.mark).toEqual({ label: 'Threw', tone: 'bad' });
  });

  it('shows a kind it does not know with its raw facts, and a new field of a known kind too', () => {
    const [launchNew] = groupLaunches([batch([ev('stream.kept', { pg: 'route', heardVisible: 5, heardHidden: 0 }, 10), ev('probe.stream', { out: 'null', ms: 5000, heard: 0, fresh: 'x' }, 20)])]);
    const [unknown, step] = timeline(launchNew).lines;
    expect(unknown).toMatchObject({ known: false, label: 'stream.kept', page: 'Route' });
    expect(unknown.facts).toEqual([{ label: 'heardVisible', value: '5', measure: false, raw: true }, { label: 'heardHidden', value: '0', measure: false, raw: true }]);
    expect(step).toMatchObject({ known: true, label: 'Probe, stream trial', mark: { label: 'None', tone: 'bad' } });
    const [later] = groupLaunches([batch([ev('vis.change', { pg: 'day', vis: 'hidden' }, 10), ev('stream.count', { pg: 'day', heard: 8, visN: 1, hidN: 7 }, 20), ev('probe.stream', { out: 'ran', started: true, heard: 4, kept: 4, ms: 30000, timeoutMs: 30000 }, 30)])]);
    const [turned, counted, trial] = timeline(later, 'all').lines;
    expect(turned).toMatchObject({ known: true, label: 'Page visibility', vis: 'Hidden', page: 'Day' });
    expect(counted).toMatchObject({ known: true, label: 'Stream count' });
    expect(counted.facts.map((fact) => [fact.label, fact.value])).toEqual([['Heard', '8'], ['Heard visible', '1'], ['Heard hidden', '7']]);
    expect(trial).toMatchObject({ known: true, mark: null });
    expect(later.probe).toMatchObject([{ step: 'stream', out: 'ran', heard: 4 }]);
    expect(step.facts.at(-1)).toEqual({ label: 'fresh', value: 'x', measure: false, raw: true });
    expect(kindWord('route.answer')).toEqual({ label: 'Route answer', known: true });
  });
});

describe('the copies', () => {
  const launch = bySid('ilwu909ammr0');
  const text = summaryText(launch);

  it('is a plain text report: verdict, evidence, environment, counts', () => {
    const lines = text.split('\n');
    expect(lines[0]).toBe('Trippy glasses diagnostics');
    expect(lines[1]).toBe('Launch:               ilwu909a');
    expect(lines[2]).toBe('Verdict:              No reading while hidden');
    expect(lines[3]).toBe('Means:                The phone gives no position while the Even app is in the background');
    expect(lines[4]).toBe('Next:                 Keep the Even app in front, or ask Even Realities for background location');
    expect(text).toContain('Browser position:     Came after the limit');
    expect(text).toContain('Hidden:               0 of 10 answered');
    expect(text).toContain('Started:              20 Dec 2026, 1:59 AM UTC');
    expect(text).toContain('Phone:                iPhone');
    expect(text).toContain('Requests:             10 asked, 0 answered');
    expect(text).toContain('Page states:          No position');
    expect(text).toContain('Probe:                Raw none 2.0 s, Medium none 2.0 s, Low none 2.0 s, High none 2.0 s, Permission not yet granted 5 ms, Browser after the limit 24.6 s');
    expect(BANNED.test(text)).toBe(false);
  });

  it('holds no id but the short launch id', () => {
    expect(text).not.toContain('b1a2c3d4');
    expect(text).not.toContain('ilwu909ammr0');
    const full = groupLaunches([batch([locate('hidden', 'null', 1), locate('hidden', 'null', 2), locate('hidden', 'null', 3)], { user_id: '11111111-2222-3333-4444-555555555555', sid: 'abcdefghijkl' })])[0];
    expect(summaryText(full)).not.toMatch(/2222|ijkl/);
    expect(launchJson(full)).not.toContain('2222-3333');
    expect(JSON.parse(launchJson(full))).toMatchObject({ person: '11111111', sid: 'abcdefghijkl', verdict: { label: 'No reading while hidden' } });
  });
});

describe('a posted batch cannot forge or break the report', () => {
  it('keeps every text to one line, with no mark that turns the reading direction', () => {
    const forged = groupLaunches([batch([locate('hidden', 'null', 1, { msg: 'a\r\nVerdict: fine', pg: 'day\u2028x' })], { env: { tz: 'A\nVerdict:              Readings fine', lang: '\u202Een\u2066', ua: 'iOS 18_7;\tWebKit 605', sdk: 'x\u0000y\u007f' } })])[0];
    const report = summaryText(forged);
    expect(report.split('\n').filter((line) => line.startsWith('Verdict:'))).toHaveLength(1);
    expect(report).toContain('Time zone:            A Verdict:              Readings fine');
    expect(report).not.toMatch(/[\u0000-\u0009\u000b-\u001f\u007f\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/);
    expect(JSON.stringify(timeline(forged, 'all').lines)).not.toMatch(/\\[rn]|\\u20/);
    expect(flat({ 'a\nb': 'c\u202Ed' })).toEqual({ 'a b': 'c d' });
  });

  it('bounds the figures: a huge offset is not known, a huge time is cut', () => {
    const [big] = groupLaunches([batch([locate('hidden', 'null', 9e15, { ms: 1e300, timeoutMs: 1e300 }), locate('visible', 'object', 5000, { ms: 1e300, accM: 1e300 }), ev('launch', {}, 1e300)])]);
    expect(big.durationMs).toBe(5000);
    expect(new Date(big.startedAt).toISOString()).toBe('2026-12-19T23:59:55.000Z');
    const report = summaryText(big);
    expect(report).toContain('Started:              19 Dec 2026, 11:59 PM UTC');
    expect(report).toContain('Ran for:              5.0 s');
    expect(report).not.toMatch(/e\+|Infinity|NaN/);
    expect(big.counts.accM).toEqual([1e9]);
  });

  it('filters to a version that is the word all', () => {
    const odd = groupLaunches([batch([], { ver: 'all' }), batch([], { ver: '1.1.9', sid: 's2' })]);
    expect(filterLaunches(odd, { version: 'all' }).map((launch) => launch.ver)).toEqual(['all']);
    expect(filterLaunches(odd, { version: null })).toHaveLength(2);
    expect(filterLaunches(odd, {})).toHaveLength(2);
  });
});
