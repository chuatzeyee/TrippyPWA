import { describe, it, expect } from 'vitest';
import { phoneView, linkProblem } from './phone-view.js';

const status = (over = {}) => ({ linked: true, state: 'ready', syncing: false, syncFailed: false, tripTitle: 'Kyushu in spring', dayLine: 'Day 2 of 5', synced: '09:58', stored: 'full', ...over });
const facts = (view) => Object.fromEntries(view.rows.map((row) => [row.label, row.value]));

describe('phoneView', () => {
  it('before the plugin has started', () => {
    expect(phoneView(null)).toEqual({ rows: [{ label: 'Glasses', value: 'Starting' }], canRefresh: false, canUnlink: false });
  });

  it('linked with a trip', () => {
    const view = phoneView(status());
    expect(facts(view)).toEqual({ Glasses: 'Linked', Trip: 'Kyushu in spring', Day: 'Day 2 of 5', Synced: '09:58', 'Offline copy': 'Saved' });
    expect([view.canRefresh, view.canUnlink]).toEqual([true, true]);
  });

  it('not linked: one row and nothing to press', () => {
    expect(phoneView(status({ linked: false, state: 'not-linked', synced: '' }))).toEqual({ rows: [{ label: 'Glasses', value: 'Not linked' }], canRefresh: false, canUnlink: false });
  });

  it('a link the server no longer knows, no trip, a failed sync and a trimmed copy', () => {
    expect(facts(phoneView(status({ state: 'not-linked' }))).Glasses).toBe('Link turned off or reset');
    expect(facts(phoneView(status({ state: 'no-trip' }))).Trip).toBe('None upcoming');
    expect(facts(phoneView(status({ syncFailed: true }))).Sync).toBe('Failed');
    expect(facts(phoneView(status({ stored: 'trimmed' })))['Offline copy']).toBe('Saved, from today on');
    const syncing = phoneView(status({ syncing: true, state: 'not-linked', synced: '' }));
    expect(facts(syncing)).toEqual({ Glasses: 'Linked', Sync: 'Syncing' });
    expect(syncing.canRefresh).toBe(false);
  });

  it('words a refused link', () => {
    expect(linkProblem('empty')).toBe('Paste the link first');
    expect(linkProblem('host')).toBe('Not a Trippy calendar link');
    expect(linkProblem('anything')).toBe('Not a Trippy calendar link');
  });
});
