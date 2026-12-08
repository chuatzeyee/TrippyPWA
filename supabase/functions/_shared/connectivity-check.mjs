// SIM and data, the check of a model's answer against the pages it cites: every price, amount of
// data and validity must be printed on the cited page with its unit; a price cut for the readers of a
// site, a price "from" some amount and what a plan costs a month are not the price of a pack; the name
// of a shop must stand beside its price; an allowance in the monthly plan is read by code
// (connectivity-plan.mjs) and the facts that are words are held against the page (connectivity-facts.mjs).
// Then one pack is kept for each seller. Pure (Deno and Node), tested in connectivity-clean.test.mjs
// and connectivity-check.test.mjs. The app never loads this file.
import { KINDS, LOCAL_CATCH, cleanEntry, cleanOption, cleanSource } from "./connectivity.mjs";
import { packCost } from "./connectivity-rank.mjs";
import { countriesIn, isCarrierSite, lastPlaceIn, planAllowance, planWindows, plansCover, regionHolds, regionOf, wordsOf } from "./connectivity-plan.mjs";
import { checkedFacts } from "./connectivity-facts.mjs";
import { PACK_FIELDS, PAGE_LIMITS, sellerOf } from "./connectivity-prompt.mjs";

const isObj = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);

// 26,99 is a decimal comma (two digits after one comma); 3,000 and 12,000 are thousands.
const amountOf = (token) => Number.parseFloat(/^\d+,\d{2}$/.test(token) ? token.replace(",", ".") : token.replace(/,/g, ""));

// Every number printed in a text, with what stands right before and after it: 15, 15.00 and 3,000 read
// as 15, 15 and 3000. A network generation (5G) is not a number. `prev`: the number just before, when
// nothing but a space parts the two (a price beside the price it replaced).
function numbersIn(text) {
  // Two spaces for the two characters, so a number's place here is its place in the text.
  const plain = String(text).normalize("NFKC").replace(/\b[3-6]G\b/gi, "  ");
  const found = [...plain.matchAll(/\d[\d,]*(?:\.\d+)?(?!\d|\.\d)/g)].map((hit) => ({
    value: amountOf(hit[0]), from: hit.index, to: hit.index + hit[0].length,
    before: plain.slice(Math.max(0, hit.index - 8), hit.index).toLowerCase().trimEnd(),
    after: plain.slice(hit.index + hit[0].length, hit.index + hit[0].length + 20).toLowerCase().trimStart(),
  }));
  return found.map((n, index) => {
    const last = found[index - 1];
    return { ...n, prev: last && n.from > last.to && !plain.slice(last.to, n.from).trim() ? last : null };
  }).filter((n) => Number.isFinite(n.value));
}

// How a page writes a currency beside an amount, besides its ISO code: the letters before a dollar sign, a sign, a word.
const DOLLARS = Object.freeze({ USD: ["us"], SGD: ["s", "sg"], AUD: ["a", "au"], NZD: ["nz"], CAD: ["c", "ca"], HKD: ["hk"], TWD: ["nt"] });
// What stands before a price that is only where prices begin: "from", "starting at just", "as low as", then the currency.
const FROM = /\b(?:from|starting at|starts at|as low as)\s+(?:(?:just|only|about)\s+)?[^\d\s]{0,4}\s?$/i;
// A code a page prints that is not the ISO one, as it is stored.
const CODES = Object.freeze({ RMB: "CNY", CNH: "CNY" });
// What stands near a price that only some pay: a cut for the readers of a site, with a code, through a
// special link. tokyocheapo.com printed "From JPY 1,980 /day (* JPY 396 /day, 80% off for Tokyo Cheapo
// readers)", and 396 was stored as the daily rate of the rental.
const CUT = /\d{1,3}\s?%\s?off(?![\p{L}])|discount|coupon|promo(?:tional)? code|with (?:the )?code(?![\p{L}])|reader price|for [\p{L} ]{0,30}readers|special link|voucher/iu;
const CUT_REACH = Object.freeze({ before: 100, after: 60 });
const SIGNS = Object.freeze({ JPY: "\u00a5\u5186", CNY: "\u00a5\u5143", GBP: "\u00a3", EUR: "\u20ac", KRW: "\u20a9\uc6d0", THB: "\u0e3f", INR: "\u20b9", PHP: "\u20b1", VND: "\u20ab" });
const WORDS = Object.freeze({ JPY: ["yen"], CNY: ["rmb", "yuan"], EUR: ["euro", "euros"], KRW: ["won"], THB: ["baht"], MYR: ["rm"], INR: ["rs"] });

