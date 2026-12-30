// Shared generation logic: prompt, schema, provider calls and validation, used
// by the async worker (process-generation), itinerary chat and alternatives.

import {
  bookedFlightLegs, bookedFlightPrompt, mergeBookedFlights, realFlights, transportInstruction,
  TRANSPORT_SCHEMA, TRANSPORT_EXAMPLE, FLIGHT_ROUTE_RULE,
} from "./journey.ts";

// Free-tier wall-clock cap is 150s PER invocation. In the async design each
// provider runs in its OWN invocation, so it gets a full 150s — we allow 125s
// for the model fetch and leave ~25s for parse + the replace_itinerary save.
export const FETCH_TIMEOUT = 125_000;

// The timeout covers reading the body too: a model can send headers quickly
// and then stream a long answer past the wall clock.
export async function fetchText(url: string, init: RequestInit, timeoutMs: number): Promise<{ ok: boolean; status: number; text: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    return { ok: res.ok, status: res.status, text: await res.text() };
  } finally {
    clearTimeout(timer);
  }
}

// 503/502 (overloaded) clear in seconds, so the same provider may retry once.
// 429 is a rate or quota limit: retrying the same provider just burns time, so
// it moves straight on to the next one.
function httpErrorTag(status: number): string {
  if (status === 503 || status === 502) return " [retryable]";
  if (status === 429) return " [rate-limited]";
  return "";
}

