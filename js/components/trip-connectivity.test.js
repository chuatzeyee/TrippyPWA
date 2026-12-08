// trip-connectivity.js: the SIM and data section of the Prep tab. Written before the code.
// The trip and the block are invented (the Singapore GOMO user of the shared test kit).
import { describe, it, expect } from 'vitest';
import { connectivityHtml, STALE_DAYS } from './trip-connectivity.js';
import { setLocaleFromFlag } from '../lib/locale.js';
import { block, japan, gomo, option, airalo, airportSim, toSgd, BANNED, HOME } from '../../supabase/functions/_shared/connectivity.test-kit.mjs';
import { parseHtml, all, attr, textOf, classesOf } from '../views/fixtures/checks/html-tree.js';
import { markupRules } from '../views/fixtures/checks/markup-rules.js';

setLocaleFromFlag('sg');

const HOSTILE = `"><img src=x onerror=alert(1)>&'`;
const SAPPORO = { name: 'Sapporo', flag: 'jp', country: 'Japan' };
const SEOUL = { name: 'Seoul', flag: 'kr', country: 'South Korea' };
const trip = (over = {}) => ({
  id: 'trip-1', user_id: 'user-1', status: 'generated', start_date: '2027-01-13', end_date: '2027-01-26', travelers: 1,
  wizard_state: { multiCity: false, destination: SAPPORO, destinations: [] },
  itinerary_days: Array.from({ length: 14 }, (_, i) => ({ id: `d${i}`, day_number: i + 1 })), extras: {}, ...over,
});
const stored = (over = {}) => trip({ extras: { connectivity: block(over) } });
const korea = (options = [option({ plan: 'Korea 20 GB', dataGb: 20 })]) => ({ ...japan(options), code: 'kr', name: 'South Korea' });
const twoCountries = (countries = [japan(), korea()]) => trip({ wizard_state: { multiCity: true, destination: null, destinations: [SAPPORO, SEOUL] }, extras: { connectivity: block({ countries }) } });
const OWNER = { isOwner: true, phase: 'upcoming', online: true, homeFlag: 'sg', toHome: toSgd, today: '2026-12-08' };
const VIEWER = { ...OWNER, isOwner: false, homeFlag: 'jp' };
/** The section as a tree, with the rules every view markup keeps. */
function draw(aTrip, opts = {}) {
  const html = connectivityHtml(aTrip, { ...OWNER, ...opts });
  const { root, errors } = parseHtml(html);
  expect(errors).toEqual([]);
  expect(markupRules(root)).toEqual([]);
  expect(html).not.toMatch(BANNED);
  return { html, root, section: all(root, 'section')[0] };
}
const chips = (root) => all(all(root, '.ui-res-count')[0], 'span').map(textOf);
const pillOf = (root) => all(root, '.ui-sim-status')[0] ? textOf(all(all(root, '.ui-sim-status')[0], '.ui-trn-state')[0]) : null;
const acts = (root) => all(root, '[data-sim-act]').map((el) => `${attr(el, 'data-sim-act')}: ${textOf(el)}`);
const act = (root, name) => all(root, `[data-sim-act="${name}"]`)[0];

