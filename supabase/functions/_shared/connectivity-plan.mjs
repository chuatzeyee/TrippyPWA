// SIM and data, the home plan read by code: which pages are the carrier's own, the lists of roaming
// destinations they link to, the allowance a page prints after the name of a monthly plan, and whether
// the group of countries that allowance is for holds the country of the trip. A model reads the same
// pages, but which group a country belongs to is not left to it: asked about China on a plan with
// "28GB Asia ( 24 destinations )", it answered "check in app" eight times out of eight, and the page
// then named a paid eSIM as the pick. Pure (Deno and Node), tested in connectivity-plan.test.mjs on
// pages of the live run. The app never loads this file.
import { cleanSource } from "./connectivity.mjs";

// Country endings that sites use as plain names: under one of these a carrier is not "of another country".
const OPEN_ENDINGS = new Set(["io", "co", "me", "tv", "ai", "cc", "to", "ly", "fm", "gg"]);
// How far after the name of a plan its allowances must be printed to count as that plan's.
const PLAN_REACH = 240;
// The words a carrier calls a group of countries by. A closed list: any other capital word of a plan card is not a group.
const REGION = /(?<![\p{L}\p{N}])(asia[- ]pacific|asia|apac|europe|eu|worldwide|global|international|americas?|africa|middle east|oceania)(?![\p{L}\p{N}])/iu;
const LABEL_MAX = 70;
const LIST_WORDS = /destinations?|countries|coverage/i;

const isObj = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const escaped = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Letters and digits only, lower case: how a carrier's name is set against a host. */
export const alnum = (v) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
/** A two letter country code in lower case, '' for anything else. */
export const flagOf = (flag) => (/^[a-z]{2}$/i.test(String(flag ?? "")) ? String(flag).toLowerCase() : "");
/** What the checks read of a page: its title, its search snippet and its text. */
export const wordsOf = (page) => `${page?.title ?? ""} ${page?.snippet ?? ""} ${page?.text ?? ""}`.normalize("NFKC");

/**
 * How far a host is the traveller's carrier: 2 its site in the home country, 1 its name under a general
 * ending (or with no home country known), 0 another site, -1 its name under another country's ending,
 * which is another company (gomo.ie is not GOMO of Singapore).
 * @param {string} host @param {string} slug the carrier's name through alnum @param {string} flag the home country, lower case
 */
export function carrierRank(host, slug, flag) {
  const named = slug.length > 1 && (host.split(".").some((part) => alnum(part) === slug) || (slug.length >= 4 && alnum(host).includes(slug)));
  if (!named) return 0;
  const ending = host.slice(host.lastIndexOf(".") + 1), homeEnding = flag === "gb" ? "uk" : flag;
  if (!homeEnding) return 1;
  if (ending === homeEnding) return 2;
  return ending.length === 2 && !OPEN_ENDINGS.has(ending) ? -1 : 1;
}

/** True for a page on the carrier's own site (in the home country, or under a general ending). */
export const isCarrierSite = (url, carrier, flag) => carrierRank(cleanSource(url)?.host ?? "", alnum(carrier), flagOf(flag)) > 0;

/** The name of a plan as a page may print it: its words in a row, whatever marks stand between them. Null for no name. */
export function planPattern(plan) {
  const parts = String(plan ?? "").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  return parts.length ? new RegExp(`(?<![\\p{L}\\p{N}])${parts.join("[^\\p{L}\\p{N}]{0,3}")}(?![\\p{L}\\p{N}])`, "giu") : null;
}

const plainText = (html) => html.replace(/<[^<>]*>/g, " ").replace(/&amp;/gi, "&").replace(/\s+/g, " ").trim();

/**
 * The lists of roaming destinations a carrier page links to, on the same site: a plan card prints
 * "28GB Asia (24 destinations)" and only the page behind those words says which countries they are.
 * A link counts when its address or its words speak of roaming and of destinations, countries or
 * coverage. Each address once, cleaned of tracking marks, in page order.
 * @param {string} html the page as fetched @param {string} pageUrl its address
 * @param {number} [max] two unless told
 * @returns {string[]} none for a page that is not text or an address that is not https
 */
