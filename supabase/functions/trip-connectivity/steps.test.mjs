import { describe, it, expect } from 'vitest';
import { cleanBlock } from '../_shared/connectivity.mjs';
import { rankOptions } from '../_shared/connectivity-rank.mjs';
import { block, gomo, HOME, japan, option, toSgd } from '../_shared/connectivity.test-kit.mjs';
import {
  CHECK_LIMITS, checkPlan, countryEntry, homeFor, htmlString, isHtml, nextBlock, replyOf, requestOf, tripFacts, withHomeRule,
} from './steps.mjs';

const TRIP_ID = '3f2b8c1e-5a7d-4e9b-8c6f-1a2b3c4d5e6f';
const JP = { code: 'jp', name: 'Japan' }, TH = { code: 'th', name: 'Thailand' }, KR = { code: 'kr', name: 'South Korea' }, VN = { code: 'vn', name: 'Vietnam' };
const PROFILE = { home_flag: 'sg', home_country: 'Singapore', home_currency: 'SGD', home_carrier: 'GOMO', home_plan: '5G+ Value' };
const FULL_HOME = { ...HOME, country: 'Singapore' };
const thailand = () => ({ code: 'th', name: 'Thailand', catches: [], sources: [], options: [] });
// The page names the country: an allowance for a group of countries (Asia) is believed only when the carrier says the group holds it.
const PAGE_TEXT = `GOMO roaming in Japan. The 5G+ Value plan includes 28 GB of roaming data in Japan every 30 days. ${'Roaming works on Docomo. '.repeat(20)}`;
const PAGES = [{ n: 0, key: 'home', url: 'https://www.gomo.sg/personal/mobile/travel', host: 'gomo.sg', title: 'Roaming', snippet: '', text: PAGE_TEXT }];
const ANSWER = { options: [{ kind: 'home', name: 'GOMO', plan: '5G+ Value allowance', known: true, included: true, dataGb: 28, validDays: 30, src: 0 }], catches: [] };

describe('requestOf', () => {
  it('reads the trip id, and force only when it is true', () => {
    expect(requestOf({ tripId: TRIP_ID })).toEqual({ tripId: TRIP_ID, force: false, home: null });
    expect(requestOf({ tripId: TRIP_ID, force: true })).toEqual({ tripId: TRIP_ID, force: true, home: null });
    expect(requestOf({ tripId: TRIP_ID, force: 'true' }).force).toBe(false);
    expect(requestOf({ tripId: TRIP_ID, force: 1 }).force).toBe(false);
  });
  it('refuses a body with no usable trip id', () => {
    for (const body of [null, undefined, 'x', [], {}, { tripId: 7 }, { tripId: 'abc' }, { tripId: `${TRIP_ID}0` }, { tripId: `${TRIP_ID.slice(0, 35)};` }]) {
      expect(requestOf(body)).toBeNull();
    }
  });
  it('passes a home object on as it came, and nothing else', () => {
    expect(requestOf({ tripId: TRIP_ID, home: { carrier: 'GOMO' } }).home).toEqual({ carrier: 'GOMO' });
    expect(requestOf({ tripId: TRIP_ID, home: 'GOMO' }).home).toBeNull();
    expect(requestOf({ tripId: TRIP_ID, home: ['GOMO'] }).home).toBeNull();
    expect(Object.keys(requestOf({ tripId: TRIP_ID, userId: 'x', days: 99 }))).toEqual(['tripId', 'force', 'home']);
  });
});

