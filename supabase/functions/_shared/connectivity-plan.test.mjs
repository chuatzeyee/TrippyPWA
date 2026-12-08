// What a carrier's own pages say of a monthly plan abroad, read by code: which pages are the carrier's,
// the lists of destinations they link to, the allowance printed after a plan's name and whether the
// group it is for holds the country. Built on pages of the live run of 2026-12-08 (connectivity.live-kit.mjs).
import { describe, it, expect } from 'vitest';
import { isCarrierSite, planAllowance, plansCover, regionHolds, regionOf, roamingLists, countriesIn, lastPlaceIn } from './connectivity-plan.mjs';
import { GOMO_ASIA_LIST, GOMO_BLOG_TH, GOMO_CARD_HTML, GOMO_FRONT, GOMO_PLANS, GOMO_TERMS, GOMO_TRAVEL, numbered } from './connectivity.live-kit.mjs';

const HOME = { flag: 'sg', country: 'Singapore', carrier: 'GOMO', plan: '5G+ Value', currency: 'SGD' };
const CHINA = { code: 'cn', name: 'China' }, JAPAN = { code: 'jp', name: 'Japan' }, THAILAND = { code: 'th', name: 'Thailand' };
const ALL = numbered(GOMO_TRAVEL, GOMO_PLANS, GOMO_FRONT, GOMO_ASIA_LIST);

describe('roamingLists', () => {
  const from = 'https://www.gomo.sg/personal/mobile/5g';
  it('finds the lists of roaming destinations a plan card links to, each once, without tracking marks', () => {
    expect(roamingLists(GOMO_CARD_HTML, from)).toEqual([
      'https://www.gomo.sg/personal/mobile/asia-roaming-destinations', 'https://www.gomo.sg/personal/mobile/worldwide-roaming-destinations',
    ]);
  });
  it('leaves out a list of another site, a list that is not about roaming, and a page that is no list', () => {
    const found = roamingLists(GOMO_CARD_HTML, from, 10);
    expect(found).toHaveLength(2);
    expect(found.join(' ')).not.toMatch(/idd|evil|blog/);
  });
  it('reads a link by its words, and one written from the root of the site', () => {
    expect(roamingLists('<a class="x" href="/coverage/zone-2">Roaming in 40 countries</a>', 'https://www.carrier.example/plans')).toEqual(['https://www.carrier.example/coverage/zone-2']);
  });
  it('holds to the count asked, two unless told', () => {
    const many = [1, 2, 3, 4].map((n) => `<a href="/roaming-destinations-${n}">list</a>`).join('');
    expect(roamingLists(many, from)).toHaveLength(2);
    expect(roamingLists(many, from, 3)).toHaveLength(3);
  });
  it('gives none for a page with no such link, a page that is not text, or an address that is not one', () => {
    expect(roamingLists('<p>28GB Asia (24 destinations)</p>', from)).toEqual([]);
    expect(roamingLists(null, from)).toEqual([]);
    expect(roamingLists(GOMO_CARD_HTML, 'not a url')).toEqual([]);
  });
});

describe('isCarrierSite', () => {
  it('knows the carrier own site in the home country, and not a namesake abroad or a site that writes about it', () => {
    expect(isCarrierSite('https://www.gomo.sg/personal/mobile/5g', 'GOMO', 'sg')).toBe(true);
    expect(isCarrierSite('https://gomo.ie/plans', 'GOMO', 'sg')).toBe(false);
    expect(isCarrierSite('https://esim.holafly.com/roaming/gomo-china-roaming/', 'GOMO', 'sg')).toBe(false);
    expect(isCarrierSite('https://www.gomo.sg/', '', 'sg')).toBe(false);
  });
});

describe('regionOf and regionHolds', () => {
  it('reads the group of countries a text names', () => {
    expect(regionOf('Asia ( 24 destinations )')).toBe('asia');
    expect(regionOf('in Worldwide roaming ( 210 destinations )')).toBe('worldwide');
    expect(regionOf('RMD Plans Asia Unlimited')).toBe('asia');
    expect(regionOf('MY ID TH TW AU')).toBe('');
    expect(regionOf(null)).toBe('');
  });
  it('believes the list of the group on the carrier own site', () => {
    expect(regionHolds('asia', CHINA, numbered(GOMO_ASIA_LIST), HOME)).toBe(true);
    expect(regionHolds('asia', JAPAN, numbered(GOMO_ASIA_LIST), HOME)).toBe(true);
    expect(regionHolds('asia', { code: 'de', name: 'Germany' }, numbered(GOMO_ASIA_LIST), HOME)).toBe(false);
    // The list of one group says nothing of another.
    expect(regionHolds('worldwide', CHINA, numbered(GOMO_ASIA_LIST), HOME)).toBe(false);
  });
  it('believes a sentence of the carrier that names the country among the destinations of the group', () => {
    // gomo.sg, 2026-12-08: "Roam UNLIMITED across 24 Asia destinations incl. China & Japan".
    expect(regionHolds('asia', CHINA, numbered(GOMO_FRONT), HOME)).toBe(true);
    expect(regionHolds('asia', JAPAN, numbered(GOMO_FRONT), HOME)).toBe(true);
    expect(regionHolds('asia', THAILAND, numbered(GOMO_FRONT), HOME)).toBe(false);
  });
  it('does not take a page that only mentions both, a page of another site, or a list that leaves the country out', () => {
    expect(regionHolds('asia', CHINA, numbered(GOMO_PLANS), HOME)).toBe(false);
    expect(regionHolds('asia', CHINA, numbered({ ...GOMO_ASIA_LIST, url: 'https://esim.holafly.com/asia-roaming-destinations', host: 'esim.holafly.com' }), HOME)).toBe(false);
    const without = { ...GOMO_ASIA_LIST, text: 'Asia roaming in 23 destinations, excluding China. 1. Australia 2. Japan' };
    expect(regionHolds('asia', CHINA, numbered(without), HOME)).toBe(false);
    expect(regionHolds('asia', JAPAN, numbered(without), HOME)).toBe(true);
  });
  it('keeps Asia apart from Asia Pacific', () => {
    const apac = { ...GOMO_ASIA_LIST, url: 'https://www.gomo.sg/personal/mobile/asia-pacific-roaming-destinations', title: 'Asia Pacific Roaming Destinations' };
    expect(regionHolds('asia', CHINA, numbered(apac), HOME)).toBe(false);
  });
});

