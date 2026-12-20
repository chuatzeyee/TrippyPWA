// The phone page in front, or out of sight (1.1.9): what the plugin does about it. Everything comes
// in (app.js hands it the reading of the page from main.js, position.js and the switches), so it
// runs under fakes. No timer is made here: a wait that is handed in ends the one trial.
// What the rows of Diagnostics showed on 20 December 2026 (an iPhone, iOS 18.7): the Even app gives
// a position within 20 ms to a page that is in front, and none at all (null after two seconds) to a
// page that is out of sight, which is every launch from the glasses with the phone in a pocket.
// So, with Location on:
//   The moment the page comes to the front (and at launch, when it is in front) one reading is
//   asked for at once, on any screen, so a phone that was looked at has a last good reading for the
//   hour that follows (position.js keeps it in memory, never stored). A request that began out of
//   sight and is still under way is waited for first: its null is not the answer to this one.
//   Out of sight nothing more is asked than before (the minute rule of app.js stands). The pages
//   that then have no reading say so with one fact (app-route.js): Phone, Open Even app.
//   Without a reading of the page (an older host, a test) nothing here does anything.
// Nothing is sent from here: a position leaves the phone on the wearer's tap alone (route.js,
// transit.js, start.js).
// ponytail: TWO EXPERIMENTS, only while Diagnostics is switched on too. Upgrade path for both: make
// it the Location rule if the rows show the host goes on giving readings out of sight, delete it
// if they show it does not.
//   a. A stream held from a moment in front: with the page in front the stream of the host is
//      started at a gentle rate (KEPT_STREAM) and left running when the page goes out of sight, for
//      as long as the glasses page is open. position.js runs one stream at a time, so the Route
//      page's own stream takes its place while that page is up. Its readings are counted by whether
//      the page was in front (`stream.count`, once a minute at most, and at its stop).
//   b. A launch never in front: the last step of the probe (diag.js) calls `trial`, which starts
//      the stream out of sight for 30 s when none runs, says whether the host started it and how
//      many readings came (`probe.stream`), and stops it.
/** The rate of the stream held from a moment in front: every 15 s or 25 m. */
export const KEPT_STREAM = Object.freeze({ intervalMs: 15000, distanceFilter: 25 });

/**
 * @param {object} given
 * @param {{ visible: () => boolean, listen: (heard: () => void) => void }|null} given.sight  the page of the WebView (main.js): whether it is in front, and a listener for when that changes; null when not known
 * @param {object} given.position       createPosition of position.js
 * @param {() => Promise<boolean>} given.ask   one reading at once (the quick gap of position.js)
 * @param {() => object} given.settings  the settings now in force
 * @param {() => boolean} given.closed   the system took the glasses page away
 * @param {(ms: number) => Promise<void>} given.wait  resolves after that long
 * @param {() => void} given.redraw      draw the page again
 * @param {(kind: string, data: object) => void} [given.note]  Diagnostics (diag.js)
 */
export function createSight({ sight, position, ask, settings, closed, wait, redraw, note = () => {} }) {
  const known = typeof sight?.visible === 'function';
  const hidden = () => known && sight.visible() !== true;
  const locating = () => settings()?.location === true && !closed();
  const trying = () => locating() && settings()?.diagnostics === true;
  let held = false;      // experiment a: the stream is held from a moment in front

  // Experiment a: started in front, left running out of sight, ended with the glasses page or either switch.
  function hold() {
    if (!trying()) { held = false; position.hold(false); return; }
    if (known && !hidden()) { held = true; position.hold(true, KEPT_STREAM); }
  }

  // In front: one reading at once.
  async function look() {
    hold();
    if (!known || hidden() || !locating()) return false;
    if (await ask()) return true;
    await position.pending();
    return ask();
  }

  return {
    /** Whether the phone page is known to be out of sight. */
    hidden,
    /** Listen for the page coming to the front or going out of sight, and look once now. */
    start() {
      if (known && typeof sight.listen === 'function') {
        sight.listen(() => { note('vis.change', { vis: hidden() ? 'hidden' : 'visible' }); redraw(); look().catch(() => null); });
      }
      return look();
    },
    /** A switch changed, or the glasses page closed or opened again: as when the page comes to the front. */
    check: look,
    /**
     * Experiment b: out of sight and with no stream running, the stream is run for `ms`.
     * @returns {Promise<{ started: boolean|null, heard: number, kept: number }|{ replaced: true }>|null} null when it is not tried; replaced when the stream of the Route page took its place
     */
    trial(ms) {
      if (!trying() || !hidden() || position.streamed().running) return null;
      position.hold(true, KEPT_STREAM);
      return Promise.resolve(wait(ms)).then(() => {
        const { gentle, started, heard, kept } = position.streamed();
        // A moment in front meanwhile made it the stream of experiment a: that one goes on.
        if (!held) position.hold(false);
        // A Route page opened meanwhile took its place: the counts would be of that stream, so none are told.
        return gentle ? { started, heard, kept } : { replaced: true };
      });
    },
  };
}
