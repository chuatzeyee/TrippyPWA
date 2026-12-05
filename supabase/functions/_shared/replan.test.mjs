// replan-days (spec 003, US2): pure parts. Request parsing, day ranges, the
// owner or editor check, the per-trip daily budget, the prompt blocks (BOOKED
// FACTS, KEEP, DAYS AFTER) and the merge that puts the traveller's own and
// booked stops back exactly as they were.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { buildPromptAndSchema } from './generation.ts';
import {
  parseReplanRequest, contiguousRanges, pastDays, canEditTrip, bumpReplanCalls,
  stripPersonal, isKept, replanBlock, mergeDay, proposalActivity, PROPOSAL_COLUMNS,
  REPLAN_CALLS_PER_DAY,
} from './replan.mjs';

const UUID = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';

// A trip with every kind of personal detail FR-019 forbids in the prompt.
const trip = () => ({
  id: UUID,
  user_id: 'owner-1',
  start_date: '2027-05-25',
  end_date: '2027-05-29',
  wizard_state: {
    destination: { name: 'Melbourne', currencyCode: 'AUD', currencySymbol: 'A$' },
    dates: { start: '2027-05-25', end: '2027-05-29' },
    travelers: 2,
    style: { pace: 3, activities: ['food'] },
    flights: { settled: true, booked: {
      outbound: { flightNumber: 'SQ237', arrive: '2027-05-25T18:05', bookingRef: 'PNRSECRET1', seats: '12A 12B', baggage: '2x30kg BAGSECRET', manageUrl: 'https://airline.example/manage/MANAGESECRET' },
    } },
  },
  extras: {
    flights: {
      outbound: { booked: true, flightNumber: 'SQ237', depart: '2027-05-25T09:00, SIN', arrive: '2027-05-25T18:05, MEL', bookingRef: 'PNRSECRET1', seats: '12A 12B', baggage: '2x30kg BAGSECRET', url: 'https://airline.example/URLSECRET', manageUrl: 'https://airline.example/manage/MANAGESECRET' },
      inbound: { booked: true, flightNumber: 'SQ238', depart: '2027-05-29T15:00, MEL', bookingRef: 'PNRSECRET2' },
    },
    accommodation: [{ booked: true, name: 'Hotel Windsor', address: '111 Spring St', city: 'Melbourne', checkIn: '2027-05-25', checkOut: '2027-05-29', bookingRef: 'HOTELSECRET', url: 'https://hotel.example/HOTELURLSECRET' }],
  },
  itinerary_days: [
    { day_number: 1, date: '2027-05-25', title: 'Arrival', activities: [
      { id: 'a1', start_time: '19:30', title: 'Hotel check-in', venue_name: 'Hotel Windsor', category: 'hotel', origin: 'ai', booking: {} },
    ] },
    { day_number: 2, date: '2027-05-26', title: 'Laneways', activities: [
      { id: 'b1', start_time: '09:00', title: 'Breakfast', venue_name: 'Hardware Societe', venue_address: '120 Hardware St', category: 'restaurant', origin: 'ai', booking: {} },
      { id: 'b2', start_time: '11:00', title: 'My gallery visit', venue_name: 'NGV International', venue_address: '180 St Kilda Rd', category: 'culture', duration_minutes: 120, origin: 'user', booking: {}, photo_url: 'https://img.example/ngv.jpg', notes: 'meet Sam' },
      { id: 'b3', start_time: '19:00', title: 'Dinner at Chin Chin', venue_name: 'Chin Chin', venue_address: '125 Flinders Ln', category: 'restaurant', duration_minutes: 90, origin: 'ai', booking: { booked: true, time: '19:00', party: 2, ref: 'TABLESECRET', url: 'https://resy.example/TABLEURLSECRET', name: 'Chin Chin' } },
    ] },
    { day_number: 3, date: '2027-05-27', title: 'Yarra Valley', activities: [
      { id: 'c1', start_time: '08:30', title: 'Train to Lilydale', venue_name: 'Flinders Street Station', category: 'transport', origin: 'ai', booking: {} },
      { id: 'c2', start_time: '13:00', title: 'Lunch', venue_name: 'Oakridge Wines', category: 'restaurant', origin: 'ai', booking: {} },
    ] },
    { day_number: 4, date: '2027-05-28', title: 'Bayside', activities: [
      { id: 'd1', start_time: '10:00', title: 'Brighton boxes', venue_name: 'Brighton Beach', venue_address: 'Esplanade, Brighton', category: 'nature', origin: 'ai', booking: {} },
    ] },
    { day_number: 5, date: '2027-05-29', title: 'Departure', activities: [] },
  ],
});

