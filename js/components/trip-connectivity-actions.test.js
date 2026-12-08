// trip-connectivity-actions.js: what a tap in the SIM and data section does. Written before the code.
// This run has no DOM, so the page root is a small stand-in, and the calls a tap makes are handed in.
import { describe, it, expect, vi } from 'vitest';
import { bindConnectivity, connectivityView } from './trip-connectivity-actions.js';
import { block, HOME } from '../../supabase/functions/_shared/connectivity.test-kit.mjs';

let serial = 0;
/** A promise the test settles when it chooses, for a check that is still in flight. */
function deferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

/** A stand-in for the mounted trip page: a root that records its click listener, the slot and the status line. */
function page({ owner = true, trip, deps = {}, signal } = {}) {
  const state = { trip: trip ?? { id: `trip-${++serial}`, extras: {} } };
  const slot = { innerHTML: '', contains: () => false, querySelector: () => null, querySelectorAll: () => [] };
  const status = { textContent: '' };
  const said = [];
  Object.defineProperty(status, 'textContent', { set(words) { said.push(words); }, get() { return said[said.length - 1] ?? ''; } });
  const handlers = {};
  const root = {
    addEventListener: (type, fn) => { handlers[type] = fn; },
    contains: () => true,
    querySelector: (selector) => (selector === '[data-sim-slot]' ? slot : selector === '[data-sim-status]' ? status : null),
  };
  const all = {
    fetchConnectivity: vi.fn(async () => ({ connectivity: block(), error: null })),
    fetchHomePlan: vi.fn(async () => ({ carrier: 'GOMO', plan: '5G+ Value' })),
    saveHomePlan: vi.fn(async () => ({ error: null })),
    openHomePlanDialog: vi.fn(async () => null),
    toast: vi.fn(),
    ...deps,
  };
  const drawn = [];
  const onStored = vi.fn((stored) => { state.trip = { ...state.trip, extras: { ...state.trip.extras, connectivity: stored } }; });
  bindConnectivity(root, {
    getTrip: () => state.trip, isOwner: () => owner, onStored, signal, deps: all,
    html: (aTrip, view) => { drawn.push({ ...view, stored: Boolean(aTrip.extras?.connectivity) }); return `<section>${drawn.length}</section>`; },
  });
  const tap = (dataset, more = {}) => handlers.click({ target: { closest: () => ({ dataset, disabled: false, ...more }) } });
  return { id: state.trip.id, state, slot, said, drawn, deps: all, onStored, tap, handlers, root };
}

describe('bindConnectivity: the toggle and the countries', () => {
  it('a new trip starts closed, on its first country, with no check', () => {
    expect(connectivityView('never-seen')).toEqual({ check: null, open: false, country: '' });
  });
  it('the toggle opens and closes the cards and draws the section again', async () => {
    const p = page();
    await p.tap({ simAct: 'toggle' });
    expect(p.drawn).toEqual([{ check: null, open: true, country: '', stored: false }]);
    expect(p.slot.innerHTML).toBe('<section>1</section>');
    await p.tap({ simAct: 'toggle' });
    expect(connectivityView(p.id).open).toBe(false);
    expect(p.deps.fetchConnectivity).not.toHaveBeenCalled();
  });
  it('a country button shows that country', async () => {
    const p = page();
    await p.tap({ simCountry: 'kr' });
    expect(p.drawn).toEqual([{ check: null, open: false, country: 'kr', stored: false }]);
  });
  it('anyone may open the cards, but only the owner starts a check or changes the plan', async () => {
    const p = page({ owner: false });
    await p.tap({ simAct: 'toggle' });
    expect(p.drawn).toHaveLength(1);
    for (const act of ['find', 'recheck', 'plan']) await p.tap({ simAct: act });
    expect(p.drawn).toHaveLength(1);
    expect(p.deps.fetchHomePlan).not.toHaveBeenCalled();
    expect(p.deps.fetchConnectivity).not.toHaveBeenCalled();
  });
  it('ignores a tap on nothing, on a button that is off, and an act it does not know', async () => {
    const p = page();
    await p.handlers.click({ target: { closest: () => null } });
    await p.tap({ simAct: 'find' }, { disabled: true });
    await p.tap({ simAct: 'launch' });
    expect(p.drawn).toEqual([]);
    expect(p.deps.fetchHomePlan).not.toHaveBeenCalled();
  });
});

