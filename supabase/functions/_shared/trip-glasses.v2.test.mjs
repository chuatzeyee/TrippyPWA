// Version 2 of the glasses answer: a short list of trips and one whole trip. Invented trips only.
import { describe, it, expect } from 'vitest';
import { zonedInstant } from './trip-calendar.mjs';
import { sampleTrip, REFS, TRIP_ID } from './trip-calendar.test-kit.mjs';
import { GLASSES_VERSION_2, NOT_LINKED_BODY_2, glassesAnswer, glassesAnswer2, glassesChoice, glassesList, glassesTrip, trimTrip } from './trip-glasses.mjs';

const DAY = 86_400_000;
const at = (date, time, zone = 'Asia/Tokyo') => zonedInstant(date, time, zone);
const uuid = (n) => `${String(n).padStart(8, '0')}-2222-4333-8444-555555555555`;
/** A small invented trip: number, first and last date, and columns to replace. */
const trip = (n, start_date, end_date, over = {}) => sampleTrip({ id: uuid(n), title: `Trip ${n}`, start_date, end_date, user_id: 'user-secret-id', ...over });
const ids = (list) => list.map((entry) => entry.id);

describe('glassesList', () => {
  const past = trip(1, '2026-12-20', '2026-12-28');
  const live = trip(2, '2027-01-10', '2027-01-20');
  const soon = trip(3, '2027-02-01', '2027-02-03');
  const later = trip(4, '2027-03-01', '2027-03-05');
  const all = [later, soon, live, past];

  it('gives each entry five keys in order, and nothing else of the row', () => {
    const list = glassesList([live], at('2027-01-14', '09:00'));
    expect(list).toEqual([{ id: uuid(2), title: 'Trip 2', start_date: '2027-01-10', end_date: '2027-01-20', timezone: 'Asia/Tokyo' }]);
    expect(Object.keys(list[0])).toEqual(['id', 'title', 'start_date', 'end_date', 'timezone']);
    const text = JSON.stringify(glassesList([trip(2, '2027-01-10T00:00:00Z', '2027-01-20', { id: 7 })], at('2027-01-14', '09:00')));
    expect(text).toBe('[{"id":"7","title":"Trip 2","start_date":"2027-01-10","end_date":"2027-01-20","timezone":"Asia/Tokyo"}]');
    for (const gone of ['user-secret-id', 'status', 'wizard_state', 'extras', ...REFS]) expect(text, gone).not.toContain(gone);
  });

  it('lists the trips going on, then those to come, then those just over', () => {
    expect(ids(glassesList(all, at('2027-01-01', '09:00')))).toEqual([uuid(2), uuid(3), uuid(4), uuid(1)]); // before: 1 ended 3 days ago
    expect(ids(glassesList(all, at('2027-01-14', '09:00')))).toEqual([uuid(2), uuid(3), uuid(4)]); // inside 2: 1 ended 16 days ago
    expect(ids(glassesList(all, at('2027-01-25', '09:00')))).toEqual([uuid(3), uuid(4), uuid(2)]); // after 2
    expect(ids(glassesList(all, at('2026-12-24', '09:00')))).toEqual([uuid(1), uuid(2), uuid(3), uuid(4)]); // inside 1
    expect(glassesList(all, at('2028-01-01', '09:00'))).toEqual([]);
    expect(glassesList([], at('2027-01-14', '09:00'))).toEqual([]);
    expect(glassesList(null, at('2027-01-14', '09:00'))).toEqual([]);
  });

  it('keeps a trip for 14 days after its last midnight in its own zone, and no longer', () => {
    const end = at('2026-12-29', '00:00');
    expect(ids(glassesList([past], end - 1))).toEqual([uuid(1)]); // still going on
    expect(ids(glassesList([past], end))).toEqual([uuid(1)]); // just over
    expect(ids(glassesList([past], end + 13 * DAY))).toEqual([uuid(1)]);
    expect(ids(glassesList([past], end + 14 * DAY - 1))).toEqual([uuid(1)]);
    expect(glassesList([past], end + 14 * DAY)).toEqual([]);
    expect(glassesList([past], end + 15 * DAY)).toEqual([]);
  });

  it('places each trip by its own zone, far west and far east included', () => {
    const west = trip(5, '2027-01-10', '2027-01-12', { timezone: 'Pacific/Honolulu', wizard_state: {} });
    const east = trip(6, '2027-01-10', '2027-01-12', { timezone: 'Pacific/Kiritimati', wizard_state: {} });
    const none = trip(7, '2027-01-10', '2027-01-12', { timezone: null, wizard_state: {} });
    const westEnd = Date.parse('2027-01-13T10:00:00Z'); // midnight in Honolulu
    const eastEnd = Date.parse('2027-01-12T10:00:00Z'); // midnight on Kiritimati
    expect(ids(glassesList([west, east], eastEnd - 1))).toEqual([uuid(5), uuid(6)]); // both going on
    expect(ids(glassesList([west, east], eastEnd))).toEqual([uuid(5), uuid(6)]); // 6 over, listed after
    expect(ids(glassesList([west, east], westEnd + 14 * DAY - 1))).toEqual([uuid(5)]);
    expect(glassesList([west, east], westEnd + 14 * DAY)).toEqual([]);
    expect(ids(glassesList([east], eastEnd + 14 * DAY - 1))).toEqual([uuid(6)]);
    expect(glassesList([east], eastEnd + 14 * DAY)).toEqual([]);
    const [entry] = glassesList([none], Date.parse('2027-01-11T00:00:00Z'));
    expect(Object.keys(entry)).toEqual(['id', 'title', 'start_date', 'end_date']);
    expect(glassesList([none], Date.parse('2027-01-13T00:00:00Z') + 14 * DAY)).toEqual([]);
  });

  it('caps the list at nine going on, five to come and three just over, seventeen in all', () => {
    const now = at('2027-01-14', '09:00');
    // Ten plans overlap the 14th (variants of one trip): the first nine by start are listed.
    const lives = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => trip(n, `2027-01-${String(n).padStart(2, '0')}`, '2027-01-20'));
    const comes = [11, 12, 13, 14, 15, 16].map((n) => trip(n, `2027-02-${n}`, `2027-02-${n + 1}`));
    const overs = [21, 22, 23, 24].map((n) => trip(n, '2026-12-28', `2027-01-0${n - 15}`)); // ended on the 6th to the 9th
    const list = glassesList([...overs, ...comes.slice().reverse(), ...lives.slice().reverse()], now);
    expect(ids(list)).toEqual([...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(uuid), uuid(11), uuid(12), uuid(13), uuid(14), uuid(15), uuid(24), uuid(23), uuid(22)]);
    expect(list).toHaveLength(17);
    // Under the 20 items a list of the glasses holds, and small.
    expect(JSON.stringify(list).length).toBeLessThan(2700);
  });

  it('orders trips that start on one day by id, and those just over by the latest end', () => {
    const now = at('2027-01-25', '09:00');
    const a = trip(1, '2027-01-10', '2027-01-15');
    const b = trip(2, '2027-01-10', '2027-01-20');
    const c = trip(3, '2027-01-12', '2027-01-20');
    expect(ids(glassesList([c, a, b], now))).toEqual([uuid(2), uuid(3), uuid(1)]);
    expect(ids(glassesList([trip(9, '2027-02-01', '2027-02-02'), trip(8, '2027-02-01', '2027-02-09')], now))).toEqual([uuid(8), uuid(9)]);
  });

  it('trims a title and cuts it to 80 code points, never through a character', () => {
    const now = at('2027-01-14', '09:00');
    const long = `  ${'\u{20000}'.repeat(79)}ab  `;
    const [entry] = glassesList([trip(2, '2027-01-10', '2027-01-20', { title: long })], now);
    expect([...entry.title]).toHaveLength(80);
    expect(entry.title).toBe(`${'\u{20000}'.repeat(79)}a`);
    expect(glassesList([trip(2, '2027-01-10', '2027-01-20', { title: `${'ō'.repeat(85)}` })], now)[0].title).toBe('ō'.repeat(80));
    expect(glassesList([trip(2, '2027-01-10', '2027-01-20', { title: '  Short  ' })], now)[0].title).toBe('Short');
    for (const title of [null, undefined, 7, { secret: 'inside' }]) {
      expect(glassesList([trip(2, '2027-01-10', '2027-01-20', { title })], now)[0].title).toBe('');
    }
  });

  it('never lists a plan a calendar would not hold', () => {
    const now = at('2027-01-14', '09:00');
    const not = [
      sampleTrip({ status: 'generating' }), sampleTrip({ status: 'failed' }), sampleTrip({ start_date: null }), sampleTrip({ end_date: 'soon' }),
      sampleTrip({ extras: { importPending: true } }), sampleTrip({ wizard_state: { compareOf: TRIP_ID } }),
    ];
    for (const row of not) expect(glassesList([row], now)).toEqual([]);
  });

  it('does not change what it is given, and refuses something that is not an instant', () => {
    const before = JSON.stringify(all);
    glassesList(all, at('2027-01-14', '09:00'));
    expect(JSON.stringify(all)).toBe(before);
    for (const value of [NaN, '2027-01-14', undefined, null]) expect(() => glassesList(all, value)).toThrow(TypeError);
  });
});

