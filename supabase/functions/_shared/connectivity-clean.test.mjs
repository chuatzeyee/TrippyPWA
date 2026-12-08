// The check of a model's answer against the pages it cites (connectivity-check.mjs): the packs spread
// out, the quote check of every figure, the allowance of the monthly plan, and what is stored of it all.
// Moved out of connectivity-prompt.test.mjs, which had grown past 800 lines; the cases built on the
// pages of the live run are in connectivity-check.test.mjs.
import { describe, it, expect } from 'vitest';
import { flatAnswer, cleanCountry } from './connectivity-check.mjs';
import { cleanBlock, mergeBlock } from './connectivity.mjs';
import { rankOptions } from './connectivity-rank.mjs';

const EM = '\u2014', EN = '\u2013', DOT = '\u00b7', BULLET = '\u2022';
const BANNED = /[\u2012-\u2015\u00b7\u2022\u2192\u2026\u2027\u2219\u25cf\u25e6\u2023\u2043]/;
const HOME = { flag: 'sg', country: 'Singapore', carrier: 'GOMO', plan: '5G+ Value', currency: 'SGD' };

describe('flatAnswer', () => {
  const pack = (over = {}) => ({ plan: '15 days', priceAmount: 49.5, priceCurrency: 'SGD', dataGb: null, unlimited: true, validDays: 15, ...over });
  const airalo = { kind: 'esim', name: 'Airalo', included: false, networks: ['SoftBank'], src: 2, packs: [pack(), pack({ plan: '30 days', priceAmount: 78, validDays: 30 })] };

  it('spreads an option into one flat option for each pack, carrying its other facts', () => {
    const { options, catches } = flatAnswer({ options: [airalo], catches: ['throttled'] });
    expect(catches).toEqual(['throttled']);
    expect(options).toEqual([
      { known: true, kind: 'esim', name: 'Airalo', included: false, networks: ['SoftBank'], src: 2, ...pack() },
      { known: true, kind: 'esim', name: 'Airalo', included: false, networks: ['SoftBank'], src: 2, ...pack({ plan: '30 days', priceAmount: 78, validDays: 30 }) },
    ]);
  });
  it('lets a pack set its own figures only, and holds twelve packs', () => {
    const [flat] = flatAnswer({ options: [{ ...airalo, packs: [pack({ kind: 'home', name: 'GOMO', src: 0, included: true, extra: 1 })] }] }).options;
    expect(flat).toMatchObject({ kind: 'esim', name: 'Airalo', src: 2, included: false });
    expect(flat.extra).toBeUndefined();
    expect(flatAnswer({ options: [{ ...airalo, packs: Array.from({ length: 30 }, () => pack()) }] }).options).toHaveLength(12);
  });
  it('takes an option with no pack as not known, and leaves a flat option as it is', () => {
    expect(flatAnswer({ options: [{ ...airalo, packs: [] }] }).options).toEqual([{ kind: 'esim', name: 'Airalo', included: false, networks: ['SoftBank'], src: 2, known: false }]);
    expect(flatAnswer({ options: [{ ...airalo, packs: [null, 'x'] }] }).options[0].known).toBe(false);
    const flat = { kind: 'home', name: 'GOMO', known: false, included: false };
    expect(flatAnswer({ options: [flat] }).options).toEqual([flat]);
  });
  it('gives no options for an answer that is not one, and does not change its input', () => {
    for (const bad of [null, undefined, 'x', [], { options: 'none' }]) expect(flatAnswer(bad).options).toEqual([]);
    const before = JSON.stringify(airalo);
    flatAnswer({ options: [airalo] });
    expect(JSON.stringify(airalo)).toBe(before);
  });
});

