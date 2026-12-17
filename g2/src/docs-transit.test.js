// What the plugin's own documents say about where a position goes: the statements written before
// Transit named one recipient, and must not stand beside the Transit section that names three.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8').replace(/\s+/g, ' ');
const LOCATION = read('LOCATION.md');
const README = read('README.md');

describe('LOCATION.md and README.md on where the position goes', () => {
  it('no longer say it leaves the phone in one case, or for one request, to one service', () => {
    for (const old of ['in one case only', 'leaves the phone only for that request', 'Without the owner\'s setup of the server (Geoapify key, migration, deploy) every request answers']) {
      expect([old, LOCATION.includes(old), README.includes(old)]).toEqual([old, false, false]);
    }
  });

  it('name every recipient where they say what leaves the phone: Trippy, then Geoapify for a walk or drive route, Google or Transitous for public transport, on a press only', () => {
    const general = LOCATION.slice(LOCATION.indexOf('The position lives in memory'), LOCATION.indexOf('A reading older than 3 minutes'));
    for (const fact of ['only on the wearer\'s press', 'Trippy\'s server', 'Geoapify for a walk or drive route', 'Google or Transitous for a journey by public transport', 'Never in the background']) expect(general, fact).toContain(fact);
    const intro = README.slice(0, README.indexOf('## Gestures'));
    for (const fact of ['only on the wearer\'s press', 'Trippy\'s server', 'Geoapify for a walk or drive route', 'Google or Transitous for a journey by public transport']) expect(intro, fact).toContain(fact);
  });

  it('scope the Geoapify hand-over to routes on foot and by car, and say Transit never goes there', () => {
    expect(LOCATION).toContain('For a route on foot or by car the function passes the two positions to Geoapify');
    expect(LOCATION).toContain('They do not reach Geoapify.');
    expect(LOCATION).toContain('is sent only while the page that was tapped is still up on the same stop');
  });
});