const SECRETS = ['PNRSECRET', 'BAGSECRET', 'MANAGESECRET', 'URLSECRET', 'HOTELSECRET', 'HOTELURLSECRET', 'TABLESECRET', 'TABLEURLSECRET', '12A'];
const PROMPT_SECRETS = [...SECRETS, 'https://'];

describe('parseReplanRequest', () => {
  it('accepts a trip id and 1 to 4 day numbers, sorted and unique', () => {
    expect(parseReplanRequest({ tripId: UUID, days: [3, 2, 3] })).toEqual({ ok: true, tripId: UUID, days: [2, 3] });
  });
  it('rejects bad input', () => {
    for (const body of [null, {}, { tripId: 'x', days: [1] }, { tripId: UUID }, { tripId: UUID, days: [] },
      { tripId: UUID, days: [1, 2, 3, 4, 5] }, { tripId: UUID, days: [0] }, { tripId: UUID, days: [1.5] }, { tripId: UUID, days: ['2'] }]) {
      expect(parseReplanRequest(body).ok).toBe(false);
    }
  });
});

describe('contiguousRanges', () => {
  it('groups consecutive days', () => {
    expect(contiguousRanges([2, 3, 5, 7, 8])).toEqual([{ from: 2, to: 3 }, { from: 5, to: 5 }, { from: 7, to: 8 }]);
    expect(contiguousRanges([4])).toEqual([{ from: 4, to: 4 }]);
  });
});

describe('pastDays', () => {
  it('lists days whose date is before today (UTC)', () => {
    expect(pastDays([1, 2, 3], '2027-05-25', '2027-05-26')).toEqual([1]);
    expect(pastDays([1, 2], '2027-05-25', '2027-05-25')).toEqual([]);
    expect(pastDays([1], null, '2027-05-26')).toEqual([]);
  });
});

describe('canEditTrip', () => {
  const t = { user_id: 'owner-1' };
  it('allows the owner and editors by id or invited email', () => {
    expect(canEditTrip(t, [], { id: 'owner-1' })).toBe(true);
    expect(canEditTrip(t, [{ role: 'editor', user_id: 'u2', invited_email: 'x@y.z' }], { id: 'u2', email: '' })).toBe(true);
    expect(canEditTrip(t, [{ role: 'editor', user_id: null, invited_email: 'Ann@Mail.com' }], { id: 'u3', email: 'ann@mail.com' })).toBe(false); // an unclaimed invite email is not enough
  });
  it('refuses viewers and strangers', () => {
    expect(canEditTrip(t, [{ role: 'viewer', user_id: 'u2', invited_email: 'a@b.c' }], { id: 'u2', email: 'a@b.c' })).toBe(false);
    expect(canEditTrip(t, [], { id: 'u9', email: 'z@z.z' })).toBe(false);
    expect(canEditTrip(t, [{ role: 'editor', user_id: null, invited_email: '' }], { id: 'u9', email: '' })).toBe(false);
  });
});

describe('bumpReplanCalls', () => {
  it('counts calls per day and stops at the limit, keeping other extras', () => {
    const r1 = bumpReplanCalls({ cover: 'c' }, '2027-05-26');
    expect(r1).toEqual({ exceeded: false, extras: { cover: 'c', replanCalls: { day: '2027-05-26', calls: 1 } } });
    const full = { replanCalls: { day: '2027-05-26', calls: REPLAN_CALLS_PER_DAY } };
    expect(bumpReplanCalls(full, '2027-05-26').exceeded).toBe(true);
    expect(bumpReplanCalls(full, '2027-05-27')).toEqual({ exceeded: false, extras: { replanCalls: { day: '2027-05-27', calls: 1 } } });
    expect(REPLAN_CALLS_PER_DAY).toBe(20);
  });
  it('does not mutate the input', () => {
    const extras = Object.freeze({ replanCalls: Object.freeze({ day: '2027-05-26', calls: 3 }) });
    expect(bumpReplanCalls(extras, '2027-05-26').extras.replanCalls.calls).toBe(4);
  });
});

describe('stripPersonal', () => {
  it('drops refs, links, seats and bags at any depth without mutating', () => {
    const t = trip();
    const clean = stripPersonal(t);
    const text = JSON.stringify(clean);
    for (const s of SECRETS) expect(text).not.toContain(s);
    expect(clean.extras.flights.outbound.flightNumber).toBe('SQ237');
    expect(clean.itinerary_days[1].activities[2].booking).toEqual({ booked: true, time: '19:00', party: 2, name: 'Chin Chin' });
    expect(t.extras.flights.outbound.bookingRef).toBe('PNRSECRET1');
  });
});