describe('bindConnectivity: Find options', () => {
  it('with a plan on the profile: checks at once, shows Checking, stores the block, says what happened', async () => {
    const p = page();
    await p.tap({ simAct: 'find' });
    expect(p.deps.fetchHomePlan).toHaveBeenCalledTimes(1);
    expect(p.deps.openHomePlanDialog).not.toHaveBeenCalled();
    expect(p.deps.fetchConnectivity).toHaveBeenCalledWith(p.id, { force: false });
    expect(p.drawn).toEqual([{ check: 'checking', open: false, country: '', stored: false }, { check: null, open: false, country: '', stored: true }]);
    expect(p.onStored).toHaveBeenCalledTimes(1);
    expect(p.onStored.mock.calls[0][0].countries[0].code).toBe('jp');
    expect(p.said).toEqual(['Checking SIM and data options', 'Options checked']);
  });
  it('with no carrier: asks first, saves the plan, then checks', async () => {
    const order = [];
    const p = page({ deps: {
      fetchHomePlan: vi.fn(async () => ({ carrier: '', plan: '' })),
      openHomePlanDialog: vi.fn(async () => { order.push('ask'); return { carrier: 'GOMO', plan: '5G+ Value' }; }),
      saveHomePlan: vi.fn(async () => { order.push('save'); return { error: null }; }),
      fetchConnectivity: vi.fn(async () => { order.push('check'); return { connectivity: block(), error: null }; }),
    } });
    await p.tap({ simAct: 'find' });
    expect(p.deps.openHomePlanDialog).toHaveBeenCalledWith({ carrier: '', plan: '', first: true });
    expect(p.deps.saveHomePlan).toHaveBeenCalledWith({ carrier: 'GOMO', plan: '5G+ Value' });
    expect(order).toEqual(['ask', 'save', 'check']);
    expect(p.drawn.map((d) => d.check)).toEqual(['checking', null]);
  });
  it('Skip checks without a plan and saves nothing; the question is not asked again on this page', async () => {
    const p = page({ deps: {
      fetchHomePlan: vi.fn(async () => ({ carrier: '', plan: '' })), openHomePlanDialog: vi.fn(async () => 'skip'),
      fetchConnectivity: vi.fn(async () => ({ connectivity: null, error: 'failed' })),
    } });
    await p.tap({ simAct: 'find' });
    expect(p.deps.saveHomePlan).not.toHaveBeenCalled();
    expect(p.deps.fetchConnectivity).toHaveBeenCalledTimes(1);
    await p.tap({ simAct: 'find' });
    expect(p.deps.openHomePlanDialog).toHaveBeenCalledTimes(1);
    expect(p.deps.fetchConnectivity).toHaveBeenCalledTimes(2);
  });
  it('Escape or the backdrop: no check, nothing drawn', async () => {
    const p = page({ deps: { fetchHomePlan: vi.fn(async () => ({ carrier: '', plan: '' })), openHomePlanDialog: vi.fn(async () => null) } });
    await p.tap({ simAct: 'find' });
    expect(p.deps.fetchConnectivity).not.toHaveBeenCalled();
    expect(p.drawn).toEqual([]);
    await p.tap({ simAct: 'find' });
    expect(p.deps.openHomePlanDialog).toHaveBeenCalledTimes(2);
  });
  it('a plan that cannot be saved stops there, with a word to the user', async () => {
    const p = page({ deps: {
      fetchHomePlan: vi.fn(async () => ({ carrier: '', plan: '' })), openHomePlanDialog: vi.fn(async () => ({ carrier: 'GOMO', plan: '' })),
      saveHomePlan: vi.fn(async () => ({ error: 'column does not exist' })),
    } });
    await p.tap({ simAct: 'find' });
    expect(p.deps.toast).toHaveBeenCalledWith('Plan not saved', 'warn');
    expect(p.deps.fetchConnectivity).not.toHaveBeenCalled();
  });
  it('a profile that cannot be read does not hold the check up', async () => {
    const p = page({ deps: { fetchHomePlan: vi.fn(async () => null) } });
    await p.tap({ simAct: 'find' });
    expect(p.deps.openHomePlanDialog).not.toHaveBeenCalled();
    expect(p.deps.fetchConnectivity).toHaveBeenCalledTimes(1);
  });
  it('a failed check shows the error, the daily limit its own state, and both are said', async () => {
    const failed = page({ deps: { fetchConnectivity: vi.fn(async () => ({ connectivity: null, error: 'failed' })) } });
    await failed.tap({ simAct: 'find' });
    expect(failed.drawn.map((d) => d.check)).toEqual(['checking', 'error']);
    expect(failed.onStored).not.toHaveBeenCalled();
    expect(failed.said).toEqual(['Checking SIM and data options', 'Check failed']);
    const limit = page({ deps: { fetchConnectivity: vi.fn(async () => ({ connectivity: null, error: 'limit' })) } });
    await limit.tap({ simAct: 'find' });
    expect(connectivityView(limit.id).check).toBe('limit');
    const down = page({ deps: { fetchConnectivity: vi.fn(async () => ({ connectivity: null, error: 'unavailable' })) } });
    await down.tap({ simAct: 'find' });
    expect(connectivityView(down.id).check).toBe('error');
  });
  it('keeps what a check stored before it stopped', async () => {
    const p = page({ deps: { fetchConnectivity: vi.fn(async () => ({ connectivity: block(), error: 'limit' })) } });
    await p.tap({ simAct: 'find' });
    expect(p.onStored).toHaveBeenCalledTimes(1);
    expect(p.drawn[1]).toMatchObject({ check: 'limit', stored: true });
  });
  it('a check that throws is a failed check', async () => {
    const p = page({ deps: { fetchConnectivity: vi.fn(async () => { throw new Error('boom'); }) } });
    await p.tap({ simAct: 'find' });
    expect(p.drawn.map((d) => d.check)).toEqual(['checking', 'error']);
  });
  it('a second tap while a check runs starts nothing', async () => {
    const gate = deferred();
    const p = page({ deps: { fetchConnectivity: vi.fn(() => gate.promise) } });
    const first = p.tap({ simAct: 'find' });
    await vi.waitFor(() => expect(p.deps.fetchConnectivity).toHaveBeenCalledTimes(1));
    await p.tap({ simAct: 'find' });
    await p.tap({ simAct: 'recheck' });
    await p.tap({ simAct: 'plan' });
    gate.resolve({ connectivity: block(), error: null });
    await first;
    expect(p.deps.fetchConnectivity).toHaveBeenCalledTimes(1);
    expect(p.deps.fetchHomePlan).toHaveBeenCalledTimes(1);
  });
});