describe('glassesAnswer2', () => {
  const nowMs = at('2027-01-14', '09:38');
  const live = () => sampleTrip({ user_id: 'user-secret-id' });
  const soon = () => trip(3, '2027-02-01', '2027-02-03');
  const over = () => trip(1, '2027-01-05', '2027-01-08');
  const old = () => trip(4, '2026-12-01', '2026-12-05');
  const rows = () => [soon(), old(), live(), over()];
  const read = (options) => JSON.parse(glassesAnswer2(rows(), { nowMs, ...options }).body);

  it('answers the keys in order, with the list and the automatic trip', () => {
    const parsed = read({});
    expect(Object.keys(parsed)).toEqual(['v', 'linked', 'generatedAt', 'refs', 'auto', 'pick', 'trips', 'trip']);
    expect(parsed).toMatchObject({ v: 2, linked: true, generatedAt: '2027-01-14T00:38:00.000Z', refs: false, auto: TRIP_ID, pick: 'auto' });
    expect(GLASSES_VERSION_2).toBe(2);
    expect(parsed.trips).toEqual(glassesList(rows(), nowMs));
    expect(ids(parsed.trips)).toEqual([TRIP_ID, uuid(3), uuid(1)]);
    expect(parsed.trip).toEqual(trimTrip(live(), { refs: false }));
  });

  it('names as automatic the trip version 1 would send, and always lists it', () => {
    for (const now of [at('2026-12-10', '09:00'), at('2027-01-10', '09:00'), nowMs, at('2027-01-20', '09:00'), at('2027-02-02', '09:00'), at('2027-02-10', '09:00'), at('2028-01-01', '09:00')]) {
      const parsed = JSON.parse(glassesAnswer2(rows(), { nowMs: now }).body);
      const chosen = glassesTrip(rows(), now);
      expect(parsed.auto).toBe(chosen ? chosen.id : null);
      if (chosen) expect(ids(parsed.trips)).toContain(parsed.auto);
      expect(parsed.trip?.id ?? null).toBe(parsed.auto);
      expect(parsed.pick).toBe('auto');
    }
  });

  it('answers a listed trip that is asked for by its id', () => {
    for (const id of [uuid(3), uuid(1), TRIP_ID]) {
      const parsed = read({ tripId: id });
      expect(parsed.pick).toBe('id');
      expect(parsed.trip.id).toBe(id);
      expect(parsed.auto).toBe(TRIP_ID);
    }
    expect(read({ tripId: uuid(3) }).trip).toEqual(trimTrip(soon(), { refs: false }));
  });

  it('answers the automatic trip for any id that is not listed, and never says which kind it was', () => {
    const LETTERED = 'abcdef01-2222-4333-8444-555555555555';
    const lettered = [...rows(), trip(0, '2027-02-10', '2027-02-12', { id: LETTERED })];
    expect(JSON.parse(glassesAnswer2(lettered, { nowMs, tripId: LETTERED }).body)).toMatchObject({ pick: 'id', trip: { id: LETTERED } });
    expect(glassesAnswer2(lettered, { nowMs, tripId: LETTERED.toUpperCase() }).body).toBe(glassesAnswer2(lettered, { nowMs }).body);
    const plain = glassesAnswer2(rows(), { nowMs });
    const capped = [5, 6, 7, 8, 9, 10].map((n) => trip(n, `2027-03-${n + 10}`, `2027-03-${n + 11}`));
    const unlisted = [
      uuid(4), // the owner's own, over for more than 14 days
      'aaaaaaaa-2222-4333-8444-555555555555', // of another user, or not there at all: never in the rows read
      'not-an-id', LETTERED.toUpperCase(), `${TRIP_ID} `, ` ${TRIP_ID}`, '', null, undefined, 7, {}, [TRIP_ID],
    ];
    for (const tripId of unlisted) {
      const answer = glassesAnswer2(rows(), { nowMs, tripId });
      expect(answer.body, String(tripId)).toBe(plain.body);
      expect(answer.tagged).toBe(plain.tagged);
    }
    const sixth = glassesAnswer2([...rows(), ...capped], { nowMs, tripId: uuid(10) }); // real and coming, past the cap of five
    expect(sixth.body).toBe(glassesAnswer2([...rows(), ...capped], { nowMs }).body);
    expect(sixth.body).not.toContain(uuid(10));
    const draft = sampleTrip({ id: uuid(77), status: 'generating' });
    expect(glassesAnswer2([...rows(), draft], { nowMs, tripId: uuid(77) }).body).toBe(plain.body);
    expect(plain.body).not.toContain(uuid(4));
  });

  it('answers a null trip and an empty list when nothing is listed', () => {
    const empty = { v: 2, linked: true, generatedAt: '2027-01-14T00:38:00.000Z', refs: false, auto: null, pick: 'auto', trips: [], trip: null };
    expect(JSON.parse(glassesAnswer2([], { nowMs }).body)).toEqual(empty);
    expect(JSON.parse(glassesAnswer2(null, { nowMs, tripId: TRIP_ID }).body)).toEqual(empty);
    const ended = JSON.parse(glassesAnswer2([over()], { nowMs }).body);
    expect(ended).toMatchObject({ auto: null, pick: 'auto', trip: null });
    expect(ids(ended.trips)).toEqual([uuid(1)]);
    expect(JSON.parse(glassesAnswer2([over()], { nowMs, tripId: uuid(1) }).body)).toMatchObject({ auto: null, pick: 'id', trip: { id: uuid(1) } });
  });

  it('shows references only for refs true, in the trip alone, and never the user id', () => {
    const shown = glassesAnswer2(rows(), { nowMs, refs: true });
    for (const ref of REFS) expect(shown.body).toContain(ref);
    expect(JSON.parse(shown.body).refs).toBe(true);
    expect(JSON.stringify(JSON.parse(shown.body).trips)).not.toMatch(new RegExp(REFS.join('|')));
    for (const refs of [false, undefined, 'true', 1]) {
      for (const tripId of ['', uuid(3), TRIP_ID]) {
        const { body } = glassesAnswer2(rows(), { nowMs, refs, tripId });
        expect(JSON.parse(body).refs).toBe(false);
        for (const ref of REFS) expect(body).not.toContain(ref);
        expect(body).not.toMatch(/"bookingRef"|"ref"/);
      }
    }
    for (const refs of [true, false]) expect(glassesAnswer2(rows(), { nowMs, refs, tripId: uuid(3) }).body).not.toMatch(/user-secret-id|user_id/);
  });

  it('tags the answer without its instant, one tag for each trip asked', () => {
    const one = glassesAnswer2(rows(), { nowMs, tripId: uuid(3) });
    const two = glassesAnswer2(rows(), { nowMs: nowMs + 60_000, tripId: uuid(3) });
    expect(two.body).not.toBe(one.body);
    expect(two.tagged).toBe(one.tagged);
    expect(one.tagged).not.toContain('generatedAt');
    const { generatedAt, ...rest } = JSON.parse(one.body);
    expect(generatedAt).toBe('2027-01-14T00:38:00.000Z');
    expect(one.tagged).toBe(JSON.stringify(rest));
    expect(glassesAnswer2(rows(), { nowMs }).tagged).not.toBe(one.tagged);
    expect(glassesAnswer2(rows(), { nowMs, refs: true, tripId: uuid(3) }).tagged).not.toBe(one.tagged);
  });

  it('changes every tag when a listed title or date changes, and only its own when a trip changes inside', () => {
    const one = glassesAnswer2(rows(), { nowMs, tripId: uuid(3) });
    const renamed = [soon(), old(), sampleTrip({ title: 'Renamed' }), over()];
    expect(glassesAnswer2(renamed, { nowMs, tripId: uuid(3) }).tagged).not.toBe(one.tagged);
    const inside = [soon(), old(), sampleTrip({ itinerary_days: [] }), over()];
    expect(glassesAnswer2(inside, { nowMs, tripId: uuid(3) }).tagged).toBe(one.tagged);
    expect(glassesAnswer2(inside, { nowMs }).tagged).not.toBe(glassesAnswer2(rows(), { nowMs }).tagged);
  });

  it('is built from the version 2 trim, which equals the trim of version 1 when the rows hold no weather and no stay coordinates', () => {
    const chosen = glassesTrip(rows(), nowMs);
    expect(read({}).trip).toEqual(trimTrip(chosen, { refs: false, version: 2 }));
    expect(JSON.stringify(read({}).trip)).toBe(JSON.stringify(trimTrip(chosen, { refs: false })));
    expect(JSON.stringify(read({ refs: true }).trip)).toBe(JSON.stringify(JSON.parse(glassesAnswer(rows(), { nowMs, refs: true }).body).trip));
  });

  it('has one fixed body for a link that is not there, and refuses something that is not an instant', () => {
    expect(NOT_LINKED_BODY_2).toBe('{"v":2,"linked":false}');
    expect(() => glassesAnswer2(rows(), {})).toThrow(TypeError);
    expect(() => glassesAnswer2(rows())).toThrow(TypeError);
  });
});