// True when a printed number carries the currency: its sign, code or word right before or after it. A
// bare dollar sign stands for any dollar; one with the letters of another dollar (US$ for SGD) does not.
function carries(n, code) {
  if ([...(SIGNS[code] ?? "")].some((sign) => n.before.endsWith(sign) || n.after.startsWith(sign))) return true;
  const words = [code.toLowerCase(), ...(WORDS[code] ?? [])];
  if (words.some((word) => new RegExp(`(^|[^a-z])${word}$`).test(n.before) || new RegExp(`^${word}(?![a-z])`).test(n.after))) return true;
  const dollar = DOLLARS[code] ? /(?:^|[^a-z])([a-z]{0,2})\$$/.exec(n.before) : null;
  return Boolean(dollar) && (dollar[1] === "" || DOLLARS[code].includes(dollar[1]));
}

const unit = (pattern) => (n) => new RegExp(`^-?\\s?(?:${pattern})(?![a-z])`).test(n.after);
const isGb = unit("gb|g|gigs?|gigabytes?|\u30ae\u30ac"), isMb = unit("mb|megabytes?");
const isDays = unit("days?|\u65e5|\u5929"), isWeeks = unit("weeks?"), isMonths = unit("months?");
// A price for each month: "/mth", "a month", "per month", "monthly", also after the currency ("25 SGD per month").
const isMonthly = (n) => /^(?:[a-z]{3}\s)?(?:\/|per\s|a\s|each\s)?\s?(?:mth|mo|month|monthly)(?![a-z])/.test(n.after);
// A validity printed under the head of a table column: "Validity (Days) 15".
const isDaysColumn = (n) => /(?:\(days\)|days:|validity:?)$/.test(n.before);
const hasUnit = (n) => isGb(n) || isMb(n) || isDays(n) || isWeeks(n) || isMonths(n) || n.after.startsWith("%");

// A price in a currency: the number carries it, or stands right after a number that does and has no
// unit of its own ("SGD 33.68 27.20": the price that was, then the price charged now).
const inCurrency = (n, code) => carries(n, code) || (Boolean(n.prev) && !hasUnit(n) && carries(n.prev, code));

// True when the page prints the allowance right after the name of the traveller's plan: the name, then
// the amount of data (or "unlimited") in what is that plan's (planWindows). It no longer confirms an
// allowance (planAllowance does, with the group of countries); it tells that an answer's "in the plan"
// was read off the carrier's page, which is a reason to check the plan first.
function inNamedPlan(option, words, plan) {
  const after = planWindows(words, plan);
  if (option.unlimited === true) return after.some((part) => /\bunlimited\b/i.test(part));
  const gb = option.dataGb;
  return typeof gb === "number" && gb > 0 && after.some((part) => numbersIn(part).some((n) => Math.abs(n.value - gb) < 0.005 && isGb(n)));
}

// How far before and after its price the other figures of a pack may stand and still be that pack's.
const BESIDE = Object.freeze({ before: 70, after: 45 });
// How far before its price the country of a row of a carrier's table may stand.
const ROW_REACH = 110;
// How far before and after its price the name of a shop may stand and still be the shop of that price.
const NAME_REACH = Object.freeze({ before: 300, after: 60 });

