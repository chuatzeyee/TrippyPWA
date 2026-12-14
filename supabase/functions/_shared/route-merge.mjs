// Walking routes for the glasses plugin: the tiny steps of a real route merged into the turns
// that matter. A routing service names every kerb, crossing and doorway: "left 8 m, right 168 m"
// is a crossing, not two turns, and on the glasses the arrow would flick through both in seconds.
// Pure (Deno and Node, tested in route-merge.test.mjs): no clock, no storage, no network, and
// nothing given is changed. It knows the wire route alone, not the service, and it runs on the
// whole line, before fitRoute cuts a long one (route-answer.mjs).
//
// THE RULE. A step is a manoeuvre at point `at` of the line and the stretch walked after it.
//   1. A stretch shorter than TINY_STEP_M ties its manoeuvre to the next one. A run of manoeuvres
//      tied this way is ONE manoeuvre. A run is never longer than twice TINY_STEP_M from its
//      first manoeuvre to its last: a longer chain is cut there into runs of its own, so a long
//      curve is two or three turns and never one "back", and no turn is told far from its corner.
//   2. Its kind is never taken from the kinds it replaces. It is measured on the line: the way
//      walked over the TINY_STEP_M before the first manoeuvre against the way walked over the
//      TINY_STEP_M after the last one. So a left and a right across a road read straight, and two
//      lefts read left, sharp left or back, as the angle says. The way in is not read over the
//      first half TINY_STEP_M after the step before: that bend is the step before's own.
//   3. A merged manoeuvre that reads straight says nothing, and joins the step before it. So does
//      what is left within TINY_STEP_M of the end: the glasses say Arrived before that corner.
//      One that reads as a turn is put at the first manoeuvre of its run at which the line
//      turns: the stretches before that one join the step before.
//   4. A lone turn (not tied to another) after which the way is the way before it is a sidestep
//      the service told as one turn, with no turn back: it joins the step before it too. The way
//      after it is read from TINY_STEP_M to twice TINY_STEP_M past its point, never past the next
//      step; a step too short for that reading stays. Any other lone step keeps the kind the
//      service gave it: the line is asked whether there is a turn, not what to call it.
//   5. A street name is not lost. The merged step has the name of its last step, or else of the
//      last tiny step that had one; and a step that would bring a new name is never dropped by
//      rule 3 or 4 (straight on, onto a new street, stays as "straight" with the name).
//   6. The stretches add up: the total of the steps is what it was.
//   7. The start and the arrive step always stay. A roundabout is never merged, into either
//      side, however short: its kind is a place, not an angle. An "other" (stairs, a lift) has no
//      angle of its own. One that is not tied to another step stays as it came. A tiny one, or a
//      long one that follows a tiny step, is part of a run: the run takes its measured kind and
//      keeps the name, so a bend at the stairs still shows as a turn. (The plugin never showed
//      an unnamed "other".)
//   8. A step that is not tied to another and is no sidestep is handed on as it came: a route
//      with nothing tiny and no sidestep is the same route.
import { straightMetres } from "./route-request.mjs";

/**
 * A stretch shorter than this is no step of its own, in metres.
 * ponytail: one number does three jobs (what is tiny, how far the line is read on each side of
 * a merge, how near the end a corner is dropped), and it was chosen on three real walks (Sapporo,
 * Bangkok, Lisbon), not measured on a street. 20 m is 16 seconds on foot and three or four
 * readings of the phone, each good to 10 or 20 m: a shorter step cannot be told from the next.
 * It must stay under the 25 m at which the plugin says Arrived, or rule 3 drops a corner the
 * wearer still has to take. Twice this number is the longest run and the far end of the reading
 * after a lone turn. Known costs: a straight zigzag of stairs longer than 40 m is cut in the
 * middle of a zig and may read as two slight turns; a real turn of 13 or 14 degrees that the
 * service tells is dropped as straight; a merged turn can sit up to 40 m before the last corner
 * of its run.
 */
export const TINY_STEP_M = 20;

// The turn of a merged manoeuvre in degrees, right positive: under 15 is straight on (two
// streets that meet across a road are seldom in one line), then slight, plain, sharp, back.
const BANDS = Object.freeze([[15, "straight"], [45, "slight"], [135, ""], [165, "sharp"]]);

const RAD = Math.PI / 180;
const spot = ([lat, lng]) => ({ lat, lng });

/** The kind of a turn of `degrees` (right positive, -180 to 180). */
export function kindOfTurn(degrees) {
  const size = Math.abs(degrees);
  const band = BANDS.find(([under]) => size < under);
  if (!band) return "back";
  if (band[1] === "straight") return "straight";
  const side = degrees < 0 ? "left" : "right";
  return band[1] ? `${band[1]}-${side}` : side;
}

/** The metres along the line to each of its points. */
function alongOf(line) {
  const cum = [0];
  for (let i = 1; i < line.length; i += 1) cum.push(cum[i - 1] + straightMetres(spot(line[i - 1]), spot(line[i])));
  return cum;
}

