import { describe, it, expect } from 'vitest';
import {
  LIMITS, TRUSTED_ESIM, KINDS, CATCHES, NEEDS, TAGS, PICK_WHYS, OTHER_WHYS, RULES,
  tidyText, cleanSource, cleanHome, sameHome, cleanEntry, missingCountries,
  tripCountriesFor, tripDayCount, needGb, cleanBlock, mergeBlock, mayRecheck,
} from './connectivity.mjs';
import { EM, EN, DOT, BULLET, ARROW, ELLIPSIS, BANNED, SOURCES, option, gomo, airalo, airportSim, pocketWifi, japan, HOME, block } from './connectivity.test-kit.mjs';

describe('lists and limits', () => {
  it('names the trusted eSIM sellers and the closed lists', () => {
    expect(TRUSTED_ESIM).toEqual(['Ubigi', 'Airalo', 'Nomad', 'Saily', 'Holafly']);
    expect(KINDS).toEqual(['home', 'esim', 'local', 'wifi']);
    expect(NEEDS).toEqual(['esim_phone', 'unlocked_phone', 'passport', 'face_scan', 'visa', 'vpn', 'app']);
    // The first seven as before; the four after them are set by code only, never asked of the model.
    expect(CATCHES).toEqual(['plan_vintage', 'auto_renew', 'throttled', 'install_before', 'daily_fee', 'firewall', 'registration_wait', 'in_some_plans', 'data_only', 'activate_by', 'sale_price']);
    expect(TAGS).toEqual(['pick', 'check_plan', 'fallback', 'runner_up', 'dearer', 'part_cover', 'check_app', 'unconfirmed', 'not_advised']);
    expect(PICK_WHYS).toEqual(['in_plan', 'keeps_number', 'cheapest_cover', 'long_stay', 'only_option']);
    expect(OTHER_WHYS).toEqual(['may_be_in_plan', 'close_second', 'costs_more', 'less_data', 'shorter_validity', 'price_unconfirmed', 'cap_unconfirmed', 'firewall', 'registration_wait', 'group_only']);
  });
  it('carries the limits of the stored block', () => {
    expect(LIMITS).toMatchObject({ countries: 4, options: 5, sources: 8, name: 40, plan: 40, carrier: 40, homePlan: 60,
      networks: 4, network: 24, where: 32, setup: 3, setupLine: 32, url: 300, priceMax: 100000, gbMin: 0.1, gbMax: 1000, daysMax: 365, bytes: 12000, packs: 4 });
    expect(LIMITS.perKind).toEqual({ home: 1, esim: 2, local: 1, wifi: 1 });
    expect(Object.isFrozen(LIMITS) && Object.isFrozen(LIMITS.perKind) && Object.isFrozen(TRUSTED_ESIM)).toBe(true);
    expect(RULES).toMatchObject({ gbPerDay: 0.85, homeFactor: 1.5, marginUsd: 8, longStayDays: 30, group: 3 });
  });
});

describe('tidyText', () => {
  it('cuts an overlong text at a word, never inside one', () => {
    expect(tidyText('Airport stores and vending machines', 32)).toBe('Airport stores and vending');
    expect(tidyText('Supercalifragilisticexpialidocious', 10)).toBe('Supercalif');
    expect(tidyText('Airport stores and vending', 32)).toBe('Airport stores and vending');
  });
  it('strips dashes, dots, bullets, arrows, markdown and tags, and clips', () => {
    expect(tidyText(`Fast ${EM} really`, 40)).toBe('Fast, really');
    expect(tidyText(`3${EN}5 GB ${DOT} daily`, 40)).not.toMatch(BANNED);
    expect(tidyText(`${BULLET} Data roaming on`, 40)).toBe('Data roaming on');
    expect(tidyText(`Settings ${ARROW} Mobile${ELLIPSIS}`, 40)).not.toMatch(BANNED);
    expect(tidyText('**GOMO** `5G+` [Value](https://x.example)', 40)).toBe('GOMO 5G+ Value');
    expect(tidyText('# Heading', 40)).toBe('Heading');
    expect(tidyText('- Turn roaming on', 40)).toBe('Turn roaming on');
    expect(tidyText('<b>Ubigi</b>', 40)).not.toMatch(/[<>]/);
    expect(tidyText('x'.repeat(90), 40)).toHaveLength(40);
    expect(tidyText('  two   spaces\n here ', 40)).toBe('two spaces here');
  });
  it('gives an empty string for anything that is not text', () => {
    for (const value of [null, undefined, {}, [], true, () => 1]) expect(tidyText(value, 40)).toBe('');
    expect(tidyText(28, 40)).toBe('28');
  });
});

