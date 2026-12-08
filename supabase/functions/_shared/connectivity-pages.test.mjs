// The pages added after the searches (the carrier's own lists of roaming destinations), a page as text
// (connectivity-pagetext.mjs) and what the cut of a long page keeps besides figures. Built on the pages
// of the live run of 2026-12-08.
import { describe, it, expect } from 'vitest';
import { PAGE_LIMITS, withLists, pageTitle, pageText } from './connectivity-prompt.mjs';
import { NOMAD_JAPAN } from './connectivity.live-kit.mjs';

describe('withLists and pageTitle', () => {
  const found = [{ n: 0, key: 'home', url: 'https://www.gomo.sg/personal/mobile/5g', host: 'gomo.sg', title: 'Plans', snippet: '', text: 'x'.repeat(500) }];
  const asia = { url: 'https://www.gomo.sg/personal/mobile/asia-roaming-destinations?utm_campaign=card', title: 'Asia Roaming Destinations', text: `6. China 10. Japan ${'y'.repeat(400)}` };
  it('puts the lists of the carrier after the pages found, as pages of key list, numbered on', () => {
    const pages = withLists(found, [asia]);
    expect(pages.map((p) => [p.n, p.key, p.url])).toEqual([[0, 'home', 'https://www.gomo.sg/personal/mobile/5g'], [1, 'list', 'https://www.gomo.sg/personal/mobile/asia-roaming-destinations']]);
    expect(pages[1]).toMatchObject({ host: 'gomo.sg', title: 'Asia Roaming Destinations', snippet: '', text: asia.text });
  });
  it('takes two lists at most, each once, never one that could not be read or that is a page already found', () => {
    const list = (n) => ({ ...asia, url: `https://www.gomo.sg/list${n}` });
    expect(withLists(found, [list(1), list(1), list(2), list(3)]).map((p) => p.url)).toEqual(['https://www.gomo.sg/personal/mobile/5g', 'https://www.gomo.sg/list1', 'https://www.gomo.sg/list2']);
    expect(withLists(found, [{ ...asia, text: 'short' }, { ...asia, url: found[0].url }, { ...asia, url: 'http://gomo.sg/plain' }, null])).toEqual(found);
    expect(withLists(null, null)).toEqual([]);
  });
  it('reads the title of a page as one line', () => {
    expect(pageTitle('<html><head><title>Asia Roaming Destinations &amp; Coverage | GOMO\n Singapore</title></head>')).toBe('Asia Roaming Destinations & Coverage | GOMO Singapore');
    expect(pageTitle('<p>No title</p>')).toBe('');
    expect(pageTitle(null)).toBe('');
  });
});

describe('pageText, the words kept besides figures', () => {
  // nomadesim.com/japan-eSIM: the price list comes first, then thousands of characters of selling, then the
  // questions that say whether the eSIM shares its data and when it starts by itself. The first cut lost them.
  const prices = NOMAD_JAPAN.text.slice(0, NOMAD_JAPAN.text.indexOf('How to Install'));
  const faq = NOMAD_JAPAN.text.slice(NOMAD_JAPAN.text.indexOf('How to Install'));
  const filler = 'Stay connected wherever you go with a travel eSIM that works as soon as you land. '.repeat(160);
  const html = `<html><body><p>${prices}</p><p>${filler}</p><p>${faq}</p></body></html>`;
  it('keeps the passage on the hotspot and the one on when a pack starts, far past the limit', () => {
    const text = pageText(html);
    expect(html.length).toBeGreaterThan(PAGE_LIMITS.text + 4000);
    expect(text.length).toBeLessThanOrEqual(PAGE_LIMITS.text);
    expect(text).toContain('SGD 33.68 27.20');
    expect(text).toMatch(/support tethering \/ hotspot/);
    expect(text).toMatch(/activate your plan within 60 days/);
    expect(text).toMatch(/automatically activate/);
  });
});

describe('pageText', () => {
  it('keeps the words of a page and drops its code, styles, comments and tags', () => {
    const html = `<html><head><title>Roam</title><style>p{color:red}</style></head><body><!-- hidden note -->
      <script>var price = 999;</script><h1>GOMO  roaming</h1><p>28&nbsp;GB for S&#36;0 &amp; more &lt;soon&gt;</p><noscript>turn on js</noscript>
      <svg><path d="M0 0"/></svg><p>Add-on: &yen;3,000 &#x26; &pound;7</p></body></html>`;
    expect(pageText(html)).toBe('GOMO roaming 28 GB for S$0 & more <soon> Add-on: \u00a53,000 & \u00a37');
  });
  it('stops at the limit, 8,000 characters unless told', () => {
    expect(pageText(`<p>${'word '.repeat(5000)}</p>`)).toHaveLength(8000);
    expect(pageText('<p>one two three</p>', 7)).toBe('one two');
    expect(PAGE_LIMITS.text).toBe(8000);
  });
  it('cuts a long page to its opening and the passages that print a price or an amount of data', () => {
    // esim.holafly.com/esim-japan, 2026-12-08: the price table starts 8,000 characters in, after the menus and reviews.
    const filler = 'Stay connected wherever you go with no surprises. '.repeat(200);
    const html = `<h1>Japan eSIM store</h1><p>${filler}</p><table><tr><td>15 days</td><td>$ 50.50 USD</td></tr></table><p>${filler}</p><p>Or 20 GB for 30 days</p><p>${filler}</p>`;
    const text = pageText(html, 3000);
    expect(text.length).toBeLessThanOrEqual(3000);
    expect(text.startsWith('Japan eSIM store Stay connected')).toBe(true);
    expect(text).toContain('15 days $ 50.50 USD');
    expect(text).toContain('Or 20 GB for 30 days');
    // A page that fits is given whole, in its own order.
    expect(pageText(html, 40_000)).toHaveLength(pageText(html, 1_000_000).length);
    // With more figures than fit, the first ones are kept and the limit holds.
    expect(pageText(`<p>${filler}</p>${'<p>Pack of 3 GB for $5 and some words about it.</p>'.repeat(400)}`, 3000).length).toBeLessThanOrEqual(3000);
  });
  it('reads a zero width space as a space', () => {
    expect(pageText('<p>Unlimited* SG\u200b Unlimited*\u200b\u200b Asia\ufeff</p>')).toBe('Unlimited* SG Unlimited* Asia');
  });
  it('drops the rest of a page after a script that never closes', () => {
    expect(pageText('<p>before</p><script>var a = "<p>not text</p>"')).toBe('before');
    expect(pageText('<p>before</p><!-- open <p>not text</p>')).toBe('before');
  });
  it('gives an empty string for nothing', () => {
    for (const value of [null, undefined, '', 42, {}]) expect(pageText(value)).toBe('');
  });
  it('reads a hostile page in linear time', () => {
    const started = Date.now();
    pageText('<'.repeat(400_000));
    pageText('<script'.repeat(50_000));
    pageText('<!--'.repeat(100_000));
    pageText(`${'<a '.repeat(100_000)}`);
    pageText('$5 for 3 GB '.repeat(80_000));
    expect(Date.now() - started).toBeLessThan(1500);
  });
});