/** The point `metres` along the line, between the two points it falls between. */
function pointAlong(line, cum, metres) {
  const after = cum.findIndex((sum) => sum >= metres);
  if (after <= 0) return line[after === 0 ? 0 : line.length - 1];
  const span = cum[after] - cum[after - 1];
  const t = span > 0 ? (metres - cum[after - 1]) / span : 1;
  const [a, b] = [line[after - 1], line[after]];
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
}

/** The way from one point to another in degrees from north, on a flat sheet (a few metres). */
const heading = (a, b) => Math.atan2((b[1] - a[1]) * Math.cos(a[0] * RAD), b[0] - a[0]) / RAD;

const turnOf = (into, out) => ((out - into + 540) % 360) - 180;

/**
 * The way walked into point `at` of the line, from at most `reach` metres back. The first half
 * reach after point `floor` (the step before) is left to that step when there is room for it,
 * and nothing before `floor` is ever read. Null when there is no length to read.
 */
function wayInto(line, cum, at, floor, reach) {
  const room = cum[at] - cum[floor];
  const back = Math.min(reach, Math.max(room - reach / 2, Math.min(room, reach / 2)));
  return back > 0 ? heading(pointAlong(line, cum, cum[at] - back), line[at]) : null;
}

/** The way walked between two places of the line, each in metres along it. Null when they are one. */
const wayOver = (line, cum, from, to) => (to > from ? heading(pointAlong(line, cum, from), pointAlong(line, cum, to)) : null);

/** The turn between two ways, as a kind. Null when either way could not be read. */
const kindBetween = (into, out) => (into === null || out === null ? null : kindOfTurn(turnOf(into, out)));

const mergeable = (step) => step.kind !== "roundabout";
// The kinds that are a turn to one side: only these can be a sidestep (rule 4).
const TURNS = Object.freeze(["slight-left", "left", "sharp-left", "slight-right", "right", "sharp-right"]);
const total = (steps) => steps.reduce((sum, step) => sum + step.metres, 0);
const nameOf = (steps) => steps.findLast((step) => step.name)?.name ?? "";

/**
 * The steps of a route with the tiny ones merged (the rule is at the top of this file).
 * @param {{ metres: number, seconds: number, line: number[][], steps: Array<{ kind: string, at: number, metres: number, name: string }> }} route
 *   a route as the adapter of the service reads it: `at` inside the line and never decreasing,
 *   the first step "start", the last "arrive"
 * @param {number} [tinyM]
 * @returns {object} a new route with the same line, metres and seconds; steps that were not
 *   merged are the same objects
 */
export function mergeTinySteps(route, tinyM = TINY_STEP_M) {
  const { line, steps } = route;
  const end = steps.length - 1;
  if (end < 2) return { ...route };
  const cum = alongOf(line);
  const along = (i) => cum[steps[i].at];
  const tied = (i) => mergeable(steps[i]) && mergeable(steps[i + 1]) && along(i + 1) - along(i) < tinyM;
  const into = (i, floor) => wayInto(line, cum, steps[i].at, floor, tinyM);

  // The kind of the run of steps i to j, measured on the line (rule 2).
  const kindOfRun = (i, j, floor) => kindBetween(into(i, floor), wayOver(line, cum, along(j), Math.min(along(j) + tinyM, along(j + 1))));
  // The first step of the run i to j at which the line turns (rule 3).
  const firstTurn = (i, j, floor) => {
    let k = i;
    while (k < j && kindBetween(into(k, floor), wayOver(line, cum, along(k), Math.min(along(k) + tinyM / 2, along(j)))) === "straight") k += 1;
    return k;
  };
  // A lone turn that is a sidestep (rule 4).
  const sidestep = (i, floor) => {
    const far = Math.min(along(i) + 2 * tinyM, along(i + 1));
    if (!TURNS.includes(steps[i].kind) || far - along(i) < 1.5 * tinyM) return false;
    return kindBetween(into(i, floor), wayOver(line, cum, along(i) + tinyM, far)) === "straight";
  };

  let kept = [steps[0]];
  let floor = steps[0].at;
  const join = (run) => {
    if (run.length === 0) return;
    const before = kept.at(-1);
    kept = [...kept.slice(0, -1), { ...before, metres: before.metres + total(run) }];
  };
  for (let i = 1; i < end;) {
    let j = i;
    while (j < end - 1 && tied(j) && along(j + 1) - along(i) < 2 * tinyM) j += 1;
    const run = steps.slice(i, j + 1);
    const name = nameOf(run);
    const bringsName = name !== "" && name !== kept.at(-1).name;
    const atTheEnd = j === end - 1 && run.every(mergeable) && along(end) - along(i) < tinyM;
    const kind = j > i ? kindOfRun(i, j, floor) : null;
    if (atTheEnd && !bringsName) join(run);
    else if (j === i && !bringsName && sidestep(i, floor)) join(run);
    else if (kind === null) kept = [...kept, ...run];
    else if (kind === "straight" && !bringsName) join(run);
    else {
      const lead = kind === "straight" ? 0 : firstTurn(i, j, floor) - i;
      join(run.slice(0, lead));
      kept = [...kept, { kind, at: run[lead].at, metres: total(run.slice(lead)), name }];
    }
    floor = steps[j].at;
    i = j + 1;
  }
  return { ...route, steps: [...kept, steps[end]] };
}
