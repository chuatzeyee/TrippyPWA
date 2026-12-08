// The pick rules of SIM and data: every rule and gate of rankOptions, on stored options.
import { describe, it, expect } from 'vitest';
import { TAGS, PICK_WHYS, OTHER_WHYS } from './connectivity.mjs';
import { packCost, rankOptions } from './connectivity-rank.mjs';
import { toSgd, toGbp, SOURCES, option, gomo, airalo, airportSim, pocketWifi, japan, tagsByName, rowOf } from './connectivity.test-kit.mjs';

describe('rankOptions: a Singapore GOMO user, 14 days in Japan', () => {
  const result = rankOptions(japan(), { days: 14, travellers: 2, toHome: toSgd });
  it('needs about 12 GB and picks the home plan, because the allowance is in the plan', () => {
    expect(result.need).toBe(12);
    expect(result.pick).toBe(0);
    expect(result.rows[0]).toEqual({ option: gomo(), packs: 1, cost: 0, costHome: 0, covers: { days: 14, of: 14 }, data: { gb: 28, need: 12 }, tag: 'pick', why: 'in_plan' });
  });
  it('puts the cheapest eSIM that covers next, then what costs more', () => {
    expect(result.rows.map((row) => row.option.name)).toEqual(['GOMO', 'Airalo', 'Airport SIM', 'Ubigi']);
    expect(tagsByName(result)).toEqual({ GOMO: 'pick in_plan', Airalo: 'runner_up costs_more', 'Airport SIM': 'dearer costs_more', Ubigi: 'dearer costs_more' });
  });
  it('costs each option for the whole trip, in its own money and in home money', () => {
    expect(rowOf(result, 'Airalo')).toMatchObject({ packs: 1, cost: 26, costHome: 34.84, covers: { days: 14, of: 14 } });
    expect(rowOf(result, 'Ubigi')).toMatchObject({ packs: 2, cost: 34, costHome: 45.56 });
    expect(rowOf(result, 'Airport SIM')).toMatchObject({ packs: 1, cost: 5000, costHome: 43.5, covers: { days: 14, of: 14 } });
  });
  it('gives every row the same shape and a known tag', () => {
    for (const row of result.rows) {
      expect(Object.keys(row)).toEqual(['option', 'packs', 'cost', 'costHome', 'covers', 'data', 'tag', 'why']);
      expect(TAGS).toContain(row.tag);
      expect([...PICK_WHYS, ...OTHER_WHYS]).toContain(row.why);
    }
  });
  it('does not change the stored country', () => {
    const country = japan();
    const copy = JSON.parse(JSON.stringify(country));
    rankOptions(country, { days: 14, travellers: 2, toHome: toSgd });
    expect(country).toEqual(copy);
  });
});

