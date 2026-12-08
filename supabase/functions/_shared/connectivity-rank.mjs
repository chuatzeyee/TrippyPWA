// SIM and data, the pick: each stored option of a country set against the trip
// (packs to buy, cost, the data it gives), and the rules that name the pick.
// Worked out when the page is drawn and never stored, so it stays true when the
// trip changes. Pure (Node, Deno and the browser), tested in connectivity-rank.test.mjs.
// The function loads it for packCost only: to choose, among the packs a seller's page
// lists, the one to store. The stored shape is in connectivity.mjs.
import { KINDS, LIMITS, LOCAL_CATCH, RULES, needGb } from "./connectivity.mjs";

// The catch that says the carrier's own pages show roaming data for the country in some of its plans.
const MAY_HOLD = "in_some_plans";
const isObj = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const lower = (v) => (typeof v === "string" ? v.trim().toLowerCase() : "");
const round2 = (n) => Math.round(n * 100) / 100;

// GB one pack gives at full speed (a day's worth for a daily fee): Infinity when unlimited with no
// stated cap, null when unknown. A figure that is for each day counts for every day the pack lasts.
function packGb(o, span) {
  const stated = o.unlimited ? o.fullSpeedGb ?? Infinity : o.dataGb;
  return stated !== null && o.dataPerDay && !o.perDay ? stated * Math.min(span, o.validDays ?? span) : stated;
}

// A visitor SIM is bought once: one that ends before the trip is not three SIMs at three times the price
// (no page prints that). A monthly SIM is topped up, so it may be counted again.
const boughtOnce = (o, span) => o.kind === "local" && o.validDays !== null && o.validDays < RULES.renewDays && o.validDays < span;

// Why an option cannot be the pick, or null when it is usable. `data`: what the trip gets and what it is set against.
function flawOf(o, { code, travellers, span }, packs, data) {
  if (o.kind === "local" && LOCAL_CATCH[code]) return { tag: "not_advised", why: LOCAL_CATCH[code] };
  if (o.kind === "wifi" && travellers < RULES.group) return { tag: "not_advised", why: "group_only" };
  // A pack that does not say how long it lasts cannot be costed for the trip (a daily fee and an allowance in the plan need no such figure).
  const noSpan = !o.included && !o.perDay && o.validDays === null;
  if (!o.known || data.gb === null || (!o.included && !o.price) || noSpan) return { tag: o.kind === "home" ? "check_app" : "unconfirmed", why: "price_unconfirmed" };
  if (boughtOnce(o, span)) return { tag: "not_advised", why: "shorter_validity" };
  const short = { tag: "not_advised", why: "less_data" };
  // Data that is in the plan and runs out early still covers part of the trip, at no cost: it is not advised against.
  if (o.included) return data.gb >= data.need ? null : { tag: "part_cover", why: "less_data" };
  if (o.perDay) return data.gb >= data.need ? null : short;
  if (packs <= LIMITS.packs) return null;
  return o.validDays && Math.ceil(span / o.validDays) >= packs ? { tag: "not_advised", why: "shorter_validity" } : short;
}

// One option set against the trip: packs to buy, cost for the trip, what one pack covers, the data the
// trip gets against the data it needs, and its flaw if any. A row whose price is called unconfirmed
// carries no cost: the rules could not count one, and a figure beside those words is not the trip's.
function judged(option, index, ctx) {
  const each = packGb(option, ctx.span);
  // One pocket wifi is shared, so it carries the need of the group. A monthly allowance renews, so it
  // is set against the need of one cycle.
  const need = option.included ? needGb(Math.min(ctx.span, option.validDays ?? ctx.span)) : ctx.need * (option.kind === "wifi" ? ctx.travellers : 1);
  const byDays = option.validDays ? Math.ceil(ctx.span / option.validDays) : 1;
  const byData = each ? Math.ceil(need / each) : 1;
  const packs = option.included || boughtOnce(option, ctx.span) ? 1 : option.perDay ? ctx.span : Math.max(1, byDays, byData);
  const days = option.included || option.perDay ? ctx.span : option.validDays === null ? null : Math.min(ctx.span, option.validDays);
  const data = { gb: each === null ? null : round2(each * (option.included ? 1 : packs)), need };
  const flaw = flawOf(option, ctx, packs, data);
  const cost = flaw?.why === "price_unconfirmed" ? null : option.included ? 0 : option.price ? round2(option.price.amount * packs) : null;
  const costHome = cost === 0 ? 0 : cost === null ? null : ctx.convert(cost, option.price.currency);
  return { option, index, packs, cost, costHome, covers: { days, of: ctx.span }, data, flaw };
}

