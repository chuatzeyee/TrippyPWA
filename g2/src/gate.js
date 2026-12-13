// Which glasses inputs count. Pure: a state, an input and the time in; pass or drop out.
// A swipe on the temple strip can arrive twice, or with a tap behind it. So a second swipe this
// soon after an accepted one is the same swipe, and a tap this soon after an accepted swipe is its
// tail. The swipe window covers a repeated report only: flicks made one after another, 400 to
// 500 ms apart, must all count. A tap reported twice is folded by the tap gap (a phone setting).
// A double tap always counts.
// ponytail: fixed values; add a phone setting only if the owner's glasses need another.
export const SWIPE_GAP_MS = 300;
export const TAP_AFTER_SWIPE_MS = 400;

/** @returns {{ swipeAt: number, tapAt: number }} when the last swipe and the last tap were accepted */
export const startGate = () => ({ swipeAt: -Infinity, tapAt: -Infinity });

/**
 * @param {{ swipeAt: number, tapAt: number }} state  from startGate or an earlier call
 * @param {{ type: string }} input  as events.js reads it
 * @param {number} now     epoch ms
 * @param {number} tapGap  the tap gap setting, in ms
 * @returns {{ pass: boolean, state: object }} a dropped input leaves the times as they were
 */
export function gate(state, input, now, tapGap) {
  if (input.type === 'up' || input.type === 'down') {
    return now - state.swipeAt < SWIPE_GAP_MS ? { pass: false, state } : { pass: true, state: { ...state, swipeAt: now } };
  }
  if (input.type === 'tap') {
    if (now - state.swipeAt < TAP_AFTER_SWIPE_MS || now - state.tapAt < tapGap) return { pass: false, state };
    return { pass: true, state: { ...state, tapAt: now } };
  }
  return { pass: true, state };
}
