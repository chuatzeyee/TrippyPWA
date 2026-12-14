// The markup of the glasses guide, read as a string: what a screen reader and the page behaviour rely on.
import { describe, it, expect } from 'vitest';
import { introHtml, imageUrl } from './intro-view.js';
import { slidesFor } from './intro-model.js';

const slides = slidesFor();
const html = introHtml(slides, { base: '/TrippyPWA/', theme: 'light', id: 'gi-1' });
const count = (re) => (html.match(re) ?? []).length;

describe('the guide as a dialog', () => {
  it('is a labelled modal dialog over a backdrop', () => {
    expect(html).toMatch(/<div class="gi-backdrop" data-gi-backdrop><\/div>/);
    expect(html).toMatch(/<section class="gi" role="dialog" aria-modal="true" aria-labelledby="gi-1-name" data-gi-dialog/);
    expect(html).toMatch(/id="gi-1-name">.*Trippy for Even G2 glasses<\/p>/s);
  });
  it('has a close button with a name, and one polite live line', () => {
    expect(html).toMatch(/<button type="button" class="gi-close" data-gi-close aria-label="Close">/);
    expect(count(/aria-live="polite"/g)).toBe(1);
  });
  it('opens at the first slide: the others are inert', () => {
    expect(count(/class="gi-slide"/g)).toBe(slides.length);
    expect(count(/data-state="current"/g)).toBe(1);
    expect(count(/data-state="idle"[^>]* inert>/g)).toBe(slides.length - 1);
    expect(html).toMatch(/data-gi-slide="0" data-slide-id="hook" data-state="current" role="group" aria-roledescription="slide" aria-labelledby="gi-1-title-0">/);
  });
  it('gives each slide one heading that can take the focus', () => {
    expect(count(/<h2 class="gi-title gi-in"[^>]* tabindex="-1">/g)).toBe(slides.length);
  });
  it('has a dot for each slide, named, the first one current', () => {
    expect(count(/class="gi-dot"/g)).toBe(slides.length);
    expect(count(/aria-current="step"/g)).toBe(1);
    expect(html).toContain(`data-gi-dot="2" aria-label="Slide 3 of 6: ${slides[2].title}"`);
  });
  it('starts with Not now and Show me how, kept as two buttons', () => {
    expect(html).toMatch(/data-gi-secondary data-gi-act="close">Not now<\/button>/);
    expect(html).toMatch(/data-gi-next data-gi-act="next">Show me how<\/button>/);
  });
});

describe('the pictures', () => {
  it('fetch the first slide only: the rest wait for their slide', () => {
    expect(count(/<img [^>]*\ssrc="/g)).toBe(slides[0].images.length);
    expect(count(/<img [^>]*data-gi-src="/g)).toBe(slides.slice(1).reduce((sum, slide) => sum + slide.images.length, 0));
  });
  it('all carry alt text and a size', () => {
    const images = html.match(/<img [^>]*>/g);
    for (const image of images) {
      expect(image).toMatch(/ alt="[^"]{10,}"/);
      expect(image).toMatch(/ width="\d+" height="\d+"/);
    }
  });
  it('are served from the folder of the app, in the theme asked for', () => {
    expect(imageUrl('glasses-home.webp', { base: '/TrippyPWA/' })).toBe('/TrippyPWA/img/g2/glasses-home.webp');
    expect(imageUrl('settings-link{theme}.webp', { base: '/', theme: 'light' })).toBe('/img/g2/settings-link-light.webp');
    expect(imageUrl('settings-link{theme}.webp')).toBe('/img/g2/settings-link-dark.webp');
    expect(html).toContain('/TrippyPWA/img/g2/settings-link-light.webp');
  });
});

describe('the path to a step', () => {
  it('is drawn as pills on the stage of its slide, for the eye only', () => {
    const crumbs = (id) => [...(html.split(`data-slide-id="${id}"`)[1].split('data-gi-slide=')[0].match(/<div class="gi-crumbs" aria-hidden="true">.*?<\/div>/s) ?? [''])[0].matchAll(/class="gi-crumb"[^>]*>([^<]+)</g)].map((m) => m[1]);
    expect(crumbs('copy')).toEqual(['Settings', 'Calendar']);
    expect(crumbs('link')).toEqual(['Even app', 'Trippy']);
    expect(crumbs('card')).toEqual(['Dashboard', 'Widgets', 'Add widget']);
    expect(crumbs('hook')).toEqual([]);
  });
  it('draws the Dashboard card in behind a scan line, like every other glasses screen', () => {
    expect(html.split('data-slide-id="card"')[1]).toMatch(/gi-lens--card.*gi-hud--down.*gi-scan--down/s);
  });
});

describe('the install slide follows the store state', () => {
  it('beta: a Beta badge and no link out', () => {
    expect(html).toMatch(/class="gi-app-badge">Beta</);
    expect(html).not.toMatch(/<a /);
  });
  it('public: one link to the store, opened apart from the app', () => {
    const open = introHtml(slidesFor({ state: 'public', url: 'https://hub.example/trippy?a=1&b=2' }));
    expect(open).toMatch(/class="gi-app-badge">Even Hub</);
    expect(open.match(/<a /g)).toHaveLength(1);
    expect(open).toContain('href="https://hub.example/trippy?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">Open Even Hub</a>');
  });
});