describe('cleanSource', () => {
  it('keeps an https address, without tracking parameters, and names its host', () => {
    expect(cleanSource('https://www.gomo.sg/personal/mobile/travel?utm_source=x&utm_medium=y&plan=value&ref=abc&affid=9&aff=1&gclid=z#top'))
      .toEqual({ url: 'https://www.gomo.sg/personal/mobile/travel?plan=value', host: 'gomo.sg' });
    expect(cleanSource({ url: 'https://simba.sg/roaming/japan', host: 'evil.example' })).toEqual({ url: 'https://simba.sg/roaming/japan', host: 'simba.sg' });
  });
  it('removes the click and partner marks a search result carries', () => {
    // Both came back from the live search, 2026-12-08.
    expect(cleanSource('https://www.airalo.com/japan-esim?srsltid=AY6E961RvRYxMq_S3b2nyU5k').url).toBe('https://www.airalo.com/japan-esim');
    expect(cleanSource('https://www.getnomad.app/japan-eSIM?rfsn=6797534.dbef5eb').url).toBe('https://www.getnomad.app/japan-eSIM');
    expect(cleanSource('https://a.example/p?fbclid=1&msclkid=2&gbraid=3&wbraid=4&irclickid=5&page=2').url).toBe('https://a.example/p?page=2');
  });
  it('refuses anything else', () => {
    expect(cleanSource('http://gomo.sg/')).toBeNull();
    expect(cleanSource('javascript:alert(1)')).toBeNull();
    expect(cleanSource('https://user:pass@gomo.sg/')).toBeNull();
    expect(cleanSource(`https://gomo.sg/${'a'.repeat(300)}`)).toBeNull();
    expect(cleanSource('not a url')).toBeNull();
    expect(cleanSource(null)).toBeNull();
  });
});

describe('tripCountriesFor', () => {
  const place = (name, country, flag) => ({ name, country, flag });
  it('gives the one country of a single-city plan', () => {
    expect(tripCountriesFor({ multiCity: false, destination: place('Sapporo', 'Japan', 'jp'), destinations: [] }, 'sg')).toEqual([{ code: 'jp', name: 'Japan' }]);
  });
  it('gives each country of a multi-city plan once, in wizard order', () => {
    const ws = { multiCity: true, destinations: [place('Bangkok', 'Thailand', 'TH'), place('Tokyo', 'Japan', 'jp'), place('Chiang Mai', 'Thailand', 'th')] };
    expect(tripCountriesFor(ws, 'sg')).toEqual([{ code: 'th', name: 'Thailand' }, { code: 'jp', name: 'Japan' }]);
  });
  it('leaves the home country out, so a trip at home has none', () => {
    const ws = { multiCity: true, destinations: [place('Singapore', 'Singapore', 'sg'), place('Johor Bahru', 'Malaysia', 'my')] };
    expect(tripCountriesFor(ws, 'SG')).toEqual([{ code: 'my', name: 'Malaysia' }]);
    expect(tripCountriesFor({ destination: place('Singapore', 'Singapore', 'sg') }, 'sg')).toEqual([]);
  });
  it('stops at four countries', () => {
    const flags = ['jp', 'kr', 'th', 'vn', 'my', 'id'];
    const ws = { multiCity: true, destinations: flags.map((flag) => place(flag, flag.toUpperCase(), flag)) };
    expect(tripCountriesFor(ws, 'sg').map((c) => c.code)).toEqual(['jp', 'kr', 'th', 'vn']);
  });
  it('skips a place with no usable flag, and names a country by its code when the name is missing', () => {
    const ws = { multiCity: true, destinations: [place('X', 'Nowhere', ''), place('Y', 'Bad', 'japan'), null, place('Seoul', '', 'kr')] };
    expect(tripCountriesFor(ws, '')).toEqual([{ code: 'kr', name: 'KR' }]);
    expect(tripCountriesFor(null, 'sg')).toEqual([]);
    // A region flag (the import accepts gb-sct) is its country; a word is not a flag.
    expect(tripCountriesFor({ destination: place('Edinburgh', 'United Kingdom', 'gb-sct') }, 'sg')).toEqual([{ code: 'gb', name: 'United Kingdom' }]);
    expect(tripCountriesFor({ destination: place('Edinburgh', 'United Kingdom', 'GB-SCT') }, 'gb')).toEqual([]);
    expect(tripCountriesFor({ destination: place('London', 'England', 'england') }, 'sg')).toEqual([]);
    expect(tripCountriesFor({ multiCity: true }, 'sg')).toEqual([]);
  });
  it('keeps every country when the home flag is not known', () => {
    expect(tripCountriesFor({ destination: place('Sapporo', `Japan ${EM} north`, 'jp') }, undefined)).toEqual([{ code: 'jp', name: 'Japan, north' }]);
  });
});