describe('rankOptions: packs and cost', () => {
  const only = (o, opts = {}) => rankOptions(japan([o]), { days: 14, travellers: 1, toHome: toSgd, ...opts }).rows[0];
  it('buys enough packs for the days and for the data, whichever is more', () => {
    expect(only(option({ dataGb: 5, validDays: 30 }))).toMatchObject({ packs: 3, cost: 51, covers: { days: 14, of: 14 } });
    expect(only(option({ dataGb: 20, validDays: 7 }))).toMatchObject({ packs: 2, cost: 34, covers: { days: 7, of: 14 } });
    expect(only(option({ dataGb: 20, validDays: 5 }))).toMatchObject({ packs: 3, cost: 51, covers: { days: 5, of: 14 } });
    // A pack that does not say how long it lasts has no cost for the trip (see below).
    expect(only(option({ dataGb: 20, validDays: null }))).toMatchObject({ packs: 1, cost: null, covers: { days: null, of: 14 } });
  });
  it('charges a daily fee for each day', () => {
    expect(only(pocketWifi(), { travellers: 3 })).toMatchObject({ packs: 14, cost: 9800, costHome: 85.26, covers: { days: 14, of: 14 }, tag: 'pick', why: 'only_option' });
  });
  it('counts unlimited data as covering, but only the full speed part when one is stated', () => {
    expect(only(option({ dataGb: null, unlimited: true, validDays: 15 }))).toMatchObject({ packs: 1, tag: 'pick' });
    expect(only(option({ dataGb: null, unlimited: true, fullSpeedGb: 10, validDays: 15 }))).toMatchObject({ packs: 2, cost: 34 });
  });
  it('counts a cap that is for each day over the days a pack lasts', () => {
    const daily = (over) => option({ dataGb: null, unlimited: true, fullSpeedGb: 3, dataPerDay: true, validDays: 15, price: { amount: 34, currency: 'USD' }, ...over });
    expect(only(daily())).toMatchObject({ packs: 1, cost: 34, data: { gb: 42, need: 12 }, tag: 'pick' });
    expect(only(daily({ fullSpeedGb: 2 }))).toMatchObject({ packs: 1, cost: 34, data: { gb: 28, need: 12 }, tag: 'pick' });
    expect(only(airportSim({ dataGb: null, unlimited: true, fullSpeedGb: 3, dataPerDay: true, price: { amount: 4980, currency: 'JPY' } }))).toMatchObject({ packs: 1, cost: 4980 });
    // A week's pack on a two week trip: two packs for the days, a day's data on each day.
    expect(only(daily({ fullSpeedGb: 1, validDays: 7 }))).toMatchObject({ packs: 2, data: { gb: 14, need: 12 } });
    expect(only(option({ dataGb: 0.5, dataPerDay: true, validDays: 30 }))).toMatchObject({ packs: 2, data: { gb: 14, need: 12 } });
    // A daily fee already counts its data by the day.
    expect(only(pocketWifi({ unlimited: false, dataGb: 3, dataPerDay: true }), { travellers: 3 })).toMatchObject({ packs: 14, data: { gb: 42, need: 36 } });
  });
  it('says what the trip gets and what that is set against', () => {
    expect(only(option())).toMatchObject({ packs: 2, data: { gb: 20, need: 12 } });
    expect(only(option({ dataGb: null, unlimited: true }))).toMatchObject({ data: { gb: Infinity, need: 12 } });
    expect(only(option({ dataGb: null }))).toMatchObject({ data: { gb: null, need: 12 }, tag: 'unconfirmed' });
    expect(only(gomo(), { days: 60 })).toMatchObject({ data: { gb: 28, need: 26 } });
  });
  it('sets pocket wifi, one device for everyone, against the need of the group', () => {
    expect(only(pocketWifi(), { travellers: 3 })).toMatchObject({ data: { gb: Infinity, need: 36 }, tag: 'pick' });
    expect(only(pocketWifi({ unlimited: false, dataGb: 2 }), { travellers: 3 })).toMatchObject({ data: { gb: 28, need: 36 }, tag: 'not_advised', why: 'less_data' });
  });
  it('rounds money to cents', () => {
    expect(only(option({ price: { amount: 10.1, currency: 'USD' }, dataGb: 4 }))).toMatchObject({ packs: 3, cost: 30.3, costHome: 40.6 });
  });
  it('treats a trip of no days as one day', () => {
    const result = rankOptions(japan([option()]), { days: 0, toHome: toSgd });
    expect(result.need).toBe(1);
    expect(result.rows[0]).toMatchObject({ packs: 1, covers: { days: 1, of: 1 } });
  });
});

describe('rankOptions: rule 1, the home plan includes enough', () => {
  it('judges a monthly allowance against one cycle of a long trip', () => {
    const result = rankOptions(japan([gomo(), airalo()]), { days: 60, toHome: toSgd });
    expect(result.need).toBe(51);
    expect(tagsByName(result).GOMO).toBe('pick in_plan');
    expect(result.rows[0].covers).toEqual({ days: 60, of: 60 });
  });
  it('does not pick an included allowance that is too small, and says it covers part of the trip', () => {
    const result = rankOptions(japan([gomo({ dataGb: 5 }), airalo()]), { days: 14, toHome: toSgd });
    expect(tagsByName(result)).toEqual({ Airalo: 'pick cheapest_cover', GOMO: 'part_cover less_data' });
    expect(result.rows[1]).toMatchObject({ packs: 1, cost: 0, costHome: 0, data: { gb: 5, need: 12 } });
  });
  it('puts a part cover before what is not confirmed or not advised', () => {
    const result = rankOptions(japan([pocketWifi(), option({ known: false, price: null }), gomo({ dataGb: 5 }), airalo()]), { days: 14, toHome: toSgd });
    expect(result.rows.map((row) => row.tag)).toEqual(['pick', 'part_cover', 'unconfirmed', 'not_advised']);
  });
  it('does not pick included unlimited data that slows after a small cap', () => {
    const result = rankOptions(japan([gomo({ name: 'T-Mobile', dataGb: null, unlimited: true, fullSpeedGb: 5 }), airalo()]), { days: 14, toHome: toSgd });
    expect(tagsByName(result)).toEqual({ Airalo: 'pick cheapest_cover', 'T-Mobile': 'part_cover less_data' });
  });
});

