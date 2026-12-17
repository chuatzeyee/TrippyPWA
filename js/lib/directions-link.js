// The link behind "Directions" on a stop: the phone's own maps app, from where the traveller is
// now to the stop, by public transport. No origin is given, so the maps app uses the position it
// already has; Trippy never reads it. Apple devices open Apple Maps (which also works in mainland
// China, where Google does not); everything else opens Google Maps.

const text = (value) => (typeof value === 'string' ? value.trim() : '');

/**
 * @param {{ venue_name?: string, venue_address?: string, latitude?: unknown, longitude?: unknown }} stop
 * @param {{ apple?: boolean }} [given]  apple: the device opens Apple Maps
 * @returns {string} the address to open, or '' when the stop names no place
 */
export function directionsHref(stop, { apple = false } = {}) {
  const lat = Number(stop?.latitude);
  const lng = Number(stop?.longitude);
  const point = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? `${lat},${lng}` : '';
  const named = [text(stop?.venue_name), text(stop?.venue_address)].filter(Boolean).join(', ');
  const to = point || named;
  if (!to) return '';
  return apple
    ? `https://maps.apple.com/?${new URLSearchParams({ daddr: to, dirflg: 'r' })}`
    : `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination: to, travelmode: 'transit' })}`;
}

/** Whether this device opens Apple Maps: an iPhone, an iPad or a Mac. */
export const opensAppleMaps = (agent = globalThis.navigator?.userAgent || '') => /iPhone|iPad|iPod|Macintosh/.test(agent);