export function roamingLists(html, pageUrl, max = 2) {
  const from = cleanSource(pageUrl);
  if (typeof html !== "string" || !from) return [];
  const found = [];
  for (const hit of html.matchAll(/<a\b[^>]{0,2000}?\bhref\s*=\s*["']([^"']{1,600})["'][^>]{0,2000}>([^]{0,300}?)<\/a>/gi)) {
    if (found.length >= max) break;
    let link = null;
    try { link = cleanSource(new URL(hit[1].replace(/&amp;/gi, "&"), from.url).href); } catch { link = null; }
    if (!link || link.host !== from.host || link.url === from.url || found.includes(link.url)) continue;
    const about = `${new URL(link.url).pathname.replace(/[-_/.]+/g, " ")} ${plainText(hit[2])}`;
    if (/roam/i.test(about) && LIST_WORDS.test(about)) found.push(link.url);
  }
  return found;
}

/** The group of countries a text names (asia, worldwide, europe), in lower case; '' for none. */
export function regionOf(text) {
  return REGION.exec(String(text ?? "").normalize("NFKC"))?.[1].toLowerCase().replace(/-/g, " ") ?? "";
}

// Every country by its code and its English name, from the runtime's own list (no list is kept here).
// "Hong Kong SAR China" and "Myanmar (Burma)" read as pages write them.
// ponytail: English names only, and a page's other spelling of a country is not found; a pack is then kept as before.
const COUNTRY_NAMES = (() => {
  try {
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
    return letters.flatMap((a) => letters.map((b) => `${a}${b}`)).map((code) => [code.toLowerCase(), names.of(code)])
      .filter(([code, name]) => typeof name === "string" && name.toLowerCase() !== code && !/unknown/i.test(name))
      .map(([code, name]) => [code, new RegExp(`(?<![\\p{L}\\p{N}])${escaped(name.replace(/ SAR China$/, "").replace(/\s*\(.*\)$/, ""))}(?![\\p{L}\\p{N}])`, "giu")]);
  } catch { return []; }
})();

/** The codes of the countries a text names (English names, as whole words), in lower case. */
export function countriesIn(text) {
  const words = String(text ?? "").normalize("NFKC");
  return COUNTRY_NAMES.filter(([, name]) => words.search(name) >= 0).map(([code]) => code);
}

/**
 * The place a text names last: a group of countries (REGION) or one country, whichever is printed
 * furthest on. In a row of a table that is the place the row is for.
 * @param {string} text
 * @returns {{ region: string, code: string } | null} one of the two is ''; null when the text names no place
 */
export function lastPlaceIn(text) {
  const words = String(text ?? "").normalize("NFKC");
  const lastOf = (pattern) => [...words.matchAll(pattern)].at(-1) ?? null;
  const group = lastOf(new RegExp(REGION.source, "giu"));
  const lands = COUNTRY_NAMES.map(([code, name]) => ({ code, hit: lastOf(name) })).filter((land) => land.hit).sort((a, b) => b.hit.index - a.hit.index)[0] ?? null;
  if (!group && !lands) return null;
  return group && (!lands || group.index > lands.hit.index) ? { region: group[1].toLowerCase().replace(/-/g, " "), code: "" } : { region: "", code: lands.code };
}

const nameOf = (country) => String((isObj(country) ? country.name : country) ?? "").trim();
const named = (name) => new RegExp(`(?<![\\p{L}\\p{N}])${escaped(name)}(?![\\p{L}\\p{N}])`, "iu");
// The group as a page writes it, alone: "asia" is not the Asia of "Asia Pacific".
const regionPattern = (region) => `(?<![\\p{L}\\p{N}])${escaped(region).replace(/ /g, "[- ]")}(?![\\p{L}\\p{N}])${region.includes("pacific") ? "" : "(?![- ]pacific)"}`;
const ownPages = (pages, home) => list(pages).map((page, at) => ({ page, at })).filter(({ page }) => isObj(page) && isCarrierSite(page.url, home?.carrier, home?.flag));

/**
 * Whether the carrier's own pages say a group of countries holds a country. Two things count: a page
 * of the carrier that is the list of that group (its title or address names the group and
 * destinations, countries or coverage) and prints the country; or a sentence that names the country
 * among the destinations of the group ("24 Asia destinations incl. China & Japan"). A page that only
 * mentions both does not, nor does a list that says the country is left out.
 * @param {string} region from regionOf @param {{ name: string } | string} country
 * @param {{ url: string, title?: string, snippet?: string, text?: string }[]} pages the pages supplied to the model
 * @param {{ carrier?: string, flag?: string } | null} home whose site counts
 */
