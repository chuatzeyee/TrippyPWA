import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TRAIN_OPERATORS, RULES_CHECKED } from './train-operators.js';
import { BANNED_GLYPH } from './plain-text.js';

const words = (value) => typeof value === 'string' && value.trim() === value && value.length > 0;
const list = (value) => Array.isArray(value) && value.every(words);

describe('TRAIN_OPERATORS', () => {
  it('holds every operator to one shape', () => {
    expect(TRAIN_OPERATORS.length).toBeGreaterThan(30);
    for (const operator of TRAIN_OPERATORS) {
      const { slug } = operator;
      expect(slug, slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(words(operator.name), slug).toBe(true);
      expect(list(operator.countries) && operator.countries.length > 0, slug).toBe(true);
      expect(list(operator.aliases) && operator.aliases.includes(operator.name), slug).toBe(true);
      expect(list(operator.services) && list(operator.places ?? []) && list(operator.allReserved) && list(operator.walkUp), slug).toBe(true);
      expect(['fixed', 'rises', 'mixed'], slug).toContain(operator.price);
      expect(['required', 'recommended', 'optional', 'none'], slug).toContain(operator.seat);
      // An operator with nowhere to book online has no site, and then a counter.
      expect(operator.site ? words(operator.site.name) && /^https:\/\/[a-z0-9.-]+\//.test(operator.site.url) : words(operator.counter), slug).toBe(true);
      for (const key of ['counter', 'opensNote', 'last', 'pass']) expect(operator[key] === null || words(operator[key]), `${slug} ${key}`).toBe(true);
      if (operator.opens) {
        expect(Number.isInteger(operator.opens.n) && operator.opens.n > 0 && ['days', 'weeks', 'months'].includes(operator.opens.unit), slug).toBe(true);
        // A time of day is always given with the place it is the time of.
        expect(operator.opens.time === undefined || (/^\d{2}:\d{2}$/.test(operator.opens.time) && words(operator.opens.zone)), slug).toBe(true);
      }
      // A ride to book always has something to say about when: a rule or a note.
      expect(Boolean(operator.opens || operator.opensNote || operator.seat === 'none'), slug).toBe(true);
    }
    expect(RULES_CHECKED).toMatch(/^[A-Z][a-z]+ \d{4}$/);
  });
  it('names each operator once and at most one main operator for a country', () => {
    const slugs = TRAIN_OPERATORS.map((operator) => operator.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    const mains = TRAIN_OPERATORS.filter((operator) => operator.main).flatMap((operator) => operator.countries.map((country) => country.toLowerCase()));
    expect(mains.filter((country, i) => mains.indexOf(country) !== i)).toEqual([]);
  });
  it('writes by the copy rule, and names no service one letter long', () => {
    expect(BANNED_GLYPH.test(JSON.stringify(TRAIN_OPERATORS))).toBe(false);
    // One Latin letter would match stray words in a title.
    const short = TRAIN_OPERATORS.flatMap((operator) => [...operator.aliases, ...operator.services, ...operator.allReserved, ...operator.walkUp].filter((name) => /^[\x20-\x7e]$/.test(name)).map((name) => `${operator.slug} ${name}`));
    expect(short).toEqual([]);
  });
  it('has a picture for every operator, but for those it says have none', () => {
    const folder = fileURLToPath(new URL('../../public/img/trains/', import.meta.url));
    for (const { slug, logo } of TRAIN_OPERATORS) expect(existsSync(`${folder}${slug}.webp`), slug).toBe(logo !== false);
    expect(readdirSync(folder).filter((file) => !TRAIN_OPERATORS.some(({ slug }) => file === `${slug}.webp`))).toEqual([]);
  });
});
