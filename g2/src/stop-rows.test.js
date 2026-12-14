// The facts of a Stop page as rows: which fact stands under the title, which mark each has, how
// they share lines and how the lines page. Invented trip, invented facts.
import { describe, it, expect } from 'vitest';
import { fakeMeasure } from './test-kit.js';
import { fitter } from './text-fit.js';
import { GAP } from './layout.js';
import { titleLines, placeLine, topOf, factItems, markedLines, pagesOf, wordLines, markOf, PER_PAGE } from './stop-rows.js';
import { winterAt, midMorning, longDay, factsOf } from './test-models.js';

const t = fitter(fakeMeasure);   // nine pixels a glyph
const ROOM = 528;                // 58 glyphs
const TITLE_ROOM = 320;          // 35 glyphs
const pair = (key, value, label = key) => ({ key, label, value });
const stop = (over = {}) => ({ key: 'stop:x', mark: 'place', big: '10:00', pill: 'In 5 min', word: '', passed: false, title: 'Tea house', length: '', where: '', pairs: [], ...over });
const rows = (facts, room = ROOM, titleRoom = TITLE_ROOM) => markedLines(t, factItems(t, facts, topOf(t, facts, titleRoom)), room);
const words = (lines) => lines.map((line) => line.words);

describe('the title', () => {
  it('stands on one line or two, and one too long for two ends at a whole word and is kept whole', () => {
    expect(titleLines(t, 'Matsumoto Castle', TITLE_ROOM)).toEqual({ lines: ['Matsumoto Castle'], cut: '' });
    expect(titleLines(t, 'Nakamachi Kura Storehouse Street of the old town', TITLE_ROOM)).toEqual({ lines: ['Nakamachi Kura Storehouse', 'Street of the old town'], cut: '' });
    const long = 'Jigokudani Snow Monkey Park Visitor Centre and the long forest path to the pools';
    const cut = titleLines(t, long, TITLE_ROOM);
    expect(cut.lines).toEqual(['Jigokudani Snow Monkey Park Visitor', 'Centre and the long forest path']);
    expect(cut.cut).toBe(long);
    for (const line of cut.lines) expect(fakeMeasure.width(line)).toBeLessThanOrEqual(TITLE_ROOM);
    expect(titleLines(t, '', TITLE_ROOM)).toEqual({ lines: ['Stop'], cut: '' });
  });
});

describe('a title of two lines', () => {
  it('breaks where its two lines are most alike, so no word is left alone on the second', () => {
    // Filled line by line it would read "Matsumoto Castle keep and the old" over "museum".
    expect(titleLines(t, 'Matsumoto Castle keep and the old museum', TITLE_ROOM).lines).toEqual(['Matsumoto Castle keep', 'and the old museum']);
    expect(titleLines(t, 'Matsumoto Castle keep and museum', TITLE_ROOM).lines).toEqual(['Matsumoto Castle keep and museum']);
    expect(titleLines(t, 'Matsumoto Castle keep and museum', 200).lines).toEqual(['Matsumoto Castle', 'keep and museum']);
    for (const line of titleLines(t, 'Matsumoto Castle keep and the old museum', TITLE_ROOM).lines) expect(fakeMeasure.width(line)).toBeLessThanOrEqual(TITLE_ROOM);
  });

  it('keeps the one break there is when no other fits, and a word too wide for a line is cut as before', () => {
    // 33 glyphs and 29: the second word can stand on neither line with the first.
    const only = 'Shin-Hotaka-Ropeway-Upper-Station Observation-Deck-And-Footbath';
    expect(titleLines(t, only, TITLE_ROOM).lines).toEqual(['Shin-Hotaka-Ropeway-Upper-Station', 'Observation-Deck-And-Footbath']);
    const unbroken = 'Jigokudanisnowmonkeyparkvisitorcentreandmore';
    expect(titleLines(t, unbroken, TITLE_ROOM).lines).toEqual(t.wrap(unbroken, TITLE_ROOM));
    expect(titleLines(t, unbroken, TITLE_ROOM).lines).toHaveLength(2);
  });

  it('leaves a title cut after two lines as it was: the first line full, the second ended at a whole word', () => {
    const long = 'Jigokudani Snow Monkey Park Visitor Centre and the long forest path to the pools';
    expect(titleLines(t, long, TITLE_ROOM).lines).toEqual(['Jigokudani Snow Monkey Park Visitor', 'Centre and the long forest path']);
  });
});