describe('cleanCountry: the pack of each seller', () => {
  // The price lists of two seller pages as pageText read them on 2026-12-08.
  const rows = (list) => list.map(([words, price]) => `${words} ${price} Selects current package to proceed to checkout.`).join(' ');
  const AIRALO = `Japan eSIMs Choose your package ${rows([['3 days Unlimited GB', 'S$13.00'], ['5 days Unlimited GB', 'S$19.50'], ['7 days Unlimited GB', 'S$26.00'],
    ['10 days Unlimited GB', 'S$35.00'], ['15 days Unlimited GB', 'S$49.50'], ['30 days Unlimited GB', 'S$78.00']])}`;
  const NOMAD = 'Unlimited Data Plans Plan Details Unlimited For 3 DAYS SGD 14.25 Plan Details Unlimited For 7 DAYS SGD 32.38 Plan Details Unlimited For 15 DAYS SGD 53.11 '
    + 'Fixed Data Plans Plan Details 1 GB For 7 DAYS SGD 5.18 Plan Details 3 GB For 30 DAYS SGD 7.77 Plan Details 5 GB For 30 DAYS SGD 11.66 '
    + 'Plan Details 10 GB For 30 DAYS ON SALE SGD 20.72 15.54 Plan Details 20 GB For 30 DAYS ON SALE SGD 33.68 27.20 Plan Details 50 GB For 30 DAYS SGD 45.34';
  const HOLAFLY = 'eSIM prices for Japan Number of days Price 3 days $ 11.90 USD 7 days $ 27.50 USD 15 days $ 50.50 USD 30 days $ 73.90 USD Unlimited data';
  const pages = [
    { n: 0, key: 'esim', url: 'https://www.airalo.com/japan-esim', host: 'airalo.com', title: 'Japan eSIM', snippet: '', text: AIRALO },
    { n: 1, key: 'esim', url: 'https://www.getnomad.app/japan-eSIM', host: 'getnomad.app', title: 'Japan eSIM', snippet: '', text: NOMAD },
    { n: 2, key: 'esim', url: 'https://esim.holafly.com/esim-japan/', host: 'esim.holafly.com', title: 'Japan eSIM', snippet: '', text: HOLAFLY },
    { n: 3, key: 'esim', url: 'https://compare.example/japan-esim', host: 'compare.example', title: 'Japan eSIMs compared', snippet: '', text: 'Saily: 20 GB for 30 days at SGD 45.34.' },
  ];
  const unlimited = (days, price, money = 'SGD') => ({ plan: `Unlimited ${days} days`, priceAmount: price, priceCurrency: money, dataGb: null, unlimited: true, validDays: days });
  const fixed = (gb, days, price) => ({ plan: `${gb} GB`, priceAmount: price, priceCurrency: 'SGD', dataGb: gb, unlimited: false, validDays: days });
  const seller = (name, src, packs) => ({ kind: 'esim', name, included: false, packs, networks: [], number: 'none', hotspot: 'unknown', where: `${name} app`, when: 'before', src });
  const airalo = seller('Airalo', 0, [unlimited(3, 13), unlimited(5, 19.5), unlimited(7, 26), unlimited(10, 35), unlimited(15, 49.5), unlimited(30, 78)]);
  const nomad = seller('Nomad', 1, [unlimited(3, 14.25), unlimited(7, 32.38), unlimited(15, 53.11), fixed(1, 7, 5.18), fixed(3, 30, 7.77), fixed(5, 30, 11.66), fixed(10, 30, 15.54), fixed(20, 30, 27.2), fixed(50, 30, 45.34)]);
  const holafly = seller('Holafly', 2, [unlimited(3, 11.9, 'USD'), unlimited(7, 27.5, 'USD'), unlimited(15, 50.5, 'USD'), unlimited(30, 73.9, 'USD')]);
  const stored = (options, trip) => cleanCountry({ options, catches: [] }, { code: 'jp', name: 'Japan', pages, ...trip }).options.map((o) => [o.name, o.plan, o.price?.amount ?? null]);

  it('stores for each seller the pack that serves the trip for least, the cheaper seller first', () => {
    // 14 days need 12 GB: one 20 GB pack at 27.20 beats two 10 GB packs at 31.08 and the unlimited 15 days at 53.11.
    expect(stored([airalo, nomad], { days: 14, travellers: 2 })).toEqual([['Nomad', '20 GB', 27.2], ['Airalo', 'Unlimited 15 days', 49.5]]);
  });
  it('chooses again for a trip of another length', () => {
    expect(stored([airalo, nomad], { days: 3 })).toEqual([['Nomad', '3 GB', 7.77], ['Airalo', 'Unlimited 3 days', 13]]);
    expect(stored([airalo, nomad], { days: 30 })).toEqual([['Nomad', '50 GB', 45.34], ['Airalo', 'Unlimited 30 days', 78]]);
    // Two packs of 10 days cost 70, two of 7 days and one of 5 would be three packs at 71.50: the 30 day pack at 78 loses to 70.
    expect(stored([airalo], { days: 20 })).toEqual([['Airalo', 'Unlimited 10 days', 35]]);
  });
  it('keeps two sellers, the two that serve the trip for least when their prices are in one money', () => {
    const dear = seller('Saily', 3, [fixed(20, 30, 45.34)]);
    expect(stored([airalo, dear, nomad], { days: 14 }).map(([name]) => name)).toEqual(['Nomad', 'Saily']);
  });
  it('with prices in two moneys leaves out the seller that another beats in its own money', () => {
    // No rates here: US dollars cannot be set against Singapore dollars, but Airalo at 49.50 is dearer than Nomad at 27.20.
    expect(stored([holafly, airalo, nomad], { days: 14 })).toEqual([['Holafly', 'Unlimited 15 days', 50.5], ['Nomad', '20 GB', 27.2]]);
    expect(stored([airalo, holafly, nomad], { days: 14 }).map(([name]) => name)).toEqual(['Holafly', 'Nomad']);
    // Three moneys, or one seller in each of two: nothing to compare, the order of the answer stands.
    expect(stored([holafly, airalo], { days: 14 }).map(([name]) => name)).toEqual(['Holafly', 'Airalo']);
  });
  it('never counts a pack whose price or data the cited page does not print', () => {
    const wrong = seller('Nomad', 1, [fixed(20, 30, 9.99), fixed(12, 30, 5.18), fixed(10, 30, 15.54), unlimited(15, 53.11)]);
    expect(stored([wrong], { days: 14 })).toEqual([['Nomad', '10 GB', 15.54]]);
  });
  it('keeps the first pack with a price when none serves the trip, and stores no seller that has no pack', () => {
    expect(stored([airalo], { days: 200 })).toEqual([['Airalo', 'Unlimited 3 days', 13]]);
    // A seller with no pack holds no figure: its card would say nothing but its name.
    expect(cleanCountry({ options: [seller('Airalo', 0, [])], catches: [] }, { code: 'jp', name: 'Japan', pages, days: 14 }).options).toEqual([]);
  });
  it('without the length of the trip takes the cheapest pack', () => {
    expect(stored([nomad])).toEqual([['Nomad', '1 GB', 5.18]]);
  });
  it('reads the allowance of the monthly plan from the packs of the home option', () => {
    const page = [{ n: 0, key: 'home', url: 'https://www.gomo.sg/', host: 'gomo.sg', title: 'GOMO', snippet: '',
      // The carrier itself says that its Asia group holds Japan; without that word the 28 GB would not be believed.
      text: 'Roam UNLIMITED across 24 Asia destinations incl. China & Japan for your festive travels! GOMO 8 Deal $8.00/mth $19.99/mth thereafter 5G+ Value 400GB SG + 400GB MY ID TH TW AU 28GB Asia ( 24 destinations ) 10GB Worldwide. Cycle of 30 days.' }];
    const home = { kind: 'home', name: 'GOMO', included: true, src: 0, number: 'kept', packs: [{ plan: '5G+ Value', priceAmount: null, priceCurrency: null, dataGb: 28, unlimited: false, validDays: 30 }] };
    const [option] = cleanCountry({ options: [home], catches: [] }, { code: 'jp', name: 'Japan', pages: page, home: HOME, days: 14 }).options;
    expect(option).toMatchObject({ kind: 'home', name: 'GOMO', plan: '5G+ Value', known: true, included: true, price: null, dataGb: 28, validDays: 30, catches: ['plan_vintage'] });
  });
});

