// The temperature through one day, estimated from the day's stored low and high (a seasonal guess,
// Celsius) and its sun times. There is no hourly data: this is a plain curve, lowest at sunrise,
// highest in mid afternoon, easing down through the evening and night to the next sunrise. Pure.
import { isTemperature } from './locale.js';

const DAY_MINUTES = 1440;
const HOUR = 60;
const FALLBACK_SUNRISE = 6 * HOUR;          // 06:00, when the day has no sunrise
const FALLBACK_SUNSET = 18 * HOUR;          // 18:00, when the day has no sunset
const USUAL_PEAK = 14 * HOUR + 30;          // 14:30, the usual warmest time
const PEAK_BEFORE_SUNSET = HOUR;            // on a short day the peak comes this long before sunset
const PEAK_AFTER_SUNRISE = HOUR;            // and never sooner than this after sunrise
const LATEST_SUNRISE = DAY_MINUTES - 2 * HOUR;
const END_OF_DAY = DAY_MINUTES - 1;         // 23:59
const MAJOR_SHIFT_C = 5;
const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** @returns {number|null} minutes after midnight from 'HH:MM', else null */
function minutesOf(time) {
  const match = typeof time === 'string' ? CLOCK.exec(time.trim()) : null;
  return match ? Number(match[1]) * HOUR + Number(match[2]) : null;
}

const twoDigits = (n) => String(n).padStart(2, '0');
const clockOf = (minutes) => `${twoDigits(Math.floor(minutes / HOUR))}:${twoDigits(minutes % HOUR)}`;

/** 0 to 1 along a half cosine: slow at both ends, so the curve has no corner at the low or the high. */
const ease = (fraction) => (1 - Math.cos(Math.PI * fraction)) / 2;

/**
 * The shape of a day: its range and the minutes of its lowest and highest points.
 * @returns {{ low: number, high: number, rise: number, peak: number }|null} null without both figures
 */
function dayCurve(weather) {
  if (!weather || typeof weather !== 'object') return null;
  if (!isTemperature(weather.lowC) || !isTemperature(weather.highC)) return null;
  const [low, high] = [Number(weather.lowC), Number(weather.highC)].sort((a, b) => a - b);
  const rise = Math.min(minutesOf(weather.sunrise) ?? FALLBACK_SUNRISE, LATEST_SUNRISE);
  const setClock = minutesOf(weather.sunset) ?? FALLBACK_SUNSET;
  const sunset = setClock < rise ? setClock + DAY_MINUTES : setClock;   // a sunset after midnight ends this day's light, it does not start it
  const peak = Math.max(rise + PEAK_AFTER_SUNRISE, Math.min(USUAL_PEAK, sunset - PEAK_BEFORE_SUNSET));
  return { low, high, rise, peak };
}

/** The estimate at a minute of the day: up from sunrise to the peak, then down to the next sunrise. */
function estimate({ low, high, rise, peak }, minute) {
  if (minute >= rise && minute <= peak) return low + (high - low) * ease((minute - rise) / (peak - rise));
  const sincePeak = (minute < rise ? minute + DAY_MINUTES : minute) - peak;
  return high - (high - low) * ease(sincePeak / (rise + DAY_MINUTES - peak));
}

/**
 * The estimated temperature at a time of day.
 * @param {{ lowC: *, highC: *, sunrise?: string|null, sunset?: string|null }} weather a day's stored
 *   low and high in Celsius with its sun times ('HH:MM'); a missing sunrise is 06:00, a missing sunset 18:00.
 *   A sunset whose clock is before the sunrise (a midsummer night in the far north) is read as after midnight
 * @param {string} time 'HH:MM' on the 24 hour clock
 * @returns {number|null} Celsius, always within the low and the high; null without both figures or a time
 */
export function tempAt(weather, time) {
  const curve = dayCurve(weather);
  const minute = minutesOf(time);
  return curve && minute !== null ? estimate(curve, minute) : null;
}

/**
 * The major temperature shifts of a day. The first figure is the estimate at `from`, as a whole
 * number; a shift is recorded each time the estimate has moved 5 degrees C from the last figure
 * reported, and that new figure is then the one to move from.
 * @param {{ lowC: *, highC: *, sunrise?: string|null, sunset?: string|null }} weather as for tempAt
 * @param {{ from?: string|null, to?: string|null }} [span] 'HH:MM' each: from is the first stop's time
 *   (left out: sunrise, else 06:00), to is the end of the span (left out: 23:59)
 * @returns {Array<{ time: string, tempC: number, direction: 'warmer'|'colder' }>} in time order; empty
 *   when the day's spread is under 5 degrees, when a figure is missing, or when the span runs backwards
 */
export function tempShifts(weather, { from, to } = {}) {
  const curve = dayCurve(weather);
  if (!curve || curve.high - curve.low < MAJOR_SHIFT_C) return [];
  const start = minutesOf(from) ?? curve.rise;
  const end = minutesOf(to) ?? END_OF_DAY;
  const minutes = Array.from({ length: Math.max(0, end - start) }, (_, index) => start + index + 1);
  return minutes.reduce(({ last, shifts }, minute) => {
    const moved = estimate(curve, minute) - last;
    if (Math.abs(moved) < MAJOR_SHIFT_C) return { last, shifts };
    const tempC = last + Math.sign(moved) * MAJOR_SHIFT_C;
    return { last: tempC, shifts: [...shifts, { time: clockOf(minute), tempC, direction: moved > 0 ? 'warmer' : 'colder' }] };
  }, { last: Math.round(estimate(curve, start)), shifts: [] }).shifts;
}