// Parses a model reply. A reply cut off mid-way (output cap, timeout) still
// keeps every complete day: the days array is scanned for whole objects and the
// day cursor regenerates the rest. Returns null when nothing usable survives.
export function parseItineraryJson(text: string): { data: any; salvaged: boolean } | null {
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");
  try {
    return { data: JSON.parse(cleaned), salvaged: false };
  } catch { /* fall through to salvage */ }
  const key = cleaned.search(/"days"\s*:\s*\[/);
  if (key < 0) return null;
  const days: any[] = [];
  let i = cleaned.indexOf("[", key) + 1;
  let depth = 0, start = -1, inString = false, escaped = false;
  for (; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") { if (depth === 0) start = i; depth++; }
    else if (ch === "}") {
      depth--;
      if (depth === 0 && start >= 0) {
        try { days.push(JSON.parse(cleaned.slice(start, i + 1))); } catch { break; }
        start = -1;
      }
    } else if (ch === "]" && depth === 0) break;
  }
  return days.length ? { data: { days }, salvaged: true } : null;
}

// Total day count for a trip: fixed start+end is authoritative (dates.duration
// defaults to 7 and is not cleared when fixed dates are picked).
export function tripDayCount(wizardState: any): number {
  const hasFixedDates = !!(wizardState.dates?.start && wizardState.dates?.end);
  if (hasFixedDates) {
    return Math.round((new Date(wizardState.dates.end).getTime() - new Date(wizardState.dates.start).getTime()) / 86400000) + 1;
  }
  return wizardState.dates?.duration || 7;
}

// Split a trip into day-batches. Short trips are a single chunk; long ones are
// generated in pieces so each model call stays well within the wall-clock limit.
export function planChunks(totalDays: number, chunkSize = 4): Array<{ from: number; to: number }> {
  const chunks: Array<{ from: number; to: number }> = [];
  for (let from = 1; from <= totalDays; from += chunkSize) {
    chunks.push({ from, to: Math.min(from + chunkSize - 1, totalDays) });
  }
  return chunks.length > 0 ? chunks : [{ from: 1, to: Math.max(1, totalDays) }];
}

// Calendar date (YYYY-MM-DD) for a 1-based trip day, or null without fixed dates.
export function dateForDay(wizardState: any, dayNumber: number): string | null {
  const start = wizardState?.dates?.start;
  if (!start) return null;
  const d = new Date(`${start}T00:00:00Z`);
  if (isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() + (dayNumber - 1));
  return d.toISOString().slice(0, 10);
}

// Gemini models. 2.5 Flash is deprecated (shut down 1 Dec 2026) and was
// returning 503 "high demand"; probed 2026-11-15 with this project's key:
// 3.6 Flash did a packed 4-day chunk in ~60s, 3.5 Flash-Lite in ~30s.
export const GEMINI_PRIMARY_MODEL = "gemini-3.6-flash";
export const GEMINI_FALLBACK_MODEL = "gemini-3.5-flash-lite";

// Restaurants, cafes and bars. A meal, coffee or drinks stop is the activity
// most often repeated across days.
const FOOD_CATEGORIES = /restaurant|cafe|coffee|food|bar|dessert|dining|breakfast|lunch|dinner/i;

// Venue key for repeat checks. Unicode aware: Japanese, Chinese or Korean names
// must not collapse to an empty key and collide with each other.
function venueKey(v: unknown): string {
  return String(v || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

// Compact summary of already-generated days, fed to later chunks so they
// continue the SAME trip instead of re-planning the route from scratch.
// Without this, every chunk of a multi-city trip independently re-decides the
// city order — producing duplicate "fly to X" days at each chunk seam.
// Every food venue is listed separately: a packed day has 11-14 activities, and
// listing only the first few per day hid dinners from later chunks, which then
// repeated them.
export function summarizePriorDays(priorDays: any[]): string {
  if (!Array.isArray(priorDays) || priorDays.length === 0) return "";
  const lines = priorDays.map((d: any) => {
    const acts = Array.isArray(d.activities) ? d.activities : [];
    const venues = acts.map((a: any) => a.venue_name || a.title).filter(Boolean).join("; ");
    return `Day ${d.day_number}${d.date ? ` (${d.date})` : ""}: ${d.title || ""}${venues ? ` — ${venues}` : ""}`;
  });
  const food = new Map<string, string>();
  for (const d of priorDays) {
    for (const a of d.activities || []) {
      const key = venueKey(a.venue_name);
      if (key && FOOD_CATEGORIES.test(a.category || "") && !food.has(key)) food.set(key, a.venue_name);
    }
  }
  const foodLine = food.size
    ? `\nRestaurants, cafes and bars ALREADY USED (never use them again): ${[...food.values()].join("; ")}`
    : "";
  return lines.join("\n") + foodLine;
}

// opts.dayFrom/dayTo scope generation to a day range (1-based, inclusive).
// opts.includeExtras=false drops trip-level sections (flights, accommodation,
// bookingChecklist, savingsTips) so non-first chunks only emit days.
// opts.priorDays: already-generated days (db shape) for continuity context.
// opts.replan: re-plan blocks (BOOKED FACTS, KEEP, DAYS AFTER from replan.mjs)
// appended to the prompt. Absent or empty, the prompt is unchanged.
/**
 * A trip with no journey at all (no flights, no transport): the wizard marked it (it judges by
 * distance, so a district of the home city counts), or its single destination is the home city by name.
 */
export function isHomeCityState(wizardState: any): boolean {
  if (wizardState?.isHomeCityTrip === true) return true;
  if (wizardState?.multiCity) return false;
  const departure = String(wizardState?.departureCity || wizardState?.profile?.homeCity || "").trim().toLowerCase();
  return !!departure && departure === String(wizardState?.destination?.name || "").trim().toLowerCase();
}

export function buildPromptAndSchema(wizardState: any, opts: { dayFrom?: number; dayTo?: number; includeExtras?: boolean; priorDays?: any[]; replan?: string } = {}) {
  const dest = wizardState.multiCity && wizardState.destinations?.length > 0
    ? wizardState.destinations.map((d: any) => d.name).join(", ")
    : wizardState.destination?.name;

  const hasFixedDates = !!(wizardState.dates?.start && wizardState.dates?.end);
  const fixedDays = tripDayCount(wizardState);

  const days = hasFixedDates ? fixedDays : (wizardState.dates?.duration || 7);

  // Chunk scoping. Default to the whole trip when no range is given.
  const dayFrom = opts.dayFrom ?? 1;
  const dayTo = opts.dayTo ?? days;
  const includeExtras = opts.includeExtras ?? true;
  const isChunk = dayFrom > 1 || dayTo < days;
  const chunkDays = dayTo - dayFrom + 1;

  const dateInfo = hasFixedDates
    ? `Fixed dates: ${wizardState.dates.start} to ${wizardState.dates.end} (${fixedDays} days inclusive)`
    : `Flexible: approximately ${wizardState.dates?.duration || 7} days, ${wizardState.dates?.season || "any season"}`;

  const currency = wizardState.destination?.currencyCode || "USD";
  const currencySymbol = wizardState.destination?.currencySymbol || "$";
  const budget = wizardState.budget?.dailyAmount || 100;
  const travelers = wizardState.travelers || 1;
  const elders = wizardState.elders === true;
  const children = wizardState.children === true;
  // Only the three bands the wizard offers reach the prompt.
  const CHILD_BANDS: Record<string, string> = { under5: "under 5", "5to12": "5 to 12", teens: "13 to 17" };
  const childBands = (Array.isArray(wizardState.childAges) ? wizardState.childAges : [])
    .map((key: unknown) => (typeof key === "string" && Object.hasOwn(CHILD_BANDS, key) ? CHILD_BANDS[key] : ""))
    .filter(Boolean);
  const childrenLine = children ? `
- TRAVELLING WITH CHILDREN${childBands.length ? ` (ages ${childBands.join(", ")})` : ""}: plan every day so the children enjoy it too. Each day has at least one thing chosen for them, right for their age (a playground, a zoo or aquarium, a hands-on museum, a beach, a park with space to run, a boat or cable car ride), and no more than one long quiet indoor visit. Keep days shorter with an unhurried start, a break in the middle of the day, dinner by 18:30 and no late evenings; no bars or nightlife. Choose restaurants that welcome children. Keep single journeys short and say when a place is not suited to a pushchair or has a minimum age or height.${childBands.includes("under 5") ? " With a child under 5: leave time for a nap after lunch, prefer step-free and pushchair-friendly places, and avoid long queues." : ""}${childBands.includes("13 to 17") ? " For teenagers: include something active or adventurous and some free time to choose for themselves." : ""}` : "";
  const souvenirBudget = Math.max(0, Math.round(Number(wizardState.budget?.souvenirs) || 0));

  const homeCity = wizardState.profile?.homeCity || "";
  const homeCountry = wizardState.profile?.homeCountry || "";
  const departureCity = wizardState.departureCity || homeCity;

  // Multi-city routing guidance. The user's city ordering is just a wish-list;
  // the AI should sequence them sensibly: enter at the city nearest/cheapest to
  // reach from the origin, then visit the rest by geographic proximity (shortest
  // total inter-city travel), and depart from the last city.
  // A trip with no journey: several stops of it are areas of the home city, not a route.
  const isSameCity = isHomeCityState(wizardState);
  const cityNames: string[] = wizardState.multiCity && wizardState.destinations?.length > 1
    ? wizardState.destinations.map((d: any) => d.name)
    : [];
  // Route-planning instructions belong to the FIRST chunk only. Later chunks
  // must follow the route already laid down (see CONTINUITY RULES below) —
  // re-issuing "choose the optimal route" there made each chunk re-plan from
  // scratch and repeat inter-city transfers.
  const isContinuationChunk = (opts.dayFrom ?? 1) > 1;
  const multiCityNote = cityNames.length > 1 && isSameCity
    ? `\n- AREAS TO COVER: ${cityNames.join(", ")}. They are all parts of the traveller's home city: there is no travel between cities to plan.`
    : cityNames.length > 1
    ? (isContinuationChunk
      ? `\n- MULTI-CITY TRIP: ${cityNames.join(", ")}. The route was already chosen in the earlier days (see TRIP SO FAR below) — continue it, do not re-plan it.`
      : `\n- MULTI-CITY ROUTING: The traveler wants to visit ${cityNames.join(", ")} (this is an unordered wish-list, NOT a fixed order).${departureCity ? ` They depart from ${departureCity}.` : ""} You MUST choose the optimal route:
  1. ENTRY: Start at whichever of these cities is nearest and cheapest to reach from ${departureCity || "the origin"} — that is the arrival city (book the inbound flight/transport into it).
  2. ORDER: Then sequence the remaining cities by geographic proximity, minimizing total inter-city travel time — each next city should be the closest unvisited one. Do NOT just follow the order the traveler listed them.
  3. EXIT: Depart back to ${departureCity || "the origin"} from the LAST city in your route (book the return from there).
  4. Allocate days per city proportional to its size/attractions, and include realistic inter-city transport (train/flight/bus) as activities on the travel days. State the chosen route explicitly in the day titles/themes.`)
    : "";

  const accomType = wizardState.accommodation?.type || "hotel";
  const stars = wizardState.accommodation?.stars || 0;
  const priorities = wizardState.accommodation?.priorities?.join(", ") || "none specified";
  const accomSettled = !!wizardState.accommodation?.settled;
  const accomAddress = wizardState.accommodation?.hotelAddress || "";
  const accomCheckIn = wizardState.accommodation?.checkInDate || "";

  const flightsSettled = !!wizardState.flights?.settled;
  const booked = bookedFlightLegs(wizardState);
  const bookedLines = bookedFlightPrompt(wizardState);

  const destName = wizardState.multiCity
    ? (wizardState.destinations?.[0]?.name || "")
    : (wizardState.destination?.name || "");
  // A multi-city route that starts at home still travels to the other cities.
  const startsAtHome = !isSameCity && !!wizardState.multiCity && !!departureCity
    && (wizardState.destinations || []).some((d: any) => String(d?.name || "").toLowerCase() === departureCity.toLowerCase());

  const transportMode = wizardState.transport?.mode || null;
  const isNearbyTrip = (!!transportMode || !!wizardState.isNearbyTrip) && !isSameCity;
  const fareClass = wizardState.flights?.fareClass || "economy";
  const connectionPref = wizardState.flights?.connectionPref || "any";
  const transportLabel: Record<string, string> = {
    ferry: "ferry", bus: "bus / coach", train: "train / rail", drive: "self-drive / car rental"
  };

  const paceMap: Record<number, string> = { 1: "very relaxed", 2: "relaxed", 3: "balanced", 4: "active", 5: "packed" };
  const paceVal = wizardState.style?.pace || 3;
  const pace = paceMap[paceVal] || "balanced";

  const activityCountMap: Record<number, string> = {
    1: "5-6 activities per day with generous breaks and free time",
    2: "6-7 activities per day with comfortable spacing",
    3: "7-9 activities per day with moderate pacing",
    4: "9-11 activities per day, efficiently scheduled",
    5: "11-14 activities per day, hour-by-hour packed schedule"
  };
  // Long trips produce a lot of JSON; cap per-day density on 9+ day trips so the
  // whole itinerary fits in one model response within the wall-clock limit.
  const longTripCountMap: Record<number, string> = {
    1: "4-5 activities per day with generous breaks",
    2: "5-6 activities per day with comfortable spacing",
    3: "6-7 activities per day with moderate pacing",
    4: "7-8 activities per day, efficiently scheduled",
    5: "8-9 activities per day, a full but not exhausting schedule"
  };
  // When generating in chunks, each call covers only a few days, so full density
  // is affordable and we do NOT need the long-trip cap or brevity squeeze.
  const isLongTrip = !isChunk && days >= 9;
  const activityGuidance = (isLongTrip ? longTripCountMap : activityCountMap)[paceVal]
    || (isLongTrip ? longTripCountMap : activityCountMap)[3];
  const brevityNote = isLongTrip
    ? " Keep each activity description to ONE concise sentence and tips to a short phrase — this is a long trip, so prioritize covering all days completely over verbose detail."
    : "";

  const interests = wizardState.style?.activities?.join(", ") || "general sightseeing";

  const nightlifeVal = wizardState.style?.nightlife || 3;
  const nightlife = nightlifeVal >= 4 ? "Include evening/nightlife activities until late (10-11 PM)." : nightlifeVal <= 2 ? "Early evenings preferred, wrap up by 8-9 PM." : "";

  const foodVal = wizardState.style?.food || 3;
  const foodStyle = foodVal >= 4 ? "Recommend upscale restaurants and fine dining." : foodVal <= 2 ? "Focus on local street food, markets, and casual eateries." : "Mix of casual and nice restaurants.";

  const explorationVal = wizardState.style?.exploration || 3;
  const exploration = explorationVal >= 4 ? "Prioritize hidden gems, local neighborhoods, and off-the-beaten-path spots over tourist attractions." : explorationVal <= 2 ? "Focus on must-see landmarks and popular tourist attractions." : "Balance tourist highlights with local discoveries.";

  const freeDays = Array.isArray(wizardState.dates?.freeDays) ? wizardState.dates.freeDays : [];
  const freeDayNote = freeDays.length > 0
    ? `\n- FREE/WORK DAYS: The traveler has commitments ONLY on these specific dates: ${freeDays.join(", ")}. Keep ONLY these exact dates very light — only suggest a breakfast spot, a lunch option, and an evening dinner/activity. Leave the rest of each free day open. All OTHER days must be full itinerary days with normal activity planning. Do NOT make any other day light.`
    : "";

  const extras: string[] = [];
  if (wizardState.summary?.mustDo) extras.push(`Must-do: ${wizardState.summary.mustDo}`);
  if (wizardState.summary?.research) extras.push(`TRAVELER'S OWN RESEARCH (they already planned parts of this trip — treat any specific venues, days, or timings below as FIXED and build the rest of the itinerary around them; fill gaps with your own suggestions):\n${String(wizardState.summary.research).slice(0, 4000)}`);
  if (wizardState.summary?.dietary) extras.push(`Dietary needs: ${wizardState.summary.dietary}`);
  if (wizardState.summary?.avoid) extras.push(`Avoid: ${wizardState.summary.avoid}`);
  if (wizardState.summary?.freeText) extras.push(`Additional notes: ${wizardState.summary.freeText}`);

  // Exact calendar date per chunk day, so the model cannot drift or skip dates.
  const chunkDateLines = hasFixedDates
    ? Array.from({ length: chunkDays }, (_, i) => {
        const n = dayFrom + i;
        return `  dayNumber ${n} = ${dateForDay(wizardState, n)}`;
      }).join("\n")
    : "";

  const priorSummary = isChunk ? summarizePriorDays(opts.priorDays || []) : "";

  const chunkScope = isChunk
    ? `\n\nIMPORTANT SCOPE: This is a ${days}-day trip overall, but generate ONLY days ${dayFrom} through ${dayTo} (${chunkDays} day${chunkDays > 1 ? "s" : ""}) in this response. Number them with their real dayNumber (${dayFrom}..${dayTo}).${chunkDateLines ? `\nUse these EXACT calendar dates:\n${chunkDateLines}` : " Use the correct calendar date for each."}${priorSummary ? `

TRIP SO FAR (days 1-${dayFrom - 1} are ALREADY FINALIZED — shown so you can continue them seamlessly):
${priorSummary}

CONTINUITY RULES (CRITICAL):
1. The trip continues EXACTLY where day ${dayFrom - 1} ends — same city, same hotel. Day ${dayFrom} starts in that city.
2. Do NOT re-plan the route, do NOT repeat any inter-city transfer that already happened above, and do NOT fly/train back to a city only to repeat an earlier transfer. ${cityNames.length > 1 ? "Any city from the wish-list already visited above is DONE unless the route above clearly returns through it." : ""}
3. Do NOT repeat venues, restaurants, or experiences already listed above — plan NEW ones.` : ` Maintain continuity with the rest of the trip (do not repeat venues a traveler would have seen on earlier days; assume earlier days covered the major highlights first).`}`
    : "";

  const basePrompt = `Create a comprehensive hour-by-hour travel itinerary for ${dest}.${chunkScope}

TRIP DETAILS:
- ${dateInfo}
- ${travelers} traveler${travelers > 1 ? "s" : ""}${departureCity ? `\n- Departing from: ${departureCity}${homeCountry ? `, ${homeCountry}` : ""}` : ""}${multiCityNote}
- Daily budget: ${currencySymbol}${budget} per person (${currency})
${accomSettled && accomAddress
  ? `- ACCOMMODATION (PRE-BOOKED): The traveler has ALREADY booked accommodation at "${accomAddress}"${accomCheckIn ? `, checking in ${accomCheckIn}` : ""}. Look up this property and return it as the ONLY accommodation option with badge "Pre-booked". Do NOT suggest alternative accommodation.`
  : `- Accommodation preference: ${accomType}${stars ? ` (${stars}-star)` : ""}, priorities: ${priorities}`}
${isSameCity
  ? `- The traveler LIVES in ${destName}. This is a LOCAL exploration trip. Do NOT include any flights, inter-city transport, or arrival logistics. Start the itinerary directly with Day 1 activities.`
  : isNearbyTrip
  ? `- This is a NEARBY trip — absolutely NO FLIGHTS. Do NOT invent, suggest, or mention any airline or flight — not even hypothetical ones. Primary transport: ${transportMode ? (transportLabel[transportMode] || transportMode) : "bus, train, or ferry (pick the most common option for this route)"}. Suggest realistic ground/sea transport options with schedules, operators, duration, and pricing.`
  : flightsSettled && booked
  ? `${bookedLines}${booked.inbound ? "" : "\n- The return flight is not booked yet: suggest a realistic one from the same airline."}`
  : `- Flights: ${fareClass} class, ${connectionPref} connections`}${startsAtHome ? `\n- The trip starts in the traveller's home city (${departureCity}): the outbound journey is from ${departureCity} to the next city on the route, and the return is from the last city back to ${departureCity}.` : ""}
- Travel pace: ${pace} — plan ${activityGuidance}${brevityNote}${elders ? `
- TRAVELLING WITH ELDERS (someone 65 or older): whatever the pace above, keep each day gentle. At most 3 or 4 main activities a day, a sit-down rest break every afternoon (a cafe or back at the hotel), and early dinners. Prefer step-free places with lifts, seating and toilets; avoid long walks, steep climbs, many stairs and long queues in the sun. Between venues, prefer taxi, ride-share or a direct ride over any walk longer than 10 minutes. In tips, mention senior concessions, wheelchair or buggy hire and priority entry where the venue really offers them.` : ""}${childrenLine}
- Interests: ${interests}
${/theme parks?/i.test(interests) ? "- THEME PARKS: the traveller wants theme parks. When a major theme, water or amusement park is in or within day-trip reach of the destination, give it a full day (two parks on a longer trip, never two park days in a row), on a weekday where the dates allow. Name each by its official name as the venue (for example \"Universal Studios Singapore\", \"Tokyo DisneySea\"), with no other stop that day but meals and the journey there and back, and say in the tips when to arrive and which rides to queue for first. If no such park is within reach, include none and do not invent one.\n" : ""}${/unesco/i.test(interests) ? "- UNESCO World Heritage: the traveller wants UNESCO World Heritage Sites. Include the inscribed sites in and within day-trip reach of the destination (at least one, and more on a longer trip), give each enough time, and say in its description that it is a UNESCO World Heritage Site and why. Only call a place a UNESCO site when it really is inscribed on the World Heritage List; if there is none within reach, say so in the day theme instead of inventing one.\n" : ""}- ${foodStyle}
- ${exploration}
${nightlife ? `- ${nightlife}` : ""}${freeDayNote}
${extras.length > 0 ? "\nSPECIAL REQUESTS:\n- " + extras.join("\n- ") : ""}

CRITICAL REQUIREMENTS:
1. Every activity MUST have a specific startTime in 24h format (e.g. "09:00", "14:30"). Plan from morning wake-up to evening.
2. Activities should be in chronological order by startTime.
3. Include MEALS: breakfast, lunch, dinner, and coffee/snack breaks as separate activities with specific restaurant recommendations. NEVER schedule the same restaurant, cafe, or bar more than ONCE in the entire trip (including any days listed under TRIP SO FAR) — every meal is a chance to try somewhere new. Vary cuisines and price points across days. Small towns still have multiple eateries; find them. The ONLY exception is the traveler's own hotel when they explicitly asked for it.
4. For EVERY activity after the first of each day, include "transportOptions" — an array of UP TO 3 realistic ways to get from the previous venue:
   a) "walk" — walking directions (omit if distance > 25 min walk)
   b) "public" — public transit (tram, metro, mrt, bus, train, ferry) with route number/name and line name
   c) "private" — ride-share or taxi (Uber globally, Grab for Southeast Asia, DiDi for Australia/China, Gojek for Indonesia, Bolt for Europe/Africa)
   Each option needs: mode (e.g. "walk", "tram", "mrt", "uber"), label (human-readable). For transit with lines, use format: "MRT Downtown Line from Fort Canning to Stevens" or "Bus 96 from Bourke St to Flinders". ALWAYS include "from [boarding] to [alighting]" for transit. Duration (e.g. "8 min"), cost (e.g. "A$5", "Free"). For multi-leg transit, use SEPARATE transport options per leg — do NOT combine legs into one label. Also set "gettingThere" (a ONE-LINE summary of the recommended option), "transportMode", "transportDuration" and "transportCost".
5. Include a mix: sightseeing, meals, coffee, shopping, cultural experiences, relaxation based on the traveler's interests.
6. Use REAL venue names, addresses, and realistic current pricing in ${currency}.
7. Include latitude and longitude for every venue.
8. Write rich descriptions (2-3 sentences) explaining what makes each place special and what to expect.
9. Add practical tips for each activity (booking advice, best times, what to order, etc).
10. The timeSlot field should still categorize as morning/afternoon/evening for grouping.
10b. Each day's "title" is a SHORT headline: 2 to 4 words and at most 28 characters, like "Arrival and ryokan night", "Old Sapporo and vinyl" or "Otaru canal day". Never list everything that happens that day in the title. Put a one-sentence description of the day in "theme".
11. For EVERY day, include a "weather" object with the expected weather conditions for that day based on the destination, season, and travel dates. Include condition (e.g. "sunny", "partly cloudy", "rainy"), highC and lowC temperatures in Celsius.
${!includeExtras ? `12. Output ONLY the "days" array for days ${dayFrom}..${dayTo}. Do NOT include flights, transport, accommodation, bookingChecklist, savingsTips, souvenirs or luggage — those are generated separately.` : `${isSameCity
  ? `12. Do NOT include "flights" or "transport": the traveller lives in ${destName}, so there is no journey to plan.`
  : isNearbyTrip
  ? `12. ${transportInstruction(transportMode ? (transportLabel[transportMode] || transportMode) : "the most common ground or sea option for this route (bus, train, ferry, car or taxi)")}`
  : flightsSettled && booked
  ? `12. Include "flights". The traveller's booked flights are listed above and are added to the trip as given; still return an "outbound" and "inbound" entry (repeat the booked ones as they are, and suggest any direction that is not booked). ${FLIGHT_ROUTE_RULE}`
  : `12. Include "flights" with suggested outbound and inbound flight options for ${fareClass} class. ${departureCity ? `The OUTBOUND flight MUST depart from ${departureCity}${homeCountry ? ` (${homeCountry})` : ""} and arrive at the entry city you selected above; the INBOUND flight MUST return from the last city of the route back to ${departureCity}. Use airlines and routes that realistically serve ${departureCity}.` : "Use the traveler's stated origin as the departure point."} Recommend a specific airline with a realistic flight number (e.g. SQ237, QF9, JL3) and pricing. ${FLIGHT_ROUTE_RULE}`}
${accomSettled && accomAddress
  ? `13. Include "accommodation" with ONLY the pre-booked property: "${accomAddress}". Look up the actual name, neighborhood, and details of this property. Return it as a single item with badge "Pre-booked". Do NOT add alternative options.`
  : `13. Include "accommodation" with hotel/apartment options matching the traveler's ${accomType} preference. Each item needs: name, area (neighborhood), priceRange, type, highlights, a badge (Recommended, Best Value, Best Location, or Luxury Pick), and "city" (which city it is in).${cityNames.length > 1 ? ` This is a MULTI-CITY trip — provide 2-3 options FOR EACH city the traveler stays in (${cityNames.join(", ")}), and set "city" to that city's name so options can be grouped per city.` : ` Provide 2-3 options and set "city" to ${destName || "the destination"}.`}`}
14. Include "bookingChecklist" — scan every activity and identify which ones need advance booking (museum tickets, restaurant reservations, tours, shows). Group into "Must Book Ahead" (sells out or requires reservation) and "Good to Book" (walk-in possible but booking saves time). Include the day number and a practical booking note.`}
${includeExtras ? `15. Include "savingsTips" — an array of 4-6 REAL, SPECIFIC money-saving tips for tourists in ${dest} during the travel dates. These MUST be:
   a) REAL programs, passes, discounts, or free services that actually exist (not generic advice)
   b) SPECIFIC to ${dest} and relevant to the travel dates/season
   c) Safe and legal for tourists to use
   d) Each tip needs: icon (emoji), title (the specific program/pass/offer name), description (what it is, how much it saves, eligibility, how to get it), and estimatedSaving (approximate savings in ${currency}, e.g. "${currencySymbol}50-80")${elders ? "\n   e) Include senior concessions that really exist here, if any." : ""}