describe('connectivityHtml: when it is drawn', () => {
  it('draws nothing for a trip at home, a trip that is over or has no dates, or a plan that is not settled', () => {
    expect(connectivityHtml(trip(), { ...OWNER, homeFlag: 'jp' })).toBe('');
    expect(connectivityHtml(stored(), { ...OWNER, phase: 'past' })).toBe('');
    expect(connectivityHtml(stored(), { ...OWNER, phase: 'undated' })).toBe('');
    expect(connectivityHtml(stored({}), { ...OWNER, phase: undefined })).toBe('');
    expect(connectivityHtml({ ...stored(), status: 'generating' }, OWNER)).toBe('');
    expect(connectivityHtml({ ...stored(), status: 'failed' }, OWNER)).toBe('');
    expect(connectivityHtml({ ...stored(), itinerary_days: [] }, OWNER)).toBe('');
    expect(connectivityHtml(null, OWNER)).toBe('');
    expect(connectivityHtml(trip())).toBe('');
  });
  it('draws nothing for a viewer when no block is stored, and nothing for an owner whose home is not known yet', () => {
    expect(connectivityHtml(trip(), VIEWER)).toBe('');
    expect(connectivityHtml(trip(), { ...VIEWER, homeFlag: 'sg' })).toBe('');
    expect(connectivityHtml(trip(), { ...OWNER, homeFlag: '' })).toBe('');
    expect(connectivityHtml(trip(), { ...OWNER, homeFlag: null })).toBe('');
  });
  it('is drawn while the trip is live', () => {
    expect(connectivityHtml(stored(), { ...OWNER, phase: 'live' })).toContain('data-section="sim"');
  });
});

describe('connectivityHtml: empty', () => {
  const { root, section } = draw(trip());
  it('is the section of the spec: its classes, its name, its state', () => {
    expect(classesOf(section)).toEqual(['ui-res', 'ui-sim']);
    expect(attr(section, 'data-section')).toBe('sim');
    expect(attr(section, 'data-state')).toBe('empty');
    expect(attr(section, 'aria-labelledby')).toBe('ui-sim-title');
    const [title] = all(section, 'h3');
    expect(attr(title, 'id')).toBe('ui-sim-title');
    expect(classesOf(title)).toContain('ui-res-title');
    expect(textOf(title)).toBe('SIM and data');
    expect(all(all(section, '.ui-res-icon')[0], 'svg')).toHaveLength(1);
  });
  it('says the country, the days and the need as separate chips', () => {
    expect(chips(root)).toEqual(['Japan', '14 days', 'Need about 12 GB']);
    // One chip says the need and that it is each traveller's: a fourth chip wrapped alone on a phone.
    expect(chips(draw(trip({ travelers: 2 })).root)).toEqual(['Japan', '14 days', 'Need about 12 GB each']);
    expect(chips(draw(trip(), { travellers: 3 }).root)).toContain('Need about 12 GB each');
    expect(chips(draw(trip({ end_date: '2027-01-13', itinerary_days: [{ id: 'd' }] })).root)).toEqual(['Japan', '1 day', 'Need about 1 GB']);
  });
  it('says Not checked and offers one button, with no card and no foot', () => {
    expect(pillOf(root)).toBe('Not checked');
    expect(acts(root)).toEqual(['find: Find options']);
    expect(attr(act(root, 'find'), 'type')).toBe('button');
    expect(attr(act(root, 'find'), 'disabled')).toBeNull();
    expect(classesOf(act(root, 'find'))).toEqual(expect.arrayContaining(['ui-prep-book', 'ui-sim-btn']));
    expect(all(root, '.ui-sim-opt')).toHaveLength(0);
    expect(all(root, '.ui-sim-foot')).toHaveLength(0);
  });
  it('reads a malformed stored block as not checked', () => {
    for (const bad of [{ v: 2 }, 'x', { v: 1, at: 'soon', countries: [] }, block({ countries: [] })]) {
      expect(attr(draw(trip({ extras: { connectivity: bad } })).section, 'data-state')).toBe('empty');
    }
  });
});