describe('planAllowance', () => {
  const read = (country, pages = ALL, home = HOME) => planAllowance({ pages, home, country });
  it('China on 5G+ Value: the 28 GB of the Asia group, which the carrier list says holds China (every live answer said "check in app")', () => {
    expect(read(CHINA)).toEqual({ src: 1, dataGb: 28, unlimited: false });
  });
  it('Thailand on 5G+ Value: the 400 GB of the group that names it by its code', () => {
    expect(read(THAILAND)).toEqual({ src: 1, dataGb: 400, unlimited: false });
    // Without the list, the code alone still says so.
    expect(read(THAILAND, numbered(GOMO_PLANS))).toEqual({ src: 0, dataGb: 400, unlimited: false });
  });
  it('Japan on 5G+ Value: 28 GB, never the 400 GB of the neighbours', () => {
    expect(read(JAPAN)).toEqual({ src: 1, dataGb: 28, unlimited: false });
  });
  it('believes no group without the carrier saying the country is in it', () => {
    expect(read(CHINA, numbered(GOMO_TRAVEL, GOMO_PLANS))).toBeNull();
    expect(read({ code: 'fr', name: 'France' })).toBeNull();
    expect(read(CHINA, numbered(GOMO_PLANS, GOMO_FRONT))).toEqual({ src: 0, dataGb: 28, unlimited: false });
  });
  it('reads the plan the traveller named, not the one beside it', () => {
    expect(read(CHINA, ALL, { ...HOME, plan: '5G+ Core' })).toEqual({ src: 1, dataGb: 36, unlimited: false });
    expect(read(CHINA, ALL, { ...HOME, plan: '5G+ Asia Infinity' })).toEqual({ src: 1, dataGb: null, unlimited: true });
    expect(read(CHINA, ALL, { ...HOME, plan: '5G+ Global Infinity' })).toBeNull();
    expect(read(CHINA, ALL, { ...HOME, plan: 'Flexi 20' })).toBeNull();
  });
  it('reads only the carrier own pages, and nothing without a carrier and a plan', () => {
    const other = { ...GOMO_PLANS, url: 'https://esim.holafly.com/roaming/gomo-china-roaming/', host: 'esim.holafly.com' };
    expect(read(CHINA, numbered(other, GOMO_ASIA_LIST))).toBeNull();
    expect(read(CHINA, ALL, { ...HOME, plan: '' })).toBeNull();
    expect(read(CHINA, ALL, { ...HOME, carrier: '' })).toBeNull();
    expect(read(CHINA, null)).toBeNull();
    expect(planAllowance()).toBeNull();
  });
  it('reads an allowance written as a sentence', () => {
    const page = { ...GOMO_PLANS, text: 'GOMO 5G+ Value at S$19.99 a month has 28 GB of Asia roaming data every 30 days. Asia destinations including Japan and China.' };
    expect(read(JAPAN, numbered(page))).toEqual({ src: 0, dataGb: 28, unlimited: false });
    const named = { ...GOMO_PLANS, text: 'On 5G+ Value you get 5GB of roaming data in Japan, Korea and Taiwan each month.' };
    expect(read(JAPAN, numbered(named))).toEqual({ src: 0, dataGb: 5, unlimited: false });
    expect(read(CHINA, numbered(named))).toBeNull();
  });
  it('does not read the cards of the next plan as this one', () => {
    const short = { ...GOMO_PLANS, text: '5G+ Value 400GB SG. Deal $12.00/mth 5G+ Asia Infinity Unlimited* Asia ( 24 destinations )' };
    expect(read(CHINA, numbered(short, GOMO_ASIA_LIST))).toBeNull();
  });
  // Review of 2026-12-08: a traveller on "5G+ Value" was given the 50 GB of "5G+ Value Plus", printed on the same page.
  const cards = (text) => numbered({ ...GOMO_PLANS, text }, GOMO_ASIA_LIST);
  it('does not read a plan whose name only begins with this one', () => {
    expect(read(JAPAN, cards('5G+ Value Plus 50GB Asia (24 destinations) 5G+ Value 10GB Asia (24 destinations)'))).toEqual({ src: 0, dataGb: 10, unlimited: false });
    expect(read(JAPAN, cards('5G+ Value 10GB Asia (24 destinations) 5G+ Value Plus 50GB Asia (24 destinations)'))).toEqual({ src: 0, dataGb: 10, unlimited: false });
    expect(read(JAPAN, cards('5G+ Value Plus 50GB Asia (24 destinations)'))).toBeNull();
    expect(read(JAPAN, cards('5G+ Value-Max 50GB Asia (24 destinations)'))).toBeNull();
    expect(read(JAPAN, cards('5G+ VALUE PLUS 50GB Asia (24 destinations)'))).toBeNull();
  });
  it('does not read every plan of the carrier for a name that is only what they share', () => {
    expect(read(CHINA, ALL, { ...HOME, plan: '5G+' })).toBeNull();
    expect(read(THAILAND, ALL, { ...HOME, plan: '5G+' })).toBeNull();
  });
  it('still reads the name before a plain word, a mark or the amount itself', () => {
    expect(read(JAPAN, cards('5G+ Value Plan 10GB Asia (24 destinations)'))).toEqual({ src: 0, dataGb: 10, unlimited: false });
    expect(read(JAPAN, cards('5G+ Value: 10GB Asia (24 destinations)'))).toEqual({ src: 0, dataGb: 10, unlimited: false });
    expect(read(JAPAN, cards('5G+ Value Unlimited* Asia (24 destinations)'))).toEqual({ src: 0, dataGb: null, unlimited: true });
    expect(read(JAPAN, cards('5G+ Value plus 10GB of Asia roaming data'))).toEqual({ src: 0, dataGb: 10, unlimited: false });
  });
  it('ends a card at the next plan of the same family when no monthly price parts the two', () => {
    expect(read(JAPAN, cards('5G+ Value 10GB Asia (24 destinations) 5G+ Core 36GB Asia (24 destinations)'))).toEqual({ src: 0, dataGb: 10, unlimited: false });
    expect(read(JAPAN, cards('5G+ Value 400GB SG 5G+ Core 36GB Asia (24 destinations)'))).toBeNull();
    // The network generation in plain words is no plan.
    expect(read(JAPAN, cards('5G+ Value on 5G speeds, 10GB Asia (24 destinations)'))).toEqual({ src: 0, dataGb: 10, unlimited: false });
  });
});