describe('tripDayCount and needGb', () => {
  it('counts the span of the dates, both ends included', () => {
    expect(tripDayCount({ start_date: '2027-01-10', end_date: '2027-01-23' })).toBe(14);
    expect(tripDayCount({ start_date: '2027-01-10T00:00:00Z', end_date: '2027-01-10' })).toBe(1);
  });
  it('falls back to the itinerary rows, then to one day, then to none', () => {
    expect(tripDayCount({ start_date: '2027-01-10', itinerary_days: [{}, {}, {}] })).toBe(3);
    expect(tripDayCount({ start_date: '2027-01-10', end_date: '2027-01-01', itinerary_days: [{}, {}] })).toBe(2);
    expect(tripDayCount({ start_date: '2027-01-10' })).toBe(1);
    expect(tripDayCount({ itinerary_days: [{}, {}] })).toBe(2);
    expect(tripDayCount({ start_date: 'soon', end_date: '2027-13-40' })).toBe(0);
    expect(tripDayCount(null)).toBe(0);
  });
  it('needs 0.85 GB a day, rounded up, and never under 1 GB', () => {
    expect(needGb(14)).toBe(12);
    expect(needGb(1)).toBe(1);
    expect(needGb(0)).toBe(1);
    expect(needGb(30)).toBe(26);
    expect(needGb(40)).toBe(34);
    expect(needGb('x')).toBe(1);
  });
});

describe('cleanHome and sameHome', () => {
  it('keeps the four fields, clipped', () => {
    expect(cleanHome({ flag: 'SG', country: 'Singapore', carrier: ` GOMO ${EM} `, plan: 'p'.repeat(80), currency: 'sgd', userId: 'u1' }))
      .toEqual({ flag: 'sg', carrier: 'GOMO', plan: 'p'.repeat(60), currency: 'SGD' });
    expect(cleanHome({ carrier: 'c'.repeat(50) }).carrier).toHaveLength(40);
  });
  it('has no plan without a carrier', () => {
    expect(cleanHome({ flag: 'sg', carrier: '', plan: '5G+ Value', currency: 'SGD' })).toEqual({ flag: 'sg', carrier: '', plan: '', currency: 'SGD' });
    expect(cleanHome(null)).toEqual({ flag: '', carrier: '', plan: '', currency: '' });
  });
  it('compares homes without minding case or spacing', () => {
    expect(sameHome(HOME, { flag: 'SG', carrier: ' gomo ', plan: '5g+ value', currency: 'sgd' })).toBe(true);
    expect(sameHome(HOME, { ...HOME, plan: '5G+ Core' })).toBe(false);
    expect(sameHome(HOME, { ...HOME, carrier: '' })).toBe(false);
    expect(sameHome(HOME, { ...HOME, flag: 'my' })).toBe(false);
    expect(sameHome(HOME, { ...HOME, currency: 'USD' })).toBe(false);
  });
});