describe('connectivityHtml: the states of a check', () => {
  it('checking: a pill with the ring, and the button off and busy', () => {
    const { root, section } = draw(trip(), { check: 'checking' });
    expect(attr(section, 'data-state')).toBe('checking');
    expect(pillOf(root)).toBe('Checking');
    expect(all(all(root, '.ui-sim-status')[0], 'svg').length).toBeGreaterThan(0);
    expect(acts(root)).toEqual(['find: Find options']);
    expect(attr(act(root, 'find'), 'disabled')).toBe('');
    expect(attr(act(root, 'find'), 'aria-busy')).toBe('true');
  });
  it('error: Could not check, Try again', () => {
    const { root, section } = draw(trip(), { check: 'error' });
    expect(attr(section, 'data-state')).toBe('error');
    expect(pillOf(root)).toBe('Could not check');
    expect(acts(root)).toEqual(['find: Try again']);
  });
  it('limit: Daily limit, no button', () => {
    const { root, section } = draw(trip(), { check: 'limit' });
    expect(attr(section, 'data-state')).toBe('limit');
    expect(pillOf(root)).toBe('Daily limit');
    expect(acts(root)).toEqual([]);
  });
  it('offline: Offline, the button off', () => {
    const { root, section } = draw(trip(), { online: false });
    expect(attr(section, 'data-state')).toBe('offline');
    expect(pillOf(root)).toBe('Offline');
    expect(attr(act(root, 'find'), 'disabled')).toBe('');
    expect(attr(act(root, 'find'), 'aria-busy')).toBeNull();
  });
  it('ignores a check state it does not know', () => {
    expect(attr(draw(trip(), { check: 'done' }).section, 'data-state')).toBe('empty');
  });
});