describe('the place line', () => {
  it('is the venue before the address, the name of a stay, the item of a deadline, the operator of a ride', () => {
    expect(placeLine(t, stop({ pairs: [pair('address', '1 Hill Road'), pair('venue', 'Kobayashi Soba')] }))).toEqual({ key: 'venue', value: 'Kobayashi Soba' });
    expect(placeLine(t, stop({ pairs: [pair('tips', 'Cash only'), pair('address', '1 Hill Road')] }))).toEqual({ key: 'address', value: '1 Hill Road' });
    expect(placeLine(t, stop({ pairs: [pair('address', '2-1 Ote'), pair('name', 'Castle View Hotel')] }))).toEqual({ key: 'name', value: 'Castle View Hotel' });
    expect(placeLine(t, stop({ pairs: [pair('item', 'Crater shuttle'), pair('day', '3, Fri 12 Mar')] }))).toEqual({ key: 'item', value: 'Crater shuttle' });
    expect(placeLine(t, factsOf(midMorning(), 'train:b2'))).toEqual({ key: 'operator', value: 'JR Central' });
    expect(placeLine(t, factsOf(midMorning(), 'checkin:1'))).toEqual({ key: 'name', value: 'Matsumoto Castle View Hotel' });
  });

  it('is where the bags go for a luggage arrival, and nothing for a row with none of these', () => {
    const arrives = winterAt('2027-02-10', '09:00');
    expect(placeLine(t, factsOf(arrives, 'arrive:0'))).toEqual({ key: 'to', value: 'Matsumoto Castle View Hotel' });
    // Sending: the hotel it leaves from is a fact below, not the place of the row.
    expect(placeLine(t, factsOf(midMorning(), 'send:0'))).toEqual({ key: '', value: '' });
    expect(placeLine(t, stop({ pairs: [pair('tips', 'Cash only')] }))).toEqual({ key: '', value: '' });
    expect(placeLine(t, stop())).toEqual({ key: '', value: '' });
  });

  it('is said under a title of one line when it fits whole, and stays a fact otherwise', () => {
    const facts = stop({ pairs: [pair('venue', 'Kobayashi Soba'), pair('tips', 'Cash only')] });
    expect(topOf(t, facts, TITLE_ROOM)).toEqual({ title: ['Tea house'], cut: '', said: { key: 'venue', value: 'Kobayashi Soba' } });
    expect(words(rows(facts))).toEqual(['Cash only']);
    // A title of two lines leaves no line for it.
    const two = { ...facts, title: 'Nakamachi Kura Storehouse Street of the old town' };
    expect(topOf(t, two, TITLE_ROOM).said).toEqual({ key: '', value: '' });
    expect(words(rows(two))).toEqual(['Kobayashi Soba', 'Cash only']);
    // A place wider than the column is not cut there: it stays below, whole.
    const wide = stop({ pairs: [pair('address', '1163 Hirao, Yamanouchi, Shimotakai District, Nagano')] });
    expect(topOf(t, wide, TITLE_ROOM).said.key).toBe('');
    expect(words(rows(wide))).toEqual(['1163 Hirao, Yamanouchi, Shimotakai District, Nagano']);
  });
});

