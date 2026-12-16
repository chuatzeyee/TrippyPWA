// The page the Even app shows on the phone: what is linked, which trip is shown, the display
// settings, the Location and Directions switches with the credit under them, the Display test, and the link itself. A thin layer over phone-view.js; all text goes
// in as text, never as markup. Each part is drawn again only when it changed, so a choice keeps
// the focus while the status above it ticks.
import { DEMO_LINK } from './link.js';
import { phoneView, linkProblem, tripProblem, unlinkWords, PHONE_WORDS as P } from './phone-view.js';

const byId = (id) => document.getElementById(id);
const make = (tag, props = {}, children = []) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
// Each answer of the page stands beside what caused it: under the status, the trip picker, the
// link field or the Display test button. A new answer clears the others.
const PLACES = Object.freeze({ status: 'message', trip: 'trip-message', link: 'link-message', probe: 'probe-message' });
function say(place, words) {
  for (const [name, id] of Object.entries(PLACES)) byId(id).textContent = name === place ? words : '';
}
const quiet = () => say('status', '');

// Unlink forgets the link and every stored trip, so it acts on the second press only; a press
// anywhere else takes the first one back.
function arm(armed) {
  const button = byId('unlink');
  button.dataset.armed = String(armed);
  button.textContent = unlinkWords(armed);
}

const drawn = new Map();
// Replace the children of a part of the page, unless what it shows is what it showed.
function redraw(id, data, build) {
  const key = JSON.stringify(data);
  if (drawn.get(id) === key) return;
  drawn.set(id, key);
  byId(id).replaceChildren(...build(data));
}

const pairs = (rows) => rows.flatMap(({ label, value }) => [make('dt', { textContent: label }), make('dd', { textContent: value })]);

// One radio button with its label; `detail` is a second, quieter line.
function radio(group, { value, label, detail = '', checked, disabled = false }) {
  const input = make('input', { type: 'radio', name: group, value, checked, disabled });
  const words = make('span', {}, [make('span', { textContent: label }), ...(detail ? [make('small', { textContent: detail })] : [])]);
  return make('label', { className: 'choice' }, [input, words]);
}

function draw(status) {
  const view = phoneView(status);
  redraw('status', view.rows, pairs);
  redraw('trips', view.trips, (options) => options.map((entry) => radio('trip', entry)));
  byId('trip-section').hidden = view.trips.length === 0;
  // The credit of the routing service and of the map data stands under the last two switches, always.
  redraw('settings', { groups: view.settings, credit: view.credit }, ({ groups, credit }) => [...groups.map((group) => make('fieldset', {}, [
    make('legend', {}, [make('span', { textContent: group.label }), ...(group.note ? [make('small', { textContent: group.note })] : [])]),
    ...(group.help ? [make('p', { className: 'hint', textContent: group.help })] : []),
    make('div', { className: 'pair' }, group.options.map((entry) => radio(group.name, entry))),
  ])), ...(credit ? [make('p', { className: 'hint', textContent: credit })] : [])]);
  byId('display-section').hidden = view.settings.length === 0;
  redraw('probe-results', view.probe.rows, pairs);
  byId('probe').textContent = view.probe.running ? P.endTest : P.test;
  byId('probe').setAttribute('aria-pressed', String(view.probe.running));
  byId('probe').dataset.running = String(view.probe.running);
  byId('refresh').disabled = !view.canRefresh;
  byId('unlink').disabled = !view.canUnlink;
  byId('demo-row').hidden = !view.canDemo;   // the row, so a linked page keeps no empty gap
}

/** Draw the page before the plugin has started. */
export function mountPhone() {
  draw(null);
}

/**
 * Wire the page to the running plugin.
 * @param {object} app  the running plugin (createApp in app.js)
 * @returns {(status: object) => void} call with every new status
 */
export function bindPhone(app) {
  const input = byId('link');
  byId('link-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    quiet();
    const result = await app.link(input.value);
    input.setAttribute('aria-invalid', String(!result.ok));
    if (result.ok) input.value = '';   // the link is a key: it does not stay on the screen
    say('link', result.ok ? P.linkSaved : linkProblem(result.reason));
  });
  // The demo trip in one press: linked as a pasted link is.
  byId('demo').addEventListener('click', async () => {
    quiet();
    const result = await app.link(DEMO_LINK);
    say('link', result.ok ? P.demoSaved : linkProblem(result.reason));
  });
  byId('refresh').addEventListener('click', () => { quiet(); app.refresh(); });
  byId('unlink').addEventListener('click', async (event) => {
    if (event.currentTarget.dataset.armed !== 'true') { arm(true); return; }
    arm(false);
    await app.unlink();
    say('link', P.unlinked);
  });
  document.addEventListener('click', (event) => { if (event.target !== byId('unlink')) arm(false); });
  byId('trips').addEventListener('change', async (event) => {
    quiet();
    const result = await app.chooseTrip(event.target.value || null);
    // A choice that was not taken: draw the picker as the plugin has it.
    drawn.delete('trips');
    draw(app.status());
    say('trip', result.ok ? P.tripShown : tripProblem(result.reason));
  });
  byId('settings').addEventListener('change', (event) => { quiet(); app.setSetting(event.target.name, event.target.value); });
  byId('probe').addEventListener('click', async (event) => {
    const running = event.currentTarget.dataset.running === 'true';
    await (running ? app.endProbe() : app.startProbe());
    say('probe', running ? P.testEnded : P.testStarted);
  });
  draw(app.status());
  return draw;
}
