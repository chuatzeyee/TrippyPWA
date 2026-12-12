// The Finnish pages (about, privacy, terms): block for block the same shape as the English ones, the
// same links and fact places, none of the owner's banned characters, and the legal sentences a
// translation must keep. The wording itself is for a Finnish reader to judge, not for this file.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import aboutEn from './about.en.js';
import aboutFi, { mount } from './about.fi.js';
import privacyEn from './privacy.en.js';
import privacyFi from './privacy.fi.js';
import termsEn from './terms.en.js';
import termsFi from './terms.fi.js';
import { sectionsHtml, factPlaces, validatePage } from '../content.js';
import { sitePageHtml } from '../site-page.js';
import { BANNED_GLYPHS, pageText, pageTexts, internalLinks, unknownPlaces, leftoverSyntax } from '../legal-test-kit.js';

const PAIRS = [['about', aboutEn, aboutFi], ['privacy', privacyEn, privacyFi], ['terms', termsEn, termsFi]];
const read = (path) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const count = (value) => (Array.isArray(value) ? value.length : 1);
const sorted = (list) => [...list].sort();

/** The shape of a page without its words: block types, and how many items, rows and lines each holds. */
function shape(page) {
  return page.sections.map((section) => ({
    id: section.id,
    blocks: section.blocks.map((block) => {
      if (block.type === 'list') return ['list', Boolean(block.ordered), block.items.map((item) => (typeof item === 'string' ? 0 : count(item.items ?? [])))];
      if (block.type === 'defs') return ['defs', block.rows.map((row) => count(row.text))];
      if (block.type === 'cards') return ['cards', block.items.length];
      if (block.type === 'faq') return ['faq', block.items.map((item) => count(item.a))];
      if (block.type === 'note') return ['note', Boolean(block.title), count(block.text)];
      if (block.type === 'custom') return ['custom', (block.html.match(/<(li|p|button|input|img|h3|h4|details)\b/g) ?? []).length];
      return [block.type];
    }),
  }));
}
const places = (page) => sorted(pageText(page).match(/\{\w+\}/g) ?? []);
const links = (page) => sorted(internalLinks(page).map((link) => `${link.page}/${link.section ?? ''}`));
const outside = (page) => sorted(pageText(page).match(/\]\((https?:|mailto:)[^)]*\)/g) ?? []);

describe.each(PAIRS)('the Finnish %s page', (pageId, english, finnish) => {
  it('can be drawn and has the English page\'s shape, block for block', () => {
    expect(validatePage(finnish)).toEqual([]);
    expect(count(finnish.intro)).toBe(count(english.intro));
    expect(shape(finnish)).toEqual(shape(english));
  });
  it('keeps every link and every fact place of the English page', () => {
    expect(links(finnish)).toEqual(links(english));
    expect(outside(finnish)).toEqual(outside(english));
    expect(places(finnish)).toEqual(places(english));
    expect(unknownPlaces(finnish)).toEqual([]);
    expect(leftoverSyntax(finnish)).toEqual([]);
  });
  it('holds none of the banned characters, in its words or in its source', () => {
    for (const line of pageTexts(finnish)) expect(line, line).not.toMatch(BANNED_GLYPHS);
    expect(read(`./${pageId}.fi.js`)).not.toMatch(BANNED_GLYPHS);
    expect(sitePageHtml({ pageId, page: finnish, language: 'fi', info: { country: 'Singapore', siteUrl: 'https://example.test/' } })).not.toMatch(BANNED_GLYPHS);
  });
  it('still reads when the owner has supplied no contact yet', () => {
    const html = sectionsHtml(finnish, { places: factPlaces({}, () => 'Yhteystiedot julkaistaan tässä ennen palvelun avaamista') });
    const after = [...html.matchAll(/<span class="site-pending">[^<]*<\/span>(.{0,12})/g)].map((match) => match[1]);
    expect(after.length).toBeGreaterThan(2);
    for (const tail of after) expect(tail).toMatch(/^(\.|<\/(p|dd)>)/);
  });
});