describe('cleanEntry', () => {
  it('passes a valid country through unchanged', () => {
    const entry = japan();
    expect(cleanEntry(entry)).toEqual(entry);
    expect(cleanEntry(cleanEntry(entry))).toEqual(entry);
  });
  it('turns unknown enum values into unknown, or drops them', () => {
    const [o] = cleanEntry(japan([option({ number: 'maybe', hotspot: 'sometimes', when: 'later', needs: ['passport', 'blood'], catches: ['throttled', 'nope'] })])).options;
    expect(o).toMatchObject({ number: 'unknown', hotspot: 'unknown', when: 'either', needs: ['passport'], catches: ['throttled'] });
    expect(cleanEntry(japan([option({ kind: 'satellite' })])).options).toEqual([]);
  });
  it('clips every string and holds the counts', () => {
    const [o] = cleanEntry(japan([option({
      kind: 'local', name: 'n'.repeat(60), plan: 'p'.repeat(60), where: 'w'.repeat(60),
      networks: ['a'.repeat(40), 'b', 'c', 'd', 'e', 'b'], setup: ['s'.repeat(50), 'two', 'three', 'four'],
    })])).options;
    expect(o.name).toHaveLength(40);
    expect(o.plan).toHaveLength(40);
    expect(o.where).toHaveLength(32);
    expect(o.networks).toEqual(['a'.repeat(24), 'b', 'c', 'd']);
    expect(o.setup).toEqual(['s'.repeat(32), 'two', 'three']);
  });
  it('strips the banned glyphs and markdown from every string', () => {
    const dirty = japan([option({
      kind: 'local', name: `Airport ${EM} SIM`, plan: `**Visitor** ${DOT} 15 GB`, where: `${BULLET} Counter`,
      networks: [`Docomo ${EN} LTE`], setup: [`Settings ${ARROW} Mobile${ELLIPSIS}`],
    })]);
    const entry = cleanEntry({ ...dirty, name: `Japan ${EM}` });
    expect(JSON.stringify(entry)).not.toMatch(BANNED);
    expect(JSON.stringify(entry)).not.toMatch(/\*\*/);
    expect(entry.name).toBe('Japan');
    expect(entry.options[0].name).toBe('Airport, SIM');
  });
  it('holds numbers to their ranges', () => {
    // On the home option, which stays when no figure is left (any other option would then be dropped).
    const outside = { price: { amount: -1, currency: 'USD' }, dataGb: 0.01, fullSpeedGb: 5000, validDays: 14.5 };
    const [o] = cleanEntry(japan([gomo({ included: false, ...outside })])).options;
    expect(o).toMatchObject({ price: null, dataGb: null, fullSpeedGb: null, validDays: null, known: false });
    expect(cleanEntry(japan([option(outside)])).options).toEqual([]);
    expect(cleanEntry(japan([option({ dataPerDay: true }), airalo({ dataPerDay: 'yes' })])).options.map((x) => x.dataPerDay)).toEqual([true, false]);
    const [p] = cleanEntry(japan([option({ price: { amount: 100000, currency: 'usd' }, dataGb: 0.1, fullSpeedGb: 1000, validDays: 365 })])).options;
    expect(p).toMatchObject({ price: { amount: 100000, currency: 'USD' }, dataGb: 0.1, fullSpeedGb: 1000, validDays: 365 });
    expect(cleanEntry(japan([option({ price: { amount: 100001, currency: 'USD' } })])).options[0].price).toBeNull();
    expect(cleanEntry(japan([option({ price: { amount: 12, currency: 'dollars' } })])).options[0].price).toBeNull();
    expect(cleanEntry(japan([option({ price: { amount: '12', currency: 'USD' }, validDays: 0 })])).options[0]).toMatchObject({ price: null, validDays: null });
  });
  it('drops an eSIM from a seller that is not on the list, and writes a listed name one way', () => {
    const entry = cleanEntry(japan([option({ name: 'CheapSIM Pro' }), option({ name: 'airalo japan esim' }), option({ name: 'UBIGI' })]));
    expect(entry.options.map((o) => o.name)).toEqual(['Airalo', 'Ubigi']);
  });
  it('drops an option whose source is missing, but keeps the home option as not known', () => {
    const entry = cleanEntry(japan([gomo({ src: 9 }), option({ src: 7 }), airalo({ src: null }), airportSim({ src: -1 })]));
    expect(entry.options).toHaveLength(1);
    expect(entry.options[0]).toMatchObject({ kind: 'home', name: 'GOMO', known: false, src: null });
    expect(entry.sources).toEqual([]);
  });
  it('keeps only the sources that are cited, and points each option at its new place', () => {
    const entry = cleanEntry(japan([airalo(), airportSim()]));
    expect(entry.sources).toEqual([SOURCES[2], SOURCES[3]]);
    expect(entry.options.map((o) => o.src)).toEqual([0, 1]);
  });
  it('treats a source that is not a clean https address as missing', () => {
    const entry = cleanEntry({ ...japan([gomo(), option()]), sources: [{ url: 'http://gomo.sg/' }, { url: 'https://ubigi.com/japan?utm_campaign=x' }] });
    expect(entry.sources).toEqual([{ url: 'https://ubigi.com/japan', host: 'ubigi.com' }]);
    expect(entry.options.map((o) => [o.name, o.known, o.src])).toEqual([['GOMO', false, null], ['Ubigi', true, 0]]);
  });
  it('holds one home option, two eSIMs, one local SIM and one pocket wifi', () => {
    const many = [gomo(), gomo({ name: 'Singtel' }), option(), option({ plan: 'Japan 3 GB' }), airalo(), option({ name: 'Nomad' }),
      airportSim(), airportSim({ name: 'City SIM' }), pocketWifi(), pocketWifi({ name: 'Other wifi' })];
    const entry = cleanEntry(japan(many));
    expect(entry.options.map((o) => o.name)).toEqual(['GOMO', 'Ubigi', 'Airalo', 'Airport SIM', 'Pocket wifi']);
    expect(entry.options.length).toBeLessThanOrEqual(LIMITS.options);
  });
  it('marks an option with no price as not known unless it is in the plan, and only a home plan can include', () => {
    const entry = cleanEntry(japan([gomo({ price: null }), option({ price: null }), airalo({ included: true, price: null })]));
    expect(entry.options.map((o) => [o.name, o.known, o.included])).toEqual([['GOMO', true, true], ['Ubigi', false, false], ['Airalo', false, false]]);
  });
  // Review of 2026-12-08: "Sakura Mobile Travel SIM" was stored with no price, no data and no validity, and its card read "Unconfirmed" four times over.
  it('drops an option that is not the home plan and holds no figure: no price, no data, no validity', () => {
    const bare = { known: false, price: null, dataGb: null, unlimited: false, fullSpeedGb: null, validDays: null };
    const entry = cleanEntry(japan([gomo(), airportSim({ name: 'Sakura Mobile Travel SIM', ...bare }), airalo(), pocketWifi({ ...bare })]));
    expect(entry.options.map((o) => o.name)).toEqual(['GOMO', 'Airalo']);
    expect(entry.sources).toEqual([SOURCES[0], SOURCES[2]]);
    // One figure is enough to stay, and the home plan stays with none: it says where to check.
    expect(cleanEntry(japan([airportSim({ ...bare, validDays: 8 }), option({ ...bare, unlimited: true }), pocketWifi({ ...bare, dataGb: 3 })])).options).toHaveLength(3);
    expect(cleanEntry(japan([gomo({ ...bare, included: false })])).options.map((o) => [o.name, o.known])).toEqual([['GOMO', false]]);
  });
  it('does not let an option with no figure take the place of a seller that has one', () => {
    const bare = { known: false, price: null, dataGb: null, unlimited: false, validDays: null };
    const entry = cleanEntry(japan([option({ name: 'Nomad', ...bare }), option({ name: 'Saily', ...bare }), option(), airalo()]));
    expect(entry.options.map((o) => o.name)).toEqual(['Ubigi', 'Airalo']);
  });
  it('always warns that an included allowance depends on the plan', () => {
    expect(cleanEntry(japan([gomo({ catches: ['throttled'] })])).options[0].catches).toEqual(['plan_vintage', 'throttled']);
    expect(cleanEntry(japan([gomo({ included: false, price: { amount: 15, currency: 'SGD' }, catches: [] })])).options[0].catches).toEqual([]);
  });
  it('needs a two-letter country code and keeps the listed country catches', () => {
    expect(cleanEntry({ ...japan(), code: 'JP', catches: ['firewall', 'rain'] })).toMatchObject({ code: 'jp', catches: ['firewall'] });
    expect(cleanEntry({ ...japan(), code: 'japan' })).toBeNull();
    expect(cleanEntry({ ...japan(), name: '' }).name).toBe('JP');
    expect(cleanEntry(null)).toBeNull();
    expect(cleanEntry({ code: 'jp' })).toEqual({ code: 'jp', name: 'JP', catches: [], sources: [], options: [] });
  });
});

