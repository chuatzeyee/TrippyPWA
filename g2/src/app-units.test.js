// The temperature unit the feed carries, in the running plugin. An invented trip.
import { describe, it, expect } from 'vitest';
import { KEYS } from './store.js';
import { readyApp, linkedStore } from './test-feed.js';
import { located } from './test-located.js';

describe('the temperature unit of the feed', () => {
  const menuCard = async (made) => { await made.hold(); return made.bridge.words(); };

  it('Celsius unless the feed says Fahrenheit, kept with the list for the next launch offline', async () => {
    const made = await located({ location: false });
    expect((await menuCard(made)).cardValues.split('\n')[2]).toBe('-1° to 9°');
    made.server.tempUnit = 'F';
    await made.app.refresh();
    expect(made.bridge.words().cardValues.split('\n')[2]).toBe('30°F to 48°F');
    expect(JSON.parse(made.bridge.items.get(KEYS.list)).tempUnit).toBe('F');
    const offline = await located({ location: false, mode: 'offline', stored: Object.fromEntries(made.bridge.items) });
    expect((await menuCard(offline)).cardValues.split('\n')[2]).toBe('30°F to 48°F');
    made.server.tempUnit = 'C';
    await made.app.refresh();
    expect(made.bridge.words().cardValues.split('\n')[2]).toBe('-1° to 9°');
    expect(JSON.parse(made.bridge.items.get(KEYS.list)).tempUnit).toBe('C');
  });

  it('a version 1 answer and a list stored by 0.3.1 read as Celsius', async () => {
    const old = await located({ location: false, version: 1 });
    expect(JSON.parse(old.bridge.items.get(KEYS.list)).tempUnit).toBe('C');
    const stored = linkedStore();
    expect(JSON.parse(stored[KEYS.list]).tempUnit).toBeUndefined();
    const made = await located({ location: false, mode: 'offline' });
    expect((await menuCard(made)).cardValues.split('\n')[2]).toBe('-1° to 9°');
  });

  it('a trip with no estimate has the facts it had: the lines close up', async () => {
    const made = await readyApp();
    const card = await menuCard(made);
    expect(card.cardLabels).toBeUndefined();
    expect(card.cardValues.split('\n').filter((line) => line !== ' ')).toEqual(['Kyushu in spring', 'Thu 11 Mar', 'Ahead 7', '10:30   In 30 min', 'Hakata to Kumamoto']);
  });
});
