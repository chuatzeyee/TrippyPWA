import { describe, it, expect } from 'vitest';
import { souvenirsHtml } from './souvenirs.js';

describe('souvenirsHtml', () => {
  const trip = (souvenirs, budget) => ({ extras: { souvenirs }, wizard_state: { budget: { souvenirs: budget } } });

  it('lists each idea with where to buy it and its price, escaped, and the budget when set', () => {
    const html = souvenirsHtml(trip([{ icon: '🍪', name: 'Kaya <jar>', where: 'Hiap Joo Bakery, Jalan Tan Hiok Nee', priceRange: 'RM 10 to 15', description: 'Packs well.' }, { name: '' }], 200), 'RM');
    expect(html).toContain('Kaya &lt;jar&gt;');
    expect(html).toContain('Where: Hiap Joo Bakery, Jalan Tan Hiok Nee');
    expect(html).toContain('RM 10 to 15');
    expect(html).toContain('Your souvenir budget: RM200 for the whole trip.');
    expect(html.match(/td-savings-tip"/g)).toHaveLength(1);
  });

  it('shows nothing without ideas, and no budget line without a budget', () => {
    expect(souvenirsHtml(trip(undefined, 0), 'RM')).toBe('');
    expect(souvenirsHtml(trip([{ name: 'Batik' }], 0), 'RM')).not.toContain('souvenir budget');
  });
});
