// callGemini is shared by itinerary generation (needs `days`) and by chat edits /
// alternatives (other shapes). Regression: chat replies were rejected as an
// "incomplete itinerary", so chat never worked.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callGemini } from './generation.ts';

const geminiReply = (obj) => new Response(JSON.stringify({
  candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] }, finishReason: 'STOP' }],
}), { status: 200 });

afterEach(() => vi.unstubAllGlobals());

describe('callGemini', () => {
  it('accepts a chat patch when requireDays is false', async () => {
    vi.stubGlobal('fetch', async () => geminiReply({ reply: 'Added a night walk.', edits: [] }));
    const r = await callGemini('p', 's', {}, 'k', 'm', 8000, false);
    expect(r.error).toBeNull();
    expect(r.data.reply).toBe('Added a night walk.');
  });

  it('still requires days for itinerary generation by default', async () => {
    vi.stubGlobal('fetch', async () => geminiReply({ reply: 'x', edits: [] }));
    expect((await callGemini('p', 's', {}, 'k', 'm')).error).toBe('Gemini m returned incomplete itinerary');
    vi.stubGlobal('fetch', async () => geminiReply({ days: [{ dayNumber: 1 }] }));
    expect((await callGemini('p', 's', {}, 'k', 'm')).error).toBeNull();
  });
});

import { dedupeFoodVenues, summarizePriorDays, geminiGenerationConfig, accommodationVenues } from './generation.ts';

const act = (venueName, category = 'food') => ({ venueName, category, title: venueName });
const dbAct = (venue_name, category = 'food') => ({ venue_name, category, title: venue_name });

describe('dedupeFoodVenues', () => {
  it('drops only the repeated meal and keeps the day', () => {
    const data = { days: [{ dayNumber: 5, activities: [act('Museum', 'culture'), act('Daruma Honten'), act('Soup Curry Garaku')] }] };
    const prior = [{ day_number: 1, activities: [dbAct('Daruma Honten')] }];
    const issues = dedupeFoodVenues(data, prior);
    expect(issues).toHaveLength(1);
    expect(data.days).toHaveLength(1);
    expect(data.days[0].activities.map(a => a.venueName)).toEqual(['Museum', 'Soup Curry Garaku']);
  });

  it('lets meals at the traveller\'s own hotel repeat', () => {
    const data = { days: [{ dayNumber: 5, activities: [act('Takinoyu Ryokan')] }] };
    const prior = [{ day_number: 4, activities: [dbAct('Takinoyu Ryokan')] }];
    expect(dedupeFoodVenues(data, prior, ['Takinoyu Ryokan'])).toEqual([]);
    expect(data.days[0].activities).toHaveLength(1);
  });

  it('keeps different non-Latin venue names apart', () => {
    const data = { days: [{ dayNumber: 2, activities: [act('すし善'), act('だるま')] }] };
    expect(dedupeFoodVenues(data, [{ day_number: 1, activities: [dbAct('だるま 本店')] }])).toEqual([]);
    expect(data.days[0].activities).toHaveLength(2);
  });

  it('cuts the chunk at a day that was only repeats, so later days keep their dates', () => {
    const data = { days: [
      { dayNumber: 2, activities: [act('C')] },
      { dayNumber: 3, activities: [act('A'), act('A')] },
      { dayNumber: 4, activities: [act('B')] },
    ] };
    dedupeFoodVenues(data, [{ day_number: 1, activities: [dbAct('A')] }]);
    expect(data.days.map(d => d.dayNumber)).toEqual([2]);
  });
});

describe('summarizePriorDays', () => {
  it('lists every food venue, including dinners late in a packed day', () => {
    const acts = Array.from({ length: 12 }, (_, i) => dbAct(`Stop ${i}`, i === 11 ? 'dinner' : 'culture'));
    const text = summarizePriorDays([{ day_number: 1, title: 'Arrive', activities: acts }]);
    expect(text).toContain('Stop 11');
    expect(text).toMatch(/ALREADY USED[^\n]*Stop 11/);
  });
});