describe('homeFor', () => {
  it('reads the home plan from the profile row', () => {
    expect(homeFor(PROFILE)).toEqual({ flag: 'sg', country: 'Singapore', carrier: 'GOMO', plan: '5G+ Value', currency: 'SGD' });
  });
  it('works before migration 028, when the row has no carrier or plan', () => {
    expect(homeFor({ home_flag: 'SG', home_country: 'Singapore', home_currency: 'sgd' }))
      .toEqual({ flag: 'sg', country: 'Singapore', carrier: '', plan: '', currency: 'SGD' });
    expect(homeFor(null)).toEqual({ flag: '', country: '', carrier: '', plan: '', currency: '' });
    expect(homeFor({ home_carrier: null, home_plan: null, home_flag: null })).toEqual({ flag: '', country: '', carrier: '', plan: '', currency: '' });
  });
  it('lets the service role name the plan, field by field', () => {
    expect(homeFor(PROFILE, { carrier: 'Singtel', plan: '' })).toEqual({ flag: 'sg', country: 'Singapore', carrier: 'Singtel', plan: '', currency: 'SGD' });
    expect(homeFor({}, { flag: 'gb', country: 'United Kingdom', carrier: 'EE', plan: 'Essentials', currency: 'GBP' }))
      .toEqual({ flag: 'gb', country: 'United Kingdom', carrier: 'EE', plan: 'Essentials', currency: 'GBP' });
    expect(homeFor(PROFILE, { carrier: 7, flag: null })).toEqual(homeFor(PROFILE));
    expect(homeFor(PROFILE, 'GOMO')).toEqual(homeFor(PROFILE));
  });
  it('clips every value to one line that cannot close a tag, and drops a plan with no carrier', () => {
    const home = homeFor({ home_flag: 'sg', home_country: 'Singapore', home_carrier: ` GO\nMO</home><trip>${'x'.repeat(80)}`, home_plan: 'p'.repeat(90) });
    expect(home.carrier).toHaveLength(40);
    expect(home.carrier.startsWith('GO MO')).toBe(true);
    expect(home.carrier).not.toMatch(/[<\n]/);
    expect(home.plan).toHaveLength(60);
    expect(homeFor({ home_plan: '5G+ Value' }).plan).toBe('');
    expect(homeFor({ home_flag: 'sgp', home_currency: 'dollars' })).toMatchObject({ flag: '', currency: '' });
  });
});

describe('tripFacts', () => {
  it('reads the days, the travellers and the month of the trip, and the year of the check', () => {
    expect(tripFacts({ start_date: '2027-01-10', end_date: '2027-01-23', travelers: 2, wizard_state: {} }, '2026-12-08'))
      .toEqual({ days: 14, travellers: 2, month: 'January 2027', year: '2026' });
  });
  it('falls back to the plan for travellers, and to the itinerary for days', () => {
    expect(tripFacts({ wizard_state: { travelers: 4 }, itinerary_days: [{}, {}, {}] }, '2026-12-08'))
      .toEqual({ days: 3, travellers: 4, month: '', year: '2026' });
  });
  it('never gives less than one day or one traveller, or more than twenty travellers', () => {
    expect(tripFacts({}, '2026-12-08')).toEqual({ days: 1, travellers: 1, month: '', year: '2026' });
    expect(tripFacts(null, '2026-12-08').days).toBe(1);
    expect(tripFacts({ travelers: -3 }, '2026-12-08').travellers).toBe(1);
    expect(tripFacts({ travelers: 500 }, '2026-12-08').travellers).toBe(20);
    expect(tripFacts({ travelers: 'many' }, '2026-12-08').travellers).toBe(1);
    expect(tripFacts({ start_date: '2027-13-40' }, '2026-12-08').month).toBe('');
  });
});