describe('connectivityHtml: ready', () => {
  const { root, section } = draw(stored());
  it('draws one card per option, the pick first, and no status line', () => {
    expect(attr(section, 'data-state')).toBe('ready');
    const list = all(root, 'ul')[0];
    expect(classesOf(list)).toEqual(['ui-sim-list']);
    expect(attr(list, 'aria-labelledby')).toBe('ui-sim-title');
    expect(all(list, '.ui-sim-opt').map((li) => `${attr(li, 'data-kind')} ${attr(li, 'data-tag')}`)).toEqual(['home pick', 'esim runner_up', 'local dearer', 'esim dearer']);
    expect(all(root, '.ui-sim-status')).toHaveLength(0);
    expect(all(root, '.ui-trn-state').map(textOf)).toEqual(['Pick', 'Runner up', 'Dearer', 'Dearer']);
  });
  it('starts closed, with a toggle that names the list it opens', () => {
    expect(attr(section, 'data-open')).toBe('false');
    const toggle = act(root, 'toggle');
    expect(textOf(toggle)).toBe('All options');
    expect(attr(toggle, 'aria-expanded')).toBe('false');
    expect(attr(toggle, 'aria-controls')).toBe(attr(all(root, 'ul')[0], 'id'));
    const open = draw(stored(), { open: true });
    expect(attr(open.section, 'data-open')).toBe('true');
    expect(textOf(act(open.root, 'toggle'))).toBe('Hide');
    expect(attr(act(open.root, 'toggle'), 'aria-expanded')).toBe('true');
  });
  it('foots the cards with the date, the home plan and its button; no recheck on the day of the check', () => {
    const [foot] = all(root, '.ui-sim-foot');
    const [chip] = all(foot, '.ui-sim-checked');
    expect(textOf(chip)).toBe('Checked 8 Dec 2026');
    expect(classesOf(chip)).toContain('ui-res-tag');
    expect(attr(chip, 'data-due')).toBeNull();
    expect(textOf(all(foot, 'dt')[0])).toBe('Home plan');
    expect(textOf(all(foot, 'dd')[0])).toBe('GOMO 5G+ Value');
    expect(acts(root)).toEqual(['plan: Change', 'toggle: All options']);
    for (const button of all(foot, 'button')) {
      expect(attr(button, 'type')).toBe('button');
      expect(classesOf(button)).toContain('ui-sim-btn');
    }
  });
  it('offers Check again from the next day on, as a quiet button', () => {
    const next = draw(stored(), { today: '2026-12-09' });
    expect(acts(next.root)).toEqual(['plan: Change', 'recheck: Check again', 'toggle: All options']);
    expect(classesOf(act(next.root, 'recheck'))).toContain('ui-ready-action');
    expect(attr(next.section, 'data-state')).toBe('ready');
  });
  it('with no home plan: Not set and Add plan, and the pick comes from what is left', () => {
    const { root: bare } = draw(stored({ home: { ...HOME, carrier: '', plan: '' }, countries: [japan([airalo(), airportSim()])] }));
    expect(textOf(all(all(bare, '.ui-sim-foot')[0], 'dd')[0])).toBe('Not set');
    expect(textOf(act(bare, 'plan'))).toBe('Add plan');
    expect(attr(all(bare, '.ui-sim-opt')[0], 'data-kind')).toBe('esim');
    expect(attr(all(bare, '.ui-sim-opt')[0], 'data-tag')).toBe('pick');
  });
  it('a carrier with no plan named, whose pages show data in some plan: Check plan first, Add plan takes the accent', () => {
    const maybe = gomo({ known: false, included: false, dataGb: null, validDays: null, number: 'unknown', setup: [], catches: ['in_some_plans'] });
    const { root } = draw(stored({ home: { ...HOME, plan: '' }, countries: [japan([maybe, airalo(), option()])] }));
    // The first card carries the pill, so the status line does not say it a second time (review of 2026-12-08).
    expect(pillOf(root)).toBeNull();
    expect(all(root, '.ui-trn-state').map(textOf).filter((words) => words === 'Check plan first')).toHaveLength(1);
    expect(all(root, '.ui-sim-opt').map((li) => `${attr(li, 'data-kind')} ${attr(li, 'data-tag')}`).slice(0, 2)).toEqual(['home check_plan', 'esim fallback']);
    // While a check runs the status line still says so.
    expect(pillOf(draw(stored({ home: { ...HOME, plan: '' }, countries: [japan([maybe, airalo(), option()])] }), { check: 'checking', today: '2026-12-09' }).root)).toBe('Checking');
    expect(textOf(act(root, 'plan'))).toBe('Add plan');
    expect(classesOf(act(root, 'plan'))).toContain('ui-prep-book');
    // The same when the pick is a paid pack of the carrier and the plan may already hold the data.
    const paid = gomo({ included: false, price: { amount: 25, currency: 'SGD' }, dataGb: null, unlimited: true, fullSpeedGb: 15, validDays: 15, catches: ['in_some_plans'] });
    const priced = draw(stored({ home: { ...HOME, plan: '' }, countries: [japan([paid, airalo()])] })).root;
    expect(attr(all(priced, '.ui-sim-opt')[0], 'data-tag')).toBe('pick');
    expect(textOf(act(priced, 'plan'))).toBe('Add plan');
    expect(classesOf(act(priced, 'plan'))).toContain('ui-prep-book');
    // With the plan named and nothing to check, the button is the quiet one.
    expect(classesOf(act(draw(stored()).root, 'plan'))).toContain('ui-ready-action');
    expect(textOf(act(draw(stored()).root, 'plan'))).toBe('Change');
  });
  it('per person for a group, and pocket wifi is judged by the group', () => {
    expect(chips(draw({ ...stored(), travelers: 2 }).root)).toEqual(['Japan', '14 days', 'Need about 12 GB each']);
    // The need is each traveller's, the home plan is one person's: its card says whose.
    const pick = (root) => all(root, '.ui-sim-opt')[0];
    const cost = (root) => all(all(pick(root), '[data-row="cost"]')[0], '.ui-lug-fact').map(textOf);
    expect(cost(draw({ ...stored(), travelers: 2 }).root)).toEqual(['About S$0 extra', 'Plan holder']);
    expect(cost(draw(stored()).root)).toEqual(['About S$0 extra']);
  });
  it('every card carries the same five facts, whoever is travelling', () => {
    for (const drawn of [draw(stored()), draw({ ...stored(), travelers: 4 }, { open: true })]) {
      const cards = all(drawn.root, '.ui-sim-opt');
      expect(cards).toHaveLength(4);
      for (const li of cards) expect(all(li, 'dt').map(textOf)).toEqual(['Why', 'Cost', 'Data', 'Days', 'Get it']);
    }
  });
});

