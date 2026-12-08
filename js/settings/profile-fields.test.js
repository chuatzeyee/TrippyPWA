// The rules behind the profile-backed controls of Settings (blueprint 6.2, 6.3): what a control may
// write to the profile row, and the text a stored value is shown as. Owner: F12.
import { describe, it, expect } from 'vitest';
import {
  NAME_MAX, NAME_ERROR, CITY_ERROR, CARRIER_MAX, PLAN_MAX, cleanName, cleanPlanText, cityLabel, nationalityOptions, profilePatch, mergeProfile,
  homeCurrencyOf,
} from './profile-fields.js';
import { NATIONALITIES } from '../data/nationalities.js';
import { CURRENCY_LIST } from '../data/currency-list.js';
import { LIMITS } from '../../supabase/functions/_shared/connectivity.mjs';

const PROFILE = Object.freeze({
  display_name: 'Avery Lindqvist', home_city: 'Lisbon', home_country: 'Portugal', home_flag: 'pt', is_nomad: false,
  home_currency: 'EUR', home_currency_symbol: '€', nationality: 'pt',
});

describe('cleanName', () => {
  it('trims and accepts 1 to 100 characters', () => {
    expect(cleanName('  Avery  ')).toEqual({ ok: true, value: 'Avery' });
    expect(cleanName('A')).toEqual({ ok: true, value: 'A' });
    const hundred = 'n'.repeat(100);
    expect(NAME_MAX).toBe(100);
    expect(cleanName(hundred)).toEqual({ ok: true, value: hundred });
    expect(cleanName(` ${hundred} `)).toEqual({ ok: true, value: hundred });
  });
  it('refuses an empty name and one of 101 characters', () => {
    for (const bad of ['', '   ', null, undefined, 'n'.repeat(101)]) {
      expect(cleanName(bad)).toEqual({ ok: false, error: NAME_ERROR });
    }
  });
  it('counts characters, not UTF-16 units, so a name of 100 emoji is accepted', () => {
    expect(cleanName('🙂'.repeat(100)).ok).toBe(true);
    expect(cleanName('🙂'.repeat(101)).ok).toBe(false);
  });
});

describe('cleanPlanText: a carrier or a plan as free text', () => {
  it('trims, and makes one space of every run of spaces, tabs and line breaks', () => {
    expect(cleanPlanText('  GOMO  ', 40)).toEqual({ ok: true, value: 'GOMO' });
    expect(cleanPlanText('5G+   Value \t Plus\n', 60)).toEqual({ ok: true, value: '5G+ Value Plus' });
    expect(cleanPlanText('Circles.Life\u00a0\u00a0Flexi', 60)).toEqual({ ok: true, value: 'Circles.Life Flexi' });
  });
  it('drops control characters and angle brackets, and keeps every other character as typed', () => {
    expect(cleanPlanText('GO\u0000MO\u007f', 40)).toEqual({ ok: true, value: 'GO MO' });
    expect(cleanPlanText('<b>GOMO</b>', 40)).toEqual({ ok: true, value: 'bGOMO/b' });
    expect(cleanPlanText('a < b > c', 40)).toEqual({ ok: true, value: 'a b c' });
    expect(cleanPlanText('AT&T "Unlimited" 5G+ (SIM-only) £10', 60)).toEqual({ ok: true, value: 'AT&T "Unlimited" 5G+ (SIM-only) £10' });
    expect(cleanPlanText('中国移动', 40)).toEqual({ ok: true, value: '中国移动' });
  });
  it('allows nothing at all: that is how a carrier or a plan is cleared', () => {
    for (const empty of ['', '   ', '\n\t', '<>', null, undefined, 40, {}]) expect(cleanPlanText(empty, 40)).toEqual({ ok: true, value: '' });
  });
  it('refuses text over the limit, counted after cleaning and in characters, and never clips it', () => {
    expect(cleanPlanText('n'.repeat(40), 40)).toEqual({ ok: true, value: 'n'.repeat(40) });
    expect(cleanPlanText(`  ${'n'.repeat(40)}  `, 40)).toEqual({ ok: true, value: 'n'.repeat(40) });
    expect(cleanPlanText('n'.repeat(41), 40)).toEqual({ ok: false, error: 'Use 40 characters or fewer.' });
    expect(cleanPlanText('n'.repeat(61), 60)).toEqual({ ok: false, error: 'Use 60 characters or fewer.' });
    expect(cleanPlanText('🙂'.repeat(40), 40).ok).toBe(true);
    expect(cleanPlanText('🙂'.repeat(41), 40).ok).toBe(false);
  });
  it('the limits are the ones the trip page and the server use', () => {
    expect(CARRIER_MAX).toBe(40);
    expect(PLAN_MAX).toBe(60);
    expect(CARRIER_MAX).toBe(LIMITS.carrier);
    expect(PLAN_MAX).toBe(LIMITS.homePlan);
  });
});

