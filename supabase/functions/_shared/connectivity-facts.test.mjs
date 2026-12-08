// The facts of an option that are words, not figures (the number, the hotspot, what it needs, the steps,
// what to watch, where to get it), each held against the page the option cites. Built on answers and
// pages of the live run of 2026-12-08 (connectivity.live-kit.mjs).
import { describe, it, expect } from 'vitest';
import { checkedFacts } from './connectivity-facts.mjs';
import { AIRALO_JAPAN, CHEAPO_WIFI, GOMO_BLOG_TH, GOMO_PLANS, GOMO_TRAVEL, JAPAN_SIMS, NOMAD_JAPAN, SHANGHAI_SIMS, numbered } from './connectivity.live-kit.mjs';

const HOME = { flag: 'sg', country: 'Singapore', carrier: 'GOMO', plan: '5G+ Value', currency: 'SGD' };
const base = (over = {}) => ({
  kind: 'esim', name: 'Airalo', plan: '15 days Unlimited GB', known: true, included: false, price: { amount: 49.5, currency: 'SGD' }, perDay: false,
  dataGb: null, unlimited: true, fullSpeedGb: null, validDays: 15, networks: ['Softbank'], number: 'unknown', hotspot: 'unknown', where: '', when: 'either',
  needs: [], setup: [], catches: [], src: 0, ...over,
});
const on = (page, over, ctx = {}) => checkedFacts(base(over), { pages: numbered(page), home: HOME, code: 'jp', ...ctx });

describe('checkedFacts: the number', () => {
  it('an eSIM never keeps the home number: data only when its page says so, else not confirmed (both sellers were stored as "kept")', () => {
    expect(on(AIRALO_JAPAN, { number: 'kept' }).number).toBe('none');
    expect(on(NOMAD_JAPAN, { name: 'Nomad', number: 'kept' }).number).toBe('unknown');
    expect(on(NOMAD_JAPAN, { name: 'Nomad', number: 'none' }).number).toBe('unknown');
    // "Some of Nomad's eSIMs include a local phone number" says nothing of this pack.
    expect(on(NOMAD_JAPAN, { name: 'Nomad', number: 'local' }).number).toBe('unknown');
  });
  it('roaming on the home plan keeps the number when the plan is confirmed, and says nothing when it is not', () => {
    const home = { kind: 'home', name: 'GOMO', included: true, price: null, number: 'unknown' };
    expect(on(GOMO_PLANS, home).number).toBe('kept');
    expect(on(GOMO_PLANS, { ...home, known: false, included: false, number: 'kept' }).number).toBe('unknown');
  });
  it('a local SIM has a local number or none only when its page speaks of calls or of data only', () => {
    const sim = { kind: 'local', name: 'China Unicom', price: { amount: 200, currency: 'CNY' } };
    expect(on(SHANGHAI_SIMS, { ...sim, number: 'local' }, { code: 'cn' }).number).toBe('local');
    expect(on(SHANGHAI_SIMS, { ...sim, number: 'none' }, { code: 'cn' }).number).toBe('unknown');
    expect(on(JAPAN_SIMS, { ...sim, name: 'Sakura Mobile', number: 'none' }).number).toBe('none');
    expect(on(JAPAN_SIMS, { ...sim, name: 'Sakura Mobile', number: 'kept' }).number).toBe('unknown');
  });
  it('a pocket wifi has no number and is a hotspot', () => {
    expect(on(CHEAPO_WIFI, { kind: 'wifi', name: 'Ninja Wifi', number: 'unknown', hotspot: 'unknown' })).toMatchObject({ number: 'none', hotspot: 'yes' });
  });
});

describe('checkedFacts: the hotspot', () => {
  it('is yes or no only when the page speaks of it', () => {
    expect(on(NOMAD_JAPAN, { name: 'Nomad', hotspot: 'yes' }).hotspot).toBe('yes');
    expect(on(AIRALO_JAPAN, { hotspot: 'yes' }).hotspot).toBe('unknown');
    expect(on(AIRALO_JAPAN, { hotspot: 'no' }).hotspot).toBe('unknown');
  });
});

