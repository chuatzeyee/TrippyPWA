// The position of the phone, for the distance to a stop and for following a walking route. It is
// held in one variable of this file and nowhere else: it is never stored and never logged, and this
// file imports nothing, so it cannot reach storage or the network by itself. Everything it needs
// comes in, so it runs under fakes. The one way a reading leaves the phone is a walking route the
// wearer asks for with Directions on (route.js hands one reading to route-fetch.js, once a tap).
// The rule, to spare the battery: nothing is asked while Location is off; while it is on, one
// reading is asked when a screen that shows a distance comes up, and one more once a minute while
// such a screen stays up (app.js says when that is). One request at a time, single readings only.
// The one stream: while the Route page is up (app-route.js says when), the host is asked for a
// reading every few seconds, and the stream is stopped the moment that page is left. Nothing runs
// on any other screen, in the background or after the page closes. A stream that falls silent is
// looked after from the tick of the plugin (watchdog), never by a timer of this file. A phone that
// stands still may give no stream reading at all: the single reading the watchdog asks for then
// counts as heard, so a still stream is asked about every half minute and never started anew.
// A reading is asked with a time limit, and a guard of this file's own ends the wait when the host
// never answers (a simulator, an older Even app). The guard is a wait that is raced, never a timer
// that is cleared: SDK 0.0.16 shares timer ids with the Even app.
// The host answers null for a refusal, for no fix and for a bad reading alike: all three are
// "none" here, and the screens then look as they do with Location off.
// An answer that comes after the guard is still kept (the wearer may take longer than that over the
// phone's permission prompt). The gap to the next request counts from the end of the last one, so
// a slow reading is never followed by another at once.
export const ASK_GAP_MS = 60000;
export const QUICK_GAP_MS = 5000;          // the Display test page, and the moment Location is switched on
export const LOCATE_TIMEOUT_MS = 10000;
export const GUARD_MS = 12000;

const numberOr = (value, ok) => (typeof value === 'number' && Number.isFinite(value) && ok(value) ? value : null);

// What a reading of the host holds that is used: the point, and how good it is. null for no point
// (0,0 is the host's or the plan's "unset", never a place).
function readingOf(answer) {
  if (!answer || typeof answer !== 'object') return null;
  const lat = numberOr(answer.latitude, (value) => Math.abs(value) <= 90);
  const lng = numberOr(answer.longitude, (value) => Math.abs(value) <= 180);
  if (lat === null || lng === null || (lat === 0 && lng === 0)) return null;
  return { lat, lng, accuracy: numberOr(answer.accuracy, (value) => value >= 0), heading: numberOr(answer.heading, () => true) };
}

/**
 * @param {object} given
 * @param {(timeoutMs: number) => Promise<object|null>} given.locate  one reading from the host (bridge.js)
 * @param {() => number} given.now       epoch ms
 * @param {(ms: number) => Promise<void>} given.wait  resolves after that long; used as the guard
 * @param {(kept: boolean) => void} [given.onFix]  called when a request ended, with whether a reading was kept
 * @param {(listener: Function, options: object) => void} [given.watch]  start the stream of the host (bridge.js)
 * @param {() => void} [given.unwatch]  stop it
 */
// The roughest reading a drive or a journey by public transport starts from (ROUTE_LIMITS.fixRoughFarM; this file imports nothing).
const GOOD_M = 500;