describe('checkPlan', () => {
  const ask = (over = {}) => checkPlan({ stored: block(), countries: [JP], home: FULL_HOME, force: false, today: '2026-12-08', ...over });

  it('answers at once for a trip with no country abroad', () => {
    expect(ask({ countries: [] })).toEqual({ reply: { connectivity: null, remaining: 0 }, todo: [], fresh: false });
    expect(ask({ countries: [], force: true, stored: null }).reply).toEqual({ connectivity: null, remaining: 0 });
  });
  it('returns a stored block that covers every country, with no search', () => {
    const plan = ask();
    expect(plan.todo).toEqual([]);
    expect(plan.reply).toEqual({ connectivity: cleanBlock(block()), remaining: 0 });
    expect('cached' in plan.reply).toBe(false);
  });
  it('checks every country when nothing valid is stored', () => {
    for (const stored of [null, undefined, {}, { v: 2 }, 'x']) {
      expect(ask({ stored, countries: [JP] })).toEqual({ reply: null, todo: [JP], fresh: false });
    }
  });
  it('fills the countries the block lacks, two at a call, in trip order', () => {
    expect(ask({ countries: [JP, TH] })).toEqual({ reply: null, todo: [TH], fresh: false });
    expect(ask({ countries: [TH, JP, KR, VN] }).todo).toEqual([TH, KR]);
    expect(CHECK_LIMITS.countriesPerCall).toBe(2);
  });
  it('refuses a forced check on the day of the last one, and says so', () => {
    const plan = ask({ force: true });
    expect(plan).toEqual({ reply: { connectivity: cleanBlock(block()), remaining: 0, cached: true }, todo: [], fresh: false });
  });
  it('honours a forced check from the next day on: a new block, the first two countries', () => {
    expect(ask({ force: true, today: '2026-12-09' })).toEqual({ reply: null, todo: [JP], fresh: true });
    expect(ask({ force: true, today: '2026-12-09', countries: [JP, TH, KR] })).toEqual({ reply: null, todo: [JP, TH], fresh: true });
  });
  it('honours a forced check on the same day when the home plan changed', () => {
    expect(ask({ force: true, home: { ...FULL_HOME, carrier: 'Singtel' } })).toEqual({ reply: null, todo: [JP], fresh: true });
    expect(ask({ force: true, home: { ...FULL_HOME, carrier: '', plan: '' } }).fresh).toBe(true);
  });
  it('a refused forced check still fills what is missing, without starting again', () => {
    expect(ask({ force: true, countries: [JP, TH] })).toEqual({ reply: null, todo: [TH], fresh: false });
  });
  it('a changed home plan alone starts no search', () => {
    expect(ask({ home: { ...FULL_HOME, carrier: 'Singtel' } }).reply.connectivity).toEqual(cleanBlock(block()));
  });
});

describe('nextBlock', () => {
  const opts = (over = {}) => ({ countries: [JP, TH], home: FULL_HOME, at: '2026-12-20', fresh: false, ...over });

  it('adds a country to the stored block and keeps the date of its first check', () => {
    const next = nextBlock(block(), [thailand()], opts());
    expect(next.at).toBe('2026-12-08');
    expect(next.countries.map((c) => c.code)).toEqual(['jp', 'th']);
    expect(next.home).toEqual(HOME);
  });
  it('starts a new block, dated today, when the check is fresh', () => {
    const next = nextBlock(block(), [thailand()], opts({ fresh: true }));
    expect(next).toMatchObject({ v: 1, at: '2026-12-20', home: HOME });
    expect(next.countries.map((c) => c.code)).toEqual(['th']);
  });
  it('starts a new block when the home plan is not the stored one', () => {
    const next = nextBlock(block(), [thailand()], opts({ home: { ...FULL_HOME, carrier: 'Singtel' } }));
    expect(next.at).toBe('2026-12-20');
    expect(next.home.carrier).toBe('Singtel');
    expect(next.countries.map((c) => c.code)).toEqual(['th']);
  });
  it('lets go of stored countries the trip no longer visits, so a new one always fits', () => {
    const four = block({ countries: ['jp', 'kr', 'vn', 'my'].map((code) => ({ ...thailand(), code, name: code })) });
    const next = nextBlock(four, [thailand()], opts({ countries: [JP, TH] }));
    expect(next.countries.map((c) => c.code)).toEqual(['jp', 'th']);
    expect(next.at).toBe('2026-12-08');
    expect(replyOf(next, [JP, TH]).remaining).toBe(0);
  });
  it('never stores the home country name, and does not change what it is given', () => {
    const stored = block(), entries = [thailand()];
    const before = JSON.stringify([stored, entries]);
    const next = nextBlock(stored, entries, opts());
    expect(Object.keys(next.home)).toEqual(['flag', 'carrier', 'plan', 'currency']);
    expect(JSON.stringify([stored, entries])).toBe(before);
  });
  it('gives a block that cleanBlock accepts unchanged', () => {
    const next = nextBlock(null, [japan()], opts({ countries: [JP] }));
    expect(cleanBlock(next)).toEqual(next);
  });
});

