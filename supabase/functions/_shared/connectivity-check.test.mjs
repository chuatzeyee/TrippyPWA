// The check of an answer against the real pages of the live run of 2026-12-08 (connectivity.live-kit.mjs):
// each case is something that run stored wrong or left out.
import { describe, it, expect } from 'vitest';
import { cleanCountry } from './connectivity-check.mjs';
import { rankOptions } from './connectivity-rank.mjs';
import {
  numbered, GOMO_PLANS, GOMO_FRONT, GOMO_TRAVEL, GOMO_ASIA_LIST, GOMO_BLOG_TH, GOMO_TERMS, GOMO_TERMS_ONE, NOMAD_JAPAN, AIRALO_JAPAN, CHEAPO_WIFI, SHANGHAI_SIMS, JAPAN_SIMS,
} from './connectivity.live-kit.mjs';

const VALUE = { flag: 'sg', country: 'Singapore', carrier: 'GOMO', plan: '5G+ Value', currency: 'SGD' };
const BLANK = { ...VALUE, plan: '' };
const JP = { code: 'jp', name: 'Japan' }, CN = { code: 'cn', name: 'China' }, TH = { code: 'th', name: 'Thailand' };

const pack = (over = {}) => ({ plan: '', priceAmount: null, priceCurrency: null, perDay: false, dataGb: null, unlimited: false, fullSpeedGb: null, dataPerDay: false, validDays: null, ...over });
const opt = (kind, name, src, packs, over = {}) => ({
  kind, name, included: false, packs, networks: [], number: 'unknown', hotspot: 'unknown', where: '', when: 'before', needs: [], setup: [], catches: [], src, ...over,
});
const clean = (options, pages, country = JP, trip = {}) => cleanCountry({ options, catches: [] }, { ...country, pages, home: VALUE, days: 14, travellers: 1, ...trip }).options;
const named = (options, name) => options.find((o) => o.name === name);

describe('a price cut for some buyers is not the price', () => {
  const pages = numbered(CHEAPO_WIFI);
  const ninja = opt('wifi', 'Ninja Wifi', 0, [pack({ plan: '4G Infinite Unlimited Plan', priceAmount: 396, priceCurrency: 'JPY', perDay: true, unlimited: true }),
    pack({ plan: '5G Unlimited Plan', priceAmount: 440, priceCurrency: 'JPY', perDay: true, unlimited: true })]);
  const box = opt('wifi', 'Telecom Square WiFiBOX', 0, [pack({ plan: '1GB plan', priceAmount: 660, priceCurrency: 'JPY', perDay: true, dataGb: 1, dataPerDay: true }),
    pack({ plan: 'Truly Unlimited offering', priceAmount: 1390, priceCurrency: 'JPY', perDay: true, unlimited: true })]);
  it('stores no price for the rate of the readers of a site, nor for the rate with the discount applied', () => {
    const [stored] = clean([ninja], pages, JP, { travellers: 4 });
    expect(stored).toMatchObject({ name: 'Ninja Wifi', price: null, known: false });
  });
  it('stores no price printed only after "From"', () => {
    const [stored] = clean([opt('wifi', 'Ninja Wifi', 0, [pack({ priceAmount: 1980, priceCurrency: 'JPY', perDay: true, unlimited: true })])], pages);
    expect(stored.price).toBeNull();
  });
  it('keeps the rate everyone pays, under the words of the name the page prints beside it', () => {
    const [stored] = clean([box], pages, JP, { days: 21, travellers: 4 });
    expect(stored).toMatchObject({ price: { amount: 1390, currency: 'JPY' }, perDay: true, unlimited: true, catches: ['daily_fee'] });
    expect(stored.name).toMatch(/WiFiBOX$/);
    // Far from the name of the company, only the word the page prints with the price is kept.
    const far = [{ ...CHEAPO_WIFI, n: 0, text: CHEAPO_WIFI.text.replace('Runner-up: Telecom Square WiFiBOX Pricing', `Runner-up: Telecom Square ${'The box is a small router you take from a locker. '.repeat(8)} With the WiFiBOX, pricing is simple.`) }];
    expect(clean([box], far, JP, { days: 21, travellers: 4 })[0]).toMatchObject({ name: 'WiFiBOX', price: { amount: 1390, currency: 'JPY' } });
  });
});

