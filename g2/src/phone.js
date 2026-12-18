// The page the Even app shows on the phone: what Trippy is, what is linked, which trip is shown,
// the settings with the two consents, the link itself and the Display test. A thin layer over
// phone-view.js; all text goes in as text, never as markup. Each part is drawn again only when it
// changed, so a choice keeps the focus, a fold stays as the wearer left it and nothing moves twice
// while the status ticks. The long texts stand behind a press (details in index.html and here).
import { DEMO_LINK } from './link.js';
import { phoneView, linkProblem, tripProblem, unlinkWords, linkWords, sentencesOf, PHONE_WORDS as P } from './phone-view.js';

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
// How long the first rise of the parts may take (style.css): after it the page holds no entrance.
const ENTER_MS = 1600;

// Unlink forgets the link and every stored trip, so it acts on the second press only; a press
// anywhere else takes the first one back.
function arm(armed) {
  const button = byId('unlink');
  button.dataset.armed = String(armed);
  button.textContent = unlinkWords(armed);
}

const drawn = new Map();
// Replace the children of a part of the page, unless what it shows is what it showed. A choice
// that held the focus hands it to the one now checked.
function redraw(id, data, build) {
  const key = JSON.stringify(data);
  if (drawn.get(id) === key) return;
  drawn.set(id, key);
  const part = byId(id);
  const held = part.contains(document.activeElement) ? document.activeElement.name : '';
  part.replaceChildren(...build(data));
  if (held) part.querySelector(`[name="${held}"]:checked`)?.focus({ preventScroll: true });
}
// Do a thing once for each new value: a fold opens or shuts when the link changes, not on a tick.
function once(id, value, act) {
  if (drawn.get(id) === value) return;
  drawn.set(id, value);
  act(value);
}

const pairs = (rows) => rows.flatMap(({ label, value, failed = false }) => [make('dt', { textContent: label }), make('dd', { textContent: value, className: failed ? 'failed' : '' })]);
const paragraphs = (text) => (text ? sentencesOf(text).map((words) => make('p', { textContent: words })) : []);

// One radio button with its label; `detail` is a second, quieter line.
function radio(group, { value, label, detail = '', checked, disabled = false }) {
  const input = make('input', { type: 'radio', name: group, value, checked, disabled });
  const words = make('span', {}, [make('span', { textContent: label }), ...(detail ? [make('small', { textContent: detail })] : [])]);
  return make('label', { className: 'choice' }, [input, words]);
}

// A setting is one row: its name at the left, its two choices at the right. The frame of a
// consent, drawn once, holds the row, the one line that says what it does and the whole of it
// behind a press; the row alone is drawn again when the choice changes, so the fold stays open.
function frame({ name, gist, help }) {
  drawn.delete(`set-${name}`);
  const row = make('div', { id: `set-${name}`, className: 'row', role: 'radiogroup' });
  row.setAttribute('aria-labelledby', `name-${name}`);
  if (!help) return make('div', { className: 'setting' }, [row]);
  row.setAttribute('aria-describedby', `gist-${name}`);
  return make('div', { className: 'setting' }, [
    row,
    make('p', { id: `gist-${name}`, className: 'gist', textContent: gist }),
    make('details', { className: 'fold small' }, [make('summary', { textContent: P.sent }), make('div', { className: 'fold-body' }, paragraphs(help))]),
  ]);
}
const row = (group) => [
  make('span', { id: `name-${group.name}`, className: 'name' }, [make('span', { textContent: group.label }), ...(group.note ? [make('small', { textContent: group.note })] : [])]),
  make('div', { className: 'pair' }, group.options.map((entry) => radio(group.name, entry))),
];

function draw(status) {
  const view = phoneView(status);
  const { state, title, day, sync, more } = view.summary;
  const main = document.querySelector('main');
  main.dataset.linked = !view.started ? 'start' : view.accepted ? 'yes' : 'no';
  byId('state').textContent = state;
  // What Trippy is stands open until a link is in use, and the link form shuts once one is (not
  // under the hands of the wearer who has just linked: the answer stands beside the form).
  for (const id of ['about', 'link-section']) byId(id).hidden = !view.started;
  if (view.started) {
    once('about', view.accepted, (accepted) => { byId('about').open = !accepted; });
    once('link-section', view.accepted, (accepted) => { if (!accepted) byId('link-section').open = true; });
    // At the first status alone: with no link in use the form stands above the settings, and stays
    // where it is for as long as the page is open. The parts rise once; nothing rises again after that.
    once('enter', true, () => {
      if (!view.accepted) main.insertBefore(byId('link-section'), byId('status-section'));
      setTimeout(() => main.classList.remove('enter'), ENTER_MS);
    });
  }
  byId('now-title').textContent = title;
  byId('now-day').textContent = day;
  redraw('sync', sync, pairs);
  redraw('status', more, pairs);
  byId('more').hidden = more.length === 0;
  byId('status-section').hidden = !(title || sync.length || more.length || view.canUnlink);
  redraw('trips', view.trips, (options) => options.map((entry) => radio('trip', entry)));
  byId('trip-section').hidden = view.trips.length === 0;
  redraw('settings', view.settings.map(({ name, gist = '', help = '' }) => ({ name, gist, help })), (groups) => groups.map(frame));
  for (const group of view.settings) redraw(`set-${group.name}`, group, row);
  // The credit of the routing service and of the map data stands at the foot, always, a press away.
  redraw('credit', view.credit, paragraphs);
  for (const id of ['display-section', 'advanced', 'credits']) byId(id).hidden = view.settings.length === 0;
  byId('link-go').textContent = linkWords(view.accepted);
  redraw('probe-results', view.probe.rows, pairs);
  byId('probe').textContent = view.probe.running ? P.endTest : P.test;
  byId('probe').setAttribute('aria-pressed', String(view.probe.running));
  byId('probe').dataset.running = String(view.probe.running);
  byId('refresh').disabled = !view.canRefresh;
  byId('refresh').hidden = !view.canUnlink;
  byId('unlink').hidden = !view.canUnlink;
  byId('demo').hidden = !view.canDemo;
}

/** Draw the page before the plugin has started. */
export function mountPhone() {
  draw(null);
}

/**
 * Wire the page to the running plugin. Nothing is drawn here: the plugin has not yet read what is
 * stored, and a status from before that would show a linked wearer the page of one who is not.
 * The page stays on Starting until the first status the plugin reports.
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
  return draw;
}