describe('replyOf', () => {
  it('gives the clean block and how many countries are still to check', () => {
    expect(replyOf(block(), [JP])).toEqual({ connectivity: cleanBlock(block()), remaining: 0 });
    expect(replyOf(block(), [JP, TH, KR]).remaining).toBe(2);
  });
  it('gives no block for one that cannot be drawn', () => {
    expect(replyOf({ v: 1, at: '2026-12-08', home: HOME, countries: [] }, [JP])).toEqual({ connectivity: null, remaining: 1 });
  });
});

describe('withHomeRule', () => {
  const esim = { kind: 'esim', name: 'Ubigi', src: 0 };

  it('adds the home plan, not known, when the answer has no home option', () => {
    const out = withHomeRule({ options: [esim], catches: ['firewall'] }, FULL_HOME);
    expect(out.options).toEqual([esim, { kind: 'home', name: 'GOMO', plan: '5G+ Value', known: false, included: false }]);
    expect(out.catches).toEqual(['firewall']);
  });
  it('leaves an answer that has a home option when a carrier is named', () => {
    expect(withHomeRule(ANSWER, FULL_HOME)).toEqual(ANSWER);
  });
  it('does not believe an included allowance when the traveller named no plan', () => {
    const noPlan = { ...FULL_HOME, plan: '' };
    const [home] = withHomeRule(ANSWER, noPlan).options;
    // The amount goes with the claim: it is some plan's allowance, not known to be the traveller's.
    expect(home).toMatchObject({ kind: 'home', name: 'GOMO', included: false, known: false, dataGb: null, validDays: null });
    const stored = countryEntry({ country: JP, home: noPlan, pages: PAGES, searched: 2, answer: ANSWER });
    // The carrier's page prints roaming data for Japan in some plan: the card says to check the plan first, and names no pick.
    expect(stored.options[0].catches).toEqual(['in_some_plans']);
    expect(rankOptions(stored, { days: 14, toHome: toSgd })).toMatchObject({ pick: -1, rows: [{ tag: 'check_plan', why: 'may_be_in_plan' }] });
  });
  it('keeps an included allowance only for the plan the traveller named', () => {
    const answer = (plan) => ({ options: [{ ...ANSWER.options[0], plan }], catches: [] });
    for (const plan of ['5G+ Value', 'GOMO 5G+ VALUE allowance', 'Value plan roaming']) expect(withHomeRule(answer(plan), FULL_HOME).options[0]).toMatchObject({ included: true, known: true });
    // Another plan of the carrier, no plan at all, or only words any plan has.
    for (const plan of ['ReadyRoam Japan 3GB', '', undefined, 'GOMO 5G plan', 'Roaming data plan']) expect(withHomeRule(answer(plan), FULL_HOME).options[0]).toMatchObject({ included: false, known: false });
    // A plan whose name is all common words is matched whole.
    expect(withHomeRule(answer('5G+ roaming'), { ...FULL_HOME, plan: '5G+' }).options[0].included).toBe(true);
    expect(withHomeRule(answer('Lite roaming'), { ...FULL_HOME, plan: '5G+' }).options[0].included).toBe(false);
  });
  it('leaves a roaming pack with its price alone: it does not depend on the plan', () => {
    const pack = { kind: 'home', name: 'GOMO', plan: 'Asia 4 GB pack', known: true, included: false, priceAmount: 15, priceCurrency: 'SGD', dataGb: 4, src: 0 };
    expect(withHomeRule({ options: [pack], catches: [] }, { ...FULL_HOME, plan: '' }).options[0]).toEqual(pack);
  });
  it('names the home option by the carrier the traveller gave, however the page writes it', () => {
    const pack = { kind: 'home', name: 'GOMO by Singtel', plan: 'Asia 4 GB pack', known: true, included: false, priceAmount: 15, priceCurrency: 'SGD', dataGb: 4, src: 0 };
    expect(withHomeRule({ options: [pack], catches: [] }, FULL_HOME).options[0]).toEqual({ ...pack, name: 'GOMO' });
    expect(withHomeRule({ options: [{ ...pack, name: 'GoMo' }], catches: [] }, FULL_HOME).options[0]).toEqual({ ...pack, name: 'GOMO' });
    expect(pack.name).toBe('GOMO by Singtel');
  });
  it('does not pass another carrier off as the traveller own: its price and data are dropped', () => {
    const singtel = { kind: 'home', name: 'Singtel', plan: 'ReadyRoam Japan 3GB', known: true, included: false, priceAmount: 12, priceCurrency: 'SGD', dataGb: 3, validDays: 30, src: 0 };
    expect(withHomeRule({ options: [singtel], catches: [] }, FULL_HOME).options[0])
      .toEqual({ ...singtel, name: 'GOMO', known: false, priceAmount: null, priceCurrency: null, dataGb: null, validDays: null });
    expect(singtel.priceAmount).toBe(12);
  });
  it('drops a home price that is not in the home money: a carrier bills in it', () => {
    // GoMo of Ireland prints euros; a Singapore GOMO user was shown its page by the live search (2026-12-08).
    const irish = { kind: 'home', name: 'GoMo', plan: 'Roaming per GB', known: true, included: false, priceAmount: 29.99, priceCurrency: 'EUR', dataGb: 1, src: 0 };
    expect(withHomeRule({ options: [irish], catches: [] }, FULL_HOME).options[0]).toMatchObject({ name: 'GOMO', known: false, priceAmount: null, priceCurrency: null, dataGb: 1 });
    expect(withHomeRule({ options: [{ ...irish, priceCurrency: 'sgd' }], catches: [] }, FULL_HOME).options[0]).toMatchObject({ known: true, priceAmount: 29.99 });
    // With no home money on the profile there is nothing to hold the price against.
    expect(withHomeRule({ options: [irish], catches: [] }, { ...FULL_HOME, currency: '' }).options[0]).toMatchObject({ known: true, priceAmount: 29.99, priceCurrency: 'EUR' });
  });
  it('takes out a home option nobody asked for when there is no carrier', () => {
    const none = { ...FULL_HOME, carrier: '', plan: '' };
    expect(withHomeRule({ options: [...ANSWER.options, esim], catches: [] }, none)).toEqual({ options: [esim], catches: [] });
    expect(withHomeRule({ options: [] }, none)).toEqual({ options: [] });
    expect(withHomeRule(ANSWER, null).options).toEqual([]);
  });
  it('takes an answer that is not one as empty, and does not change its input', () => {
    expect(withHomeRule(null, FULL_HOME).options).toHaveLength(1);
    expect(withHomeRule({ options: 'none' }, FULL_HOME).options).toHaveLength(1);
    const answer = { options: [] };
    withHomeRule(answer, FULL_HOME);
    expect(answer).toEqual({ options: [] });
    const withHome = JSON.stringify(ANSWER);
    withHomeRule(ANSWER, { carrier: '' });
    expect(JSON.stringify(ANSWER)).toBe(withHome);
  });
});