describe('rankOptions: rule 2, a home pack that is close enough keeps the number', () => {
  const pack = (amount, over = {}) => gomo({ plan: 'Roam 15 GB pack', included: false, price: { amount, currency: 'SGD' }, dataGb: 15, validDays: 15, catches: [], ...over });
  it('wins when there is no eSIM', () => {
    const result = rankOptions(japan([pack(40), airportSim()]), { days: 14, toHome: toSgd });
    expect(tagsByName(result)).toEqual({ GOMO: 'pick keeps_number', 'Airport SIM': 'runner_up close_second' });
  });
  it('wins within 1.5 times the cheapest eSIM', () => {
    // Airalo is 34.84 in home money, so the line is 52.26.
    expect(tagsByName(rankOptions(japan([pack(52), airalo()]), { days: 14, toHome: toSgd }))).toEqual({ GOMO: 'pick keeps_number', Airalo: 'runner_up close_second' });
    expect(tagsByName(rankOptions(japan([pack(53), airalo()]), { days: 14, toHome: toSgd }))).toEqual({ Airalo: 'pick cheapest_cover', GOMO: 'runner_up costs_more' });
  });
  it('wins within the margin of 8 US dollars when the eSIM is cheap', () => {
    // A 5 dollar eSIM is 6.70; 1.5 times is 10.05; the margin is 10.72, so the line is 17.42.
    const cheap = airalo({ price: { amount: 5, currency: 'USD' } });
    expect(tagsByName(rankOptions(japan([pack(17), cheap]), { days: 14, toHome: toSgd })).GOMO).toBe('pick keeps_number');
    expect(tagsByName(rankOptions(japan([pack(18), cheap]), { days: 14, toHome: toSgd })).GOMO).toBe('runner_up costs_more');
  });
  it('a UK daily fee loses to an eSIM', () => {
    const ee = gomo({ name: 'EE', plan: 'Roam Abroad Pass', included: false, price: { amount: 7, currency: 'GBP' }, perDay: true, dataGb: 2, validDays: null, catches: ['daily_fee'] });
    const result = rankOptions(japan([ee, airalo({ price: { amount: 11, currency: 'USD' } })]), { days: 14, toHome: toGbp });
    expect(tagsByName(result)).toEqual({ Airalo: 'pick cheapest_cover', EE: 'runner_up costs_more' });
    expect(rowOf(result, 'EE')).toMatchObject({ packs: 14, cost: 98, costHome: 98, covers: { days: 14, of: 14 } });
    expect(result.rows[0]).toMatchObject({ cost: 11, costHome: 8.69 });
  });
  it('a daily allowance too small for the need is not advised', () => {
    const ee = gomo({ name: 'EE', included: false, price: { amount: 7, currency: 'GBP' }, perDay: true, dataGb: 0.5, validDays: null, catches: ['daily_fee'] });
    expect(tagsByName(rankOptions(japan([ee]), { days: 14, toHome: toGbp }))).toEqual({ EE: 'not_advised less_data' });
  });
});

describe('rankOptions: rule 3, a local SIM for a long stay', () => {
  const monthSim = airportSim({ price: { amount: 3000, currency: 'JPY' }, dataGb: 50, validDays: 45 });
  const esim = airalo({ dataGb: 50, validDays: 45 });
  it('wins over 30 days when it is cheaper than the eSIM', () => {
    expect(tagsByName(rankOptions(japan([esim, monthSim]), { days: 40, toHome: toSgd }))).toEqual({ 'Airport SIM': 'pick long_stay', Airalo: 'runner_up close_second' });
  });
  it('does not win a trip of 30 days or less, or when it costs more', () => {
    expect(tagsByName(rankOptions(japan([esim, monthSim]), { days: 30, toHome: toSgd })).Airalo).toBe('pick cheapest_cover');
    const dear = airportSim({ price: { amount: 9000, currency: 'JPY' }, dataGb: 50, validDays: 45 });
    expect(tagsByName(rankOptions(japan([esim, dear]), { days: 40, toHome: toSgd }))).toEqual({ Airalo: 'pick cheapest_cover', 'Airport SIM': 'runner_up costs_more' });
  });
});

