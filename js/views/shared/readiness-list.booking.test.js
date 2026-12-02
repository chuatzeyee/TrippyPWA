// readiness-list.js, spec 003: the Prep card's booking buttons, for the owner and editors only.
import { describe, it, expect } from 'vitest';
import { prepCardHtml } from './readiness-list.js';
import { ready, readinessOf } from '../fixtures/parts.js';
import { parseHtml, all, attr, textOf } from '../fixtures/checks/html-tree.js';
import { markupRules } from '../fixtures/checks/markup-rules.js';

const tree = (html) => {
  const { root, errors } = parseHtml(html);
  expect(errors).toEqual([]);
  expect(markupRules(root)).toEqual([]);
  return root;
};
const READINESS = readinessOf([
  ready('flights', 'todo', 'Not booked yet', 'Suggested direct flights.'),
  ready('stay', 'done', 'Booked', 'Casa da Ribeira, 3 nights.'),
  ready('entry', 'todo', 'Add your passport', ''),
  ready('reservations', 'todo', '1 to book', 'Harbour cruise.'),
]);

describe('prepCardHtml booking buttons', () => {
  it('none without canBook (viewers, shared links)', () => {
    expect(all(tree(prepCardHtml(READINESS)), '[data-book]')).toHaveLength(0);
  });
  it('one per bookable row without its own button, naming the section it opens; none on the entry row', () => {
    const root = tree(prepCardHtml(READINESS, { canBook: true }));
    const buttons = all(root, 'button[data-book="prep"]');
    expect(buttons.map((b) => attr(b, 'data-book-target'))).toEqual(['flights', 'accommodation', 'checklist']);
    expect(buttons.map(textOf)).toEqual(['Add a booking', 'Edit booking', 'Add a booking']);
    const entry = all(root, '.ui-prep-row[data-area="entry"]')[0];
    expect(all(entry, '[data-book]')).toHaveLength(0);
  });
});