// The checks of one stretch of text: whether it prints a number with a unit, an amount of data, a validity.
function figuresOf(text) {
  const numbers = numbersIn(text);
  const has = (value, test) => typeof value === "number" && value > 0 && numbers.some((n) => Math.abs(n.value - value) < 0.005 && test(n));
  return {
    numbers, has,
    // Data may be printed in megabytes (500 MB for 0.5 GB).
    sized: (value) => has(value, isGb) || has(value * 1000, isMb) || has(value * 1024, isMb),
    // A validity may be printed in weeks or months, a monthly cycle as "a month", and in a table under "Validity (Days)".
    lasts: (days) => has(days, isDays) || has(days, isDaysColumn) || (days % 7 === 0 && has(days / 7, isWeeks)) || (days % 30 === 0 && has(days / 30, isMonths))
      || (days >= 28 && days <= 31 && /\bmonth/i.test(text)),
    anyData: numbers.some((n) => isGb(n) || isMb(n)),
    anyDays: numbers.some((n) => isDays(n) || isDaysColumn(n) || isWeeks(n) || isMonths(n)),
    unlimited: /\bunlimited\b/i.test(text),
  };
}

// The name of a shop as far as the page prints it beside one of the places of its price: the longest
// row of words of the name that all stand within NAME_REACH of the price (at the place where that row
// is longest), holding a word of four letters or more. '' when there is none: the price is then some
// other shop's. traveltomtom.net printed "200 RMB" under "Sim card shop Luggage Belt 28" and the answer
// named the shop of the arrival hall; a guide printed a listing's price and named its seller ten lines
// further down; tokyocheapo.com wrote "the WiFiBOX" beside the rates of "Telecom Square WiFiBOX".
function nameBeside(name, words, places) {
  const parts = String(name ?? "").match(/[\p{L}\p{N}]+/gu) || [];
  const wordsNear = (n) => new Set(`${words.slice(Math.max(0, n.from - NAME_REACH.before), n.from)} ${words.slice(n.to, n.to + NAME_REACH.after)}`.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
  // The rows of words in a row that one place prints, the longest first.
  const rowsAt = (near) => parts.reduce((rows, part) => (near.has(part.toLowerCase()) ? [...rows.slice(0, -1), [...rows.at(-1), part]] : [...rows, []]), [[]])
    .filter((row) => row.some((part) => part.length >= 4));
  const best = places.flatMap((n) => rowsAt(wordsNear(n))).sort((x, y) => y.length - x.length)[0] ?? [];
  return best.length === parts.length ? String(name ?? "") : best.join(" ");
}

// The figures that stand beside a price, at any of its places. A price list is read row by row: what
// stands before a price is its own pack, what follows it is often the next one ("SGD 20.72 15.54 Plan
// Details 20 GB For 30 DAYS"). So an amount of data is read after the price only where none stands
// before it, and so is a validity. What stands before the price counts from the start of its own
// sentence ("a cycle of 30 days. Asia roaming pack $15.00 for 7 days" is a pack of 7 days).
function besidePrice(words, places) {
  const ownSentence = (text) => text.slice(Math.max(0, ...[...text.matchAll(/[.!?]\s/g)].map((end) => end.index + 1)));
  const rows = places.map((n) => ({ before: figuresOf(ownSentence(words.slice(Math.max(0, n.from - BESIDE.before), n.from))), after: figuresOf(words.slice(n.to, n.to + BESIDE.after)) }));
  const either = (row, test) => test(row.before) || test(row.after);
  const data = (row, test) => (row.before.anyData || row.before.unlimited ? test(row.before) : either(row, test));
  const days = (row, test) => (row.before.anyDays ? test(row.before) : either(row, test));
  return {
    sized: (value) => rows.some((row) => data(row, (part) => part.sized(value))),
    lasts: (value) => rows.some((row) => days(row, (part) => part.lasts(value))),
    unlimited: rows.some((row) => data(row, (part) => part.unlimited)),
    anyData: rows.some((row) => data(row, (part) => part.anyData)),
  };
}

// Where a priced pack of the home carrier counts. A carrier prints one table for all its packs, for
// groups of countries and for single ones, and a price stands in it more than once ("RSD Plans Thailand
// 12GB ... $15", "RMD Plans Asia 4GB ... $15"). A place of the price counts when the place its row
// names (the last one printed before the price, lastPlaceIn) is this country, a group the carrier says
// holds it (regionHolds), or none at all.
function rowsFor(places, words, country, pages, home) {
  const here = String(country?.code ?? "").toLowerCase();
  return places.filter((n) => {
    const place = lastPlaceIn(words.slice(Math.max(0, n.from - ROW_REACH), n.from));
    return !place || (place.region ? regionHolds(place.region, country, pages, home) : place.code === here);
  });
}

// True when the name of a pack says it is for somewhere else: a group of countries the carrier does
// not say holds this one, or other countries and not this one ("RSD Plans Thailand 12GB" for Japan).
function namedElsewhere(plan, country, pages, home) {
  const region = regionOf(plan);
  if (region) return !regionHolds(region, country, pages, home);
  const lands = countriesIn(plan);
  return lands.length > 0 && !lands.includes(String(country?.code ?? "").toLowerCase());
}

// What a monthly plan's allowance is stored as: the amount the carrier's page prints for the group the
// country is in (planAllowance), on the plan the traveller named, citing the page that prints it. A
// monthly plan renews each month: 30 days when the page prints a monthly price or cycle. `facts`: what
// the answer said of the allowance, when it saw one (what it said of a paid add-on is not carried over).
// The one step is to switch data roaming on, when the carrier's pages speak of it (else the answer's steps, held against the page later).
function inPlan(facts, allowance, pages, home) {
  const words = wordsOf(pages[allowance.src]);
  const monthly = /\/\s?(?:mth|mo|month)(?![\p{L}])|(?:per|a|each|every) month|monthly|30[- ]days?/iu.test(words);
  const own = pages.filter((page) => isObj(page) && isCarrierSite(page.url, home?.carrier, home?.flag)).map(wordsOf).join(" ");
  const steps = /data roaming/i.test(own) ? ["Turn on data roaming"] : list(facts.setup);
  return {
    networks: facts.networks, hotspot: facts.hotspot, where: facts.where, when: facts.when, needs: facts.needs, catches: facts.catches, setup: steps,
    kind: "home", name: home.carrier, plan: home.plan, known: true, included: true, price: null, perDay: false, dataPerDay: false,
    dataGb: allowance.dataGb, unlimited: allowance.unlimited, fullSpeedGb: null, validDays: monthly ? 30 : null, src: allowance.src, marks: [],
  };
}

// The quote check: a price, an amount of data or a validity is kept only when the cited page prints
// that number with its unit (the currency, GB or MB, days). A number alone could be anything on the page.
// The data and the validity of a priced pack must stand beside its price (BESIDE): a page prints
// "3 days" somewhere, and that does not make a price for one day a price for three. Unlimited data is
// believed beside the price, or anywhere on a page whose prices stand beside no amount of data.
// A price is the price of a pack only where the page prints it for anyone: not after "from", not as
// what a plan costs a month, not beside a cut for some buyers (CUT). The name of a SIM shop or a wifi
// rental, and of an eSIM seller on a page that is not its own, must stand beside the price (nameBeside);
// a pack of the home carrier counts only in the rows of the carrier's table that are for the country or
// for a group the carrier says holds it (rowsFor, namedElsewhere). `marks`: what the check found besides (a sale price, an allowance
// that was claimed and not confirmed), for checkedFacts.
// An allowance "in the plan" from the answer is never kept as such: planAllowance reads it (see cleanCountry).
function quoted(option, pages, home, country) {
  const page = Number.isInteger(option.src) && isObj(pages[option.src]) ? pages[option.src] : {};
  const words = wordsOf(page);
  const whole = figuresOf(words);
  const { priceAmount: amount, priceCurrency, price, dataGb: gb, fullSpeedGb: cap, validDays: days, ...rest } = option;
  const code = typeof priceCurrency === "string" ? priceCurrency.trim().toUpperCase() : "";
  const currency = CODES[code] ?? code;
  const isPrice = (n) => Math.abs(n.value - amount) < 0.005 && inCurrency(n, currency);
  // What a plan costs a month is not the price of roaming on it: for the home option an amount the page
  // prints as a monthly price anywhere is never a roaming price.
  const subscription = option.kind === "home" && whole.has(amount, (n) => inCurrency(n, currency) && isMonthly(n));
  // "From US$3.99" and "starting at just US$3.99" name no pack: such a place does not print the price of one.
  const opening = (n) => FROM.test(words.slice(Math.max(0, n.from - 30), n.from));
  const cut = (n) => CUT.test(words.slice(Math.max(0, n.from - CUT_REACH.before), n.from)) || CUT.test(words.slice(n.to, n.to + CUT_REACH.after));
  const printed = /^[A-Z]{3}$/.test(currency) && typeof amount === "number" && amount > 0 && !subscription
    ? whole.numbers.filter((n) => isPrice(n) && !opening(n) && !cut(n)) : [];
  // A pack of the home carrier is the country's only in the rows of the table that are for it, and not when its name says elsewhere.
  const places = option.kind !== "home" ? printed : namedElsewhere(option.plan, country, pages, home) ? [] : rowsFor(printed, words, country, pages, home);
  // Whose price it is: the shop's own name beside it, for every kind whose name the answer is free to write.
  const free = option.kind === "local" || option.kind === "wifi" || (option.kind === "esim" && !sellerOf(cleanSource(page.url)?.host ?? ""));
  const name = free && places.length ? nameBeside(option.name, words, places) : option.name;
  const priced = places.length > 0 && Boolean(name);
  const beside = priced ? besidePrice(words, places) : { sized: whole.sized, lasts: whole.lasts, unlimited: whole.unlimited, anyData: whole.anyData };
  // A price printed only right after the price it replaced is a sale price.
  const sale = priced && places.every((n) => !carries(n, currency));
  const checked = {
    ...rest, name: priced ? name : option.name, price: priced ? { amount, currency } : null, dataGb: beside.sized(gb) ? gb : null,
    fullSpeedGb: whole.sized(cap) ? cap : null, validDays: Number.isInteger(days) && beside.lasts(days) ? days : null,
    unlimited: option.unlimited === true && (beside.unlimited || (!beside.anyData && whole.unlimited)),
    marks: sale ? ["sale_price"] : [],
  };
  if (option.kind !== "home" || (option.included !== true && priced)) return checked;
  // Roaming with no price of its own (a monthly plan the traveller may not be on), or an allowance the
  // answer claims: the figures go, so the card says to check and shows no data that is not the traveller's.
  // A claim the carrier's own page prints after the name of the plan is still a reason to check the plan first.
  const claimed = option.included === true && list(pages).some((other) => isObj(other) && isCarrierSite(other.url, home?.carrier, home?.flag) && inNamedPlan(option, wordsOf(other), home?.plan));
  return { ...checked, included: false, known: false, dataGb: null, fullSpeedGb: null, unlimited: false, validDays: null, marks: claimed ? ["in_some_plans"] : [] };
}

// True for an eSIM that cites the own page of another seller: that page prints the other seller's prices.
function misplaced(option, pages) {
  if (option.kind !== "esim") return false;
  const seller = sellerOf(cleanSource(pages[option.src]?.url)?.host ?? "");
  return Boolean(seller) && !new RegExp(`\\b${seller}\\b`, "i").test(String(option.name ?? ""));
}

/**
 * The answer with the packs of each option spread out: one flat option for
 * each pack (twelve at most), carrying the option's other facts, known unless
 * the page gave no pack. A pack sets its own figures only, never the kind, the
 * name or the source. An option with no `packs` list is flat already and stays as it is.
 * @param {unknown} raw the parsed answer, { options: [{ ..., packs: [...] }], catches }
 * @returns {{ options: object[] }} a new answer; the input is not changed
 */
export function flatAnswer(raw) {
  const answer = isObj(raw) ? raw : {};
  const spread = (option) => {
    if (!isObj(option) || !Array.isArray(option.packs)) return [option];
    const { packs, ...facts } = option;
    const figures = packs.filter(isObj).slice(0, PAGE_LIMITS.packs)
      .map((pack) => Object.fromEntries(PACK_FIELDS.filter((key) => key in pack).map((key) => [key, pack[key]])));
    return figures.length ? figures.map((pack) => ({ known: true, ...facts, ...pack })) : [{ ...facts, known: false }];
  };
  return { ...answer, options: list(answer.options).flatMap(spread) };
}

// Of the checked packs of one seller, the one to store: an allowance in the plan; else the pack that
// serves the trip for least (in the money of the first that serves it, fewer packs on a tie); else the
// first with a price; else the first.
function bestPack(packs, trip) {
  const rows = packs.map((raw) => {
    const option = cleanOption(raw);
    return { raw, option, ...(option ? packCost(option, trip) : { packs: 1, cost: null, covers: false }) };
  });
  const inPlan = rows.find((row) => row.option?.included && row.option.known);
  const serving = rows.filter((row) => row.covers && row.cost !== null && row.option.price);
  const money = serving[0]?.option.price.currency;
  const cheapest = serving.filter((row) => row.option.price.currency === money).sort((a, b) => a.cost - b.cost || a.packs - b.packs)[0];
  return inPlan || cheapest || rows.find((row) => row.option?.price) || rows[0];
}

// The sellers of one kind, the ones that serve the trip first (the stored block keeps two eSIMs: they
// should be the two that cost least). The function has no rates, so a cost is set against the costs in
// the same money only: a seller goes behind those that no seller beats in its own money.
// ponytail: sellers in different moneys keep the order of the answer; rates here if that ever drops the cheapest.
function cheapestFirst(rows) {
  const serving = rows.filter((row) => row.covers && row.cost !== null);
  const beaten = (row) => serving.filter((other) => other.option.price?.currency === row.option.price?.currency && other.cost < row.cost).length;
  return [...[...serving].sort((a, b) => beaten(a) - beaten(b)), ...rows.filter((row) => !serving.includes(row))];
}

// The options of the answer with the home plan as the carrier's pages print it. With an allowance read
// by code, one home option holds it (with the other facts of the answer's home option, if it gave one)
// and the answer's own claims of an allowance are dropped; its priced packs stay beside it.
function withAllowance(options, allowance, pages, home) {
  if (!allowance) return options.map((option) => ({ option }));
  const facts = options.find((option) => option.kind === "home" && option.included === true) ?? {};
  return [{ ready: inPlan(facts, allowance, pages, home) }, ...options.filter((option) => !(option.kind === "home" && option.included === true)).map((option) => ({ option }))];
}

/**
 * The model's answer for one country as it is stored, a country entry for mergeBlock.
 * The packs of each option are spread out (flatAnswer) and checked one by one;
 * then one pack is kept for each seller, the one that serves a trip of `days`
 * for least, counted as rankOptions counts (packCost).
 * On top of cleanEntry (lists, limits, stripped text, trusted eSIM sellers, the
 * home option kept as known: false when its source is missing): a price, an
 * amount of data, a full speed cap or a validity that the cited page's title,
 * snippet or text does not print with its unit (the currency beside the amount,
 * GB or MB, days, weeks or months) is set to null; 15, 15.00, 26,99 and 3,000 all
 * count, and so does the price printed right after the one it replaced (stored
 * with the catch sale_price). The data and the validity of a priced pack must stand beside its price, and
 * unlimited data must be printed too. An
 * option left with no price that is not included becomes known: false. A price
 * of 0 is no price; neither is a price printed only after "from" or "starting at", what a plan costs
 * a month, or a price beside a cut for some buyers (a percentage off, a code, the readers of a site).
 * The name of a SIM shop or a wifi rental must stand beside its price: it is cut to the words that do,
 * and the price goes when none does. RMB is stored as CNY. An eSIM that cites another seller's own page is dropped.
 * The home plan: an allowance in the monthly plan is never taken from the answer. planAllowance reads it
 * from the carrier's own pages (the amount right after the name of the plan in `home`, for the group of
 * countries the carrier says holds this country) and that page is cited. A home option left without it
 * and without a price of its own keeps no figure, and says nothing but where to check; when the
 * carrier's pages show roaming data for the country in some plan, or the answer's claim stood after
 * the name of the plan, it carries the catch in_some_plans, and rankOptions then names no pick over it.
 * A priced pack of the carrier named for a group of countries counts only when the carrier says the
 * group holds the country. The facts that are words (the number, the hotspot, needs, steps, catches,
 * the place) are held against the page by checkedFacts. The country's own catches are set by rule
 * (LOCAL_CATCH), never by the answer. Sources are the cited pages only, by
 * their cleaned address; no page text is kept. The country comes from the caller, never from the answer.
 * @param {unknown} raw the parsed answer, { options, catches }
 * @param {{ code: string, name: string, pages: { url: string, title?: string, snippet?: string, text?: string }[],
 *   home?: { plan?: string, carrier?: string, flag?: string } | null, days?: number, travellers?: number }} ctx
 *   pages: the list given to connectivityPrompt, in the same order. home: the traveller's plan; without it no
 *   allowance is believed. days, travellers: the trip the packs are chosen for; without days, the cheapest pack.
 * @returns {{ code: string, name: string, catches: string[], sources: { url: string, host: string }[], options: object[] } | null}
 *   options is empty when nothing usable came back; null only when the country code is not two letters
 */
export function cleanCountry(raw, { code, name, pages, home, days, travellers } = {}) {
  const supplied = list(pages).slice(0, PAGE_LIMITS.pages);
  const country = { code: String(code ?? "").toLowerCase(), name };
  const answer = flatAnswer(raw);
  const asked = answer.options.filter(isObj).filter((option) => !misplaced(option, supplied));
  const hasHome = asked.some((option) => option.kind === "home");
  const allowance = hasHome ? planAllowance({ pages: supplied, home, country }) : null;
  const inSomePlans = hasHome && !allowance && plansCover({ pages: supplied, home, country });
  const checked = withAllowance(asked, allowance, supplied, home).map(({ ready, option }) => ready ?? quoted(option, supplied, home, country));
  // The packs of one seller: the options of one kind under one name.
  const sellers = checked.reduce((groups, option) => {
    const key = `${option.kind}|${String(option.name ?? "").trim().toLowerCase()}`;
    return groups.set(key, [...(groups.get(key) ?? []), option]);
  }, new Map());
  const best = [...sellers.values()].map((packs) => bestPack(packs, { days, travellers }));
  const options = [...KINDS, undefined].flatMap((kind) => cheapestFirst(best.filter((row) => (KINDS.includes(row.raw.kind) ? row.raw.kind : undefined) === kind)))
    .map((row) => row.raw).map(({ marks, ...option }) => {
      const set = [...list(marks), ...(option.kind === "home" && option.included !== true && inSomePlans ? ["in_some_plans"] : [])];
      return checkedFacts(option, { pages: supplied, home, code: country.code, set });
    });
  const catches = LOCAL_CATCH[country.code] ? [LOCAL_CATCH[country.code]] : [];
  return cleanEntry({ code, name, catches, sources: supplied.map((page) => page?.url), options });
}
