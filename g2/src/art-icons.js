// The six category marks of the rail, 20 by 20 pixels, as drawing ops (see art.js for the ops).
// `x`, `y` is the top left corner and `f` the grey of the mark.
const train = (x, y, f) => [
  { op: 'rect', x: x + 3, y: y + 1, w: 14, h: 14, radius: 3, outline: f, width: 2 },
  { op: 'rect', x: x + 6, y: y + 4, w: 8, h: 4, fill: f },
  { op: 'rect', x: x + 6, y: y + 10, w: 2, h: 2, fill: f },
  { op: 'rect', x: x + 12, y: y + 10, w: 2, h: 2, fill: f },
  { op: 'line', xy: [x + 6, y + 15, x + 3, y + 19], fill: f, width: 2 },
  { op: 'line', xy: [x + 13, y + 15, x + 16, y + 19], fill: f, width: 2 },
];

const stay = (x, y, f) => [
  { op: 'rect', x: x + 1, y: y + 3, w: 2, h: 15, fill: f },
  { op: 'rect', x: x + 1, y: y + 11, w: 18, h: 3, fill: f },
  { op: 'rect', x: x + 17, y: y + 11, w: 2, h: 7, fill: f },
  { op: 'rect', x: x + 5, y: y + 6, w: 6, h: 4, radius: 1, fill: f },
];

const luggage = (x, y, f) => [
  { op: 'rect', x: x + 3, y: y + 6, w: 14, h: 12, radius: 2, outline: f, width: 2 },
  { op: 'rect', x: x + 7, y: y + 2, w: 6, h: 6, radius: 1, outline: f, width: 2 },
  { op: 'rect', x: x + 9, y: y + 9, w: 2, h: 6, fill: f },
];

const food = (x, y, f) => [
  { op: 'poly', xy: [x + 1, y + 9, x + 18, y + 9, x + 14, y + 17, x + 5, y + 17], fill: f },
  { op: 'line', xy: [x + 6, y + 7, x + 14, y + 1], fill: f, width: 2 },
  { op: 'line', xy: [x + 10, y + 7, x + 18, y + 2], fill: f, width: 2 },
];

const bookby = (x, y, f) => [
  { op: 'rect', x: x + 2, y: y + 3, w: 16, h: 15, radius: 2, outline: f, width: 2 },
  { op: 'rect', x: x + 2, y: y + 3, w: 16, h: 5, fill: f },
  { op: 'rect', x: x + 6, y: y + 11, w: 3, h: 3, fill: f },
];

const place = (x, y, f) => [
  { op: 'ellipse', x: x + 5, y: y + 1, w: 10, h: 10, outline: f, width: 2 },
  { op: 'poly', xy: [x + 6, y + 9, x + 14, y + 9, x + 10, y + 18], fill: f },
];

const ICONS = Object.freeze({ ride: train, stay, luggage, food, bookby, place });

/** The ops of the mark of a row (`mark` as the model names it); an unknown mark is a place. */
export function iconOps(mark, x, y, fill) {
  return (ICONS[mark] ?? place)(x, y, fill);
}
