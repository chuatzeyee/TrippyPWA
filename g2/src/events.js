// What a glasses event means. Pure, and no SDK import: the numbers are OsEventTypeList of SDK 0.0.16.
// The firmware leaves out a zero, so a tap arrives with no eventType and item 0 with no index.
const CLICK = 0;
const SCROLL_TOP = 1;
const SCROLL_BOTTOM = 2;
const DOUBLE_CLICK = 3;
const FOREGROUND_ENTER = 4;
const ABNORMAL_EXIT = 6;
const SYSTEM_EXIT = 7;
// A long press and its release (SDK 0.0.14 on, Even app 2.2.9 on): always system events,
// whichever container takes the input.
const LONG_PRESS = 9;
const LONG_PRESS_RELEASE = 10;

const GESTURES = new Map([[CLICK, 'tap'], [SCROLL_TOP, 'up'], [SCROLL_BOTTOM, 'down'], [DOUBLE_CLICK, 'double']]);
const isObject = (value) => Boolean(value) && typeof value === 'object';

/**
 * @param {unknown} event  an EvenHubEvent
 * @returns {{ type: 'tap'|'double'|'up'|'down'|'hold'|'release'|'enter'|'closed', source: 'list'|'text'|'sys', index: number } | null}
 *   'closed' when the system has taken the page of the plugin away (an exit, asked for or not);
 *   'hold' when a long press is reported and 'release' when it is let go;
 *   null for everything the plugin does not act on (motion, audio)
 */
export function readEvent(event) {
  if (!isObject(event)) return null;
  const source = isObject(event.listEvent) ? 'list' : isObject(event.textEvent) ? 'text' : isObject(event.sysEvent) ? 'sys' : null;
  if (!source) return null;
  const envelope = event[`${source}Event`];
  const code = envelope.eventType ?? CLICK;
  if (source === 'sys' && code === FOREGROUND_ENTER) return { type: 'enter', source, index: 0 };
  if (source === 'sys' && (code === ABNORMAL_EXIT || code === SYSTEM_EXIT)) return { type: 'closed', source, index: 0 };
  if (source === 'sys' && (code === LONG_PRESS || code === LONG_PRESS_RELEASE)) return { type: code === LONG_PRESS ? 'hold' : 'release', source, index: 0 };
  const type = GESTURES.get(code);
  if (!type) return null;
  const index = Number(envelope.currentSelectItemIndex ?? 0);
  return { type, source, index: Number.isInteger(index) && index >= 0 ? index : 0 };
}