describe('rankOptions: rule 4, the cheapest eSIM that covers', () => {
  it('no carrier gives an eSIM', () => {
    const result = rankOptions(japan([option(), airalo(), airportSim()]), { days: 14, toHome: toSgd });
    expect(result.pick).toBe(0);
    expect(tagsByName(result)).toEqual({ Airalo: 'pick cheapest_cover', 'Airport SIM': 'runner_up close_second', Ubigi: 'runner_up close_second' });
  });
  it('breaks a tie on price by the number of networks', () => {
    const one = option({ price: { amount: 26, currency: 'USD' }, dataGb: 20, networks: ['Docomo', 'KDDI', 'SoftBank'] });
    expect(rankOptions(japan([airalo(), one]), { days: 14, toHome: toSgd }).rows.map((row) => row.option.name)).toEqual(['Ubigi', 'Airalo']);
  });
  it('tags a later option dearer only when it is over 1.5 times the pick and over the margin', () => {
    const cheap = airalo({ price: { amount: 4, currency: 'USD' } });
    const near = option({ price: { amount: 9, currency: 'USD' }, dataGb: 20 });
    // The pick is 5.36. The local SIM at 43.50 is over both lines; the second eSIM at 12.06 is over 1.5 times but inside the margin.
    expect(tagsByName(rankOptions(japan([cheap, near, airportSim()]), { days: 14, toHome: toSgd })))
      .toEqual({ Airalo: 'pick cheapest_cover', Ubigi: 'runner_up close_second', 'Airport SIM': 'dearer costs_more' });
  });
});

describe('rankOptions: rule 5 and no pick', () => {
  it('picks the only confirmed option when it is neither home nor eSIM', () => {
    const result = rankOptions(japan([option({ known: false, price: null }), airportSim()]), { days: 14, toHome: toSgd });
    expect(tagsByName(result)).toEqual({ 'Airport SIM': 'pick only_option', Ubigi: 'unconfirmed price_unconfirmed' });
  });
  it('nothing usable gives pick -1, and each row says why', () => {
    const result = rankOptions(japan([gomo({ known: false, included: false, src: null }), option({ dataGb: null }), airportSim({ price: null, known: false })]), { days: 14, toHome: toSgd });
    expect(result.pick).toBe(-1);
    expect(tagsByName(result)).toEqual({ GOMO: 'check_app price_unconfirmed', Ubigi: 'unconfirmed price_unconfirmed', 'Airport SIM': 'unconfirmed price_unconfirmed' });
    expect(rowOf(result, 'Airport SIM')).toMatchObject({ cost: null, costHome: null });
  });
  it('a country with no options has no rows and no pick', () => {
    expect(rankOptions(japan([]), { days: 14, toHome: toSgd })).toEqual({ need: 12, pick: -1, rows: [] });
    expect(rankOptions(null, { days: 14 })).toEqual({ need: 12, pick: -1, rows: [] });
    expect(rankOptions(japan())).toMatchObject({ need: 1 });
  });
  it('does not advise a pack that would have to be bought more than four times', () => {
    const tiny = option({ dataGb: 1, validDays: 30 });
    const short = airalo({ dataGb: 20, validDays: 2 });
    const result = rankOptions(japan([tiny, short]), { days: 14, toHome: toSgd });
    expect(result.pick).toBe(-1);
    expect(tagsByName(result)).toEqual({ Ubigi: 'not_advised less_data', Airalo: 'not_advised shorter_validity' });
    expect(rowOf(result, 'Airalo')).toMatchObject({ packs: 7, covers: { days: 2, of: 14 } });
    expect(rankOptions(japan([option({ dataGb: 3 })]), { days: 14, toHome: toSgd }).rows[0]).toMatchObject({ packs: 4, tag: 'pick' });
  });
});

describe('rankOptions: gates', () => {
  const china = (options) => ({ code: 'cn', name: 'China', catches: ['firewall'], sources: SOURCES, options });
  it('China local is not_advised, however cheap', () => {
    const result = rankOptions(china([airportSim({ price: { amount: 10, currency: 'CNY' } }), airalo()]), { days: 14, toHome: toSgd });
    expect(tagsByName(result)).toEqual({ Airalo: 'pick cheapest_cover', 'Airport SIM': 'not_advised firewall' });
  });
  it('a local SIM in China is never the pick, even alone', () => {
    const result = rankOptions(china([airportSim()]), { days: 45, toHome: toSgd });
    expect(result.pick).toBe(-1);
    expect(result.rows[0]).toMatchObject({ tag: 'not_advised', why: 'firewall' });
  });
  it('a local SIM in India is not advised, for the registration wait', () => {
    const result = rankOptions({ ...china([airportSim(), airalo()]), code: 'in' }, { days: 14, toHome: toSgd });
    expect(tagsByName(result)).toEqual({ Airalo: 'pick cheapest_cover', 'Airport SIM': 'not_advised registration_wait' });
  });
  it('pocket wifi needs three or more travellers', () => {
    expect(rankOptions(japan([pocketWifi()]), { days: 14, travellers: 2, toHome: toSgd })).toMatchObject({ pick: -1, rows: [{ tag: 'not_advised', why: 'group_only' }] });
    expect(rankOptions(japan([pocketWifi()]), { days: 14, toHome: toSgd }).pick).toBe(-1);
    expect(rankOptions(japan([pocketWifi()]), { days: 14, travellers: 3, toHome: toSgd })).toMatchObject({ pick: 0, rows: [{ tag: 'pick', why: 'only_option' }] });
    // For four, the rental (about S$85 for all) costs less than four eSIMs (about S$139): it is never the pick, and never "costs more".
    const group = rankOptions(japan([pocketWifi(), airalo()]), { days: 14, travellers: 4, toHome: toSgd });
    expect(tagsByName(group)).toEqual({ Airalo: 'pick cheapest_cover', 'Pocket wifi': 'runner_up cap_unconfirmed' });
  });
  it('orders the rows that are not usable: check in app, unconfirmed, not advised', () => {
    const result = rankOptions(japan([pocketWifi(), option({ known: false, price: null }), gomo({ known: false, included: false }), airalo()]), { days: 14, travellers: 1, toHome: toSgd });
    expect(result.rows.map((row) => row.tag)).toEqual(['pick', 'check_app', 'unconfirmed', 'not_advised']);
  });
});

