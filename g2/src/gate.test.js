import { describe, it, expect } from 'vitest';
import { SWIPE_GAP_MS, TAP_AFTER_SWIPE_MS, startGate, gate } from './gate.js';

const TAP = { type: 'tap' };
const DOWN = { type: 'down' };
const UP = { type: 'up' };
const DOUBLE = { type: 'double' };
const TAP_GAP = 250;
// Inputs in a row, each as [input, at]; returns which passed and the last state.
const run = (inputs, state = startGate()) => inputs.reduce((sofar, [input, at]) => {
  const step = gate(sofar.state, input, at, TAP_GAP);
  return { state: step.state, passed: [...sofar.passed, step.pass] };
}, { state, passed: [] });

describe('the gate', () => {
  it('has fixed values', () => {
    expect([SWIPE_GAP_MS, TAP_AFTER_SWIPE_MS]).toEqual([300, 400]);
  });

  it('a first swipe and a first tap pass', () => {
    expect(run([[DOWN, 0]]).passed).toEqual([true]);
    expect(run([[TAP, 0]]).passed).toEqual([true]);
  });

  it('a second swipe 299 ms after an accepted one is dropped, at 300 ms it is accepted, up or down alike', () => {
    expect(run([[DOWN, 1000], [DOWN, 1299]]).passed).toEqual([true, false]);
    expect(run([[DOWN, 1000], [UP, 1299]]).passed).toEqual([true, false]);
    expect(run([[DOWN, 1000], [DOWN, 1300]]).passed).toEqual([true, true]);
    expect(run([[UP, 1000], [DOWN, 1300]]).passed).toEqual([true, true]);
  });

  it('a dropped swipe does not restart the window', () => {
    expect(run([[DOWN, 1000], [DOWN, 1200], [DOWN, 1300]]).passed).toEqual([true, false, true]);
  });

  it('four flicks made one after another, 450 ms apart, all count', () => {
    expect(run([[DOWN, 0], [DOWN, 450], [DOWN, 900], [DOWN, 1350]]).passed).toEqual([true, true, true, true]);
  });

  it('a tap 399 ms after an accepted swipe is dropped, at 400 ms it passes on to the tap gap', () => {
    expect(run([[DOWN, 1000], [TAP, 1399]]).passed).toEqual([true, false]);
    expect(run([[DOWN, 1000], [TAP, 1400]]).passed).toEqual([true, true]);
    // A tap that the swipe guard dropped does not start a tap gap of its own.
    expect(run([[DOWN, 1000], [TAP, 1399], [TAP, 1400]]).passed).toEqual([true, false, true]);
    // After a dropped swipe the guard still counts from the accepted one.
    expect(run([[DOWN, 1000], [DOWN, 1200], [TAP, 1450]]).passed).toEqual([true, false, true]);
  });

  it('a second tap inside the tap gap is dropped, one after it passes', () => {
    expect(run([[TAP, 1000], [TAP, 1249], [TAP, 1250]]).passed).toEqual([true, false, true]);
    // A dropped tap does not restart the gap.
    expect(run([[TAP, 1000], [TAP, 1249], [TAP, 1260]]).passed).toEqual([true, false, true]);
    expect(gate(startGate(), TAP, 0, 400).pass).toBe(true);
  });

  it('a double tap is never gated, and changes nothing', () => {
    const state = run([[DOWN, 1000], [TAP, 1500]]).state;
    expect(gate(state, DOUBLE, 1501, TAP_GAP)).toEqual({ pass: true, state });
    expect(run([[DOWN, 1000], [DOUBLE, 1001], [DOUBLE, 1002]]).passed).toEqual([true, true, true]);
  });

  it('never changes the state it was given', () => {
    const state = Object.freeze(startGate());
    expect(gate(state, DOWN, 5, TAP_GAP).state).not.toBe(state);
    expect(state).toEqual(startGate());
  });
});