describe('cityLabel', () => {
  it('is the city and its country, or the city alone when the two are the same word', () => {
    expect(cityLabel(PROFILE)).toBe('Lisbon, Portugal');
    expect(cityLabel({ home_city: 'Singapore', home_country: 'Singapore' })).toBe('Singapore');
    expect(cityLabel({ home_city: 'Osaka', home_country: null })).toBe('Osaka');
  });
  it('is empty without a city', () => {
    expect(cityLabel({ home_city: '', home_country: 'Japan' })).toBe('');
    expect(cityLabel(null)).toBe('');
  });
});

describe('nationalityOptions', () => {
  it('starts with "Not set", then every passport sorted by name, with lower-case codes', () => {
    const options = nationalityOptions('sg');
    expect(options[0]).toEqual({ value: '', label: 'Not set' });
    expect(options).toHaveLength(NATIONALITIES.length + 1);
    const names = options.slice(1).map((option) => option.label);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    for (const option of options.slice(1)) expect(option.value).toMatch(/^[a-z]{2}$/);
  });
  it('always holds the stored value, also one the list does not know', () => {
    expect(nationalityOptions('zz').at(-1)).toEqual({ value: 'zz', label: 'ZZ' });
    expect(nationalityOptions('SG').filter((option) => option.value === 'sg')).toHaveLength(1);
    expect(nationalityOptions('SG')).toHaveLength(NATIONALITIES.length + 1);
    expect(nationalityOptions(null)).toHaveLength(NATIONALITIES.length + 1);
  });
});

