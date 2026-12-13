// What is left of a trip, as plain facts: the counts before it starts and the stops of a day.
// Invented trips only.
import { describe, it, expect } from 'vitest';
import { checklistKey } from './trip-calendar-text.mjs';
import { countedItems, dayFacts, prepFacts } from './trip-widget-facts.mjs';
import { MUST, MUST_ITEMS, ticksOf, widgetTrip, withExtras } from './trip-widget.test-kit.mjs';

const TODAY = '2026-12-13';
const labels = (list) => list.map((entry) => entry.label);

describe('countedItems', () => {
  it('counts the groups whose name holds "must", each item with its group', () => {
    const counted = countedItems(widgetTrip().extras.bookingChecklist);
    expect(counted).toHaveLength(10);
    expect(new Set(counted.map((entry) => entry.group))).toEqual(new Set([MUST]));
  });

  it('counts every group when none is a must', () => {
    const list = [{ group: 'Food', items: [{ label: 'A' }, { label: 'B' }] }, { group: 'Shows', items: [{ label: 'C' }] }];
    expect(countedItems(list).map((entry) => entry.item.label)).toEqual(['A', 'B', 'C']);
  });

  it('puts the dated items of a group first, earliest first, and keeps the rest in stored order', () => {
    const list = [{ group: 'Must', items: [{ label: 'none 1' }, { label: 'late', by: '2027-01-05' }, { label: 'none 2' }, { label: 'early', by: '2026-12-20' }, { label: 'bad', by: 'soon' }] }];
    expect(countedItems(list).map((entry) => entry.item.label)).toEqual(['early', 'late', 'none 1', 'none 2', 'bad']);
  });

  it('reads nothing from a list that is none', () => {
    for (const value of [null, undefined, 'x', {}, [null, 'x', { group: 'Must' }, { group: 'Must', items: 'x' }]]) expect(countedItems(value)).toEqual([]);
    expect(countedItems([{ group: 'Must', items: [null, 'x', { label: 'real' }] }])).toHaveLength(1);
  });
});

