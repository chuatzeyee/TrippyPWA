// Map points in mainland China from Google (Places, Maps) are GCJ-02, the national shifted datum:
// some 300 to 600 m off WGS-84, which GPS, OpenStreetMap and the routing service use. Seen live on
// a Shanghai trip: every venue 450 m east of where it stands. Pure.
const A = 6378245.0;
const EE = 0.00669342162296594323;

// ponytail: a box, not the border. Hong Kong, Macau and Taiwan are not shifted and are cut out
// roughly; a venue in a border town of a neighbour inside the box would be moved wrongly. Use the
// country of the place when a source gives it.
const OUTSIDE = [
  [21.75, 113.8, 22.6, 114.5],   // Hong Kong
  [22.05, 113.5, 22.25, 113.62], // Macau
  [21.8, 119.9, 25.4, 122.1],    // Taiwan
];
export function inShiftedChina(lat, lng) {
  if (!(lat > 18.1 && lat < 53.6 && lng > 73.5 && lng < 134.8)) return false;
  return !OUTSIDE.some(([s, w, n, e]) => lat >= s && lat <= n && lng >= w && lng <= e);
}

function shiftOf(lat, lng) {
  const x = lng - 105.0;
  const y = lat - 35.0;
  const wave = (20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0 / 3.0;
  let dLat = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x)) + wave
    + (20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin(y / 3.0 * Math.PI)) * 2.0 / 3.0
    + (160.0 * Math.sin(y / 12.0 * Math.PI) + 320 * Math.sin(y * Math.PI / 30.0)) * 2.0 / 3.0;
  let dLng = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x)) + wave
    + (20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin(x / 3.0 * Math.PI)) * 2.0 / 3.0
    + (150.0 * Math.sin(x / 12.0 * Math.PI) + 300.0 * Math.sin(x / 30.0 * Math.PI)) * 2.0 / 3.0;
  const rad = lat / 180.0 * Math.PI;
  const magic = 1 - EE * Math.sin(rad) ** 2;
  dLat = (dLat * 180.0) / ((A * (1 - EE)) / (magic * Math.sqrt(magic)) * Math.PI);
  dLng = (dLng * 180.0) / (A / Math.sqrt(magic) * Math.cos(rad) * Math.PI);
  return { dLat, dLng };
}

/**
 * A GCJ-02 point as WGS-84; a point outside mainland China comes back as it is.
 * @param {{ lat: number, lng: number }} point
 * @returns {{ lat: number, lng: number }} good to a few metres (two rounds of the inverse)
 */
export function gcjToWgs(point) {
  if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lng) || !inShiftedChina(point.lat, point.lng)) return point;
  let guess = { lat: point.lat, lng: point.lng };
  for (let i = 0; i < 2; i += 1) {
    const { dLat, dLng } = shiftOf(guess.lat, guess.lng);
    guess = { lat: point.lat - dLat, lng: point.lng - dLng };
  }
  return { ...point, lat: Math.round(guess.lat * 1e7) / 1e7, lng: Math.round(guess.lng * 1e7) / 1e7 };
}
