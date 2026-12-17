// The row above the first stop of a day: when it shows, what it says, and the run a saved stay starts.
import { describe, it, expect, vi } from 'vitest';
import { firstWayStates, firstWayHtml, staysMoved, bindFirstWay, startAskHtml } from './first-stop-way.js';
import { fillFirstStops } from '../services/transport-fill.js';
import { sheetModel } from './booking-sheet-html.js';

const stop = (id, more = {}) => ({ id, title: id, category: 'food', transport_options: [], getting_there: '', ...more });
const hotel = { name: 'Quay Hotel', address: '1 Quay Road', checkIn: '2027-05-01', checkOut: '2027-05-03' };
const trip = (extras, days) => ({ id: 't1', extras, itinerary_days: days ?? [
  { date: '2027-05-01', activities: [stop('a1'), stop('a2')] },
  { date: '2027-05-02', activities: [stop('b1'), stop('b2')] },
] });
const FORBIDDEN = /[—–·•→…]/;

describe('firstWayStates', () => {
  it('asks at the first stop of each day while no stay is known', () => {
    const rows = firstWayStates(trip({ accommodation: [{ name: 'A suggestion' }] }), true);
    expect([...rows]).toEqual([['a1', { stay: '', busy: false, section: true }], ['b1', { stay: '', busy: false, section: true }]]);
    expect(firstWayStates(trip({}), true).get('a1')).toEqual({ stay: '', busy: false, section: false });
  });
  it('names the stay once it has dates: every day on a trip with no journey, later days on one that flies', () => {
    expect([...firstWayStates(trip({ accommodation: [hotel] }), true)].map(([id, row]) => [id, row.stay])).toEqual([['a1', 'Quay Hotel'], ['b1', 'Quay Hotel']]);
    // The first day of a trip that flies starts where the traveller arrives: no stay answers it, so no row.
    expect([...firstWayStates(trip({ accommodation: [hotel], flights: { outbound: {} } }), true)].map(([id, row]) => [id, row.stay])).toEqual([['b1', 'Quay Hotel']]);
    expect([...firstWayStates(trip({ accommodation: [], transport: { outbound: {} } }), true)].map(([id, row]) => [id, row.stay])).toEqual([['b1', '']]);
    // Nor when the first stop of the first day is itself the journey.
    const ride = [{ date: '2027-05-01', activities: [stop('a1', { category: 'transport', title: 'Taxi to Harbour Station' })] }, { date: '2027-05-02', activities: [stop('b1')] }];
    expect([...firstWayStates(trip({ accommodation: [hotel] }, ride), true).keys()]).toEqual(['b1']);
  });
  it('asks again on a later day that no stay holds the night before', () => {
    const days = ['01', '02', '03'].map((d) => ({ date: `2027-05-${d}`, activities: [stop(`s${d}`)] }));
    const short = { ...hotel, checkOut: '2027-05-02' };
    expect([...firstWayStates(trip({ accommodation: [short] }, days), true)].map(([id, row]) => [id, row.stay])).toEqual([['s01', 'Quay Hotel'], ['s02', 'Quay Hotel'], ['s03', '']]);
  });
  it('leaves out a stop that has a way, a flight, a day with no date, and every reader who may not edit', () => {
    const days = [
      { date: '2027-05-01', activities: [stop('a1', { transport_options: [{ mode: 'walk' }] })] },
      { date: '2027-05-02', activities: [stop('b1', { getting_there: 'By tram' })] },
      { date: '2027-05-03', activities: [stop('c1', { category: 'flight', title: 'Flight TR892' })] },
      { date: null, activities: [stop('d1')] },
      { date: '2027-05-05', activities: [] },
    ];
    expect(firstWayStates(trip({}, days), true).size).toBe(0);
    expect(firstWayStates(trip({}), false).size).toBe(0);
  });
});

