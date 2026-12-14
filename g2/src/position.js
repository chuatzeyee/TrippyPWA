// The position of the phone, for the distance to a stop. It is held in one variable of this file
// and nowhere else: it is never stored, never sent and never logged, and this file imports nothing,
// so it cannot reach storage or the network. Everything it needs comes in, so it runs under fakes.
// The rule, to spare the battery: nothing is asked while Location is off; while it is on, one
// reading is asked when a screen that shows a distance comes up, and one more once a minute while
// such a screen stays up (app.js says when that is). One request at a time, single readings only,
// never a stream, so nothing runs on any other screen, in the background or after the page closes.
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
 */
export function createPosition({ locate, now, wait, onFix = () => {} }) {
  let on = false;
  let held = null;           // { lat, lng, accuracy, heading, at }
  let endedAt = null;        // when the last request ended
  let firstAskAt = null;     // when the first request since switching on (or a drop) started
  let firstFixMs = null;
  let flying = false;
  let ended = false;         // a request has ended since switching on (or a drop)
  let round = 0;             // a drop or a switch starts a new round: an answer of an older one is thrown away

  function drop() {
    held = null;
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
      firstFixMs ??= held.at - firstAskAt;
    }
    return Boolean(reading);
  }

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
    if (answer === LATE) asked.then((late) => { if (keep(late, mine)) onFix(true); });
    endedAt = now();
    ended = true;
    onFix(keep(answer, mine));
    return true;
  }

  return {
    /** Switch Location on or off. Off forgets the reading. */
    enable(flag) {
      if (on === (flag === true)) return;
      on = flag === true;
      drop();
    },
    /**
     * Ask for one reading, unless Location is off, a request is under way or the last one ended
     * less than `gapMs` ago.
     * @returns {Promise<boolean>} whether a request was made (resolved once it has ended)
     */
    ask(gapMs = ASK_GAP_MS) {
      if (!on || flying || (endedAt !== null && now() - endedAt < gapMs)) return Promise.resolve(false);
      return request();
    },
    /** The reading held, with its age, for the model; null when there is none. */
    current() {
      return on && held ? { lat: held.lat, lng: held.lng, accuracy: held.accuracy, heading: held.heading, ageMs: now() - held.at } : null;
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
