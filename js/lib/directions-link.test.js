import { describe, it, expect } from 'vitest';
import { directionsHref, opensAppleMaps } from './directions-link.js';

describe('the Directions link of a stop', () => {
  it('goes from where the traveller is (no origin) to the stop, by public transport', () => {
    expect(directionsHref({ latitude: '1.3644', longitude: '103.9915', venue_name: 'Changi Airport' })).toBe('https://www.google.com/maps/dir/?api=1&destination=1.3644%2C103.9915&travelmode=transit');
    expect(directionsHref({ latitude: 31.1434, longitude: 121.6579 }, { apple: true })).toBe('https://maps.apple.com/?daddr=31.1434%2C121.6579&dirflg=r');
  });
  it('names the place when the stop stores no point, and gives nothing when it names none', () => {
    expect(directionsHref({ venue_name: 'Wukang Mansion', venue_address: '1850 Huaihai Middle Rd', latitude: null, longitude: null })).toBe('https://www.google.com/maps/dir/?api=1&destination=Wukang+Mansion%2C+1850+Huaihai+Middle+Rd&travelmode=transit');
    for (const stop of [{}, null, { venue_name: ' ' }, { latitude: 0, longitude: 0 }, { latitude: 'x', longitude: 5 }, { latitude: 120, longitude: 5 }]) expect(directionsHref(stop)).toBe('');
  });
  it('knows an Apple device', () => {
    expect(opensAppleMaps('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)')).toBe(true);
    expect(opensAppleMaps('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe(true);
    expect(opensAppleMaps('Mozilla/5.0 (Linux; Android 15; Pixel 9)')).toBe(false);
    expect(opensAppleMaps('')).toBe(false);
  });
});
