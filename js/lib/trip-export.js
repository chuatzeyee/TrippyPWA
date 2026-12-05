// The plan as plain JSON for another AI or app: what a reader needs to understand and rework the
// trip, nothing internal (no ids, photo links, timestamps, owner). Keys are stable and readable.
import { plainDashes } from './plain-text.js';

const text = (value) => (typeof value === 'string' || typeof value === 'number' ? plainDashes(String(value)).trim() : '');
const num = (value) => (Number.isFinite(Number(value)) && value !== null && value !== '' ? Number(value) : null);
/** Keeps only the fields with a value, so the file is short and the reader is not told about blanks. */
const compact = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) =>
  value !== null && value !== undefined && value !== '' && !(Array.isArray(value) && value.length === 0)
  && !(typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0)));
const rows = (value) => (Array.isArray(value) ? value.filter((row) => row && typeof row === 'object') : []);

function stop(activity, index) {
  return compact({
    order: index + 1,
    time: text(activity.start_time) || text(activity.time_slot),
    title: text(activity.title),
    venue: text(activity.venue_name),
    address: text(activity.venue_address),
    category: text(activity.category),
    durationMinutes: num(activity.duration_minutes),
    cost: num(activity.cost_amount) === null ? null : compact({ amount: num(activity.cost_amount), currency: text(activity.cost_currency), note: text(activity.cost_note) }),
    description: text(activity.description),
    tips: text(activity.tips),
    gettingThere: text(activity.getting_there),
    transport: compact({ mode: text(activity.transport_mode), duration: text(activity.transport_duration), cost: text(activity.transport_cost) }),
    bookingUrl: text(activity.booking_url),
    coordinates: num(activity.latitude) !== null && num(activity.longitude) !== null ? { lat: num(activity.latitude), lng: num(activity.longitude) } : null,
    notes: text(activity.notes),
    booked: activity.booking && typeof activity.booking === 'object' && activity.booking.booked ? compact({ name: text(activity.booking.name), time: text(activity.booking.time), reference: text(activity.booking.ref || activity.booking.bookingRef) }) || true : null,
  });
}

function day(row) {
  const stops = rows(row.activities).slice().sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
  return compact({
    day: num(row.day_number),
    date: text(row.date).slice(0, 10),
    title: text(row.title),
    theme: text(row.theme),
    weather: row.weather && typeof row.weather === 'object' ? compact({ lowC: num(row.weather.lowC), highC: num(row.weather.highC), summary: text(row.weather.summary || row.weather.condition) }) : null,
    stops: stops.map(stop),
  });
}

const leg = (value) => (value && typeof value === 'object' ? compact({
  route: text(value.route), airline: text(value.airline || value.operator), flightNumber: text(value.flightNumber), mode: text(value.mode),
  departs: text(value.depart), arrives: text(value.arrive), duration: text(value.duration), priceRange: text(value.priceRange), tips: text(value.tips),
  booked: value.booked || value.bookingRef ? compact({ reference: text(value.bookingRef) }) || true : null,
}) : null);

const stay = (value) => compact({
  name: text(value.name), city: text(value.city), area: text(value.area), type: text(value.type), address: text(value.address),
  checkIn: text(value.checkIn), checkOut: text(value.checkOut), priceRange: text(value.priceRange), highlights: text(value.highlights),
  booked: value.booked || value.bookingRef ? compact({ reference: text(value.bookingRef) }) || true : null,
});

const hop = (value) => compact({
  from: text(value.from), to: text(value.to), carrier: text(value.carrier), sendOn: text(value.sendOn), sendBy: text(value.sendBy),
  arrives: text(value.arrives), cost: text(value.cost), note: text(value.note), reference: text(value.ref),
});

const checklist = (groups) => rows(groups).map((group) => compact({
  group: text(group.group),
  items: rows(group.items).map((item) => compact({ label: text(item.label), day: num(item.day), bookBy: text(item.by), note: text(item.note), url: text(item.url) })),
}));

/**
 * @param {object} trip  the trip row with itinerary_days and activities
 * @returns {object} the export
 */
export function tripExportJson(trip) {
  const extras = trip?.extras && typeof trip.extras === 'object' ? trip.extras : {};
  const wizard = trip?.wizard_state && typeof trip.wizard_state === 'object' ? trip.wizard_state : {};
  const days = rows(trip?.itinerary_days).slice().sort((a, b) => (Number(a.day_number) || 0) - (Number(b.day_number) || 0));
  const places = rows(wizard.destinations).map((place) => text(place.name)).filter(Boolean);
  const transport = extras.transport && typeof extras.transport === 'object' ? extras.transport : null;
  return compact({
    format: 'trippy-trip/1',
    exportedAt: new Date().toISOString().slice(0, 10),
    title: text(trip?.title),
    subtitle: text(trip?.subtitle),
    destinations: places.length ? places : text(wizard.destination?.name) ? [text(wizard.destination.name)] : null,
    dates: compact({ start: text(trip?.start_date), end: text(trip?.end_date), days: days.length || null }),
    travellers: num(trip?.travelers),
    timezone: text(trip?.timezone),
    budget: compact({ currency: text(trip?.budget_currency), perDay: num(trip?.budget_daily), preset: text(wizard.budget?.preset) }),
    preferences: compact({
      pace: num(wizard.style?.pace), food: num(wizard.style?.food), nightlife: num(wizard.style?.nightlife), exploration: num(wizard.style?.exploration),
      interests: Array.isArray(wizard.style?.activities) ? wizard.style.activities.map(text).filter(Boolean) : null,
      mustDo: text(wizard.summary?.mustDo), avoid: text(wizard.summary?.avoid), dietary: text(wizard.summary?.dietary), notes: text(wizard.summary?.freeText), prebooked: text(wizard.summary?.prebooked),
    }),
    flights: extras.flights && typeof extras.flights === 'object' ? compact({ outbound: leg(extras.flights.outbound), inbound: leg(extras.flights.inbound) }) : null,
    transport: transport ? compact({ outbound: leg(transport.outbound), inbound: leg(transport.inbound) }) : null,
    stays: rows(extras.accommodation).map(stay),
    luggage: rows(extras.luggage).map(hop),
    bookings: checklist(extras.bookingChecklist),
    savingsTips: rows(extras.savingsTips).map((tip) => compact({ title: text(tip.title), text: text(tip.description), saving: text(tip.estimatedSaving) })),
    days: days.map(day),
  });
}

/** A file name for the export: the title as a slug, the start date, .json */
export function exportFileName(trip) {
  const slug = text(trip?.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'trip';
  return `${slug}${text(trip?.start_date) ? `-${text(trip.start_date)}` : ''}.json`;
}