describe('rankOptions: an unconvertible currency', () => {
  const odd = option({ price: { amount: 3, currency: 'XXX' }, dataGb: 20 });
  it('never beats a price that can be compared, and says so', () => {
    const result = rankOptions(japan([odd, airalo()]), { days: 14, toHome: toSgd });
    expect(tagsByName(result)).toEqual({ Airalo: 'pick cheapest_cover', Ubigi: 'runner_up price_unconfirmed' });
    expect(rowOf(result, 'Ubigi')).toMatchObject({ cost: 3, costHome: null });
  });
  it('is still the pick when it is the only usable option', () => {
    const result = rankOptions(japan([odd]), { days: 14, toHome: toSgd });
    expect(result.rows[0]).toMatchObject({ tag: 'pick', why: 'cheapest_cover', cost: 3, costHome: null });
  });
  it('a home pack that cannot be compared does not win on price', () => {
    const pack = gomo({ included: false, price: { amount: 2, currency: 'XXX' }, dataGb: 15, validDays: 15, catches: [] });
    expect(tagsByName(rankOptions(japan([pack, airalo()]), { days: 14, toHome: toSgd }))).toEqual({ Airalo: 'pick cheapest_cover', GOMO: 'runner_up price_unconfirmed' });
  });
  it('works with no converter, and with one that answers NaN', () => {
    const none = rankOptions(japan([option(), airalo()]), { days: 14 });
    expect(none.pick).toBe(0);
    expect(none.rows.every((row) => row.costHome === null)).toBe(true);
    const nan = rankOptions(japan([option(), airalo()]), { days: 14, toHome: () => NaN });
    expect(nan.rows.map((row) => row.costHome)).toEqual([null, null]);
    expect(rankOptions(japan(), { days: 14 }).rows[0]).toMatchObject({ tag: 'pick', why: 'in_plan', costHome: 0 });
  });
  it('a converter that throws is a currency that cannot be converted', () => {
    const boom = rankOptions(japan([option(), airalo()]), { days: 14, toHome: () => { throw new Error('boom'); } });
    expect(boom.pick).toBe(0);
    expect(boom.rows.map((row) => row.costHome)).toEqual([null, null]);
  });
});

describe('packCost: one pack set against a trip, to choose among the packs of a seller', () => {
  const unlimited = (days, amount) => option({ name: 'Airalo', dataGb: null, unlimited: true, validDays: days, price: { amount, currency: 'SGD' } });
  it('counts the packs and the cost in the pack own money, as rankOptions does', () => {
    expect(packCost(unlimited(15, 49.5), { days: 14 })).toEqual({ packs: 1, cost: 49.5, covers: true });
    expect(packCost(unlimited(7, 26), { days: 14 })).toEqual({ packs: 2, cost: 52, covers: true });
    expect(packCost(option({ dataGb: 10, validDays: 30, price: { amount: 15.54, currency: 'SGD' } }), { days: 14 })).toEqual({ packs: 2, cost: 31.08, covers: true });
    const ranked = rankOptions(japan([unlimited(7, 26)]), { days: 14, toHome: toSgd }).rows[0];
    expect(packCost(unlimited(7, 26), { days: 14 })).toMatchObject({ packs: ranked.packs, cost: ranked.cost });
  });
  it('says a pack does not cover when it would be bought over four times, or its price or data is not known', () => {
    expect(packCost(unlimited(3, 13), { days: 14 })).toEqual({ packs: 5, cost: 65, covers: false });
    expect(packCost(option({ price: null, known: false }), { days: 14 })).toMatchObject({ cost: null, covers: false });
    expect(packCost(option({ dataGb: null }), { days: 14 }).covers).toBe(false);
  });
  it('sets pocket wifi against the need of the group, and an allowance in the plan costs nothing', () => {
    expect(packCost(pocketWifi(), { days: 14, travellers: 3 })).toEqual({ packs: 14, cost: 9800, covers: true });
    expect(packCost(gomo(), { days: 14 })).toEqual({ packs: 1, cost: 0, covers: true });
  });
  it('takes a trip with no length as one day', () => {
    expect(packCost(unlimited(3, 13))).toEqual({ packs: 1, cost: 13, covers: true });
  });
});