describe('accommodationVenues', () => {
  it('collects hotel names and a pre-booked address', () => {
    expect(accommodationVenues({ accommodation: [{ name: 'Hotel A' }, {}] }, { accommodation: { hotelAddress: '1 Main St' } }))
      .toEqual(['Hotel A', '1 Main St']);
    expect(accommodationVenues(null, {})).toEqual([]);
  });
});

describe('Gemini 3.x request', () => {
  it('sends thinkingLevel low and no temperature for Flash, nothing extra for Flash-Lite', () => {
    const flash = geminiGenerationConfig('gemini-3.6-flash', { type: 'object' }, 40000);
    expect(flash.thinkingConfig).toEqual({ thinkingLevel: 'low' });
    expect(flash).not.toHaveProperty('temperature');
    expect(flash.responseJsonSchema).toEqual({ type: 'object' });
    const lite = geminiGenerationConfig('gemini-3.5-flash-lite', {}, 40000);
    expect(lite).not.toHaveProperty('thinkingConfig');
  });

  it('joins answer parts, skips thought parts and keeps the key out of the URL', async () => {
    let seen;
    vi.stubGlobal('fetch', async (url, init) => {
      seen = { url, init };
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [
        { text: 'thinking...', thought: true }, { text: '{"days":[{"dayNumber":1,' }, { text: '"activities":[]}]}' },
      ] }, finishReason: 'STOP' }] }), { status: 200 });
    });
    const r = await callGemini('p', 's', {}, 'secret-key', 'gemini-3.6-flash');
    expect(r.error).toBeNull();
    expect(r.data.days).toHaveLength(1);
    expect(seen.url).not.toContain('secret-key');
    expect(seen.init.headers['x-goog-api-key']).toBe('secret-key');
  });
});

import { parseItineraryJson, validateItinerary, toDbDays, sanitizeDbDays } from './generation.ts';

describe('parseItineraryJson', () => {
  it('parses a complete reply as is', () => {
    expect(parseItineraryJson('{"days":[{"dayNumber":1}]}')).toEqual({ data: { days: [{ dayNumber: 1 }] }, salvaged: false });
  });

  it('keeps the complete days of a reply cut off mid-day', () => {
    const cut = '{"tripTitle":"Sapporo","days":[{"dayNumber":1,"activities":[{"title":"a \\"quoted\\" {brace}"}]},{"dayNumber":2,"activities":[]},{"dayNumber":3,"activities":[{"title":"Lun';
    const r = parseItineraryJson(cut);
    expect(r.salvaged).toBe(true);
    expect(r.data.days.map(d => d.dayNumber)).toEqual([1, 2]);
    expect(r.data.days[0].activities[0].title).toBe('a "quoted" {brace}');
  });

  it('returns null when no day survives', () => {
    expect(parseItineraryJson('{"days":[{"dayNumber":1,"activ')).toBeNull();
    expect(parseItineraryJson('not json')).toBeNull();
  });

  it('salvages through callGemini and says so', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [
      { text: '{"days":[{"dayNumber":1,"activities":[{"title":"x"}]},{"dayNumber":2,"activit' },
    ] }, finishReason: 'MAX_TOKENS' }] }), { status: 200 }));
    const r = await callGemini('p', 's', {}, 'k', 'gemini-3.6-flash');
    expect(r.error).toBeNull();
    expect(r.data.days).toHaveLength(1);
    expect(r.note).toMatch(/cut-off.*MAX_TOKENS/);
  });
});

describe('validateItinerary', () => {
  it('keeps only the complete days before the first gap', () => {
    const data = { days: [{ activities: [1] }, { activities: [] }, { activities: [1] }] };
    expect(validateItinerary(data, 3).fatal).toBe(false);
    expect(data.days).toHaveLength(1);
  });
});