describe('the facts', () => {
  it('never show the time or the ride pair: how long it takes stands first, under the clock', () => {
    const facts = stop({ length: 'About 45 min', pairs: [pair('time', '10:00, About 45 min', 'Time'), pair('tips', 'Cash only', 'Tips')] });
    const items = factItems(t, facts, topOf(t, facts, TITLE_ROOM));
    expect(items.map((item) => [item.key, item.label, item.value, item.mark])).toEqual([['length', 'Time', 'About 45 min', 'clock'], ['tips', 'Tips', 'Cash only', 'tip']]);
    const ride = factsOf(midMorning(), 'train:b2');
    const made = factItems(t, ride, topOf(t, ride, TITLE_ROOM));
    expect(made.map((item) => item.key)).toEqual(['length', 'state', 'seats']);
    expect(made[0]).toMatchObject({ label: 'Ride', value: 'About 50 min', mark: 'clock' });
    // Without a length there is no clock line.
    expect(factItems(t, stop(), topOf(t, stop(), TITLE_ROOM))).toEqual([]);
  });

  it('has a mark for every key, and the plain dot with its label word for a key it does not know', () => {
    const marks = {
      length: 'clock', booking: 'ticket', state: 'ticket', seats: 'ticket', reference: 'ticket', venue: 'place', address: 'place', to: 'place',
      gettingThere: 'way', tips: 'tip', notes: 'note', operator: 'ride', via: 'ahead', fare: 'money', cost: 'money', name: 'stay', nights: 'night',
      sendBy: 'bookby', send: 'bookby', arrives: 'bookby', day: 'bookby', item: 'bookby', from: 'from', carrier: 'luggage', step1: 'one', step2: 'two',
    };
    expect(Object.fromEntries(Object.keys(marks).map((key) => [key, markOf(key)]))).toEqual(marks);
    expect([markOf('platform'), markOf(''), markOf(undefined)]).toEqual(['fact', 'fact', 'fact']);
    const lines = rows(stop({ pairs: [pair('platform', '6', 'Platform'), pair('tips', 'Cash only', 'Tips')] }));
    expect(lines).toEqual([{ mark: 'fact', head: true, words: 'Platform 6' }, { mark: 'tip', head: true, words: 'Cash only' }]);
  });

  it('a date and a way keep their word before the value, and nights read as a count', () => {
    const lines = rows(stop({ pairs: [
      pair('sendBy', 'Sat 12 Dec, 08:30', 'Send by'), pair('via', 'Shiojiri', 'Via'), pair('arrives', 'Sun 13 Dec', 'Arrives'), pair('day', '3, Fri 12 Mar', 'Day'),
      pair('nights', '2', 'Nights'), pair('carrier', 'Yamato', 'Carrier'),
    ] }));
    expect(lines).toEqual([
      { mark: 'bookby', head: true, words: `Send by Sat 12 Dec, 08:30${GAP}Arrives Sun 13 Dec` },
      { mark: 'bookby', head: true, words: 'Day 3, Fri 12 Mar' },
      { mark: 'ahead', head: true, words: 'Via Shiojiri' },
      { mark: 'night', head: true, words: '2 nights' },
      { mark: 'luggage', head: true, words: 'Yamato' },
    ]);
    expect(words(rows(stop({ pairs: [pair('send', 'Sat 12 Dec', 'Send')] })))).toEqual(['Send Sat 12 Dec']);
    expect(words(rows(stop({ pairs: [pair('nights', '1', 'Nights')] })))).toEqual(['1 night']);
  });

  it('facts with one mark stand together and share a line while it fits; a value that wraps shares with nothing', () => {
    const ticket = [pair('state', 'Booked'), pair('operator', 'JR Central'), pair('seats', 'No reservation', 'Seats'), pair('reference', 'SN-0412')];
    // The seat fact keeps its word: "Booked" beside a bare "No reservation" would read as a contradiction.
    expect(rows(stop({ pairs: ticket }))).toEqual([
      { mark: 'ticket', head: true, words: `Booked${GAP}Seats No reservation${GAP}SN-0412` },
    ]);
    // With a title of two lines the operator is a fact too, after the ticket line its group started.
    expect(words(rows(stop({ title: 'Nakamachi Kura Storehouse Street of the old town', pairs: ticket })))).toEqual([`Booked${GAP}Seats No reservation${GAP}SN-0412`, 'JR Central']);
    // A narrower room splits the line where it would pass it.
    expect(words(rows(stop({ pairs: ticket }), 270))).toEqual([`Booked${GAP}Seats No reservation`, 'SN-0412']);
    const long = 'The gallery upstairs closes at 17:30, and the last pour of the seasonal brew is a quarter of an hour before that';
    const lines = rows(stop({ pairs: [pair('notes', 'Front desk'), pair('notes', long), pair('notes', 'Cash')] }));
    expect(lines.map((line) => [line.head, line.words.length <= 58])).toEqual([[true, true], [true, true], [false, true], [true, true]]);
    expect(lines[0].words).toBe('Front desk');
    expect(lines.slice(1, 3).map((line) => line.words).join(' ')).toBe(long);
    expect(lines[3].words).toBe('Cash');
    for (const line of lines) expect(fakeMeasure.width(line.words)).toBeLessThanOrEqual(ROOM);
  });

  it('a title cut after two lines is the first fact, whole, under the mark of its kind; an uncut one adds nothing', () => {
    const model = longDay();
    const facts = factsOf(model, 'stop:d3');
    const top = topOf(t, facts, TITLE_ROOM);
    expect(top.cut).toBe('Jigokudani Snow Monkey Park Visitor Centre and the long forest path to the pools');
    const lines = rows(facts);
    expect(lines.slice(0, 2)).toEqual([
      { mark: 'place', head: true, words: 'Jigokudani Snow Monkey Park Visitor Centre and the long' },
      { mark: 'place', head: false, words: 'forest path to the pools' },
    ]);
    expect(factItems(t, facts, top)[0]).toMatchObject({ key: 'title', label: 'Stop', mark: 'place' });
    expect(rows(factsOf(model, 'stop:d10'))).toEqual([]);
  });

  it('a pair with nothing to say has no line', () => {
    expect(rows(stop({ pairs: [pair('address', '   '), pair('tips', 'Cash only'), pair('notes', null)] }))).toEqual([{ mark: 'tip', head: true, words: 'Cash only' }]);
  });
});

