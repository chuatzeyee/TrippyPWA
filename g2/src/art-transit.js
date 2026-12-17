// The pictures of the transit pages, as drawing ops (see art.js for the ops): the large total of
// the Journey page, the marks and boxed line codes beside its rows, the verb of a Step page with
// its badge, and the strip of the whole journey. Pure; canvas.js paints them. White on black.
// Words are drawn in the display face once it has loaded and in the bold narrow face until then
// (art-hero.js says why the font is named in the ops). What stands beside a word is placed by the
// width of that word, which is worked out here from the advances of the bundled face: the painter
// is not asked. A word in the narrow face is narrower, so nothing overlaps there either.
import { iconOps } from './art-icons.js';
import { BLANK } from './art-hero.js';

const BRIGHT = 255;
const MID = 175;
const LOW = 90;
const BLACK = 0;

// The advances of the bundled face (src/fonts/TrippyDisplay-Regular.woff2) in thousandths of an
// em, measured from the file: the digits, then A to Z, then a to z.
const ADVANCE_KEYS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const ADVANCES = Object.freeze([645, 368, 526, 535, 593, 563, 557, 496, 551, 557, 670, 606, 736, 703, 551, 531, 789, 698, 245, 530, 626, 509, 866, 708, 824, 576, 824, 586, 550, 538, 653, 631, 944, 636, 595, 572,
  535, 602, 542, 602, 563, 379, 597, 561, 226, 226, 505, 211, 875, 561, 596, 602, 602, 375, 472, 365, 561, 514, 777, 486, 513, 482]);
// A space, a sign, and a letter the face has not (drawn by another face, taken as a wide one).
const OTHER = Object.freeze({ ' ': 225, ':': 238, '.': 238, '/': 360, '-': 335 });
const UNKNOWN = 1000;
const IN_FACE = /^[\x20-\x7e]*$/;

/** How wide the display face draws some words at a size, in pixels (rounded up). */
export function faceWidth(words, size) {
  const sum = [...String(words)].reduce((total, char) => total + (ADVANCES[ADVANCE_KEYS.indexOf(char)] ?? OTHER[char] ?? UNKNOWN), 0);
  return Math.ceil((sum * size) / 1000);
}

const words = (text, x, y, size, face, more = {}) => ({ op: 'text', ...(face === true && IN_FACE.test(text) ? { font: 'display' } : { font: 'narrow', bold: true }), text, x, y, size, anchor: 'ls', fill: BRIGHT, ...more });

// A walker, 20 by 20, as a pixel grid (a lit cell is #): no shape of the ops draws limbs this small.
const WALKER = Object.freeze([
  '---------##---------', '--------####--------', '--------####--------', '---------##---------', '--------###---------',
  '-------#####--------', '------######--------', '-----###-###--------', '----###--####-------', '----##---##-###-----',
  '---------##--###----', '---------###--------', '--------#####-------', '--------##-##-------', '-------###-###------',
  '-------##---##------', '------###---###-----', '------##-----##-----', '-----###-----###----', '-----##-------##----']);
const bus = (x, y, f) => [
  { op: 'rect', x: x + 1, y: y + 2, w: 18, h: 13, radius: 3, outline: f, width: 2 }, { op: 'rect', x: x + 4, y: y + 5, w: 12, h: 4, fill: f },
  { op: 'ellipse', x: x + 3, y: y + 13, w: 5, h: 5, fill: f }, { op: 'ellipse', x: x + 12, y: y + 13, w: 5, h: 5, fill: f },
];
// A change: one way out and one way back, each a bar with a head.
const change = (x, y, f) => [
  { op: 'rect', x: x + 1, y: y + 5, w: 13, h: 2, fill: f }, { op: 'poly', xy: [x + 13, y + 1, x + 19, y + 6, x + 13, y + 11], fill: f },
  { op: 'rect', x: x + 6, y: y + 13, w: 13, h: 2, fill: f }, { op: 'poly', xy: [x + 7, y + 9, x + 1, y + 14, x + 7, y + 19], fill: f },
];
// A wait: the face of a clock at ten past twelve.
const wait = (x, y, f) => [
  { op: 'ellipse', x: x + 2, y: y + 2, w: 16, h: 16, outline: f, width: 2 },
  { op: 'rect', x: x + 9, y: y + 5, w: 2, h: 6, fill: f }, { op: 'rect', x: x + 9, y: y + 9, w: 5, h: 2, fill: f },
];

