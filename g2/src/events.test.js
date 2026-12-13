import { describe, it, expect } from 'vitest';
import { readEvent } from './events.js';
import { TAP, DOUBLE_TAP, SWIPE_DOWN, SWIPE_UP, listTap } from './test-kit.js';

describe('readEvent', () => {
  it('reads a tap that arrives with no type, and a double tap', () => {
    expect(readEvent(TAP)).toEqual({ type: 'tap', source: 'sys', index: 0 });
    expect(readEvent(DOUBLE_TAP)).toEqual({ type: 'double', source: 'sys', index: 0 });
    expect(readEvent({ textEvent: { containerID: 4, containerName: 'rail' } })).toMatchObject({ type: 'tap', source: 'text' });
  });

  it('reads the item of a list tap, item 0 arriving with no index', () => {
    expect(readEvent(listTap(0))).toEqual({ type: 'tap', source: 'list', index: 0 });
    expect(readEvent(listTap(3))).toEqual({ type: 'tap', source: 'list', index: 3 });
    expect(readEvent({ listEvent: { currentSelectItemIndex: -2 } }).index).toBe(0);
  });

  it('reads swipes and the return to the foreground', () => {
    expect(readEvent(SWIPE_DOWN).type).toBe('down');
    expect(readEvent(SWIPE_UP).type).toBe('up');
    expect(readEvent({ sysEvent: { eventType: 4 } }).type).toBe('enter');
  });

  it('reads an exit, asked for or not, as the page being closed', () => {
    expect(readEvent({ sysEvent: { eventType: 7, systemExitReasonCode: 1 } })).toMatchObject({ type: 'closed' });
    expect(readEvent({ sysEvent: { eventType: 6 } })).toMatchObject({ type: 'closed' });
  });

  it('ignores everything else', () => {
    for (const event of [null, 'tap', {}, { jsonData: {} }, { audioEvent: {} }, { sysEvent: { eventType: 5 } }, { textEvent: { eventType: 7 } },
      { sysEvent: { eventType: 8, imuData: {} } }, { sysEvent: { eventType: 9 } }, { textEvent: { eventType: 4 } }]) {
      expect(readEvent(event)).toBe(null);
    }
  });
});
