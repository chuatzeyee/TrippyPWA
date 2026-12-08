// SIM and data, the decisions of the trip-connectivity function that need no
// network: what a request asks, whose home plan counts, whether to search at
// all, what a checked country becomes and what is stored. Pure (Deno and Node,
// tested in steps.test.mjs); the searches, page fetches, model call and the
// row write are in index.ts. The stored shape and its rules are in
// ../_shared/connectivity.mjs, the prompt in ../_shared/connectivity-prompt.mjs and the answer check in ../_shared/connectivity-check.mjs.
import { clip } from "../_shared/chat-plan.mjs";
import { LIMITS, cleanBlock, mayRecheck, mergeBlock, missingCountries, tripDayCount } from "../_shared/connectivity.mjs";
import { cleanCountry, flatAnswer } from "../_shared/connectivity-check.mjs";

/** The bounds of one call: countries checked, travellers believed, and the length of a home country's name. */
export const CHECK_LIMITS = Object.freeze({ countriesPerCall: 2, travellers: 20, country: 60 });

const UUID = /^[0-9a-f-]{36}$/i;
const MONTHS = Object.freeze(["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]);
const isObj = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);

/**
 * What a request body asks for, or null when it names no trip.
 * @param {unknown} body the parsed JSON body
 * @returns {{ tripId: string, force: boolean, home: object | null } | null}
 *   home is passed on as it came; only the service role's is ever used (homeFor)
 */
export function requestOf(body) {
  if (!isObj(body) || typeof body.tripId !== "string" || !UUID.test(body.tripId)) return null;
  return { tripId: body.tripId, force: body.force === true, home: isObj(body.home) ? body.home : null };
}

/**
 * The traveller's home and mobile plan for one check. It comes from the
 * profile row; `override` (the service role's `home`, never a user's body)
 * replaces the fields it gives as text. Every value is clipped to one line
 * that cannot close a prompt tag. A plan without a carrier is dropped.
 * @param {object | null} profile profiles row: home_flag, home_country, home_currency and, after migration 028, home_carrier, home_plan
 * @param {object | null} [override] { flag, country, carrier, plan, currency }
 * @returns {{ flag: string, country: string, carrier: string, plan: string, currency: string }}
 */
export function homeFor(profile, override = null) {
  const row = isObj(profile) ? profile : {}, over = isObj(override) ? override : {};
  const read = (key, max) => clip(typeof over[key] === "string" ? over[key] : row[`home_${key}`], max);
  const flag = read("flag", 3).toLowerCase(), currency = read("currency", 4).toUpperCase();
  const carrier = read("carrier", LIMITS.carrier);
  return {
    flag: /^[a-z]{2}$/.test(flag) ? flag : "", country: read("country", CHECK_LIMITS.country), carrier,
    plan: carrier ? read("plan", LIMITS.homePlan) : "", currency: /^[A-Z]{3}$/.test(currency) ? currency : "",
  };
}

/**
 * What the search and the prompt need to know of a trip.
 * @param {{ start_date?: string, end_date?: string, travelers?: number, wizard_state?: object, itinerary_days?: unknown[] } | null} trip
 * @param {string} today the server's UTC date, YYYY-MM-DD
 * @returns {{ days: number, travellers: number, month: string, year: string }}
 *   month: when the trip starts, as words ("January 2027"), '' when unknown.
 *   year: the year of the check, for the searches (prices are today's).
 */
export function tripFacts(trip, today) {
  const start = /^(\d{4})-(\d{2})-\d{2}/.exec(typeof trip?.start_date === "string" ? trip.start_date : "");
  const name = start ? MONTHS[Number(start[2]) - 1] : undefined;
  const people = Math.round(Number(trip?.travelers) || Number(trip?.wizard_state?.travelers) || 1);
  return {
    days: Math.max(1, tripDayCount(trip)),
    travellers: Math.min(CHECK_LIMITS.travellers, Math.max(1, people)),
    month: name ? `${name} ${start[1]}` : "", year: String(today).slice(0, 4),
  };
}

/**
 * Whether to answer from what is stored or to search, and for which countries.
 * No country abroad: answer with no block. A stored block that holds every
 * country: answer with it, and with `cached` when a forced check was asked and
 * refused (mayRecheck: same day, same home plan). A forced check that is
 * allowed starts again from the first countries (`fresh`); otherwise the
 * countries the block lacks are filled. Two countries at most per call.
 * @param {{ stored: unknown, countries: { code: string, name: string }[], home: object, force: boolean, today: string }} input
 *   stored: trips.extras.connectivity as read. countries: from tripCountriesFor.
 * @returns {{ reply: { connectivity: object | null, remaining: number, cached?: true } | null,
 *   todo: { code: string, name: string }[], fresh: boolean }} reply: the answer to send now, or null when `todo` must be searched
 */
export function checkPlan({ stored, countries, home, force, today } = {}) {
  const trip = list(countries);
  if (!trip.length) return { reply: { connectivity: null, remaining: 0 }, todo: [], fresh: false };
  const asked = force === true;
  const fresh = asked && mayRecheck(stored, { home, today });
  const missing = fresh ? trip : missingCountries(stored, trip);
  if (missing.length) return { reply: null, todo: missing.slice(0, CHECK_LIMITS.countriesPerCall), fresh };
  return { reply: { connectivity: cleanBlock(stored), remaining: 0, ...(asked ? { cached: true } : {}) }, todo: [], fresh: false };
}

// The stored block without the countries the trip no longer visits: they would
// fill the four places of a block and leave no room for a new one.
function blockForTrip(stored, countries) {
  const block = cleanBlock(stored);
  const codes = new Set(list(countries).map((c) => c?.code));
  return block ? { ...block, countries: block.countries.filter((c) => codes.has(c.code)) } : null;
}

/**
 * The block to store after a call: the countries just checked merged into
 * what the row holds now (mergeBlock), without stored countries that left the trip.
 * @param {unknown} stored trips.extras.connectivity as freshly read
 * @param {object[]} entries from countryEntry
 * @param {{ countries: { code: string }[], home: object, at: string, fresh?: boolean }} opts at: the server's UTC date
 * @returns {{ v: 1, at: string, home: object, countries: object[] }}
 */
export function nextBlock(stored, entries, { countries, home, at, fresh = false } = {}) {
  return mergeBlock(blockForTrip(stored, countries), entries, { home, at, fresh });
}

/**
 * The block as it is sent back, and how many of the trip's countries it does not hold yet.
 * @param {unknown} block @param {{ code: string }[]} countries
 * @returns {{ connectivity: object | null, remaining: number }}
 */
export function replyOf(block, countries) {
  return { connectivity: cleanBlock(block), remaining: missingCountries(block, list(countries)).length };
}

// Words any plan's name may hold: they do not tell one plan from another.
const PLAN_WORDS = new Set(["plan", "plans", "mobile", "sim", "only", "data", "roaming", "allowance", "the", "4g", "5g"]);
const wordsOf = (text) => String(text ?? "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 1);

// True when a home option's plan is the plan the traveller named: they share a word that is not the
// carrier's name or a word any plan has. A named plan with no such word is looked for whole.
function isNamedPlan(plan, home) {
  const common = new Set([...PLAN_WORDS, ...wordsOf(home.carrier)]);
  const named = wordsOf(home.plan), found = wordsOf(plan);
  const own = named.filter((word) => !common.has(word));
  return own.length ? own.some((word) => found.includes(word)) : named.length > 0 && found.join("").includes(named.join(""));
}

const alnum = (text) => String(text ?? "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
// True when an option's name is the traveller's carrier, however the page writes it ("GOMO by Singtel", "GoMo"). No name is no other carrier.
function isCarrier(name, carrier) {
  const found = alnum(name), own = alnum(carrier);
  return !found || !own || found.includes(own) || own.includes(found);
}

// An option without what it claimed: `keys` set to null, not known, and no unlimited data or speed cap taken on trust.
function withoutFigures(option, keys) {
  return {
    ...option, known: false, ...Object.fromEntries(keys.map((key) => [key, null])),
    ...(option.unlimited === true ? { unlimited: false } : {}), ...(option.fullSpeedGb != null ? { fullSpeedGb: null } : {}),
  };
}

// The home option as the traveller's own: under the carrier they gave. What is not theirs is dropped,
// so the page reads "Check in app" and shows no figure: every figure of another carrier, a price that
// is not in the home money (a carrier bills in it; GoMo of Ireland prints euros), and data "in the
// plan" of a plan they did not name. The model's word alone is not enough for a price of nothing.
function asGiven(option, home) {
  const named = { ...option, name: home.carrier };
  if (!isCarrier(option.name, home.carrier)) return { ...withoutFigures(named, ["priceAmount", "priceCurrency", "dataGb", "validDays"]), included: false };
  if (option.included === true && !isNamedPlan(option.plan, home)) return { ...withoutFigures(named, ["dataGb", "validDays"]), included: false };
  const money = typeof option.priceCurrency === "string" ? option.priceCurrency.trim().toUpperCase() : "";
  const foreign = Boolean(home.currency) && option.priceAmount != null && money !== home.currency;
  return foreign ? { ...named, known: option.included === true, priceAmount: null, priceCurrency: null } : named;
}

/**
 * The model's answer with the home plan as the traveller gave it. With a
 * carrier and no home option in the answer, one is added as not known, so the
 * page says to check the carrier's app and never goes quiet about the plan.
 * A home option in the answer takes the traveller's carrier as its name, and
 * keeps `included` only for the plan they named: with no plan given, or for
 * another plan, it becomes not known (the page then reads "Check in app") and
 * loses its amount of data. So does one that names another carrier, with its
 * price, and one priced in money that is not the home country's loses the price.
 * With no carrier, a home option is taken out: nobody asked for one.
 * @param {unknown} answer { options, catches } @param {{ carrier?: string, plan?: string } | null} home
 * @returns {object} a new answer; the input is not changed
 */
export function withHomeRule(answer, home) {
  const raw = isObj(answer) ? answer : {};
  const options = list(raw.options), isHome = (o) => o?.kind === "home";
  if (!home?.carrier) return options.some(isHome) ? { ...raw, options: options.filter((o) => !isHome(o)) } : raw;
  if (options.some(isHome)) return { ...raw, options: options.map((o) => (isHome(o) ? asGiven(o, home) : o)) };
  return { ...raw, options: [...options, { kind: "home", name: home.carrier, plan: home.plan || "", known: false, included: false }] };
}

/**
 * What one checked country becomes: the entry to store, or null when the
 * check failed and the country must be tried again (no search answered, or
 * pages were read and no model answered). A search that found no page is an
 * answer: the country is stored with nothing confirmed, so it is not searched again.
 * @param {{ country: { code: string, name: string }, home: object,
 *   pages: { url: string, title?: string, snippet?: string, text?: string }[],
 *   searched: number, answer: unknown, days?: number, travellers?: number }} input
 *   pages: the list given to connectivityPrompt, with `text` still on each (the quote check reads it).
 *   searched: how many searches answered. answer: the model's parsed reply, null when none came.
 *   days, travellers: the trip, for choosing one pack among those a seller's page lists.
 * @returns {object | null} a country entry for nextBlock
 */
export function countryEntry({ country, home, pages, searched, answer, days, travellers } = {}) {
  const read = list(pages);
  if (!(searched > 0) || (read.length > 0 && !isObj(answer))) return null;
  // The packs are spread out first, so the home rule judges each pack of the home option by itself.
  return cleanCountry(withHomeRule(flatAnswer(answer), home), { code: country?.code, name: country?.name, pages: read, home, days, travellers });
}

/** True for a content type of text/html, whatever follows it. */
export function isHtml(contentType) {
  return String(contentType ?? "").split(";")[0].trim().toLowerCase() === "text/html";
}

/**
 * The bytes of a page as a string, in the charset its content type names (many carrier pages are not UTF-8), else UTF-8.
 * @param {Uint8Array | null} bytes @param {string | null} contentType
 * @returns {string} '' for no bytes
 */
export function htmlString(bytes, contentType) {
  if (!(bytes instanceof Uint8Array)) return "";
  const named = /charset\s*=\s*["']?([\w.:-]+)/i.exec(String(contentType ?? ""))?.[1];
  try {
    return new TextDecoder(named || "utf-8").decode(bytes);
  } catch {
    // A charset this runtime does not know: read it as UTF-8, the quote check drops what does not survive.
    return new TextDecoder().decode(bytes);
  }
}
