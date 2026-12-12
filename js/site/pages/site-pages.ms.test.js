// The Bahasa Melayu pages against the English ones: block for block the same structure, the same
// links, facts and emphasis counts, and none of the characters the owner bans from text a user sees.
import { describe, it, expect } from 'vitest';
import aboutEn from './about.en.js';
import aboutMs from './about.ms.js';
import privacyEn from './privacy.en.js';
import privacyMs from './privacy.ms.js';
import termsEn from './terms.en.js';
import termsMs from './terms.ms.js';
import { validatePage } from '../content.js';
import { BANNED_GLYPHS, pageText, pageTexts, internalLinks, unknownPlaces, leftoverSyntax } from '../legal-test-kit.js';

const PAGES = [['about', aboutEn, aboutMs], ['privacy', privacyEn, privacyMs], ['terms', termsEn, termsMs]];

/** The structure of a value with every string replaced by '', so two languages can be compared. */
const shape = (value) => {
  if (typeof value === 'string') return '';
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, key === 'id' || key === 'type' ? inner : shape(inner)]));
  return value;
};
const count = (text, pattern) => (text.match(pattern) ?? []).length;
// A custom block is markup: compare it by its tags, which are the same in both languages.
const withoutCustom = (page) => ({ ...page, sections: page.sections.map((section) => ({ ...section, blocks: section.blocks.filter((block) => block.type !== 'custom') })) });
const customTags = (page) => page.sections.flatMap((section) => section.blocks).filter((block) => block.type === 'custom').map((block) => (block.html.match(/<[a-z0-9]+/g) ?? []).join(''));

describe.each(PAGES)('%s in Bahasa Melayu', (pageId, english, malay) => {
  it('draws, and has the structure of the English page block for block', () => {
    expect(validatePage(malay)).toEqual([]);
    expect(shape(malay)).toEqual(shape(english));
    expect(customTags(malay)).toEqual(customTags(english));
  });
  it('keeps every link target and every emphasis', () => {
    const en = pageText(english);
    const ms = pageText(malay);
    expect(internalLinks(malay).map((link) => `${link.page}/${link.section}`).sort()).toEqual(internalLinks(english).map((link) => `${link.page}/${link.section}`).sort());
    expect([...ms.matchAll(/\]\((https?:[^)]+)\)/g)].map((match) => match[1]).sort()).toEqual([...en.matchAll(/\]\((https?:[^)]+)\)/g)].map((match) => match[1]).sort());
    expect(count(ms, /\*\*/g)).toBe(count(en, /\*\*/g));
    for (const place of ['operator', 'contactEmail', 'dpoEmail', 'siteUrl']) expect(count(ms, new RegExp(`\\{${place}\\}`, 'g')), place).toBe(count(en, new RegExp(`\\{${place}\\}`, 'g')));
    expect(unknownPlaces(withoutCustom(malay))).toEqual([]);
    expect(leftoverSyntax(withoutCustom(malay))).toEqual([]);
  });
  it('holds none of the banned characters', () => {
    for (const line of pageTexts(malay)) expect(line, line.slice(0, 80)).not.toMatch(BANNED_GLYPHS);
  });
});

