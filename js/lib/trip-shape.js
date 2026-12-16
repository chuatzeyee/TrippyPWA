// Facts about the shape of a trip record. Moved here unchanged from
// js/components/trip-detail.js (task F11x) so that the trip page and the pure
// model builders ask the same question. No DOM, no network, no storage.

const iso2 = (v) => String(v || '').trim().toUpperCase();

// A trip known to cross no border: every destination is in the traveller's home country, every
// passport in the group is that country's, and no flight is stored (a flight may connect abroad).
// False whenever one of these is not known.
function crossesNoBorder(trip, traveller) {
  const home = iso2(traveller?.home_flag);
  if (!/^[A-Z]{2}$/.test(home) || trip?.extras?.flights) return false;
  const ws = trip?.wizard_state;
  const stops = (ws?.multiCity ? ws?.destinations : [ws?.destination]) || [];
  const passports = Array.isArray(ws?.passports) && ws.passports.length ? ws.passports : [traveller?.nationality].filter(Boolean);
  return stops.length > 0 && passports.length > 0
    && stops.every(d => iso2(d?.flag) === home) && passports.every(p => iso2(p) === home);
}

/**
 * Shown for every trip with a destination, except one known to cross no border (a trip in the
 * traveller's own country on its own passport), which never draws it. For the rest,
 * mountEntryCards hides it when no passport in the group needs anything.
 * @param {object} trip
 * @param {{ home_flag?: string|null, nationality?: string|null }|null} [traveller]  the profile summary
 * @returns {boolean}
 */
export function hasEntryCard(trip, traveller = null) {
  const ws = trip?.wizard_state;
  return !!(ws?.multiCity ? ws?.destinations?.length : ws?.destination) && !crossesNoBorder(trip, traveller);
}

// How many section cards (flights or transport, entry, stays) the Plan tab draws
// before the day cards. Moved here unchanged from the trip page in task F11a.
export function countSectionCards(extras, trip, traveller = null) {
  let n = 0;
  if (extras?.flights || extras?.transport) n++;
  if (hasEntryCard(trip, traveller)) n++;
  if (Array.isArray(extras?.accommodation) && extras.accommodation.length > 0) n++;
  return n;
}

// An activity of a trip with its day, that day's list and its place in it; null
// when the trip has no such activity. Moved here unchanged in task F11a.
export function findActivity(trip, id) {
  for (const day of trip.itinerary_days || []) {
    const acts = day.activities || [];
    const idx = acts.findIndex(a => a.id === id);
    if (idx >= 0) return { day, acts, idx, activity: acts[idx] };
  }
  return null;
}