describe('firstWayHtml', () => {
  it('says where the day starts and offers one button, in words only', () => {
    const ask = firstWayHtml({ stay: '', busy: false, section: true });
    expect(ask).toContain('Stay not set');
    expect(ask).toMatch(/data-section-jump="accommodation"[^>]*>Set stay</);
    expect(firstWayHtml({ stay: '', busy: false, section: false })).toMatch(/data-book="stay"[^>]*>.*Set stay/s);
    const known = firstWayHtml({ stay: 'Quay <Hotel>', busy: false, section: true });
    expect(known).toContain('Quay &#60;Hotel&#62;');
    expect(known).toMatch(/data-first-way-plan>Plan the way</);
    expect(firstWayHtml({ stay: 'Quay Hotel', busy: true, section: true })).toMatch(/disabled aria-busy="true">Planning</);
    for (const html of [ask, known]) {
      expect(html).not.toMatch(FORBIDDEN);
      expect(html.match(/<button/g)).toHaveLength(1);
      expect(html).toMatch(/^\s*<div class="td-getting-there /);
    }
  });
});

describe('a saved stay', () => {
  const before = { accommodation: [{ name: 'Quay Hotel' }] };
  it('counts as a move only when a dated stay is new or different', () => {
    expect(staysMoved(before, { accommodation: [hotel] })).toBe(true);
    expect(staysMoved({ accommodation: [hotel] }, { accommodation: [{ ...hotel, address: '2 Mill Lane' }] })).toBe(true);
    expect(staysMoved({ accommodation: [hotel] }, { accommodation: [{ ...hotel, note: 'late check-in' }] })).toBe(false);
    // Marking it booked can change which stay a night starts from.
    expect(staysMoved({ accommodation: [hotel] }, { accommodation: [{ ...hotel, booked: true }] })).toBe(true);
    expect(staysMoved({ accommodation: [hotel] }, before)).toBe(false);
    expect(staysMoved(null, null)).toBe(false);
  });
  it('starts the run for this trip only, tells the page when it ends, and stops listening when unbound', async () => {
    const target = new EventTarget();
    const fill = vi.fn(async () => ({ state: 'done', filled: 2, left: 0 }));
    const done = vi.fn();
    const unbind = bindFirstWay(null, trip(before), true, done, { fill, target });
    const saved = (tripId, after) => target.dispatchEvent(Object.assign(new Event('trippy:booking-saved'), { detail: { tripId, before: { extras: before }, after: { extras: after } } }));
    saved('other', { accommodation: [hotel] });
    saved('t1', before);
    expect(fill).not.toHaveBeenCalled();
    saved('t1', { accommodation: [hotel] });
    await vi.waitFor(() => expect(done).toHaveBeenCalledWith({ state: 'done', filled: 2, left: 0 }));
    expect(fill).toHaveBeenCalledWith('t1');
    unbind();
    saved('t1', { accommodation: [{ ...hotel, name: 'Mill Inn' }] });
    expect(fill).toHaveBeenCalledTimes(1);
  });
  it('reports a run that throws as failed, and binds nothing for a reader who may not edit', async () => {
    const target = new EventTarget();
    const done = vi.fn();
    bindFirstWay(null, trip(before), true, done, { fill: async () => { throw new Error('offline'); }, target });
    target.dispatchEvent(Object.assign(new Event('trippy:booking-saved'), { detail: { tripId: 't1', before: { extras: before }, after: { extras: { accommodation: [hotel] } } } }));
    await vi.waitFor(() => expect(done).toHaveBeenCalledWith({ state: 'failed', filled: 0, left: 0 }));
    const fill = vi.fn();
    bindFirstWay(null, trip(before), false, done, { fill, target });
    target.dispatchEvent(Object.assign(new Event('trippy:booking-saved'), { detail: { tripId: 't1', before: { extras: before }, after: { extras: { accommodation: [{ ...hotel, name: 'Other' }] } } } }));
    expect(fill).not.toHaveBeenCalled();
  });
});

describe('the run and the page', () => {
  const saved = (target, after, before = { accommodation: [{ name: 'Quay Hotel' }] }) => target.dispatchEvent(Object.assign(new Event('trippy:booking-saved'), { detail: { tripId: 't1', before: { extras: before }, after: { extras: after } } }));
  const button = () => { const attrs = new Map(); return { textContent: 'Plan the way', disabled: false, setAttribute: (k, v) => attrs.set(k, v), removeAttribute: (k) => attrs.delete(k), attrs }; };

  it('runs once more when the stays move while a run is in flight', async () => {
    const target = new EventTarget();
    const waiting = [];
    const invoke = vi.fn(() => new Promise((resolve) => { waiting.push(resolve); }));
    const done = vi.fn();
    bindFirstWay(null, trip({}), true, done, { fill: (id) => fillFirstStops(id, { invoke }), target });
    saved(target, { accommodation: [hotel] });
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    saved(target, { accommodation: [hotel, { ...hotel, name: 'Mill Inn', checkIn: '2027-05-03', checkOut: '2027-05-05' }] }, { accommodation: [hotel] });
    waiting[0]({ data: { ok: true, filled: 2, left: 0, skipped: 0, none: 0, next: 4, more: false }, error: null });
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledTimes(2));
    expect(done).not.toHaveBeenCalled();
    waiting[1]({ data: { ok: true, filled: 3, left: 0, skipped: 0, none: 0, next: 6, more: false }, error: null });
    await vi.waitFor(() => expect(done).toHaveBeenCalledTimes(2));
    expect(done.mock.calls.map(([result]) => result.state)).toEqual(['done', 'done']);
    expect(invoke).toHaveBeenCalledTimes(2);
  });
  it('gives the button back when the run ends, so a failed run can be tried again without a redraw', async () => {
    const one = button();
    const listeners = {};
    const root = { querySelectorAll: () => [one], addEventListener: (name, fn) => { listeners[name] = fn; }, removeEventListener() {} };
    let end;
    const done = vi.fn();
    bindFirstWay(root, trip({ accommodation: [hotel] }), true, done, { fill: () => new Promise((resolve) => { end = resolve; }), target: new EventTarget() });
    listeners.click({ target: { closest: (selector) => (selector === '[data-first-way-plan]' ? one : null) } });
    expect([one.textContent, one.disabled, one.attrs.get('aria-busy')]).toEqual(['Planning', true, 'true']);
    end({ state: 'failed', filled: 0, left: 3 });
    await vi.waitFor(() => expect(done).toHaveBeenCalledWith({ state: 'failed', filled: 0, left: 3 }));
    expect([one.textContent, one.disabled, one.attrs.has('aria-busy')]).toEqual(['Plan the way', false, false]);
  });
  it('opens the form for a new stay from the button of a plan that has no stay section', () => {
    // booking-sheet.js reads a stay button with no index as a request for a new stay.
    const html = firstWayHtml({ stay: '', busy: false, section: false });
    expect(html).toMatch(/data-book="stay"/);
    expect(html).not.toMatch(/data-book-index/);
    expect(sheetModel({ id: 't1', extras: {}, start_date: '2027-05-01', end_date: '2027-05-03' }, { kind: 'stay', isNew: true, city: '' })).toMatchObject({ variant: 'stay', isNew: true });
  });
});

