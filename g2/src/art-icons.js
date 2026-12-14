// The marks of the plugin, 20 by 20 pixels, as drawing ops (see art.js for the ops): the six
// category marks of the rail, then the marks of the menu card (art-card.js), which also uses the
// calendar and the pin, then the marks of the facts of a Stop page. `x`, `y` is the top left corner and `f` the grey of the mark.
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

// The marks of the facts of a Stop page (stop-rows.js says which fact has which), where the page
// had the words Time, Booking, Notes, Tips, Getting there, Fare, Nights and From.
// How long: a clock face at ten past nine.
const clock = (x, y, f) => [
  { op: 'ellipse', x: x + 1, y: y + 1, w: 18, h: 18, outline: f, width: 2 },
  { op: 'rect', x: x + 9, y: y + 5, w: 2, h: 6, fill: f },
  { op: 'rect', x: x + 9, y: y + 9, w: 5, h: 2, fill: f },
];

// A booking, its state, the seats and the reference: a ticket stub with notched ends and a tear line.
const TICKET_ROWS = Object.freeze([
  '-##################-', '####################', '##----------------##', '##----------##----##', '-##---------##---##-', '-##--------------##-',
  '-##--------------##-', '-##---------##---##-', '##----------##----##', '##----------------##', '####################', '-##################-',
]);
const ticket = (x, y, f) => [{ op: 'bits', x, y: y + 4, rows: TICKET_ROWS, fill: f }];

// Notes: three lines of writing, the last one short.
const note = (x, y, f) => [
  { op: 'rect', x: x + 2, y: y + 4, w: 16, h: 2, fill: f },
  { op: 'rect', x: x + 2, y: y + 9, w: 16, h: 2, fill: f },
  { op: 'rect', x: x + 2, y: y + 14, w: 10, h: 2, fill: f },
];

// A tip: a light bulb.
const tip = (x, y, f) => [
  { op: 'ellipse', x: x + 4, y: y + 1, w: 12, h: 12, outline: f, width: 2 },
  { op: 'rect', x: x + 7, y: y + 12, w: 6, h: 3, fill: f },
  { op: 'rect', x: x + 8, y: y + 17, w: 4, h: 2, fill: f },
];

// Getting there: up, then a turn to the right.
const way = (x, y, f) => [
  { op: 'rect', x: x + 4, y: y + 7, w: 2, h: 11, fill: f },
  { op: 'rect', x: x + 4, y: y + 7, w: 10, h: 2, fill: f },
  { op: 'poly', xy: [x + 13, y + 3, x + 18, y + 8, x + 13, y + 13], fill: f },
];

// A fare or a cost: a banknote.
const money = (x, y, f) => [
  { op: 'rect', x: x + 1, y: y + 5, w: 18, h: 11, radius: 1, outline: f, width: 2 },
  { op: 'ellipse', x: x + 7, y: y + 8, w: 6, h: 6, fill: f },
];

// Nights: a crescent, a disc with a bite cut out of it (the bite ends at the edge of the box).
const night = (x, y, f) => [
  { op: 'ellipse', x: x + 2, y: y + 2, w: 16, h: 16, fill: f },
  { op: 'ellipse', x: x + 7, y, w: 13, h: 14, fill: 0 },
];

// Where something leaves from: an open ring, the size a stop has on the rail of Home (the pin
// stands for where it goes). Smaller, it read as the bullet of a list.
const from = (x, y, f) => [{ op: 'ellipse', x: x + 3, y: y + 3, w: 13, h: 13, fill: 0, outline: f, width: 2 }];

const ICONS = Object.freeze({ ride: train, stay, luggage, food, bookby, place, trip, typical, ahead, fact, clock, ticket, note, tip, way, money, night, from });

/** Every mark there is, by name. */
export const ICON_MARKS = Object.freeze(Object.keys(ICONS));

/** The ops of the mark of a row (`mark` as the model names it); an unknown mark is a place. */
export function iconOps(mark, x, y, fill) {
  return (ICONS[mark] ?? place)(x, y, fill);
}