16. Include "souvenirs": 4 to 6 ideas of REAL local things worth bringing home from ${dest} (local food, crafts, brands the place is known for). Each needs: icon (emoji), name, where (a REAL shop, market or mall to buy it, ideally one in an area the itinerary already visits, with its area), priceRange (realistic, in ${currency}, e.g. "${currencySymbol}20 to 40"), and description (why it is special, and practical notes such as how well it travels or packs, and any customs limits for food or drink). ${souvenirBudget ? `The traveller's souvenir budget is ${currencySymbol}${souvenirBudget} for the whole trip: choose ideas so a sensible selection fits within it, mostly well under it.` : "Cover a range of prices, from small gifts to one special buy."}${cityNames.length > 1 && !isSameCity ? `
17. Include "luggage": the traveller changes hotels, so plan how the big bags move. Where hotel-to-hotel luggage forwarding is a normal service (Japan: Yamato TA-Q-BIN from the hotel front desk or a convenience store, usually next-day, about 2,000 to 3,000 yen per case; South Korea and Taiwan have similar services), give one entry per send: "from" and "to" are the recommended hotels (the first option for each city), "sendOn" is the morning the traveller leaves the first hotel or the day before when the next stop is a day trip away, "arrives" the delivery date, "sendBy" the front desk's usual cut-off, "cost" per case in ${currency}, and "note" the practical bits (keep an overnight bag, label the cases with the booking name, ask the receiving hotel to hold them). Skip a hop when the next hotel is reached the same day with the bags in hand (a short train or taxi ride). Where no such service exists, return an empty "luggage" list. Add the send as a short "transport" activity on that day with the same cost.` : ""}` : ""}`;
  const prompt = opts.replan ? `${basePrompt}\n\n${opts.replan}` : basePrompt;

  const systemPrompt = `You are a world-class travel planner who creates incredibly detailed, practical itineraries. Your itineraries read like a knowledgeable local friend guiding someone through the city hour by hour.

Key principles:
- Every activity has a specific start time and transport instructions from the previous location
- Recommend SPECIFIC restaurants, cafes, and bars by name — not generic "find a restaurant"
- Include realistic walking/transit times between venues
- Mix popular attractions with hidden gems locals love
- Account for opening hours, busy periods, and booking requirements
- Costs should be realistic current prices in local currency
- Descriptions should be vivid and helpful, not generic

The "tripTitle" should be SHORT: just the city or region name (e.g. "Melbourne", "Tokyo"). For multiple cities, join them with commas and an ampersand (e.g. "Barcelona & Madrid", "Tokyo, Osaka & Kyoto"). Do NOT include duration, day count, or long descriptive subtitles.

Respond ONLY with valid JSON. No markdown fences, no explanation — raw JSON only.`;

  const jsonSchema: Record<string, unknown> = {
    tripTitle: "string",
    days: [{
      dayNumber: "integer",
      date: "string (ISO 8601: YYYY-MM-DD)",
      title: "string (2 to 4 words, at most 28 characters)",
      theme: "string (one sentence)",
      weather: { condition: "string", highC: "integer", lowC: "integer" },
      activities: [{
        startTime: "string (24h: 09:00)",
        timeSlot: "morning|afternoon|evening",
        sortOrder: "integer",
        title: "string",
        description: "string (2-3 sentences)",
        venueName: "string",
        venueAddress: "string",
        category: "string",
        durationMinutes: "integer",
        costAmount: "integer",
        costCurrency: "string",
        costNote: "string",
        latitude: "number",
        longitude: "number",
        tips: "string",
        gettingThere: "string",
        transportMode: "string",
        transportDuration: "string",
        transportCost: "string",
        transportOptions: [{ mode: "string", label: "string", duration: "string", cost: "string" }]
      }]
    }],
  };
  if (includeExtras) {
    jsonSchema.accommodation = [{ name: "string", area: "string", city: "string", priceRange: "string", type: "string", highlights: "string", badge: "string" }];
    jsonSchema.bookingChecklist = [{ group: "string", items: [{ label: "string", day: "integer", note: "string", url: "string (optional)" }] }];
    jsonSchema.savingsTips = [{ icon: "string (emoji)", title: "string", description: "string", estimatedSaving: "string" }];
    jsonSchema.souvenirs = [{ icon: "string (emoji)", name: "string", where: "string", priceRange: "string", description: "string" }];
    if (cityNames.length > 1 && !isSameCity) {
      jsonSchema.luggage = [{ from: "string (hotel the bags leave from)", to: "string (hotel they go to)", carrier: "string", sendOn: "YYYY-MM-DD", sendBy: "HH:MM", arrives: "YYYY-MM-DD", cost: "string", note: "string" }];
    }
    if (isNearbyTrip) {
      jsonSchema.transport = TRANSPORT_EXAMPLE;
    } else if (!isSameCity) {
      jsonSchema.flights = { outbound: { airline: "string", flightNumber: "string", route: "string", duration: "string", priceRange: "string", tips: "string" }, inbound: { "...same fields": "" } };
    }
  }

  const geminiSchema = {
    type: "object" as const,
    properties: {
      tripTitle: { type: "string" },
      days: {
        type: "array",
        items: {
          type: "object",
          properties: {
            dayNumber: { type: "integer" },
            date: { type: "string", description: "ISO 8601 date: YYYY-MM-DD" },
            title: { type: "string", description: "Short headline, 2 to 4 words, at most 28 characters" },
            theme: { type: "string", description: "One sentence describing the day" },
            weather: {
              type: "object",
              properties: { condition: { type: "string" }, highC: { type: "integer" }, lowC: { type: "integer" } },
              required: ["condition", "highC", "lowC"]
            },
            activities: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  startTime: { type: "string" }, timeSlot: { type: "string", enum: ["morning", "afternoon", "evening"] },
                  sortOrder: { type: "integer" }, title: { type: "string" },
                  description: { type: "string" }, venueName: { type: "string" },
                  venueAddress: { type: "string" }, category: { type: "string" },
                  durationMinutes: { type: "integer" }, costAmount: { type: "integer" },
                  costCurrency: { type: "string" }, costNote: { type: "string" },
                  latitude: { type: "number" }, longitude: { type: "number" },
                  tips: { type: "string" }, gettingThere: { type: "string" },
                  transportMode: { type: "string" }, transportDuration: { type: "string" },
                  transportCost: { type: "string" },
                  transportOptions: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: { mode: { type: "string" }, label: { type: "string" }, duration: { type: "string" }, cost: { type: "string" } },
                      required: ["mode", "label", "duration", "cost"]
                    }
                  }
                },
                // Coordinates are required: when optional, about a quarter of
                // activities came back without them (no map link, no photo match).
                required: ["startTime", "timeSlot", "sortOrder", "title", "description", "venueName", "category", "durationMinutes", "costAmount", "costCurrency", "latitude", "longitude"]
              }
            }
          },
          required: ["dayNumber", "date", "title", "activities"]
        }
      },
      ...(includeExtras ? {
        // No journey at all for a trip in the home city: a required "flights"
        // made the model invent "SIN > SIN" on SQ1 at S$0.
        ...(isNearbyTrip ? {
          transport: TRANSPORT_SCHEMA
        } : isSameCity ? {} : {
          flights: {
            type: "object",
            properties: {
              outbound: { type: "object", properties: { airline: { type: "string" }, flightNumber: { type: "string" }, route: { type: "string" }, duration: { type: "string" }, priceRange: { type: "string" }, tips: { type: "string" } }, required: ["airline", "flightNumber", "route", "duration", "priceRange"] },
              inbound: { type: "object", properties: { airline: { type: "string" }, flightNumber: { type: "string" }, route: { type: "string" }, duration: { type: "string" }, priceRange: { type: "string" }, tips: { type: "string" } }, required: ["airline", "flightNumber", "route", "duration", "priceRange"] }
            },
            required: ["outbound", "inbound"]
          }
        }),
        accommodation: {
          type: "array",
          items: {
            type: "object",
            properties: { name: { type: "string" }, area: { type: "string" }, city: { type: "string" }, priceRange: { type: "string" }, type: { type: "string" }, highlights: { type: "string" }, badge: { type: "string" } },
            required: ["name", "area", "priceRange", "type", "highlights", "badge"]
          }
        },
        bookingChecklist: {
          type: "array",
          items: {
            type: "object",
            properties: { group: { type: "string" }, items: { type: "array", items: { type: "object", properties: { label: { type: "string" }, day: { type: "integer" }, note: { type: "string" }, url: { type: "string" } }, required: ["label", "day", "note"] } } },
            required: ["group", "items"]
          }
        },
        savingsTips: {
          type: "array",
          items: {
            type: "object",
            properties: {
              icon: { type: "string", description: "Emoji icon" },
              title: { type: "string", description: "Name of the specific program, pass, or offer" },
              description: { type: "string", description: "What it is, how to get it, eligibility" },
              estimatedSaving: { type: "string", description: "Approximate savings in local currency" }
            },
            required: ["icon", "title", "description", "estimatedSaving"]
          }
        },
        souvenirs: {
          type: "array",
          items: {
            type: "object",
            properties: {
              icon: { type: "string", description: "Emoji icon" },
              name: { type: "string" },
              where: { type: "string", description: "A real shop, market or mall, with its area" },
              priceRange: { type: "string", description: "In local currency" },
              description: { type: "string" }
            },
            required: ["icon", "name", "where", "priceRange", "description"]
          }
        },
        ...(cityNames.length > 1 && !isSameCity ? {
          luggage: {
            type: "array",
            items: {
              type: "object",
              properties: {
                from: { type: "string", description: "The hotel the bags are sent from" },
                to: { type: "string", description: "The hotel they are delivered to" },
                carrier: { type: "string" },
                sendOn: { type: "string", description: "YYYY-MM-DD" },
                sendBy: { type: "string", description: "Latest drop-off time, HH:MM" },
                arrives: { type: "string", description: "YYYY-MM-DD" },
                cost: { type: "string", description: "In local currency, per case" },
                note: { type: "string" }
              },
              required: ["from", "to", "carrier", "sendOn", "arrives", "cost", "note"]
            }
          }
        } : {})
      } : {})
    },
    required: includeExtras ? ["tripTitle", "days"] : ["days"]
  };

  return { prompt, systemPrompt, jsonSchema, geminiSchema, expectedDays: chunkDays, totalDays: days, dayFrom, dayTo, includeExtras, currency };
}

