// For the plugin tests about Directions: the plugin over the placed trip with Location and
// Directions on and a host that has a stream of readings, an invented walk to the lunch stop in the
// shape the route function answers, and the taps that open the Route page and ask. A test helper only.
import { TAP } from './test-kit.js';
import { headOf } from './test-feed.js';
import { located, LATE_MORNING } from './test-located.js';
import { PLACES } from '../../js/lib/hud-test-kit.js';

export const CLOSED = { sysEvent: { eventType: 7 } };
export const ENTER = { sysEvent: { eventType: 4 } };
export const STREAM = { intervalMs: 5000, distanceFilter: 5 };
// The lunch stop of the placed trip, and a walk to it from the reading: north, then right, east.
export const STOP = { lat: PLACES.b3.latitude, lng: PLACES.b3.longitude };
export const START = { lat: 32.79912, lng: 130.70346 };
export const CORNER = { lat: STOP.lat, lng: START.lng };
export const WALK = { v: 1, linked: true, ok: true, route: { metres: 868, seconds: 700, line: [[START.lat, START.lng], [CORNER.lat, CORNER.lng], [STOP.lat, STOP.lng]], steps: [
  { kind: 'start', at: 0, metres: 443, name: 'Tsubaki Lane' }, { kind: 'right', at: 1, metres: 425, name: 'Momiji Row' }, { kind: 'arrive', at: 2, metres: 0, name: '' },
] } };
export const reading = (lat, lng) => ({ latitude: lat, longitude: lng, accuracy: 9 });
export const routed = (given = {}) => located({ directions: true, stream: true, at: LATE_MORNING, ...given });
export const named = (bridge, name) => bridge.calls.filter(([call]) => call === name);
export const onRoute = (bridge) => headOf(bridge).startsWith('Route') || headOf(bridge).startsWith('Steps');
export const stateOf = (made) => made.painter.opsOf(made.bridge.pictures.get('big'))?.[0].text ?? null;
export async function openRoute(made, title = 'Ramen lunch') {
  await made.openStop(title);
  await made.press(TAP);
  await made.flush();
}
export async function askRoute(made, answer = WALK) {
  made.server.route = answer;
  await openRoute(made);
  await made.press(TAP);
  await made.flush();
}