describe('glassesChoice', () => {
  const live = trip(2, '2027-01-10', '2027-01-20');
  const soon = trip(3, '2027-02-01', '2027-02-03');
  const past = trip(1, '2026-12-28', '2027-01-08');
  const all = [soon, past, live];
  const now = at('2027-01-14', '09:00');

  it('gives the automatic trip, the listed rows and the one asked for, as the rows given', () => {
    const choice = glassesChoice(all, now, uuid(3));
    expect(choice.auto).toBe(live);
    expect(choice.listed).toEqual([live, soon, past]);
    expect(choice.asked).toBe(soon);
    expect(choice.chosen).toBe(soon);
    expect(glassesChoice(all, now, uuid(1)).chosen).toBe(past);
  });

  it('chooses the automatic trip for no id and for an id that is not listed', () => {
    for (const tripId of [undefined, '', null, 7, {}, uuid(9), ` ${uuid(2)}`, `${uuid(2)}0`, 'x']) {
      const choice = glassesChoice(all, now, tripId);
      expect(choice.asked, String(tripId)).toBeUndefined();
      expect(choice.chosen, String(tripId)).toBe(live);
    }
    expect(glassesChoice(all, now).chosen).toBe(live);
  });

  it('chooses nothing when no trip is going on or coming, and still lists the one just over', () => {
    const choice = glassesChoice([past], now);
    expect(choice).toMatchObject({ auto: null, chosen: null, asked: undefined });
    expect(choice.listed).toEqual([past]);
    expect(() => glassesChoice(all, undefined)).toThrow(TypeError);
  });

  it('is the choice version 2 answers with', () => {
    const answer = JSON.parse(glassesAnswer2(all, { nowMs: now, tripId: uuid(3) }).body);
    expect(answer).toMatchObject({ auto: uuid(2), pick: 'id' });
    expect(answer.trip.id).toBe(uuid(3));
    expect(ids(answer.trips)).toEqual(ids(glassesChoice(all, now).listed));
  });
});