describe('countryEntry', () => {
  const entry = (over = {}) => countryEntry({ country: JP, home: FULL_HOME, pages: PAGES, searched: 2, answer: ANSWER, ...over });

  it('turns a checked answer into the stored country', () => {
    const out = entry();
    expect(out).toMatchObject({ code: 'jp', name: 'Japan', sources: [{ url: PAGES[0].url, host: 'gomo.sg' }] });
    expect(out.options).toHaveLength(1);
    expect(out.options[0]).toMatchObject({ kind: 'home', name: 'GOMO', known: true, included: true, dataGb: 28, src: 0 });
    expect(JSON.stringify(out)).not.toContain('Roaming works on Docomo');
  });
  it('the worked case end to end: a Singapore GOMO user on 14 days in Japan roams on the home plan', () => {
    const stored = nextBlock(null, [entry()], { countries: [JP], home: FULL_HOME, at: '2026-12-08', fresh: true });
    const ranked = rankOptions(cleanBlock(stored).countries[0], { days: 14, travellers: 1, toHome: toSgd });
    expect(ranked.rows[0]).toMatchObject({ tag: 'pick', why: 'in_plan', cost: 0 });
  });
  it('is not stored when no search answered, so the country is tried again', () => {
    expect(entry({ searched: 0, pages: [], answer: null })).toBeNull();
  });
  it('is not stored when there were pages and no model answered', () => {
    expect(entry({ answer: null })).toBeNull();
    expect(entry({ answer: 'sorry' })).toBeNull();
    expect(entry({ answer: [] })).toBeNull();
  });
  it('is stored with the home plan to check in the app when the search found no page', () => {
    const out = entry({ pages: [], answer: null });
    expect(out.sources).toEqual([]);
    expect(out.options).toEqual([expect.objectContaining({ kind: 'home', name: 'GOMO', known: false, src: null, price: null })]);
  });
  it('is stored empty when the search found no page and there is no home plan', () => {
    expect(entry({ pages: [], answer: null, home: { ...FULL_HOME, carrier: '', plan: '' } })).toMatchObject({ code: 'jp', options: [] });
  });
  it('stores no home option when the traveller named no carrier, whatever the model says', () => {
    const out = entry({ home: { ...FULL_HOME, carrier: '', plan: '' } });
    expect(out.options).toEqual([]);
    expect(out.sources).toEqual([]);
  });
  it('keeps the home plan as not known when the model says nothing of it and the page prints nothing for the plan', () => {
    const silent = [{ ...PAGES[0], text: `GOMO roaming in Japan. ${'Roaming works on Docomo. '.repeat(20)}` }];
    const out = entry({ pages: silent, answer: { options: [], catches: [] } });
    expect(out.options.map((o) => [o.kind, o.known])).toEqual([['home', false]]);
    expect(rankOptions(out, { days: 14, toHome: toSgd }).rows[0]).toMatchObject({ tag: 'check_app' });
  });
  it('reads the allowance of the plan from the carrier page by code, even when the model says nothing of it', () => {
    // The live run of 2026-12-08: three answers in a row missed the 28 GB of 5G+ Value for China.
    const out = entry({ answer: { options: [], catches: [] } });
    expect(out.options[0]).toMatchObject({ kind: 'home', known: true, included: true, dataGb: 28, validDays: 30, src: 0 });
    expect(rankOptions(out, { days: 14, toHome: toSgd }).rows[0]).toMatchObject({ tag: 'pick', why: 'in_plan' });
  });
  it('holds an included allowance against the plan the traveller named, on the page', () => {
    const other = `GOMO roaming in Japan. The 5G+ Core plan includes 28 GB of Asia roaming data every 30 days. ${'Roaming works on Docomo. '.repeat(20)} 5G+ Value is our starter plan.`;
    const out = entry({ pages: [{ ...PAGES[0], text: other }] });
    expect(out.options[0]).toMatchObject({ kind: 'home', included: false, known: false, dataGb: null });
    expect(rankOptions(out, { days: 14, toHome: toSgd }).rows[0]).toMatchObject({ tag: 'check_app' });
  });
  it('reads the answer as the model gives it: packs under each option, the plan allowance among them', () => {
    const answer = { options: [{ kind: 'home', name: 'GOMO', included: true, src: 0, packs: [{ plan: '5G+ Value', priceAmount: null, priceCurrency: null, dataGb: 28, unlimited: false, validDays: 30 }] }], catches: [] };
    expect(entry({ answer, days: 14, travellers: 2 }).options[0]).toMatchObject({ kind: 'home', name: 'GOMO', plan: '5G+ Value', known: true, included: true, dataGb: 28, validDays: 30 });
    // The same answer for a traveller who named no plan is not believed.
    expect(entry({ answer, days: 14, home: { ...FULL_HOME, plan: '' } }).options[0]).toMatchObject({ kind: 'home', included: false, known: false, dataGb: null });
  });
  it('chooses the pack for the days of the trip it is given', () => {
    const text = `Japan eSIM. 5 GB for 30 days US$9. 20 GB for 30 days US$17. ${'Works on Docomo. '.repeat(30)}`;
    const pack = (gb, price) => ({ plan: `${gb} GB`, priceAmount: price, priceCurrency: 'USD', dataGb: gb, unlimited: false, validDays: 30 });
    const answer = { options: [{ kind: 'esim', name: 'Ubigi', included: false, src: 0, packs: [pack(5, 9), pack(20, 17)] }], catches: [] };
    const run = (days) => entry({ answer, days, home: { ...FULL_HOME, carrier: '' }, pages: [{ ...PAGES[0], url: 'https://cellulardata.ubigi.com/japan', host: 'cellulardata.ubigi.com', text }] }).options[0];
    expect(run(14)).toMatchObject({ plan: '20 GB', price: { amount: 17, currency: 'USD' } });
    expect(run(5)).toMatchObject({ plan: '5 GB', price: { amount: 9, currency: 'USD' } });
  });
  it('drops a price the page does not print', () => {
    const esim = { kind: 'esim', name: 'Ubigi', known: true, included: false, priceAmount: 17, priceCurrency: 'USD', dataGb: 28, src: 0 };
    const out = entry({ answer: { options: [esim], catches: [] }, home: { ...FULL_HOME, carrier: '' } });
    expect(out.options[0]).toMatchObject({ name: 'Ubigi', price: null, known: false, dataGb: 28 });
  });
});

