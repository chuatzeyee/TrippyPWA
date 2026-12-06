// Sunrise and sunset for a place on a date, in the wall clock of its zone. Computed on the device:
// no trip stores these. NOAA solar equations (after Meeus), good to about a minute away from the
// poles; the zone offset comes from Intl, so summer time and half-hour zones need no table. Pure.
import { isoToUtc } from './trip-extras.js';

const DAY_MS = 86400000;
const MINUTE_MS = 60000;
const UNIX_EPOCH_JD = 2440587.5;   // the Julian day of 1970-01-01T00:00Z
const J2000_JD = 2451545;
const DAYS_PER_CENTURY = 36525;
const HORIZON_ZENITH = 90.833;     // the sun's upper edge on the horizon, with standard refraction
const NOON_MINUTES = 720;
const MINUTES_PER_DEGREE = 4;      // the earth turns one degree in four minutes

const rad = (degrees) => (degrees * Math.PI) / 180;
const deg = (radians) => (radians * 180) / Math.PI;

const formatters = new Map();   // zone -> Intl.DateTimeFormat, or null for a zone Intl rejects

function clockFormatterFor(zone) {
  if (typeof zone !== 'string' || !zone) return null;
  if (!formatters.has(zone)) {
    let formatter = null;
    try {
      formatter = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    } catch {
      // A custom destination can carry any text as its zone: treated as no zone.
    }
    formatters.set(zone, formatter);
  }
  return formatters.get(zone);
}

/** @returns {number|null} a coordinate as a number when it is one and lies within the limit, else null */
function coordinate(value, limit) {
  const isNumber = typeof value === 'number' || (typeof value === 'string' && value.trim() !== '');
  const number = isNumber ? Number(value) : NaN;
  return Number.isFinite(number) && Math.abs(number) <= limit ? number : null;
}

/**
 * Where the sun stands at an instant.
 * @param {number} stamp UTC epoch ms
 * @returns {{ declination: number, equationOfTime: number }} radians, and minutes
 */
function solarPosition(stamp) {
  const t = (stamp / DAY_MS + UNIX_EPOCH_JD - J2000_JD) / DAYS_PER_CENTURY;
  const meanLongitude = rad((280.46646 + t * (36000.76983 + t * 0.0003032)) % 360);
  const meanAnomaly = rad(357.52911 + t * (35999.05029 - 0.0001537 * t));
  const eccentricity = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const centre = Math.sin(meanAnomaly) * (1.914602 - t * (0.004817 + 0.000014 * t))
    + Math.sin(2 * meanAnomaly) * (0.019993 - 0.000101 * t)
    + Math.sin(3 * meanAnomaly) * 0.000289;
  const node = rad(125.04 - 1934.136 * t);
  const apparentLongitude = rad(deg(meanLongitude) + centre - 0.00569 - 0.00478 * Math.sin(node));
  const meanObliquity = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliquity = rad(meanObliquity + 0.00256 * Math.cos(node));
  const y = Math.tan(obliquity / 2) ** 2;
  const equationOfTime = MINUTES_PER_DEGREE * deg(
    y * Math.sin(2 * meanLongitude)
    - 2 * eccentricity * Math.sin(meanAnomaly)
    + 4 * eccentricity * y * Math.sin(meanAnomaly) * Math.cos(2 * meanLongitude)
    - 0.5 * y * y * Math.sin(4 * meanLongitude)
    - 1.25 * eccentricity * eccentricity * Math.sin(2 * meanAnomaly),
  );
  return { declination: Math.asin(Math.sin(obliquity) * Math.sin(apparentLongitude)), equationOfTime };
}

/**
 * The instant the sun crosses the horizon, with the sun's position read at `at`.
 * @param {-1|1} side -1 for sunrise, 1 for sunset
 * @returns {number|null} UTC epoch ms; null when the sun stays up or stays down all day
 */
function horizonCrossing(dayStart, lat, lng, side, at) {
  const { declination, equationOfTime } = solarPosition(at);
  const latitude = rad(lat);
  const cosHourAngle = Math.cos(rad(HORIZON_ZENITH)) / (Math.cos(latitude) * Math.cos(declination))
    - Math.tan(latitude) * Math.tan(declination);
  if (!(Math.abs(cosHourAngle) <= 1)) return null;
  const solarNoon = NOON_MINUTES - MINUTES_PER_DEGREE * lng - equationOfTime;
  return dayStart + (solarNoon + side * MINUTES_PER_DEGREE * deg(Math.acos(cosHourAngle))) * MINUTE_MS;
}

/** One event as 'HH:MM' in the zone: a first pass at local solar noon, then a second at the event itself. */
function eventClock(dayStart, lat, lng, side, formatter) {
  const localNoon = dayStart + (NOON_MINUTES - MINUTES_PER_DEGREE * lng) * MINUTE_MS;
  const rough = horizonCrossing(dayStart, lat, lng, side, localNoon);
  const exact = rough === null ? null : horizonCrossing(dayStart, lat, lng, side, rough);
  if (exact === null) return null;
  const toTheMinute = new Date(Math.round(exact / MINUTE_MS) * MINUTE_MS);
  const parts = Object.fromEntries(formatter.formatToParts(toTheMinute).map((part) => [part.type, part.value]));
  return `${parts.hour}:${parts.minute}`;
}

/**
 * Sunrise and sunset on a calendar date at a place, as that place's clock shows them.
 * @param {{ lat: number|string, lng: number|string, date: string, timeZone: string }} input
 *   date is 'YYYY-MM-DD' (a longer ISO text is read by its first ten characters); timeZone is an IANA name
 * @returns {{ sunrise: string|null, sunset: string|null }|null} 'HH:MM' on the 24 hour clock; null
 *   fields when the sun does not rise or does not set that day (polar night, midnight sun); null
 *   when a coordinate, the date or the zone cannot be used
 */
export function sunTimes(input) {
  if (!input || typeof input !== 'object') return null;
  const lat = coordinate(input.lat, 90);
  const lng = coordinate(input.lng, 180);
  const dayStart = typeof input.date === 'string' ? isoToUtc(input.date.slice(0, 10)) : null;
  const formatter = clockFormatterFor(input.timeZone);
  if (lat === null || lng === null || dayStart === null || !formatter) return null;
  return {
    sunrise: eventClock(dayStart, lat, lng, -1, formatter),
    sunset: eventClock(dayStart, lat, lng, 1, formatter),
  };
}
