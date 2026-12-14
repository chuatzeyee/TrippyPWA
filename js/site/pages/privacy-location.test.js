// Location in the glasses plugin, as the privacy policy tells it: the same five places in all four
// languages, and the old flat sentence ("does not ask your device where you are") gone from each.
import { describe, it, expect } from 'vitest';
import en from './privacy.en.js';
import fi from './privacy.fi.js';
import ms from './privacy.ms.js';
import zh from './privacy.zh-Hans.js';
import { BANNED_GLYPHS, pageText, pageTexts } from '../legal-test-kit.js';

const PAGES = { en, fi, ms, 'zh-Hans': zh };
const OLD = ['Trippy does not ask your device where you are', 'Trippy ei kysy laitteeltasi', 'Trippy tidak bertanya kepada peranti anda', 'Trippy 不会向你的设备查询'];
const PLACES = ['what-we-collect', 'consent', 'withdrawal', 'shared-links'];
const section = (page, id) => page.sections.find((entry) => entry.id === id);

describe('privacy policy, Location in the glasses plugin', () => {
  it('English says who asks, when, and that the position is never sent, never stored and never logged', () => {
    const collect = pageText(section(en, 'what-we-collect'));
    for (const fact of [
      'The Trippy website and our servers never ask your device where you are',
      'only after you switch Location on in the plugin', 'through the Even app', 'works out the distance on the phone',
      'never sent to Trippy, never stored and never logged', 'under Even Realities\' own privacy policy',
    ]) expect(collect, fact).toContain(fact);
    expect(pageText(section(en, 'consent'))).toContain('Location is off until you switch it on');
    expect(pageText(section(en, 'withdrawal'))).toContain('Switch Location off on the page of the Trippy plugin in the Even app');
    expect(pageText(section(en, 'shared-links'))).toContain('whether you chose Celsius or Fahrenheit');
  });

  it.each(Object.keys(PAGES))('%s: the old sentence is gone and Location is named where it is not collected, agreed to and withdrawn', (lang) => {
    const page = PAGES[lang];
    const whole = pageText(page);
    for (const old of OLD) expect(whole).not.toContain(old);
    for (const id of ['what-we-collect', 'consent', 'withdrawal']) {
      const text = pageText(section(page, id));
      expect(text, id).toContain('Location');
      expect(text, id).toContain('Even');
    }
    expect(pageText(section(page, 'what-we-collect'))).toContain('Even Realities');
    expect(whole).toMatch(/Fahrenheit|fahrenheit|华氏/);
    for (const line of pageTexts(page)) expect(line, line).not.toMatch(BANNED_GLYPHS);
  });

  it.each(Object.keys(PAGES))('%s: holds as many lines as the English page in each place that changed', (lang) => {
    for (const id of PLACES) expect(pageTexts(section(PAGES[lang], id)).length, id).toBe(pageTexts(section(en, id)).length);
  });
});
