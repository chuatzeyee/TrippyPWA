// The planned ways to a stop in the glasses answer: version 2 alone, bounded. Invented trips only.
import { describe, it, expect } from 'vitest';
import { sampleTrip } from './trip-calendar.test-kit.mjs';
import { trimTrip } from './trip-glasses.mjs';

function withWays(ways) {
  const base = sampleTrip();
  return { ...base, itinerary_days: base.itinerary_days.map((day, d) => ({ ...day, activities: day.activities.map((stop, s) => (d === 0 && s === 0 ? { ...stop, ...ways } : stop)) })) };
}
const first = (trip, version) => trimTrip(trip, { version }).itinerary_days[0].activities[0];
const option = (n) => ({ mode: 'bus', label: `Bus ${n} from Mill Lane to Harbour St`, duration: '12 min', cost: '$3', secret: 'x' });

describe('transport options in the glasses answer', () => {
  it('sends at most three options of four short texts, in version 2 alone', () => {
    const trip = withWays({ transport_duration: '12 min', transport_cost: '$3', transport_options: [option(1), option(2), option(3), option(4)] });
    const stop = first(trip, 2);
    expect(stop.transport_options).toEqual([1, 2, 3].map((n) => ({ mode: 'bus', label: `Bus ${n} from Mill Lane to Harbour St`, duration: '12 min', cost: '$3' })));
    expect(stop).toMatchObject({ transport_duration: '12 min', transport_cost: '$3' });
    expect(first(trip, 1)).not.toHaveProperty('transport_options');
    expect(first(trip, 1)).not.toHaveProperty('transport_cost');
  });

  it('cuts long texts and drops what is no option', () => {
    const stop = first(withWays({ transport_options: ['bus', null, { duration: '5 min' }, { mode: 'm'.repeat(40), label: 'L'.repeat(300), cost: 7 }] }), 2);
    expect(stop.transport_options).toEqual([{ mode: 'm'.repeat(16), label: 'L'.repeat(120) }]);
    expect(first(withWays({ transport_options: 'walk' }), 2)).not.toHaveProperty('transport_options');
  });
});