/**
 * The mark of a row of the Journey page, 20 by 20 at x, y: a walker, a bus, a change, a clock for
 * a wait, and the train of the rail (art-icons.js) for every ride that is no bus.
 * @param {'walk'|'change'|'wait'|'ride'} kind
 * @param {string} mode  of a ride, as the journey names it
 */
export function transitMark(kind, mode, x, y, fill = BRIGHT) {
  if (kind === 'walk') return [{ op: 'bits', x, y, rows: WALKER, fill }];
  if (kind === 'change') return change(x, y, fill);
  if (kind === 'wait') return wait(x, y, fill);
  return mode === 'bus' ? bus(x, y, fill) : iconOps('ride', x, y, fill);
}

/**
 * A line code in a box, as the signs of a network show it: an outline with the code in it.
 * @param {string} code  six characters at most (hud-transit.js)
 * @param {number} x     the left edge
 * @param {number} base  the baseline of the code
 * @returns {{ w: number, ops: object[] }}
 */
export function tileOps(code, x, base, size, face) {
  const pad = Math.round(size * 0.3);
  const w = faceWidth(code, size) + 2 * pad;
  const h = Math.round(size * 1.3);
  return { w, ops: [
    { op: 'rect', x, y: base - Math.round(size * 0.98), w, h, outline: BRIGHT, width: 2, radius: Math.round(size / 5) },
    words(code, x + Math.round(w / 2), base, size, face, { anchor: 'ms', fit: w - 8 }),
  ] };
}

// The total reaches two rows into the line of the rule, over its blank top, as the hero of a Stop
// page does (art-hero.js): the tail of a letter of its unit has room there.
/** The frames of the pictures, on the page. */
export const TRANSIT_ART = Object.freeze({
  total: { x: 2, y: 37, w: 234, h: 84 }, legs: { x: 2, y: 146, w: 134, h: 108, pitch: 27 },
  verb: { x: 2, y: 34, w: 270, h: 84 }, strip: { x: 280, y: 70, w: 288, h: 48 },
});

/** The total of the Journey page: the figure large on the line of the header word, its unit small after it. */
export function totalOps({ total, unit, face = false }) {
  const [x, base, room] = [28, 76, TRANSIT_ART.total.w - 30];
  const size = [84, 64, 48].find((entry) => faceWidth(total, entry) + 8 + faceWidth(unit, 30) <= room) ?? 48;
  const figure = Math.min(faceWidth(total, size), room - 8 - faceWidth(unit, 30));
  return [words(total, x, base, size, face, { fit: figure }), words(unit, x + figure + 8, base, 30, face)];
}

/**
 * Words within a width, by whole words: the last ones give way, and a single word too wide is left
 * to the painter, which draws it smaller (`fit`).
 */
export function wholeWords(text, size, room) {
  const all = String(text).split(' ').filter(Boolean);
  const count = all.findIndex((unused, i) => faceWidth(all.slice(0, i + 1).join(' '), size) > room);
  return (count < 0 ? all : all.slice(0, Math.max(1, count))).join(' ');
}

// What stands after the mark of a ride: its line code in a box, or, with no code, the name of its
// line in plain words (no box: a box says "this is the sign on the vehicle").
function lineOps(row, base, face) {
  const { w } = TRANSIT_ART.legs;
  if (row.line) return tileOps(row.line, 30, base, [17, 14].find((size) => 30 + faceWidth(row.line, size) + 2 * Math.round(size * 0.3) <= w) ?? 14, face).ops;
  return row.name ? [words(wholeWords(row.name, 13, w - 32), 30, base, 13, face, { fit: w - 32 })] : [];
}

/**
 * The marks of the rows of a Journey page: the mark of each row and, for a ride, its line code in
 * a box after it, or the name of a line that has no code.
 * @param {Array<{ kind: string, mode: string, line: string, name?: string }>} rows  the rows of the page shown, four at most
 */
export function legsOps(rows, face = false) {
  const { pitch } = TRANSIT_ART.legs;
  const ops = rows.flatMap((row, i) => [...transitMark(row.kind, row.mode, 2, i * pitch + 3), ...(row.kind === 'ride' ? lineOps(row, i * pitch + 20, face) : [])]);
  return ops.length ? ops : [BLANK];
}

/**
 * The top left of a Step page: the verb, and beside it its badge: a line code in a box with the
 * vehicle small over it, or plain words (a distance, a vehicle), which for a line with a name and
 * no code are that name by whole words, with the vehicle small over it.
 * @param {{ verb: string, badge: { label: string, code: string, words: string }, face?: boolean }} given
 */
