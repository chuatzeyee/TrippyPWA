// trip-connectivity-card.js: one option of SIM and data as a card. Written before the code.
// The options are the Singapore GOMO user's Japan trip of the shared test kit; nothing here is live data.
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  optionCardHtml, simLogo, SIM_LOGOS, ROW_ORDER, TAG_WORDS, KIND_WORDS, WHY_WORDS, NEED_WORDS, CATCH_WORDS, NUMBER_WORDS, HOTSPOT_WORDS, WHEN_WORDS,
} from './trip-connectivity-card.js';
import { TAGS, KINDS, PICK_WHYS, OTHER_WHYS, NEEDS, CATCHES, NUMBERS, HOTSPOTS, WHENS } from '../../supabase/functions/_shared/connectivity.mjs';
import { rankOptions } from '../../supabase/functions/_shared/connectivity-rank.mjs';
import { japan, gomo, option, airalo, airportSim, pocketWifi, toSgd, toGbp, BANNED, SOURCES } from '../../supabase/functions/_shared/connectivity.test-kit.mjs';
import { parseHtml, all, attr, textOf, classesOf } from '../views/fixtures/checks/html-tree.js';
import { markupRules } from '../views/fixtures/checks/markup-rules.js';

const HOSTILE = `"><img src=x onerror=alert(1)>&'`;
const ranked = (options, opts = {}) => rankOptions(japan(options), { days: 14, travellers: 1, toHome: toSgd, ...opts });
const ctx = (result, over = {}) => ({ need: result.need, sources: SOURCES, homeCurrency: 'SGD', ...over });
/** The card of the option called `name`, as a tree. */
function card(options, name, opts = {}, over = {}) {
  const result = ranked(options, opts);
  const row = result.rows.find((r) => r.option.name === name);
  const html = optionCardHtml(row, ctx(result, over));
  const { root, errors } = parseHtml(html);
  expect(errors).toEqual([]);
  expect(markupRules(root)).toEqual([]);
  return { root, html, li: all(root, 'li')[0] };
}
/** The facts of a card: label to the text of each value under it. */
const factsOf = (li) => Object.fromEntries(all(li, '.ui-lug-row').map((row) => [textOf(all(row, 'dt')[0]), all(row, '.ui-lug-fact').map(textOf)]));
/** The elements matching `inner` under the fact row `key` (the tree helper reads one compound at a time). */
const inRow = (li, key, inner = '.ui-lug-fact') => all(all(li, `[data-row="${key}"]`)[0], inner);
const ALL = [gomo(), option(), airalo(), airportSim()];

