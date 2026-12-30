// Location and Directions in the glasses plugin, as the privacy policy tells them: the same places
// in all four languages. The position leaves the phone only on a press for a route, a start or
// public transport directions, and it has three recipients behind Trippy's server: Geoapify, Google
// (Routes API) and Transitous. The old flat promise ("never sent to Trippy") and the later one
// ("in one case only", from before public transport on the glasses) are gone from each language.
import { describe, it, expect } from 'vitest';
import en from './privacy.en.js';
import fi from './privacy.fi.js';
import ms from './privacy.ms.js';
import zh from './privacy.zh-Hans.js';
import { BANNED_GLYPHS, pageText, pageTexts } from '../legal-test-kit.js';

const PAGES = { en, fi, ms, 'zh-Hans': zh };
const OLD = [
  'Trippy does not ask your device where you are', 'Trippy ei kysy laitteeltasi', 'Trippy tidak bertanya kepada peranti anda', 'Trippy 不会向你的设备查询',
  'never sent to Trippy, never stored and never logged', 'eikä sijaintia koskaan lähetetä Trippylle', 'tidak sekali-kali dihantar kepada Trippy', '位置从不发送给 Trippy',
  'and our servers never ask', 'ja palvelimemme eivät koskaan kysy', 'dan pelayan kami tidak sekali-kali bertanya', '和我们的服务器从不向你的设备',
  'in one case only', 'vain yhdessä tapauksessa', 'dalam satu keadaan sahaja', '只在一种情况下',
  'the walking route service (Geoapify)', 'kävelyreittipalvelua (Geoapify)', 'perkhidmatan laluan berjalan kaki (Geoapify)', '步行路线服务（Geoapify）',
];
// Who receives a position behind Trippy's server, as each language must name them.
const RECIPIENTS = ['Geoapify', 'Google', 'Routes API', 'Transitous'];
const TWO_DAYS = { en: 'for up to two days', fi: 'enintään kaksi päivää', ms: 'sehingga dua hari', 'zh-Hans': '最多保留两天' };
const OWN_TERMS = { en: 'under its own terms', fi: 'omien ehtojensa mukaisesti', ms: 'di bawah termanya sendiri', 'zh-Hans': '按 Google 自己的条款' };
const PLACES = ['what-we-collect', 'consent', 'withdrawal', 'retention', 'service-providers', 'shared-links', 'transfer'];
const section = (page, id) => page.sections.find((entry) => entry.id === id);
const lineOf = (page, id, word) => pageTexts(section(page, id)).filter((line) => line.includes(word));