describe('save-safe activity values', () => {
  it('coerces values replace_itinerary would reject', () => {
    const [day] = toDbDays({ days: [{ dayNumber: 1, activities: [
      { title: 'a', durationMinutes: 90.5, sortOrder: '2', costAmount: '1,000', latitude: 95.2, longitude: '141.35' },
      { title: 'b', durationMinutes: '', sortOrder: null, costAmount: -5, latitude: [43.06, 43.07], longitude: null },
    ] }] }, 'JPY');
    expect(day.activities[0]).toMatchObject({ duration_minutes: 91, sort_order: 2, cost_amount: 1000, latitude: null, longitude: 141.35 });
    expect(day.activities[1]).toMatchObject({ duration_minutes: 60, sort_order: 1, cost_amount: 0, latitude: 43.06, longitude: null });
  });

  it('heals days accumulated before the fix', () => {
    const [day] = sanitizeDbDays([{ activities: [{ duration_minutes: '45.4', sort_order: 'x', cost_amount: 3e12 }] }]);
    expect(day.activities[0]).toMatchObject({ duration_minutes: 45, sort_order: 0, cost_amount: 2147483647 });
  });

  it('tags 503 as retryable and 429 as rate-limited', async () => {
    vi.stubGlobal('fetch', async () => new Response('busy', { status: 503 }));
    expect((await callGemini('p', 's', {}, 'k', 'm')).error).toMatch(/\[retryable\]$/);
    vi.stubGlobal('fetch', async () => new Response('quota', { status: 429 }));
    expect((await callGemini('p', 's', {}, 'k', 'm')).error).toMatch(/\[rate-limited\]$/);
  });
});

describe('wrapped replies', () => {
  it('accepts an itinerary wrapped one level deep', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"itinerary":{"days":[{"dayNumber":1,"activities":[{"title":"x"}]}]}}' }, finish_reason: 'stop' }] }), { status: 200 }));
    const { callMistral } = await import('./generation.ts');
    const r = await callMistral('p', 's', {}, 'k');
    expect(r.error).toBeNull();
    expect(r.data.days).toHaveLength(1);
  });
});

import { shortDayTitle } from './generation.ts';
describe('shortDayTitle', () => {
  it('keeps short titles and trims long ones to their leading parts', () => {
    expect(shortDayTitle('Otaru canal day')).toBe('Otaru canal day');
    expect(shortDayTitle('Arrival in Snowy Sapporo & Evening Ryokan Relaxation')).toBe('Arrival in Snowy Sapporo');
    expect(shortDayTitle('Winter Art, Coffee & Jazz Bars Tonight')).toBe('Winter Art & Coffee');
    expect(shortDayTitle('Subterranean Tunnels Underneath The Whole City Centre')).toBe('Subterranean Tunnels');
    expect(shortDayTitle('Subterranean Tunnels Underneath The Whole City Centre').length).toBeLessThanOrEqual(30);
  });
});

describe('elders and souvenirs in the prompt', () => {
  const ws = { destination: { name: 'Johor Bahru', currencyCode: 'MYR', currencySymbol: 'RM' }, dates: { start: '2026-12-04', end: '2026-12-05' }, travelers: 2 };

  it('plans gently for elders and asks for souvenirs within the budget', async () => {
    const { buildPromptAndSchema, buildExtras } = await import('./generation.ts');
    const { prompt, geminiSchema } = buildPromptAndSchema({ ...ws, elders: true, budget: { dailyAmount: 200, souvenirs: 150 } }, { includeExtras: true });
    expect(prompt).toContain('TRAVELLING WITH ELDERS');
    expect(prompt).toContain('souvenir budget is RM150 for the whole trip');
    expect(geminiSchema.properties.souvenirs.items.required).toContain('where');
    expect(buildExtras({ souvenirs: [{ name: 'Kaya' }] }, 'gemini').souvenirs).toEqual([{ name: 'Kaya' }]);
  });

  it('plans for children by age when asked, and says nothing of them otherwise', async () => {
    const { buildPromptAndSchema } = await import('./generation.ts');
    const withKids = buildPromptAndSchema({ ...ws, children: true, childAges: ['under5', 'teens', 'made-up'] }, { includeExtras: true }).prompt;
    expect(withKids).toContain('TRAVELLING WITH CHILDREN (ages under 5, 13 to 17)');
    expect(withKids).toContain('nap after lunch');
    expect(withKids).toContain('For teenagers');
    expect(withKids).not.toContain('made-up');
    const noAges = buildPromptAndSchema({ ...ws, children: true }, { includeExtras: true }).prompt;
    expect(noAges).toContain('TRAVELLING WITH CHILDREN:');
    expect(buildPromptAndSchema({ ...ws, childAges: ['under5'] }, { includeExtras: true }).prompt).not.toContain('CHILDREN');
  });

  it('asks for a theme park day by its official name only when Theme Parks is an interest', async () => {
    const { buildPromptAndSchema } = await import('./generation.ts');
    const withParks = buildPromptAndSchema({ ...ws, style: { activities: ['Theme Parks', 'Markets'] } }, { includeExtras: true }).prompt;
    expect(withParks).toContain('THEME PARKS: the traveller wants theme parks');
    expect(withParks).toContain('official name');
    expect(buildPromptAndSchema({ ...ws, style: { activities: ['Markets', 'Nature'] } }, { includeExtras: true }).prompt).not.toContain('THEME PARKS');
  });

  it('leaves elders out when not asked, and asks for a range of prices without a budget', async () => {
    const { buildPromptAndSchema } = await import('./generation.ts');
    const { prompt } = buildPromptAndSchema(ws, { includeExtras: true });
    expect(prompt).not.toContain('TRAVELLING WITH ELDERS');
    expect(prompt).toContain('Cover a range of prices');
    expect(buildPromptAndSchema(ws, { dayFrom: 2, dayTo: 2, includeExtras: false }).prompt).not.toContain('Include "souvenirs"');
  });
});