export function regionHolds(region, country, pages, home) {
  const name = nameOf(country);
  if (!region || !name) return false;
  const group = regionPattern(region), place = named(name);
  const lists = new RegExp(group, "iu");
  const sentence = new RegExp(`${group}(?:\\s+[\\p{L}&-]+){0,2}\\s+(?:destinations|countries),?\\s+(?:incl\\.?|including|such as|like)(?![\\p{L}])[^.!?]{0,80}?${place.source}`, "iu");
  const leftOut = new RegExp(`(?:exclud\\p{L}+|except(?: for)?|not (?:available|included|covered) in|outside)\\s+(?:[\\p{L},&]+\\s+){0,6}?${place.source}`, "iu");
  return ownPages(pages, home).some(({ page }) => {
    const words = wordsOf(page);
    if (leftOut.test(words)) return false;
    let path = "";
    try { path = new URL(page.url).pathname.replace(/[-_/.]+/g, " "); } catch { path = ""; }
    const head = `${page.title ?? ""} | ${path}`.normalize("NFKC");
    return (lists.test(head) && LIST_WORDS.test(head) && place.test(words)) || sentence.test(words);
  });
}

// Every amount of data a text prints, with the words that say what it is for: "28GB Asia ( 24 destinations )"
// is 28 with "Asia ( 24 destinations )". The words end at the next number, at the end of a sentence, or
// after the count of destinations in brackets. An amount followed by its price is a pack, not an allowance.
function allowancesIn(text) {
  const found = [];
  for (const hit of text.matchAll(/(unlimited)\*?(?![\p{L}])|(\d[\d,]*(?:\.\d+)?)\s?(GB|MB)(?![\p{L}])/giu)) {
    const rest = text.slice(hit.index + hit[0].length, hit.index + hit[0].length + LABEL_MAX + 30);
    const label = (/^[^\d(]*(?:\(\s*\d+\s+(?:destinations|countries)\s*\))?/i.exec(rest)?.[0] ?? "").split(/[.!?](?:\s|$)/)[0].slice(0, LABEL_MAX);
    const after = rest.slice(label.length, label.length + 12);
    if (/^\s*(?:for|at|[-:=])?\s*(?:[$£€¥]|[A-Z]{1,3}\$|[A-Z]{3}\s?\d)/.test(after) || /[$£€¥]\s*$/.test(label)) continue;
    const amount = hit[1] ? null : Number.parseFloat(hit[2].replace(/,/g, "")) / (hit[3].toUpperCase() === "MB" ? 1000 : 1);
    if (amount !== null && !(amount > 0)) continue;
    found.push({ dataGb: amount, unlimited: Boolean(hit[1]), label });
  }
  return found;
}

// True when the words after an amount say it is for the country: they name it, or they are a row of
// country codes that holds its code ("MY ID TH TW AU"), or they name a group the carrier says holds it.
function covers(label, country, pages, home) {
  const name = nameOf(country), code = flagOf(country?.code).toUpperCase();
  if (name && named(name).test(label)) return true;
  const tokens = label.match(/\p{L}+/gu) || [];
  if (code && tokens.length > 0 && tokens.every((token) => /^[A-Z]{2}$/.test(token))) return tokens.includes(code);
  return regionHolds(regionOf(label), country, pages, home);
}

// What a page prints after each mention of the plan: up to PLAN_REACH characters, and never past the
// monthly price of the next plan card: a monthly price that comes after the first amount of data (one
// before it is the plan's own price).
const AMOUNT = /unlimited|\d\s?(?:GB|MB)(?![\p{L}])/iu;
const MONTHLY = /[$£€¥]\s?\d[\d.,]*\s?(?:\/|per\s|a\s)\s?(?:mth|mo|month)(?![\p{L}])/iu;
// A capital word right after the name is the rest of another plan's name ("5G+ Value Plus" is not
// "5G+ Value", nor is "5G+ Core" the plan "5G+"), unless it is a word a card writes after any name. Only
// what stands inside a name may part the two, never the end of a sentence. No "i" flag: the capital is the sign.
const RUNS_ON = /^[\s+&/-]{1,3}(\p{Lu}[\p{L}\p{N}]*)/u;
const CARD_WORDS = /^(?:plans?|sim|deal|offer|promo|roaming|unlimited|gets?|includes?|with|from|at|for|is|has|now|you|your|and|the)$/i;
const runsOn = (after) => { const word = RUNS_ON.exec(after)?.[1] ?? ""; return word !== "" && !CARD_WORDS.test(word); };
// Where the next plan of the same family begins: the first word of the name before another capital word
// or a number ("5G+ Core" after "5G+ Value"; "5G speeds" is no plan). -1 for a name of one word, or none.
function nextSibling(after, plan) {
  const parts = String(plan ?? "").match(/[\p{L}\p{N}]+/gu) || [];
  if (parts.length < 2) return -1;
  const first = new RegExp(`(?<![\\p{L}\\p{N}])${escaped(parts[0])}(?![\\p{L}\\p{N}])`, "giu");
  return [...after.matchAll(first)].find((hit) => /^[^\p{L}\p{N}]{0,3}[\p{Lu}\d]/u.test(after.slice(hit.index + hit[0].length)))?.index ?? -1;
}

/**
 * What a page prints after each mention of a plan, as far as it is that plan's: up to PLAN_REACH
 * characters, never past the next mention of the name, the next plan of the same family, or the monthly
 * price of the next card. A mention that runs on into another plan's name is not one.
 * @param {string} words the page as wordsOf gives it @param {string} plan the name the traveller gave
 * @returns {string[]} one stretch of text for each mention
 */
export function planWindows(words, plan) {
  const name = planPattern(plan);
  if (!name) return [];
  const hits = [...words.matchAll(name)];
  return hits.flatMap((hit, at) => {
    const from = hit.index + hit[0].length;
    if (runsOn(words.slice(from, from + 60))) return [];
    const reach = words.slice(from, Math.min(from + PLAN_REACH, hits[at + 1]?.index ?? Infinity));
    const sibling = nextSibling(reach, plan);
    const after = sibling < 0 ? reach : reach.slice(0, sibling);
    const first = Math.max(0, after.search(AMOUNT));
    const next = after.slice(first).search(MONTHLY);
    return [next < 0 ? after : after.slice(0, first + next)];
  });
}

/**
 * The roaming data the traveller's monthly plan holds for a country, as the carrier's own pages print
 * it: the amounts right after the name of the plan (planWindows: the name itself, not a longer one that
 * begins with it), of which the ones whose group holds the country count (see regionHolds); the largest
 * of those, from the first page that prints it. Null when no page
 * of the carrier names the plan, or none ties an amount to the country: the answer is then "not known",
 * never a guess.
 * @param {{ pages: { url: string, title?: string, snippet?: string, text?: string }[],
 *   home: { carrier?: string, plan?: string, flag?: string } | null, country: { code: string, name: string } }} input
 *   pages: the list given to the model, in the same order
 * @returns {{ src: number, dataGb: number | null, unlimited: boolean } | null} src: the place of the page in `pages`
 */
export function planAllowance({ pages, home, country } = {}) {
  if (!home?.carrier || !home?.plan) return null;
  const found = ownPages(pages, home).flatMap(({ page, at }) => planWindows(wordsOf(page), home.plan)
    .flatMap(allowancesIn).filter((a) => covers(a.label, country, pages, home)).map((a) => ({ src: at, dataGb: a.dataGb, unlimited: a.unlimited })));
  const size = (a) => (a.unlimited ? Infinity : a.dataGb);
  return found.sort((a, b) => size(b) - size(a) || a.src - b.src)[0] ?? null;
}

/**
 * Whether the carrier's own pages print roaming data for the country as part of some monthly plan,
 * whichever plan it is. It is the reason to check the plan before buying anything: of ten GOMO plans,
 * nine hold data for Japan, and a customer who named no plan was told to buy an eSIM.
 * @param {{ pages: object[], home: { carrier?: string, flag?: string } | null, country: { code: string, name: string } }} input
 */
export function plansCover({ pages, home, country } = {}) {
  if (!home?.carrier) return false;
  return ownPages(pages, home).some(({ page }) => allowancesIn(wordsOf(page)).some((a) => covers(a.label, country, pages, home)));
}