describe('privacy policy, Location and Directions in the glasses plugin', () => {
  it('English says who asks, when the position leaves the phone, who receives it and what is kept', () => {
    const collect = pageText(section(en, 'what-we-collect'));
    for (const fact of [
      'The Trippy website asks your device where you are in one place only: the Rides map of a theme park stop', 'Your browser asks your permission first', 'neither stores nor logs them', 'Closing the map ends the reading',
      'only after you switch Location on in the plugin', 'through the Even app', 'works out the distance on the phone',
      'The position leaves the phone only when you have also switched Directions on in the plugin and you press on the glasses for a route, for the start of a planned ride or for public transport directions',
      'For a walking or driving route, and to look a place up, the function passes them to Geoapify', 'OpenStreetMap',
      'For public transport directions it passes them to Google (Routes API), and to Transitous, a community timetable service, when Google gives no route',
      'does not store or log either position', 'no name, account, link or phone address',
      'Transitous says it keeps request logs, which include the start and the end of what you asked for, for up to two days',
      'Google processes what it receives under its own terms',
      'Geoapify says it generally keeps the data of a successful request for no longer than 24 hours', 'While the Route page is open on the glasses',
      'the name of that boarding point as your plan gives it and its kind of transport in place of the position of the stop',
      'those readings stay on the phone', 'never a position', 'under Even Realities\' own privacy policy',
    ]) expect(collect, fact).toContain(fact);
    const consent = pageText(section(en, 'consent'));
    for (const fact of ['Location is off until you switch it on', 'Directions is off until you switch it on', 'it needs Location', 'Switching it on sends nothing', 'only when you tap Ask on the Route page or the Transit page of the glasses, or a route or Find on the Start page, where the footer says Sends position', 'never in the background', 'Location in the glasses plugin and Directions in the glasses plugin']) expect(consent, fact).toContain(fact);
    expect(pageText(section(en, 'withdrawal'))).toContain('Switch Directions or Location off on the page of the Trippy plugin in the Even app');
    expect(pageText(section(en, 'shared-links'))).toContain('whether you chose Celsius or Fahrenheit');
  });

  it('English names Geoapify among the providers, and the one-day count where data is kept', () => {
    const rows = section(en, 'service-providers').blocks.flatMap((block) => block.rows ?? []);
    const at = rows.findIndex((row) => row.term === 'Geoapify');
    expect(rows[at - 1].term).toBe('OSRM public router');
    expect(pageText(rows[at - 1])).toContain('Walking directions when you edit an activity');
    const geoapify = pageText(rows[at]);
    for (const fact of ['Walking and driving routes for the glasses plugin, worked out from OpenStreetMap data, only when you ask for one with Directions on', 'Two sets of map coordinates: where your phone is and where the stop is. No name, account, link or phone address.']) expect(geoapify, fact).toContain(fact);
    expect(rows[at + 1].term).toBe('Google Routes');
    for (const fact of ['Public transport directions for the glasses plugin, only when you ask for them with Directions on', 'Two sets of map coordinates: where your phone is and where the stop is. No name, account, link or phone address.', 'under its own terms']) expect(pageText(rows[at + 1]), fact).toContain(fact);
    expect(rows[at + 2].term).toBe('Transitous');
    for (const fact of ['only when you ask for them with Directions on and Google gives no route', 'The same two sets of map coordinates', 'request logs, which include the start and the end of what you asked for, for up to two days']) expect(pageText(rows[at + 2]), fact).toContain(fact);
    expect(pageText(rows.find((row) => row.term === 'Supabase'))).toMatch(/, and a count of route requests kept for one day\.?$/);
    expect(lineOf(en, 'retention', 'One day.')).toEqual(['One day. It holds the account and the time, never a position.']);
  });

  it('English says in the transfers section that a phone position can go abroad, and where to', () => {
    const transfer = pageText(section(en, 'transfer'));
    for (const fact of [
      'the route services of the glasses plugin (Geoapify, Google and Transitous)',
      'If you ask on the glasses for a route, a start or public transport directions with Directions on, the map coordinates include the position of your phone at that moment',
      'Geoapify, which says its services are hosted in data centres in the European Union',
      'For public transport directions it goes to Google, and to Transitous, a community service, when Google gives no route',
      'We rely on the transfer being necessary to do what you asked Trippy to do',
    ]) expect(transfer, fact).toContain(fact);
    expect(transfer).not.toContain('venue names and map coordinates only');
  });

  it.each(Object.keys(PAGES))('%s: the transfers section names Geoapify twice and Directions', (lang) => {
    const transfer = pageText(section(PAGES[lang], 'transfer'));
    expect(transfer.split('Geoapify').length).toBeGreaterThanOrEqual(3);
    expect(transfer).toContain('Directions');
    expect(pageText(section(PAGES[lang], 'what-we-collect'))).toContain('Route');
  });

  it.each(Object.keys(PAGES))('%s: Google (Routes API) and Transitous stand beside Geoapify wherever a position is said to go', (lang) => {
    const page = PAGES[lang];
    const collect = pageText(section(page, 'what-we-collect'));
    for (const name of [...RECIPIENTS, TWO_DAYS[lang], OWN_TERMS[lang]]) expect(collect, name).toContain(name);
    expect(pageText(section(page, 'consent'))).toContain('Transit');
    const terms = section(page, 'service-providers').blocks.flatMap((block) => block.rows ?? []).map((row) => row.term);
    const at = terms.indexOf('Geoapify');
    expect(terms.slice(at, at + 3)).toEqual(['Geoapify', 'Google Routes', 'Transitous']);
    const providers = pageText(section(page, 'service-providers'));
    for (const name of [TWO_DAYS[lang], OWN_TERMS[lang]]) expect(providers, name).toContain(name);
    const transfer = pageText(section(page, 'transfer'));
    expect(transfer).toMatch(/Geoapify(, |、)Google/);
    expect(transfer.split('Transitous').length).toBeGreaterThanOrEqual(3);
  });

  it.each(Object.keys(PAGES))('%s: the old sentences are gone and the facts are named where they belong', (lang) => {
    const page = PAGES[lang];
    const whole = pageText(page);
    for (const old of OLD) expect(whole, old).not.toContain(old);
    for (const id of ['what-we-collect', 'consent', 'withdrawal']) {
      const text = pageText(section(page, id));
      for (const name of ['Location', 'Directions', 'Even']) expect(text, `${id} ${name}`).toContain(name);
    }
    const collect = pageText(section(page, 'what-we-collect'));
    for (const name of ['Even Realities', 'Geoapify', 'OpenStreetMap', '24']) expect(collect, name).toContain(name);
    const consent = pageText(section(page, 'consent'));
    for (const name of ['Ask', 'Route']) expect(consent, name).toContain(name);
    const providers = pageText(section(page, 'service-providers'));
    for (const name of ['Geoapify', 'OpenStreetMap', 'Directions']) expect(providers, name).toContain(name);
    expect(whole).toMatch(/Fahrenheit|fahrenheit|华氏/);
    for (const line of pageTexts(page)) expect(line, line).not.toMatch(BANNED_GLYPHS);
  });

  it.each(Object.keys(PAGES))('%s: holds as many lines as the English page in each place that changed', (lang) => {
    for (const id of PLACES) expect(pageTexts(section(PAGES[lang], id)).length, id).toBe(pageTexts(section(en, id)).length);
  });
});
