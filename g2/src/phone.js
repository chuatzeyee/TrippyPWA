// The page the Even app shows on the phone: paste the calendar link, see what is linked, refresh,
// unlink. A thin layer over phone-view.js; all text goes in as text, never as markup.
import { phoneView, linkProblem } from './phone-view.js';

const byId = (id) => document.getElementById(id);

function drawStatus(status) {
  const view = phoneView(status);
  byId('status').replaceChildren(...view.rows.flatMap(({ label, value }) => {
    const term = document.createElement('dt');
    const fact = document.createElement('dd');
    term.textContent = label;
    fact.textContent = value;
    return [term, fact];
  }));
  byId('refresh').disabled = !view.canRefresh;
  byId('unlink').disabled = !view.canUnlink;
}

const say = (words) => { byId('message').textContent = words; };

/** Draw the page before the plugin has started. */
export function mountPhone() {
  drawStatus(null);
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
    say('');
    const result = await app.link(input.value);
    input.setAttribute('aria-invalid', String(!result.ok));
    if (result.ok) input.value = '';   // the link is a key: it does not stay on the screen
    say(result.ok ? 'Link saved' : linkProblem(result.reason));
  });
  byId('refresh').addEventListener('click', () => { say(''); app.refresh(); });
  byId('unlink').addEventListener('click', async () => { await app.unlink(); say('Unlinked'); });
  drawStatus(app.status());
  return drawStatus;
}