describe('the legal texts in Bahasa Melayu', () => {
  it('say that the English text governs, and name each statute with its official English name', () => {
    const governs = /Jika terjemahan berbeza daripada teks bahasa Inggeris, teks bahasa Inggeris yang terpakai\./;
    expect(pageText(privacyMs.sections.find((section) => section.id === 'changes'))).toMatch(governs);
    expect(pageText(termsMs.sections.find((section) => section.id === 'general'))).toMatch(governs);
    expect(pageText(privacyMs)).toContain('Akta Perlindungan Data Peribadi 2012 (Personal Data Protection Act 2012)');
    for (const name of ['Personal Data Protection Act 2012', 'Consumer Protection (Fair Trading) Act 2003', 'Unfair Contract Terms Act 1977', 'Contracts (Rights of Third Parties) Act 2001']) expect(pageText(termsMs)).toContain(`(${name})`);
  });
  /** The row that stands where the English page has the row with this term. */
  const twin = (page, id, term) => {
    const rows = (from) => from.sections.find((entry) => entry.id === id).blocks.flatMap((block) => block.rows ?? []);
    return pageText(rows(page)[rows(privacyEn).findIndex((entry) => entry.term === term)]);
  };
  it('carry the mobile carrier and plan, and what a request for SIM and data options sends', () => {
    const section = (id) => pageText(privacyMs.sections.find((entry) => entry.id === id));
    const profile = twin(privacyMs, 'what-we-collect', 'Profile');
    expect(profile).toContain('kewarganegaraan pasport, syarikat telekomunikasi dan pelan mudah alih anda, dan sama ada');
    expect(profile).toContain('perayauan (roaming) pada pelan anda sendiri');
    expect(profile).toContain('pilihan SIM dan data (SIM and data)');
    expect(profile).toContain('orang yang anda jemput ke perjalanan itu boleh melihatnya');
    const sent = twin(privacyMs, 'ai-models', 'When you ask for SIM and data options');
    for (const fact of ['Negara destinasi', 'bulan dan tempoh perjalanan', 'bilangan pengembara', 'halaman web awam', 'pelan mudah alih dan negara tempat tinggal anda']) expect(sent, fact).toContain(fact);
    expect(twin(privacyMs, 'service-providers', 'Google Gemini')).toContain('pelan mudah alih dan negara tempat tinggal anda');
    const search = twin(privacyMs, 'service-providers', 'Serper and Tavily');
    expect(search).toContain('Carian web, apabila anda meminta pilihan SIM dan data');
    expect(search).toContain('negara destinasi dan tahun perjalanan');
    expect(search).not.toContain('negara tempat tinggal');
    expect(twin(privacyMs, 'consent', 'Optional')).toContain('syarikat telekomunikasi dan pelan mudah alih');
    expect(twin(privacyMs, 'withdrawal', 'In the app')).toContain('kosongkan syarikat telekomunikasi dan pelan mudah alih anda');
    expect(twin(privacyMs, 'withdrawal', 'Our holding your mobile carrier and plan')).toContain('sehingga anda menyemaknya semula atau memadam perjalanan itu');
    expect(section('transfer')).toContain('perkhidmatan carian web menerima negara destinasi');
    expect(twin(privacyMs, 'on-device', 'Profile summary')).not.toMatch(/telekomunikasi|pelan mudah alih/);
  });
  it('carry the calendar link and the iCloud Calendar connection', () => {
    const section = (page, id) => pageText(page.sections.find((entry) => entry.id === id));
    const link = twin(privacyMs, 'what-we-collect', 'Calendar link');
    for (const fact of ['Kod rawak', 'Set up my calendar (sediakan kalendar saya)', 'tanpa log masuk', 'Nombor rujukan tempahan tidak disertakan melainkan anda menghidupkannya', 'sehingga anda menetapkan semula pautan itu atau mematikannya']) expect(link, fact).toContain(fact);
    const connection = twin(privacyMs, 'what-we-collect', 'iCloud Calendar connection');
    for (const fact of ['kata laluan khusus aplikasi', 'Connect iCloud Calendar (sambungkan Kalendar iCloud)', 'kalendar bernama Trippy', 'tidak terhad kepada kalendar', 'disimpan dalam bentuk tersulit', 'apabila anda memutuskan sambungan atau memadam akaun anda', 'account.apple.com']) expect(connection, fact).toContain(fact);
    const apple = twin(privacyMs, 'service-providers', 'Apple, for iCloud Calendar');
    for (const fact of ['hanya jika anda menyambungkan Kalendar iCloud', 'nombor rujukan tempahannya', 'sebagai log masuk ke Apple']) expect(apple, fact).toContain(fact);
    expect(section(privacyMs, 'service-providers')).toContain('contohnya Apple Calendar atau Google Calendar, mengambil acara perjalanan anda daripada pautan itu');
    expect(twin(privacyMs, 'withdrawal', 'In the app')).toContain('Matikan pautan kalendar, atau putuskan sambungan Kalendar iCloud');
    expect(twin(privacyMs, 'retention', 'What it removes')).toContain('Pautan kalendar anda, dan sambungan Kalendar iCloud anda');
    expect(twin(privacyMs, 'shared-links', 'A calendar link')).toContain('Pautan ini tidak luput');
    expect(section(privacyMs, 'transfer')).toContain('dihantar kepada Apple');
    expect(section(termsMs, 'third-parties')).toContain('Apple menyimpan kalendar Trippy dalam akaun iCloud anda sendiri');
    expect(pageText(privacyMs)).not.toContain('tidak pernah melihat atau menyimpan kata laluan.');
  });
  it('leave a pending contact at the end of its sentence or alone in its row', () => {
    for (const page of [privacyMs, termsMs, aboutMs]) {
      for (const line of pageTexts(withoutCustom(page))) {
        for (const match of line.matchAll(/\{(operator|contactEmail|dpoEmail)\}(.?)/g)) expect(match[2], line.slice(0, 80)).toMatch(/^\.?$/);
      }
    }
  });
});