// Validate-and-salvage. Instead of rejecting a whole chunk because the model's
// response was truncated, keep every COMPLETE day (has activities) and let the
// day-cursor in the worker generate the remainder in the next invocation.
// fatal=true only when nothing usable survives — a truncated 2-of-4-day reply
// still moves the trip forward 2 days instead of burning the provider.
export function validateItinerary(data: any, expectedDays: number): { issues: string[]; fatal: boolean } {
  const issues: string[] = [];
  if (!data?.days || !Array.isArray(data.days) || data.days.length === 0) {
    return { issues: ["No days array"], fatal: true };
  }
  if (data.days.length > expectedDays) {
    issues.push(`AI returned ${data.days.length} days, trimming to ${expectedDays}`);
    data.days = data.days.slice(0, expectedDays);
  }

  // Keep complete days up to the first incomplete one (truncated JSON usually
  // cuts mid-day, leaving the last day with no activities). Days after a gap
  // are dropped too: the worker numbers days by position, so keeping them would
  // shift their content onto the wrong dates. The cursor regenerates the rest.
  const firstGap = data.days.findIndex((d: any) => !(Array.isArray(d.activities) && d.activities.length > 0));
  const complete = firstGap < 0 ? data.days : data.days.slice(0, firstGap);
  if (complete.length < data.days.length) {
    issues.push(`Dropped ${data.days.length - complete.length} incomplete day(s)`);
  }
  data.days = complete;

  if (data.days.length === 0) {
    return { issues: [...issues, "No complete days in response"], fatal: true };
  }
  if (data.days.length < expectedDays) {
    issues.push(`Expected ${expectedDays} days, got ${data.days.length} — remainder regenerates next pass`);
  }
  return { issues, fatal: false };
}