describe('the closed word lists', () => {
  it('has words for every value the rules and the stored block can give', () => {
    expect(Object.keys(TAG_WORDS)).toEqual([...TAGS]);
    expect(Object.keys(KIND_WORDS)).toEqual([...KINDS]);
    expect(Object.keys(WHY_WORDS)).toEqual([...PICK_WHYS, ...OTHER_WHYS]);
    expect(Object.keys(NEED_WORDS)).toEqual([...NEEDS]);
    expect(Object.keys(CATCH_WORDS)).toEqual([...CATCHES]);
    expect(Object.keys(NUMBER_WORDS)).toEqual([...NUMBERS]);
    expect(Object.keys(HOTSPOT_WORDS)).toEqual([...HOTSPOTS]);
    expect(Object.keys(WHEN_WORDS)).toEqual([...WHENS]);
  });
  it('says them as the spec writes them', () => {
    expect(Object.values(TAG_WORDS)).toEqual(['Pick', 'Check plan first', 'If not in plan', 'Runner up', 'Dearer', 'Part cover', 'Check in app', 'Unconfirmed', 'Not advised']);
    expect(Object.values(KIND_WORDS)).toEqual(['Home plan roaming', 'Travel eSIM', 'Local SIM', 'Pocket wifi']);
    expect(Object.values(WHY_WORDS)).toEqual(['In plan', 'Keeps home number', 'Cheapest that covers', 'Long stay', 'Only confirmed option',
      'May be in plan', 'Close second', 'Costs more', 'Less data', 'Shorter validity', 'Price unconfirmed', 'Cap unconfirmed', 'Behind firewall', 'Registration wait', 'For 3 or more']);
    expect(Object.values(NEED_WORDS)).toEqual(['eSIM phone', 'Unlocked phone', 'Passport', 'Face scan', 'Visa', 'VPN installed first', 'Seller app']);
    expect(Object.values(CATCH_WORDS)).toEqual(['Plan allowance varies', 'Renews by itself', 'Slows after cap', 'Install before flying', 'Daily fee', 'Behind firewall', 'Registration wait',
      'In some plans', 'Roaming is data only', 'Starts if bought early', 'Sale price']);
    // Whether SMS arrives abroad is not promised: a carrier's own guide says it depends on the network there.
    expect(Object.values(NUMBER_WORDS)).toEqual(['Kept', 'Local number', 'Data only', 'Unconfirmed']);
    expect(Object.values(HOTSPOT_WORDS)).toEqual(['Yes', 'No', 'Unconfirmed']);
    expect(Object.values(WHEN_WORDS)).toEqual(['Before flying', 'On arrival', 'Before or on arrival']);
  });
  it('holds no sentence and no banned glyph', () => {
    for (const words of [TAG_WORDS, KIND_WORDS, WHY_WORDS, NEED_WORDS, CATCH_WORDS, NUMBER_WORDS, HOTSPOT_WORDS, WHEN_WORDS].flatMap(Object.values)) {
      expect(words).not.toMatch(BANNED);
      expect(words).not.toMatch(/[.!?]$/);
    }
  });
});

describe('optionCardHtml: the pick', () => {
  const { li, html } = card(ALL, 'GOMO');
  it('is a list item marked with its kind and tag, with a head, the facts and a foot', () => {
    expect(classesOf(li)).toEqual(expect.arrayContaining(['ui-lug-hop', 'ui-sim-opt']));
    expect(attr(li, 'data-kind')).toBe('home');
    expect(attr(li, 'data-tag')).toBe('pick');
    expect(li.children.filter((c) => c.tag).map((c) => c.tag)).toEqual(['div', 'dl', 'div']);
    expect(classesOf(all(li, 'dl')[0])).toContain('ui-lug-facts');
  });
  it('names the option, captions its kind and carries one pill with a tick', () => {
    // The carrier alone: the caption under it already says it is roaming on the home plan.
    expect(textOf(all(li, '.ui-trn-operator')[0])).toBe('GOMO');
    expect(textOf(all(li, '.ui-trn-service')[0])).toBe('Home plan roaming');
    const pills = all(li, '.ui-trn-state');
    expect(pills).toHaveLength(1);
    expect(textOf(pills[0])).toBe('Pick');
    expect(attr(pills[0], 'data-tone')).toBe('live');
    expect(all(pills[0], 'svg')).toHaveLength(1);
  });
  it('shows a monogram tile, hidden from a screen reader, when there is no logo', () => {
    const [tile] = all(li, '.ui-sim-mono');
    expect(textOf(tile)).toBe('G');
    expect(attr(tile, 'aria-hidden')).toBe('true');
    expect(all(li, 'img')).toHaveLength(0);
  });
  it('writes the facts in the fixed order, as labelled values', () => {
    // The hotspot is not known for this plan, so that row is left out.
    expect(all(li, '.ui-lug-row').map((row) => attr(row, 'data-row'))).toEqual(['why', 'cost', 'data', 'days', 'plan', 'network', 'number', 'get', 'needs', 'setup', 'watch']);
    expect(factsOf(li)).toEqual({
      Why: ['In plan'], Cost: ['About S$0 extra'], Data: ['28 GB per 30 days'], Days: ['14 of 14'], Plan: ['5G+ Value allowance'],
      Network: ['Docomo', 'KDDI', 'SoftBank'], Number: ['Kept'], 'Get it': ['GOMO app', 'Before flying'],
      Needs: ['Nothing'], 'Set up': ['Data roaming on', 'APN sunsurf'], Watch: ['Plan allowance varies'],
    });
  });
  it('draws the allowance as a meter that says its numbers', () => {
    const [meter] = all(li, '.ui-sim-meter');
    expect(attr(meter, 'role')).toBe('img');
    expect(attr(meter, 'aria-label')).toBe('28 GB allowance, about 12 GB needed');
    expect(attr(meter, 'style')).toBe('--ui-sim-share:0.43');
    expect(attr(meter, 'data-short')).toBeNull();
  });
  it('links the source by its host, in a new tab, and says so to a screen reader', () => {
    const [link] = all(li, 'a');
    expect(classesOf(link)).toContain('ui-res-book');
    expect(attr(link, 'href')).toBe('https://www.gomo.sg/personal/mobile/travel');
    expect(attr(link, 'target')).toBe('_blank');
    expect(attr(link, 'rel')).toBe('noopener noreferrer');
    expect(textOf(link).replace(/\s+,/, ',')).toBe('gomo.sg, opens in a new tab');
    expect(textOf(all(link, '.ui-vh')[0])).toBe(', opens in a new tab');
  });
  it('holds no banned glyph', () => {
    expect(html).not.toMatch(BANNED);
  });
});