describe('the name of a shop must stand beside its price', () => {
  it('names the SIM by the words printed with the price, not by the shop of another hall', () => {
    const sim = opt('local', 'China Unicom Sim Card Shop Arrival Hall', 0, [pack({ plan: '20 GB data + 300 minutes for 30 days', priceAmount: 200, priceCurrency: 'RMB', dataGb: 20, validDays: 30 })],
      { where: 'Shanghai Airport', when: 'arrival', needs: ['unlocked_phone'] });
    const [stored] = clean([sim], numbered(SHANGHAI_SIMS), CN);
    expect(stored).toMatchObject({ name: 'China Unicom Sim Card Shop', price: { amount: 200, currency: 'CNY' }, dataGb: 20, validDays: 30 });
    // Words of the name found here and there are not a name: the longest row of them that the page prints near the price is.
    const hall = numbered({ ...SHANGHAI_SIMS, text: SHANGHAI_SIMS.text.replace('Make sure your phone is unlocked.', 'Walk through the hall. Make sure your phone is unlocked.') });
    expect(clean([sim], hall, CN)[0].name).toBe('China Unicom Sim Card Shop');
    expect(stored.needs).toContain('vpn');
    expect(stored.catches).toEqual(['firewall']);
  });
  it('drops the price of a listing that names another seller, and keeps the one whose seller stands with it', () => {
    const pages = numbered(JAPAN_SIMS);
    const vision = opt('local', 'Vision', 0, [pack({ plan: '5G Japan SIM 8 days', priceAmount: 22.59, priceCurrency: 'USD', unlimited: true, validDays: 8 })]);
    const sakura = opt('local', 'Sakura Mobile', 0, [pack({ plan: 'Unlimited 4G/5G SIM Card 8 days', priceAmount: 25.09, priceCurrency: 'USD', unlimited: true, validDays: 8 })]);
    expect(clean([vision], pages)[0]).toMatchObject({ name: 'Vision', price: null, known: false });
    expect(clean([sakura], pages)[0]).toMatchObject({ name: 'Sakura Mobile', price: { amount: 25.09, currency: 'USD' }, validDays: 8 });
  });
  it('does not advise a visitor SIM that ends before the trip does', () => {
    const sakura = opt('local', 'Sakura Mobile', 0, [pack({ plan: 'Unlimited 4G/5G SIM Card 8 days', priceAmount: 25.09, priceCurrency: 'USD', unlimited: true, validDays: 8 })]);
    const country = { code: 'jp', name: 'Japan', catches: [], sources: [], options: clean([sakura], numbered(JAPAN_SIMS), JP, { days: 21 }) };
    const ranked = rankOptions(country, { days: 21, travellers: 1, home: null, toHome: (amount) => amount });
    expect(ranked.rows[0]).toMatchObject({ tag: 'not_advised', why: 'shorter_validity' });
  });
});

describe('a sale price and the rules of an eSIM seller', () => {
  const nomad = opt('esim', 'Nomad', 0, [pack({ plan: '20 GB For 30 DAYS', priceAmount: 27.2, priceCurrency: 'SGD', dataGb: 20, validDays: 30 })],
    { number: 'kept', hotspot: 'yes', needs: ['esim_phone', 'app'], catches: ['auto_renew', 'install_before'] });
  const [stored] = clean([nomad], numbered(NOMAD_JAPAN));
  it('keeps the price charged now and says it is a sale price', () => {
    expect(stored.price).toEqual({ amount: 27.2, currency: 'SGD' });
    expect(stored.catches).toContain('sale_price');
  });
  it('says the eSIM must be started within the days the page prints', () => {
    expect(stored.catches).toContain('activate_by');
  });
  it('never says an eSIM keeps the home number, and keeps only what the page says', () => {
    expect(stored.number).not.toBe('kept');
    expect(stored.hotspot).toBe('yes');
    expect(stored.needs).toEqual(['esim_phone']);
    expect(stored.catches).not.toContain('auto_renew');
    expect(stored.catches).not.toContain('install_before');
  });
  it('does not make a setting of the seller a catch of the pack', () => {
    const airalo = opt('esim', 'Airalo', 0, [pack({ plan: '15 days Unlimited GB', priceAmount: 49.5, priceCurrency: 'SGD', unlimited: true, validDays: 15 })],
      { needs: ['esim_phone', 'app'], catches: ['auto_renew', 'install_before', 'throttled'] });
    const [kept] = clean([airalo], numbered(AIRALO_JAPAN));
    expect(kept).toMatchObject({ price: { amount: 49.5, currency: 'SGD' }, unlimited: true, fullSpeedGb: null, needs: ['esim_phone'], catches: [] });
  });
});