// Feedback bug: the model scheduled the same restaurant 3 times in 2 days.
// Repair, never reject: drop only the repeated meal (a venue already used in
// prior chunks or earlier in this one) and keep the rest of the day. Rejecting
// whole days turned one repeat into a failed chunk, and the retry usually
// repeated it again until every provider was used up.
// `exempt` lists venues that may repeat: the traveller's own hotel or ryokan,
// where breakfast or dinner every day is normal.
export function dedupeFoodVenues(data: any, priorDays: any[] = [], exempt: string[] = []): string[] {
  const allowed = new Set(exempt.map(venueKey).filter(Boolean));
  const seen = new Set<string>();
  for (const d of priorDays || []) {
    for (const a of d.activities || []) {
      const key = venueKey(a.venue_name);
      if (key && FOOD_CATEGORIES.test(a.category || "")) seen.add(key);
    }
  }
  const issues: string[] = [];
  const days = (data.days || []).map((d: any) => {
    const kept = (d.activities || []).filter((a: any) => {
      const key = venueKey(a.venueName ?? a.venue_name);
      if (!key || allowed.has(key) || !FOOD_CATEGORIES.test(a.category || "")) return true;
      if (!seen.has(key)) { seen.add(key); return true; }
      issues.push(`Day ${d.dayNumber ?? d.day_number}: dropped repeated food venue "${a.venueName ?? a.venue_name}"`);
      return false;
    });
    return kept.length === (d.activities || []).length ? d : { ...d, activities: kept };
  });
  // A day left with nothing (it was only repeats) is incomplete: keep the days
  // before it and let the day cursor regenerate from there.
  const firstEmpty = days.findIndex((d: any) => (d.activities || []).length === 0);
  data.days = firstEmpty < 0 ? days : days.slice(0, firstEmpty);
  return issues;
}

