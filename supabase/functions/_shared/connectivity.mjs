// SIM and data: what a traveller can use for mobile data in each country of a
// trip (home plan roaming, travel eSIM, local SIM, pocket wifi), as facts found
// by the trip-connectivity function and kept in trips.extras.connectivity.
// This file holds the shape of that block, its limits and its cleaning. The
// pick, the cost and the need are worked out when the page is drawn and never
// stored (connectivity-rank.mjs), so they stay true when the trip changes.
// Pure (Deno, Node and the browser), tested in connectivity.test.mjs. The app
// reads this file too (js/components/trip-connectivity.js); the search and
// prompt parts are in connectivity-prompt.mjs.
import { clip } from "./chat-plan.mjs";

/** The limits of the stored block. `packs`: the most times one pack is bought to cover a trip. */
export const LIMITS = Object.freeze({
  countries: 4, options: 5, sources: 8, perKind: Object.freeze({ home: 1, esim: 2, local: 1, wifi: 1 }),
  name: 40, plan: 40, carrier: 40, homePlan: 60, networks: 4, network: 24, where: 32, setup: 3, setupLine: 32,
  url: 300, priceMax: 100_000, gbMin: 0.1, gbMax: 1000, daysMax: 365, bytes: 12_000, packs: 4,
});
/** Travel eSIM sellers an option may name; any other eSIM is dropped. */
export const TRUSTED_ESIM = Object.freeze(["Ubigi", "Airalo", "Nomad", "Saily", "Holafly"]);
/** The closed lists of an option: its kind, what happens to the phone number, hotspot, when to get it, what it needs, what to watch. */
export const KINDS = Object.freeze(["home", "esim", "local", "wifi"]);
export const NUMBERS = Object.freeze(["kept", "local", "none", "unknown"]);
export const HOTSPOTS = Object.freeze(["yes", "no", "unknown"]);
export const WHENS = Object.freeze(["before", "arrival", "either"]);
export const NEEDS = Object.freeze(["esim_phone", "unlocked_phone", "passport", "face_scan", "visa", "vpn", "app"]);
/** What the model may say of an option. Each is kept only when the cited page prints words for it (connectivity-facts.mjs). */
export const ASKED_CATCHES = Object.freeze(["auto_renew", "throttled", "install_before", "daily_fee", "firewall", "registration_wait"]);
/**
 * What the checks set by themselves, never the model: an allowance in the plan depends on when the plan
 * was taken; the carrier's own pages show roaming data for the country in some of its plans; roaming on
 * the home plan is data only; a pack starts by itself some days after it is bought; the price is a sale price.
 */
export const CODE_CATCHES = Object.freeze(["plan_vintage", "in_some_plans", "data_only", "activate_by", "sale_price"]);
export const CATCHES = Object.freeze(["plan_vintage", ...ASKED_CATCHES, ...CODE_CATCHES.filter((key) => key !== "plan_vintage")]);
/** Countries where a local SIM is never the pick, and the reason shown. */
export const LOCAL_CATCH = Object.freeze({ cn: "firewall", in: "registration_wait" });
/**
 * What rankOptions calls a row, and why: the pick's reasons, then the reasons of the rest.
 * `check_plan` and `fallback` come together: the home plan may already hold the data, so it is to be
 * checked first and no pick is named; the option that would have been the pick is the fallback.
 */
export const TAGS = Object.freeze(["pick", "check_plan", "fallback", "runner_up", "dearer", "part_cover", "check_app", "unconfirmed", "not_advised"]);
export const PICK_WHYS = Object.freeze(["in_plan", "keeps_number", "cheapest_cover", "long_stay", "only_option"]);
export const OTHER_WHYS = Object.freeze(["may_be_in_plan", "close_second", "costs_more", "less_data", "shorter_validity", "price_unconfirmed", "cap_unconfirmed", "firewall", "registration_wait", "group_only"]);
/**
 * The numbers of the pick rules: data a person uses a day, how far over the
 * cheapest eSIM a home pack may cost and still win (a factor, or a margin in
 * US dollars), the stay after which a local SIM is worth it, the group
 * size pocket wifi needs, and the validity from which a local SIM is one that
 * is topped up (a shorter visitor SIM is bought once, never several times).
 */
