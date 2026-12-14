// The two pictures of the route page, as drawing ops (see art.js for the ops): the arrow of the
// coming manoeuvre and the map outline. Pure; canvas.js paints them. White on black.
// The arrow is the turn to make at the coming manoeuvre, seen along the route: the stem comes from
// below (the way walked) and the head shows the way on. It never turns with the wearer's head.
// The map is drawn by the plugin from the line of the routing answer, which comes from
// OpenStreetMap data (the credit stands in the picture): the route, the wearer and the stop, north
// up, at one scale for both axes. It shows no streets: no answer carries them.
// ponytail: the whole route always, no zoom to the next turn. Zoom when hardware shows that a
// 5 km route leaves the next corner too small to read.
const BRIGHT = 255;
const GREY = 120;
const BLACK = 0;
// The copyright sign of the credit, by its number: written out it would trip the plugin's own glyph rule.
const COPYRIGHT = String.fromCodePoint(0xa9);
export const ARROW = Object.freeze({ w: 132, h: 132, stroke: 14 });
export const MAP = Object.freeze({ w: 288, h: 144, pad: { left: 12, right: 24, top: 12, bottom: 30 }, grid: 4 });

const EARTH_M = 6371008.8;
const RAD = Math.PI / 180;
const round = (value) => Math.round(value);
const line = (xy, fill = BRIGHT, width = ARROW.stroke) => ({ op: 'line', xy: xy.map(round), fill, width });
const disc = (x, y, r, fill = BRIGHT) => ({ op: 'ellipse', x: round(x - r), y: round(y - r), w: 2 * r, h: 2 * r, fill });

// A stem from the foot of the picture up to a pivot, then an arm `angle` degrees clockwise from
// straight up, ending in a head. The joint is rounded so no corner spikes.
function bent(angle, pivotY) {
  const [x, foot] = [ARROW.w / 2, ARROW.h - 8];
  const [dx, dy] = [Math.sin(angle * RAD), -Math.cos(angle * RAD)];
  const arm = 38;
  const tip = 62;
  const half = 21;
  const [ex, ey] = [x + arm * dx, pivotY + arm * dy];
  return [
    line([x, foot, x, pivotY]), disc(x, pivotY, ARROW.stroke / 2), line([x, pivotY, ex, ey]),
    { op: 'poly', xy: [x + tip * dx, pivotY + tip * dy, ex - half * dy, ey + half * dx, ex + half * dy, ey - half * dx].map(round), fill: BRIGHT },
  ];
}

// The same drawing turned to the other hand.
const mirrored = (ops) => ops.map((op) => (op.xy ? { ...op, xy: op.xy.map((value, i) => (i % 2 ? value : ARROW.w - value)) } : { ...op, x: ARROW.w - op.x - op.w }));

const straight = () => bent(0, 78);
const slightRight = () => bent(45, 86);
const right = () => bent(90, 70);
const sharpRight = () => bent(135, 52);

// Turn back: up, over and down again, the head pointing at the foot.
const back = () => [
  { op: 'ellipse', x: 37, y: 20, w: 58, h: 58, outline: BRIGHT, width: ARROW.stroke },
  { op: 'rect', x: 30, y: 49, w: 72, h: 34, fill: BLACK },
  line([88, 124, 88, 49]), line([44, 49, 44, 84]),
  { op: 'poly', xy: [44, 112, 23, 82, 65, 82], fill: BRIGHT },
];

// A roundabout: the ring, the way in from below and a way out with its head.
// ponytail: one drawing for every exit; the service gives no exit number on foot.
const roundabout = () => [
  { op: 'ellipse', x: 34, y: 34, w: 64, h: 64, outline: BRIGHT, width: 10 },
  line([66, 124, 66, 96], BRIGHT, 10), line([88, 44, 100, 32], BRIGHT, 10),
  { op: 'poly', xy: [118, 14, 88, 26, 106, 44], fill: BRIGHT },
];