// Venue names the traveller sleeps at, from the trip extras (accommodation
// options) and a pre-booked address. Meals there may repeat.
export function accommodationVenues(extras: any, wizardState: any): string[] {
  const names = Array.isArray(extras?.accommodation) ? extras.accommodation.map((a: any) => a?.name) : [];
  return [...names, wizardState?.accommodation?.hotelAddress].filter((n) => typeof n === "string" && n.trim());
}

// Gemini 3.x request settings (probed 2026-11-15). thinkingLevel replaces the
// 2.x thinkingBudget; "low" keeps a packed 4-day chunk near 60s, while the
// default ("medium") once looped on a single day for 98s. Flash-Lite already
// defaults to minimal thinking. temperature is ignored by 3.x and later models
// reject it, so it is not sent. responseJsonSchema takes the plain JSON Schema
// the callers already write.
export function geminiGenerationConfig(model: string, schema: unknown, maxOutputTokens: number): Record<string, unknown> {
  return {
    responseMimeType: "application/json",
    responseJsonSchema: schema,
    maxOutputTokens,
    ...(model.includes("lite") ? {} : { thinkingConfig: { thinkingLevel: "low" } }),
  };
}

export type ProviderResult = { data: any; error: string | null; note?: string };

// Turns reply text into an itinerary result. Shared by both providers so a cut
// off reply is salvaged the same way. `stop` is the provider's stop reason.
function itineraryFromText(name: string, text: string, stop: string, requireDays: boolean): ProviderResult {
  if (!requireDays) {
    try {
      return { data: JSON.parse(text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "")), error: null };
    } catch {
      return { data: null, error: `${name} returned unparseable JSON (stop: ${stop})` };
    }
  }
  const parsed = parseItineraryJson(text);
  if (!parsed) return { data: null, error: `${name} returned unparseable JSON (stop: ${stop})` };
  // Some models wrap the answer one level deep ({"itinerary": {"days": [...]}}).
  if (!Array.isArray(parsed.data?.days) && parsed.data && typeof parsed.data === "object") {
    const inner = Object.values(parsed.data).find((v: any) => v && typeof v === "object" && Array.isArray(v.days));
    if (inner) parsed.data = inner;
  }
  if (!Array.isArray(parsed.data?.days)) return { data: null, error: `${name} returned incomplete itinerary` };
  return parsed.salvaged
    ? { data: parsed.data, error: null, note: `kept ${parsed.data.days.length} complete day(s) from a cut-off ${name} reply (stop: ${stop})` }
    : { data: parsed.data, error: null };
}