describe('the question of where the days start', () => {
  const planned = (extras) => trip(extras, [{ date: '2027-05-01', activities: [stop('a1', { transport_options: [{ mode: 'taxi', label: 'Taxi from Noodle House to Garden' }] })] }, { date: '2027-05-02', activities: [stop('b1')] }]);

  it('is asked when no stay starts any day, even when the first stops already hold a way', () => {
    const html = startAskHtml(planned({}), true);
    expect(html).toMatch(/Days start from/);
    expect(html).toMatch(/Not set/);
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).toMatch(/data-book="stay"/);
    expect(html).not.toMatch(/data-book-name/);
  });
  it('offers Home on a trip in the home city, and the stay section when the plan suggests stays', () => {
    const home = startAskHtml(planned({}), true, { atHome: true });
    expect(home.match(/<button/g)).toHaveLength(2);
    expect(home).toMatch(/data-book="stay" data-book-name="Home"/);
    expect(sheetModel({ ...planned({}), start_date: '2027-05-01', end_date: '2027-05-02' }, { kind: 'stay', isNew: true, city: '', name: 'Home' }).values).toMatchObject({ name: 'Home', checkIn: '2027-05-01' });
    expect(startAskHtml(planned({ accommodation: [{ name: 'Suggested Inn' }] }), true)).toMatch(/data-section-jump="accommodation"/);
  });
  it('is not asked of a reader, of a trip with no days, or once a stay holds a night', () => {
    expect(startAskHtml(planned({}), false)).toBe('');
    expect(startAskHtml(trip({}, []), true)).toBe('');
    expect(startAskHtml(planned({ accommodation: [hotel] }), true)).toBe('');
  });
});