/**
 * One stored option set against a trip, in its own money: how many packs the
 * trip takes, what they cost, and whether the option can serve the trip (its
 * price and data are known and four packs at most are needed). The counting is
 * rankOptions' own, so the pack chosen when a country is checked is the one the page would cost least.
 * @param {object} option a cleaned option @param {{ days?: number, travellers?: number }} [trip] no days: one day
 * @returns {{ packs: number, cost: number | null, covers: boolean }} cost: null when the price is not known or the
 *   packs cannot be counted (no validity, no amount of data), 0 when in the plan
 */
export function packCost(option, { days, travellers = 1 } = {}) {
  const span = Math.max(1, Math.round(Number(days)) || 1);
  const row = judged(option, 0, { code: "", travellers: Number(travellers) || 1, span, need: needGb(span), convert: () => null });
  return { packs: row.packs, cost: row.cost, covers: !row.flaw };
}

// A cost that cannot be put in home money sorts last and never wins a comparison.
const rank = (row) => (row ? row.costHome ?? Infinity : Infinity);
const ties = (a, b) => b.option.networks.length - a.option.networks.length
  || KINDS.indexOf(a.option.kind) - KINDS.indexOf(b.option.kind) || a.index - b.index;
const byCost = (a, b) => (rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0) || ties(a, b);
// What the whole group pays: a pocket wifi is rented once for everyone, anything else is each
// traveller's own. The rows that are not the pick are ordered and labelled by this, so one router for
// four is not called dearer than four eSIMs that cost more together.
const total = (row, travellers) => rank(row) * (row && row.option.kind !== "wifi" ? travellers : 1);
const byTotal = (travellers) => (a, b) => (total(a, travellers) < total(b, travellers) ? -1 : total(a, travellers) > total(b, travellers) ? 1 : 0) || ties(a, b);

// "Unlimited" with no full speed figure on the page: nearly every such pack slows after a cap the
// traveller cannot see (GOMO Asia Unlimited: 10 GB, printed in its FAQ only). It covers the trip only
// on trust, so it never wins over an option whose data is known to cover.
const sure = (row) => !(row.option.unlimited && row.option.fullSpeedGb === null);

// The rules in order; the first that holds names the pick.
function choose(usable, span, margin) {
  const best = (kind) => {
    const rows = usable.filter((row) => row.option.kind === kind);
    const firm = rows.filter(sure);
    return (firm.length ? firm : rows).sort(byCost)[0];
  };
  const home = best("home"), esim = best("esim"), local = best("local");
  if (home?.option.included) return { row: home, why: "in_plan" };
  if (home && (sure(home) || !esim || !sure(esim)) && (!esim || rank(home) <= rank(esim) * RULES.homeFactor || rank(home) - rank(esim) <= margin)) return { row: home, why: "keeps_number" };
  if (local && span > RULES.longStayDays && rank(local) < rank(esim)) return { row: local, why: "long_stay" };
  if (esim) return { row: esim, why: "cheapest_cover" };
  const other = [...usable].sort(byCost)[0];
  return other ? { row: other, why: "only_option" } : null;
}

// The tag and reason of a usable option that is not the pick; `first` marks the next best.
function labelled(row, pick, margin, first, travellers) {
  const cost = total(row, travellers), base = total(pick.row, travellers);
  if (!Number.isFinite(cost) || !Number.isFinite(base)) return { tag: "runner_up", why: "price_unconfirmed" };
  const over = cost > base * RULES.homeFactor && cost - base > margin;
  const close = !sure(row) && sure(pick.row) ? "cap_unconfirmed" : "close_second";
  return { tag: over && !first ? "dearer" : "runner_up", why: over ? "costs_more" : close };
}

const FLAW_ORDER = ["part_cover", "check_app", "unconfirmed", "not_advised"];
const WAIT = Object.freeze({ tag: "check_plan", why: "may_be_in_plan" });

