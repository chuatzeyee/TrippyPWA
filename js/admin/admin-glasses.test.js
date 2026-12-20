// The markup of the Glasses section: what is on the page for the 28 real batches of 20 December
// 2026, its states, that the house rules hold, and that a hostile batch (the rows are
// unauthenticated input) never breaks the page or reaches it unescaped.
import { describe, expect, it } from 'vitest';
import rows from './admin-glasses.fixture.json';
import { glassesChipValue, glassesHtml, glassesState, personWords } from './admin-glasses.js';
import { groupLaunches } from './admin-glasses-model.js';
import { BANNED, NOW, TZ, textOf } from './admin.test-kit.js';

const launches = groupLaunches(rows);
const people = [{ id: 'c5f6a7b8', display_name: 'Ana Lima' }];
const count = (html, part) => html.split(part).length - 1;
const vm = (glasses = {}, more = {}) => ({ now: NOW, timeZone: TZ, data: { people }, glasses: { ...glassesState(), status: 'ready', launches, batches: rows.length, ...glasses }, ...more });
const openId = launches.find((launch) => launch.sid === 'ilwu909ammr0').id;

function expectHouseRules(html) {
  expect(BANNED.test(textOf(html)), 'a banned glyph or three dots').toBe(false);
  expect(html).not.toMatch(/\sstyle=/);
  expect(html.replace(/"[^"]*"/g, '""')).not.toMatch(/<[^>]*\son[a-z]+=/i);
  expect(html).not.toContain('<script');
}

describe('the list', () => {
  const html = glassesHtml(vm());

  it('has the summary band, the finding with its matrix, and keeps the house rules', () => {
    expect(count(html, 'class="adm-figure"')).toBe(4);
    for (const figure of ['>Launches</dt><dd class="adm-figure-value">4<', '>People</dt><dd class="adm-figure-value">2<', '>Requests</dt><dd class="adm-figure-value">19<', '>Answered</dt><dd class="adm-figure-value">11%<']) expect(html).toContain(figure);
    expect(html).toContain('>Finding</h2>');
    expect(html).toContain('aria-label="Position requests by page visibility"');
    expect(textOf(html)).toContain('No reading while hidden Means The phone gives no position while the Even app is in the background Next Keep the Even app in front, or ask Even Realities for background location Hidden 0 of 17 answered Visible 2 of 2 answered Wait 2.0 s Time limit 10 s Probe 0 of 8 steps answered Browser permission Not yet granted Browser position Came after the limit');
    expect(textOf(html)).toMatch(/Visible 2 0 100% Hidden 0 17 0%/);
    expectHouseRules(html);
  });

  it('has chips with counts for verdict and person, and none for a group with one value', () => {
    for (const name of ['gl-verdict', 'gl-person']) expect(html).toContain(`data-adm-chip="${name}" data-adm-value="all"`);
    for (const name of ['gl-version', 'gl-system']) expect(html).not.toContain(`data-adm-chip="${name}"`);
    const mixed = glassesHtml(vm({ launches: [...launches, ...groupLaunches([{ created_at: '2026-12-20T03:00:00Z', user_id: 'x', ver: 'all', sid: 'v', seq: 0, env: { ua: 'Android 14; V2309A' }, events: [] }])] }));
    expect(mixed).toMatch(/data-adm-chip="gl-version" data-adm-value="is:all"[^>]*aria-pressed="false"><span class="ui-chip-label">all</);
    expect(count(mixed, 'data-adm-chip="gl-version" data-adm-value="all"')).toBe(1);
    expect(mixed).toContain('data-adm-chip="gl-system" data-adm-value="is:Android 14"');
    expect(glassesChipValue('is:all')).toBe('all');
    expect(glassesChipValue('all')).toBeNull();
    expect(html).toMatch(/data-adm-chip="gl-verdict" data-adm-value="none-hidden"[^>]*><span class="ui-chip-label">No reading while hidden<\/span> <span class="ui-chip-count">2</);
    expect(html).toMatch(/data-adm-chip="gl-person" data-adm-value="is:c5f6a7b8"[^>]*><span class="ui-chip-label">Ana Lima<\/span> <span class="ui-chip-count">1</);
    expect(html).toMatch(/data-adm-value="is:b1a2c3d4"[^>]*><span class="ui-chip-label">b1a2c3d4</);
  });

  it('has a row for each launch, newest first, with the name of a known person and the short id of another', () => {
    expect(count(html, 'class="adm-row"')).toBe(4);
    expect(html).toContain('4 launches in the last 14 days');
    expect(html.indexOf('Show launch u3g5f42r')).toBeLessThan(html.indexOf('Show launch qnmxjl4o'));
    expect(html).toContain('data-adm-goto="people" data-adm-id="c5f6a7b8"');
    expect(html).toContain('<span class="adm-mono">b1a2c3d4</span>');
    expect(count(html, '<span class="adm-mono">0 of 10</span>')).toBe(2);
    expect(html).toContain('data-label="While hidden"><span class="adm-quiet">Not asked</span>');
    expect(html).toContain('data-label="Last heard"');
    expect(html).not.toMatch(/data-label="(Hidden|Time)"/);
    expect(html).toContain('<span class="adm-mono">10 min 34 s</span>');
    expect(html).toContain('20 Dec 2026, 2:09 AM');
    expect(count(html, 'data-adm-sort=')).toBe(6);
    expect(html).toMatch(/aria-sort="descending"[^>]*><button[^>]*data-adm-sort="time"/);
    expect(html).not.toContain('adm-detail--launch');
  });

  it('keeps the search field and the refresh switch outside every redrawn region', () => {
    const regions = [...html.matchAll(/data-adm-region="([^"]+)"/g)].map((m) => m[1]);
    expect(regions).toEqual(['glasses-summary', 'glasses-chips', 'glasses-results']);
    expect(html.indexOf('data-adm-search="glasses"')).toBeLessThan(html.indexOf('data-adm-region'));
    expect(html).toContain('data-adm-auto="glasses"');
  });

  it('follows the filters: the summary is of what is shown, the chips count everything', () => {
    expect(count(glassesHtml(vm({ person: 'b1a2c3d4' })), 'class="adm-row"')).toBe(3);
    expect(glassesHtml(vm({ person: 'b1a2c3d4' }))).toMatch(/data-adm-value="is:b1a2c3d4"[^>]*aria-pressed="true"/);
    const one = glassesHtml(vm({ verdict: 'fine' }));
    expect(count(one, 'class="adm-row"')).toBe(2);
    expect(one).toContain('2 of 4 launches in the last 14 days');
    expect(one).toContain('>Requests</dt><dd class="adm-figure-value">2<');
    expect(one).toContain('<span class="ui-chip-count">4</span>');
    const none = glassesHtml(vm({ q: 'no such thing' }));
    expect(none).toContain('No launch matches');
    expect(none).toContain('data-adm-action="clear-filters"');
    const sorted = glassesHtml(vm({ sort: { key: 'time', dir: 'asc' } }));
    expect(sorted.indexOf('Show launch qnmxjl4o')).toBeLessThan(sorted.indexOf('Show launch u3g5f42r'));
  });
});

describe('an opened launch', () => {
  const html = glassesHtml(vm({ openId }));
  const detail = html.slice(html.indexOf('adm-detail--launch'));

  it('opens in place with the verdict, its evidence and two copy buttons', () => {
    expect(count(html, 'adm-detail--launch')).toBe(1);
    expect(html).toMatch(/aria-expanded="true" aria-controls="adm-launch-1" aria-label="Hide launch ilwu909a"/);
    expect(textOf(detail)).toContain('Means The phone gives no position while the Even app is in the background Next Keep the Even app in front, or ask Even Realities for background location Hidden 0 of 10 answered Visible Not asked Wait 2.0 s Time limit 10 s Probe 0 of 4 steps answered Browser permission Not yet granted Browser position Came after the limit');
    expect(count(html, '</i>No reading while hidden</span>'), 'the pill is in the rows and the chips, not again in the opened launch').toBe(count(glassesHtml(vm()), '</i>No reading while hidden</span>'));
    expect(detail).toContain('data-adm-action="copy-launch"');
    expect(detail).toContain('data-adm-action="copy-launch-json"');
    expect(count(detail, 'class="ui-btn ui-btn--small adm-copy"')).toBe(2);
    expectHouseRules(html);
  });

  it('shows the requests, the probe step by step and the environment as labelled facts', () => {
    expect(detail).toContain('aria-label="Position requests of this launch by page visibility"');
    expect(detail).toContain('aria-label="Probe steps"');
    expect(textOf(detail)).toContain('Raw None 2.0 s 10 s Medium None 2.0 s 10 s Low None 2.0 s 10 s High None 2.0 s 20 s Permission Not yet granted 5 ms Browser After the limit 24.6 s 15 s');
    for (const fact of ['<dt>System</dt><dd>iOS 18.7</dd>', '<dt>Plugin</dt><dd>1.1.8</dd>', '<dt>Time zone</dt><dd>Asia/Shanghai</dd>', '<dt>Source</dt><dd>Glasses menu</dd>', '<dt>Location</dt><dd>On</dd>', '<dt>Page states</dt><dd>No position</dd>', '<dt>Started UTC</dt><dd>20 Dec 2026, 1:59 AM UTC</dd>']) expect(detail).toContain(fact);
    expect(detail).toMatch(/<dt>Started<\/dt><dd>20 Dec( 2026)?, \d+:59 [AP]M<\/dd>/);
    expect(detail).not.toContain('<dt>Requests</dt>');
    expect(detail).not.toContain('Wait with no answer');
  });

  it('shows the key events first, folded, with the misses marked', () => {
    expect(detail).toMatch(/data-adm-chip="gl-mode" data-adm-value="key"[^>]*aria-pressed="true"/);
    expect(count(detail, '<li class="adm-tl-line"')).toBe(11);
    expect(textOf(detail)).toMatch(/Probe ends None .*Steps 0 of 4 answered/);
    expect(detail).toContain('<span class="adm-tag adm-tl-vis">Hidden</span>');
    expect(detail).toContain('5 times, every 1 min 15 s');
    expect(detail).toContain('38 of 54 events are bookkeeping or probe steps and left out');
    expect(textOf(detail)).toContain('3:06.7 Start state No position Options');
    expect(count(detail, 'data-tone="bad"><i class="adm-pill-dot"')).toBeGreaterThan(8);
    const all = glassesHtml(vm({ openId, mode: 'all' }));
    expect(count(all, '<li class="adm-tl-line"')).toBe(54);
    expect(all).toMatch(/data-adm-chip="gl-mode" data-adm-value="all"[^>]*aria-pressed="true"/);
  });

  it('says Copied on the button that was pressed, and on that one alone', () => {
    const copied = glassesHtml(vm({ openId, copied: `summary:${openId}` }));
    expect(count(copied, '<span>Copied</span>')).toBe(1);
    expect(copied).toContain('<span>Copy as JSON</span>');
  });
});

describe('states', () => {
  it('shows the shape of what is coming while it loads', () => {
    for (const status of ['idle', 'loading']) {
      const html = glassesHtml(vm({ status, launches: [] }));
      expect(html).toContain('aria-busy="true"');
      expect(html).not.toContain('adm-figures');
    }
  });

  it('says what switches diagnostics on when there are none, as labelled facts', () => {
    const html = glassesHtml(vm({ launches: [] }));
    expect(html).toContain('No diagnostics in the last 14 days');
    expect(html).toContain('<dt>Switch</dt><dd>Diagnostics, on the phone page of the glasses plugin</dd>');
    expect(html).toContain('<dt>Read access</dt><dd>Migration 033</dd>');
    expect(html).not.toContain('adm-table');
    expect(html).not.toContain('adm-count');
    expectHouseRules(html);
  });

  it('says so when migration 033 is not applied, and when the table is not there', () => {
    const refused = glassesHtml(vm({ status: 'refused', launches: [] }));
    expect(refused).toContain('Migration 033 is not applied yet');
    expect(refused).toContain('<dt>Needs</dt><dd>033_glasses_diag_admin.sql</dd>');
    expect(refused).toContain('data-adm-action="reload-glasses"');
    expect(glassesHtml(vm({ status: 'missing', launches: [] }))).toContain('The diagnostics table is not there');
    expectHouseRules(refused);
  });

  it('offers Try again when the read failed', () => {
    const html = glassesHtml(vm({ status: 'error', error: 'Check your connection, then try again.', launches: [] }));
    expect(html).toContain('The diagnostics could not be loaded');
    expect(html).toContain('role="alert"');
    expect(html).toContain('data-adm-action="reload-glasses"');
  });

  it('says when the limit was reached', () => {
    expect(glassesHtml(vm({ truncated: true, limit: 500 }))).toContain('Showing the newest 500 batches of the last 14 days.');
    expect(glassesHtml(vm())).not.toContain('Showing the newest');
  });

  it('names a person by the short id when the console has not loaded them', () => {
    const nameOf = personWords([{ id: 'p1', display_name: '  ' }]);
    expect(nameOf('p1')).toBe('No name');
    expect(nameOf('11111111-2222-3333')).toBe('11111111');
  });
});

describe('hostile batches stay text', () => {
  const EVIL = '"><img src=x onerror="alert(1)">\'<script>alert(2)</script>';
  const evilEvents = [
    { at: 1, k: 'diag.on', d: { pg: EVIL, location: EVIL, directions: EVIL, linked: EVIL } },
    { at: 2, k: 'locate', d: { pg: EVIL, vis: EVIL, out: EVIL, ms: EVIL, err: EVIL, msg: EVIL, errCode: EVIL, type: EVIL, keys: EVIL, [EVIL]: EVIL } },
    { at: 3, k: 'pos.end', d: { why: EVIL, kept: EVIL } },
    { at: 4, k: EVIL, d: { [EVIL]: EVIL, nested: { [EVIL]: [EVIL] } } },
    { at: 5, k: 'probe.raw', d: { out: EVIL, ms: 1e308, timeoutMs: -5 } },
    { at: 6, k: `probe.${EVIL}`, d: { out: EVIL } },
    { at: 7, k: 'start.state', d: { state: EVIL } },
    { at: 8, k: 'start.answer', d: { out: EVIL, reason: EVIL } },
    { at: 9, k: 'flush.fail', d: { out: EVIL, status: EVIL } },
    { at: EVIL, k: 'setting', d: { which: EVIL, value: EVIL } },
    { at: 10, k: 'stream.stop', d: { heard: EVIL, kept: EVIL } },
    EVIL, null, [EVIL],
  ];
  const evilRow = { id: EVIL, created_at: EVIL, user_id: `u"${EVIL}`, ver: EVIL, sid: `s"${EVIL}`, seq: EVIL, env: { tz: EVIL, ua: `${EVIL}; ${EVIL}`, sdk: EVIL, src: EVIL, ver: EVIL, lang: EVIL, device: EVIL, online: EVIL, geo: EVIL, [EVIL]: EVIL }, events: evilEvents };
  const huge = { created_at: '2026-12-20T00:00:00Z', user_id: 'big', ver: 'v'.repeat(5000), sid: 'big', seq: 1e99, env: { ua: 'x'.repeat(100000) }, events: Array.from({ length: 10000 }, (_, i) => ({ at: i, k: i % 2 ? 'locate' : EVIL, d: { pg: 'p'.repeat(5000), out: 'null', vis: 'hidden', msg: `${EVIL}${'m'.repeat(5000)}` } })) };
  const evil = groupLaunches([evilRow, huge, 'x', null, { events: { length: 5 } }]);
  const evilPeople = [{ id: evilRow.user_id, display_name: EVIL }];

  function expectInert(html) {
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<script');
    expect(html.replace(/"[^"]*"/g, '""')).not.toMatch(/<[^>]*\son[a-z]+\s*=/i);
    expect(html).not.toMatch(/"\s*on[a-z]+="/i);
    expect(html).not.toContain(EVIL);
    expect(html).not.toMatch(/\sstyle=/);
    expect(html).not.toMatch(/class="[^"]*[<>][^"]*"/);
  }

  it('in the list, the chips and the summary', () => {
    const html = glassesHtml(vm({ launches: evil }, { data: { people: evilPeople } }));
    expectInert(html);
    expect(html).toContain('&lt;img src=x');
    expect(count(html, 'class="adm-row"')).toBe(evil.length);
  });

  it('in every opened launch, key events and all events', () => {
    for (const launch of evil) {
      for (const mode of ['key', 'all']) {
        const html = glassesHtml(vm({ launches: evil, openId: launch.id, mode }, { data: { people: evilPeople } }));
        expectInert(html);
        expect(count(html, 'adm-detail--launch')).toBe(1);
        expect(count(html, '<li class="adm-tl-line"')).toBeLessThanOrEqual(300);
      }
    }
  });

  it('keeps a launch of 10,000 events to a page a browser can hold', () => {
    const big = evil.find((launch) => launch.sid === 'big');
    const html = glassesHtml(vm({ launches: evil, openId: big.id, mode: 'all' }));
    expect(big.events).toHaveLength(2000);
    expect(html).toContain('This launch was cut at 2,000 events');
    expect(html.length).toBeLessThan(600000);
    expect(big.ver.length).toBeLessThanOrEqual(24);
  });

  it('gives a hostile verdict nothing to claim', () => {
    const hostile = evil.find((launch) => launch.sid.startsWith('s"'));
    expect(['Odd answer', 'Not enough', 'Never asked']).toContain(hostile.verdict.label);
    for (const fact of hostile.verdict.evidence) expect(typeof fact.value).toBe('string');
  });
});