describe('cleanBlock', () => {
  it('passes a valid block through, and cleaning twice changes nothing', () => {
    expect(cleanBlock(block())).toEqual(block());
    expect(cleanBlock(cleanBlock(block()))).toEqual(block());
  });
  it('does not change what it is given', () => {
    const stored = block({ countries: [japan([option({ name: 'CheapSIM' }), gomo({ src: 8 })])] });
    const copy = JSON.parse(JSON.stringify(stored));
    cleanBlock(stored);
    expect(stored).toEqual(copy);
  });
  it('gives null for a malformed block, so the page draws the empty state', () => {
    for (const bad of [null, undefined, 'x', [], {}, block({ v: 2 }), block({ at: 'today' }), block({ at: '2026-02-30' }), block({ countries: 'jp' }),
      block({ countries: [] }), block({ countries: [{ code: 'japan' }] })]) expect(cleanBlock(bad)).toBeNull();
  });
  it('keeps a country with no options, which reads as checked with nothing found', () => {
    expect(cleanBlock(block({ countries: [{ code: 'jp', name: 'Japan' }] })).countries).toEqual([{ code: 'jp', name: 'Japan', catches: [], sources: [], options: [] }]);
  });
  it('keeps four countries, each once, and stores nothing beyond the known fields', () => {
    const codes = ['jp', 'kr', 'jp', 'th', 'vn', 'my'];
    const stored = block({ countries: codes.map((code) => ({ ...japan(), code })), prompt: 'x', userId: 'u', pick: 0 });
    const clean = cleanBlock(stored);
    expect(clean.countries.map((c) => c.code)).toEqual(['jp', 'kr', 'th', 'vn']);
    expect(Object.keys(clean)).toEqual(['v', 'at', 'home', 'countries']);
    expect(Object.keys(clean.countries[0])).toEqual(['code', 'name', 'catches', 'sources', 'options']);
    expect(Object.keys(clean.countries[0].options[0])).toEqual(['kind', 'name', 'plan', 'known', 'included', 'price', 'perDay', 'dataGb', 'unlimited',
      'fullSpeedGb', 'dataPerDay', 'validDays', 'networks', 'number', 'hotspot', 'where', 'when', 'needs', 'setup', 'catches', 'src']);
  });
  it('cleans the home plan and the options inside', () => {
    const clean = cleanBlock(block({ home: { ...HOME, carrier: `GOMO ${EM}`, extra: 1 }, countries: [japan([option({ name: 'CheapSIM' }), airalo()])] }));
    expect(clean.home).toEqual(HOME);
    expect(clean.countries[0].options.map((o) => o.name)).toEqual(['Airalo']);
  });
  it('refuses a block over 12 kB', () => {
    const long = (i) => ({ url: `https://example.com/${String(i)}${'a'.repeat(270)}`, host: 'example.com' });
    const wide = (code) => ({ code, name: 'N'.repeat(40), catches: CATCHES, sources: [0, 1, 2, 3, 4].map(long), options: [
      gomo({ src: 0, plan: 'p'.repeat(40), where: 'w'.repeat(32), setup: ['a'.repeat(32), 'b'.repeat(32), 'c'.repeat(32)], needs: NEEDS, catches: CATCHES }),
      option({ src: 1, plan: 'p'.repeat(40), needs: NEEDS, catches: CATCHES }), airalo({ src: 2, plan: 'p'.repeat(40), needs: NEEDS, catches: CATCHES }),
      airportSim({ src: 3, name: 'n'.repeat(40), plan: 'p'.repeat(40), needs: NEEDS, catches: CATCHES }), pocketWifi({ src: 4, name: 'm'.repeat(40), needs: NEEDS, catches: CATCHES }),
    ] });
    const huge = block({ countries: ['jp', 'kr', 'th', 'vn'].map(wide) });
    expect(JSON.stringify(huge).length).toBeGreaterThan(LIMITS.bytes);
    expect(cleanBlock(huge)).toBeNull();
    expect(cleanBlock(block({ countries: [wide('jp')] }))).not.toBeNull();
  });
});