describe('rankOptions: a pack that does not say how long it lasts', () => {
  const pick = (options, opts = {}) => rankOptions(japan(options), { days: 14, travellers: 1, toHome: toSgd, ...opts });
  it('is never the pick: what it costs for the trip cannot be counted', () => {
    // Live, 2026-12-08: a price for one day, stored with no validity, was counted as one pack for ten days.
    const result = pick([option({ name: 'Holafly', dataGb: null, unlimited: true, validDays: null, price: { amount: 3.9, currency: 'USD' } }), airalo()]);
    expect(tagsByName(result)).toEqual({ Airalo: 'pick cheapest_cover', Holafly: 'unconfirmed price_unconfirmed' });
    expect(pick([airportSim({ validDays: null })]).pick).toBe(-1);
    expect(packCost(option({ validDays: null }), { days: 14 }).covers).toBe(false);
  });
  // Review of 2026-12-08: that card read "Price unconfirmed" beside "About EUR 4", the price of one day as the cost of ten.
  it('carries no cost: a row whose price is called unconfirmed never prints one', () => {
    const holafly = option({ name: 'Holafly', dataGb: null, unlimited: true, validDays: null, price: { amount: 3.9, currency: 'USD' } });
    expect(rowOf(pick([holafly, airalo()]), 'Holafly')).toMatchObject({ why: 'price_unconfirmed', cost: null, costHome: null, covers: { days: null, of: 14 } });
    expect(packCost(holafly, { days: 14 })).toEqual({ packs: 1, cost: null, covers: false });
    // The same for a price with no amount of data beside it, and for an option the pages did not confirm.
    expect(pick([option({ dataGb: null })]).rows[0]).toMatchObject({ why: 'price_unconfirmed', cost: null, costHome: null });
    expect(pick([option({ known: false })]).rows[0]).toMatchObject({ why: 'price_unconfirmed', cost: null, costHome: null });
    for (const row of pick([gomo({ known: false, included: false }), holafly, option({ dataGb: null }), airalo(), airportSim()]).rows) {
      if (row.why === 'price_unconfirmed') expect(row.cost).toBeNull();
    }
  });
  it('does not touch a daily fee or an allowance in the plan, which need no validity', () => {
    expect(pick([pocketWifi()], { travellers: 3 }).rows[0]).toMatchObject({ tag: 'pick' });
    expect(pick([gomo({ validDays: null })]).rows[0]).toMatchObject({ tag: 'pick', why: 'in_plan' });
  });
});

