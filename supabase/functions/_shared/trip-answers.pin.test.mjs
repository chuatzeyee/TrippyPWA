// The answers the trip-calendar function gave before the Dashboard card was added, pinned: the
// calendar (.ics) and version 2 of the glasses answer. The hashes below were taken from the code
// as it stood before the card's route and the shared choice of trip (glassesChoice) went in, on
// the invented trips of the test kit. A calendar app and the installed plugin read these answers,
// so a change of one byte here is a break: do not edit a hash to make this pass, find what
// changed the answer. Version 1 is pinned in trip-glasses.v1-pin.test.mjs.
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { calendarIcs, zonedInstant } from './trip-calendar.mjs';
import { TRIP_ID, sampleTrip } from './trip-calendar.test-kit.mjs';
import { NOT_LINKED_BODY_2, glassesAnswer2 } from './trip-glasses.mjs';
import { feedEvents, utcDate } from '../trip-calendar/feed.mjs';
import { feedRequest, glassesQuery } from '../trip-calendar/glasses.mjs';

const sha = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const at = (date, time) => zonedInstant(date, time, 'Asia/Tokyo');
const SECOND = '99999999-2222-4333-8444-555555555555';
const second = () => sampleTrip({ id: SECOND, title: 'Later in Lakeside', start_date: '2027-02-01', end_date: '2027-02-03' });
const both = () => [second(), sampleTrip()];

const PINS_2 = [
  { name: 'a trip going on, automatic, references off', nowMs: at('2027-01-14', '09:38'), refs: false, tripId: '', length: 3653,
    body: '3ecc8971db64ad50730842e062a4865ce923e4a4af2c83aa3c568a06b07cdf2f', tagged: '183a552f11c59d1a8d6e9adb0fdd74481fbb895a131da2f084990745170899bb' },
  { name: 'a trip going on, the later trip asked, references on', nowMs: at('2027-01-14', '09:38'), refs: true, tripId: SECOND, length: 3758,
    body: '6424319c4f702ef4027d317d2db14baa756752a0f240d6ef5c3b9e11e393173b', tagged: '43ade38c9d79fb8edd1d9e23878a2faa31e08c547b5a0a371fbda61a2ab2c665' },
  { name: 'an id that is not listed', nowMs: at('2027-01-14', '09:38'), refs: false, tripId: '00000000-0000-4000-8000-000000000000', length: 3653,
    body: '3ecc8971db64ad50730842e062a4865ce923e4a4af2c83aa3c568a06b07cdf2f', tagged: '183a552f11c59d1a8d6e9adb0fdd74481fbb895a131da2f084990745170899bb' },
  { name: 'just ended, the ended trip asked, references on', nowMs: at('2027-01-20', '12:00'), refs: true, tripId: TRIP_ID, length: 3760,
    body: 'e1c031754a6307738d5361d931d9316fcbc448b551cb59635cbe9c21a9b59da7', tagged: 'bf89b9fbea39996d30c113e5c74464571b1771e2664d18742db563146de8f47a' },
  { name: 'after every trip', nowMs: at('2028-01-01', '00:00'), refs: false, tripId: '', length: 124,
    body: '48927b77afd16ba21f29a1786b53670d6d45faaf112fabcbcfc5cbfe4dddaeb7', tagged: '0392169f729d9a5cd424cb0ead03e6c337bcb88f34032cad2ed1022018bb41d4' },
];

const PINS_ICS = [
  { name: 'a trip going on, references off', nowMs: at('2027-01-14', '09:38'), refs: false, length: 12648, sha: 'daaf88fb7ab76be69bdb10f6b39fe60aa6dda80c125e7700d541fa51dc993646' },
  { name: 'before the first trip, references on', nowMs: at('2026-12-13', '09:00'), refs: true, length: 12952, sha: '8a0fb47b84b3af9f1a387e8a2204aa4446a1ad1afb02aee6fed68970e9af7347' },
  { name: 'after every trip', nowMs: at('2028-01-01', '00:00'), refs: false, length: 198, sha: '8a59f91ba8c1cd6577cbed8548da8968207bcd29f680446223043c11be54977e' },
];

describe('version 2 of the glasses answer, byte for byte', () => {
  for (const pin of PINS_2) {
    it(`answers as before: ${pin.name}`, () => {
      const answer = glassesAnswer2(both(), { nowMs: pin.nowMs, refs: pin.refs, tripId: pin.tripId });
      expect(answer.body).toHaveLength(pin.length);
      expect(sha(answer.body)).toBe(pin.body);
      expect(sha(answer.tagged)).toBe(pin.tagged);
    });
  }

  it('keeps its fixed body for a missing link', () => {
    expect(NOT_LINKED_BODY_2).toBe('{"v":2,"linked":false}');
  });
});

describe('the calendar, byte for byte', () => {
  for (const pin of PINS_ICS) {
    it(`answers as before: ${pin.name}`, () => {
      const ics = calendarIcs(feedEvents(both(), { today: utcDate(pin.nowMs), appUrl: 'https://app.example/', refs: pin.refs }), { name: 'Trippy' });
      expect(ics).toHaveLength(pin.length);
      expect(sha(ics)).toBe(pin.sha);
    });
  }
});

describe('the requests of the answers that were there before the card', () => {
  const token = 'c'.repeat(64);
  const base = 'https://project.supabase.co/functions/v1/trip-calendar';

  it('reads the calendar and both versions of the .json answer as before, whatever the card adds to a query', () => {
    for (const query of ['', '?z=Asia/Tokyo', `?trip=${SECOND}&z=UTC`, `?t=${'d'.repeat(64)}`]) {
      expect(feedRequest(`${base}/${token}.ics${query}`), query).toEqual({ kind: 'ics', token });
      expect(feedRequest(`${base}/${token}${query}`), query).toEqual({ kind: 'ics', token });
      expect(feedRequest(`${base}/${token}.json${query}`), query).toEqual({ kind: 'json', token });
    }
    expect(feedRequest(`${base}?t=${token}`)).toEqual({ kind: 'ics', token });
    expect(glassesQuery(`${base}/${token}.json?z=Asia/Tokyo`)).toEqual({ version: 1, tripId: '' });
    expect(glassesQuery(`${base}/${token}.json?v=2&trip=${SECOND}&z=Asia/Tokyo`)).toEqual({ version: 2, tripId: SECOND });
  });

  it('gives the card one path of its own and takes no other from the answers before it', () => {
    expect(feedRequest(`${base}/widget.json?t=${token}`).kind).toBe('widget');
    for (const path of ['widget', 'widget.ics', 'widgets.json', `${token}.json`, `${token}.ics`, token, '']) {
      expect(feedRequest(`${base}/${path}?t=${token}`).kind, path).not.toBe('widget');
    }
  });
});