describe('connectivityHtml: stale, no pick, and a check over stored cards', () => {
  it(`stale after ${STALE_DAYS} days: the date turns amber and Check again takes the accent`, () => {
    expect(STALE_DAYS).toBe(30);
    expect(attr(draw(stored(), { today: '2027-01-07' }).section, 'data-state')).toBe('ready');
    const { root, section } = draw(stored(), { today: '2027-01-08' });
    expect(attr(section, 'data-state')).toBe('stale');
    expect(attr(all(root, '.ui-sim-checked')[0], 'data-due')).toBe('soon');
    expect(classesOf(act(root, 'recheck'))).toContain('ui-prep-book');
    expect(classesOf(act(root, 'recheck'))).not.toContain('ui-ready-action');
    expect(all(root, '.ui-sim-opt')).toHaveLength(4);
  });
  it('no usable option: No clear pick, the cards behind the toggle', () => {
    const { root, section } = draw(stored({ countries: [japan([option({ known: false, price: null })])] }), { today: '2026-12-09' });
    expect(attr(section, 'data-state')).toBe('ready');
    expect(pillOf(root)).toBe('No clear pick');
    expect(all(root, '.ui-sim-opt')).toHaveLength(1);
    expect(acts(root)).toEqual(['plan: Change', 'recheck: Check again', 'toggle: All options']);
  });
  it('nothing found: No clear pick, no list and no toggle, and the foot is not folded away', () => {
    const { root, section } = draw(stored({ countries: [japan([])] }), { today: '2026-12-09' });
    expect(pillOf(root)).toBe('No clear pick');
    expect(all(root, 'ul')).toHaveLength(0);
    expect(attr(section, 'data-open')).toBe('true');
    expect(acts(root)).toEqual(['plan: Change', 'recheck: Check again']);
  });
  it('checking again: the cards stay, the pill says so, the buttons are off', () => {
    const { root, section } = draw(stored(), { today: '2026-12-09', check: 'checking' });
    expect(attr(section, 'data-state')).toBe('checking');
    expect(pillOf(root)).toBe('Checking');
    expect(all(root, '.ui-sim-opt')).toHaveLength(4);
    expect(attr(act(root, 'recheck'), 'disabled')).toBe('');
    expect(attr(act(root, 'recheck'), 'aria-busy')).toBe('true');
    expect(attr(act(root, 'plan'), 'disabled')).toBe('');
    expect(attr(act(root, 'toggle'), 'disabled')).toBeNull();
    expect(all(root, '[data-sim-act="find"]')).toHaveLength(0);
  });
  it('a failed recheck: the cards stay and the button reads Try again', () => {
    const { root } = draw(stored(), { today: '2026-12-09', check: 'error' });
    expect(pillOf(root)).toBe('Could not check');
    expect(textOf(act(root, 'recheck'))).toBe('Try again');
    expect(all(root, '.ui-sim-opt')).toHaveLength(4);
  });
  it('the daily limit over stored cards: the pill, and no recheck', () => {
    const { root } = draw(stored(), { today: '2026-12-09', check: 'limit' });
    expect(pillOf(root)).toBe('Daily limit');
    expect(all(root, '[data-sim-act="recheck"]')).toHaveLength(0);
  });
  it('offline over stored cards: the pill, the cards, the buttons off', () => {
    const { root, section } = draw(stored(), { today: '2026-12-09', online: false });
    expect(attr(section, 'data-state')).toBe('offline');
    expect(pillOf(root)).toBe('Offline');
    expect(all(root, '.ui-sim-opt')).toHaveLength(4);
    expect(attr(act(root, 'recheck'), 'disabled')).toBe('');
    expect(attr(act(root, 'plan'), 'disabled')).toBe('');
  });
});