export function verbOps({ verb, badge, face = false }) {
  const [x, base, gap, room] = [28, 53, 16, TRANSIT_ART.verb.w - 30];
  const whole = faceWidth(verb, 38);
  if (!badge.code) {
    const [at, left] = [x + whole + gap, Math.max(40, room - whole - gap)];
    // Under a vehicle word stands a name, in a smaller size so that two words of it have room.
    const size = badge.label ? 18 : 28;
    const beside = badge.words ? [words(badge.label ? wholeWords(badge.words, size, left) : badge.words, at, base, size, face, { fit: left })] : [];
    const over = badge.label && badge.words ? [words(badge.label, at, 17, 18, face, { fill: MID, fit: left })] : [];
    return [words(verb, x, base, 38, face, { fit: whole }), ...over, ...beside];
  }
  // The box steps down a size when the verb and the code together are wider than the picture;
  // past the smallest the verb gives way (the painter fits it to the room left).
  const tileWidth = (size) => faceWidth(badge.code, size) + 2 * Math.round(size * 0.3);
  const size = [28, 22, 17].find((entry) => whole + gap + tileWidth(entry) <= room) ?? 17;
  const verbRoom = Math.min(whole, room - gap - tileWidth(size));
  const at = x + verbRoom + gap;
  return [
    words(verb, x, base, 38, face, { fit: verbRoom }),
    ...(badge.label ? [words(badge.label, at, 17, 18, face, { fill: MID, fit: x + room - at })] : []),
    ...tileOps(badge.code, at, base - 2, size, face).ops,
  ];
}

const STRIP = Object.freeze({ x0: 8, x1: 280, min: 28, y: 16 });

/**
 * The strip of a Step page: every step a piece of one line, as long as its minutes (never shorter
 * than 28 px), a ride a bar and a walk dots; the step in hand heavy under a mark; under the ends
 * of the line when the journey leaves and when it arrives.
 * @param {{ pieces: Array<{ kind: string, minutes: number, here: boolean }>, leave: string, arrive: string }} strip  from stepView
 */
export function stripOps(strip, face = false) {
  const { x0, x1, min, y } = STRIP;
  const total = Math.max(1, strip.pieces.reduce((sum, piece) => sum + piece.minutes, 0));
  const spare = x1 - x0 - min * strip.pieces.length;
  const ends = strip.pieces.reduce((list, piece, i) => [...list, i === strip.pieces.length - 1 ? x1 : list.at(-1) + Math.round(min + spare * (piece.minutes / total))], [x0]);
  const pieces = strip.pieces.flatMap((piece, i) => {
    const [from, to] = [ends[i], ends[i + 1]];
    const fill = piece.here ? BRIGHT : LOW;
    const dots = Array.from({ length: Math.max(0, Math.floor((to - 5 - from - 8) / 8) + 1) }, (unused, n) => from + 8 + n * 8);
    const line = piece.kind === 'ride' ? [{ op: 'rect', x: from, y: y - (piece.here ? 5 : 1), w: to - from, h: piece.here ? 10 : 3, fill }]
      : dots.map((dot) => ({ op: 'rect', x: dot - (piece.here ? 2 : 1), y: y - (piece.here ? 2 : 1), w: piece.here ? 5 : 2, h: piece.here ? 5 : 2, fill }));
    const middle = Math.round((from + to) / 2);
    return [...line, ...(piece.here ? [{ op: 'poly', xy: [middle - 6, 0, middle + 6, 0, middle, 8], fill: BRIGHT }] : [])];
  });
  const nodes = ends.flatMap((at, i) => {
    const lit = strip.pieces[i]?.here || strip.pieces[i - 1]?.here ? BRIGHT : LOW;
    if (i === ends.length - 1) return [{ op: 'rect', x: at - 5, y: y - 5, w: 10, h: 10, fill: lit }];
    return [{ op: 'ellipse', x: at - 5, y: y - 5, w: 10, h: 10, fill: BLACK }, { op: 'ellipse', x: at - 4, y: y - 4, w: 8, h: 8, outline: lit, width: 2 }];
  });
  return [...pieces, ...nodes, words(strip.leave, 2, 44, 17, face, { fill: MID }), words(strip.arrive, TRANSIT_ART.strip.w - 2, 44, 17, face, { anchor: 'rs', fill: MID })];
}
