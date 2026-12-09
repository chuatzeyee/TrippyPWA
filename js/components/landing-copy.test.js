// The signed-out front page says what the intro reel says (public/intro/index.html): its promise as
// the tagline, counted facts as the proof row, and four of its fields as the feature cards. The page
// stands twice, as the static copy in index.html and as renderEmpty() in dashboard.js, and both are
// held to the same words here. English only, as the rest of that page is. Every number is counted
// from the list the app itself reads.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { icon } from '../views/shared/icons.js';
import { NATIONALITIES } from '../data/nationalities.js';
import { TRAIN_OPERATORS } from '../lib/train-operators.js';
import { estimateGenerationMinutes } from '../lib/trip-extras.js';
import { BANNED_GLYPHS, BANNED_WORDS } from '../site/legal-test-kit.js';

const read = (file) => readFileSync(fileURLToPath(new URL(file, import.meta.url)), 'utf8');
const COPIES = [['index.html', read('../../index.html')], ['dashboard.js', read('./dashboard.js')]];
const reel = read('../../public/intro/index.html').replace(/\s+/g, ' ');
const strip = (html) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
/** The text of every element with this class, in order. */
const texts = (html, cls) => [...html.matchAll(new RegExp(`class="${cls}"[^>]*>(.*?)</(?:p|h3|span)>`, 'gs'))].map((match) => strip(match[1]));
const part = (html, cls, end) => html.slice(html.indexOf(`class="${cls}`), html.indexOf(end, html.indexOf(`class="${cls}`)));

const TAGLINE = 'Answer a few questions and it drafts the whole trip.';
const CARDS = [
  ['file', 'A first draft, in minutes', 'A plan for each day, with real places, times and rough costs.'],
  ['ticket', 'Know when the tickets go on sale', 'The day sales open and the last moment to book, for each train in your plan.'],
  ['passport', 'The papers for your passport', 'Visa status, arrival cards and authorisations, with official links.'],
  ['clock', 'On the day, it keeps time', 'A marker follows the clock, not your location.'],
];
// What the proof row may claim: the cities rounded down to a thousand, the two short lists exactly.
const cities = JSON.parse(read('../../public/data/cities-index.json')).length;
const PROOF = [
  `${(Math.floor(cities / 1000) * 1000).toLocaleString('en')} cities`,
  `${NATIONALITIES.length} passports`,
  `${TRAIN_OPERATORS.length} train operators`,
];

describe.each(COPIES)('the signed-out front page in %s', (name, source) => {
  it('has the reel\'s promise as its tagline, in one sentence', () => {
    expect(texts(source, 'landing-tagline')).toEqual([TAGLINE]);
    expect(source).toContain(`<p class="landing-tagline">${TAGLINE}</p>`);
  });

  it('counts cities, passports and train operators in the proof row, and no longer says AI-Powered', () => {
    expect(texts(source, 'landing-proof-item')).toEqual(PROOF);
    const row = part(source, 'landing-proof"', '<button');
    expect(row.split('landing-proof-dot')).toHaveLength(3);
    expect(row).not.toMatch(/landing-ai|continents|destinations|\$\{/i);
  });

  it('has four cards with the reel\'s titles, one short support each, and an icon of the app\'s own family', () => {
    const cards = part(source, 'landing-features', '</section>');
    expect(texts(cards, 'landing-feature-title')).toEqual(CARDS.map(([, title]) => title));
    expect(texts(cards, 'landing-feature-desc')).toEqual(CARDS.map(([, , support]) => support));
    expect([...cards.matchAll(/<div class="landing-feature-icon">(<svg.*?<\/svg>)<\/div>/g)].map((match) => match[1])).toEqual(CARDS.map(([name]) => icon(name, 24)));
    expect(cards).not.toMatch(/\$\{/);
  });

  it('promises a draft in minutes everywhere on the page, never in seconds', () => {
    expect(texts(source, 'landing-step-desc').at(-1)).toBe('Get a first draft in minutes');
    expect(part(source, 'landing-hero', 'landing-explore')).not.toMatch(/in seconds|AI[- ]Powered|124\+|DESTINATIONS\.length/i);
  });

  it('keeps the hero\'s order: tagline, sign-in button, intro link, consent line, proof row', () => {
    const marks = ['landing-tagline', 'landing-cta-btn', name === 'index.html' ? 'class="landing-watch"' : 'watchIntroHtml()', name === 'index.html' ? 'data-signin-consent' : 'signInConsentHtml()', 'class="landing-proof"'];
    const at = marks.map((mark) => source.indexOf(mark, source.indexOf('class="landing-hero"')));
    expect(at.every((index) => index > -1)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
});

describe('the words of the front page', () => {
  const words = [TAGLINE, ...PROOF, ...CARDS.flatMap(([, title, support]) => [title, support])];
  it('hold no banned character and no banned word', () => {
    for (const text of words) {
      expect(text).not.toMatch(BANNED_GLYPHS);
      expect(text).not.toMatch(BANNED_WORDS);
    }
  });

  it('are the reel\'s: its promise and its titles, letter for letter', () => {
    expect(reel).toContain(`>${TAGLINE}</p>`);
    for (const [, title] of CARDS) expect(reel, title).toContain(`>${title}</h2>`);
  });

  it('count what the app holds today: 2,000 cities in the search, the 64 passports a traveller can choose, 57 train operators', () => {
    expect(cities).toBeGreaterThanOrEqual(2000);
    expect(PROOF).toEqual(['2,000 cities', '64 passports', '57 train operators']);
    // The reel counts the passports the visa files cover; the pickers offer the shorter list, which is what the page may claim.
    expect(read('../wizard/passport-picker.js')).toContain('NATIONALITIES.filter(');
  });

  it('say minutes because the shortest plan is estimated at two', () => {
    expect(estimateGenerationMinutes(1)).toBeGreaterThanOrEqual(2);
  });
});
