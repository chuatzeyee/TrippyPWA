// Invented routes for the route tests, in the wire shape the route function answers. No real place:
// the corner stands at 10 north, 20 east, in open sea, and every street name is made up.
const EARTH_M = 6371008.8;
const DEG = 180 / Math.PI;

export const CORNER = Object.freeze({ lat: 10, lng: 20 });

/** A point `north` and `east` metres from another (flat enough over a walk). */
export function offset(from, north, east) {
  const lat = from.lat + (north / EARTH_M) * DEG;
  const lng = from.lng + (east / (EARTH_M * Math.cos(from.lat / DEG))) * DEG;
  return { lat: Math.round(lat * 1e7) / 1e7, lng: Math.round(lng * 1e7) / 1e7 };
}

const pair = (point) => [point.lat, point.lng];

/** A wire route through points given as [north, east] metres from the corner. */
export function wireRoute(spots, steps, { metres, seconds } = {}) {
  const line = spots.map(([north, east]) => pair(offset(CORNER, north, east)));
  const length = spots.slice(1).reduce((sum, spot, i) => sum + Math.hypot(spot[0] - spots[i][0], spot[1] - spots[i][1]), 0);
  return { metres: metres ?? Math.round(length), seconds: seconds ?? Math.round(length / 1.25), line, steps };
}

/** North 300 m along Harbour Row, then right, east 200 m along Mill Lane: an L of 500 m. */
export function ellRoute() {
  return wireRoute([[0, 0], [150, 0], [300, 0], [300, 100], [300, 200]], [
    { kind: 'start', at: 0, metres: 300, name: 'Harbour Row' },
    { kind: 'right', at: 2, metres: 200, name: 'Mill Lane' },
    { kind: 'arrive', at: 4, metres: 0, name: '' },
  ], { seconds: 400 });
}

/** A figure of eight: east 200 m, north 100, west 100, south 200 (crossing the first street), east 100. */
export function crossingRoute() {
  return wireRoute([[0, 0], [0, 200], [100, 200], [100, 100], [-100, 100], [-100, 200]], [
    { kind: 'start', at: 0, metres: 200, name: 'First Street' },
    { kind: 'left', at: 1, metres: 100, name: 'Kiln Road' },
    { kind: 'left', at: 2, metres: 100, name: 'Upper Walk' },
    { kind: 'left', at: 3, metres: 200, name: 'Cross Street' },
    { kind: 'left', at: 4, metres: 100, name: 'Low Road' },
    { kind: 'arrive', at: 5, metres: 0, name: '' },
  ]);
}

/** A walk with steps that say nothing: unnamed straights, a repeated name and a 9 m jog. */
export function chattyRoute() {
  return wireRoute([[0, 0], [100, 0], [200, 0], [209, 0], [300, 0], [300, 60], [300, 68], [300, 200]], [
    { kind: 'start', at: 0, metres: 100, name: 'Quay Street' },
    { kind: 'straight', at: 1, metres: 100, name: '' },
    { kind: 'other', at: 2, metres: 9, name: 'Quay Street' },
    { kind: 'straight', at: 3, metres: 91, name: 'Tanner Row' },
    { kind: 'right', at: 4, metres: 60, name: 'おおどおり' },
    { kind: 'left', at: 5, metres: 8, name: '' },
    { kind: 'slight-right', at: 6, metres: 132, name: 'ถนนสุข' },
    { kind: 'arrive', at: 7, metres: 0, name: '' },
  ]);
}

export const answerOf = (route) => ({ v: 1, linked: true, ok: true, route });