describe('plansCover', () => {
  const some = (country, pages, home = { ...HOME, plan: '' }) => plansCover({ pages, home, country });
  it('says so when plans of the carrier hold roaming data for the country (Japan, for a GOMO customer who named no plan)', () => {
    expect(some(JAPAN, numbered(GOMO_TRAVEL, GOMO_ASIA_LIST))).toBe(true);
    expect(some(THAILAND, numbered(GOMO_TRAVEL))).toBe(true);
  });
  it('does not when no page of the carrier ties the country to a group, or prints only packs with a price', () => {
    expect(some(JAPAN, numbered(GOMO_TRAVEL))).toBe(false);
    expect(some(JAPAN, numbered(GOMO_TERMS, GOMO_ASIA_LIST))).toBe(false);
    expect(some(JAPAN, numbered(GOMO_BLOG_TH))).toBe(false);
    expect(some(JAPAN, numbered(GOMO_TRAVEL, GOMO_ASIA_LIST), { ...HOME, carrier: '' })).toBe(false);
    expect(plansCover()).toBe(false);
  });
});

describe('countriesIn and lastPlaceIn', () => {
  it('finds the countries a text names, as whole words, by the runtime list of names', () => {
    expect(countriesIn('RSD Plans Malaysia 4GB')).toEqual(['my']);
    expect(countriesIn('Hong Kong, Japan and the United States')).toEqual(['hk', 'jp', 'us']);
    expect(countriesIn('Asia Unlimited, Indiana Jones')).toEqual([]);
    expect(countriesIn(null)).toEqual([]);
  });
  it('names the place a row of a table is for: the last group or country printed before its price', () => {
    // gomo.sg terms, 2026-12-08: one table for packs of single countries and of groups.
    expect(lastPlaceIn('Price (SGD) $6 RSD Plans Thailand 12GB Data Bundle (GB) 12 Validity (Days) 7 Price (SGD) $')).toEqual({ region: '', code: 'th' });
    expect(lastPlaceIn('RSD Plans Australia 12GB Price (SGD) $15 RMD Plans Asia 4GB Data Bundle (GB) 4 Validity (Days) 15 Price (SGD) $')).toEqual({ region: 'asia', code: '' });
    expect(lastPlaceIn('Plan Details 20 GB For 30 DAYS SGD')).toBeNull();
  });
});
