import { describe, it, expect } from 'vitest';
import { tripExportJson, exportFileName } from './trip-export.js';
import { readFileSync } from 'node:fs';

const TRIP = JSON.parse(readFileSync(new URL('../../previews/fixtures/trip-multicity-helsinki.json', import.meta.url), 'utf8'))[0];

describe('tripExportJson', () => {
  const out = tripExportJson(TRIP);
  it('carries the plan a reader needs, in day and stop order', () => {
    expect(out.format).toBe('trippy-trip/1');
    expect(out.title).toBe(TRIP.title);
    expect(out.dates.start).toBe(TRIP.start_date);
    expect(out.days.map((d) => d.day)).toEqual(TRIP.itinerary_days.map((d) => d.day_number).sort((a, b) => a - b));
    const first = out.days[0].stops[0];
    expect(first).toMatchObject({ order: 1, title: expect.any(String), venue: expect.any(String) });
    expect(out.flights.outbound.flightNumber).toBe(TRIP.extras.flights.outbound.flightNumber);
    expect(out.stays[0].name).toBe(TRIP.extras.accommodation[0].name);
    expect(out.bookings[0].items[0].label).toBe(TRIP.extras.bookingChecklist[0].items[0].label);
  });
  it('leaves out ids, photo links, timestamps, the owner and blanks', () => {
    const json = JSON.stringify(out);
    for (const key of ['"id"', 'photo_url', 'created_at', 'user_id', 'day_id', 'trip_id', 'supabase.co', '""', 'null']) expect(json).not.toContain(key);
    expect(json).not.toMatch(/[–—·]/);
  });
  it('survives an empty trip', () => {
    expect(tripExportJson({})).toEqual({ format: 'trippy-trip/1', exportedAt: expect.any(String) });
  });
});

describe('exportFileName', () => {
  it('is the title as a slug with the start date', () => {
    expect(exportFileName({ title: 'Helsinki, Tampere & Rovaniemi', start_date: '2026-11-26' })).toBe('helsinki-tampere-rovaniemi-2026-11-26.json');
    expect(exportFileName({})).toBe('trip.json');
  });
});