describe('isKept', () => {
  it('keeps user stops and booked stops', () => {
    const [, d2] = trip().itinerary_days;
    expect(d2.activities.map(isKept)).toEqual([false, true, true]);
  });
});

describe('replanBlock', () => {
  it('has BOOKED FACTS, KEEP and DAYS AFTER for the range', () => {
    const block = replanBlock(trip(), { from: 2, to: 3 });
    expect(block).toContain('BOOKED FACTS (fixed, never move or drop these)');
    expect(block).toContain('Day 2: booked Chin Chin, 125 Flinders Ln at 19:00');
    expect(block).toContain('Hotel Windsor');
    expect(block).toContain('KEEP (the traveller\'s own stops)');
    expect(block).toMatch(/Day 2: 11:00 My gallery visit at NGV International, 180 St Kilda Rd/);
    expect(block).toMatch(/Day 2: 19:00 Dinner at Chin Chin at Chin Chin, 125 Flinders Ln/);
    expect(block).toContain('DAYS AFTER');
    expect(block).toMatch(/Day 4 \(Bayside\) starts with Brighton boxes at Brighton Beach, Esplanade, Brighton/);
    expect(block).not.toContain('Hardware Societe');
  });
  it('includes arrival and check-in facts on day 1', () => {
    const block = replanBlock(trip(), { from: 1, to: 1 });
    expect(block).toContain('flight SQ237 lands at 18:05 (MEL)');
    expect(block).toContain('check in at Hotel Windsor');
  });
  it('leaves out empty blocks and has no AI artefact glyphs', () => {
    const block = replanBlock(trip(), { from: 5, to: 5 });
    expect(block).not.toContain('KEEP');
    expect(block).not.toContain('DAYS AFTER');
    expect(block).toContain('flight SQ238 leaves at 15:00');
    expect(replanBlock(trip(), { from: 2, to: 3 })).not.toMatch(/[–—·•]/);
  });
  it('never carries refs, links, seats or bags (FR-019)', () => {
    const text = replanBlock(trip(), { from: 1, to: 5 });
    for (const s of PROMPT_SECRETS) expect(text).not.toContain(s);
  });
});

describe('buildPromptAndSchema with replan', () => {
  const ws = { destination: { name: 'Melbourne', currencyCode: 'AUD', currencySymbol: 'A$' }, dates: { start: '2027-05-25', end: '2027-06-03' }, travelers: 2, style: { pace: 3, activities: ['food', 'art'] }, flights: { settled: true, booked: { outbound: { flightNumber: 'SQ237', arrive: '2027-05-25T18:05', bookingRef: 'ABC123', seats: '12A' } } } };
  const prior = [{ day_number: 1, title: 'Arrival', activities: [{ venue_name: 'Chin Chin', category: 'restaurant' }] }];
  const hash = (o) => { const r = buildPromptAndSchema(ws, o); return createHash('sha256').update(r.prompt + '\u0000' + r.systemPrompt + '\u0000' + JSON.stringify(r.geminiSchema)).digest('hex'); };

  it('is byte-identical to generation before the option existed when it is absent', () => {
    // Hashes captured from generation.ts before the replan option was added; re-pinned 2026-12-06 when
    // the chunk prompt grew the word "luggage" in its do-not-include list.
    expect(hash({})).toBe('ad4860a9352a40085024bd397f7abe308e4d53c879a29048cd14e03ed2f23a38');
    expect(hash({ dayFrom: 2, dayTo: 4, includeExtras: false, priorDays: prior })).toBe('7045ef6af8ef14a00aa11c6f0755c5592b50be6621d153087fb1e333348e46ad');
    expect(hash({ dayFrom: 2, dayTo: 4, includeExtras: false, priorDays: prior, replan: '' })).toBe('7045ef6af8ef14a00aa11c6f0755c5592b50be6621d153087fb1e333348e46ad');
  });

  it('appends the replan block to the prompt', () => {
    const base = buildPromptAndSchema(ws, { dayFrom: 2, dayTo: 3, includeExtras: false, priorDays: prior });
    const withBlock = buildPromptAndSchema(ws, { dayFrom: 2, dayTo: 3, includeExtras: false, priorDays: prior, replan: 'BOOKED FACTS x' });
    expect(withBlock.prompt).toBe(`${base.prompt}\n\nBOOKED FACTS x`);
    expect(withBlock.systemPrompt).toBe(base.systemPrompt);
  });

  it('the full re-plan prompt carries no refs, links, seats or bags (FR-019)', () => {
    const t = trip();
    const clean = stripPersonal(t);
    const { prompt, systemPrompt } = buildPromptAndSchema(clean.wizard_state, {
      dayFrom: 2, dayTo: 3, includeExtras: false, priorDays: clean.itinerary_days.slice(0, 1), replan: replanBlock(t, { from: 2, to: 3 }),
    });
    for (const s of PROMPT_SECRETS) expect(prompt + systemPrompt).not.toContain(s);
    expect(prompt).toContain('BOOKED FACTS');
  });
});