describe('bindConnectivity: Check again and the home plan', () => {
  const withBlock = () => ({ id: `trip-${++serial}`, extras: { connectivity: block() } });
  it('Check again forces a check and asks nothing', async () => {
    const p = page({ trip: withBlock() });
    await p.tap({ simAct: 'recheck' });
    expect(p.deps.fetchHomePlan).not.toHaveBeenCalled();
    expect(p.deps.fetchConnectivity).toHaveBeenCalledWith(p.id, { force: true });
    expect(p.drawn.map((d) => d.check)).toEqual(['checking', null]);
  });
  it('Change opens the dialog with the stored plan, saves, and forces a check', async () => {
    const p = page({ trip: withBlock(), deps: { openHomePlanDialog: vi.fn(async () => ({ carrier: 'Singtel', plan: '' })) } });
    await p.tap({ simAct: 'plan' });
    expect(p.deps.openHomePlanDialog).toHaveBeenCalledWith({ carrier: 'GOMO', plan: '5G+ Value', first: false });
    expect(p.deps.saveHomePlan).toHaveBeenCalledWith({ carrier: 'Singtel', plan: '' });
    expect(p.deps.fetchConnectivity).toHaveBeenCalledWith(p.id, { force: true });
  });
  it('prefills from the block when the profile cannot be read', async () => {
    const p = page({ trip: withBlock(), deps: { fetchHomePlan: vi.fn(async () => null) } });
    await p.tap({ simAct: 'plan' });
    expect(p.deps.openHomePlanDialog).toHaveBeenCalledWith({ carrier: HOME.carrier, plan: HOME.plan, first: false });
  });
  it('Cancel changes nothing; a failed save stops before the check', async () => {
    const p = page({ trip: withBlock() });
    await p.tap({ simAct: 'plan' });
    expect(p.deps.saveHomePlan).not.toHaveBeenCalled();
    expect(p.deps.fetchConnectivity).not.toHaveBeenCalled();
    const bad = page({ trip: withBlock(), deps: { openHomePlanDialog: vi.fn(async () => ({ carrier: 'Singtel', plan: '' })), saveHomePlan: vi.fn(async () => ({ error: 'no' })) } });
    await bad.tap({ simAct: 'plan' });
    expect(bad.deps.toast).toHaveBeenCalledWith('Plan not saved', 'warn');
    expect(bad.deps.fetchConnectivity).not.toHaveBeenCalled();
  });
});

describe('bindConnectivity: a page drawn again while a check runs', () => {
  it('the new page shows Checking, and the answer reaches it, not the page that is gone', async () => {
    const gate = deferred();
    const trip = { id: `trip-${++serial}`, extras: {} };
    const old = page({ trip, deps: { fetchConnectivity: vi.fn(() => gate.promise) } });
    const running = old.tap({ simAct: 'find' });
    await vi.waitFor(() => expect(old.deps.fetchConnectivity).toHaveBeenCalledTimes(1));
    expect(connectivityView(trip.id).check).toBe('checking');
    const fresh = page({ trip });
    gate.resolve({ connectivity: block(), error: null });
    await running;
    expect(fresh.onStored).toHaveBeenCalledTimes(1);
    expect(fresh.drawn).toEqual([{ check: null, open: false, country: '', stored: true }]);
    expect(fresh.said).toEqual(['Options checked']);
    expect(old.onStored).not.toHaveBeenCalled();
    expect(old.drawn.map((d) => d.check)).toEqual(['checking']);
  });
  it('a page that was left hears nothing more, and the state is still kept for the next one', async () => {
    const gate = deferred();
    const controller = new AbortController();
    const p = page({ signal: controller.signal, deps: { fetchConnectivity: vi.fn(() => gate.promise) } });
    const running = p.tap({ simAct: 'find' });
    await vi.waitFor(() => expect(p.deps.fetchConnectivity).toHaveBeenCalledTimes(1));
    controller.abort();
    gate.resolve({ connectivity: null, error: 'failed' });
    await running;
    expect(p.drawn.map((d) => d.check)).toEqual(['checking']);
    expect(connectivityView(p.id).check).toBe('error');
  });
});
