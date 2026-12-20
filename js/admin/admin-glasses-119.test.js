// A launch of plugin 1.1.9 on the page: the kept stream (stream.count), the visibility turns and the
// stream trial of the probe are read into the verdict, the probe table and the timeline.
import { describe, expect, it } from 'vitest';
import { glassesHtml, glassesState } from './admin-glasses.js';
import { groupLaunches } from './admin-glasses-model.js';
import { summaryText } from './admin-glasses-timeline.js';
import { BANNED, NOW, TZ, textOf } from './admin.test-kit.js';

const miss = (at) => ({ at, k: 'locate', d: { pg: 'day', vis: 'hidden', out: 'null', ms: 2010, timeoutMs: 10000 } });
const row = (events, more = {}) => ({ created_at: '2026-12-20T02:00:00+00:00', user_id: 'u9', ver: '1.1.9', sid: 'nineteen0001', seq: 0, env: { ua: 'iOS 18_7; WebKit 605', tz: 'Asia/Shanghai' }, events, ...more });
const heard = [
  { at: 0, k: 'diag.on', d: { pg: 'day', location: true, directions: true, linked: true } },
  { at: 500, k: 'stream.start', d: { pg: 'day', started: true, intervalMs: 15000, distanceFilter: 25 } },
  { at: 900, k: 'vis.change', d: { pg: 'day', vis: 'hidden' } },
  miss(2000), miss(80000), miss(160000),
  { at: 60000, k: 'stream.count', d: { pg: 'day', heard: 4, visN: 1, hidN: 3 } },
  { at: 120000, k: 'stream.count', d: { pg: 'day', heard: 8, visN: 1, hidN: 7 } },
  { at: 170000, k: 'probe.start', d: { pg: 'day', why: 'null' } },
  { at: 200000, k: 'probe.stream', d: { pg: 'day', out: 'ran', started: true, heard: 4, kept: 4, ms: 30000, timeoutMs: 30000 } },
  { at: 200100, k: 'probe.end', d: { pg: 'day', ms: 30100 } },
];
const page = (launches, glasses = {}) => glassesHtml({ now: NOW, timeZone: TZ, data: { people: [] }, glasses: { ...glassesState(), status: 'ready', launches, ...glasses } });

describe('a launch of plugin 1.1.9', () => {
  const [launch] = groupLaunches([row(heard)]);
  const html = page([launch], { openId: launch.id });

  it('does not say No reading while hidden when its own rows heard readings out of sight', () => {
    expect(launch.verdict).toMatchObject({ key: 'stream-hidden', label: 'Stream reads while hidden', kind: 'unsure' });
    expect(textOf(html)).toContain('Means Single requests get nothing in the background, a running stream still does');
    expect(textOf(html)).toMatch(/Hidden 0 of 3 answered Stream hidden 7 heard Stream visible 1 heard Stream trial 4 heard/);
    expect(html).not.toContain('No reading while hidden');
    expect(summaryText(launch)).toContain('Stream hidden:        7 heard');
    expect(summaryText(launch)).toContain('Stream heard:         1 visible, 7 hidden');
  });

  it('shows the trial in the probe table and knows the new kinds', () => {
    expect(textOf(html)).toMatch(/Stream 4 heard 30 s 30 s/);
    expect(html).not.toContain('New kind');
    expect(textOf(html)).toMatch(/Probe ends Day Steps 1 of 1 answered/);
    const all = page([launch], { openId: launch.id, mode: 'all' });
    expect(textOf(all)).toMatch(/Page visibility Day Hidden/);
    expect(textOf(all)).toMatch(/Stream count Day Heard 8 Heard visible 1 Heard hidden 7/);
    expect(BANNED.test(textOf(all))).toBe(false);
  });

  it('keeps the bad verdict when the stream heard nothing out of sight, and shows that', () => {
    const deaf = heard.map((event) => (event.k === 'stream.count' ? { ...event, d: { ...event.d, heard: 1, visN: 1, hidN: 0 } } : event.k === 'probe.stream' ? { ...event, d: { ...event.d, heard: 0, kept: 0 } } : event));
    const [none] = groupLaunches([row(deaf)]);
    expect(none.verdict.label).toBe('No reading while hidden');
    const opened = page([none], { openId: none.id });
    expect(textOf(opened)).toMatch(/Stream hidden 0 heard Stream visible 1 heard Stream trial 0 heard/);
    expect(textOf(opened)).toMatch(/Stream 0 heard 30 s 30 s/);
  });

  it('still shows a kind it has never seen as it came', () => {
    const [newer] = groupLaunches([row([...heard, { at: 210000, k: 'stream.future', d: { pg: 'day', shiny: 3 } }])]);
    const all = page([newer], { openId: newer.id, mode: 'all' });
    expect(all).toContain('New kind');
    expect(textOf(all)).toMatch(/stream\.future New kind Day shiny 3/);
  });
});
