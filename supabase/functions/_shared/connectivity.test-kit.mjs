// Fixtures shared by connectivity.test.mjs and connectivity-rank.test.mjs: a
// Singapore GOMO user's stored block for Japan, and builders for its parts.
// Glyphs the app never shows, written as escapes so this file holds none of them.
export const EM = '\u2014', EN = '\u2013', DOT = '\u00b7', BULLET = '\u2022', ARROW = '\u2192', ELLIPSIS = '\u2026';
export const BANNED = /[\u2012-\u2015\u00b7\u2022\u2192\u2026\u2027\u2219\u25cf\u25e6\u2023\u2043]/;

// Rates to Singapore dollars. A currency that is not listed cannot be converted.
export const SGD = { SGD: 1, USD: 1.34, JPY: 0.0087, GBP: 1.7, CNY: 0.185, THB: 0.039 };
export const toSgd = (amount, currency) => (currency in SGD ? amount * SGD[currency] : null);
export const GBP = { GBP: 1, USD: 0.79 };
export const toGbp = (amount, currency) => (currency in GBP ? amount * GBP[currency] : null);

export const SOURCES = [
  { url: 'https://www.gomo.sg/personal/mobile/travel', host: 'gomo.sg' },
  { url: 'https://cellulardata.ubigi.com/japan', host: 'cellulardata.ubigi.com' },
  { url: 'https://www.airalo.com/japan-esim', host: 'airalo.com' },
  { url: 'https://www.japan-guide.com/e/e2223.html', host: 'japan-guide.com' },
];

/** One stored option, complete and valid; `over` changes fields. */
export const option = (over = {}) => ({
  kind: 'esim', name: 'Ubigi', plan: 'Japan 10 GB', known: true, included: false,
  price: { amount: 17, currency: 'USD' }, perDay: false, dataGb: 10, unlimited: false, fullSpeedGb: null, dataPerDay: false, validDays: 30,
  networks: ['Docomo'], number: 'none', hotspot: 'yes', where: 'Ubigi app', when: 'before',
  needs: ['esim_phone', 'unlocked_phone'], setup: ['Install before flying'], catches: ['install_before'], src: 1, ...over,
});
export const gomo = (over = {}) => option({
  kind: 'home', name: 'GOMO', plan: '5G+ Value allowance', included: true, price: null, dataGb: 28, validDays: 30,
  networks: ['Docomo', 'KDDI', 'SoftBank'], number: 'kept', hotspot: 'unknown', where: 'GOMO app',
  needs: [], setup: ['Data roaming on', 'APN sunsurf'], catches: ['plan_vintage'], src: 0, ...over,
});
export const airalo = (over = {}) => option({ name: 'Airalo', plan: 'Moshi Moshi 20 GB', price: { amount: 26, currency: 'USD' }, dataGb: 20, networks: ['SoftBank', 'KDDI'], src: 2, ...over });
export const airportSim = (over = {}) => option({
  kind: 'local', name: 'Airport SIM', plan: 'Visitor 15 GB', price: { amount: 5000, currency: 'JPY' }, dataGb: 15, validDays: 15,
  networks: ['Docomo'], where: 'New Chitose counter', when: 'arrival', needs: ['unlocked_phone'], setup: [], catches: [], src: 3, ...over,
});
export const pocketWifi = (over = {}) => option({
  kind: 'wifi', name: 'Pocket wifi', plan: 'Daily rental', price: { amount: 700, currency: 'JPY' }, perDay: true, dataGb: null, unlimited: true,
  validDays: null, networks: [], where: 'Airport counter', when: 'arrival', needs: [], setup: [], catches: ['daily_fee'], src: 3, ...over,
});
export const japan = (options = [gomo(), option(), airalo(), airportSim()]) => ({ code: 'jp', name: 'Japan', catches: [], sources: SOURCES, options });
export const HOME = { flag: 'sg', carrier: 'GOMO', plan: '5G+ Value', currency: 'SGD' };
export const block = (over = {}) => ({ v: 1, at: '2026-12-08', home: HOME, countries: [japan()], ...over });

export const tagsByName = (result) => Object.fromEntries(result.rows.map((row) => [row.option.name, `${row.tag} ${row.why}`]));
export const rowOf = (result, name) => result.rows.find((row) => row.option.name === name);