describe('prepFacts', () => {
  it('counts what is still to book and names the nearest date that has not passed', () => {
    const facts = prepFacts(widgetTrip(), TODAY);
    expect(facts.toBook).toEqual({ open: 7, total: 10 });
    expect(facts.bookBy).toEqual({ by: '2026-12-15', label: 'Harbour Glass Museum timed entry tickets' });
    expect(facts.overdue).toBe(2);
    expect(facts.stays).toEqual({ open: 5, total: 6 });
    expect(facts.flights).toEqual({ open: 1, total: 2 });
  });

  it('lists the open items: dates still ahead first by date, then the rest with no date shown', () => {
    expect(prepFacts(widgetTrip(), TODAY).items).toEqual([
      { by: '2026-12-15', label: 'Harbour Glass Museum timed entry tickets' },
      { by: '2026-12-22', label: 'Lakeside Onsen Hotel dinner course' },
      { by: '', label: 'Snow festival grandstand' },
      { by: '', label: 'Ice fishing morning' },
      { by: '', label: 'Ropeway morning slot' },
      { by: '', label: 'Whisky distillery tour' },
      { by: '', label: 'Sushi counter lunch' },
    ]);
  });

  it('counts a date as passed only from the day after it', () => {
    expect(prepFacts(widgetTrip(), '2026-12-15').bookBy?.by).toBe('2026-12-15');
    expect(prepFacts(widgetTrip(), '2026-12-16').bookBy?.by).toBe('2026-12-22');
    expect(prepFacts(widgetTrip(), '2026-12-16').overdue).toBe(3);
    const late = prepFacts(widgetTrip(), '2026-12-23');
    expect(late.bookBy).toBeNull();
    expect(late.overdue).toBe(4);
    expect(late.items.every((entry) => entry.by === '')).toBe(true);
  });

  it('never reads a date out of a note', () => {
    const trip = withExtras((extras) => ({ ...extras, bookingChecklist: [{ group: MUST, items: [{ label: 'Tower', note: 'Book 2 months ahead' }] }] }));
    const facts = prepFacts(trip, TODAY);
    expect(facts.bookBy).toBeNull();
    expect(facts.overdue).toBe(0);
    expect(facts.items).toEqual([{ by: '', label: 'Tower' }]);
  });

  it('reads a tick under the key of the app, a tick set to false, and the key from before', () => {
    const first = MUST_ITEMS[0];
    const ticked = (checklist) => prepFacts(withExtras((extras) => ({ ...extras, prep: { ticks: { checklist } } })), TODAY);
    expect(ticked({}).toBook).toEqual({ open: 10, total: 10 });
    expect(ticked({ [checklistKey(MUST, first)]: true }).toBook).toEqual({ open: 9, total: 10 });
    expect(ticked({ 'snow-festival-grandstand': true }).toBook).toEqual({ open: 9, total: 10 });
    expect(ticked({ [checklistKey(MUST, first)]: false, 'snow-festival-grandstand': true }).toBook).toEqual({ open: 10, total: 10 });
    expect(ticked(ticksOf(MUST_ITEMS.map((item) => item.label))).toBook).toEqual({ open: 0, total: 10 });
  });

  it('takes the one quick tick as everything booked', () => {
    const facts = prepFacts(withExtras((extras) => ({ ...extras, prep: { ticks: { quick: { reservations: true }, checklist: {} } } })), TODAY);
    expect(facts.toBook).toEqual({ open: 0, total: 10 });
    expect(facts.bookBy).toBeNull();
    expect(facts.overdue).toBe(0);
    expect(facts.items).toEqual([]);
  });

  it('has no count for a trip with no checklist', () => {
    for (const bookingChecklist of [undefined, [], [{ group: MUST, items: [] }], 'x']) {
      const facts = prepFacts(withExtras((extras) => ({ ...extras, bookingChecklist })), TODAY);
      expect(facts.toBook).toBeNull();
      expect(facts.bookBy).toBeNull();
      expect(facts.items).toEqual([]);
    }
  });

  it('counts only stays that carry dates, booked by flag, reference or badge', () => {
    const stays = (accommodation, wizard_state) => prepFacts(withExtras((extras) => ({ ...extras, accommodation }), wizard_state ? { wizard_state } : {}), TODAY).stays;
    expect(stays([{ name: 'A' }, { name: 'B' }, { name: 'C' }])).toBeNull();
    expect(stays([])).toBeNull();
    expect(stays(undefined)).toBeNull();
    expect(stays([{ name: 'A', checkIn: '2027-01-13', booked: true }, { name: 'B', checkOut: '2027-01-20', badge: ' Pre-booked ' }, { name: 'C', checkIn: '2027-01-20' }])).toEqual({ open: 1, total: 3 });
    expect(stays([{ name: 'A', checkIn: '2027-01-13' }], { accommodation: { settled: true } })).toEqual({ open: 0, total: 1 });
  });

  it('takes a settled or quick-ticked area as booked', () => {
    const quick = (keys) => prepFacts(withExtras((extras) => ({ ...extras, prep: { ticks: { quick: keys } } })), TODAY);
    expect(quick({ accommodation: true }).stays).toEqual({ open: 0, total: 6 });
    expect(quick({ flights: true }).flights).toEqual({ open: 0, total: 2 });
    expect(quick({ flights: false }).flights).toEqual({ open: 1, total: 2 });
    expect(prepFacts(widgetTrip({ wizard_state: { flights: { settled: true } } }), TODAY).flights).toEqual({ open: 0, total: 2 });
  });

  it('counts stored flight legs, and none when the journey is by ground', () => {
    const flights = (change) => prepFacts(withExtras((extras) => ({ ...extras, ...change })), TODAY).flights;
    expect(flights({ flights: { outbound: { route: 'A to B' } } })).toEqual({ open: 1, total: 1 });
    expect(flights({ flights: { outbound: { bookingRef: 'X1' }, inbound: { booked: true } } })).toEqual({ open: 0, total: 2 });
    expect(flights({ flights: {} })).toBeNull();
    expect(flights({ flights: undefined })).toBeNull();
    expect(flights({ transport: { outbound: { mode: 'train' } } })).toBeNull();
  });

  it('never changes the trip it reads', () => {
    const trip = widgetTrip();
    const before = JSON.stringify(trip);
    prepFacts(trip, TODAY);
    dayFacts(trip, '2027-01-20', 782);
    expect(JSON.stringify(trip)).toBe(before);
  });
});

