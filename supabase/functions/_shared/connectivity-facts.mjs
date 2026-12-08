// SIM and data, the facts of an option that are words and not figures: what happens to the phone
// number, whether it shares its data, what it needs, the steps, what to watch and where to get it.
// A model reads them off the page, and two answers about the same page did not agree (an eSIM was
// "data only" in one and "number kept" in the next; "renews by itself" came and went). So each is held
// against the page the option cites: kept when the page prints words for it, set by rule where the kind
// of option settles it, and dropped otherwise, which the card shows as "Unconfirmed" or leaves out.
// These are checks of wording, weaker than the quote check of a price: they stop what a page never
// said, not every misreading of what it did say. Pure (Deno and Node), tested in connectivity-facts.test.mjs
// on pages of the live run. The app never loads this file.
import { ASKED_CATCHES, CATCHES, LOCAL_CATCH, NEEDS } from "./connectivity.mjs";
import { isCarrierSite, wordsOf } from "./connectivity-plan.mjs";

const isObj = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const squeezed = (text) => String(text ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

// The words a page must print for a fact to stand.
const SAYS = Object.freeze({
  dataOnly: /data[- ]only/i,
  calls: /(?<![\p{L}])(?:minutes|mins|calls?|voice|phone number|local number)(?![\p{L}])/iu,
  hotspot: /hotspot|tether/i,
  // The seller's app is a need only when the page says the thing is bought or switched on through it.
  appNeeded: /(?:only|must|need to|have to|required?)[^.!?]{0,50}(?<![\p{L}])app(?![\p{L}])|(?:purchas\p{L}*|buy|bought|activat\p{L}*|available)[^.!?]{0,50}(?:through|via|in|on) (?:the|our) [\p{L}\p{N}+ ]{0,24}app(?![\p{L}])/iu,
  roamingDataOnly: /roaming[^.!?]{0,80}data[- ]only|data[- ]only[^.!?]{0,80}roaming/i,
});
const NEED_SAYS = Object.freeze({
  esim_phone: /esim/i, unlocked_phone: /unlock/i, passport: /passport/i, face_scan: /(?<![\p{L}])(?:face|facial)(?![\p{L}])/iu,
  visa: /(?<![\p{L}])visa(?![\p{L}])/iu, vpn: /(?<![\p{L}])vpn(?![\p{L}])/iu, app: SAYS.appNeeded,
});
const CATCH_SAYS = Object.freeze({
  // A setting the traveller may turn on is not a pack that charges again by itself.
  auto_renew: /(?:unless|until) (?:you )?cancel|renews? (?:automatically )?(?:every|each)|auto[- ]?renew(?:s|ing|al)? (?:every|each|monthly|unless|until)|recurring (?:charge|payment|billing)|billed (?:monthly|every|each)/i,
  // "Up to 187 Mbps" is a speed, not a cap.
  throttled: /fair us(?:e|age)|throttl|(?:reduced|lower|slower|limited) speeds?|slow(?:s|ed|er)?(?![\p{L}])|then \d+\s?[km]bps/iu,
  install_before: /install[^.!?]{0,40}before (?:you )?(?:travel|depart|fly|leav|go(?![\p{L}])|arriv|your (?:trip|flight|departure))|before (?:you )?(?:travel|depart|fly|leave)[^.!?]{0,40}install|cannot be (?:installed|downloaded)/iu,
  firewall: /firewall|(?<![\p{L}])vpn(?![\p{L}])/iu,
  registration_wait: /regist|real[- ]name|(?<![\p{L}])kyc(?![\p{L}])/iu,
});
// A pack that starts by itself some days after it is bought: bought early, it runs out before the trip.
const ACTIVATE_BY = /activat\p{L}*[^.!?]{0,60}within \d+ days|within \d+ days of (?:the |your )?purchase|automatically activate/iu;
// Words of a step or a place that need no proof, and words too small to look for.
const FREE_WORDS = new Set(["app", "website", "site", "online", "the", "and", "for", "your", "you", "with", "from", "then", "into"]);

// True when the page prints every word of a line that carries meaning (three letters or more). `hay`: the page squeezed.
function printed(line, hay) {
  const words = (String(line ?? "").normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((word) => word.length >= 3 && !FREE_WORDS.has(word));
  return words.length > 0 ? words.every((word) => hay.includes(word)) : String(line ?? "").trim().length > 0 && hay.length > 0;
}

function numberOf(option, words) {
  if (option.kind === "home") return option.known === true ? "kept" : "unknown";
  if (option.kind === "wifi") return "none";
  if (SAYS.dataOnly.test(words) && (option.kind === "esim" || option.number === "none")) return "none";
  return option.kind === "local" && option.number === "local" && SAYS.calls.test(words) ? "local" : "unknown";
}

function needsOf(option, words, code) {
  const said = (key) => list(option.needs).includes(key) && NEED_SAYS[key].test(words);
  const ruled = {
    esim_phone: option.kind === "esim" || said("esim_phone"),
    unlocked_phone: option.kind !== "home" && said("unlocked_phone"),
    vpn: (option.kind === "local" && LOCAL_CATCH[code] === "firewall") || said("vpn"),
  };
  return NEEDS.filter((key) => (key in ruled ? ruled[key] : said(key)));
}

function catchesOf(option, words, { code, own, set }) {
  const claimed = (key) => ASKED_CATCHES.includes(key) && list(option.catches).includes(key) && CATCH_SAYS[key].test(words);
  const local = option.kind === "local" ? LOCAL_CATCH[code] : "";
  const ruled = {
    plan_vintage: option.kind === "home" && option.included === true,
    auto_renew: !(option.kind === "home" && option.included === true) && claimed("auto_renew"),
    install_before: option.kind === "esim" && claimed("install_before"),
    daily_fee: option.perDay === true,
    firewall: local === "firewall" || claimed("firewall"),
    registration_wait: local === "registration_wait" || claimed("registration_wait"),
    data_only: option.kind === "home" && SAYS.roamingDataOnly.test(own),
    activate_by: option.kind === "esim" && ACTIVATE_BY.test(words),
  };
  return CATCHES.filter((key) => list(set).includes(key) || (key in ruled ? ruled[key] : claimed(key)));
}

/**
 * One option with its facts held against the page it cites.
 * The number: kept for a confirmed home plan (the SIM stays in the phone; whether SMS arrives is not
 * promised), none for pocket wifi, "data only" for an eSIM or a SIM whose page says so, a local number
 * for a SIM whose page speaks of calls; an eSIM never keeps the home number. The hotspot: yes or no only
 * when the page speaks of one (a pocket wifi is one). Needs: a phone that takes an eSIM for every eSIM;
 * anything else only when the answer says it and the page prints the word (the seller's app only when
 * the page says the thing is bought or switched on through it); a VPN for a local SIM behind a firewall.
 * Steps and the place: kept when the page prints their words. Catches: the ones the answer may give
 * (ASKED_CATCHES) only with words for them on the page; the rest by rule (a daily fee for a price by
 * the day, the firewall or the registration wait of a local SIM by its country, data only roaming and a
 * pack that starts by itself by the page's words, `set` as the earlier checks found). A home plan that
 * is not confirmed says nothing but where to check.
 * @param {object} option a flat option after the quote check
 * @param {{ pages?: { url: string, title?: string, snippet?: string, text?: string }[], home?: { carrier?: string, flag?: string } | null,
 *   code?: string, set?: string[] }} [ctx] pages: as given to the model. code: the country. set: catches the earlier checks set.
 * @returns {object} a new option; the input is not changed
 */
export function checkedFacts(option, { pages, home, code = "", set = [] } = {}) {
  const supplied = list(pages);
  const cited = Number.isInteger(option?.src) && isObj(supplied[option.src]) ? supplied[option.src] : null;
  const own = supplied.filter((page) => isObj(page) && isCarrierSite(page.url, home?.carrier, home?.flag)).map(wordsOf).join(" ");
  // The home plan is read from all of the carrier's pages; anything else from the page it cites.
  const words = option?.kind === "home" ? `${cited ? wordsOf(cited) : ""} ${own}` : cited ? wordsOf(cited) : "";
  const hay = squeezed(`${words} ${words.trim() ? option?.name ?? "" : ""}`);
  const where = printed(option?.where, hay) ? option.where : "";
  const country = String(code ?? "").toLowerCase();
  if (option?.kind === "home" && option.known !== true) {
    return { ...option, number: "unknown", hotspot: "unknown", needs: [], setup: [], catches: CATCHES.filter((key) => list(set).includes(key)), where };
  }
  return {
    ...option,
    number: numberOf(option ?? {}, words),
    hotspot: option?.kind === "wifi" ? "yes" : ["yes", "no"].includes(option?.hotspot) && SAYS.hotspot.test(words) ? option.hotspot : "unknown",
    needs: needsOf(option ?? {}, words, country),
    // A page numbers its steps ("01 Install your eSIM"); the card numbers nothing.
    setup: list(option?.setup).map((line) => String(line ?? "").replace(/^\s*\d{1,2}[.):]?\s+(?=\p{L})/u, "")).filter((line) => printed(line, hay)),
    catches: catchesOf(option ?? {}, words, { code: country, own, set }),
    where,
  };
}
