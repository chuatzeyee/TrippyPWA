import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { panelHtml, panelModel } from './park-map.js';
import { rideList } from '../../supabase/functions/_shared/park-nav.mjs';
import { buildRoute } from '../lib/hud-route.js';
import { progress } from '../lib/hud-route-progress.js';

const load = (name) => JSON.parse(readFileSync(new URL(`../lib/fixtures-park/${name}.json`, import.meta.url), 'utf8'));
const rides = rideList(load('uss-children'), load('uss-live'));
const base = { rides, me: null, targetId: null, nav: 'idle', route: null, prog: null, geoWord: '', reasonWord: '', askedAt: 0 };
const gate = { lat: 1.2541, lng: 103.8239, accuracy: 8 };

describe('the panel of the rides map', () => {
  it('offers the shortest wait and every ride, shortest queue first', () => {
    const model = panelModel(base);
    expect(model.best.wait).toBe(Math.min(...rides.filter((r) => r.wait !== null).map((r) => r.wait)));
    expect(model.rows).toHaveLength(rides.length);
    expect(model.rows[0].away).toBe('');
    expect(panelModel({ ...base, me: gate }).rows[0].away).toMatch(/ m$| km$/);
    const html = panelHtml(base);
    expect(html).toContain('Shortest wait: ');
    expect(html).toContain('ThemeParks.wiki');
    expect(html).not.toMatch(/[\u2013\u2014\u00b7\u2022\u00d7]/);
  });

  it('says where a walk stands, as labelled facts', () => {
    const id = rides[0].id;
    const fact = (state) => Object.fromEntries(panelModel({ ...base, targetId: id, ...state }).facts);
    expect(fact({ nav: 'locating' }).Position).toBe('Reading');
    expect(fact({ nav: 'no-position', geoWord: 'Blocked in the browser' }).Position).toBe('Blocked in the browser');
    expect(fact({ nav: 'asking', me: gate }).Route).toBe('Asking');
    expect(fact({ nav: 'far', me: { lat: 1.35, lng: 103.99 } }).Away).toMatch(/km$/);
    expect(fact({ nav: 'signed-out' }).Route).toBe('Sign in to ask');
    expect(fact({ nav: 'refused', reasonWord: 'Busy' }).Route).toBe('Busy');
    expect(fact({ nav: 'arrived' }).Route).toBe('Arrived');
    expect(panelModel({ ...base, targetId: id, nav: 'refused' }).canReroute).toBe(true);
    expect(panelModel({ ...base, targetId: id, nav: 'asking' }).canReroute).toBe(false);
  });

  it('shows the turn to make, what is left and every step of a route', () => {
    const wire = { metres: 260, seconds: 200, line: [[1.2541, 103.8239], [1.2541, 103.8230], [1.2552, 103.8230]], steps: [{ kind: 'start', at: 0, name: '' }, { kind: 'right', at: 1, name: '<i>Main St</i>' }, { kind: 'arrive', at: 2, name: '' }] };
    const route = buildRoute(wire, { hasGlyph: () => true });
    const prog = progress(route, gate, null);
    const state = { ...base, targetId: rides[0].id, me: gate, nav: 'route', route, prog };
    const model = panelModel(state);
    expect(model.steps).toHaveLength(3);
    expect(model.steps[0].here).toBe(true);
    expect(model.facts.map(([key]) => key)).toEqual(['Ride', 'Queue', 'Right', 'To go']);
    const html = panelHtml(state);
    expect(html).not.toContain('<i>Main St</i>');
    expect(html).toContain('Reroute');
    expect(html).toContain('All rides');
  });
});