describe('connectivityHtml: a collaborator', () => {
  it('reads a stored block with no button that changes anything, whatever their own home', () => {
    const { root, section } = draw(stored(), { ...VIEWER, today: '2027-02-01', check: 'checking', online: false });
    expect(attr(section, 'data-state')).toBe('stale');
    expect(all(root, '.ui-sim-opt')).toHaveLength(4);
    expect(acts(root)).toEqual(['toggle: All options']);
    expect(all(root, '.ui-sim-status')).toHaveLength(0);
    expect(textOf(all(all(root, '.ui-sim-foot')[0], 'dd')[0])).toBe('GOMO 5G+ Value');
    expect(textOf(all(root, '.ui-sim-checked')[0])).toBe('Checked 8 Dec 2026');
  });
  it('sees only the countries that were checked', () => {
    const { root } = draw(twoCountries([japan()]), VIEWER);
    expect(all(root, '.ui-sim-countries')).toHaveLength(0);
    expect(chips(root)[0]).toBe('Japan');
  });
});

describe('connectivityHtml: more than one country', () => {
  it('offers the countries as a group of pressed buttons, the first chosen', () => {
    const { root } = draw(twoCountries());
    const [group] = all(root, '.ui-sim-countries');
    expect(attr(group, 'role')).toBe('group');
    expect(attr(group, 'aria-label')).toBe('Country');
    const buttons = all(group, 'button');
    expect(buttons.map((b) => `${attr(b, 'data-sim-country')} ${textOf(b)} ${attr(b, 'aria-pressed')}`)).toEqual(['jp Japan true', 'kr South Korea false']);
    expect(chips(root)[0]).toBe('Japan');
    expect(attr(all(root, '.ui-sim-opt')[0], 'data-kind')).toBe('home');
  });
  it('follows the chosen country in the chips and the cards', () => {
    const { root } = draw(twoCountries(), { country: 'kr' });
    expect(chips(root)).toEqual(['South Korea', '14 days', 'Need about 12 GB']);
    expect(all(all(root, '.ui-sim-countries')[0], 'button').map((b) => attr(b, 'aria-pressed'))).toEqual(['false', 'true']);
    expect(all(root, '.ui-sim-opt')).toHaveLength(1);
    expect(draw(twoCountries(), { country: 'zz' }).html).toBe(draw(twoCountries()).html);
  });
  it('a country the block does not hold yet reads Not checked for the owner', () => {
    const { root, section } = draw(twoCountries([japan()]), { country: 'kr' });
    expect(attr(section, 'data-state')).toBe('empty');
    expect(pillOf(root)).toBe('Not checked');
    expect(acts(root)).toEqual(['find: Find options']);
    expect(all(root, '.ui-sim-foot')).toHaveLength(0);
  });
  it('shows no group for one country, and leaves the home country out', () => {
    expect(all(draw(stored()).root, '.ui-sim-countries')).toHaveLength(0);
    const home = trip({ wizard_state: { multiCity: true, destinations: [{ name: 'Singapore', flag: 'sg', country: 'Singapore' }, SAPPORO] } });
    expect(all(draw(home).root, '.ui-sim-countries')).toHaveLength(0);
    expect(chips(draw(home).root)[0]).toBe('Japan');
  });
});

describe('connectivityHtml: safety', () => {
  it('escapes the names a plan and a block carry', () => {
    const hostile = trip({
      wizard_state: { multiCity: true, destinations: [{ flag: 'jp', country: HOSTILE }, { flag: 'kr', country: HOSTILE }] },
      extras: { connectivity: block({ home: { ...HOME, carrier: HOSTILE, plan: HOSTILE }, countries: [japan([gomo({ where: HOSTILE })])] }) },
    });
    const { root } = draw(hostile, { open: true });
    expect(all(root, 'img')).toHaveLength(0);
  });
  it('holds no sentence: no text in the section ends in a full stop', () => {
    for (const opts of [{}, { check: 'error' }, { open: true, today: '2027-03-01' }]) {
      const { root } = draw(stored(), opts);
      for (const el of ['span', 'dt', 'dd', 'p', 'button', 'h3'].flatMap((tag) => all(root, tag))) expect(textOf(el)).not.toMatch(/[.!?]$/);
    }
  });
});