describe('cleanCountry', () => {
  const pages = [
    { n: 0, key: 'home', url: 'https://www.gomo.sg/personal/mobile/travel', host: 'gomo.sg', title: 'Roam | GOMO', snippet: '28GB Asia roaming on 5G+ Value',
      text: 'GOMO 5G+ Value at S$19.99 a month has 28 GB of roaming data in Japan every 30 days. Turn on data roaming before you land.' },
    { n: 1, key: 'esim', url: 'https://cellulardata.ubigi.com/japan', host: 'cellulardata.ubigi.com', title: 'Ubigi Japan', snippet: '', text: 'Japan 10 GB for 30 days, US$17. Japan 3 GB, $8. Runs on 5G where there is cover. Data only, hotspot allowed. Install the eSIM before you travel (before flying). Your phone must be unlocked.' },
    { n: 2, key: 'esim', url: 'https://www.airalo.com/japan-esim?ref=abc&utm_source=x', host: 'airalo.com', title: 'Airalo Japan', snippet: '', text: 'Moshi Moshi 20 GB 30 days 26.00 USD. Day pass 500MB.' },
    { n: 3, key: 'local', url: 'https://www.japan-guide.com/e/e2223.html', host: 'japan-guide.com', title: 'SIM cards', snippet: 'Airport SIM cards cost around \uffe5\uff13,\uff10\uff10\uff10 for 15GB', text: '' },
  ];
  const flat = (over = {}) => ({
    kind: 'esim', name: 'Ubigi', plan: 'Japan 10 GB', known: true, included: false, priceAmount: 17, priceCurrency: 'USD', perDay: false,
    dataGb: 10, unlimited: false, validDays: 30, networks: ['Docomo'], number: 'none', hotspot: 'yes', where: 'Ubigi app', when: 'before',
    needs: ['esim_phone', 'unlocked_phone'], setup: ['Install before flying'], catches: ['install_before'], src: 1, ...over,
  });
  const gomo = (over = {}) => flat({
    kind: 'home', name: 'GOMO', plan: '5G+ Value allowance', included: true, priceAmount: undefined, priceCurrency: undefined, dataGb: 28,
    networks: ['Docomo', 'KDDI', 'SoftBank'], number: 'kept', hotspot: 'unknown', where: 'GOMO app', needs: [], setup: ['Data roaming on', 'APN sunsurf'], catches: [], src: 0, ...over,
  });
  const airalo = (over = {}) => flat({ name: 'Airalo', plan: 'Moshi Moshi 20 GB', priceAmount: 26, dataGb: 20, networks: ['SoftBank', 'KDDI'], src: 2, ...over });
  const airport = (over = {}) => flat({ kind: 'local', name: 'Airport SIM', plan: 'Visitor 15 GB', priceAmount: 3000, priceCurrency: 'JPY', dataGb: 15, validDays: 15,
    where: 'New Chitose counter', when: 'arrival', needs: ['unlocked_phone'], setup: [], catches: [], src: 3, ...over });
  const clean = (options, over = {}) => cleanCountry({ options, catches: [] }, { code: 'jp', name: 'Japan', pages, home: HOME, ...over });
  const one = (o) => clean([o]).options[0];
  // A page of the carrier that prints an add-on and no plan: with no allowance to read, the priced pack is what is stored.
  const addon = [{ ...pages[0], snippet: '', text: 'Roaming add-on pack for Japan: 4GB for S$15.00, valid 15 days. Works on 5G.' }];
  // A traveller whose plan is not known: no allowance is read, so a priced claim stands or falls by its own price.
  const noPlan = (o) => clean([o], { home: { ...HOME, plan: '' } }).options[0];
  const pack = (over = {}) => clean([gomo({ included: false, priceAmount: 15, priceCurrency: 'SGD', dataGb: 4, validDays: 15, ...over })], { pages: addon }).options[0];

  it('turns the answer into a stored country: nested price, cited sources, clean links', () => {
    const entry = clean([gomo(), flat(), airalo(), airport()]);
    expect(entry.code).toBe('jp');
    expect(entry.name).toBe('Japan');
    expect(entry.sources).toEqual([
      { url: 'https://www.gomo.sg/personal/mobile/travel', host: 'gomo.sg' }, { url: 'https://cellulardata.ubigi.com/japan', host: 'cellulardata.ubigi.com' },
      { url: 'https://www.airalo.com/japan-esim', host: 'airalo.com' }, { url: 'https://www.japan-guide.com/e/e2223.html', host: 'japan-guide.com' },
    ]);
    expect(entry.options[1]).toEqual({
      kind: 'esim', name: 'Ubigi', plan: 'Japan 10 GB', known: true, included: false, price: { amount: 17, currency: 'USD' }, perDay: false,
      dataGb: 10, unlimited: false, fullSpeedGb: null, dataPerDay: false, validDays: 30, networks: ['Docomo'], number: 'none', hotspot: 'yes', where: 'Ubigi app', when: 'before',
      needs: ['esim_phone', 'unlocked_phone'], setup: ['Install before flying'], catches: ['install_before'], src: 1,
    });
    expect(entry.options[0]).toMatchObject({ kind: 'home', name: 'GOMO', known: true, included: true, price: null, dataGb: 28, catches: ['plan_vintage'], src: 0 });
    expect(entry.options[3].price).toEqual({ amount: 3000, currency: 'JPY' });
  });
  it('the worked case: a Singapore GOMO user, 14 days in Japan, is told to roam on the home plan', () => {
    const entry = clean([gomo(), flat(), airalo(), airport()]);
    const stored = mergeBlock(null, [entry], { home: HOME, at: '2026-12-08' });
    expect(cleanBlock(stored)).toEqual(stored);
    const rates = { SGD: 1, USD: 1.34, JPY: 0.0087 };
    const result = rankOptions(stored.countries[0], { days: 14, travellers: 2, toHome: (amount, currency) => (currency in rates ? amount * rates[currency] : null) });
    expect(result.need).toBe(12);
    expect(result.rows[result.pick]).toMatchObject({ tag: 'pick', why: 'in_plan', cost: 0, costHome: 0, packs: 1, covers: { days: 14, of: 14 } });
    expect(result.rows[result.pick].option.name).toBe('GOMO');
    // The airport page prints a price and no validity, so that card cannot be costed for the trip.
    expect(result.rows.map((row) => [row.option.name, row.tag])).toEqual([['GOMO', 'pick'], ['Airalo', 'runner_up'], ['Ubigi', 'dearer'], ['Airport SIM', 'unconfirmed']]);
  });

  describe('quote check', () => {
    it('keeps a price the cited page prints, as 15, 15.00 or 3,000', () => {
      expect(one(flat()).price).toEqual({ amount: 17, currency: 'USD' });
      expect(one(airalo()).price).toEqual({ amount: 26, currency: 'USD' });
      expect(pack().price).toEqual({ amount: 15, currency: 'SGD' });
      expect(one(airport()).price).toEqual({ amount: 3000, currency: 'JPY' });
    });
    it('does not take what a plan costs a month as the price of roaming on the home plan', () => {
      // gomo.sg, 2026-12-08: asked about a GOMO user with no plan named, a model offered "12.12 Deal, unlimited, S$12"
      // as roaming in Japan. S$12 is the monthly price of a plan the traveller is not on, and it became the pick.
      expect(noPlan(gomo({ included: false, priceAmount: 19.99, priceCurrency: 'SGD' }))).toMatchObject({ price: null, known: false });
      const text = '12.12 Deal: Roam UNLIMITED across 24 Asia destinations incl. China & Japan. Only for $12/mth. 12.12 Deal $12.00/mth $30.99/mth thereafter 5G+ Asia Infinity. '
        + 'Unlimited roaming data at just $12.00. Roaming pack Japan 3GB for 30 days $5.00. Day pass S$3 per day. Data Boost $10.18 monthly, Talk $8 a month, Lite 25 SGD per month, Max $40/mo.';
      const page = [{ n: 0, key: 'home', url: 'https://www.gomo.sg/', host: 'gomo.sg', title: 'GOMO', snippet: '', text }];
      const on = (over) => cleanCountry({ options: [gomo({ included: false, src: 0, dataGb: undefined, validDays: 30, ...over })], catches: [] }, { code: 'jp', name: 'Japan', pages: page, home: HOME }).options[0];
      // The same amount printed once without "a month" is still the monthly price.
      expect(on({ priceAmount: 12, priceCurrency: 'SGD', unlimited: true })).toMatchObject({ price: null, known: false });
      // What that plan holds goes with its price: with no roaming price left, the card says to check the app and shows no data of a plan the traveller is not on.
      expect(on({ priceAmount: 12, priceCurrency: 'SGD', unlimited: true })).toMatchObject({ unlimited: false, dataGb: null, validDays: null });
      expect(on({ priceAmount: 30.99, priceCurrency: 'SGD', dataGb: 3 })).toMatchObject({ price: null, dataGb: null, validDays: null });
      for (const amount of [30.99, 10.18, 8, 25, 40]) expect(on({ priceAmount: amount, priceCurrency: 'SGD' }).price).toBeNull();
      expect(on({ priceAmount: 5, priceCurrency: 'SGD', dataGb: 3 })).toMatchObject({ price: { amount: 5, currency: 'SGD' }, known: true, dataGb: 3 });
      expect(on({ priceAmount: 3, priceCurrency: 'SGD', perDay: true }).price).toEqual({ amount: 3, currency: 'SGD' });
      // An eSIM or a SIM card may well be sold by the month.
      const esim = cleanCountry({ options: [flat({ src: 0, priceAmount: 18, priceCurrency: 'USD', dataGb: 20 })], catches: [] },
        { code: 'jp', name: 'Japan', pages: [{ ...pages[1], text: 'Japan 20 GB /month US$18 a month, renewed monthly.' }] }).options[0];
      expect(esim.price).toEqual({ amount: 18, currency: 'USD' });
    });
    it('stores a price printed in RMB as CNY, the code the page can convert', () => {
      // traveltomtom.net, 2026-12-08: "20 GB data + 300 minutes for 30 days = 200 RMB"; the answer said RMB and the card could not show home money.
      const shop = [{ n: 0, key: 'local', url: 'https://sim.example/shanghai', host: 'sim.example', title: 'SIM cards in Shanghai', snippet: '', text: 'China Unicom: 20 GB data + 300 minutes for 30 days = 200 RMB' }];
      const sim = cleanCountry({ options: [airport({ name: 'China Unicom', src: 0, priceAmount: 200, priceCurrency: 'RMB', dataGb: 20, validDays: 30 })], catches: [] }, { code: 'cn', name: 'China', pages: shop }).options[0];
      expect(sim).toMatchObject({ price: { amount: 200, currency: 'CNY' }, known: true, dataGb: 20, validDays: 30 });
    });
    it('does not take a price "from" some amount as the price of a pack', () => {
      // saily.com answered 403 on 2026-12-08 and stands in with its search snippet: "plans starting at just US$3.99".
      const on = (text, over = {}) => cleanCountry({ options: [flat({ name: 'Saily', src: 0, priceAmount: 3.99, dataGb: null, validDays: null, ...over })], catches: [] },
        { code: 'jp', name: 'Japan', pages: [{ n: 0, key: 'esim', url: 'https://saily.com/esim-japan/', host: 'saily.com', title: 'Japan eSIM', snippet: text, text: '' }] }).options[0];
      // With no price left and no other figure, the seller is not stored at all.
      expect(on('Stay connected in Japan with prepaid eSIM data plans starting at just US$3.99.')).toBeUndefined();
      expect(on('Japan eSIM, from US$ 3.99')).toBeUndefined();
      expect(on('Pocket WiFi from only \u00a5619 /day, as low as US$4.65 a day', { priceAmount: 4.65 })).toBeUndefined();
      // Beside a figure the page does print, the option stays and its price goes.
      expect(on('Japan eSIM, 7 days, from US$ 3.99', { validDays: 7 })).toMatchObject({ price: null, known: false, validDays: 7 });
      // The same amount printed for a pack somewhere on the page is that pack's price.
      expect(on('Japan eSIM from US$3.99. 1 GB for 7 days US$3.99', { dataGb: 1, validDays: 7 })).toMatchObject({ price: { amount: 3.99, currency: 'USD' }, known: true, dataGb: 1 });
    });
    it('drops a price the page does not print, and the option is then not known', () => {
      expect(one(flat({ priceAmount: 19 }))).toMatchObject({ price: null, known: false, dataGb: 10 });
      expect(one(flat({ priceAmount: 1 }))).toMatchObject({ price: null, known: false });
      expect(one(flat({ priceAmount: 7 }))).toMatchObject({ price: null });
      expect(one(airalo({ priceAmount: 2 }))).toMatchObject({ price: null });
      expect(noPlan(gomo({ included: false, priceAmount: 19, priceCurrency: 'SGD' }))).toMatchObject({ price: null, known: false });
    });
    it('reads a number in the page of the option, not in another page', () => {
      expect(one(flat({ priceAmount: 26 })).price).toBeNull();
      expect(one(airalo({ priceAmount: 17 })).price).toBeNull();
    });
    it('drops data the page does not print, and keeps the price', () => {
      expect(one(flat({ dataGb: 12 }))).toMatchObject({ dataGb: null, price: { amount: 17, currency: 'USD' }, known: true });
      // An allowance is never taken from the answer: the amount is the one the page prints for the plan, or none.
      expect(one(gomo({ dataGb: 36 }))).toMatchObject({ dataGb: 28, known: true, included: true });
      expect(noPlan(gomo({ dataGb: 36 }))).toMatchObject({ dataGb: null, known: false, included: false });
    });
    it('does not read 5G as five gigabytes, and reads megabytes as part of a gigabyte', () => {
      expect(one(flat({ dataGb: 5 })).dataGb).toBeNull();
      // 500 MB is half a gigabyte, beside its own price; printed after the price of another pack it is not that pack's data.
      const passes = [...pages.slice(0, 2), { ...pages[2], text: 'Moshi Moshi 20 GB 30 days 26.00 USD. Day pass 500MB 4.50 USD.' }, pages[3]];
      expect(clean([airalo({ dataGb: 0.5, priceAmount: 4.5 })], { pages: passes }).options[0].dataGb).toBe(0.5);
      expect(one(airalo({ dataGb: 0.5 })).dataGb).toBeNull();
      expect(pack()).toMatchObject({ dataGb: 4, validDays: 15 });
      expect(pack({ dataGb: 5 }).dataGb).toBeNull();
    });
    it('reads the title and the snippet too, and full width digits', () => {
      expect(one(airport())).toMatchObject({ price: { amount: 3000, currency: 'JPY' }, dataGb: 15, known: true });
      // That page says nothing of how long the card lasts.
      expect(one(airport()).validDays).toBeNull();
      expect(one(gomo({ dataGb: 28, src: 0 })).dataGb).toBe(28);
    });
    describe('units', () => {
      const page = (text) => [{ n: 0, key: 'esim', url: 'https://cellulardata.ubigi.com/japan', host: 'cellulardata.ubigi.com', title: '', snippet: '', text }];
      const on = (text, over) => cleanCountry({ options: [flat({ src: 0, ...over })], catches: [] }, { code: 'jp', name: 'Japan', pages: page(text), home: HOME }).options[0];
      // An option left with no price and no other figure is not stored: its price reads as none.
      const price = (text, priceAmount, priceCurrency) => on(text, { priceAmount, priceCurrency })?.price ?? null;
      it('keeps a price only in the currency the page prints beside it', () => {
        const both = 'Japan 10 GB for 30 days: \u00a53,300 (approx. US$22).';
        expect(price(both, 3300, 'JPY')).toEqual({ amount: 3300, currency: 'JPY' });
        expect(price(both, 22, 'USD')).toEqual({ amount: 22, currency: 'USD' });
        expect(price(both, 22, 'JPY')).toBeNull();
        expect(price(both, 3300, 'USD')).toBeNull();
        expect(on(both, { priceAmount: 22, priceCurrency: 'JPY' }).known).toBe(false);
      });
      it('does not read a count of days or of gigabytes as a price', () => {
        expect(price('10 GB for 30 days, see the app for the price', 30, 'USD')).toBeNull();
        expect(price('10 GB for 30 days, see the app for the price', 10, 'USD')).toBeNull();
      });
      it('reads the sign, the code or the word of a currency, before or after the number', () => {
        for (const text of ['S$15', 'S$ 15.00', 'SGD 15', '15 SGD', '15SGD', '$15']) expect(price(`10 GB 30 days ${text}`, 15, 'SGD')).toEqual({ amount: 15, currency: 'SGD' });
        for (const text of ['US$15', 'A$15', 'HK$15', '15 USD', '\u00a515', 'RM15']) expect(price(`10 GB 30 days ${text}`, 15, 'SGD')).toBeNull();
        for (const text of ['\u20ac15', '15 \u20ac', 'EUR 15', '15 euros']) expect(price(`10 GB 30 days ${text}`, 15, 'EUR')).toEqual({ amount: 15, currency: 'EUR' });
        for (const text of ['3,000\u5186', '3000 yen', 'JPY 3,000', '\uffe53,000']) expect(price(`10 GB 30 days ${text}`, 3000, 'JPY')).toEqual({ amount: 3000, currency: 'JPY' });
        expect(price('10 GB 30 days \u00a310', 10, 'GBP')).toEqual({ amount: 10, currency: 'GBP' });
        expect(price('10 GB 30 days RM 15', 15, 'MYR')).toEqual({ amount: 15, currency: 'MYR' });
        expect(price('10 GB 30 days CHF 20', 20, 'CHF')).toEqual({ amount: 20, currency: 'CHF' });
        expect(price('10 GB 30 days 20 francs', 20, 'CHF')).toBeNull();
        expect(price('10 GB 30 days $20', 20, 'us dollars')).toBeNull();
      });
      it('reads the price charged now when the page prints it after the price it replaced', () => {
        // getnomad.app/japan-esim, 2026-12-08: "20 GB For 30 DAYS ON SALE SGD 33.68 27.20".
        const sale = 'Plan Details 20 GB For 30 DAYS ON SALE SGD 33.68 27.20 Plan Details 50 GB For 30 DAYS SGD 45.34';
        expect(price(sale, 27.2, 'SGD')).toEqual({ amount: 27.2, currency: 'SGD' });
        expect(price(sale, 33.68, 'SGD')).toEqual({ amount: 33.68, currency: 'SGD' });
        expect(price(sale, 27.2, 'USD')).toBeNull();
        // A number with a unit of its own is not a second price, and neither is one further on.
        expect(price('Pack S$5 3 GB for 7 days', 3, 'SGD')).toBeNull();
        expect(price('Pack S$5 7 days', 7, 'SGD')).toBeNull();
        expect(price('Was SGD 33.68 now for 27.20', 27.2, 'SGD')).toBeNull();
      });
      it('reads a decimal comma, and a comma of thousands', () => {
        // gomoworld.com, 2026-12-08: "Holafly: \u20ac26,99 for Unlimited data/7 days".
        expect(price('Unlimited data 7 days \u20ac26,99', 26.99, 'EUR')).toEqual({ amount: 26.99, currency: 'EUR' });
        expect(price('Unlimited data 7 days \u20ac26,99', 2699, 'EUR')).toBeNull();
        expect(price('Unlimited data 7 days \u20ac1,299', 1299, 'EUR')).toEqual({ amount: 1299, currency: 'EUR' });
        expect(price('Unlimited data 7 days \u00a512,000', 12000, 'JPY')).toEqual({ amount: 12000, currency: 'JPY' });
      });
      it('keeps a validity and an amount of data only when they stand beside the price of the pack', () => {
        // esim.holafly.com/esim-china, 2026-12-08: "EUR 3.90" is the price of one day; a model gave it 3 days, and the page
        // does print "3 days" further down. Four such packs became the pick for 10 days in China, at a third of the true cost.
        const holafly = `eSIM for China \u20ac 3.90 EUR eSIM Details Coverage Unlimited data Fast and reliable internet. ${'More days, lower the price! '.repeat(8)}Plans of 3 days, 7 days or 15 days with 20 GB on request.`;
        const pack = on(holafly, { priceAmount: 3.9, priceCurrency: 'EUR', dataGb: undefined, unlimited: true, validDays: 3 });
        expect(pack).toMatchObject({ price: { amount: 3.9, currency: 'EUR' }, unlimited: true, validDays: null });
        expect(on(holafly, { priceAmount: 3.9, priceCurrency: 'EUR', dataGb: 20, validDays: 7 })).toMatchObject({ dataGb: null, validDays: null });
        // Before the price or after it, as a list and as a sentence print them.
        expect(on('15 days Unlimited GB S$49.50 Selects current package to proceed to checkout.', { priceAmount: 49.5, priceCurrency: 'SGD', dataGb: undefined, unlimited: true, validDays: 15 }))
          .toMatchObject({ unlimited: true, validDays: 15 });
        expect(on("The airport stores charge \u00a56,600 for 10 GB over 20 days.", { priceAmount: 6600, priceCurrency: 'JPY', dataGb: 10, validDays: 20 })).toMatchObject({ dataGb: 10, validDays: 20 });
        // A page that sells unlimited data only says so once, not in every row of its prices.
        const table = `Unlimited data in Japan with every plan. ${'Reviews and other words. '.repeat(10)}Number of days Price 10 days $ 36.50 USD 15 days $ 50.50 USD 30 days $ 73.90 USD`;
        expect(on(table, { priceAmount: 50.5, priceCurrency: 'USD', dataGb: undefined, unlimited: true, validDays: 15 })).toMatchObject({ unlimited: true, validDays: 15 });
        // Unlimited is not believed where the price stands beside an amount of data, or on a page that never says it.
        expect(on('Japan 10 GB for 30 days, US$17.', { dataGb: undefined, unlimited: true })).toMatchObject({ unlimited: false, dataGb: null });
        expect(on(`Japan plan for 30 days, US$17. ${'Works everywhere. '.repeat(10)}`, { dataGb: undefined, unlimited: true }).unlimited).toBe(false);
        // A pack with no price has nothing to stand beside: its figures are read from the page as before.
        expect(on('Japan 10 GB for 30 days, ask in the app.', { priceAmount: null, priceCurrency: null })).toMatchObject({ price: null, dataGb: 10, validDays: 30, known: false });
      });
      it('keeps data only when the page prints it as gigabytes or megabytes', () => {
        expect(on('Japan 10 GB for 30 days, US$17', {}).dataGb).toBe(10);
        expect(on('Japan plan for 30 days, US$17, pack $18.00', { dataGb: 18 }).dataGb).toBeNull();
        expect(on('Japan plan for 30 days, US$17', { dataGb: 30 }).dataGb).toBeNull();
        expect(on('Japan 10GB, 30 days, US$17', {}).dataGb).toBe(10);
        expect(on('Japan 10 gigabytes, 30 days, US$17', {}).dataGb).toBe(10);
        expect(on('Day pass 500 MB, US$17', { dataGb: 0.5 }).dataGb).toBe(0.5);
        expect(on('Day pass for 500 people, US$17', { dataGb: 0.5 }).dataGb).toBeNull();
      });
      it('drops a full speed cap and a validity the page does not print', () => {
        const text = 'Unlimited data for 15 days, US$34. Full speed for the first 3 GB each day.';
        expect(on(text, { unlimited: true, dataGb: undefined, fullSpeedGb: 3, dataPerDay: true, validDays: 15, priceAmount: 34 }))
          .toMatchObject({ unlimited: true, fullSpeedGb: 3, dataPerDay: true, validDays: 15, price: { amount: 34, currency: 'USD' } });
        expect(on(text, { unlimited: true, dataGb: undefined, fullSpeedGb: 50, validDays: 90, priceAmount: 34 })).toMatchObject({ fullSpeedGb: null, validDays: null });
        expect(on(text, { validDays: 34, priceAmount: 34 }).validDays).toBeNull();
      });
      it('reads a validity in days, weeks or months', () => {
        expect(on('10 GB, 2 weeks, US$17', { validDays: 14 }).validDays).toBe(14);
        expect(on('10 GB, 1 month, US$17', { validDays: 30 }).validDays).toBe(30);
        expect(on('10 GB a month, US$17', { validDays: 30 }).validDays).toBe(30);
        expect(on('10 GB, 3 months, US$17', { validDays: 90 }).validDays).toBe(90);
        expect(on('10 GB, 7-day pass, US$17', { validDays: 7 }).validDays).toBe(7);
        expect(on('10 GB, 30\u65e5, US$17', { validDays: 30 }).validDays).toBe(30);
        expect(on('10 GB, US$17', { validDays: 30 }).validDays).toBeNull();
      });
    });
    it('takes a price of nothing as no price', () => {
      expect(one(flat({ priceAmount: 0 }))).toMatchObject({ price: null, known: false });
      expect(one(flat({ priceAmount: undefined }))).toMatchObject({ price: null, known: false });
      expect(one(flat({ priceCurrency: undefined }))).toMatchObject({ price: null, known: false });
    });
  });

  it('drops an eSIM from a seller that is not on the list', () => {
    expect(clean([flat({ name: 'CheapSIM' }), airalo()]).options.map((o) => o.name)).toEqual(['Airalo']);
  });
  it('drops an eSIM that cites the own page of another seller', () => {
    expect(clean([flat({ name: 'Nomad', src: 2 }), airalo()]).options.map((o) => o.name)).toEqual(['Airalo']);
    expect(clean([airalo({ src: 1 }), flat()]).options.map((o) => o.name)).toEqual(['Ubigi']);
    // A page that is no seller's may speak of any of them, when it prints the seller's name with the price.
    expect(clean([flat({ name: 'Nomad', src: 3, priceAmount: 3000, priceCurrency: 'JPY', dataGb: 15 })]).options[0]).toMatchObject({ name: 'Nomad', price: null, known: false });
    const guide = [...pages.slice(0, 3), { ...pages[3], snippet: 'Nomad sells 15GB for \uffe5\uff13,\uff10\uff10\uff10' }];
    expect(clean([flat({ name: 'Nomad', src: 3, priceAmount: 3000, priceCurrency: 'JPY', dataGb: 15 })], { pages: guide }).options[0]).toMatchObject({ name: 'Nomad', price: { amount: 3000, currency: 'JPY' } });
  });

  describe('an allowance in the monthly plan', () => {
    // The plan cards of gomo.sg as pageText reads them (2026-12-08): each plan's name, then what it holds.
    const offers = ' Limited time offers 60% OFF 2 months for non-Singtel port-ins or 1 month for new sign-ups with promo code GOMO601M . Free 3 months with any device. Get exclusive GOMO Broadband from $25.49 with eligible mobile plans. Get ';
    // The banner of the front page is the carrier's word that its Asia group holds Japan.
    const cards = `Roam UNLIMITED across 24 Asia destinations incl. China & Japan for your festive travels! GOMO 8 Deal $8.80/mth $21.99/mth thereafter 5G+ Core 700GB SG + 700GB MY ID TH TW AU 36GB in Asia roaming ( 24 destinations ) 12GB in Worldwide roaming ( 210 destinations ) 1000 local mins${offers}`
      + `GOMO 8 Deal $8.00/mth $19.99/mth thereafter 5G+ Value 400GB SG + 400GB MY ID TH TW AU 28GB Asia ( 24 destinations ) 10GB Worldwide ( 210 destinations ) 800 local mins${offers}`
      + '12.12 Deal $12.00/mth $30.99/mth thereafter 5G+ Asia Infinity Unlimited* SG Unlimited* Asia ( 24 destinations ) 18GB Worldwide ( 210 destinations ). Entitlements follow a cycle of 30 days.';
    const page = [{ n: 0, key: 'home', url: 'https://www.gomo.sg/', host: 'gomo.sg', title: 'GOMO Singapore', snippet: '', text: cards }];
    const on = (over, home = HOME) => cleanCountry({ options: [gomo({ src: 0, ...over })], catches: [] }, { code: 'jp', name: 'Japan', pages: page, home }).options[0];

    it('is the amount the page prints right after the name of the plan, for the group that holds the country', () => {
      expect(on({ dataGb: 28 })).toMatchObject({ included: true, known: true, dataGb: 28, validDays: 30, catches: ['plan_vintage'] });
      expect(on({ plan: 'GOMO 8 Deal, 5G+ VALUE' })).toMatchObject({ included: true, dataGb: 28 });
    });
    it('is read by code, whatever amount the answer gave: the amount of another plan or another group is put right', () => {
      // 400 GB is for Singapore and five countries named by their codes; 36 GB and unlimited are other plans.
      for (const claim of [{ dataGb: 400 }, { dataGb: 36 }, { dataGb: 18 }, { dataGb: undefined, unlimited: true }]) {
        expect(on(claim)).toMatchObject({ included: true, known: true, dataGb: 28, unlimited: false });
      }
    });
    it('is not believed for a group of countries the carrier does not say holds the country', () => {
      const bare = [{ ...page[0], text: cards.replace(/^Roam UNLIMITED[^!]+! /, '') }];
      const home = cleanCountry({ options: [gomo({ src: 0 })], catches: [] }, { code: 'jp', name: 'Japan', pages: bare, home: HOME }).options[0];
      expect(home).toMatchObject({ included: false, known: false, dataGb: null, catches: ['in_some_plans'] });
    });
    it('reads unlimited after the name of the plan', () => {
      const infinity = { ...HOME, plan: '5G+ Asia Infinity' };
      expect(on({ plan: '5G+ Asia Infinity', dataGb: undefined, unlimited: true }, infinity)).toMatchObject({ included: true, known: true, unlimited: true });
      expect(on({ plan: '5G+ Asia Infinity', dataGb: 28 }, infinity)).toMatchObject({ included: true, known: true, unlimited: true, dataGb: null });
    });
    it('falls when the page does not name the plan, or no plan is known', () => {
      expect(on({ dataGb: 28 }, { ...HOME, plan: 'Flexi 20' })).toMatchObject({ included: false, known: false, dataGb: null });
      expect(on({ dataGb: 28 }, { ...HOME, plan: '' })).toMatchObject({ included: false, known: false, dataGb: null });
      expect(cleanCountry({ options: [gomo({ src: 0 })], catches: [] }, { code: 'jp', name: 'Japan', pages: page }).options[0]).toMatchObject({ included: false, known: false, dataGb: null });
    });
    it('falls when the cited page is not the carrier own: what others write of a plan goes stale', () => {
      // esim.holafly.com/roaming/gomo-japan-roaming, 2026-12-08: "5G+ VALUE, 16GB worldwide data"; gomo.sg says 28GB Asia, 10GB worldwide.
      const other = (url, host) => cleanCountry({ options: [gomo({ src: 0 })], catches: [] }, { code: 'jp', name: 'Japan', pages: [{ ...page[0], url, host }], home: HOME }).options[0];
      expect(other('https://esim.holafly.com/roaming/gomo-japan-roaming/', 'esim.holafly.com')).toMatchObject({ included: false, known: false, dataGb: null });
      expect(other('https://gomo.ie/plans', 'gomo.ie')).toMatchObject({ included: false, known: false, dataGb: null });
      expect(other('https://www.gomo.sg/personal/mobile/5g', 'gomo.sg')).toMatchObject({ included: true, known: true, dataGb: 28 });
      // With no carrier named there is no site to hold it against.
      expect(cleanCountry({ options: [gomo({ src: 0 })], catches: [] }, { code: 'jp', name: 'Japan', pages: page, home: { ...HOME, carrier: '' } }).options[0]).toMatchObject({ included: false, known: false });
    });
    it('is read from the carrier page that prints it after the name of the plan, and cites that page, when the answer cites another', () => {
      // gomo.sg, 2026-12-08: asked about Thailand, one answer cited the plans page (stored, in plan) and the next cited the
      // travel page, where the name of the plan is in a picture: the allowance fell and an eSIM became the pick.
      const travel = { n: 0, key: 'home', url: 'https://www.gomo.sg/personal/mobile/plans/travel', host: 'gomo.sg', title: 'GOMO Travel', snippet: '',
        text: 'GOMO 8 Deal $8.00/mth Get 400GB SG + 400GB MY ID TH TW AU 28GB Asia ( 24 destinations ) 10GB Worldwide' };
      const plans = { ...page[0], n: 1, url: 'https://www.gomo.sg/personal/mobile/5g' };
      const stale = { ...page[0], n: 2, url: 'https://esim.holafly.com/roaming/gomo-thailand-roaming/', host: 'esim.holafly.com', text: 'GOMO 5G+ Value 16GB worldwide data' };
      const read = (over, pages = [travel, plans, stale]) => cleanCountry({ options: [gomo({ src: 0, ...over })], catches: [] }, { code: 'th', name: 'Thailand', pages, home: HOME });
      const entry = read({ dataGb: 400 });
      expect(entry.options[0]).toMatchObject({ included: true, known: true, dataGb: 400, validDays: 30 });
      expect(entry.sources[entry.options[0].src].url).toBe('https://www.gomo.sg/personal/mobile/5g');
      // Never the amount of another site or of another plan: the carrier's page is what is stored.
      expect(read({ dataGb: 16 }).options[0]).toMatchObject({ included: true, known: true, dataGb: 400 });
      expect(read({ dataGb: 36 }).options[0]).toMatchObject({ included: true, known: true, dataGb: 400 });
      expect(read({ dataGb: 400 }, [travel, stale]).options[0]).toMatchObject({ included: false, known: false, dataGb: null });
    });
    it('leaves a roaming pack with a price as it is, for a traveller whose plan is not known', () => {
      // Not in the plan, so the name of the plan is not looked for; its data must still stand beside its price.
      const blank = { ...HOME, plan: '' };
      const priced = [{ ...page[0], text: `${cards} Asia roaming pack $15.00 for 7 days.` }];
      const asia = gomo({ src: 0, plan: 'Asia roaming pack', included: false, priceAmount: 15, priceCurrency: 'SGD', dataGb: 36, validDays: 7 });
      const pack = cleanCountry({ options: [asia], catches: [] }, { code: 'jp', name: 'Japan', pages: priced, home: blank }).options[0];
      expect(pack).toMatchObject({ included: false, known: true, price: { amount: 15, currency: 'SGD' }, dataGb: null, validDays: 7 });
      // A pack for Asia is no pack for Japan until the carrier says Asia holds Japan.
      const bare = [{ ...page[0], text: `${cards.replace(/^Roam UNLIMITED[^!]+! /, '')} Asia roaming pack $15.00 for 7 days.` }];
      expect(cleanCountry({ options: [asia], catches: [] }, { code: 'jp', name: 'Japan', pages: bare, home: blank }).options[0]).toMatchObject({ price: null, known: false });
      // "Broadband from $25.49" on the same page is where prices begin, not the price of a pack.
      expect(on({ plan: 'Broadband add on', included: false, priceAmount: 25.49, priceCurrency: 'SGD', dataGb: 36 }, blank)).toMatchObject({ price: null, known: false });
      // With the allowance of the traveller's plan read, that is the one home option stored.
      expect(cleanCountry({ options: [asia], catches: [] }, { code: 'jp', name: 'Japan', pages: priced, home: HOME }).options[0]).toMatchObject({ included: true, dataGb: 28, price: null });
    });
  });
  it('drops an option whose src is not a supplied page, and keeps the home option as not known', () => {
    const entry = clean([gomo({ src: 12 }), flat({ src: 4 }), airalo({ src: -1 }), airport({ src: '3' }), flat({ name: 'Nomad', src: undefined })], { home: { ...HOME, plan: '' } });
    expect(entry.options).toHaveLength(1);
    expect(entry.options[0]).toMatchObject({ kind: 'home', known: false, src: null, dataGb: null });
    expect(entry.sources).toEqual([]);
  });
  it('treats a page that is not https as not supplied', () => {
    const entry = cleanCountry({ options: [flat({ src: 0 })] }, { code: 'jp', name: 'Japan', pages: [{ ...pages[1], url: 'http://ubigi.example/japan' }] });
    expect(entry.options).toEqual([]);
  });
  it('keeps only the pages that are cited, and stores nothing of their text', () => {
    const entry = clean([gomo(), airalo()]);
    expect(entry.sources.map((source) => source.host)).toEqual(['gomo.sg', 'airalo.com']);
    expect(entry.options.map((o) => o.src)).toEqual([0, 1]);
    expect(Object.keys(entry.sources[0])).toEqual(['url', 'host']);
    expect(JSON.stringify(entry)).not.toMatch(/Moshi Moshi 20 GB 30 days|Asia roaming data|snippet|title|text/);
  });
  it('strips the banned glyphs and markdown from every string', () => {
    // The steps and the place stand only when the page prints their words.
    const counter = [...pages.slice(0, 3), { ...pages[3], text: 'Buy it at the counter. Show your passport, then pay.' }];
    const entry = clean([airport({ name: `Airport ${EM} SIM`, plan: `**Visitor** ${DOT} 15 GB`, where: `${BULLET} Counter`, networks: [`Docomo ${EN} LTE`], setup: ['`Show passport`', '- Pay'] })], { pages: counter });
    expect(JSON.stringify(entry)).not.toMatch(BANNED);
    expect(JSON.stringify(entry)).not.toMatch(/[*`]/);
    expect(entry.options[0]).toMatchObject({ name: 'Airport, SIM', plan: 'Visitor, 15 GB', where: 'Counter', setup: ['Show passport', 'Pay'] });
  });
  it('holds the limits: one home, two eSIMs, one local, one wifi, clipped strings, known values', () => {
    // A rental whose rate the page prints: an option with no figure left would not be stored at all.
    const rental = { n: 4, key: 'wifi', url: 'https://www.japan-wifi.example/rent', host: 'japan-wifi.example', title: 'Rent a router', snippet: '', text: 'Pocket wifi rental with unlimited data, \u00a53,000 a day.' };
    const wifi = flat({ kind: 'wifi', name: 'Pocket wifi', priceAmount: 3000, priceCurrency: 'JPY', perDay: true, dataGb: undefined, unlimited: true, src: 4 });
    const entry = clean([gomo(), gomo({ name: 'Singtel' }), flat(), airalo(), flat({ name: 'Holafly' }), airport({ name: 'n'.repeat(90) }), airport(), wifi, wifi], { pages: [...pages, rental] });
    expect(entry.options.map((o) => o.kind)).toEqual(['home', 'esim', 'esim', 'local', 'wifi']);
    expect(entry.options[3].name).toHaveLength(40);
    // What the page does not print is not stored: no passport, no throttling; the page says "data only".
    const odd = one(flat({ number: 'both', hotspot: true, when: 'never', needs: ['passport', 'luck'], catches: ['throttled', 'x'], validDays: 900, setup: ['a', 'b', 'c', 'd'] }));
    expect(odd).toMatchObject({ number: 'none', hotspot: 'unknown', when: 'either', needs: ['esim_phone'], catches: [], validDays: null, setup: ['a', 'b', 'c'] });
  });
  it('keeps the listed country catches, and takes the country from the caller, never from the answer', () => {
    const entry = cleanCountry({ code: 'us', name: 'Mars', options: [], catches: ['firewall', 'weather'] }, { code: 'CN', name: 'China', pages });
    expect(entry).toEqual({ code: 'cn', name: 'China', catches: ['firewall'], sources: [], options: [] });
  });
  it('gives a country with no options for an answer that is not one, and null without a country code', () => {
    for (const bad of [null, undefined, 'text', [], { options: 'none' }, { options: [null, 5, 'x'] }]) {
      expect(cleanCountry(bad, { code: 'jp', name: 'Japan', pages })).toEqual({ code: 'jp', name: 'Japan', catches: [], sources: [], options: [] });
    }
    expect(cleanCountry({ options: [flat()] }, { code: 'jp', name: 'Japan' }).options).toEqual([]);
    expect(cleanCountry({ options: [flat()] }, { code: 'japan', name: 'Japan', pages })).toBeNull();
    expect(cleanCountry({ options: [flat()] })).toBeNull();
  });
  it('does not change the answer or the pages', () => {
    const raw = { options: [gomo(), flat({ priceAmount: 19 })], catches: [] };
    const before = JSON.stringify([raw, pages]);
    cleanCountry(raw, { code: 'jp', name: 'Japan', pages });
    expect(JSON.stringify([raw, pages])).toBe(before);
  });
});
