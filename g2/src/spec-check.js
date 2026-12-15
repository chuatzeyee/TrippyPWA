// The limits of the display, checked on a page spec: one helper every screen test runs on every
// spec it makes. A test file's helper only (nothing of the plugin imports it).
import { byteLength, HUD_LIMITS } from '../../js/lib/hud-text.js';
import { ICON } from './words.js';

const BANNED = [0x2014, 0x2013, 0x00b7, 0x2022, 0x2192, 0x2026, 0x2027, 0x2219, 0x25cf, 0x25e6, 0x2023, 0x2043];
// The icons of the chrome (words.js) are font glyphs, the black circle of the tap hint among them
// (the owner's own idea): allowed in the boxes of the chrome, nowhere else.
const CHROME = new Set(Object.values(ICON).join(''));
const CHROME_BOXES = new Set(['foot', 'focus', 'clock', 'cursor']);
const badChar = (char, chrome) => !(chrome && CHROME.has(char)) && (BANNED.includes(char.codePointAt(0)) || /\p{Extended_Pictographic}/u.test(char));
const badGlyph = (words, chrome = false) => [...words].some((char) => badChar(char, chrome)) || words.includes('.'.repeat(3));
const between = (value, low, high) => value === undefined || (Number.isInteger(value) && value >= low && value <= high);
const inCanvas = (box) => box.x >= 0 && box.y >= 0 && box.x + box.w <= HUD_LIMITS.width && box.y + box.h <= HUD_LIMITS.height;

function textProblems(box, measure, chrome = false) {
  const inner = box.w - 2 * ((box.pad ?? 0) + (box.border ?? 0));
  const lines = box.content.split('\n');
  return [
    byteLength(box.content) > HUD_LIMITS.textBytes && 'text over 999 bytes',
    box.content === '' && 'empty text',
    lines.some((line) => line === '') && 'empty line',
    lines.some((line) => measure.width(line) > inner) && 'line wider than its box',
    lines.length * HUD_LIMITS.lineHeight > box.h + 4 && 'more lines than the box holds',
    badGlyph(box.content, chrome || CHROME_BOXES.has(box.name)) && 'banned glyph',
    !between(box.color, 0, 4) && 'colour out of range',
    box.border > 0 && box.content.trim() && box.h < 40 && 'bordered text under 40 px',
  ];
}

function listProblems(box, measure) {
  return [
    (box.items.length < 1 || box.items.length > HUD_LIMITS.listItems) && 'list size',
    box.items.some((entry) => byteLength(entry) > HUD_LIMITS.listItemBytes) && 'item over 63 bytes',
    box.items.some((entry) => measure.width(entry) > 520) && 'item over 520 px',
    box.items.some((entry) => !entry || badGlyph(entry)) && 'bad item',
  ];
}

/**
 * @param {object} spec     a page spec
 * @param {object} measure  the font metrics the spec was laid out with
 * @param {{ chrome?: string[] }} [given]  more boxes that may hold the icons of the chrome (the Display test)
 * @returns {string[]} what breaks a limit of the display; empty when the page is sound
 */
export function specProblems(spec, measure, { chrome = [] } = {}) {
  const boxes = spec.containers;
  const images = spec.images ?? [];
  const ids = [...boxes, ...images].map((box) => box.id);
  const lists = boxes.filter((box) => box.kind === 'list');
  return [
    boxes.length > 8 && 'more than 8 text or list containers',
    images.length > 4 && 'more than 4 images',
    boxes.filter((box) => box.capture).length !== 1 && 'not exactly one capture',
    new Set(ids).size !== ids.length && 'an id used twice',
    [...boxes, ...images].some((box) => !box.name || box.name.length > HUD_LIMITS.nameChars) && 'a name over 16 characters',
    [...boxes, ...images].some((box) => !inCanvas(box)) && 'outside the canvas',
    boxes.some((box) => box.zOrderIndex !== undefined) && 'zOrderIndex set',
    boxes.some((box) => !between(box.border, 0, 5) || !between(box.borderColor, 0, 15) || !between(box.radius, 0, 10) || !between(box.pad, 0, 32)) && 'border out of range',
    images.some((box) => box.w < 20 || box.w > 288 || box.h < 20 || box.h > 144) && 'image size',
    images.some((box) => !Array.isArray(box.ops) || !box.ops.length) && 'image with nothing to draw',
    lists.length > 0 && spec.picks.length !== lists[0].items.length && 'picks do not match the list',
    ...boxes.flatMap((box) => (box.kind === 'text' ? textProblems(box, measure, chrome.includes(box.name)) : listProblems(box, measure))),
  ].filter(Boolean);
}
