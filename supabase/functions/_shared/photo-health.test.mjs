import { describe, it, expect } from 'vitest';
import { photoHealthVerdict, COVERAGE_ALERT_PCT } from './photo-health.mjs';

const trip = (found, none, extra = {}) => ({ eligible: found + none, found, none, retry: 0, pending: 0, street: 0, ...extra });
const src = (source, state = 'ok', calls = 10, cap = 950) => ({ source, state, calls, cap });

describe('photo health verdict (daily alert)', () => {
  it('ok when coverage is high and every source is fine', () => {
    const v = photoHealthVerdict([trip(45, 5), trip(40, 5)], [src('places-photo'), src('serper')]);
    expect(v).toMatchObject({ ok: true, problems: [], totals: { found: 85, none: 10 } });
    expect(v.pct).toBe(89.5);
  });
  it('alerts when coverage of looked-up venues falls below the line', () => {
    const v = photoHealthVerdict([trip(30, 20)], []);
    expect(v.ok).toBe(false);
    expect(v.problems[0]).toMatch(/coverage 60% in the last 7 days/);
    expect(COVERAGE_ALERT_PCT).toBe(80);
  });
  it('does not judge coverage on fewer than 20 looked-up venues', () => {
    expect(photoHealthVerdict([trip(5, 5)], []).ok).toBe(true);
  });
  it('alerts on a refused key, and when Serper runs out of credits', () => {
    expect(photoHealthVerdict([], [src('places-search', 'failing')]).problems).toEqual(['places-search: key refused or failing']);
    expect(photoHealthVerdict([], [src('serper', 'exhausted')]).problems).toEqual(['serper: out of credits (add a key to SERPER_API_KEY)']);
  });
  it('a monthly free cap reached is a warning, not an alert: it resets on the 1st', () => {
    const v = photoHealthVerdict([], [src('places-photo', 'exhausted', 950, 950)]);
    expect(v.ok).toBe(true);
    expect(v.warnings).toEqual(['places-photo: monthly free cap reached (950 of 950)']);
  });
  it('warns when many venues wait for a retry', () => {
    expect(photoHealthVerdict([trip(40, 5, { retry: 60 })], []).warnings).toEqual(['60 venues waiting to retry']);
  });
});
