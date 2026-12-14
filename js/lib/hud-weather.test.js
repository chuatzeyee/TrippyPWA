import { describe, it, expect, afterEach } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tempRange, skyWord } from './hud-weather.js';
import { formatTempRange, setDisplayPrefs } from './locale.js';
import { weatherLabel } from './weather.js';

afterEach(() => setDisplayPrefs({ temperatureUnit: 'C' }));

describe('tempRange', () => {
  it('prints low to high in Celsius with the degree sign on both figures and no letter', () => {
    expect(tempRange({ lowC: -9, highC: -3, condition: 'snow' }, 'C')).toBe('-9° to -3°');
    expect(tempRange({ lowC: 12, highC: 18 })).toBe('12° to 18°');
    expect(tempRange({ lowC: -9.4, highC: -2.5 }, 'C')).toBe('-9° to -2°');
  });

  it('prints Fahrenheit with its letter on both figures', () => {
    expect(tempRange({ lowC: -9, highC: -3 }, 'F')).toBe('16°F to 27°F');
    expect(tempRange({ lowC: 0, highC: 100 }, 'F')).toBe('32°F to 212°F');
  });

  it('any unit but the exact letter F is Celsius', () => {
    for (const unit of ['f', 'K', '', null, undefined, 1, {}]) expect(tempRange({ lowC: -9, highC: -3 }, unit)).toBe('-9° to -3°');
  });

  it('prints one figure when the ends match or only one is there', () => {
    expect(tempRange({ lowC: -3, highC: -3 }, 'C')).toBe('-3°');
    expect(tempRange({ lowC: -3.2, highC: -2.8 }, 'C')).toBe('-3°');
    expect(tempRange({ highC: -3 }, 'F')).toBe('27°F');
    expect(tempRange({ lowC: 4, highC: null }, 'C')).toBe('4°');
  });

  it('reads text that holds a number, and nothing else', () => {
    expect(tempRange({ lowC: '-9', highC: ' 9.6 ' }, 'C')).toBe('-9° to 10°');
    for (const bad of [null, undefined, '', ' ', 'cold', true, false, NaN, Infinity, {}, []]) {
      expect(tempRange({ lowC: bad, highC: bad }, 'C')).toBe('');
      expect(tempRange({ lowC: bad, highC: 5 }, 'C')).toBe('5°');
    }
  });

  it('a day with no estimate, or a condition alone, says nothing', () => {
    for (const none of [null, undefined, {}, [], 'snow', 7, { condition: 'snow' }]) expect(tempRange(none, 'C')).toBe('');
  });

  it('never prints a minus before a zero, and writes the minus as a plain hyphen', () => {
    expect(tempRange({ lowC: -0.4, highC: -0.4 }, 'C')).toBe('0°');
    expect(tempRange({ lowC: -0.4, highC: 3 }, 'C')).toBe('0° to 3°');
    expect([...tempRange({ lowC: -9, highC: -3 }, 'C')].every((char) => char.codePointAt(0) < 0x7f || char === '°')).toBe(true);
  });

  it('is the range the app prints on its day list, in both units, over a grid of values', () => {
    const values = [-40, -17.8, -9.5, -9, -0.5, -0.45, -0.4, 0, 0.5, 2.45, 3, 17.49, 17.5, 30, 45, '12', '', null, 'warm'];
    for (const unit of ['C', 'F']) {
      setDisplayPrefs({ temperatureUnit: unit });
      for (const lowC of values) {
        for (const highC of values) {
          expect([unit, lowC, highC, tempRange({ lowC, highC }, unit)]).toEqual([unit, lowC, highC, formatTempRange(lowC, highC, { celsiusLetter: false, style: 'both' })]);
        }
      }
    }
  });
});

describe('skyWord', () => {
  it('is the label of the app for every condition it knows, and nothing for any other', () => {
    expect(skyWord('snow')).toBe('Snow');
    expect(skyWord(' Partly Cloudy ')).toBe('Pt. Cloudy');
    const known = ['sunny', 'clear', 'partly cloudy', 'partly sunny', 'cloudy', 'overcast', 'rainy', 'rain', 'showers', 'stormy', 'thunderstorm', 'snowy', 'snow', 'foggy', 'fog', 'windy'];
    for (const condition of [...known, 'SNOW', 'hail', '', null, 4, {}]) expect([condition, skyWord(condition)]).toEqual([condition, weatherLabel(condition)]);
    expect(known.every((condition) => skyWord(condition))).toBe(true);
  });
});

describe('the words of the estimate', () => {
  const read = (dir, keep) => readdirSync(dir).filter(keep).map((name) => ({ name, text: readFileSync(`${dir}${name}`, 'utf8') }));
  const here = fileURLToPath(new URL('./', import.meta.url));
  const plugin = fileURLToPath(new URL('../../g2/src/', import.meta.url));
  const files = [...read(here, (name) => name.startsWith('hud-')), ...read(plugin, (name) => name.endsWith('.js'))];

  it('it is an estimate: no glasses file calls it by the word for a prediction', () => {
    const word = new RegExp(['fore', 'cast'].join(''), 'i');
    expect(files.length).toBeGreaterThan(40);
    expect(files.filter((file) => word.test(file.text)).map((file) => file.name)).toEqual([]);
  });

  it('hud-weather.js brings no display state with it', () => {
    const text = files.find((file) => file.name === 'hud-weather.js').text;
    expect(text).not.toMatch(/from\s+['"]/);
  });
});