// Arrive: the mark of a place, a pin with its eye.
const arrive = () => [
  { op: 'poly', xy: [34, 66, 98, 66, 66, 124], fill: BRIGHT }, disc(66, 48, 38), disc(66, 48, 15, BLACK),
];

// Off route: the route as a line with a gap, and the wearer beside it.
const off = () => [
  line([50, 124, 50, 86]), line([50, 46, 50, 8]),
  { op: 'ellipse', x: 76, y: 48, w: 36, h: 36, outline: BRIGHT, width: 6 }, disc(94, 66, 5),
];

const ARROWS = Object.freeze({
  start: straight, straight, other: straight, 'slight-right': slightRight, right, 'sharp-right': sharpRight,
  'slight-left': () => mirrored(slightRight()), left: () => mirrored(right()), 'sharp-left': () => mirrored(sharpRight()),
  back, roundabout, arrive, off,
});

/** The arrow of a manoeuvre, 132 by 132. `kind` is a step kind of the model, or 'off'; an unknown kind goes straight on. */
export function arrowOps(kind) {
  return (ARROWS[kind] ?? straight)();
}

// The round lengths a scale bar may have, and the widest it may be drawn.
const SCALES = Object.freeze([20, 50, 100, 200, 500, 1000, 2000, 5000]);
const BAR_MAX = 80;
const MIN_SPAN_M = 40;
/** "200 m", "1 km": the words of a scale bar. */
export const scaleWords = (metres) => (metres < 1000 ? `${metres} m` : `${metres / 1000} km`);

// The line and the fix in metres on a flat sheet (east right, north up), and the sheet fitted to
// the drawing area at one scale. A fix far outside the route does not shrink the route to a dot:
// it widens the sheet by no more than the route is long, and its mark stops at the edge.
function sheet(route, fix, size) {
  const origin = route.line[0];
  const east = EARTH_M * RAD * Math.cos(origin.lat * RAD);
  const north = EARTH_M * RAD;
  const flat = (point) => ({ x: (point.lng - origin.lng) * east, y: (point.lat - origin.lat) * north });
  const points = route.line.map(flat);
  const here = fix ? flat(fix) : null;
  const box = points.reduce((b, p) => ({ x0: Math.min(b.x0, p.x), x1: Math.max(b.x1, p.x), y0: Math.min(b.y0, p.y), y1: Math.max(b.y1, p.y) }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });
  const reach = Math.max(MIN_SPAN_M, box.x1 - box.x0, box.y1 - box.y0);
  const wide = here ? {
    x0: Math.max(Math.min(box.x0, here.x), box.x0 - reach), x1: Math.min(Math.max(box.x1, here.x), box.x1 + reach),
    y0: Math.max(Math.min(box.y0, here.y), box.y0 - reach), y1: Math.min(Math.max(box.y1, here.y), box.y1 + reach),
  } : box;
  const area = { x: MAP.pad.left, y: MAP.pad.top, w: size.w - MAP.pad.left - MAP.pad.right, h: size.h - MAP.pad.top - MAP.pad.bottom };
  const scale = Math.min(area.w / Math.max(MIN_SPAN_M, wide.x1 - wide.x0), area.h / Math.max(MIN_SPAN_M, wide.y1 - wide.y0));
  const left = area.x + (area.w - (wide.x1 - wide.x0) * scale) / 2;
  const top = area.y + (area.h - (wide.y1 - wide.y0) * scale) / 2;
  const place = (p) => ({ x: left + (p.x - wide.x0) * scale, y: top + (wide.y1 - p.y) * scale });
  return { points: points.map(place), here: here ? place(here) : null, scale };
}

// The place on the drawn line `alongM` metres from its start, and the index of the point before it.
function alongPoint(route, points, alongM) {
  const at = Math.max(0, Math.min(route.cum.findLastIndex((metres) => metres <= alongM), points.length - 2));
  const length = route.cum[at + 1] - route.cum[at];
  const t = length > 0 ? Math.min(1, Math.max(0, (alongM - route.cum[at]) / length)) : 0;
  return { at, x: points[at].x + t * (points[at + 1].x - points[at].x), y: points[at].y + t * (points[at + 1].y - points[at].y) };
}

