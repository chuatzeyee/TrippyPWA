// Version 1 of the glasses answer, pinned. The hashes below were taken from the code as it stood
// before version 2 was added (a scratch run on the invented trips of the test kit). The installed
// plugin reads this answer, so a change of one byte here is a break: do not edit a hash to make
// this pass, find what changed the answer.
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { zonedInstant } from './trip-calendar.mjs';
import { sampleTrip } from './trip-calendar.test-kit.mjs';
import { GLASSES_VERSION, NOT_LINKED_BODY, glassesAnswer } from './trip-glasses.mjs';
import { feedRequest } from '../trip-calendar/glasses.mjs';

const sha = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const at = (date, time) => zonedInstant(date, time, 'Asia/Tokyo');
const second = () => sampleTrip({ id: '99999999-2222-4333-8444-555555555555', title: 'Later in Lakeside', start_date: '2027-02-01', end_date: '2027-02-03' });
const both = () => [second(), sampleTrip()];

const PINS = [
  { name: 'a trip going on, references off', trips: both, nowMs: at('2027-01-14', '09:38'), refs: false, length: 3285,
    body: '6edf0b84eee95b0c2b2973167071291ee6dcf220706cf5d4fd7667f7b168614e', tagged: '843582d4db109c938f5964103585b772fdc60a8a20122bdd4b8fa3fdaf6692ae' },
  { name: 'a trip going on, references on', trips: both, nowMs: at('2027-01-14', '09:38'), refs: true, length: 3394,
    body: 'c725ea498f9204b767f97b6bedfca56d6861f2af50e41e8e0569fb3ea193552d', tagged: '249d7837479042908d76c57b5bfd78c7d27f9b77d1a130417b5cd3efa2dec4d8' },
  { name: 'before the first trip, references off', trips: both, nowMs: at('2026-12-13', '09:00'), refs: false, length: 3285,
    body: 'a17eecc7725fce02412e6e0852097320753282098912de21682db27d14322673', tagged: '843582d4db109c938f5964103585b772fdc60a8a20122bdd4b8fa3fdaf6692ae' },
  { name: 'between two trips, references on', trips: both, nowMs: at('2027-01-20', '12:00'), refs: true, length: 3392,
    body: '83f0a24a5697508ff3b0e85e5b586ea3db58d2e5445ac2ea837ee4bc2f8cb094', tagged: '49b3f46ffefc67a47677d921e848430bdcf2baf0453ff4525b868cddbc8060cb' },
  { name: 'after every trip', trips: both, nowMs: at('2028-01-01', '00:00'), refs: false, length: 87,
    body: '9868b65a00f0b313e1852fe3dbde728cb32fc7d16a0c88ce83c2495203bb73e0', tagged: '19b359b3d24456b3efc832a2231382f11003def9a214a2c818c433947e0476d3' },
  { name: 'no trips at all', trips: () => [], nowMs: at('2027-01-14', '09:38'), refs: false, length: 87,
    body: 'c5ea997e5588c7c2a473b36c15fee0c8137f86464137723e5d7033ae70cb678a', tagged: '19b359b3d24456b3efc832a2231382f11003def9a214a2c818c433947e0476d3' },
];

describe('version 1 of the glasses answer, byte for byte', () => {
  for (const pin of PINS) {
    it(`answers as before: ${pin.name}`, () => {
      const answer = glassesAnswer(pin.trips(), { nowMs: pin.nowMs, refs: pin.refs });
      expect(answer.body).toHaveLength(pin.length);
      expect(sha(answer.body)).toBe(pin.body);
      expect(sha(answer.tagged)).toBe(pin.tagged);
    });
  }

  it('keeps its version, its fixed body for a missing link, and its key order', () => {
    expect(GLASSES_VERSION).toBe(1);
    expect(NOT_LINKED_BODY).toBe('{"v":1,"linked":false}');
    const parsed = JSON.parse(glassesAnswer(both(), { nowMs: PINS[0].nowMs }).body);
    expect(Object.keys(parsed)).toEqual(['v', 'linked', 'generatedAt', 'refs', 'trip']);
  });

  it('reads a request as before: the kind and the token, and nothing else', () => {
    const token = 'c'.repeat(64);
    const base = `https://project.supabase.co/functions/v1/trip-calendar/${token}.json`;
    for (const url of [base, `${base}?v=1`, `${base}?v=2`, `${base}?v=2&trip=11111111-2222-4333-8444-555555555555`]) {
      expect(feedRequest(url), url).toEqual({ kind: 'json', token });
    }
  });

  it('is not the Dashboard card: only the path widget.json is, and a .json path never reads ?t=', () => {
    const token = 'c'.repeat(64);
    const base = 'https://project.supabase.co/functions/v1/trip-calendar';
    expect(feedRequest(`${base}/${token}.json?t=${'d'.repeat(64)}&z=Asia/Tokyo`)).toEqual({ kind: 'json', token });
    expect(feedRequest(`${base}/widgets.json?t=${token}`)).toEqual({ kind: 'json', token: '' });
    expect(feedRequest(`${base}/widget.json?t=${token}`)).toEqual({ kind: 'widget', token });
  });
});