describe('the home plan, read by code', () => {
  const claim = (gb, over = {}) => opt('home', 'GOMO', 0, [pack({ plan: '5G+ Value', dataGb: gb, validDays: 30 })],
    { included: true, number: 'kept', where: 'GOMO app', needs: ['app'], setup: ['Log in to GOMO app', 'Buy travel add-on'], catches: ['auto_renew'], ...over });
  const check = opt('home', 'GOMO', 0, [], { where: 'GOMO app', number: 'kept', needs: ['app'], setup: ['Buy a roaming add-on in the app'], catches: ['throttled'] });

  it('China on 5G+ Value: the 28 GB of the Asia group, once the carrier own list says the group holds China', () => {
    const pages = numbered(GOMO_TRAVEL, GOMO_PLANS, GOMO_ASIA_LIST);
    const [home] = clean([check], pages, CN);
    expect(home).toMatchObject({ kind: 'home', known: true, included: true, dataGb: 28, validDays: 30, price: null, number: 'kept', setup: ['Turn on data roaming'] });
    expect(home.catches).toContain('plan_vintage');
    expect(home.needs).toEqual([]);
  });
  it('China with no word that the Asia group holds it: no allowance, and no pick over the plan', () => {
    const [home] = clean([claim(28)], numbered(GOMO_PLANS), CN);
    expect(home).toMatchObject({ known: false, included: false, dataGb: null });
    expect(home.catches).toEqual(['in_some_plans']);
  });
  it('the front page banner is word enough: "24 Asia destinations incl. China & Japan"', () => {
    const [home] = clean([check], numbered(GOMO_PLANS, GOMO_FRONT), JP);
    expect(home).toMatchObject({ known: true, included: true, dataGb: 28 });
  });
  it('Thailand on 5G+ Value: the 400 GB the plan card prints for its row of countries, data only', () => {
    const [home] = clean([claim(28)], numbered(GOMO_TRAVEL, GOMO_PLANS, GOMO_BLOG_TH), TH);
    expect(home).toMatchObject({ known: true, included: true, dataGb: 400, validDays: 30, number: 'kept' });
    expect(home.catches).toEqual(expect.arrayContaining(['plan_vintage', 'data_only']));
    expect(home.setup).toEqual(['Turn on data roaming']);
  });
  it('a blank plan: nothing is believed, the card says some plans hold data, and the first row is to check the plan', () => {
    const pages = numbered(GOMO_TRAVEL, GOMO_PLANS, GOMO_ASIA_LIST, NOMAD_JAPAN);
    const nomad = opt('esim', 'Nomad', 3, [pack({ plan: '20 GB For 30 DAYS', priceAmount: 27.2, priceCurrency: 'SGD', dataGb: 20, validDays: 30 })]);
    const options = cleanCountry({ options: [check, nomad], catches: [] }, { ...JP, pages, home: BLANK, days: 14, travellers: 1 }).options;
    const home = named(options, 'GOMO');
    expect(home).toMatchObject({ known: false, included: false, dataGb: null, number: 'unknown', needs: [], setup: [], catches: ['in_some_plans'] });
    const ranked = rankOptions({ code: 'jp', name: 'Japan', catches: [], sources: [], options }, { days: 14, travellers: 1, home: BLANK, toHome: (amount) => amount });
    expect(ranked.pick).toBe(-1);
    expect(ranked.rows.map((row) => `${row.option.name} ${row.tag} ${row.why}`)).toEqual(['GOMO check_plan may_be_in_plan', 'Nomad fallback cheapest_cover']);
  });
  it('a home option the pages say nothing of carries no invented needs, steps or catches', () => {
    const [home] = clean([check], numbered(NOMAD_JAPAN), JP);
    expect(home).toMatchObject({ known: false, number: 'unknown', hotspot: 'unknown', needs: [], setup: [], catches: [] });
  });
});

describe('the add-ons of the terms page', () => {
  const asia = (plan, over) => opt('home', 'GOMO', 0, [pack({ plan, priceCurrency: 'SGD', validDays: 15, ...over })], { where: 'GOMO app' });
  it('reads a row of the table: Asia 4GB, 15 days, $15, when the carrier says Asia holds Japan', () => {
    const [home] = cleanCountry({ options: [asia('Asia 4GB', { priceAmount: 15, dataGb: 4 })], catches: [] },
      { ...JP, pages: numbered(GOMO_TERMS, GOMO_ASIA_LIST), home: BLANK, days: 14, travellers: 1 }).options;
    expect(home).toMatchObject({ known: true, included: false, price: { amount: 15, currency: 'SGD' }, dataGb: 4, validDays: 15 });
  });
  it('reads the unlimited row with its validity under the head of the column', () => {
    const [home] = cleanCountry({ options: [asia('Asia Unlimited', { priceAmount: 25, unlimited: true })], catches: [] },
      { ...JP, pages: numbered(GOMO_TERMS, GOMO_ASIA_LIST), home: BLANK, days: 14, travellers: 1 }).options;
    expect(home).toMatchObject({ known: true, price: { amount: 25, currency: 'SGD' }, unlimited: true, validDays: 15 });
  });
  it('keeps no price of a pack for Asia without the word that Asia holds the country', () => {
    const [home] = cleanCountry({ options: [asia('Asia 4GB', { priceAmount: 15, dataGb: 4 })], catches: [] },
      { ...JP, pages: numbered(GOMO_TERMS), home: BLANK, days: 14, travellers: 1 }).options;
    expect(home).toMatchObject({ known: false, price: null });
  });
});