import { callGeminiChain, GEMINI_MODEL_CHAIN, resetModelCooldowns } from './generation.ts';
describe('callGeminiChain (one resilient caller for every Gemini feature)', () => {
  const ok = (model) => ({ data: { model }, error: null });
  const busy = (model) => ({ data: null, error: `Gemini ${model} 503: This model is currently experiencing high demand` });
  const make = (answers) => { const seen = []; return { seen, call: async (_p, _s, _sc, _k, model) => { seen.push(model); return answers[model]?.(model) ?? ok(model); } }; };
  beforeEach(() => resetModelCooldowns());

  it('the chain is Flash, then two Flash-Lite generations', () => {
    expect(GEMINI_MODEL_CHAIN).toEqual(['gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite']);
  });
  it('uses the first model that answers', async () => {
    const { seen, call } = make({ 'gemini-3.6-flash': busy });
    const r = await callGeminiChain('p', 's', {}, 'k', { call });
    expect(r).toMatchObject({ data: { model: 'gemini-3.5-flash-lite' }, model: 'gemini-3.5-flash-lite' });
    expect(seen).toEqual(['gemini-3.6-flash', 'gemini-3.5-flash-lite']);
  });
  it('a busy model goes to the back of the line for a while, so the next call does not wait on it', async () => {
    const first = make({ 'gemini-3.6-flash': busy });
    await callGeminiChain('p', 's', {}, 'k', { call: first.call });
    const next = make({});
    await callGeminiChain('p', 's', {}, 'k', { call: next.call });
    expect(next.seen[0]).toBe('gemini-3.5-flash-lite');
  });
  it('every model failing gives every reason, and a quota or timeout also cools a model down', async () => {
    const { call } = make({
      'gemini-3.6-flash': () => ({ data: null, error: 'Gemini gemini-3.6-flash request timed out' }),
      'gemini-3.5-flash-lite': () => ({ data: null, error: 'Gemini gemini-3.5-flash-lite 429: quota' }),
      'gemini-2.5-flash-lite': () => ({ data: null, error: 'Gemini gemini-2.5-flash-lite returned unparseable JSON' }),
    });
    const r = await callGeminiChain('p', 's', {}, 'k', { call });
    expect(r.data).toBeNull();
    expect(r.error).toMatch(/timed out.*429.*unparseable/s);
  });
  it('stops trying when the caller runs out of time', async () => {
    const { seen, call } = make({ 'gemini-3.6-flash': busy });
    const r = await callGeminiChain('p', 's', {}, 'k', { call, deadline: Date.now() + 1000, minCallMs: 5000 });
    expect(seen).toEqual([]);
    expect(r.data).toBeNull();
  });
  it('a reply the caller rejects (accept) moves on to the next model', async () => {
    const { seen, call } = make({});
    const r = await callGeminiChain('p', 's', {}, 'k', { call, accept: (data) => data.model !== 'gemini-3.6-flash' });
    expect(r.model).toBe('gemini-3.5-flash-lite');
    expect(seen).toEqual(['gemini-3.6-flash', 'gemini-3.5-flash-lite']);
  });
});