// From the live run of 2026-12-08. A GOMO customer who named no plan, 14 days in Japan for two: the
// carrier's pages show roaming data for Japan in nine of its ten plans, the home option had no figure,
// and a paid eSIM was the green pick.
describe('rankOptions: a home plan that may already hold the data', () => {
  const unknown = (over = {}) => gomo({ plan: '', known: false, included: false, dataGb: null, validDays: null, networks: [], number: 'unknown', setup: [], catches: ['in_some_plans'], ...over });
  const nomad = airalo({ name: 'Nomad', plan: '20 GB For 30 DAYS', price: { amount: 27.2, currency: 'SGD' } });
  const dear = airalo({ plan: '15 days Unlimited GB', price: { amount: 49.5, currency: 'SGD' }, dataGb: null, unlimited: true, validDays: 15 });
  it('names no pick over it: the plan is to be checked first, and the eSIM is what to buy if the plan lacks it', () => {
    const result = rankOptions(japan([nomad, dear, unknown()]), { days: 14, travellers: 2, toHome: toSgd });
    expect(result.pick).toBe(-1);
    expect(result.rows.map((row) => [row.option.name, row.tag, row.why])).toEqual([
      ['GOMO', 'check_plan', 'may_be_in_plan'], ['Nomad', 'fallback', 'cheapest_cover'], ['Airalo', 'runner_up', 'costs_more'],
    ]);
    expect(result.rows[1]).toMatchObject({ packs: 1, cost: 27.2, costHome: 27.2 });
  });
  it('without that sign from the carrier pages the eSIM is the pick, as before', () => {
    const result = rankOptions(japan([nomad, unknown({ catches: [] })]), { days: 14, travellers: 2, toHome: toSgd });
    expect(tagsByName(result)).toEqual({ Nomad: 'pick cheapest_cover', GOMO: 'check_app price_unconfirmed' });
  });
  it('a paid pack of that carrier that wins by the rules is still the pick', () => {
    // gomo.sg terms, 2026-12-08: Asia Unlimited, 15 days, $25. Here with a full speed cap that covers; with no cap known it does not win (see below).
    const pack = unknown({ plan: 'Asia Unlimited', known: true, price: { amount: 25, currency: 'SGD' }, unlimited: true, fullSpeedGb: 15, validDays: 15 });
    const result = rankOptions(japan([nomad, pack]), { days: 14, travellers: 2, toHome: toSgd });
    expect(tagsByName(result)).toEqual({ GOMO: 'pick keeps_number', Nomad: 'runner_up close_second' });
  });
  it('a paid pack of that carrier that loses to an eSIM is not passed over in silence either', () => {
    const pack = unknown({ plan: 'Asia Unlimited', known: true, price: { amount: 60, currency: 'SGD' }, unlimited: true, validDays: 15 });
    const result = rankOptions(japan([nomad, pack]), { days: 14, travellers: 2, toHome: toSgd });
    expect(result.pick).toBe(-1);
    expect(result.rows.map((row) => [row.option.name, row.tag, row.why])).toEqual([['GOMO', 'check_plan', 'may_be_in_plan'], ['Nomad', 'fallback', 'cheapest_cover']]);
    expect(result.rows[0]).toMatchObject({ cost: 60 });
  });
  it('leads the rows when nothing else can be used, and an allowance that is confirmed needs no such check', () => {
    const alone = rankOptions(japan([unknown(), option({ known: false, price: null })]), { days: 14, toHome: toSgd });
    expect(alone.pick).toBe(-1);
    expect(alone.rows.map((row) => row.tag)).toEqual(['check_plan', 'unconfirmed']);
    expect(rankOptions(japan([gomo({ catches: ['plan_vintage', 'in_some_plans'] }), nomad]), { days: 14, toHome: toSgd }).rows[0]).toMatchObject({ tag: 'pick', why: 'in_plan' });
  });
  it('every tag and reason is one the page has words for', () => {
    for (const row of rankOptions(japan([nomad, dear, unknown()]), { days: 14, travellers: 2, toHome: toSgd }).rows) {
      expect(TAGS).toContain(row.tag);
      expect([...PICK_WHYS, ...OTHER_WHYS]).toContain(row.why);
    }
  });
});

// therighttour.com, 2026-12-08: a visitor SIM at US$22.59 for 8 days was costed as three SIMs for a
// trip of 21 days ("about US$67.77 in 3 packs"), a price no page prints.
describe('rankOptions: a visitor SIM that ends before the trip', () => {
  const eightDays = airportSim({ name: 'Vision', price: { amount: 22.59, currency: 'USD' }, dataGb: null, unlimited: true, validDays: 8 });
  it('is not bought three times over: it is not advised, for its validity', () => {
    const result = rankOptions(japan([airalo(), eightDays]), { days: 21, travellers: 4, toHome: toGbp });
    expect(tagsByName(result)).toEqual({ Airalo: 'pick cheapest_cover', Vision: 'not_advised shorter_validity' });
    expect(packCost(eightDays, { days: 21 }).covers).toBe(false);
  });
  // Review of 2026-12-08: the card still read "About US$75, 3 packs" beside "Shorter validity" and "8 of 21".
  it('is costed as the one SIM it is, with the data and the days of that one', () => {
    const result = rankOptions(japan([airalo(), eightDays, airportSim({ name: 'Sakura', price: { amount: 25.09, currency: 'USD' }, dataGb: 3, validDays: 8 })]), { days: 21, travellers: 4, toHome: toGbp });
    expect(rowOf(result, 'Vision')).toMatchObject({ packs: 1, cost: 22.59, costHome: 17.85, covers: { days: 8, of: 21 }, tag: 'not_advised', why: 'shorter_validity' });
    expect(rowOf(result, 'Sakura')).toMatchObject({ packs: 1, cost: 25.09, data: { gb: 3, need: 18 }, why: 'shorter_validity' });
    expect(packCost(eightDays, { days: 21 })).toEqual({ packs: 1, cost: 22.59, covers: false });
  });
  it('is fine for a trip it lasts, and a monthly SIM may still be topped up on a long stay', () => {
    expect(packCost(eightDays, { days: 8 })).toEqual({ packs: 1, cost: 22.59, covers: true });
    const monthly = airportSim({ dataGb: 50, validDays: 30 });
    expect(packCost(monthly, { days: 45 })).toMatchObject({ packs: 2, covers: true });
  });
});

