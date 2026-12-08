// SIM and data, a page as text: the words of an HTML page as the model and the checks read them, cut
// to what prints a price, an amount of data or the wording the facts are held against. Pure (Deno and
// Node), tested in connectivity-pages.test.mjs. Which pages are read, and the prompt they go into, are
// in connectivity-prompt.mjs, which hands on pageText and FIGURE to its callers. The app never loads this file.

/** The characters kept of one page unless a caller says otherwise (PAGE_LIMITS.text). */
export const TEXT_MAX = 8000;

const asciiLower = (text) => text.replace(/[A-Z]+/g, (run) => run.toLowerCase());

// The place of `<name` at or after `from` where the name ends (so <head is not <header), or -1.
function tagAt(low, open, from) {
  for (let at = low.indexOf(open, from); at >= 0; at = low.indexOf(open, at + 1)) {
    if (!/[a-z0-9-]/.test(low[at + open.length] || "")) return at;
  }
  return -1;
}

// The page without what lies between each `start` and its `end`. One that never ends takes the rest of the page.
function withoutSpans(html, startOf, endOf) {
  let out = "", at = 0;
  for (let start = startOf(at); start >= 0; start = startOf(at)) {
    const end = endOf(start);
    out += `${html.slice(at, start)} `;
    at = end < 0 ? html.length : end;
    if (at >= html.length) break;
  }
  return out + html.slice(at);
}

function withoutBlocks(html, tag) {
  const low = asciiLower(html);
  const after = (close) => (close < 0 || low.indexOf(">", close) < 0 ? -1 : low.indexOf(">", close) + 1);
  return withoutSpans(html, (from) => tagAt(low, `<${tag}`, from), (start) => after(tagAt(low, `</${tag}`, start)));
}

const withoutComments = (html) => withoutSpans(html, (from) => html.indexOf("<!--", from),
  (start) => (html.indexOf("-->", start + 4) < 0 ? -1 : html.indexOf("-->", start + 4) + 3));

const ENTITIES = Object.freeze({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", dollar: "$", yen: "\u00a5", pound: "\u00a3", euro: "\u20ac" });
/** A text with its HTML entities read: the named ones a price page uses, and the numbered ones. */
export function decoded(text) {
  return text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (whole, ref) => {
    if (ref[0] !== "#") return ENTITIES[ref.toLowerCase()] ?? " ";
    const code = /^#x/i.test(ref) ? Number.parseInt(ref.slice(2), 16) : Number.parseInt(ref.slice(1), 10);
    return code > 31 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : " ";
  });
}

// Where a page prints a price or an amount of data: a currency beside a number, or a number of GB or MB.
const MONEY = "USD|SGD|GBP|EUR|JPY|THB|CNY|RMB|AUD|HKD|KRW|MYR|TWD|INR|CAD|NZD";
/** Where a text prints a price or an amount of data. */
export const FIGURE = new RegExp(`(?:[$\\u00a3\\u00a5\\u20ac\\u0e3f\\u20a9\\u20b9]|\\b(?:${MONEY})\\b)\\s?\\d|\\d\\s?(?:GB|MB|${MONEY}|yen|baht|euros?)\\b|\\d\\s?[\\u5186\\u5143]`, "gi");
const FOCUS = Object.freeze({ lead: 600, before: 250, after: 350, gap: " [..] " });
// Where a page says what no figure says: whether data can be shared, whether there is a phone number,
// when a pack starts by itself, what happens after a cap. Such passages stand in a list of questions far
// from the prices: of a seller's page of 10,700 characters the first cut kept 3,300, and lost all of them.
const WORDING = /hotspot|tether|data[- ]only|phone number|fair us(?:e|age)|within \d+ days|automatically activate|before you (?:travel|fly|depart|leave)|unlocked/gi;
const WORDING_FOCUS = Object.freeze({ before: 120, after: 260 });

// The stretches around each place a pattern is found, after the opening, until `room` characters are taken.
function spansOf(text, pattern, { before, after }, lead, room) {
  const spans = [];
  let held = 0;
  for (const found of text.matchAll(pattern)) {
    if (held >= room) break;
    const from = Math.max(lead, found.index - before), to = Math.min(text.length, found.index + after);
    const last = spans[spans.length - 1];
    if (to <= from) continue;
    if (last && from <= last[1]) { held += Math.max(0, to - last[1]); last[1] = Math.max(last[1], to); } else { held += to - from; spans.push([from, to]); }
  }
  return { spans, held };
}

// Spans in page order, the ones that touch made one.
function merged(spans) {
  return [...spans].sort((a, b) => a[0] - b[0]).reduce((out, [from, to]) => {
    const last = out[out.length - 1];
    if (last && from <= last[1]) { last[1] = Math.max(last[1], to); return out; }
    return [...out, [from, to]];
  }, []);
}

// A text over `max` cut to its opening and what stands around each figure, in page order, until `max`
// is filled: a price table often comes after thousands of characters of menus and reviews. What room
// the figures leave goes to the passages of WORDING.
function focused(text, max) {
  if (text.length <= max) return text;
  const short = Math.min(FOCUS.lead, max);
  const figures = spansOf(text, FIGURE, FOCUS, short, max - short);
  // A page that prints no figure keeps a long opening, as much as the passages of WORDING leave.
  const lead = figures.spans.length ? short : Math.max(short, max - spansOf(text, WORDING, WORDING_FOCUS, short, max - short).held - 60);
  const wording = spansOf(text, WORDING, WORDING_FOCUS, lead, Math.max(0, max - lead - figures.held));
  const spans = merged([...figures.spans, ...wording.spans]);
  if (!spans.length) return text.slice(0, max);
  return spans.reduce((out, [from, to], index) => {
    const joint = from > (index ? spans[index - 1][1] : lead) ? FOCUS.gap : "";
    const room = max - out.length - joint.length;
    return room > 0 ? out + joint + text.slice(from, Math.min(to, from + room)) : out;
  }, text.slice(0, lead));
}

/**
 * The words of an HTML page: scripts, styles, the head, comments and tags are
 * dropped, common entities are read, spaces are collapsed. A page longer than
 * `max` is cut to its opening, the passages that print a price or an amount
 * of data, and then those that speak of a hotspot, a phone number, a cap or
 * the time a pack starts (see focused). Every step is linear in the page's length, so a
 * hostile page cannot stall the function.
 * @param {string} html @param {number} [max] characters kept, TEXT_MAX unless told
 * @returns {string} '' for anything that is not a string
 */
export function pageText(html, max = TEXT_MAX) {
  if (typeof html !== "string") return "";
  const body = ["script", "style", "noscript", "svg", "template", "head"].reduce(withoutBlocks, html);
  const words = decoded(withoutComments(body).replace(/<[^<>]*>/g, " "))
    .replace(/[\u200b\ufeff]/g, " ").replace(/[\u200c\u200d\u2060]/g, "").replace(/\s+/g, " ").trim();
  return focused(words, max);
}
