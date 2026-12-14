// The marks of the plugin, 20 by 20 pixels, as drawing ops (see art.js for the ops): the six
// category marks of the rail, then the marks of the menu card (art-card.js), which also uses the
// calendar and the pin. `x`, `y` is the top left corner and `f` the grey of the mark.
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

// The trip: a suitcase with a band, the picture the Dashboard card has for it (wider than the
// luggage mark of the rail, which stands for a bag sent ahead).
const trip = (x, y, f) => [
  { op: 'rect', x: x + 1, y: y + 6, w: 18, h: 12, radius: 2, outline: f, width: 2 },
  { op: 'rect', x: x + 6, y: y + 2, w: 8, h: 6, radius: 1, outline: f, width: 2 },
  { op: 'rect', x: x + 1, y: y + 11, w: 18, h: 2, fill: f },
];

// The typical temperatures: a thermometer, its bulb full, with two marks of the scale. 17 px
// high, as the other marks of the card, so it does not stand above its line.
const typical = (x, y, f) => [
  { op: 'rect', x: x + 6, y: y + 2, w: 6, h: 11, radius: 3, outline: f, width: 2 },
  { op: 'ellipse', x: x + 4, y: y + 9, w: 10, h: 10, fill: f },
  { op: 'rect', x: x + 8, y: y + 7, w: 2, h: 5, fill: f },
  { op: 'rect', x: x + 14, y: y + 4, w: 4, h: 2, fill: f },
  { op: 'rect', x: x + 14, y: y + 8, w: 4, h: 2, fill: f },
];

// The stops still ahead: a piece of the rail of Home, two open rings on its line (a stop to come
// is an open ring there) with the bar of a row beside each. Not a plain list: the page is a menu.
const ahead = (x, y, f) => [
  { op: 'rect', x: x + 4, y: y + 3, w: 2, h: 14, fill: f },
  ...[2, 11].flatMap((dy) => [
    { op: 'ellipse', x: x + 1, y: y + dy, w: 8, h: 8, fill: 0, outline: f, width: 2 },
    { op: 'rect', x: x + 12, y: y + dy + 3, w: 7, h: 2, fill: f },
  ]),
];

// A fact with no mark of its own: a plain dot.
const fact = (x, y, f) => [{ op: 'ellipse', x: x + 6, y: y + 6, w: 8, h: 8, fill: f }];

const ICONS = Object.freeze({ ride: train, stay, luggage, food, bookby, place, trip, typical, ahead, fact });

/** The ops of the mark of a row (`mark` as the model names it); an unknown mark is a place. */
export function iconOps(mark, x, y, fill) {
  return (ICONS[mark] ?? place)(x, y, fill);
}