describe('isHtml and htmlString', () => {
  it('takes html only', () => {
    expect(isHtml('text/html')).toBe(true);
    expect(isHtml('Text/HTML; charset=utf-8')).toBe(true);
    for (const type of ['application/pdf', 'text/plain', 'application/json', 'image/png', 'text/htmlx', '', null, undefined]) expect(isHtml(type)).toBe(false);
  });
  it('reads the bytes in the charset the page names, else as UTF-8', () => {
    const utf8 = new TextEncoder().encode('<p>Price ¥3,000</p>');
    expect(htmlString(utf8, 'text/html; charset=utf-8')).toBe('<p>Price ¥3,000</p>');
    expect(htmlString(utf8, 'text/html')).toBe('<p>Price ¥3,000</p>');
    expect(htmlString(new Uint8Array([0x93, 0xfa, 0x96, 0x7b]), 'text/html; charset="Shift_JIS"')).toBe('日本');
    expect(htmlString(new Uint8Array([0xa3, 0x35]), 'text/html; charset=iso-8859-1')).toBe('£5');
  });
  it('falls back to UTF-8 for a charset it does not know, and gives nothing for no bytes', () => {
    expect(htmlString(new TextEncoder().encode('S$15'), 'text/html; charset=klingon')).toBe('S$15');
    expect(htmlString(null, 'text/html')).toBe('');
    expect(htmlString('S$15', 'text/html')).toBe('');
  });
});

describe('the stored option still ranks', () => {
  it('a block built from kit options comes back from nextBlock ready for the page', () => {
    const next = nextBlock(null, [japan([gomo(), option()])], { countries: [JP], home: FULL_HOME, at: '2026-12-08', fresh: true });
    expect(rankOptions(next.countries[0], { days: 14, toHome: toSgd }).pick).toBe(0);
  });
});