describe('the figures of the next row are not the figures of this price', () => {
  // A price list is read row by row: the data and the days of a pack stand before its price, and what follows the
  // price is the next pack. "SGD 20.72 15.54 Plan Details 20 GB For 30 DAYS" does not sell 20 GB for 15.54.
  it('takes the data printed before the price, not the data of the row after it', () => {
    const wrong = opt('esim', 'Nomad', 0, [pack({ plan: '20 GB For 30 DAYS', priceAmount: 15.54, priceCurrency: 'SGD', dataGb: 20, validDays: 30 })]);
    const right = opt('esim', 'Nomad', 0, [pack({ plan: '10 GB For 30 DAYS', priceAmount: 15.54, priceCurrency: 'SGD', dataGb: 10, validDays: 30 })]);
    expect(clean([wrong], numbered(NOMAD_JAPAN))[0]).toMatchObject({ price: { amount: 15.54, currency: 'SGD' }, dataGb: null });
    expect(clean([right], numbered(NOMAD_JAPAN))[0]).toMatchObject({ price: { amount: 15.54, currency: 'SGD' }, dataGb: 10, validDays: 30 });
  });
  it('still reads what a listing prints after its price when nothing of the kind stands before it', () => {
    const sakura = opt('local', 'Sakura Mobile', 0, [pack({ plan: 'Unlimited 4G/5G SIM Card 8 days', priceAmount: 25.09, priceCurrency: 'USD', unlimited: true, validDays: 8 })]);
    expect(clean([sakura], numbered(JAPAN_SIMS))[0]).toMatchObject({ unlimited: true, validDays: 8 });
  });
});

describe('a pack of the carrier for one country', () => {
  // The live run of 2026-12-08 read the whole table for Japan: "RSD Plans Thailand 12GB, $15, 7 days" stood as a pack
  // for Japan, and only its price kept it from being the pick.
  const one = (plan, over, country) => cleanCountry({ options: [opt('home', 'GOMO', 0, [pack({ plan, priceCurrency: 'SGD', ...over })], { where: 'GOMO app' })], catches: [] },
    { ...country, pages: numbered(GOMO_TERMS_ONE, GOMO_ASIA_LIST), home: BLANK, days: 14, travellers: 1 }).options[0];
  it('is no pack for another country', () => {
    expect(one('RSD Plans Malaysia 4GB', { priceAmount: 6, dataGb: 4, validDays: 3 }, JP)).toMatchObject({ known: false, price: null });
    expect(one('RSD Plans Thailand 12GB', { priceAmount: 15, dataGb: 12, validDays: 7 }, JP)).toMatchObject({ known: false, price: null });
  });
  it('is the pack of the country it names', () => {
    expect(one('RSD Plans Thailand 12GB', { priceAmount: 15, dataGb: 12, validDays: 7 }, TH)).toMatchObject({ known: true, price: { amount: 15, currency: 'SGD' }, dataGb: 12, validDays: 7 });
  });
  it('is judged by the words before its price when its own name says no place', () => {
    // 12 GB for 7 days at $15 is printed for Thailand, Malaysia and Australia only. For Japan the one row that counts
    // is the Asia pack at the same price, and its data and days are not these: the price stands with no figure beside it.
    expect(one('12GB', { priceAmount: 15, dataGb: 12, validDays: 7 }, JP)).toMatchObject({ price: { amount: 15, currency: 'SGD' }, dataGb: null, validDays: null });
    expect(one('12GB', { priceAmount: 6, dataGb: 4, validDays: 3 }, JP)).toMatchObject({ dataGb: null, validDays: null });
    expect(one('12GB', { priceAmount: 15, dataGb: 12, validDays: 7 }, TH)).toMatchObject({ known: true, price: { amount: 15, currency: 'SGD' } });
    // The pack for the Asia group stands for Japan as before.
    expect(one('RMD Plans Asia Unlimited', { priceAmount: 25, unlimited: true, validDays: 15 }, JP)).toMatchObject({ known: true, price: { amount: 25, currency: 'SGD' }, validDays: 15 });
  });
});

describe('the catches of a country', () => {
  it('are set by rule and never taken from the answer', () => {
    const china = cleanCountry({ options: [], catches: ['registration_wait'] }, { ...CN, pages: numbered(SHANGHAI_SIMS) });
    const japan = cleanCountry({ options: [], catches: ['firewall'] }, { ...JP, pages: numbered(JAPAN_SIMS) });
    expect(china.catches).toEqual(['firewall']);
    expect(japan.catches).toEqual([]);
  });
});