describe('optionCardHtml: the other tags', () => {
  it('a runner up eSIM: neutral pill, own price with the home price under it, lighter', () => {
    const { li } = card(ALL, 'Airalo');
    expect(attr(li, 'data-tag')).toBe('runner_up');
    expect(textOf(all(li, '.ui-trn-operator')[0])).toBe('Airalo');
    expect(textOf(all(li, '.ui-trn-service')[0])).toBe('Travel eSIM');
    const [pill] = all(li, '.ui-trn-state');
    expect(textOf(pill)).toBe('Runner up');
    expect(attr(pill, 'data-tone')).toBeNull();
    expect(all(pill, 'svg')).toHaveLength(0);
    const facts = factsOf(li);
    expect(facts.Why).toEqual(['Costs more']);
    expect(facts.Cost).toEqual(['About US$26', 'About S$35']);
    const cost = inRow(li, 'cost');
    expect(classesOf(cost[0])).not.toContain('ui-sim-sub');
    expect(classesOf(cost[1])).toContain('ui-sim-sub');
    expect(facts.Data).toEqual(['20 GB']);
    expect(attr(all(li, '.ui-sim-meter')[0], 'style')).toBe('--ui-sim-share:0.6');
    expect(facts.Number).toEqual(['Data only']);
    expect(facts.Hotspot).toEqual(['Yes']);
    expect(facts.Needs).toEqual(['eSIM phone', 'Unlocked phone']);
    // "Before flying" is said once, under Get it: not again as a step or as a thing to watch.
    expect(facts['Get it']).toEqual(['Ubigi app', 'Before flying']);
    expect(facts['Set up']).toBeUndefined();
    expect(facts.Watch).toBeUndefined();
  });
  it('says a thing once: a watch that Get it already says is left out, and a step that repeats a watch', () => {
    const esim = (over) => factsOf(card([option({ setup: ['install BEFORE flying', 'Scan the QR code'], catches: ['install_before', 'throttled'], ...over })], 'Ubigi').li);
    expect(esim({ when: 'before' })).toMatchObject({ 'Get it': ['Ubigi app', 'Before flying'], 'Set up': ['Scan the QR code'], Watch: ['Slows after cap'] });
    expect(esim({ when: 'either' })).toMatchObject({ 'Get it': ['Ubigi app', 'Before or on arrival'], 'Set up': ['Scan the QR code'], Watch: ['Install before flying', 'Slows after cap'] });
    expect(esim({ when: 'arrival', catches: ['install_before'] }).Watch).toEqual(['Install before flying']);
  });
  it('a home allowance too small for the trip: Part cover, a neutral pill, and the meter says the need is over it', () => {
    const { li } = card([gomo({ dataGb: 5 }), option()], 'GOMO');
    expect(attr(li, 'data-tag')).toBe('part_cover');
    expect(textOf(all(li, '.ui-trn-state')[0])).toBe('Part cover');
    expect(attr(all(li, '.ui-trn-state')[0], 'data-tone')).toBeNull();
    expect(factsOf(li).Cost).toEqual(['About S$0 extra']);
    expect(factsOf(li).Why).toEqual(['Less data']);
    const [meter] = all(li, '.ui-sim-meter');
    expect(attr(meter, 'data-short')).toBe('');
    expect(attr(meter, 'style')).toBe('--ui-sim-share:1');
    expect(attr(meter, 'aria-label')).toBe('5 GB allowance, about 12 GB needed');
  });
  it('a dearer local SIM: amber pill, the SIM icon as its tile, set up and watch left out when empty', () => {
    const { li } = card(ALL, 'Airport SIM');
    expect(attr(li, 'data-tag')).toBe('dearer');
    expect(attr(all(li, '.ui-trn-state')[0], 'data-tone')).toBe('amber');
    expect(textOf(all(li, '.ui-trn-service')[0])).toBe('Local SIM');
    expect(all(all(li, '.ui-sim-mono')[0], 'svg')).toHaveLength(1);
    const facts = factsOf(li);
    expect(Object.keys(facts)).toEqual(['Why', 'Cost', 'Data', 'Days', 'Plan', 'Network', 'Number', 'Hotspot', 'Get it', 'Needs']);
    expect(facts.Cost).toEqual(['About ¥5,000', 'About S$44']);
    expect(facts['Get it']).toEqual(['New Chitose counter', 'On arrival']);
  });
  it('a home plan that is not confirmed: Check in app, outlined, cost, data and days said as Unconfirmed', () => {
    const { li } = card([gomo({ known: false, included: false, dataGb: null, validDays: null, networks: [], where: '', src: 9 }), option()], 'GOMO');
    expect(attr(li, 'data-tag')).toBe('check_app');
    const [pill] = all(li, '.ui-trn-state');
    expect(textOf(pill)).toBe('Check in app');
    expect(attr(pill, 'data-tone')).toBe('outline');
    const facts = factsOf(li);
    expect(facts.Why).toEqual(['Price unconfirmed']);
    expect(facts.Cost).toEqual(['Unconfirmed']);
    expect(facts.Data).toEqual(['Unconfirmed']);
    expect(facts.Days).toEqual(['Unconfirmed']);
    // With no place to get it, the time alone is the fact; a network that is not known has no row.
    expect(facts.Network).toBeUndefined();
    expect(facts['Get it']).toEqual(['Before flying']);
    expect(classesOf(inRow(li, 'get')[0])).not.toContain('ui-sim-sub');
    expect(all(li, '.ui-sim-meter')).toHaveLength(0);
    // No source was kept for it, so there is no link, but the foot is still there for the row lines.
    expect(all(li, 'a')).toHaveLength(0);
    expect(all(li, '.ui-sim-src')).toHaveLength(1);
    for (const fact of [...inRow(li, 'cost'), ...inRow(li, 'data')]) expect(classesOf(fact)).toContain('ui-sim-unknown');
  });
  // Review of 2026-12-08, real blocks: "Unconfirmed" stood twelve times in one country.
  it('leaves out the network, the number and the hotspot when they are not known: only cost, data and days may say Unconfirmed', () => {
    const bare = card([option({ known: false, price: null, dataGb: null, validDays: 7, networks: [], number: 'unknown', hotspot: 'unknown', where: '', when: 'either' })], 'Ubigi').li;
    const facts = factsOf(bare);
    expect(Object.keys(facts)).toEqual(['Why', 'Cost', 'Data', 'Days', 'Plan', 'Get it', 'Needs', 'Watch']);
    expect(facts['Get it']).toEqual(['Before or on arrival']);
    expect(Object.entries(facts).filter(([, words]) => words.includes('Unconfirmed')).map(([label]) => label)).toEqual(['Cost', 'Data']);
    const known = factsOf(card([option({ number: 'local', hotspot: 'no' })], 'Ubigi').li);
    expect(known).toMatchObject({ Network: ['Docomo'], Number: ['Local number'], Hotspot: ['No'] });
  });
  it('does not say under Watch what Why already says', () => {
    const china = { code: 'cn', name: 'China', catches: ['firewall'], sources: SOURCES, options: [airalo(), airportSim({ catches: ['firewall', 'throttled'] })] };
    const row = rankOptions(china, { days: 14, travellers: 1, toHome: toSgd }).rows.find((r) => r.option.kind === 'local');
    const li = all(parseHtml(optionCardHtml(row, { sources: SOURCES, homeCurrency: 'SGD' })).root, 'li')[0];
    expect(factsOf(li).Why).toEqual(['Behind firewall']);
    expect(factsOf(li).Watch).toEqual(['Slows after cap']);
    const only = rankOptions({ ...china, options: [airportSim({ catches: ['firewall'] })] }, { days: 14, travellers: 1, toHome: toSgd }).rows[0];
    expect(factsOf(all(parseHtml(optionCardHtml(only, { sources: SOURCES, homeCurrency: 'SGD' })).root, 'li')[0]).Watch).toBeUndefined();
  });
  it('an eSIM with no price: Unconfirmed', () => {
    const { li } = card([option({ known: false, price: null })], 'Ubigi');
    expect(attr(li, 'data-tag')).toBe('unconfirmed');
    expect(textOf(all(li, '.ui-trn-state')[0])).toBe('Unconfirmed');
    expect(attr(all(li, '.ui-trn-state')[0], 'data-tone')).toBe('outline');
  });
  it('a home plan that may hold data: Check plan first, and the cheapest that covers reads If not in plan', () => {
    const maybe = gomo({ known: false, included: false, dataGb: null, validDays: null, number: 'unknown', setup: [], catches: ['in_some_plans'] });
    const first = card([maybe, option()], 'GOMO');
    expect(attr(first.li, 'data-tag')).toBe('check_plan');
    const [pill] = all(first.li, '.ui-trn-state');
    expect(textOf(pill)).toBe('Check plan first');
    expect(attr(pill, 'data-tone')).toBe('outline');
    expect(all(pill, 'svg')).toHaveLength(0);
    expect(factsOf(first.li).Why).toEqual(['May be in plan']);
    expect(factsOf(first.li).Watch).toEqual(['In some plans']);
    const second = card([maybe, option()], 'Ubigi');
    expect(attr(second.li, 'data-tag')).toBe('fallback');
    expect(textOf(all(second.li, '.ui-trn-state')[0])).toBe('If not in plan');
    expect(attr(all(second.li, '.ui-trn-state')[0], 'data-tone')).toBeNull();
    expect(factsOf(second.li).Why).toEqual(['Cheapest that covers']);
  });
  it('says what the checks found: a sale price, a pack that starts by itself, roaming that is data only', () => {
    expect(factsOf(card([option({ catches: ['activate_by', 'sale_price'] })], 'Ubigi').li).Watch).toEqual(['Starts if bought early', 'Sale price']);
    expect(factsOf(card(ALL.map((o) => (o.name === 'GOMO' ? gomo({ catches: ['plan_vintage', 'data_only'] }) : o)), 'GOMO').li).Watch).toEqual(['Plan allowance varies', 'Roaming is data only']);
  });
  it('pocket wifi for a couple: Not advised, the wifi icon, a daily price for the whole trip', () => {
    const { li } = card([option(), pocketWifi()], 'Pocket wifi', { travellers: 2 });
    expect(attr(li, 'data-tag')).toBe('not_advised');
    expect(textOf(all(li, '.ui-trn-state')[0])).toBe('Not advised');
    expect(all(all(li, '.ui-sim-mono')[0], 'svg')).toHaveLength(1);
    const facts = factsOf(li);
    expect(facts.Why).toEqual(['For 3 or more']);
    expect(facts.Cost).toEqual(['About ¥9,800', '14 days, about S$85']);
    // No page printed the amount at full speed, and the card says so.
    expect(facts.Data).toEqual(['Unlimited', 'Cap unconfirmed']);
    expect(facts.Days).toEqual(['14 of 14']);
    expect(all(li, '.ui-sim-meter')).toHaveLength(0);
    expect(facts.Watch).toEqual(['Daily fee']);
  });
});