const snap = (value, low, high) => Math.min(high, Math.max(low, Math.round(value / MAP.grid) * MAP.grid));

// Where the mark of the wearer stands: at the reading (at the place along the route without one),
// on a 4 px grid so the picture changes only when the wearer has moved enough to see, and never
// past the edge.
function markOf(route, prog, fix, size) {
  const drawn = sheet(route, fix, size);
  const walked = alongPoint(route, drawn.points, prog?.alongM ?? 0);
  const at = drawn.here ?? walked;
  return { drawn, walked, x: snap(at.x, 8, size.w - 8), y: snap(at.y, 8, size.h - 8) };
}

/** The place of the wearer's mark on the map, for the rule that says when the map is drawn again. */
export function mapMark(route, prog, fix, size = MAP) {
  const { x, y } = markOf(route, prog, fix, size);
  return { x, y };
}

/**
 * The map outline, 288 by 144, north up.
 * @param {object} route  from buildRoute (js/lib/hud-route.js)
 * @param {object|null} prog  from progress: the part walked is drawn grey
 * @param {{ lat: number, lng: number }|null} fix  the reading of the phone
 * @param {{ w: number, h: number }} [size]
 * @returns {object[]} ops; each says which `part` of the map it is
 */
export function mapOps(route, prog, fix, size = MAP) {
  const { drawn, walked, x, y } = markOf(route, prog, fix, size);
  const xy = (list) => list.flatMap((p) => [round(p.x), round(p.y)]);
  const before = [...drawn.points.slice(0, walked.at + 1), walked];
  const ahead = [walked, ...drawn.points.slice(walked.at + 1)];
  const end = drawn.points.at(-1);
  const metres = SCALES.findLast((length) => length * drawn.scale <= BAR_MAX) ?? SCALES[0];
  const bar = { x: 6, y: size.h - 10, w: Math.max(4, round(metres * drawn.scale)) };
  return [
    ...(before.length > 1 && (prog?.alongM ?? 0) > 0 ? [{ op: 'line', part: 'walked', xy: xy(before), fill: GREY, width: 3 }] : []),
    { op: 'line', part: 'ahead', xy: xy(ahead), fill: BRIGHT, width: 3 },
    { op: 'rect', part: 'end', x: round(end.x) - 5, y: round(end.y) - 5, w: 10, h: 10, fill: BRIGHT },
    { op: 'ellipse', part: 'wearer', x: x - 6, y: y - 6, w: 12, h: 12, fill: BLACK, outline: BRIGHT, width: 2 },
    { op: 'rect', part: 'wearer', x: x - 2, y: y - 2, w: 4, h: 4, fill: BRIGHT },
    { op: 'rect', part: 'scale', x: bar.x, y: bar.y, w: bar.w, h: 2, fill: BRIGHT },
    { op: 'rect', part: 'scale', x: bar.x, y: bar.y - 4, w: 2, h: 6, fill: BRIGHT },
    { op: 'rect', part: 'scale', x: bar.x + bar.w - 2, y: bar.y - 4, w: 2, h: 6, fill: BRIGHT },
    { op: 'text', part: 'scale', x: bar.x + bar.w + 6, y: bar.y - 2, text: scaleWords(metres), size: 14, fill: BRIGHT, anchor: 'lm', metres },
    { op: 'poly', part: 'north', xy: [size.w - 12, 3, size.w - 17, 11, size.w - 7, 11], fill: BRIGHT },
    { op: 'text', part: 'north', x: size.w - 12, y: 20, text: 'N', size: 14, bold: true, fill: BRIGHT, anchor: 'mm' },
    { op: 'text', part: 'credit', x: size.w - 4, y: size.h - 12, text: `${COPYRIGHT} OpenStreetMap`, size: 14, fill: BRIGHT, anchor: 'rm' },
  ];
}