// `requireDays` is for itinerary generation only: chat edits ({reply, edits})
// and alternatives ({alternatives}) have no `days` and must pass false.
// `timeoutMs` lets the worker fit the call inside its remaining wall clock.
export async function callGemini(
  prompt: string, systemPrompt: string, geminiSchema: any,
  apiKey: string, model: string, maxOutputTokens = 40_000, requireDays = true, timeoutMs = FETCH_TIMEOUT,
): Promise<ProviderResult> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const payload = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    systemInstruction: { parts: [{ text: systemPrompt + "\nRespond ONLY with valid JSON matching the provided schema." }] },
    generationConfig: geminiGenerationConfig(model, geminiSchema, maxOutputTokens),
  };

  try {
    const res = await fetchText(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(payload)
    }, timeoutMs);

    if (!res.ok) {
      return { data: null, error: `Gemini ${model} ${res.status}: ${res.text.substring(0, 200)}${httpErrorTag(res.status)}` };
    }

    const geminiData = JSON.parse(res.text);
    const cand = geminiData.candidates?.[0];
    // Thinking models can split the answer over several parts and add thought
    // parts; join the answer parts and skip the thoughts.
    const textContent = (cand?.content?.parts || [])
      .filter((p: any) => typeof p?.text === "string" && !p.thought)
      .map((p: any) => p.text).join("");
    // Surface WHY a reply is empty or cut off (MAX_TOKENS, SAFETY, RECITATION).
    const stop = cand?.finishReason || geminiData.promptFeedback?.blockReason || "unknown";
    if (!textContent) return { data: null, error: `No content from Gemini ${model} (finishReason: ${stop})` };
    return itineraryFromText(`Gemini ${model}`, textContent, stop, requireDays);
  } catch (err: any) {
    if (err.name === "AbortError") return { data: null, error: `Gemini ${model} request timed out` };
    return { data: null, error: `Gemini ${model} error: ${err.message || "Unknown"}` };
  }
}

// ----- One resilient caller for every Gemini feature -----
// Flash models can all be "high demand" (503) at once (2026-12-02: 3.5, 3.6, 3.7 and 3.8 Flash
// all refused for hours while every Flash-Lite answered in under a second). So: Flash first for
// quality, then two Flash-Lite generations (separate capacity). A model that is busy, over quota
// or timing out is tried last for a few minutes, so later calls do not wait on its 503 first.

/** Generation, chat, re-plan, import, alternatives and park guides use this order. */
export const GEMINI_MODEL_CHAIN = [GEMINI_PRIMARY_MODEL, GEMINI_FALLBACK_MODEL, "gemini-2.5-flash-lite"];
/** Quick checks (photo vision) where speed beats depth: Lite first. */
export const GEMINI_LITE_CHAIN = [GEMINI_FALLBACK_MODEL, "gemini-2.5-flash-lite"];
const MODEL_COOLDOWN_MS = 5 * 60_000;
const coolingUntil = new Map<string, number>();
const TRANSIENT = /\b(429|500|502|503|504)\b|high demand|overloaded|timed out|RESOURCE_EXHAUSTED|UNAVAILABLE/i;

/** Test hook: forget which models are cooling down. */
export function resetModelCooldowns() { coolingUntil.clear(); }

/**
 * callGemini down a chain of models: the first good reply wins.
 * @param opts.models     order to try (default GEMINI_MODEL_CHAIN); models cooling down go last
 * @param opts.deadline   epoch ms by which a reply is needed; a model is only tried with minCallMs left
 * @param opts.accept     extra check on a reply (e.g. every day present); a rejected reply moves on
 * @param opts.onAttempt  called after each try with { model, ms, ok, error } (for logs; no prompt, no key)
 * @returns ProviderResult plus `model` (the one that answered) and `errors` (one per failed try)
 */
export async function callGeminiChain(
  prompt: string, systemPrompt: string, geminiSchema: any, apiKey: string,
  {
    models = GEMINI_MODEL_CHAIN, maxOutputTokens = 40_000, requireDays = true, timeoutMs = FETCH_TIMEOUT,
    deadline = Infinity, minCallMs = 10_000, accept, onAttempt, call = callGemini,
  }: {
    models?: string[]; maxOutputTokens?: number; requireDays?: boolean; timeoutMs?: number; deadline?: number; minCallMs?: number;
    accept?: (data: any) => boolean; onAttempt?: (a: { model: string; ms: number; ok: boolean; error: string }) => void; call?: typeof callGemini;
  } = {},
): Promise<ProviderResult & { model: string; errors: string[] }> {
  const now = Date.now();
  const cooling = (m: string) => (coolingUntil.get(m) || 0) > now;
  const order = [...models.filter((m) => !cooling(m)), ...models.filter(cooling)];
  const errors: string[] = [];
  for (const [i, model] of order.entries()) {
    const left = deadline - Date.now();
    if (left < minCallMs) break;
    // A model that hangs (2026-12-02: Flash-Lite took 121 s to send its 503) must not eat the time
    // the models after it need: each attempt leaves minCallMs for every later one.
    const later = order.length - 1 - i;
    const cap = Math.max(minCallMs, left - later * minCallMs);
    const started = Date.now();
    const result = await call(prompt, systemPrompt, geminiSchema, apiKey, model, maxOutputTokens, requireDays, Math.min(timeoutMs, cap));
    const ms = Date.now() - started;
    if (result.data && (!accept || accept(result.data))) {
      coolingUntil.delete(model);
      onAttempt?.({ model, ms, ok: true, error: "" });
      return { ...result, model, errors };
    }
    const error = result.data ? `Gemini ${model} reply rejected` : String(result.error || `Gemini ${model} failed`);
    if (TRANSIENT.test(error)) coolingUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
    errors.push(error.slice(0, 200));
    onAttempt?.({ model, ms, ok: false, error: error.slice(0, 160) });
  }
  return { data: null, error: errors.join(" | ") || "No Gemini model could be tried in the time left", model: "", errors };
}

// mistral-small-latest and mistral-medium-latest are capped at 0 requests per
// minute on this project's Mistral plan (429 code 1300 on every call, checked
// 2026-11-15 from the x-ratelimit headers), while the Ministral models answer.
// ministral-8b-latest did a packed 2-day range in ~72s with valid output, so the
// worker gives Mistral 2 days per call to stay inside the wall clock.
export const MISTRAL_MODEL = "ministral-8b-latest";

export async function callMistral(
  prompt: string, systemPrompt: string, jsonSchema: any, apiKey: string, timeoutMs = FETCH_TIMEOUT,
  model = MISTRAL_MODEL,
): Promise<ProviderResult> {
  const schemaInstruction = `\n\nYou MUST return a JSON object matching this exact structure:\n${JSON.stringify(jsonSchema, null, 2)}\n\nReturn ONLY raw JSON. No markdown fences, no explanation.`;

  try {
    const res = await fetchText("https://api.mistral.ai/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt + schemaInstruction },
          { role: "user", content: prompt }
        ],
        response_format: { type: "json_object" },
        temperature: 0.7,
      }),
    }, timeoutMs);

    if (!res.ok) {
      return { data: null, error: `Mistral ${res.status}: ${res.text.substring(0, 200)}${httpErrorTag(res.status)}` };
    }

    const json = JSON.parse(res.text);
    const choice = json.choices?.[0];
    const content = choice?.message?.content;
    if (!content) return { data: null, error: "No content from Mistral" };
    return itineraryFromText("Mistral", content, choice?.finish_reason || "unknown", true);
  } catch (err: any) {
    if (err.name === "AbortError") return { data: null, error: "Mistral request timed out" };
    return { data: null, error: `Mistral error: ${err.message || "Unknown"}` };
  }
}