describe('callGeminiChain keeps time for the models after a hanging one', () => {
  beforeEach(() => resetModelCooldowns());
  it('caps an attempt so every later model still gets minCallMs', async () => {
    const caps = [];
    const call = async (_p, _s, _sc, _k, model, _t, _r, timeoutMs) => { caps.push([model, timeoutMs]); return { data: null, error: `Gemini ${model} 503: high demand` }; };
    const start = Date.now();
    await callGeminiChain('p', 's', {}, 'k', { call, deadline: start + 120_000, minCallMs: 30_000, timeoutMs: 125_000 });
    // 3 models, 120 s: the first may use at most 120 - 2 x 30 = 60 s, the second 120 - 30 = 90 s.
    expect(caps[0][1]).toBeLessThanOrEqual(60_000);
    expect(caps[0][1]).toBeGreaterThan(55_000);
    expect(caps[1][1]).toBeLessThanOrEqual(90_000);
    expect(caps.map((c) => c[0])).toEqual(['gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite']);
  });
});

describe('luggage forwarding between hotels', () => {
  const multi = { destination: { name: 'Sapporo', country: 'Japan', currencyCode: 'JPY', currencySymbol: '¥' }, multiCity: true,
    destinations: [{ name: 'Sapporo', country: 'Japan' }, { name: 'Hakodate', country: 'Japan' }], startDate: '2027-01-13', endDate: '2027-01-20', travelers: 2 };
  it('asks for a luggage plan only on multi-city trips, and keeps it in the extras', async () => {
    const { buildPromptAndSchema, buildExtras } = await import('./generation.ts');
    const { prompt, geminiSchema } = buildPromptAndSchema(multi, { includeExtras: true });
    expect(prompt).toContain('Include "luggage"');
    expect(prompt).toContain('Yamato');
    expect(geminiSchema.properties.luggage.items.required).toContain('sendOn');
    const single = buildPromptAndSchema({ ...multi, multiCity: false, destinations: [multi.destinations[0]] }, { includeExtras: true });
    expect(single.prompt).not.toContain('Include "luggage"');
    expect(single.geminiSchema.properties.luggage).toBeUndefined();
    expect(buildPromptAndSchema(multi, { dayFrom: 2, dayTo: 2, includeExtras: false }).prompt).toContain('souvenirs or luggage');
    expect(buildExtras({ luggage: [{ from: 'A', to: 'B' }] }, 'gemini').luggage).toEqual([{ from: 'A', to: 'B' }]);
    expect(buildExtras({ luggage: [] }, 'gemini').luggage).toBeUndefined();
  });
});

// Regression 2026-12-16: the schema required flights even for a trip in the traveller's own
// city, so the model made up "SIN > SIN" on SQ1 at S$0.
describe('a trip in the home city has no journey', () => {
  const ws = { destination: { name: 'Singapore', currencyCode: 'SGD', currencySymbol: 'S$' }, departureCity: 'Singapore', dates: { start: '2026-12-20', end: '2026-12-21' }, travelers: 2 };

  it('asks for no flights or transport, in the prompt and in the schema', async () => {
    const { buildPromptAndSchema } = await import('./generation.ts');
    const { prompt, geminiSchema, jsonSchema } = buildPromptAndSchema(ws, { includeExtras: true });
    expect(geminiSchema.properties.flights).toBeUndefined();
    expect(geminiSchema.properties.transport).toBeUndefined();
    expect(jsonSchema.flights).toBeUndefined();
    expect(prompt).not.toContain('Include "flights"');
    expect(geminiSchema.properties.accommodation).toBeDefined();
    const away = buildPromptAndSchema({ ...ws, departureCity: 'Tokyo' }, { includeExtras: true });
    expect(away.geminiSchema.properties.flights).toBeDefined();
  });

  it('never saves a flight that goes nowhere', async () => {
    const { buildExtras } = await import('./generation.ts');
    const nowhere = { airline: 'Singapore Airlines', flightNumber: 'SQ1', route: 'SIN > SIN' };
    expect(buildExtras({ flights: { outbound: nowhere, inbound: nowhere } }, 'gemini').flights).toBeUndefined();
    const real = { outbound: { route: 'SIN > KUL' }, inbound: { route: 'KUL > SIN' } };
    expect(buildExtras({ flights: real }, 'gemini').flights).toEqual(real);
  });
});