describe('the Finnish legal texts', () => {
  const section = (page, id) => pageText(page.sections.find((entry) => entry.id === id));
  it('say that the English text governs', () => {
    expect(section(privacyFi, 'changes')).toMatch(/englanninkielinen teksti on ratkaiseva/);
    expect(section(termsFi, 'general')).toMatch(/englanninkielinen teksti on ratkaiseva/);
  });
  it('name the statutes by their official English names', () => {
    expect(pageText(privacyFi)).toContain('Personal Data Protection Act 2012');
    expect(pageText(privacyFi)).toContain('Personal Data Protection Commission');
    for (const name of ['Personal Data Protection Act 2012', 'Consumer Protection (Fair Trading) Act 2003', 'Unfair Contract Terms Act 1977']) expect(section(termsFi, 'liability')).toContain(name);
    expect(section(termsFi, 'general')).toContain('Contracts (Rights of Third Parties) Act 2001');
    expect(section(termsFi, 'governing-law')).toContain('Small Claims Tribunals');
  });
  it('keep the figures of the English texts', () => {
    const figures = (page) => sorted(pageText(page).match(/\d+/g) ?? []);
    expect(figures(privacyFi)).toEqual(figures(privacyEn));
    expect(figures(termsFi)).toEqual(figures(termsEn));
  });
  /** The row that stands where the English page has the row with this term. */
  const twin = (page, id, term) => {
    const rows = (from) => from.sections.find((entry) => entry.id === id).blocks.flatMap((block) => block.rows ?? []);
    return pageText(rows(page)[rows(privacyEn).findIndex((entry) => entry.term === term)]);
  };
  it('carry the mobile carrier and plan, and what a request for SIM and data options sends', () => {
    const profile = twin(privacyFi, 'what-we-collect', 'Profile');
    expect(profile).toContain('passin maa, matkapuhelinoperaattori ja liittymä sekä');
    expect(profile).toContain('verkkovierailun vertaaminen');
    expect(profile).toContain('SIM and data');
    expect(profile).toContain('matkalle kutsumasi henkilöt näkevät ne');
    const sent = twin(privacyFi, 'ai-models', 'When you ask for SIM and data options');
    for (const fact of ['Kohdemaa', 'matkan kuukausi ja pituus', 'matkustajien määrä', 'julkisten verkkosivujen teksti', 'operaattori, liittymä ja kotimaasi']) expect(sent, fact).toContain(fact);
    expect(twin(privacyFi, 'service-providers', 'Google Gemini')).toContain('operaattorin, liittymän ja kotimaasi');
    const search = twin(privacyFi, 'service-providers', 'Serper and Tavily');
    expect(search).toContain('Verkkohaku, kun pyydät SIM- ja datavaihtoehtoja');
    expect(search).toContain('kohdemaan ja matkan vuoden');
    expect(search).not.toContain('kotimaa');
    expect(twin(privacyFi, 'consent', 'Optional')).toContain('matkapuhelinoperaattori ja liittymä');
    expect(twin(privacyFi, 'withdrawal', 'In the app')).toContain('tyhjennä matkapuhelinoperaattori ja liittymä');
    expect(twin(privacyFi, 'withdrawal', 'Our holding your mobile carrier and plan')).toContain('kunnes tarkistat sen uudelleen tai poistat matkan');
    expect(section(privacyFi, 'transfer')).toContain('verkkohakupalvelut saavat kohdemaan');
    expect(twin(privacyFi, 'on-device', 'Profile summary')).not.toMatch(/operaattori|liittymä/);
  });
  it('carry the calendar link and the iCloud Calendar connection', () => {
    const link = twin(privacyFi, 'what-we-collect', 'Calendar link');
    for (const fact of ['Satunnainen koodi', 'Set up my calendar', 'kirjautumatta', 'Varausnumerot jätetään pois, ellet kytke niitä päälle', 'kunnes nollaat linkin tai poistat sen käytöstä']) expect(link, fact).toContain(fact);
    const connection = twin(privacyFi, 'what-we-collect', 'iCloud Calendar connection');
    for (const fact of ['sovelluskohtainen salasana', 'Connect iCloud Calendar', 'Trippy-nimiseen kalenteriin', 'ei rajoitu kalentereihin', 'tallennetaan salattuna', 'kun katkaiset yhteyden tai poistat tilisi', 'account.apple.com']) expect(connection, fact).toContain(fact);
    const apple = twin(privacyFi, 'service-providers', 'Apple, for iCloud Calendar');
    for (const fact of ['vain jos yhdistät iCloud-kalenterin', 'varausnumeroineen', 'kirjautumistietoina']) expect(apple, fact).toContain(fact);
    expect(section(privacyFi, 'service-providers')).toContain('esimerkiksi Applen Kalenteri tai Google Kalenteri, hakee matkatapahtumasi linkistä');
    expect(twin(privacyFi, 'withdrawal', 'In the app')).toContain('Poista kalenterilinkki käytöstä tai katkaise iCloud-kalenterin yhteys');
    expect(twin(privacyFi, 'retention', 'What it removes')).toContain('Kalenterilinkkisi sekä iCloud-kalenterin yhteytesi');
    expect(twin(privacyFi, 'shared-links', 'A calendar link')).toContain('Linkki ei vanhene');
    expect(section(privacyFi, 'transfer')).toContain('lähetetään Applelle');
    expect(section(termsFi, 'third-parties')).toContain('Apple säilyttää Trippy-kalenteria omalla iCloud-tililläsi');
    expect(pageText(privacyFi)).not.toContain('ei ole omia salasanoja');
  });
  it('carry the consent and withdrawal clauses in the established Finnish terms', () => {
    expect(section(privacyFi, 'consent')).toMatch(/suostumu/);
    expect(section(privacyFi, 'consent')).toMatch(/Oletettu suostumus/);
    expect(privacyFi.sections.find((entry) => entry.id === 'withdrawal').heading).toBe('Suostumuksen peruuttaminen');
    expect(pageText(privacyFi)).toMatch(/Emme myy henkilötietoja/);
  });
});

describe('the Finnish About page\'s own blocks', () => {
  it('passes the sample plan in Finnish to the page and to its mount', () => {
    const html = sitePageHtml({ pageId: 'about', page: aboutFi, language: 'fi', info: { country: 'Singapore', siteUrl: 'https://example.test/' } });
    expect(html).toContain('Kioto, 3 päivää huhtikuussa');
    expect(html).toContain('Tyypillinen sää');
    expect(html).not.toContain('Typical weather:');
    expect(html).not.toContain('Partly cloudy');
    expect(typeof mount).toBe('function');
  });
});
