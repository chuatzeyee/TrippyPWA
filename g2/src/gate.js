// Which glasses inputs count. Pure: a state, an input and the time in; pass or drop out.
// A swipe on the temple strip can arrive twice, or with a tap behind it. So a second swipe this
// soon after an accepted one is the same swipe, and a tap this soon after an accepted swipe is its
// tail. The swipe window covers a repeated report only: flicks made one after another, 400 to
// 500 ms apart, must all count. A tap reported twice is folded by the tap gap (a phone setting).
// A double tap always counts.
// A long press counts once, when it is reported: a second report within a second is the same
// press. A firmware may also send a click for the press or for the lift, so a tap is dropped while
// a press is open (reported and not yet let go, for 1.5 s at most) and for 400 ms after its
// release: the press that opened the Menu never opens the Menu's first item too. And "tap, then
// long press" belongs to the system (its own menu): a press within 1.5 s of any tap, counted or
// not, is left to it. The release itself never counts.
// ponytail: fixed values; add a phone setting only if the owner's glasses need another.
export const SWIPE_GAP_MS = 300;
export const TAP_AFTER_SWIPE_MS = 400;
export const HOLD_GAP_MS = 1000;
export const HOLD_AFTER_TAP_MS = 1500;
export const HOLD_OPEN_MS = 1500;
export const TAP_AFTER_RELEASE_MS = 400;

/**
 * @returns {{ swipeAt: number, tapAt: number, tapSeenAt: number, holdAt: number, releaseAt: number }}
 *   when the last swipe, tap and long press were accepted, when a tap was last seen (accepted or
 *   not) and when a long press was last let go
 */
export const startGate = () => ({ swipeAt: -Infinity, tapAt: -Infinity, tapSeenAt: -Infinity, holdAt: -Infinity, releaseAt: -Infinity });

const drop = (state) => ({ pass: false, state });

/**
 * @param {object} state  from startGate or an earlier call
 * @param {{ type: string }} input  as events.js reads it
 * @param {number} now     epoch ms
 * @param {number} tapGap  the tap gap setting, in ms
 * @returns {{ pass: boolean, state: object }} a dropped swipe or press leaves the times as they
 *   were; a dropped tap is still noted as seen, and a release is noted and never passes
 */
export function gate(state, input, now, tapGap) {
  if (input.type === 'up' || input.type === 'down') {
    return now - state.swipeAt < SWIPE_GAP_MS ? drop(state) : { pass: true, state: { ...state, swipeAt: now } };
  }
  if (input.type === 'tap') {
    const seen = { ...state, tapSeenAt: now };
    const held = state.releaseAt < state.holdAt && now - state.holdAt < HOLD_OPEN_MS;
    if (held || now - state.releaseAt < TAP_AFTER_RELEASE_MS) return drop(seen);
    if (now - state.swipeAt < TAP_AFTER_SWIPE_MS || now - state.tapAt < tapGap) return drop(seen);
    return { pass: true, state: { ...seen, tapAt: now } };
  }
  if (input.type === 'hold') {
    if (now - state.holdAt < HOLD_GAP_MS || now - state.tapSeenAt < HOLD_AFTER_TAP_MS) return drop(state);
    return { pass: true, state: { ...state, holdAt: now } };
  }
  if (input.type === 'release') return drop({ ...state, releaseAt: now });
  return { pass: true, state };
}
