// The English privacy policy: well formed for the frame, in the owner's copy rules, and complete
// against the data audit (every provider named, every section the PDPA calls for present).
import { describe, it, expect } from 'vitest';
import page from './privacy.en.js';
import terms from './terms.en.js';
import { validatePage, sectionsHtml, factPlaces } from '../content.js';
import { BANNED_GLYPHS, BANNED_WORDS, pageText, pageTexts, sectionIds, internalLinks, unknownPlaces, leftoverSyntax } from '../legal-test-kit.js';

const text = pageText(page);
const section = (id) => pageText(page.sections.find((entry) => entry.id === id));
/** One definition row of a section, found by its term. */
const row = (id, term) => pageText(page.sections.find((entry) => entry.id === id).blocks.flatMap((block) => block.rows ?? []).find((entry) => entry.term === term));

describe('privacy policy, English', () => {
  it('can be drawn in full by the frame', () => {
    expect(validatePage(page)).toEqual([]);
    expect(page.title).toBe('Privacy policy');
  });

  it('starts with the summary and has the sections the PDPA calls for', () => {
    const ids = sectionIds(page);
    expect(ids[0]).toBe('at-a-glance');
    for (const id of [
      'who-we-are', 'data-protection-contact', 'what-we-collect', 'ai-models', 'other-people', 'consent', 'withdrawal',
      'access-and-correction', 'accuracy', 'protection', 'retention', 'service-providers', 'transfer',
      'shared-links', 'on-device', 'booking-links', 'children', 'breach', 'changes', 'complaints',
    ]) expect(ids, id).toContain(id);
  });

  it('holds none of the banned characters or words', () => {
    for (const line of pageTexts(page)) {
      expect(line, line).not.toMatch(BANNED_GLYPHS);
      expect(line, line).not.toMatch(BANNED_WORDS);
    }
  });

  it('names every third party of the data audit', () => {
    for (const name of [
      'Supabase', 'Google', 'Gemini', 'Mistral', 'Serper', 'Tavily', 'Wikimedia', 'Wikipedia', 'Wikidata', 'Openverse',
      'Pexels', 'Mapillary', 'Overpass', 'OpenStreetMap', 'Photon', 'Komoot', 'Open-Meteo', 'OSRM', 'Google Fonts',
      'flagcdn.com', 'Aviasales', 'Booking.com', 'Trip.com', 'Skyscanner', 'Google Search', 'Google Maps', 'Rome2Rio', 'GitHub Pages', 'Apple', 'iCloud', 'Apple Calendar', 'Google Calendar',
    ]) expect(section('service-providers'), name).toContain(name);
  });

  it('takes the operator and the contacts from the site facts, never from its own text', () => {
    expect(section('who-we-are')).toContain('{operator}');
    expect(section('who-we-are')).toContain('{contactEmail}');
    expect(section('data-protection-contact')).toContain('{dpoEmail}');
    expect(unknownPlaces(page)).toEqual([]);
    expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/); // no address written into the policy
    expect(leftoverSyntax(page)).toEqual([]);
  });

  it('still reads when the owner has supplied no contact yet', () => {
    const html = sectionsHtml(page, { places: factPlaces({}, () => 'Contact details will be published here before launch') });
    // A pending fact stands at the end of its sentence or alone in a definition, never in the middle of one.
    const after = [...html.matchAll(/<span class="site-pending">[^<]*<\/span>(.{0,12})/g)].map((match) => match[1]);
    expect(after.length).toBeGreaterThan(3);
    for (const tail of after) expect(tail).toMatch(/^(\.|<\/p>)/);
  });

  it('says what the PDPA requires on consent, withdrawal, access, breaches and transfers', () => {
    expect(text).toContain('Personal Data Protection Act 2012');
    expect(section('consent')).toMatch(/deemed consent/i);
    expect(section('consent')).toMatch(/Optional/);
    expect(section('withdrawal')).toMatch(/reasonable notice/);
    expect(section('withdrawal')).toMatch(/requires or permits/);
    expect(section('access-and-correction')).toMatch(/within 30 days/);
    expect(section('access-and-correction')).toMatch(/do not charge a fee/);
    expect(section('breach')).toMatch(/3 calendar days/);
    expect(section('breach')).toMatch(/500 people/);
    expect(section('transfer')).toMatch(/comparable/);
    expect(section('retention')).toMatch(/You delete your account yourself, in the app/);
    expect(section('withdrawal')).toMatch(/by deleting the data in question or by deleting your account/);
    expect(section('complaints')).toContain('https://www.pdpc.gov.sg/');
    expect(section('changes')).toMatch(/English text governs/);
    expect(text).toMatch(/do not sell personal data/i);
  });

  it('lists the mobile carrier and plan with the profile, and says where a trip keeps them', () => {
    const profile = row('what-we-collect', 'Profile');
    expect(profile).toContain('passport nationality, mobile carrier and plan, and whether');
    expect(profile).toContain('The mobile carrier and plan can also be entered on a trip page.');
    expect(profile).toContain('comparing roaming on your own plan with other ways to get mobile data on a trip');
    expect(profile).toContain('saved with that trip, where the people you invited to it can see them');
    expect(row('consent', 'Optional')).toContain("companions' passports, mobile carrier and plan, dietary needs");
    expect(row('withdrawal', 'In the app')).toContain('clear your mobile carrier and plan');
    expect(row('withdrawal', 'Our holding your mobile carrier and plan')).toContain('until you check it again or delete the trip');
    // The summary kept in the browser holds neither (js/data/profile-cache.js).
    expect(row('on-device', 'Profile summary')).not.toMatch(/carrier/);
  });

  it('says what a request for SIM and data options sends to the search services and to the AI model', () => {
    const sent = row('ai-models', 'When you ask for SIM and data options');
    for (const fact of ['destination country', 'the month and length of the trip', 'the number of travellers', 'public web pages', 'the carrier, the plan and your home country']) expect(sent, fact).toContain(fact);
    const gemini = row('service-providers', 'Google Gemini');
    expect(gemini).toContain('reads web pages for SIM and data options');
    for (const fact of ['For SIM and data options, the destination country', 'the text of public web pages', 'the carrier, the plan and your home country']) expect(gemini, fact).toContain(fact);
    const search = row('service-providers', 'Serper and Tavily');
    expect(search).toContain('Web search, when you ask for SIM and data options');
    expect(search).toContain('the destination country and the year of the trip');
    expect(search).toContain('the carrier and the plan');
    expect(search).not.toContain('home country'); // the searches never name it
    expect(section('consent')).toContain('a request for alternatives or a request for SIM and data options');
    expect(section('transfer')).toContain('the web search services receive the destination country and, if you gave them, your mobile carrier and plan');
    // Who you are still goes to no model.
    expect(section('ai-models')).toContain('Your name, your email address, your account id, your passport nationality and your booking references are not part of what Trippy sends to an AI model.');
  });

  it('says truthfully which password Trippy holds', () => {
    expect(text).not.toMatch(/never sees or stores one|has no passwords of its own/);
    const glance = section('at-a-glance');
    expect(glance).toContain('Trippy has no password of its own for signing in');
    expect(glance).toContain('The one exception is an Apple app-specific password');
    expect(section('protection')).toContain('**No sign-in password held by Trippy:**');
    expect(section('protection')).toContain('It is stored encrypted');
    expect(terms.sections.find((entry) => entry.id === 'account').blocks[0].text).toContain('Trippy has no password of its own for signing in');
  });

  it('lists the calendar link: what it is, who can read it, and when it ends', () => {
    const link = row('what-we-collect', 'Calendar link');
    for (const fact of ['A random code', 'Set up my calendar', 'without signing in', 'Anyone who has the link can read them', 'Booking references are left out unless you switch them on', 'until you reset the link or turn it off']) expect(link, fact).toContain(fact);
    expect(row('retention', 'Calendar link')).toContain('You reset it, turn it off or delete your account');
    expect(row('withdrawal', 'The calendar link')).toContain('goes empty');
    expect(row('shared-links', 'A calendar link')).toContain('It does not expire');
    expect(section('service-providers')).toContain('for example Apple Calendar or Google Calendar, fetches your trip events from the link');
  });

  it('lists the iCloud Calendar connection: what Apple receives, how the password is kept and how to remove it', () => {
    const connection = row('what-we-collect', 'iCloud Calendar connection');
    for (const fact of [
      'Your Apple ID email address and an app-specific password', 'Connect iCloud Calendar', 'a calendar named Trippy in your iCloud account',
      'An app-specific password is not limited to calendars', 'iCloud mail and contacts', 'Never give Trippy the main password of your Apple Account',
      'stored encrypted', 'deleted when you disconnect or delete your account', '[account.apple.com](https://account.apple.com)',
    ]) expect(connection, fact).toContain(fact);
    const apple = row('service-providers', 'Apple, for iCloud Calendar');
    for (const fact of ['only if you connect iCloud Calendar', 'The trip events written to that calendar', 'booking references', 'Your Apple ID and app-specific password, sent as the sign-in to Apple']) expect(apple, fact).toContain(fact);
    expect(row('service-providers', 'Supabase')).toContain('the calendar link, an iCloud Calendar connection with its encrypted password');
    expect(row('retention', 'iCloud Calendar connection, with your Apple ID and the app-specific password')).toContain('You disconnect or delete your account');
    expect(row('withdrawal', 'In the app')).toContain('Turn off the calendar link, or disconnect iCloud Calendar, in Settings, under Calendar.');
    expect(row('withdrawal', 'The iCloud Calendar connection')).toContain('until you remove it at account.apple.com');
    expect(row('retention', 'What it removes')).toContain('Your calendar link, and your iCloud Calendar connection');
    expect(row('retention', 'What it cannot remove')).toContain('The Trippy calendar in your iCloud account');
    expect(row('consent', 'Optional')).toContain('the calendar link, the iCloud Calendar connection, notifications, Location in the glasses plugin and Directions in the glasses plugin');
    expect(section('consent')).toContain('you tick a box to agree that Trippy stores your app-specific password');
    expect(section('transfer')).toContain('go to Apple, whose systems can be outside Singapore');
    expect(row('on-device', 'iCloud Calendar marker')).toContain('You disconnect or sign out');
    // No AI model receives any of it.
    expect(section('ai-models')).not.toMatch(/Apple|iCloud/);
  });

  it('links only to sections that exist', () => {
    const pages = { privacy: sectionIds(page), terms: sectionIds(terms) };
    for (const link of internalLinks(page)) {
      expect(Object.keys(pages), JSON.stringify(link)).toContain(link.page);
      if (link.section) expect(pages[link.page], JSON.stringify(link)).toContain(link.section);
    }
  });

  it('uses rows that read on a phone, never a table that scrolls sideways', () => {
    const blocks = page.sections.flatMap((entry) => entry.blocks);
    expect(blocks.filter((entry) => entry.type === 'table')).toEqual([]);
    for (const block of blocks.filter((entry) => entry.type === 'defs')) {
      for (const row of block.rows) for (const line of [].concat(row.text)) expect(line, row.term).not.toMatch(/undefined/);
    }
  });
});