// The same family of four: an eSIM is bought by each traveller, one pocket wifi serves them all. The
// rental at JPY 396 a day (about GBP 43 for the trip) was called "Costs more" than four eSIMs at about GBP 63.
describe('rankOptions: a group', () => {
  const nomad = airalo({ name: 'Nomad', price: { amount: 27.2, currency: 'SGD' } });
  const rates = { GBP: 1, SGD: 0.583, JPY: 0.0052 };
  const toHome = (amount, currency) => (currency in rates ? amount * rates[currency] : null);
  it('sets what the group pays against what the group pays when it says what costs more', () => {
    const cheap = rankOptions(japan([nomad, pocketWifi({ price: { amount: 396, currency: 'JPY' } })]), { days: 21, travellers: 4, toHome });
    expect(tagsByName(cheap)).toEqual({ Nomad: 'pick cheapest_cover', 'Pocket wifi': 'runner_up cap_unconfirmed' });
    const list = rankOptions(japan([nomad, pocketWifi({ price: { amount: 1980, currency: 'JPY' } })]), { days: 21, travellers: 4, toHome });
    expect(tagsByName(list)).toEqual({ Nomad: 'pick cheapest_cover', 'Pocket wifi': 'runner_up costs_more' });
  });
  it('still shows each cost as it is paid: the eSIM for one traveller, the rental for all', () => {
    const result = rankOptions(japan([nomad, pocketWifi({ price: { amount: 396, currency: 'JPY' } })]), { days: 21, travellers: 4, toHome });
    expect(rowOf(result, 'Nomad')).toMatchObject({ cost: 27.2, costHome: 15.86 });
    expect(rowOf(result, 'Pocket wifi')).toMatchObject({ cost: 8316, costHome: 43.24 });
  });
});

// The live check of 2026-12-08: GOMO "Asia Unlimited" (S$25, 15 days, cap not printed on the cited page; the
// carrier's FAQ gives 10 GB at full speed) was the pick over Nomad 20 GB at S$27.20, which covers the 12 GB.
describe('rankOptions: an unlimited pack whose full speed cap is not known', () => {
  const pack = (over = {}) => gomo({ plan: 'Asia Unlimited', included: false, price: { amount: 25, currency: 'SGD' }, dataGb: null, unlimited: true, fullSpeedGb: null, validDays: 15, catches: [], ...over });
  const nomad = (over = {}) => airalo({ name: 'Nomad', plan: '20 GB 30 Days', price: { amount: 27.2, currency: 'SGD' }, ...over });
  const run = (options) => rankOptions(japan(options), { days: 14, travellers: 2, toHome: toSgd });
  it('does not win over an eSIM whose data is known to cover the trip', () => {
    expect(tagsByName(run([pack(), nomad()]))).toEqual({ Nomad: 'pick cheapest_cover', GOMO: 'runner_up cap_unconfirmed' });
  });
  it('still wins when its cap is printed and covers', () => {
    expect(tagsByName(run([pack({ fullSpeedGb: 15 }), nomad()]))).toEqual({ GOMO: 'pick keeps_number', Nomad: 'runner_up close_second' });
  });
  it('is the pick when nothing else is surer', () => {
    expect(tagsByName(run([pack()]))).toEqual({ GOMO: 'pick keeps_number' });
    expect(tagsByName(run([pack(), nomad({ dataGb: null, unlimited: true })]))).toMatchObject({ GOMO: 'pick keeps_number' });
  });
  it('among eSIMs, one with known data is chosen before a cheaper one with an unknown cap', () => {
    const cheap = airalo({ plan: 'Unlimited 15 days', price: { amount: 10, currency: 'USD' }, dataGb: null, unlimited: true, validDays: 15 });
    expect(tagsByName(run([cheap, nomad()]))).toEqual({ Nomad: 'pick cheapest_cover', Airalo: 'runner_up cap_unconfirmed' });
  });
  it('leads with the home plan to check when the carrier shows data in some plans', () => {
    expect(tagsByName(run([pack({ catches: ['in_some_plans'] }), nomad()]))).toEqual({ GOMO: 'check_plan may_be_in_plan', Nomad: 'fallback cheapest_cover' });
  });
});