// Models occasionally emit coordinates as arrays or strings ("[60.16, 60.18]")
// which Postgres rejects with "invalid input syntax for type numeric". Coerce
// to a finite number or null.
function toFiniteNumber(v: unknown): number | null {
  if (Array.isArray(v)) v = v[0];
  const n = typeof v === "number" ? v : typeof v === "string" ? parseFloat(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

// replace_itinerary casts these with ::int and numeric(10,7). One bad value
// ("90.5", "", 95.2 latitude) used to fail the whole save after every chunk had
// already succeeded, so each is coerced into range here.
const INT4_MAX = 2_147_483_647;
function toInt(v: unknown, fallback: number, min: number, max: number): number {
  const n = toFiniteNumber(v);
  return n === null ? fallback : Math.min(max, Math.max(min, Math.round(n)));
}
// Money: "1,000", "¥1,000" or "S$45" as a number (parseFloat alone reads "1,000" as 1).
function toMoney(v: unknown): number | null {
  return typeof v === "string" ? toFiniteNumber(v.replace(/[^\d.-]/g, "")) : toFiniteNumber(v);
}
function toCoord(v: unknown, limit: number): number | null {
  const n = toFiniteNumber(v);
  return n !== null && Math.abs(n) <= limit ? n : null;
}
function dbSafeActivity(a: any, index: number): any {
  return {
    ...a,
    sort_order: toInt(a.sort_order, index, 0, 10_000),
    duration_minutes: toInt(a.duration_minutes, 60, 1, 1440),
    cost_amount: toInt(toMoney(a.cost_amount), 0, 0, INT4_MAX),
    latitude: toCoord(a.latitude, 90),
    longitude: toCoord(a.longitude, 180),
  };
}

const VALID_SLOTS = new Set(["morning", "afternoon", "evening"]);
function normSlot(raw: any): string {
  if (!raw) return "morning";
  const s = String(raw).toLowerCase().trim();
  if (VALID_SLOTS.has(s)) return s;
  if (s.includes("morning") || s.includes("breakfast")) return "morning";
  if (s.includes("afternoon") || s.includes("lunch")) return "afternoon";
  if (s.includes("evening") || s.includes("night") || s.includes("dinner")) return "evening";
  return "morning";
}

// Safety net for day titles the model wrote too long ("Historic Architecture,
// Hidden Vinyl Crate Digging & Jazz"): keep the leading part(s) that fit.
// The card never truncates, so this is about a readable headline.
export const DAY_TITLE_MAX = 30;
export function shortDayTitle(raw: unknown): string {
  const t = String(raw || "").replace(/\s+/g, " ").trim();
  if (t.length <= DAY_TITLE_MAX) return t;
  const parts = t.split(/\s*(?:,|&|\band\b|\bwith\b|:|;)\s*/i).map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return t;
  const two = parts.length > 1 ? `${parts[0]} & ${parts[1]}` : "";
  if (two && two.length <= DAY_TITLE_MAX) return two;
  if (parts[0].length <= DAY_TITLE_MAX) return parts[0];
  const words = parts[0].split(" ");
  let out = "";
  for (const w of words) { if ((out ? `${out} ${w}` : w).length > DAY_TITLE_MAX) break; out = out ? `${out} ${w}` : w; }
  return out || parts[0];
}

// Maps an AI itinerary (camelCase) into the snake_case p_days shape consumed by
// the replace_itinerary RPC. Currency falls back to the destination code, never
// blindly to USD when the activity itself specifies one.
export function toDbDays(itinerary: any, fallbackCurrency: string): any[] {
  const days = Array.isArray(itinerary.days) ? itinerary.days : [];
  return days.map((d: any, i: number) => {
    let safeDate: string | null = null;
    if (d.date) {
      const parsed = new Date(d.date);
      if (!isNaN(parsed.getTime())) safeDate = parsed.toISOString().slice(0, 10);
    }
    const activities = Array.isArray(d.activities) ? d.activities : [];
    const fullTitle = d.title || `Day ${d.dayNumber ?? (i + 1)}`;
    const title = shortDayTitle(fullTitle);
    return {
      day_number: d.dayNumber ?? d.day_number ?? (i + 1),
      date: safeDate,
      title,
      // A long title that had to be shortened survives as the theme.
      theme: d.theme || (title !== fullTitle ? fullTitle : ""),
      weather: d.weather || {},
      activities: activities.map((a: any, j: number) => dbSafeActivity({
        time_slot: normSlot(a.timeSlot ?? a.time_slot),
        sort_order: a.sortOrder ?? a.sort_order ?? j,
        start_time: a.startTime ?? a.start_time ?? "",
        title: a.title ?? "",
        description: a.description ?? "",
        venue_name: a.venueName ?? a.venue_name ?? "",
        venue_address: a.venueAddress ?? a.venue_address ?? "",
        place_id: a.placeId ?? a.place_id ?? "",
        category: a.category ?? "culture",
        duration_minutes: a.durationMinutes ?? a.duration_minutes ?? 60,
        cost_amount: a.costAmount ?? a.cost_amount ?? 0,
        cost_currency: a.costCurrency ?? a.cost_currency ?? fallbackCurrency,
        cost_note: a.costNote ?? a.cost_note ?? "",
        latitude: toFiniteNumber(a.latitude),
        longitude: toFiniteNumber(a.longitude),
        booking_url: a.bookingUrl ?? a.booking_url ?? "",
        tips: a.tips ?? "",
        getting_there: a.gettingThere ?? a.getting_there ?? "",
        transport_mode: a.transportMode ?? a.transport_mode ?? "",
        transport_duration: a.transportDuration ?? a.transport_duration ?? "",
        transport_cost: a.transportCost ?? a.transport_cost ?? "",
        transport_options: a.transportOptions ?? a.transport_options ?? [],
      }, j)),
    };
  });
}

// Re-sanitise accumulated db-shaped days right before the atomic save. Days
// generated before a sanitiser fix may carry malformed values (e.g. array
// coordinates) that Postgres rejects; this heals them without regeneration.
export function sanitizeDbDays(days: any[]): any[] {
  return (days || []).map((d: any) => ({
    ...d,
    activities: (d.activities || []).map((a: any, j: number) => dbSafeActivity(a, j)),
  }));
}

export function buildExtras(itinerary: any, provider: string, wizardState: any = {}): Record<string, unknown> {
  const extras: Record<string, unknown> = {};
  // A trip in the home city has no journey, whatever the model or a stale wizard state says.
  const journey = !isHomeCityState(wizardState);
  // Booked flights replace the model's version of that direction.
  const flights = !journey ? null : itinerary.transport ? itinerary.flights : mergeBookedFlights(realFlights(itinerary.flights), wizardState);
  if (flights) extras.flights = flights;
  if (journey && itinerary.transport) extras.transport = itinerary.transport;
  if (itinerary.accommodation) extras.accommodation = itinerary.accommodation;
  if (itinerary.bookingChecklist) extras.bookingChecklist = itinerary.bookingChecklist;
  if (itinerary.savingsTips) extras.savingsTips = itinerary.savingsTips;
  if (Array.isArray(itinerary.souvenirs)) extras.souvenirs = itinerary.souvenirs.slice(0, 8);
  if (Array.isArray(itinerary.luggage) && itinerary.luggage.length) extras.luggage = itinerary.luggage.slice(0, 12);
  extras.provider = provider;
  return extras;
}