describe('mergeBlock', () => {
  const korea = { ...japan([airalo({ src: 2 })]), code: 'kr', name: 'South Korea' };
  it('starts a block when nothing is stored', () => {
    expect(mergeBlock(null, [japan()], { home: HOME, at: '2026-12-08' })).toEqual(block());
    expect(mergeBlock({ v: 7 }, [japan()], { home: HOME, at: '2026-12-08' })).toEqual(block());
  });
  it('adds a country to a stored block and keeps the date of the first check', () => {
    const merged = mergeBlock(block(), [korea], { home: HOME, at: '2026-12-20' });
    expect(merged.countries.map((c) => c.code)).toEqual(['jp', 'kr']);
    expect(merged.at).toBe('2026-12-08');
    expect(merged.countries[0]).toEqual(japan());
  });
  it('replaces a country that is checked again, in its place', () => {
    const merged = mergeBlock(block({ countries: [japan(), korea] }), [japan([airalo()])], { home: HOME, at: '2026-12-08' });
    expect(merged.countries.map((c) => [c.code, c.options.length])).toEqual([['jp', 1], ['kr', 1]]);
  });
  it('a forced check starts again from the new entries, with the new date', () => {
    const merged = mergeBlock(block({ countries: [japan(), korea] }), [korea], { home: HOME, at: '2026-12-20', fresh: true });
    expect(merged.countries.map((c) => c.code)).toEqual(['kr']);
    expect(merged.at).toBe('2026-12-20');
  });
  it('starts again when the home plan changed, so one block never mixes two plans', () => {
    const merged = mergeBlock(block(), [korea], { home: { ...HOME, carrier: 'Singtel', plan: '' }, at: '2026-12-20' });
    expect(merged.countries.map((c) => c.code)).toEqual(['kr']);
    expect(merged.home).toEqual({ flag: 'sg', carrier: 'Singtel', plan: '', currency: 'SGD' });
    expect(merged.at).toBe('2026-12-20');
  });
  it('cleans what it is given, holds four countries, and changes neither input', () => {
    const stored = block();
    const copy = JSON.parse(JSON.stringify(stored));
    const entries = ['kr', 'th', 'vn', 'my'].map((code) => ({ ...japan([option({ name: 'CheapSIM' }), airalo()]), code, secret: 'x' }));
    const merged = mergeBlock(stored, [...entries, null, { code: 'nowhere' }], { home: { ...HOME, userId: 'u1' }, at: '2026-12-08' });
    expect(merged.countries.map((c) => c.code)).toEqual(['jp', 'kr', 'th', 'vn']);
    expect(merged.countries[1].options.map((o) => o.name)).toEqual(['Airalo']);
    expect(JSON.stringify(merged)).not.toMatch(/secret|userId/);
    expect(stored).toEqual(copy);
    expect(cleanBlock(merged)).toEqual(merged);
  });
  it('over 12 kB, pocket wifi goes first and the home plan last, whatever order the options came in', () => {
    const long = (i) => ({ url: `https://example.com/${String(i)}${'a'.repeat(270)}`, host: 'example.com' });
    const full = { plan: 'p'.repeat(40), needs: NEEDS, catches: CATCHES };
    const wide = (code) => ({ code, name: 'N'.repeat(40), catches: CATCHES, sources: [0, 1, 2, 3, 4].map(long), options: [
      pocketWifi({ src: 4, ...full }), airportSim({ src: 3, ...full }), option({ src: 1, ...full }), airalo({ src: 2, ...full }), gomo({ src: 0, ...full }),
    ] });
    const merged = mergeBlock(null, ['jp', 'kr', 'th', 'vn'].map(wide), { home: HOME, at: '2026-12-08' });
    expect(new TextEncoder().encode(JSON.stringify(merged)).length).toBeLessThanOrEqual(LIMITS.bytes);
    const kinds = merged.countries.map((c) => c.options.map((o) => o.kind));
    expect(kinds.flat().length).toBeLessThan(20);
    expect(kinds.every((list) => list.includes('home'))).toBe(true);
    // Within a country nothing goes before what ranks under it: wifi, then the local SIM, then an eSIM.
    for (const list of kinds) {
      if (!list.includes('local')) expect(list).not.toContain('wifi');
      if (list.filter((kind) => kind === 'esim').length < 2) expect(list).not.toContain('local');
    }
    expect(cleanBlock(merged)).toEqual(merged);
  });
  it('drops options from the end until the block fits 12 kB', () => {
    const long = (i) => ({ url: `https://example.com/${String(i)}${'a'.repeat(270)}`, host: 'example.com' });
    const wide = (code) => ({ code, name: 'N'.repeat(40), catches: CATCHES, sources: [0, 1, 2, 3, 4].map(long), options: [
      gomo({ src: 0, plan: 'p'.repeat(40), needs: NEEDS, catches: CATCHES }), option({ src: 1, plan: 'p'.repeat(40), needs: NEEDS, catches: CATCHES }),
      airalo({ src: 2, plan: 'p'.repeat(40), needs: NEEDS, catches: CATCHES }), airportSim({ src: 3, plan: 'p'.repeat(40), needs: NEEDS, catches: CATCHES }),
      pocketWifi({ src: 4, needs: NEEDS, catches: CATCHES }),
    ] });
    const merged = mergeBlock(null, ['jp', 'kr', 'th', 'vn'].map(wide), { home: HOME, at: '2026-12-08' });
    expect(new TextEncoder().encode(JSON.stringify(merged)).length).toBeLessThanOrEqual(LIMITS.bytes);
    expect(merged.countries.map((c) => c.code)).toEqual(['jp', 'kr', 'th', 'vn']);
    // The loss is spread: each country keeps its first options, the home plan among them.
    expect(merged.countries.every((c) => c.options.length >= 2 && c.options[0].kind === 'home')).toBe(true);
    expect(merged.countries.reduce((sum, c) => sum + c.options.length, 0)).toBeLessThan(20);
    expect(merged.countries.every((c) => c.sources.length === c.options.length)).toBe(true);
    expect(cleanBlock(merged)).toEqual(merged);
  });
  it('with nothing to store gives a block with no countries, which cleanBlock refuses', () => {
    const merged = mergeBlock(null, [], { home: HOME, at: '2026-12-08' });
    expect(merged).toEqual({ v: 1, at: '2026-12-08', home: HOME, countries: [] });
    expect(cleanBlock(merged)).toBeNull();
  });
});