describe('checkedFacts: what it needs', () => {
  it('an eSIM needs a phone that takes one; an unlocked phone and the seller app only when the page says so', () => {
    // Airalo, China, 2026-12-08: the answer said unlocked phone and seller app; the page offers the app and asks for neither.
    expect(on(AIRALO_JAPAN, { needs: ['esim_phone', 'unlocked_phone', 'app'] }).needs).toEqual(['esim_phone']);
    expect(on(AIRALO_JAPAN, { needs: [] }).needs).toEqual(['esim_phone']);
    const strict = { ...AIRALO_JAPAN, text: 'Your phone must be unlocked. The eSIM can only be bought through the Airalo app.' };
    expect(on(strict, { needs: ['unlocked_phone', 'app'] }).needs).toEqual(['esim_phone', 'unlocked_phone', 'app']);
  });
  it('a local SIM needs only what its page prints, and a VPN where the country has a firewall', () => {
    const sim = { kind: 'local', name: 'China Unicom', needs: ['passport', 'unlocked_phone'] };
    expect(on(SHANGHAI_SIMS, sim, { code: 'cn' }).needs).toEqual(['unlocked_phone', 'vpn']);
    expect(on(JAPAN_SIMS, { ...sim, name: 'Sakura Mobile' }).needs).toEqual(['unlocked_phone']);
  });
  it('the home plan needs the carrier app only when the page sends the traveller to it', () => {
    const home = { kind: 'home', name: 'GOMO', price: { amount: 15, currency: 'SGD' }, needs: ['unlocked_phone', 'app'] };
    expect(on(GOMO_TRAVEL, home).needs).toEqual(['app']);
    expect(on(GOMO_PLANS, home).needs).toEqual([]);
  });
});

describe('checkedFacts: the steps and the place', () => {
  it('keeps a step whose words the page prints, and drops one it does not', () => {
    const sim = { kind: 'local', name: 'China Unicom', setup: ['Queue at counter', 'Provide passport', 'Insert SIM'], where: 'Shanghai Airport' };
    expect(on(SHANGHAI_SIMS, sim, { code: 'cn' })).toMatchObject({ setup: [], where: 'Shanghai Airport' });
    expect(on(NOMAD_JAPAN, { name: 'Nomad', setup: ['Install eSIM', 'Scan the QR code', 'Call the hotline'], where: 'Nomad app' })).toMatchObject({ setup: ['Install eSIM', 'Scan the QR code'], where: 'Nomad app' });
    expect(on(GOMO_TRAVEL, { kind: 'home', name: 'GOMO', price: { amount: 15, currency: 'SGD' }, setup: ['Turn on data roaming'], where: 'GOMO app' })).toMatchObject({ setup: ['Turn on data roaming'], where: 'GOMO app' });
  });
  it('drops a place the page does not print', () => {
    expect(on(CHEAPO_WIFI, { kind: 'wifi', name: 'Ninja Wifi', where: 'Airport pickup' }).where).toBe('Airport pickup');
    expect(on(CHEAPO_WIFI, { kind: 'wifi', name: 'Ninja Wifi', where: 'Hotel reception desk' }).where).toBe('');
  });
});

describe('checkedFacts: the steps', () => {
  it('drops the number a page prints before a step (Nomad, live: "01 Install your eSIM")', () => {
    expect(on(NOMAD_JAPAN, { name: 'Nomad', setup: ['01 Install your eSIM', '2. Scan the QR code', 'Fly to the moon'] }).setup).toEqual(['Install your eSIM', 'Scan the QR code']);
  });
});