describe('mergeDay', () => {
  const original = () => trip().itinerary_days[1];
  const ai = (over = []) => [
    { time_slot: 'morning', sort_order: 0, start_time: '08:30', title: 'Coffee', venue_name: 'Patricia', category: 'cafe', duration_minutes: 30 },
    { time_slot: 'afternoon', sort_order: 1, start_time: '14:00', title: 'Gallery', venue_name: 'NGV International', category: 'culture', duration_minutes: 90 },
    ...over,
  ];

  it('puts moved kept stops back at their time with origin and booking, new stops are ai', () => {
    const out = mergeDay({ aiActivities: ai(), original: original(), facts: [] });
    expect(out.map((a) => a.title)).toEqual(['Coffee', 'My gallery visit', 'Dinner at Chin Chin']);
    const ngv = out[1];
    expect(ngv).toMatchObject({ start_time: '11:00', origin: 'user', photo_url: 'https://img.example/ngv.jpg', notes: 'meet Sam', sort_order: 1 });
    expect(ngv.id).toBeUndefined();
    expect(out[2].booking).toEqual(original().activities[2].booking);
    expect(out[2].origin).toBe('ai');
    expect(out[0]).toMatchObject({ origin: 'ai', booking: {} });
    expect(out.some((a) => a.clash)).toBe(false);
    for (const a of out) expect(Object.keys(a).every((k) => PROPOSAL_COLUMNS.includes(k) || k === 'clash' || k === 'clashReason')).toBe(true);
  });

  it('flags a kept stop that overlaps a booked fact time', () => {
    const facts = [{ kind: 'booking', day: 2, time: '11:30', label: 'Tour', place: '', activityId: 'zz' }];
    const out = mergeDay({ aiActivities: ai(), original: original(), facts });
    const ngv = out.find((a) => a.title === 'My gallery visit');
    expect(ngv.clash).toBe(true);
    expect(ngv.clashReason).toBe('Overlaps Tour at 11:30');
    expect(ngv.clashReason).not.toMatch(/[–—·•]/);
  });

  it('flags kept stops before a landing or too close to a departure', () => {
    const facts = [{ kind: 'arrival', day: 2, time: '10:30', label: 'flight SQ237', place: 'MEL' }];
    const out = mergeDay({ aiActivities: [], original: original(), facts });
    expect(out.find((a) => a.title === 'My gallery visit')).toMatchObject({ clash: true, clashReason: 'Before flight SQ237 lands' });
    const dep = [{ kind: 'departure', day: 2, time: '21:00', label: 'flight SQ238', place: 'MEL' }];
    const out2 = mergeDay({ aiActivities: [], original: original(), facts: dep });
    expect(out2.find((a) => a.title === 'Dinner at Chin Chin')).toMatchObject({ clash: true, clashReason: 'Too close to flight SQ238' });
    expect(out2.find((a) => a.title === 'My gallery visit').clash).toBeUndefined();
  });

  it('does not flag a booked stop against its own fact', () => {
    const facts = [{ kind: 'booking', day: 2, time: '19:00', label: 'Chin Chin', place: '', activityId: 'b3' }];
    const out = mergeDay({ aiActivities: ai(), original: original(), facts });
    expect(out.find((a) => a.title === 'Dinner at Chin Chin').clash).toBeUndefined();
  });

  it('does not mutate inputs', () => {
    const orig = original();
    const snapshot = JSON.stringify(orig);
    const list = ai();
    const listSnap = JSON.stringify(list);
    mergeDay({ aiActivities: list, original: orig, facts: [] });
    expect(JSON.stringify(orig)).toBe(snapshot);
    expect(JSON.stringify(list)).toBe(listSnap);
  });
});

describe('proposalActivity', () => {
  it('keeps only the replace_days columns', () => {
    const a = proposalActivity({ id: 'x', day_id: 'y', created_at: 'z', title: 'T', photo_status: 'ok', origin: 'user', booking: { booked: true } });
    expect(a.id).toBeUndefined();
    expect(a.day_id).toBeUndefined();
    expect(a.photo_status).toBeUndefined();
    expect(a).toMatchObject({ title: 'T', origin: 'user', booking: { booked: true } });
    expect(proposalActivity({ origin: 'weird' }).origin).toBe('ai');
  });
});