describe('profilePatch: what one control writes', () => {
  it('name writes display_name, trimmed', () => {
    expect(profilePatch('name', '  Robin ', PROFILE)).toEqual({ ok: true, patch: { display_name: 'Robin' } });
    expect(profilePatch('name', ' ', PROFILE)).toEqual({ ok: false, error: NAME_ERROR });
  });
  it('city writes the city, its country and its flag together', () => {
    const city = { name: 'Kyoto', country: 'Japan', flag: 'jp', lat: 35, lng: 135 };
    expect(profilePatch('city', city, PROFILE)).toEqual({ ok: true, patch: { home_city: 'Kyoto', home_country: 'Japan', home_flag: 'jp' } });
  });
  it('city refuses anything that is not a catalogue result', () => {
    expect(profilePatch('city', { name: 'Kyoto' }, PROFILE)).toEqual({ ok: false, error: CITY_ERROR });
    expect(profilePatch('city', 'Kyoto', PROFILE)).toEqual({ ok: false, error: CITY_ERROR });
  });
  it('the home city can be cleared by a full-time traveller only', () => {
    expect(profilePatch('city', null, PROFILE)).toEqual({ ok: false, error: CITY_ERROR });
    expect(profilePatch('city', null, { ...PROFILE, is_nomad: true })).toEqual({ ok: true, patch: { home_city: '', home_country: '', home_flag: '' } });
  });
  it('nationality writes a lower-case code, or nothing set', () => {
    expect(profilePatch('nationality', 'JP', PROFILE)).toEqual({ ok: true, patch: { nationality: 'jp' } });
    expect(profilePatch('nationality', '', PROFILE)).toEqual({ ok: true, patch: { nationality: '' } });
    expect(profilePatch('nationality', 'japan', PROFILE).ok).toBe(false);
    expect(profilePatch('nationality', 'qq', PROFILE).ok).toBe(false);
    // The stored code stays a valid choice even when the list does not know it.
    expect(profilePatch('nationality', 'qq', { ...PROFILE, nationality: 'qq' })).toEqual({ ok: true, patch: { nationality: 'qq' } });
  });
  it('nomad writes a boolean', () => {
    expect(profilePatch('nomad', true, PROFILE)).toEqual({ ok: true, patch: { is_nomad: true } });
    expect(profilePatch('nomad', false, PROFILE)).toEqual({ ok: true, patch: { is_nomad: false } });
  });
  it('currency writes the code and its symbol from the list of home currencies', () => {
    expect(profilePatch('currency', 'SGD', PROFILE)).toEqual({ ok: true, patch: { home_currency: 'SGD', home_currency_symbol: 'S$' } });
    expect(profilePatch('currency', 'XXX', PROFILE).ok).toBe(false);
    // A stored currency outside the list can be chosen again, with the symbol it was stored with.
    const stored = { ...PROFILE, home_currency: 'ISK', home_currency_symbol: 'kr' };
    expect(profilePatch('currency', 'ISK', stored)).toEqual({ ok: true, patch: { home_currency: 'ISK', home_currency_symbol: 'kr' } });
  });
  it('every currency on offer can be written', () => {
    for (const { code, symbol } of CURRENCY_LIST) {
      expect(profilePatch('currency', code, PROFILE)).toEqual({ ok: true, patch: { home_currency: code, home_currency_symbol: symbol } });
    }
  });
  it('carrier writes home_carrier, cleaned, and may be empty', () => {
    expect(profilePatch('carrier', '  GOMO ', PROFILE)).toEqual({ ok: true, patch: { home_carrier: 'GOMO' } });
    expect(profilePatch('carrier', 'Singtel   <Mobile>', PROFILE)).toEqual({ ok: true, patch: { home_carrier: 'Singtel Mobile' } });
    expect(profilePatch('carrier', '', { ...PROFILE, home_carrier: 'GOMO' })).toEqual({ ok: true, patch: { home_carrier: '' } });
    expect(profilePatch('carrier', '   ', null)).toEqual({ ok: true, patch: { home_carrier: '' } });
    expect(profilePatch('carrier', 'n'.repeat(CARRIER_MAX), PROFILE).ok).toBe(true);
    expect(profilePatch('carrier', 'n'.repeat(CARRIER_MAX + 1), PROFILE)).toEqual({ ok: false, error: 'Use 40 characters or fewer.' });
  });
  it('plan writes home_plan, cleaned, and may be empty', () => {
    expect(profilePatch('plan', ' 5G+  Value ', PROFILE)).toEqual({ ok: true, patch: { home_plan: '5G+ Value' } });
    expect(profilePatch('plan', '', { ...PROFILE, home_plan: '5G+ Value' })).toEqual({ ok: true, patch: { home_plan: '' } });
    expect(profilePatch('plan', 'n'.repeat(PLAN_MAX), PROFILE).ok).toBe(true);
    expect(profilePatch('plan', 'n'.repeat(PLAN_MAX + 1), PROFILE)).toEqual({ ok: false, error: 'Use 60 characters or fewer.' });
  });
  it('carrier and plan are written apart: neither touches the other column', () => {
    const stored = { ...PROFILE, home_carrier: 'GOMO', home_plan: '5G+ Value' };
    expect(Object.keys(profilePatch('carrier', 'Singtel', stored).patch)).toEqual(['home_carrier']);
    expect(Object.keys(profilePatch('plan', 'Lite', stored).patch)).toEqual(['home_plan']);
  });
  it('an unknown control writes nothing', () => {
    expect(profilePatch('role', 'admin', PROFILE).ok).toBe(false);
    expect(profilePatch('prefs', {}, PROFILE).ok).toBe(false);
  });
  it('never writes a column outside the editable ones', () => {
    const allowed = [
      'display_name', 'home_city', 'home_country', 'home_flag', 'is_nomad', 'home_currency', 'home_currency_symbol', 'nationality',
      'home_carrier', 'home_plan',
    ];
    const patches = [
      profilePatch('name', 'Robin', PROFILE), profilePatch('city', { name: 'Kyoto', country: 'Japan', flag: 'jp' }, PROFILE),
      profilePatch('nationality', 'jp', PROFILE), profilePatch('nomad', true, PROFILE), profilePatch('currency', 'JPY', PROFILE),
      profilePatch('carrier', 'GOMO', PROFILE), profilePatch('plan', '5G+ Value', PROFILE),
    ];
    for (const result of patches) for (const key of Object.keys(result.patch)) expect(allowed).toContain(key);
    expect(new Set(patches.flatMap((result) => Object.keys(result.patch)))).toEqual(new Set(allowed));
  });
});

describe('mergeProfile', () => {
  it('returns a new row with the patch applied and leaves the old one alone', () => {
    const next = mergeProfile(PROFILE, { display_name: 'Robin' });
    expect(next).toEqual({ ...PROFILE, display_name: 'Robin' });
    expect(next).not.toBe(PROFILE);
    expect(PROFILE.display_name).toBe('Avery Lindqvist');
  });
  it('starts from an empty row when there is none', () => {
    expect(mergeProfile(null, { is_nomad: true })).toEqual({ is_nomad: true });
  });
});

describe('homeCurrencyOf', () => {
  it('is the code and symbol of the profile, or null when no currency is set', () => {
    expect(homeCurrencyOf(PROFILE)).toEqual({ code: 'EUR', symbol: '€' });
    expect(homeCurrencyOf({ home_currency: 'SGD', home_currency_symbol: null })).toEqual({ code: 'SGD', symbol: 'S$' });
    expect(homeCurrencyOf({ home_currency: 'ISK', home_currency_symbol: '' })).toEqual({ code: 'ISK', symbol: 'ISK' });
    expect(homeCurrencyOf({ home_currency: '' })).toBeNull();
    expect(homeCurrencyOf(null)).toBeNull();
  });
});
