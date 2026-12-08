// What a user may write to their own profile row (js/data/profile-repository.js): the editable
// columns and nothing else, always under their own id.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const h = vi.hoisted(() => ({ user: { id: 'user-1' }, calls: [], upsert: null, error: vi.fn() }));

vi.mock('../lib/logger.js', () => ({ logger: { error: h.error, warn: vi.fn(), info: vi.fn() } }));
vi.mock('../lib/supabase.js', () => ({
  getUser: () => h.user,
  supabase: { from: (table) => ({ upsert: async (row) => { h.calls.push([table, row]); return h.upsert(); } }) },
}));

const { updateProfile } = await import('./profile-repository.js');

const EDITABLE = {
  display_name: 'Avery', avatar_url: 'https://example.test/a.png', home_city: 'Singapore', home_country: 'Singapore', home_flag: 'sg',
  is_nomad: false, home_currency: 'SGD', home_currency_symbol: 'S$', nationality: 'sg', onboarding_complete: true,
  home_carrier: 'GOMO', home_plan: '5G+ Value',
};

beforeEach(() => {
  h.user = { id: 'user-1' };
  h.calls = [];
  h.error.mockReset();
  h.upsert = () => ({ error: null });
});

describe('updateProfile', () => {
  it('writes the mobile carrier and plan at home', async () => {
    expect(await updateProfile({ home_carrier: 'GOMO', home_plan: '5G+ Value' })).toEqual({ error: null });
    expect(h.calls).toEqual([['profiles', { home_carrier: 'GOMO', home_plan: '5G+ Value', id: 'user-1' }]]);
  });
  it('writes an empty carrier and plan, which is how they are cleared', async () => {
    await updateProfile({ home_carrier: '', home_plan: '' });
    expect(h.calls[0][1]).toEqual({ home_carrier: '', home_plan: '', id: 'user-1' });
  });
  it('writes only the editable columns: these twelve, and never the id, the role, the prefs or a made-up one', async () => {
    await updateProfile({ ...EDITABLE, id: 'someone-else', role: 'admin', prefs: { theme: 'dark' }, created_at: 'now', home_roaming: 'x' });
    expect(h.calls[0][1]).toEqual({ ...EDITABLE, id: 'user-1' });
    expect(Object.keys(h.calls[0][1]).sort()).toEqual([...Object.keys(EDITABLE), 'id'].sort());
  });
  it('writes just the id when nothing is given', async () => {
    await updateProfile(null);
    expect(h.calls[0][1]).toEqual({ id: 'user-1' });
  });
  it('returns the message of a failed write and logs it', async () => {
    h.upsert = () => ({ error: { message: 'column profiles.home_carrier does not exist' } });
    expect(await updateProfile({ home_carrier: 'GOMO' })).toEqual({ error: 'column profiles.home_carrier does not exist' });
    expect(h.error).toHaveBeenCalledWith('profile', 'Profile update failed', { error: 'column profiles.home_carrier does not exist' });
  });
  it('writes nothing without a signed-in user', async () => {
    h.user = null;
    expect(await updateProfile({ home_carrier: 'GOMO' })).toEqual({ error: 'Not authenticated' });
    expect(h.calls).toEqual([]);
  });
});

describe('the mobile plan columns, until migration 028 is known to be applied everywhere', () => {
  const read = (path) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
  // A read that names a missing column fails whole, and these two reads run at every start.
  it.each(['../main.js', './profile-cache.js'])('are not named in %s', (path) => {
    expect(read(path)).not.toMatch(/home_carrier|home_plan/);
  });
});
