// The weather facts of the glasses: the typical range of a day as text, and the word for its sky.
// The values are the seasonal estimate stored with each day when the plan was made (low, high and a
// condition, in Celsius): typical weather, never a reading of the sky ahead. Pure.
// The range is what the app prints on its day list (formatTempRange of locale.js with the unit on
// both figures and the C left out), and the sky word is weatherLabel of weather.js. Both are
// written again here because those modules carry the display state of the app with them;
// hud-weather.test.js holds the two together.

const SKY = new Map([
  ['sunny', 'Sunny'], ['clear', 'Clear'], ['partly cloudy', 'Pt. Cloudy'], ['partly sunny', 'Pt. Sunny'],
  ['cloudy', 'Cloudy'], ['overcast', 'Overcast'], ['rainy', 'Rain'], ['rain', 'Rain'], ['showers', 'Showers'],
  ['stormy', 'Storm'], ['thunderstorm', 'Storm'], ['snowy', 'Snow'], ['snow', 'Snow'],
  ['foggy', 'Fog'], ['fog', 'Fog'], ['windy', 'Windy'],
]);

// A finite number, or text that holds one; null, blank text, words and booleans are missing.
function isTemperature(value) {
  if (typeof value === 'number') return Number.isFinite(value);
  return typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value));
}

/**
 * "-9° to -3°" in Celsius, "16°F to 27°F" in Fahrenheit; one figure when the ends match or only
 * one is stored; '' when the day has no temperature (a condition alone says nothing).
 * @param {*} weather  a day's stored estimate: { lowC, highC, condition }
 * @param {*} unit     'F' shows Fahrenheit; anything else Celsius
 * @returns {string}
 */
export function tempRange(weather, unit) {
  if (!weather || typeof weather !== 'object') return '';
  const fahrenheit = unit === 'F';
  const mark = fahrenheit ? '°F' : '°';
  // A template prints a negative zero as "0", so a day just under freezing has no stray minus.
  const shown = (celsius) => `${Math.round(fahrenheit ? (Number(celsius) * 9) / 5 + 32 : Number(celsius))}${mark}`;
  const [low, high] = [weather.lowC, weather.highC].map((value) => (isTemperature(value) ? shown(value) : ''));
  if (!low || !high || low === high) return high || low;
  return `${low} to ${high}`;
}

/**
 * The word for a stored condition ("snow" is "Snow", "partly cloudy" is "Pt. Cloudy"); '' when unknown.
 * ponytail: carried in the model and shown on no screen yet. The header has no room for it beside
 * the range; it waits for a place.
 */
export function skyWord(condition) {
  return typeof condition === 'string' ? SKY.get(condition.toLowerCase().trim()) ?? '' : '';
}