describe('optionCardHtml: cost, data and days wording', () => {
  it('says how many packs a short pack needs, and marks the days it falls short in amber', () => {
    const { li } = card([option({ plan: 'Japan 8 days', price: { amount: 15, currency: 'SGD' }, dataGb: 10, validDays: 8 })], 'Ubigi');
    const facts = factsOf(li);
    expect(facts.Cost).toEqual(['About S$30', '2 packs']);
    expect(classesOf(inRow(li, 'cost')[1])).toContain('ui-sim-sub');
    expect(facts.Data).toEqual(['20 GB in 2 packs']);
    expect(facts.Days).toEqual(['8 of 14']);
    expect(classesOf(inRow(li, 'days')[0])).toContain('ui-sim-warn');
    expect(attr(all(li, '.ui-sim-meter')[0], 'aria-label')).toBe('20 GB allowance, about 12 GB needed');
  });
  it('the data line and the meter say the same number when more than one pack is needed', () => {
    const { li } = card(ALL, 'Ubigi');
    const facts = factsOf(li);
    expect(facts.Cost).toEqual(['About US$34', '2 packs, about S$46']);
    expect(facts.Data).toEqual(['20 GB in 2 packs']);
    const [meter] = all(li, '.ui-sim-meter');
    expect(attr(meter, 'aria-label')).toBe('20 GB allowance, about 12 GB needed');
    expect(attr(meter, 'style')).toBe('--ui-sim-share:0.6');
    // One pack: the pack itself.
    expect(factsOf(card(ALL, 'Airalo').li).Data).toEqual(['20 GB']);
  });
  it('a cap that is for each day is said by the day, and the meter counts the days', () => {
    const daily = option({ unlimited: true, dataGb: null, fullSpeedGb: 3, dataPerDay: true, validDays: 15 });
    const { li } = card([daily], 'Ubigi');
    expect(factsOf(li).Data).toEqual(['Unlimited, 3 GB a day full speed']);
    expect(factsOf(li).Cost).toEqual(['About US$17', 'About S$23']);
    expect(attr(all(li, '.ui-sim-meter')[0], 'aria-label')).toBe('42 GB allowance, about 12 GB needed');
    expect(factsOf(card([option({ dataGb: 1, dataPerDay: true })], 'Ubigi').li).Data).toEqual(['1 GB a day']);
  });
  it('with more than one traveller, says whose a home plan is and that pocket wifi is shared', () => {
    const couple = card(ALL, 'GOMO', { travellers: 2 }, { travellers: 2 }).li;
    // Whose the price is stands right under the price.
    expect(all(couple, '.ui-lug-row').map((row) => attr(row, 'data-row')).slice(0, 6)).toEqual(['why', 'cost', 'for', 'data', 'days', 'plan']);
    expect(factsOf(couple).For).toEqual(['Plan holder']);
    // A price of an eSIM or a SIM is one traveller's: the card says so, as the total of the group is what the cards are ordered by.
    expect(factsOf(card(ALL, 'Airalo', { travellers: 2 }, { travellers: 2 }).li).For).toEqual(['Each traveller']);
    expect(factsOf(card(ALL, 'Airport SIM', { travellers: 2 }, { travellers: 2 }).li).For).toEqual(['Each traveller']);
    expect(factsOf(card(ALL, 'GOMO').li).For).toBeUndefined();
    const group = card([option(), pocketWifi({ unlimited: false, dataGb: 3 })], 'Pocket wifi', { travellers: 3 }, { travellers: 3 }).li;
    expect(factsOf(group).For).toEqual(['Whole group']);
    expect(attr(all(group, '.ui-sim-meter')[0], 'aria-label')).toBe('42 GB allowance, about 36 GB needed');
  });
  it('a UK daily fee in pounds, for a home in pounds', () => {
    const fee = gomo({ name: 'EE', plan: 'Roam Abroad Pass', included: false, price: { amount: 7, currency: 'GBP' }, perDay: true, dataGb: 0.5, validDays: null, catches: ['daily_fee'] });
    const result = rankOptions(japan([fee, option()]), { days: 14, toHome: toGbp });
    const html = optionCardHtml(result.rows.find((r) => r.option.name === 'EE'), ctx(result, { homeCurrency: 'GBP' }));
    const facts = factsOf(all(parseHtml(html).root, 'li')[0]);
    expect(facts.Cost).toEqual(['About £98', '14 days']);
    expect(facts.Data).toEqual(['0.5 GB a day']);
  });
  it('unlimited with a full speed part', () => {
    const { li } = card([option({ unlimited: true, dataGb: null, fullSpeedGb: 20 })], 'Ubigi');
    expect(factsOf(li).Data).toEqual(['Unlimited, 20 GB full speed']);
    expect(attr(all(li, '.ui-sim-meter')[0], 'aria-label')).toBe('20 GB allowance, about 12 GB needed');
  });
  it('a price that cannot be put in home money stands alone', () => {
    const { li } = card([option({ dataGb: 20, price: { amount: 300, currency: 'ZZZ' } })], 'Ubigi');
    expect(factsOf(li).Cost).toEqual(['About ZZZ 300']);
  });
  it('a home with no known currency says the included plan without a figure', () => {
    const { li } = card([gomo()], 'GOMO', {}, { homeCurrency: '' });
    expect(factsOf(li).Cost).toEqual(['Nothing extra']);
  });
  it('an included allowance is set against one cycle of a long trip', () => {
    const { li } = card([gomo()], 'GOMO', { days: 60 });
    expect(factsOf(li).Days).toEqual(['60 of 60']);
    expect(attr(all(li, '.ui-sim-meter')[0], 'aria-label')).toBe('28 GB allowance, about 26 GB needed');
    expect(attr(all(li, '.ui-sim-meter')[0], 'data-short')).toBeNull();
  });
});