// The wizard decides a home-city trip by distance and says so with isHomeCityTrip; the saved row has
// no departureCity, and a district of the home city has another name.
describe('a trip the wizard marked as a home-city trip', () => {
  const ws = { isHomeCityTrip: true, destination: { name: 'Shinjuku', currencyCode: 'JPY', currencySymbol: '¥' }, departureCity: 'Tokyo', dates: { start: '2026-12-20', end: '2026-12-21' }, travelers: 2 };

  it('gets the local prompt and no journey, with or without a departure city', async () => {
    const { buildPromptAndSchema } = await import('./generation.ts');
    for (const state of [ws, { ...ws, departureCity: undefined }]) {
      const { prompt, geminiSchema } = buildPromptAndSchema(state, { includeExtras: true });
      expect(prompt).toContain('LOCAL exploration trip');
      expect(prompt).not.toContain('Flights:');
      expect(geminiSchema.properties.flights).toBeUndefined();
      expect(geminiSchema.properties.transport).toBeUndefined();
    }
    const days = buildPromptAndSchema({ ...ws, departureCity: undefined }, { includeExtras: false, dayFrom: 2, dayTo: 2 });
    expect(days.prompt).not.toContain('Flights:');
  });

  it('saves no flights, even ones marked booked for an earlier destination', async () => {
    const { buildExtras } = await import('./generation.ts');
    const stale = { ...ws, flights: { settled: true, booked: { outbound: { flightNumber: 'TR892', route: 'SIN > NRT' } } } };
    const extras = buildExtras({ flights: { outbound: { route: 'HND > NRT' } }, transport: { outbound: { route: 'A to B' } }, accommodation: [{ name: 'Hotel' }] }, 'gemini', stale);
    expect(extras.flights).toBeUndefined();
    expect(extras.transport).toBeUndefined();
    expect(extras.accommodation).toEqual([{ name: 'Hotel' }]);
    expect(buildExtras({}, 'gemini', { ...stale, isHomeCityTrip: false }).flights.outbound.flightNumber).toBe('TR892');
  });
});

describe('a home-city trip with several stops', () => {
  it('names the areas and plans no route, journey or luggage', async () => {
    const { buildPromptAndSchema } = await import('./generation.ts');
    const ws = { isHomeCityTrip: true, multiCity: true, destinations: [{ name: 'Singapore', currencyCode: 'SGD', currencySymbol: 'S$' }, { name: 'Sentosa' }], departureCity: 'Singapore', dates: { start: '2026-12-20', end: '2026-12-22' }, travelers: 2 };
    const { prompt, geminiSchema, jsonSchema } = buildPromptAndSchema(ws, { includeExtras: true });
    expect(prompt).toContain('AREAS TO COVER: Singapore, Sentosa');
    for (const words of ['MULTI-CITY ROUTING', 'the outbound journey is from', 'Include "luggage"']) expect(prompt).not.toContain(words);
    expect(geminiSchema.properties.luggage).toBeUndefined();
    expect(jsonSchema.luggage).toBeUndefined();
    const away = buildPromptAndSchema({ ...ws, isHomeCityTrip: false, destinations: [{ name: 'Singapore' }, { name: 'Kuala Lumpur' }] }, { includeExtras: true });
    expect(away.prompt).toContain('MULTI-CITY ROUTING');
    expect(away.geminiSchema.properties.luggage).toBeDefined();
  });
});