describe('checkedFacts: what to watch', () => {
  it('drops "renews by itself" for a setting the traveller may turn on, and keeps it for a pack that renews until cancelled', () => {
    // airalo.com, 2026-12-08: "With renewals, you can automatically renew your package ... turn renewals on and off".
    expect(on(AIRALO_JAPAN, { catches: ['auto_renew'] }).catches).toEqual([]);
    const sub = { ...AIRALO_JAPAN, text: 'Japan 20 GB, US$18 a month. The plan renews every month until you cancel.' };
    expect(on(sub, { catches: ['auto_renew'] }).catches).toEqual(['auto_renew']);
  });
  it('drops "install before flying" when the page only says the eSIM may be installed at any time', () => {
    expect(on(AIRALO_JAPAN, { catches: ['install_before'] }).catches).toEqual([]);
    const must = { ...AIRALO_JAPAN, text: 'Make sure to install your eSIM before you travel: it cannot be downloaded in China.' };
    expect(on(must, { catches: ['install_before'] }).catches).toEqual(['install_before']);
  });
  it('says a pack starts by itself when the page gives a time to activate it (Nomad: within 60 days of the purchase)', () => {
    expect(on(NOMAD_JAPAN, { name: 'Nomad', unlimited: false, dataGb: 20 }).catches).toEqual(['activate_by']);
    expect(on(AIRALO_JAPAN, {}).catches).toEqual([]);
  });
  it('keeps "slows after a cap" only when the page speaks of it, and a daily fee only for a price by the day', () => {
    const sim = { kind: 'local', name: 'Sakura Mobile', catches: ['throttled', 'daily_fee'] };
    expect(on(JAPAN_SIMS, sim).catches).toEqual(['throttled']);
    // tokyocheapo.com: "Up to 187 Mbps Unlimited, truly unlimited" is a speed, not a cap.
    expect(on(CHEAPO_WIFI, { kind: 'wifi', name: 'Ninja Wifi', perDay: true, catches: ['throttled'] }).catches).toEqual(['daily_fee']);
  });
  it('a local SIM in China is behind the firewall whatever the answer says, and waits for no registration the page does not print', () => {
    const sim = { kind: 'local', name: 'China Unicom', catches: ['registration_wait'] };
    expect(on(SHANGHAI_SIMS, sim, { code: 'cn' }).catches).toEqual(['firewall']);
  });
  it('says roaming on the home plan is data only when the carrier says so, and never promises SMS', () => {
    const home = { kind: 'home', name: 'GOMO', included: true, price: null, catches: ['plan_vintage'] };
    const got = checkedFacts(base(home), { pages: numbered(GOMO_PLANS, GOMO_BLOG_TH), home: HOME, code: 'th' });
    expect(got).toMatchObject({ number: 'kept', catches: ['plan_vintage', 'data_only'] });
    expect(on(GOMO_PLANS, home).catches).toEqual(['plan_vintage']);
  });
  it('never takes from the answer a catch only the checks may set', () => {
    expect(on(AIRALO_JAPAN, { catches: ['in_some_plans', 'data_only', 'activate_by', 'sale_price', 'plan_vintage'] }).catches).toEqual([]);
    // One the checks set earlier stays.
    expect(checkedFacts(base({ catches: ['sale_price'] }), { pages: numbered(AIRALO_JAPAN), home: HOME, code: 'jp', set: ['sale_price'] }).catches).toEqual(['sale_price']);
  });
});

describe('checkedFacts: a home plan that is not confirmed', () => {
  it('says nothing the page did not: no needs, no steps, no catches (China, 2026-12-08: "Unlocked phone", "Buy travel add-on", "Renews by itself")', () => {
    const claimed = { kind: 'home', name: 'GOMO', known: false, included: false, price: null, unlimited: false, number: 'kept', hotspot: 'yes', where: 'GOMO app',
      needs: ['unlocked_phone', 'app'], setup: ['Log in to GOMO app', 'Buy travel add-on'], catches: ['auto_renew'] };
    expect(on(GOMO_TRAVEL, claimed, { code: 'cn' })).toMatchObject({ number: 'unknown', hotspot: 'unknown', needs: [], setup: [], catches: [], where: 'GOMO app' });
    // What the checks found of the carrier's plans stays, so the page can say to look at the plan first.
    expect(checkedFacts(base(claimed), { pages: numbered(GOMO_TRAVEL), home: HOME, code: 'cn', set: ['in_some_plans'] }).catches).toEqual(['in_some_plans']);
  });
});

describe('checkedFacts', () => {
  it('reads an option with no page as one that proves nothing, and does not change what it is given', () => {
    const option = base({ number: 'kept', hotspot: 'yes', needs: ['app'], setup: ['Install eSIM'], catches: ['throttled'], where: 'Airalo app', src: 4 });
    const before = JSON.stringify(option);
    expect(checkedFacts(option, { pages: [], home: HOME, code: 'jp' })).toMatchObject({ number: 'unknown', hotspot: 'unknown', needs: ['esim_phone'], setup: [], catches: [], where: '' });
    expect(JSON.stringify(option)).toBe(before);
    expect(checkedFacts(option)).toMatchObject({ number: 'unknown', catches: [] });
  });
});
