// The sign-in gate: the reel's closing claim (public/intro/scenes-go.js, the field "free") as three
// labelled split-flap zeros above the Google button. Each claim is the operator's own, on the About
// page and in the Terms of use; this file fails when either stops saying so.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseHtml, all, attr, textOf } from '../views/fixtures/checks/html-tree.js';
import { tFor } from '../lib/i18n.js';
import en from '../lib/i18n/en.js';
import ms from '../lib/i18n/ms.js';
import fi from '../lib/i18n/fi.js';
import zh from '../lib/i18n/zh-Hans.js';
import { BANNED_GLYPHS } from '../site/legal-test-kit.js';

vi.mock('../lib/supabase.js', () => ({ supabase: null, getUser: () => null, hasLocalSession: () => false, setCachedUser: () => {} }));

const { gateZerosHtml, authGateHtml } = await import('./auth-ui.js');

const read = (path) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const KEYS = ['signIn.price', 'signIn.adverts', 'signIn.commission'];
// Letter for letter in every language: owner-facts.test.js lets the line of signIn.commission carry the
// word, so this is the only place that holds what that line says.
const WORDS = { en: ['Price', 'Adverts', 'Commission'], fi: ['Hinta', 'Mainokset', 'Palkkio'], ms: ['Harga', 'Iklan', 'Komisen'], 'zh-Hans': ['价格', '广告', '佣金'] };
const TITLES = { en: 'Sign in to continue', fi: 'Kirjaudu sisään jatkaaksesi', ms: 'Log masuk untuk meneruskan', 'zh-Hans': '登录后继续' };
const tree = (html) => {
  const { root, errors } = parseHtml(html);
  expect(errors).toEqual([]);
  return root;
};
// A tile is three faces of one piece: what is read is the label and the hidden copy of the number.
const read1 = (cell) => [textOf(all(cell, 'dt')[0]), textOf(all(cell, '.ui-vh')[0])];

describe('the three zeros at the sign-in gate', () => {
  it('reads Price 0, Adverts 0, Commission 0 in English, each a label over one split-flap tile', () => {
    const root = tree(gateZerosHtml(tFor('en')));
    const cells = all(root, '.gate-zero');
    expect(cells.map(read1)).toEqual([['Price', '0'], ['Adverts', '0'], ['Commission', '0']]);
    for (const cell of cells) {
      expect(all(cell, '.flap-cell')).toHaveLength(1);
      expect(textOf(all(cell, '.flap-face')[0])).toBe('0');
      // The three faces are not read out three times.
      expect(attr(all(cell, '.ui-flap-cells')[0], 'aria-hidden')).toBe('true');
    }
    expect(all(root, 'dl.gate-zeros')).toHaveLength(1);
  });

  it.each([['en', en], ['fi', fi], ['ms', ms], ['zh-Hans', zh]])('has the three labels in %s, with no banned character', (code, table) => {
    expect(KEYS.map((key) => table[key])).toEqual(WORDS[code]);
    const html = gateZerosHtml((key) => table[key]);
    expect(html).not.toMatch(BANNED_GLYPHS);
    expect(all(tree(html), 'dt').map(textOf)).toEqual(KEYS.map((key) => table[key]));
  });

  it.each([['en', en], ['fi', fi], ['ms', ms], ['zh-Hans', zh]])('has its title in %s, and the button as the privacy text of that language names it', (code, table) => {
    const root = tree(authGateHtml((key) => table[key]));
    expect(textOf(all(root, '.modal-title')[0])).toBe(TITLES[code]);
    // The button is the same at the landing and in the wizard, and the privacy texts quote it in English.
    expect(textOf(all(root, '[id="gate-signin"]')[0])).toBe('Sign in with Google');
    expect(read(`../site/pages/privacy.${code}.js`)).toContain('Sign in with Google');
  });

  it('escapes a string table value', () => {
    expect(gateZerosHtml(() => '<b>Free</b>')).toContain('<dt>&lt;b&gt;Free&lt;/b&gt;</dt>');
  });

  it('stands in the gate above the Google button, where the plane and the sentence were', () => {
    const html = authGateHtml(tFor('en'));
    const [title, zeros, button, consent] = ['Sign in to continue', 'class="gate-zeros"', 'id="gate-signin"', 'data-signin-consent'].map((mark) => html.indexOf(mark));
    expect(title).toBeGreaterThan(-1);
    expect(zeros).toBeGreaterThan(title);
    expect(button).toBeGreaterThan(zeros);
    expect(consent).toBeGreaterThan(button);
    expect(html).not.toMatch(/&#9992|✈|\p{Extended_Pictographic}/u);
    expect(html).not.toMatch(/adventures|itineraries/);
    expect(html).not.toMatch(BANNED_GLYPHS);
    expect(textOf(all(tree(html), '[id="gate-signin"]')[0])).toBe('Sign in with Google');
  });

  it('claims only what the About page and the Terms of use say', () => {
    const about = read('../site/pages/about.en.js');
    const terms = read('../site/pages/terms.en.js');
    expect(about).toContain('It costs nothing to use and there is no paid version.');
    expect(about).toContain('It carries no adverts');
    expect(about).toContain('it earns no commission');
    expect(terms).toContain('There is no charge.');
    expect(terms).toContain('Trippy earns no commission when you book');
  });

  it('has its rules beside the consent line, with no accent edge and no capitals', () => {
    const css = read('../../css/components/auth.css');
    const rules = css.split('\n').filter((line) => line.includes('.gate-zero'));
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) expect(rule).not.toMatch(/border-left|border-inline-start|text-transform|letter-spacing/);
  });

  it('is what the gate shows, with the spoken copy of each number out of sight', () => {
    expect(read('./auth-ui.js')).toContain('modal.innerHTML = authGateHtml()');
    // common.css hides .ui-vh only inside a view: without this rule a second 0 prints beside each tile.
    const hidden = read('../../css/components/auth.css').split('\n').filter((line) => line.startsWith('.gate-zero .ui-vh'));
    expect(hidden).toHaveLength(1);
    expect(hidden[0]).toContain('position: absolute');
    expect(hidden[0]).toContain('clip-path');
  });
});