describe('dayFacts', () => {
  const titles = (list) => list.map((entry) => entry.title);

  it('counts the day and the days after it', () => {
    expect(dayFacts(widgetTrip(), '2027-01-20', 782)).toMatchObject({ dayNumber: 8, dayCount: 14, daysLeft: 6 });
    expect(dayFacts(widgetTrip(), '2027-01-13', 0)).toMatchObject({ dayNumber: 1, dayCount: 14, daysLeft: 13 });
    expect(dayFacts(widgetTrip(), '2027-01-26', 0)).toMatchObject({ dayNumber: 14, dayCount: 14, daysLeft: 0 });
  });

  it('gives the stops still ahead in order, and the next one with a time', () => {
    const facts = dayFacts(widgetTrip(), '2027-01-20', 13 * 60 + 2);
    expect(facts.stops).toEqual([
      { minutes: 870, title: 'Old Brewery Museum and beer garden' },
      { minutes: 975, title: 'Clock tower and old town walk' },
      { minutes: 1140, title: 'Crab dinner at the harbour market' },
    ]);
    expect(facts.next).toEqual({ minutes: 870, title: 'Old Brewery Museum and beer garden' });
    expect(facts.tomorrow).toBeNull();
  });

  it('keeps a stop as ahead at its own minute and drops it one minute later', () => {
    expect(dayFacts(widgetTrip(), '2027-01-20', 870).next?.minutes).toBe(870);
    expect(dayFacts(widgetTrip(), '2027-01-20', 871).next?.minutes).toBe(975);
    expect(dayFacts(widgetTrip(), '2027-01-20', 0).stops).toHaveLength(5);
  });

  it('names the first stop of tomorrow once nothing is left today', () => {
    const evening = dayFacts(widgetTrip(), '2027-01-20', 21 * 60 + 30);
    expect(evening.stops).toEqual([]);
    expect(evening.next).toBeNull();
    expect(evening.tomorrow).toEqual({ minutes: 540, title: 'Morning market breakfast walk' });
  });

  it('has no tomorrow on the last day, or when the next day has no stops', () => {
    expect(dayFacts(widgetTrip(), '2027-01-26', 1300)).toMatchObject({ stops: [], next: null, tomorrow: null, daysLeft: 0 });
    expect(dayFacts(widgetTrip(), '2027-01-21', 1300).tomorrow).toBeNull();
  });

  it('reads a stop with no time by its place in the day', () => {
    const day = (activities) => widgetTrip({ itinerary_days: [{ day_number: 8, date: '2027-01-20', activities }] });
    const stops = [
      { id: 'a', sort_order: 0, start_time: '09:00', time_slot: 'morning', title: 'Timed morning' },
      { id: 'b', sort_order: 1, start_time: '', time_slot: 'morning', title: 'Loose morning' },
      { id: 'c', sort_order: 2, start_time: null, time_slot: 'afternoon', title: 'Loose afternoon' },
      { id: 'd', sort_order: 3, start_time: '18:00', time_slot: 'evening', title: 'Timed evening' },
    ];
    expect(titles(dayFacts(day(stops), '2027-01-20', 600).stops)).toEqual(['Loose morning', 'Loose afternoon', 'Timed evening']);
    expect(titles(dayFacts(day(stops), '2027-01-20', 720).stops)).toEqual(['Loose afternoon', 'Timed evening']);
    expect(titles(dayFacts(day(stops), '2027-01-20', 1020).stops)).toEqual(['Timed evening']);
    expect(titles(dayFacts(day(stops), '2027-01-20', 1081).stops)).toEqual([]);
    expect(dayFacts(day(stops), '2027-01-20', 600).next).toEqual({ minutes: 1080, title: 'Timed evening' });
    const loose = dayFacts(day(stops.slice(1, 3)), '2027-01-20', 600);
    expect(loose.next).toBeNull();
    expect(loose.stops).toEqual([{ minutes: null, title: 'Loose morning' }, { minutes: null, title: 'Loose afternoon' }]);
  });

  it('finds the row of a day by its date, else by its number when the row has no date', () => {
    const trip = widgetTrip({ itinerary_days: [{ day_number: 8, date: null, activities: [{ id: 'x', sort_order: 0, start_time: '10:00', title: 'By number' }] }] });
    expect(titles(dayFacts(trip, '2027-01-20', 0).stops)).toEqual(['By number']);
    expect(dayFacts(widgetTrip({ itinerary_days: [] }), '2027-01-20', 0)).toMatchObject({ stops: [], next: null, tomorrow: null });
    expect(dayFacts(widgetTrip({ itinerary_days: null }), '2027-01-20', 0).stops).toEqual([]);
  });

  it('names where tonight is spent, and a check in on its day', () => {
    expect(dayFacts(widgetTrip(), '2027-01-20', 782).stay).toEqual({ checkIn: false, name: 'Lakeside Onsen Hotel' });
    expect(dayFacts(widgetTrip(), '2027-01-18', 782).stay).toEqual({ checkIn: true, name: 'Lakeside Onsen Hotel' });
    expect(dayFacts(widgetTrip(), '2027-01-13', 782).stay).toEqual({ checkIn: true, name: 'Hotel Snowline' });
    expect(dayFacts(widgetTrip(), '2027-01-26', 782).stay).toBeNull();
  });

  it('has no stay to name when the stays carry no dates or no name', () => {
    const stay = (accommodation) => dayFacts(withExtras((extras) => ({ ...extras, accommodation })), '2027-01-20', 782).stay;
    expect(stay([{ name: 'Option A' }, { name: 'Option B' }])).toBeNull();
    expect(stay([{ name: '', checkIn: '2027-01-18', checkOut: '2027-01-22' }])).toBeNull();
    expect(stay([{ name: 'Open end', checkIn: '2027-01-18', checkOut: 'soon' }])).toBeNull();
    expect(stay(undefined)).toBeNull();
  });

  it('counts a trip whose end is before its start as one day', () => {
    expect(dayFacts(widgetTrip({ end_date: '2027-01-01' }), '2027-01-13', 0)).toMatchObject({ dayNumber: 1, dayCount: 1, daysLeft: 0 });
  });
});