describe('missingCountries', () => {
  const wanted = [{ code: 'jp', name: 'Japan' }, { code: 'kr', name: 'South Korea' }];
  it('lists the trip countries a block does not hold yet', () => {
    expect(missingCountries(block(), wanted)).toEqual([{ code: 'kr', name: 'South Korea' }]);
    expect(missingCountries(null, wanted)).toEqual(wanted);
    expect(missingCountries({ v: 9 }, wanted)).toEqual(wanted);
    expect(missingCountries(block(), [wanted[0]])).toEqual([]);
    expect(missingCountries(block(), null)).toEqual([]);
  });
});

describe('mayRecheck', () => {
  it('allows a new check on a later day', () => {
    expect(mayRecheck(block(), { home: HOME, today: '2026-12-09' })).toBe(true);
  });
  it('refuses a second check on the same day with the same home plan', () => {
    expect(mayRecheck(block(), { home: HOME, today: '2026-12-08' })).toBe(false);
    expect(mayRecheck(block(), { home: { ...HOME, carrier: 'gomo' }, today: '2026-12-08' })).toBe(false);
    expect(mayRecheck(block({ at: '2026-12-10' }), { home: HOME, today: '2026-12-08' })).toBe(false);
    expect(mayRecheck(block(), { home: HOME })).toBe(false);
  });
  it('allows a check the same day when the home plan changed', () => {
    expect(mayRecheck(block(), { home: { ...HOME, plan: '5G+ Core' }, today: '2026-12-08' })).toBe(true);
    expect(mayRecheck(block(), { home: { flag: 'sg', carrier: '', plan: '', currency: 'SGD' }, today: '2026-12-08' })).toBe(true);
  });
  it('allows a check when nothing valid is stored', () => {
    expect(mayRecheck(null, { home: HOME, today: '2026-12-08' })).toBe(true);
    expect(mayRecheck({ v: 3 }, { home: HOME, today: '2026-12-08' })).toBe(true);
  });
});