export const RULES = Object.freeze({ gbPerDay: 0.85, homeFactor: 1.5, marginUsd: 8, longStayDays: 30, group: 3, renewDays: 28 });

const DAY_MS = 86_400_000;
const isObj = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const lower = (v) => (typeof v === "string" ? v.trim().toLowerCase() : "");
const isCode = (v) => /^[a-z]{2}$/.test(v);
const isIsoDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)
  && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const inRange = (v, min, max) => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : null);
const oneOf = (v, allowed, fallback) => (allowed.includes(v) ? v : fallback);
const subset = (v, allowed) => allowed.filter((key) => list(v).includes(key));
const byteSize = (value) => new TextEncoder().encode(JSON.stringify(value)).length;

/**
 * One line of stored text: tags, markdown and the glyphs the app never shows
 * (dashes, middle dots, bullets, arrows, ellipses) are taken out, then it is clipped.
 * @param {unknown} value @param {number} max @returns {string} '' for anything that is not text
 */
export function tidyText(value, max) {
  if (typeof value !== "string" && typeof value !== "number") return "";
  const plain = String(value)
    .replace(/<[^<>]*>/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*`#>]+|_{2,}|~{2,}/g, " ")
    .replace(/^\s*-\s+/, "")
    .replace(/\s*\u2192\s*/g, " to ")
    .replace(/[\u2012\u2015]/g, "\u2014")
    .replace(/[\u2027\u2219\u25cf\u25e6\u2023\u2043]/g, "\u2022");
  const whole = clip(plain, 4000);
  // A cut lands between words where it can: "vending machi" reads as a fault.
  const inWord = whole.length > max && /\S/.test(whole[max]) && whole.slice(0, max).includes(" ");
  const cut = inWord ? whole.slice(0, whole.lastIndexOf(" ", max)) : whole.slice(0, max);
  return cut.replace(/^[,\s]+|[,\s]+$/g, "");
}
const lines = (v, max, length) => [...new Set(list(v).map((s) => tidyText(s, length)).filter(Boolean))].slice(0, max);

// Campaign, partner and click marks, as search results carry them (srsltid and rfsn came back from the live search).
const TRACKING = /^(utm_.*|ref|aff.*|gclid|gbraid|wbraid|srsltid|fbclid|msclkid|rfsn|irclickid)$/i;
/**
 * A source link as stored: https only, no login part, tracking parameters and the fragment removed.
 * @param {string | { url?: string }} value @returns {{ url: string, host: string } | null}
 */
export function cleanSource(value) {
  const raw = typeof value === "string" ? value : isObj(value) && typeof value.url === "string" ? value.url : "";
  let parsed;
  try { parsed = new URL(raw); } catch { return null; }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) return null;
  const query = [...parsed.searchParams].filter(([key]) => !TRACKING.test(key));
  const url = `${parsed.origin}${parsed.pathname}${query.length ? `?${new URLSearchParams(query)}` : ""}`;
  const host = parsed.hostname.replace(/^www\./, "");
  return url.length <= LIMITS.url && host.includes(".") ? { url, host } : null;
}

/**
 * The home plan as stored in the block. No carrier means no home plan: carrier and plan are ''.
 * @param {unknown} value any object with flag, carrier, plan, currency; other keys are dropped
 * @returns {{ flag: string, carrier: string, plan: string, currency: string }}
 */
export function cleanHome(value) {
  const home = isObj(value) ? value : {};
  const carrier = tidyText(home.carrier, LIMITS.carrier);
  const currency = typeof home.currency === "string" ? home.currency.trim().toUpperCase() : "";
  return {
    flag: isCode(lower(home.flag)) ? lower(home.flag) : "", carrier,
    plan: carrier ? tidyText(home.plan, LIMITS.homePlan) : "", currency: /^[A-Z]{3}$/.test(currency) ? currency : "",
  };
}

/** True when two home plans are the same country, carrier, plan and currency; case and spacing do not count. */
export function sameHome(a, b) {
  const x = cleanHome(a), y = cleanHome(b);
  return x.flag === y.flag && x.currency === y.currency && lower(x.carrier) === lower(y.carrier) && lower(x.plan) === lower(y.plan);
}

function cleanPrice(price) {
  const amount = inRange(price?.amount, 0, LIMITS.priceMax);
  const currency = typeof price?.currency === "string" ? price.currency.trim().toUpperCase() : "";
  return amount !== null && /^[A-Z]{3}$/.test(currency) ? { amount, currency } : null;
}

// An eSIM's name is its seller, written one way (the logo list reads it); '' when the seller is not trusted.
const trustedSeller = (name) => TRUSTED_ESIM.find((seller) => new RegExp(`\\b${seller}\\b`, "i").test(name)) || "";

/**
 * One option with every field in range, or null for a kind or a name that cannot be stored.
 * `src` is checked against the sources by cleanEntry.
 * @param {unknown} raw an option with its price nested ({ amount, currency }) @returns {object | null}
 */
export function cleanOption(raw) {
  if (!isObj(raw) || !KINDS.includes(raw.kind)) return null;
  const name = raw.kind === "esim" ? trustedSeller(tidyText(raw.name, 120)) : tidyText(raw.name, LIMITS.name);
  if (!name) return null;
  const included = raw.kind === "home" && raw.included === true;
  const price = cleanPrice(raw.price);
  return {
    kind: raw.kind, name, plan: tidyText(raw.plan, LIMITS.plan),
    known: raw.known === true && (included || price !== null), included,
    price, perDay: raw.perDay === true,
    dataGb: inRange(raw.dataGb, LIMITS.gbMin, LIMITS.gbMax), unlimited: raw.unlimited === true,
    fullSpeedGb: inRange(raw.fullSpeedGb, LIMITS.gbMin, LIMITS.gbMax),
    // The data figure is for each day (a daily fair use cap), not for the whole pack.
    dataPerDay: raw.dataPerDay === true,
    validDays: Number.isInteger(raw.validDays) ? inRange(raw.validDays, 1, LIMITS.daysMax) : null,
    networks: lines(raw.networks, LIMITS.networks, LIMITS.network),
    number: oneOf(raw.number, NUMBERS, "unknown"), hotspot: oneOf(raw.hotspot, HOTSPOTS, "unknown"),
    where: tidyText(raw.where, LIMITS.where), when: oneOf(raw.when, WHENS, "either"),
    needs: subset(raw.needs, NEEDS), setup: lines(raw.setup, LIMITS.setup, LIMITS.setupLine),
    // An allowance inside a monthly plan depends on when the plan was taken, so it always carries that warning.
    catches: subset(included ? [...list(raw.catches), "plan_vintage"] : raw.catches, CATCHES),
    src: Number.isInteger(raw.src) && raw.src >= 0 ? raw.src : null,
  };
}

// An option must cite a source that is there. The home option is kept without one, as not known.
function anchored(option, sources) {
  if (option.src !== null && sources[option.src]) return option;
  return option.kind === "home" ? { ...option, known: false, src: null } : null;
}

// An option that holds no figure (no price, no amount of data, no validity) says nothing a card can
// show but a name. The home plan stays without one: it says where to check.
const says = (o) => o.kind === "home" || o.price !== null || o.dataGb !== null || o.unlimited || o.validDays !== null;

// The first options of each kind, up to its count, each name once.
function capKinds(options) {
  return options.reduce((kept, option) => {
    const same = kept.filter((o) => o.kind === option.kind);
    const fits = same.length < LIMITS.perKind[option.kind] && !same.some((o) => lower(o.name) === lower(option.name));
    return fits ? [...kept, option] : kept;
  }, []);
}

/**
 * One country of the block, cleaned: enum values outside the lists become
 * 'unknown' or are dropped, strings are clipped and stripped, an eSIM from an
 * unlisted seller or an option with no source is dropped (the home option is
 * kept as known: false with src: null), so is an option other than the home
 * plan that holds no price, no data and no validity, and only the cited sources stay.
 * A country may hold no options: it was checked and nothing was found.
 * @param {unknown} raw { code, name, catches, sources: [{ url } | url], options: [...] }
 * @returns {{ code: string, name: string, catches: string[], sources: { url: string, host: string }[], options: object[] } | null}
 *   null when the country code is not two letters
 */
export function cleanEntry(raw) {
  if (!isObj(raw) || !isCode(lower(raw.code))) return null;
  const sources = list(raw.sources).map(cleanSource);
  const kept = capKinds(list(raw.options).map(cleanOption).filter(Boolean).map((o) => anchored(o, sources)).filter(Boolean).filter(says));
  const cited = [...new Set(kept.map((o) => o.src).filter((src) => src !== null))].sort((a, b) => a - b);
  return {
    code: lower(raw.code), name: tidyText(raw.name, LIMITS.name) || lower(raw.code).toUpperCase(),
    catches: subset(raw.catches, CATCHES), sources: cited.map((index) => sources[index]),
    options: kept.map((o) => ({ ...o, src: o.src === null ? null : cited.indexOf(o.src) })),
  };
}

/**
 * The countries a trip needs mobile data for: the unique destination flags in
 * wizard order (every city of a multi-city plan, else the one destination),
 * without the home country, four at most.
 * @param {object} wizardState trips.wizard_state @param {string} homeFlag the profile's home_flag
 * @returns {{ code: string, name: string }[]}
 */
export function tripCountriesFor(wizardState, homeFlag) {
  const ws = isObj(wizardState) ? wizardState : {};
  const home = lower(homeFlag);
  const found = new Map();
  for (const place of list(ws.multiCity ? ws.destinations : [ws.destination])) {
    // A region flag (gb-sct) is read as its country.
    const code = /^([a-z]{2})(-[a-z]{2,3})?$/.exec(lower(place?.flag))?.[1] ?? "";
    if (!code || code === home || found.has(code)) continue;
    found.set(code, { code, name: tidyText(place.country, LIMITS.name) || code.toUpperCase() });
  }
  return [...found.values()].slice(0, LIMITS.countries);
}

/**
 * The length of a trip in days, as the trip page counts it: the span of its
 * dates, else its itinerary rows, else one day for a lone start date, else 0.
 * @param {{ start_date?: string, end_date?: string, itinerary_days?: unknown[] }} trip @returns {number}
 */
export function tripDayCount(trip) {
  const day = (v) => (typeof v === "string" && isIsoDate(v.slice(0, 10)) ? v.slice(0, 10) : null);
  const start = day(trip?.start_date);
  const end = start ? day(trip?.end_date) : null;
  if (end && end >= start) return Math.round((Date.parse(end) - Date.parse(start)) / DAY_MS) + 1;
  return list(trip?.itinerary_days).length || (start ? 1 : 0);
}

/** The data one person needs for a trip of `days`, in GB: 0.85 a day, rounded up, at least 1. */
export function needGb(days) {
  return Math.max(1, Math.ceil((Number(days) || 0) * RULES.gbPerDay));
}

/**
 * A stored block made safe to draw, or null when it is malformed (the page
 * then shows the empty state). Every country and option goes through
 * cleanEntry; a block with no country, a wrong version or date, or over 12 kB is refused.
 * @param {unknown} value trips.extras.connectivity
 * @returns {{ v: 1, at: string, home: object, countries: object[] } | null}
 */
export function cleanBlock(value) {
  if (!isObj(value) || value.v !== 1 || !isIsoDate(value.at) || !Array.isArray(value.countries)) return null;
  const entries = value.countries.map(cleanEntry).filter(Boolean);
  const countries = entries.filter((c, index) => entries.findIndex((e) => e.code === c.code) === index).slice(0, LIMITS.countries);
  const block = { v: 1, at: value.at, home: cleanHome(value.home), countries };
  return countries.length > 0 && byteSize(block) <= LIMITS.bytes ? block : null;
}

// What a block over 12 kB loses first: pocket wifi, then the local SIM, then an eSIM, the home plan last.
const DROP_ORDER = Object.freeze(["wifi", "local", "esim", "home"]);
// The options without the last one of the kind that goes first, wherever it stands in the list.
function withoutLeast(options) {
  const kind = DROP_ORDER.find((k) => options.some((o) => o.kind === k));
  const at = options.map((o) => o.kind).lastIndexOf(kind);
  return options.filter((_, index) => index !== at);
}

// Over 12 kB: the fullest country loses one option (see DROP_ORDER), until the block fits.
function fitted(block) {
  if (byteSize(block) <= LIMITS.bytes) return block;
  const most = Math.max(...block.countries.map((c) => c.options.length));
  if (!(most > 0)) return block;
  const at = block.countries.map((c) => c.options.length).lastIndexOf(most);
  const countries = block.countries.map((c, index) => (index === at ? cleanEntry({ ...c, options: withoutLeast(c.options) }) : c));
  return fitted({ ...block, countries });
}

/**
 * The block to store after a check. Entries (from cleanCountry) replace the
 * stored countries of the same code in place and new ones are added, four at
 * most. A new block starts, dated `at`, when `fresh` is set, nothing valid is
 * stored, or the home plan changed (one block never mixes two plans).
 * Otherwise the block keeps the date of its first check, the older one.
 * With no entries and nothing stored the block has no countries, and cleanBlock refuses it.
 * @param {unknown} stored trips.extras.connectivity as read
 * @param {object[]} entries countries just checked
 * @param {{ home: object, at: string, fresh?: boolean }} opts at: the server's UTC date, YYYY-MM-DD
 * @returns {{ v: 1, at: string, home: object, countries: object[] }}
 */
export function mergeBlock(stored, entries, { home, at, fresh = false } = {}) {
  const now = cleanHome(home);
  const old = fresh ? null : cleanBlock(stored);
  const base = old && sameHome(old.home, now) ? old : null;
  // A Map keeps each code at its first place and its last entry.
  const added = new Map(list(entries).map(cleanEntry).filter(Boolean).map((c) => [c.code, c]));
  const kept = base ? base.countries.map((c) => added.get(c.code) || c) : [];
  const extra = [...added.values()].filter((c) => !kept.some((k) => k.code === c.code));
  return fitted({ v: 1, at: base ? base.at : at, home: now, countries: [...kept, ...extra].slice(0, LIMITS.countries) });
}

/**
 * The trip countries a block does not hold yet, in trip order.
 * @param {unknown} block @param {{ code: string, name: string }[]} countries from tripCountriesFor
 */
export function missingCountries(block, countries) {
  const held = new Set((cleanBlock(block)?.countries || []).map((c) => c.code));
  return list(countries).filter((c) => !held.has(c?.code));
}

/**
 * Whether a forced check may run: the stored check is from before `today`, or
 * the home plan changed since, or nothing valid is stored. Otherwise the
 * stored block is returned as it is, so a tap cannot spend searches twice in a day.
 * @param {unknown} stored @param {{ home: object, today: string }} opts today: UTC date, YYYY-MM-DD
 */
export function mayRecheck(stored, { home, today } = {}) {
  const block = cleanBlock(stored);
  if (!block) return true;
  return (isIsoDate(today) && block.at < today) || !sameHome(block.home, home);
}