export function createPosition({ locate, now, wait, onFix = () => {}, watch = null, unwatch = null }) {
  let on = false;
  let held = null;           // { lat, lng, accuracy, heading, at }
  let good = null;           // the last reading good to GOOD_M, kept when later ones are rougher (indoors)
  let endedAt = null;        // when the last request ended
  let firstAskAt = null;     // when the first request since switching on (or a drop) started
  let firstFixMs = null;
  let flying = false;
  let asking = null;
  let ended = false;         // a request has ended since switching on (or a drop)
  let round = 0;             // a drop or a switch starts a new round: an answer of an older one is thrown away
  let streaming = null;      // the options of the stream while it runs
  let heardAt = null;        // when the stream started or last gave a reading
  let listening = 0;         // raised by every start and stop: a listener of an older stream is deaf

  function drop() {
    held = null;
    good = null;
    endedAt = null;
    firstAskAt = null;
    firstFixMs = null;
    ended = false;
    round += 1;
  }

  // Keep an answer of this round, when it is a point. Says whether it was.
  function keep(answer, mine) {
    if (mine !== round) return false;
    const reading = readingOf(answer);
    if (reading) {
      held = { ...reading, at: now() };
      if (reading.accuracy === null || reading.accuracy <= GOOD_M) good = held;
      firstFixMs ??= held.at - firstAskAt;
    }
    return Boolean(reading);
  }

  // A reading of the stream: kept by the same rule as a single one.
  function take(answer) {
    if (!on || !streaming) return false;
    firstAskAt ??= now();
    if (!keep(answer, round)) return false;
    heardAt = now();
    onFix(true);
    return true;
  }
  function startStream() {
    listening += 1;
    const mine = listening;
    heardAt = now();
    try { watch((answer) => { if (mine === listening) take(answer); }, streaming); } catch { /* a host without a stream */ }
  }
  function stopStream() {
    listening += 1;
    try { unwatch?.(); } catch { /* nothing to stop */ }
  }
  function stream(flag, options = {}) {
    const want = on && flag === true && typeof watch === 'function';
    if (want === Boolean(streaming)) return;
    streaming = want ? { ...options } : null;
    if (want) startStream(); else stopStream();
  }

  // A single reading kept while the stream runs: the phone answers, so the stream is only still.
  const heard = () => { if (streaming) heardAt = now(); };

  async function request() {
    const mine = round;
    flying = true;
    firstAskAt ??= now();
    const LATE = {};
    let asked = null;
    let answer = null;
    try {
      asked = Promise.resolve(locate(LOCATE_TIMEOUT_MS)).catch(() => null);
      answer = await Promise.race([asked, wait(GUARD_MS).then(() => LATE)]);
    } catch {
      answer = null;
    }
    flying = false;
    if (mine !== round) return true;
    // The guard ended the wait: an answer that still comes is kept when it does.
    if (answer === LATE) asked.then((late) => { if (keep(late, mine)) { heard(); onFix(true); } });
    endedAt = now();
    ended = true;
    const kept = keep(answer, mine);
    if (kept) heard();
    onFix(kept);
    return true;
  }

  return {
    /** Switch Location on or off. Off forgets the reading. */
    enable(flag) {
      if (on === (flag === true)) return;
      if (flag !== true) stream(false);
      on = flag === true;
      drop();
    },
    /**
     * Start or stop the stream of readings. It starts only while Location is on and the host has
     * one; switching Location off stops it. `options` is { intervalMs, distanceFilter }.
     */
    stream,
    /** One reading of the stream (the listener of the host calls it; so may a development door). */
    take,
    /**
     * Called from the tick of the plugin while the stream should run: after `askMs` without a
     * reading one single reading is asked for, after `restartMs` the stream is stopped and started.
     */
    watchdog(askMs, restartMs) {
      if (!streaming) return;
      const quiet = now() - heardAt;
      if (quiet >= restartMs) { stopStream(); startStream(); } else if (quiet >= askMs) this.ask(askMs);
    },
    /**
     * Ask for one reading, unless Location is off, a request is under way or the last one ended
     * less than `gapMs` ago.
     * @returns {Promise<boolean>} whether a request was made (resolved once it has ended)
     */
    ask(gapMs = ASK_GAP_MS) {
      if (!on || flying || (endedAt !== null && now() - endedAt < gapMs)) return Promise.resolve(false);
      asking = request();
      return asking;
    },
    /** Resolves when the request under way has ended; at once when none is. For a page that must not judge before the first reading lands. */
    pending() {
      return flying && asking ? asking : Promise.resolve(false);
    },
    /** The reading held, with its age, for the model; null when there is none. */
    current() {
      return on && held ? { lat: held.lat, lng: held.lng, accuracy: held.accuracy, heading: held.heading, ageMs: now() - held.at } : null;
    },
    /** The last reading good to 500 m, with its age: where a journey may start when the phone has lost its position. In memory only, like the reading held. */
    lastGood() {
      return on && good ? { lat: good.lat, lng: good.lng, accuracy: good.accuracy, ageMs: now() - good.at } : null;
    },
    drop,
    /** For the Display test: how the reading stands, with no coordinates in it. */
    stats() {
      if (!on) return { state: 'off', firstFixMs: null, accuracy: null, heading: null, ageMs: null };
      if (!held) return { state: ended && !flying ? 'none' : 'waiting', firstFixMs: null, accuracy: null, heading: null, ageMs: null };
      return { state: 'fix', firstFixMs, accuracy: held.accuracy, heading: held.heading, ageMs: now() - held.at };
    },
  };
}
