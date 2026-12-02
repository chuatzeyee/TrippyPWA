// The fixed points the traveller has booked, per day (spec 003): booked
// flights and ground legs (arrival and departure), booked stays (check-in day
// to check-out day) and booked stops (a table, a ticket, a train at a time).
// Shared by the app (which days a change touches, D4) and the replan-days
// function (the BOOKED FACTS block of the prompt). Personal details
// (confirmation numbers, links, seats, bags) are never part of a fact.
// Plain JS, no runtime APIs: Deno and Node.

const DAY_MS = 86_400_000;
const isObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const text = (v) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\s+/g, " ").trim() : "");
// Booked: the flag, a confirmation, or a "Booked" / "Pre-booked" badge from an import (as js/lib/trip-extras.js isBookedStay).
const isBooked = (x) => isObject(x) && Boolean(x.booked || text(x.bookingRef) || /^\s*(pre-?\s*)?booked\s*$/i.test(text(x.badge)));

/** 1-based day number of a 'YYYY-MM-DD...' date in a trip starting `start`, or null. */
export function dayOfDate(date, start) {
  const d = /^(\d{4}-\d{2}-\d{2})/.exec(text(date))?.[1];
  const s = /^(\d{4}-\d{2}-\d{2})/.exec(text(start))?.[1];
  if (!d || !s) return null;
  const n = Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${s}T00:00:00Z`)) / DAY_MS) + 1;
  return Number.isFinite(n) ? n : null;
}

// ----- Leg times, in every form they are stored -----
// ISO "2027-01-13T06:10, SIN" (the booking forms), "Wed 13 Jan 06:10, SIN T1" (imports),
// "1 Dec 2026, 09:45" (the trip chat), 12-hour times, and a time alone ("17:00, CTS") for an
// arrival on the departure day. A missing year is the one that puts the date nearest the trip.

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, "0");
const isoOf = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const TIME = /\b(\d{1,2}):(\d{2})(?:\s*([ap])\.?m\.?)?(?![\d:])/i;

function yearFor(month, day, { start, end }) {
  const anchor = /^(\d{4})-(\d{2})-(\d{2})/.exec(text(start) || text(end));
  if (!anchor) return null;
  const base = Number(anchor[1]);
  const startMs = Date.parse(`${anchor[0]}T00:00:00Z`);
  // The year putting this day closest to the trip start (a December trip may fly home in January).
  return [base - 1, base, base + 1].map((y) => ({ y, gap: Math.abs(Date.parse(`${isoOf(y, month, day)}T00:00:00Z`) - startMs) }))
    .sort((a, b) => a.gap - b.gap)[0].y;
}

/**
 * The date ('YYYY-MM-DD' or ''), time ('HH:MM' or '') and place of a stored leg time.
 * @param {string} value
 * @param {{ start?: string, end?: string }} [trip] trip dates, for a date written without a year
 */
export function parseLegTime(value, trip = {}) {
  const raw = text(value);
  const none = { date: "", time: "", place: "" };
  if (!raw) return none;
  let date = "";
  let rest = raw;
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]|$)/.exec(raw);
  if (iso) {
    date = `${iso[1]}-${iso[2]}-${iso[3]}`;
    rest = raw.slice(10).replace(/^T/, " ");
  } else {
    const dm = /(?:^|[\s,])(\d{1,2})\s+([A-Za-z]{3,})\.?(?:\s+(\d{4}))?(?=[\s,]|$)/.exec(raw);
    const md = dm ? null : /(?:^|[\s,])([A-Za-z]{3,})\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?(?=[\s,]|$)/.exec(raw);
    const hit = dm ? { day: Number(dm[1]), month: MONTHS[dm[2].slice(0, 3).toLowerCase()], year: dm[3], at: dm } :
      md ? { day: Number(md[2]), month: MONTHS[md[1].slice(0, 3).toLowerCase()], year: md[3], at: md } : null;
    if (hit?.month && hit.day >= 1 && hit.day <= 31) {
      const year = hit.year ? Number(hit.year) : yearFor(hit.month, hit.day, trip);
      if (year) date = isoOf(year, hit.month, hit.day);
      rest = raw.slice(hit.at.index + hit.at[0].length);
    }
  }
  const t = TIME.exec(rest);
  let time = "";
  let place = "";
  if (t) {
    let h = Number(t[1]);
    if (t[3]) h = (h % 12) + (t[3].toLowerCase() === "p" ? 12 : 0);
    if (h <= 23 && Number(t[2]) <= 59) time = `${pad(h)}:${t[2]}`;
    place = text(rest.slice(t.index + t[0].length).replace(/^\s*,?\s*/, ""));
  } else {
    place = text(rest.replace(/^\s*,\s*/, ""));
    if (!date) return none; // free text such as "morning": nothing to read
  }
  if (!date && !time) return none;
  return { date, time, place };
}

/** 'HH:MM' of a stop's time ("19:30", "7:30 PM"), or ''. */
const timeOf = (v) => parseLegTime(v).time;

/** Depart and arrive of a leg; an arrival with only a time is on the departure day, or the next when it is earlier. */
export function legTimes(leg, trip = {}) {
  const depart = parseLegTime(leg?.depart, trip);
  let arrive = parseLegTime(leg?.arrive, trip);
  if (!arrive.date && arrive.time && depart.date) {
    const next = depart.time && arrive.time < depart.time;
    const d = new Date(Date.parse(`${depart.date}T00:00:00Z`) + (next ? DAY_MS : 0)).toISOString().slice(0, 10);
    arrive = { ...arrive, date: d };
  }
  return { depart, arrive };
}

function legFacts(extras, start, end) {
  const out = [];
  const trip = { start, end };
  for (const [kind, source] of [["flights", extras.flights], ["transport", extras.transport]]) {
    if (!isObject(source)) continue;
    const label = (leg) => kind === "flights"
      ? `flight ${text(leg.flightNumber) || text(leg.airline)}`.trim()
      : [text(leg.operator), text(leg.service), text(leg.mode)].filter(Boolean).join(" ") || "the booked journey";
    const o = source.outbound;
    if (isBooked(o)) {
      const { depart, arrive } = legTimes(o, trip);
      const at = arrive.date ? arrive : depart;
      const day = dayOfDate(at.date, start);
      if (day) out.push({ kind: "arrival", day, time: arrive.time || depart.time, label: label(o), place: arrive.place || text(o.to) });
    }
    const i = source.inbound;
    if (isBooked(i)) {
      const { depart } = legTimes(i, trip);
      const day = dayOfDate(depart.date, start);
      if (day) out.push({ kind: "departure", day, time: depart.time, label: label(i), place: depart.place || text(i.from) });
    }
  }
  return out;
}

function stayFacts(extras, start) {
  return (Array.isArray(extras.accommodation) ? extras.accommodation : [])
    .filter((s) => isBooked(s) && text(s.name))
    .map((s) => ({ s, day: dayOfDate(s.checkIn, start), lastDay: dayOfDate(s.checkOut, start) }))
    .filter(({ day, lastDay }) => day && lastDay && lastDay >= day)
    .map(({ s, day, lastDay }) => ({ kind: "stay", day, lastDay, label: text(s.name), place: [text(s.address) || text(s.area), text(s.city)].filter(Boolean).join(", ") }));
}

function stopFacts(days) {
  const out = [];
  for (const d of Array.isArray(days) ? days : []) {
    for (const a of Array.isArray(d?.activities) ? d.activities : []) {
      if (!isObject(a.booking) || !a.booking.booked) continue;
      out.push({ kind: "booking", day: Number(d.day_number), time: timeOf(a.booking.time) || timeOf(a.start_time), label: text(a.booking.name) || text(a.venue_name) || text(a.title), place: text(a.venue_address), activityId: a.id });
    }
  }
  return out;
}

/** Every booked fixed point of a trip. */
export function bookingFacts(trip) {
  const extras = isObject(trip?.extras) ? trip.extras : {};
  const start = trip?.start_date;
  return [...legFacts(extras, start, trip?.end_date), ...stayFacts(extras, start), ...stopFacts(trip?.itinerary_days)];
}

/** Facts grouped by each day they touch: a stay touches every day from check-in to check-out. */
export function factsByDay(facts) {
  const map = new Map();
  const add = (day, f) => map.set(day, [...(map.get(day) || []), f]);
  for (const f of facts) {
    if (f.kind === "stay") for (let d = f.day; d <= f.lastDay; d++) add(d, { ...f, role: d === f.day ? "checkin" : d === f.lastDay ? "checkout" : "night" });
    else add(f.day, f);
  }
  return map;
}

/** Day numbers whose booked facts differ between two versions of a trip, ascending. */
export function affectedDays(before, after) {
  const a = factsByDay(bookingFacts(before));
  const b = factsByDay(bookingFacts(after));
  const key = (list) => JSON.stringify((list || []).map(({ activityId, ...f }) => f).sort((x, y) => JSON.stringify(x).localeCompare(JSON.stringify(y))));
  return [...new Set([...a.keys(), ...b.keys()])].filter((d) => key(a.get(d)) !== key(b.get(d))).sort((x, y) => x - y);
}

function line(day, f) {
  const at = f.place ? ` (${f.place})` : "";
  switch (f.kind) {
    case "arrival": return `Day ${day}: ${f.label} lands at ${f.time || "an unknown time"}${at}. Nothing before landing plus about 90 minutes for immigration, bags and the transfer.`;
    case "departure": return `Day ${day}: ${f.label} leaves at ${f.time || "an unknown time"}${at}. Leave for it in good time (3 hours before a flight) and make the transfer the last stop.`;
    case "stay":
      if (f.role === "checkin") return `Day ${day}: check in at ${f.label}${f.place ? `, ${f.place}` : ""}. The day ends there.`;
      if (f.role === "checkout") return `Day ${day}: check out of ${f.label} in the morning; the day starts there.`;
      return `Day ${day}: the night is at ${f.label}${f.place ? `, ${f.place}` : ""}. Start and end the day there.`;
    default: return `Day ${day}: booked ${f.label}${f.place ? `, ${f.place}` : ""} at ${f.time || "the booked time"}. Keep it at exactly that time.`;
  }
}

/** The BOOKED FACTS lines for the given days, for the re-plan prompt. */
export function factsPrompt(byDay, days) {
  return days.flatMap((d) => (byDay.get(d) || []).map((f) => `- ${line(d, f)}`)).join("\n");
}