/**
 * Sets each option of one country against the trip and chooses the pick.
 * Gates: a local SIM in China or India and pocket wifi for fewer than three
 * travellers are never the pick, and neither is a pack that does not say how many days it lasts. An included allowance under the need is `part_cover`. Rules, first match wins: (1) home plan that
 * includes enough data, `in_plan`; (2) usable home pack with no usable eSIM,
 * or within 1.5 times the cheapest eSIM, or within toHome(8, 'USD') of it,
 * `keeps_number`; (3) local SIM on a trip over 30 days, cheaper than the eSIM,
 * `long_stay`; (4) cheapest usable eSIM, more networks on a tie,
 * `cheapest_cover`; (5) any other usable option, `only_option`. An unlimited pack with no stated full speed
 * cap never wins over an option whose data is known to cover (`cap_unconfirmed`).
 * No pick is named over a home plan that may already hold the data (its catch
 * `in_some_plans`, set when the carrier's own pages show roaming data for the
 * country in some plan and the traveller's own is not confirmed): that row
 * leads as `check_plan`, and the option the rules chose follows as `fallback`
 * with its reason. A visitor SIM that ends before the trip is not advised, and is costed as the one SIM it is.
 * A row whose reason is `price_unconfirmed` has no cost.
 * The rows after the pick are ordered and labelled by what the whole group pays.
 * Known ceiling: a country is judged against the whole trip, since a plan holds no days per place.
 * @param {{ code: string, options: object[] }} country a country of a cleaned block
 * @param {{ days: number, travellers?: number, toHome?: (amount: number, currency: string) => number | null }} opts
 *   toHome: an amount in home money, or null when the currency cannot be converted
 * @returns {{ need: number, pick: number, rows: { option: object, packs: number, cost: number | null,
 *   costHome: number | null, covers: { days: number | null, of: number }, data: { gb: number | null, need: number },
 *   tag: string, why: string }[] }}
 *   need: GB a person. pick: 0 when rows[0] is the pick, else -1. rows: the pick (or the home plan to
 *   check, then the fallback), then the usable options by cost, then the rest. cost: for the trip, in the option's own
 *   currency (0 when included, null when it cannot be counted).
 *   covers.days: the days one pack lasts, capped at the trip; null when its validity is unknown.
 *   data.gb: GB at full speed the trip gets from the packs counted (one cycle of an included allowance),
 *   Infinity when unlimited with no cap, null when unknown. data.need: the GB that is set against, which is
 *   `need`, or the need of one cycle for an included allowance, or of the whole group for pocket wifi.
 */
export function rankOptions(country, { days, travellers = 1, toHome } = {}) {
  const span = Math.max(1, Math.round(Number(days)) || 1);
  const need = needGb(span);
  // The converter is the caller's: one that throws is a currency that cannot be converted, never a page that fails to draw.
  const convert = (amount, currency) => {
    let value = null;
    try { value = typeof toHome === "function" ? toHome(amount, currency) : null; } catch { value = null; }
    return typeof value === "number" && Number.isFinite(value) ? round2(value) : null;
  };
  const margin = convert(RULES.marginUsd, "USD") ?? 0;
  const ctx = { code: lower(country?.code), travellers: Number(travellers) || 1, span, need, convert };
  const all = list(country?.options).filter(isObj).map((option, index) => judged(option, index, ctx));
  const chosen = choose(all.filter((row) => !row.flaw), span, margin);
  // The home plan that may already hold the data, unless the rules chose it anyway (a paid pack of the carrier that wins).
  const waiting = all.find((row) => row.option.kind === "home" && !row.option.included && list(row.option.catches).includes(MAY_HOLD));
  const held = waiting && chosen?.row !== waiting ? waiting : null;
  const pick = held ? null : chosen;
  const others = all.filter((row) => !row.flaw && row !== chosen?.row && row !== held).sort(byTotal(ctx.travellers));
  const flawed = all.filter((row) => row.flaw && row !== held).sort((a, b) => FLAW_ORDER.indexOf(a.flaw.tag) - FLAW_ORDER.indexOf(b.flaw.tag) || a.index - b.index);
  const out = ({ option, packs, cost, costHome, covers, data }, label) => ({ option, packs, cost, costHome, covers, data, ...label });
  const rows = [
    ...(held ? [out(held, WAIT)] : []),
    ...(chosen ? [out(chosen.row, { tag: held ? "fallback" : "pick", why: chosen.why })] : []),
    ...others.map((row, index) => out(row, labelled(row, chosen, margin, index === 0, ctx.travellers))),
    ...flawed.map((row) => out(row, row.flaw)),
  ];
  return { need, pick: pick ? 0 : -1, rows };
}
