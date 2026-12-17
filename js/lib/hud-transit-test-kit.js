// Journeys in the shape the route function answers a body of version 3 with, for the tests of the
// glasses and for the pictures of the built pages. Not made by hand: each is what the adapters of
// the function (supabase/functions/_shared/route-transit-google.mjs and route-transit-motis.mjs)
// give for a saved answer in supabase/functions/_shared/fixtures/transit/, pasted here as it came
// out, so the pages are judged on what the function really sends. The saved answers are journeys
// between public landmarks; no trip and no position of a person is in them. When an adapter
// changes, run it on the fixtures again and paste again. A test helper only: nothing is imported
// from the function.
// What a journey from Google never has, and the pages must read well without: station codes, local
// names, the stop before the last (`before`). The last walk of every journey names no place (its
// `to` is ''): the page says the stop's own title there.

/**
 * Tampines to Changi Airport as Google answers (google-sg-tampines-changi.json): a walk, bus 27 for five
 * stops, a walk. No station codes, no local names, no stop named before the last, and the last walk
 * names no place.
 */
export const TAMPINES = Object.freeze({
  source: 'google', minutes: 23, leave: '15:18', arrive: '15:41', wait: 1,
  steps: [
    { kind: 'walk', metres: 193, minutes: 3, to: 'Opp Tampines Stn/Int' },
    { kind: 'ride', mode: 'bus', line: '27', lineName: 'Hougang Ctrl Int - Hougang Ctrl Int', board: { name: 'Opp Tampines Stn/Int', local: '', code: '' }, alight: { name: 'Changi Airport Ter 3', local: '', code: '' },
      toward: 'Hougang Ctrl Int', stops: 5, minutes: 18, leaves: '15:21', arrives: '15:39', before: '' },
    { kind: 'walk', metres: 127, minutes: 2, to: '' },
  ],
});

/**
 * Bugis to Gardens by the Bay as Google answers (google-sg-bugis-gardens.json): the first walk is under
 * 50 m and folded in, bus 133, a walk to the place itself.
 */
export const BUGIS = Object.freeze({
  source: 'google', minutes: 22, leave: '15:15', arrive: '15:37', wait: 4,
  steps: [
    { kind: 'ride', mode: 'bus', line: '133', lineName: 'Ang Mo Kio Int - Shenton Way Ter', board: { name: 'Bugis Stn Exit B', local: '', code: '' }, alight: { name: 'Bayfront Stn Exit B/MBS', local: '', code: '' },
      toward: 'Shenton Way Ter', stops: 7, minutes: 13, leaves: '15:15', arrives: '15:28', before: '' },
    { kind: 'walk', metres: 661, minutes: 9, to: '' },
  ],
});

/**
 * Rossio to Belem as Google answers (google-lisbon-belem.json): a bus, a tram boarded where the bus is
 * left, a walk. The steps leave a minute over at the end.
 */
export const LISBON = Object.freeze({
  source: 'google', minutes: 40, leave: '07:24', arrive: '08:04', wait: 4,
  steps: [
    { kind: 'walk', metres: 55, minutes: 1, to: 'Rossio' },
    { kind: 'ride', mode: 'bus', line: '732', lineName: 'Hosp. Sta. Maria - Caselas', board: { name: 'Rossio', local: '', code: '' }, alight: { name: 'Hosp. Egas Moniz', local: '', code: '' },
      toward: 'Caselas', stops: 13, minutes: 17, leaves: '07:25', arrives: '07:42', before: '' },
    { kind: 'ride', mode: 'tram', line: '15E', lineName: 'Pç. Figueira - Algés', board: { name: 'Hosp. Egas Moniz', local: '', code: '' }, alight: { name: 'Lg. Princesa', local: '', code: '' },
      toward: 'Algés (Jardim)', stops: 6, minutes: 10, leaves: '07:46', arrives: '07:56', before: '' },
    { kind: 'walk', metres: 515, minutes: 7, to: '' },
  ],
});

/**
 * Tampines to Changi Airport as Transitous answers (motis-sg-tampines-changi.json): station codes and
 * the stop before the last, and the journey ends on the ride (its last walk was folded in).
 */
export const CHANGI = Object.freeze({
  source: 'transitous', minutes: 40, leave: '10:04', arrive: '10:44', wait: 8,
  steps: [
    { kind: 'walk', metres: 214, minutes: 4, to: 'Opp Tampines Stn/Int' },
    { kind: 'ride', mode: 'bus', line: '27', lineName: '', board: { name: 'Opp Tampines Stn/Int', local: '', code: '76149' }, alight: { name: 'Changi Airport PTB3', local: '', code: '95109' },
      toward: 'Hougang Ctrl Int', stops: 5, minutes: 35, leaves: '10:08', arrives: '10:43', before: 'Bef Changi Airport PTB3' },
  ],
});

/**
 * Sapporo Station to Maruyama Zoo as Transitous answers (motis-sapporo-en.json, with the local names
 * of motis-sapporo-ja.json): two subway lines with a change at Odori, local names, no station codes.
 */
export const SAPPORO = Object.freeze({
  source: 'transitous', minutes: 46, leave: '10:01', arrive: '10:47', wait: 5,
  steps: [
    { kind: 'walk', metres: 468, minutes: 8, to: 'Sapporo' },
    { kind: 'ride', mode: 'subway', line: 'H', lineName: 'Toho Line', board: { name: 'Sapporo', local: 'さっぽろ', code: '' }, alight: { name: 'Odori', local: '大通', code: '' },
      toward: 'Fukuzumi', stops: 1, minutes: 2, leaves: '10:09', arrives: '10:11', before: '' },
    { kind: 'change', metres: 0, minutes: 2, to: 'Odori' },
    { kind: 'ride', mode: 'subway', line: 'T', lineName: 'Tozai Line', board: { name: 'Odori', local: '大通', code: '' }, alight: { name: 'Maruyamakoen', local: '円山公園', code: '' },
      toward: 'Miyanosawa', stops: 3, minutes: 5, leaves: '10:13', arrives: '10:18', before: 'Nishijuhatchome' },
    { kind: 'walk', metres: 2069, minutes: 29, to: '' },
  ],
});

/**
 * Tokyo Station to Asakusa as Transitous answers (motis-tokyo-en.json): two trains with station codes
 * and a change on foot.
 */
export const TOKYO = Object.freeze({
  source: 'transitous', minutes: 22, leave: '10:01', arrive: '10:23', wait: 6,
  steps: [
    { kind: 'ride', mode: 'train', line: 'JY', lineName: 'JR Yamanote Line', board: { name: 'Tōkyō', local: '', code: 'JY01' }, alight: { name: 'Akihabara', local: '', code: 'JY03' },
      toward: 'Ōsaki', stops: 2, minutes: 4, leaves: '10:02', arrives: '10:06', before: 'Kanda' },
    { kind: 'change', metres: 139, minutes: 2, to: 'Akihabara' },
    { kind: 'ride', mode: 'train', line: 'TX', lineName: 'Tsukuba Express Line', board: { name: 'Akihabara', local: '', code: 'TX01' }, alight: { name: 'Asakusa', local: '', code: 'TX03' },
      toward: 'Moriya', stops: 2, minutes: 6, leaves: '10:09', arrives: '10:15', before: 'Shin-okachimachi' },
    { kind: 'walk', metres: 529, minutes: 8, to: '' },
  ],
});

/** The answer of the function that carries a journey. */
export const answerOf = (transit) => ({ v: 1, linked: true, ok: true, transit: structuredClone(transit) });