describe('the pages of the facts', () => {
  const line = (mark, head, text) => ({ mark, head, words: text });
  const fact = (mark, count) => Array.from({ length: count }, (unused, i) => line(mark, i === 0, `${mark} ${i}`));

  it('hold four lines each, and no facts give one empty page', () => {
    expect(PER_PAGE).toBe(4);
    expect(pagesOf([])).toEqual([[]]);
    const five = ['a', 'b', 'c', 'd', 'e'].flatMap((mark) => fact(mark, 1));
    expect(pagesOf(five).map((page) => page.map((entry) => entry.words))).toEqual([['a 0', 'b 0', 'c 0', 'd 0'], ['e 0']]);
  });

  it('a fact of up to four lines is never split: it moves whole to the next page', () => {
    const pages = pagesOf([...fact('a', 1), ...fact('b', 1), ...fact('c', 3), ...fact('d', 1)]);
    expect(pages.map((page) => page.map((entry) => entry.words))).toEqual([['a 0', 'b 0'], ['c 0', 'c 1', 'c 2', 'd 0']]);
  });

  it('a longer fact flows on, and the first line of every page shows its mark', () => {
    const pages = pagesOf([...fact('a', 1), ...fact('b', 6), ...fact('c', 1)]);
    expect(pages.map((page) => page.map((entry) => entry.words))).toEqual([['a 0', 'b 0', 'b 1', 'b 2'], ['b 3', 'b 4', 'b 5', 'c 0']]);
    expect(pages.map((page) => page[0].head)).toEqual([true, true]);
    expect(pages[1][0]).toEqual({ mark: 'b', head: true, words: 'b 3' });
    expect(pages[1][1].head).toBe(false);
  });
});

describe('the facts in words, for a page with no picture', () => {
  it('one pair a line with its label word, no grouping, the nights as a number, a wrapped value under a blank label', () => {
    const facts = stop({ length: 'About 45 min', title: 'Jigokudani Snow Monkey Park Visitor Centre and the long forest path to the pools where the macaques sit in winter', pairs: [
      pair('time', '10:00, About 45 min', 'Time'), pair('state', 'Booked', 'State'), pair('seats', 'No reservation', 'Seats'), pair('nights', '2', 'Nights'),
      pair('notes', 'The steep stairs take about 40 minutes when it is busy, and bags stay at the gate', 'Notes'),
    ] });
    const lines = wordLines(t, factItems(t, facts, topOf(t, facts, 420)), 420, 124);
    expect(lines.map((entry) => entry.label)).toEqual(['Stop', '', '', 'Time', 'State', 'Seats', 'Nights', 'Notes', '']);
    expect(lines.slice(0, 3).map((entry) => entry.words).join(' ')).toBe(facts.title);
    expect(lines.slice(3, 7).map((entry) => entry.words)).toEqual(['About 45 min', 'Booked', 'No reservation', '2']);
    for (const entry of lines) expect(fakeMeasure.width(entry.words)).toBeLessThanOrEqual(420);
    const ride = factsOf(midMorning(), 'train:b2');
    expect(wordLines(t, factItems(t, ride, topOf(t, ride, 420)), 420, 124)[0]).toEqual({ label: 'Ride', words: 'About 50 min', head: true });
  });

  it('pages like the marked lines: a fact of up to a page moves whole to the next page', () => {
    const facts = stop({ pairs: [
      pair('state', 'Booked', 'State'), pair('seats', 'No reservation', 'Seats'), pair('tips', 'Cash only', 'Tips'),
      pair('notes', 'The steep stairs take about 40 minutes when it is busy, and bags stay at the gate until the last bus of the day has gone', 'Notes'),
    ] });
    const pages = pagesOf(wordLines(t, factItems(t, facts, topOf(t, facts, 420)), 420, 124));
    expect(pages.map((shown) => shown.map((entry) => entry.label))).toEqual([['State', 'Seats', 'Tips'], ['Notes', '', '']]);
  });
});
