// The landing's link to the intro reel: one module for both copies of the landing, the words in every
// language, and the plumbing a link to a page outside the SPA needs (service worker, the reel's head).
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { watchIntroHtml } from './landing-watch.js';
import { tFor } from '../lib/i18n.js';
import en from '../lib/i18n/en.js';
import ms from '../lib/i18n/ms.js';
import fi from '../lib/i18n/fi.js';
import zh from '../lib/i18n/zh-Hans.js';
import { BANNED_GLYPHS } from '../site/legal-test-kit.js';
import { SITE_INFO } from '../data/site-info.js';

const path = (file) => fileURLToPath(new URL(file, import.meta.url));
const read = (file) => readFileSync(path(file), 'utf8');
const KEYS = ['landing.watchIntro', 'landing.watchIntroTime'];

describe('the landing link to the intro reel', () => {
  it('reads "Watch the intro 1 min" in English and is a plain link to the reel', () => {
    const html = watchIntroHtml(tFor('en'));
    expect(html.replace(/<[^>]+>/g, '')).toBe('Watch the intro 1 min');
    expect(html).toMatch(/^<a class="landing-watch" href="intro\/index\.html" data-watch-intro>/);
  });

  it.each([['en', en], ['fi', fi], ['ms', ms], ['zh-Hans', zh]])('has both words in %s, with no banned character', (code, table) => {
    for (const key of KEYS) expect(table[key], key).toBeTruthy();
    expect(watchIntroHtml((key) => table[key])).not.toMatch(BANNED_GLYPHS);
    if (code !== 'en') expect(table['landing.watchIntro']).not.toBe(en['landing.watchIntro']);
    // The reel is in English only: a translated link says so beside the time.
    // ponytail: the code EN in fi and ms, not the word (englanniksi, Inggeris), which makes the pill wider than a 320 px phone.
    if (code !== 'en') expect(table['landing.watchIntroTime']).toMatch(/, EN$|，英文$/);
  });

  it('escapes a string table value', () => {
    expect(watchIntroHtml(() => 'Watch <b>it</b>')).toContain('Watch &lt;b&gt;it&lt;/b&gt;');
  });

  it('stands in both copies of the landing, after the sign-in button and before the consent line', () => {
    const page = read('../../index.html');
    const dashboard = read('./dashboard.js');
    // The landing that index.html draws before the app loads carries the English link, letter for letter.
    expect(page).toContain(watchIntroHtml(tFor('en')));
    const [button, watch, consent] = ['landing-cta-btn', 'class="landing-watch"', 'data-signin-consent'].map((mark) => page.indexOf(mark));
    expect(button).toBeGreaterThan(-1);
    expect(watch).toBeGreaterThan(button);
    expect(consent).toBeGreaterThan(watch);
    expect(page).toContain('<div class="landing-actions">');
    expect(dashboard).toContain('<div class="landing-actions">');
    // Once in renderEmpty, once where the static copy is put in the reader's language.
    expect(dashboard.split('watchIntroHtml(')).toHaveLength(3);
  });

  it('is never answered with the app shell by the service worker', () => {
    const navigate = read('../../public/sw.js').split('\n').find((line) => line.includes("request.mode === 'navigate'"));
    expect(navigate).toContain('startsWith(`${SCOPE.pathname}intro/`)');
  });

  it('leads to a reel that names its own address and links back to the app', () => {
    const reel = read('../../public/intro/index.html');
    const here = `${SITE_INFO.siteUrl}intro/`;
    expect(reel).toContain(`<link rel="canonical" href="${here}">`);
    expect(reel).toContain(`<meta property="og:url" content="${here}">`);
    expect(reel).toContain(`<meta property="og:image" content="${SITE_INFO.siteUrl}icons/icon-512.png">`);
    expect(existsSync(path('../../public/icons/icon-512.png'))).toBe(true);
    // From <base>/intro/index.html these are <base>/ and <base>/#/about, under any base.
    // Every link in the reel, so that one which stops being relative is seen too.
    const exits = [...reel.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)].map((match) => match[1]);
    expect(exits.sort()).toEqual(['../', '../', '../', '../#/about']);
  });

  it('is put away in square mode, which is smaller than the reel is made for', () => {
    expect(read('../../css/components/square-display.css')).toContain('[data-square-mode="on"] .dashboard .landing-watch');
  });
});
