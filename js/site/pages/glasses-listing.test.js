// The store listing of the glasses plugin against the privacy policy: the description
// (g2/listing/description.txt) and the answers for the portal (g2/listing/RELEASE.md, section D)
// name every recipient of a position that the policy names, and nothing less. The length and the
// banned glyphs of the description are also checked in g2/src/rules.test.js.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import en from './privacy.en.js';
import { pageText } from '../legal-test-kit.js';

const LISTING = new URL('../../../g2/listing/', import.meta.url);
const read = (name) => readFileSync(new URL(name, LISTING), 'utf8');
const RECIPIENTS = ['Geoapify', 'Google', 'Transitous'];
/** The cells of the row of the portal table that starts with this question. */
const answer = (text, question) => (text.split('\n').find((line) => line.startsWith(`| ${question} |`)) ?? '').split('|')[2]?.trim() ?? '';

describe('store listing of the glasses plugin, where a position goes', () => {
  it('the policy names the three recipients the listing must name', () => {
    const collect = pageText(en.sections.find((section) => section.id === 'what-we-collect'));
    for (const name of RECIPIENTS) expect(collect, name).toContain(name);
  });

  it('the description names every recipient, what Transitous keeps, and fits 2000 characters', () => {
    const text = read('description.txt');
    expect(text.trimEnd().length).toBeLessThanOrEqual(2000);
    for (const fact of [
      'unless you switch Directions on and ask for a route, a start or public transport',
      "it and the stop's position go to Trippy's server, then to Geoapify (walk, drive, place search) or to Google and Transitous (public transport)",
      'Trippy does not store them', 'Transitous keeps request logs up to two days; Google applies its own terms.',
      'Transit: with Directions on, public transport to a stop when you ask', 'Powered by Geoapify. Map data', 'OpenStreetMap contributors.',
    ]) expect(text, fact).toContain(fact);
    expect(text).not.toContain('Public transport steps are not offered');
    expect(text).not.toMatch(/[‒-―·•‣⁃●◦…←-⇿]/);
  });

  it('the answers for the portal name every recipient', () => {
    const text = read('RELEASE.md');
    expect(answer(text, 'Location')).toContain('a route, a start or public transport directions');
    const where = answer(text, 'Where it goes');
    for (const name of RECIPIENTS) expect(where, name).toContain(name);
    expect(where).toContain('Routes API');
    expect(answer(text, 'Stored')).toContain('Transitous keeps request logs, which include the start and the end, for up to two days');
    expect(answer(text, 'Stored')).toContain('Google processes them under its own terms');
    const map = answer(text, 'Map data');
    for (const name of ['OpenStreetMap contributors', ...RECIPIENTS]) expect(map, name).toContain(name);
    expect(text).not.toMatch(/[‒-―·•‣⁃●◦…]/);
  });
});