describe('optionCardHtml: safety', () => {
  it('escapes every stored value', () => {
    const hostile = option({ kind: 'local', name: HOSTILE, plan: HOSTILE, networks: [HOSTILE], where: HOSTILE, setup: [HOSTILE] });
    const result = ranked([hostile]);
    const html = optionCardHtml(result.rows[0], ctx(result, { sources: [SOURCES[0], { url: `https://x.test/${HOSTILE}`, host: HOSTILE }] }));
    const { root, errors } = parseHtml(html);
    expect(errors).toEqual([]);
    expect(all(root, 'img')).toHaveLength(0);
    expect(textOf(all(root, '.ui-trn-operator')[0])).toBe(HOSTILE);
  });
  it('gives nothing for a row that is not one', () => {
    expect(optionCardHtml(null, { need: 12, sources: [] })).toBe('');
    expect(optionCardHtml({}, { need: 12, sources: [] })).toBe('');
  });
  it('lists the fact rows in the order the cards use', () => {
    expect(ROW_ORDER).toEqual(['why', 'cost', 'for', 'data', 'days', 'plan', 'network', 'number', 'hotspot', 'get', 'needs', 'setup', 'watch']);
  });
});

describe('SIM_LOGOS', () => {
  const file = (slug) => fileURLToPath(new URL(`../../public/img/sim/${slug}.webp`, import.meta.url));
  /** The slugs of a logo list whose file is not in public/img/sim. */
  const missing = (list) => list.map(([slug]) => slug).filter((slug) => !existsSync(file(slug)));
  it('names only logos whose file ships with the app', () => {
    expect(missing(SIM_LOGOS)).toEqual([]);
  });
  it('the check fails for a logo with no file', () => {
    expect(missing([...SIM_LOGOS, ['no-such-seller', /no such seller/i]])).toEqual(['no-such-seller']);
  });
  it('finds a logo by the name of a seller or a carrier, and gives none for a name it does not hold', () => {
    for (const [, names] of SIM_LOGOS) expect(names).toBeInstanceOf(RegExp);
    expect(simLogo('A carrier nobody listed')).toBe('');
    expect(simLogo(null)).toBe('');
    for (const [slug] of SIM_LOGOS) expect(simLogo(slug)).toBe(slug);
  });
});
