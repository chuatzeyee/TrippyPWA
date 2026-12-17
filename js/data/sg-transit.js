// Singapore rail lines and bus tiles: which coloured tiles a leg of a way shows.
// A stored way often names no line ("MRT from Bugis to Clarke Quay"), so the lines are worked out
// from the two stations. Colours are the LTA line colours; a bus is the lime tile of the LTA map.
//
// ponytail: the station lists are a snapshot of the network (stages open by 26 Dec 2026). A new
// stage means a new name in a list here; a station this file does not know just shows no tile.

const BUS = { bg: '#C4DE4B', ink: '#1F2A10' };
// A change of train costs as much as this many stops when the route is worked out.
// The fraction settles a tie for the route with fewer changes.
const CHANGE = 4.1;

/** @type {{ code: string, name: string, bg: string, ink: string, runs: string[][] }[]} */
export const SG_LINES = [
  { code: 'NS', name: 'North South Line', bg: '#D42E12', ink: '#FFFFFF', runs: [[
    'Jurong East', 'Bukit Batok', 'Bukit Gombak', 'Choa Chu Kang', 'Yew Tee', 'Kranji', 'Marsiling', 'Woodlands', 'Admiralty',
    'Sembawang', 'Canberra', 'Yishun', 'Khatib', 'Yio Chu Kang', 'Ang Mo Kio', 'Bishan', 'Braddell', 'Toa Payoh', 'Novena',
    'Newton', 'Orchard', 'Somerset', 'Dhoby Ghaut', 'City Hall', 'Raffles Place', 'Marina Bay', 'Marina South Pier',
  ]] },
  { code: 'EW', name: 'East West Line', bg: '#009645', ink: '#FFFFFF', runs: [[
    'Pasir Ris', 'Tampines', 'Simei', 'Tanah Merah', 'Bedok', 'Kembangan', 'Eunos', 'Paya Lebar', 'Aljunied', 'Kallang',
    'Lavender', 'Bugis', 'City Hall', 'Raffles Place', 'Tanjong Pagar', 'Outram Park', 'Tiong Bahru', 'Redhill', 'Queenstown',
    'Commonwealth', 'Buona Vista', 'Dover', 'Clementi', 'Jurong East', 'Chinese Garden', 'Lakeside', 'Boon Lay', 'Pioneer',
    'Joo Koon', 'Gul Circle', 'Tuas Crescent', 'Tuas West Road', 'Tuas Link',
  ], ['Tanah Merah', 'Expo', 'Changi Airport']] },
  { code: 'NE', name: 'North East Line', bg: '#9900AA', ink: '#FFFFFF', runs: [[
    'HarbourFront', 'Outram Park', 'Chinatown', 'Clarke Quay', 'Dhoby Ghaut', 'Little India', 'Farrer Park', 'Boon Keng',
    'Potong Pasir', 'Woodleigh', 'Serangoon', 'Kovan', 'Hougang', 'Buangkok', 'Sengkang', 'Punggol', 'Punggol Coast',
  ]] },
  { code: 'CC', name: 'Circle Line', bg: '#FA9E0D', ink: '#1F1400', runs: [[
    'Dhoby Ghaut', 'Bras Basah', 'Esplanade', 'Promenade', 'Nicoll Highway', 'Stadium', 'Mountbatten', 'Dakota', 'Paya Lebar',
    'MacPherson', 'Tai Seng', 'Bartley', 'Serangoon', 'Lorong Chuan', 'Bishan', 'Marymount', 'Caldecott', 'Botanic Gardens',
    'Farrer Road', 'Holland Village', 'Buona Vista', 'one-north', 'Kent Ridge', 'Haw Par Villa', 'Pasir Panjang',
    'Labrador Park', 'Telok Blangah', 'HarbourFront', 'Keppel', 'Cantonment', 'Prince Edward Road', 'Marina Bay', 'Bayfront',
    'Promenade',
  ]] },
  { code: 'DT', name: 'Downtown Line', bg: '#005EC4', ink: '#FFFFFF', runs: [[
    'Bukit Panjang', 'Cashew', 'Hillview', 'Hume', 'Beauty World', 'King Albert Park', 'Sixth Avenue', 'Tan Kah Kee',
    'Botanic Gardens', 'Stevens', 'Newton', 'Little India', 'Rochor', 'Bugis', 'Promenade', 'Bayfront', 'Downtown',
    'Telok Ayer', 'Chinatown', 'Fort Canning', 'Bencoolen', 'Jalan Besar', 'Bendemeer', 'Geylang Bahru', 'Mattar',
    'MacPherson', 'Ubi', 'Kaki Bukit', 'Bedok North', 'Bedok Reservoir', 'Tampines West', 'Tampines', 'Tampines East',
    'Upper Changi', 'Expo', 'Xilin', 'Sungei Bedok',
  ]] },
  { code: 'TE', name: 'Thomson-East Coast Line', bg: '#9D5B25', ink: '#FFFFFF', runs: [[
    'Woodlands North', 'Woodlands', 'Woodlands South', 'Springleaf', 'Lentor', 'Mayflower', 'Bright Hill', 'Upper Thomson',
    'Caldecott', 'Stevens', 'Napier', 'Orchard Boulevard', 'Orchard', 'Great World', 'Havelock', 'Outram Park', 'Maxwell',
    'Shenton Way', 'Marina Bay', 'Gardens by the Bay', 'Tanjong Rhu', 'Katong Park', 'Tanjong Katong', 'Marine Parade',
    'Marine Terrace', 'Siglap', 'Bayshore', 'Bedok South', 'Sungei Bedok',
  ]] },
  { code: 'BP', name: 'Bukit Panjang LRT', bg: '#748477', ink: '#FFFFFF', runs: [[
    'Choa Chu Kang', 'South View', 'Keat Hong', 'Teck Whye', 'Phoenix', 'Bukit Panjang', 'Petir', 'Pending', 'Bangkit',
    'Fajar', 'Segar', 'Jelapang', 'Senja', 'Bukit Panjang',
  ]] },
  { code: 'SK', name: 'Sengkang LRT', bg: '#748477', ink: '#FFFFFF', runs: [
    ['Sengkang', 'Compassvale', 'Rumbia', 'Bakau', 'Kangkar', 'Ranggung', 'Sengkang'],
    ['Sengkang', 'Cheng Lim', 'Farmway', 'Kupang', 'Thanggam', 'Fernvale', 'Layar', 'Tongkang', 'Renjong', 'Sengkang'],
  ] },
  { code: 'PG', name: 'Punggol LRT', bg: '#748477', ink: '#FFFFFF', runs: [
    ['Punggol', 'Cove', 'Meridian', 'Coral Edge', 'Riviera', 'Kadaloor', 'Oasis', 'Damai', 'Punggol'],
    ['Punggol', 'Sam Kee', 'Teck Lee', 'Punggol Point', 'Samudera', 'Nibong', 'Sumang', 'Soo Teck', 'Punggol'],
  ] },
];

const text = (value) => (typeof value === 'string' ? value : '');

// "Botanic Gardens MRT Station" and "botanic gardens" are the same station.
const key = (name) => text(name).toLowerCase()
  .replace(/\b(mrt|lrt|station|interchange|stn)\b/g, ' ')
  .replace(/\([^)]*\)/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

// The network as a graph: a node is one station on one run of a line.
const NODES = SG_LINES.flatMap((line) => line.runs.flatMap((run, r) => run.map((station, at) => ({ id: `${line.code}${r}:${at}`, code: line.code, run: `${line.code}${r}`, at, station: key(station) }))));
const AT = NODES.reduce((map, node) => map.set(node.station, [...(map.get(node.station) || []), node]), new Map());
const BY_ID = new Map(NODES.map((node) => [node.id, node]));

const nextOf = (node) => [
  ...[-1, 1].map((step) => BY_ID.get(`${node.run}:${node.at + step}`)).filter(Boolean).map((to) => ({ to, cost: 1 })),
  ...AT.get(node.station).filter((other) => other.id !== node.id).map((to) => ({ to, cost: to.run === node.run ? 0 : CHANGE })),
];

const routes = new Map();

/**
 * The line codes a traveller rides between two stations, in order; [] when either is unknown.
 * @param {string} from
 * @param {string} to
 * @returns {string[]}
 */
export function sgLinesBetween(from, to) {
  const [a, b] = [key(from), key(to)];
  if (!AT.has(a) || !AT.has(b) || a === b) return [];
  // One answer for a pair whichever way it is asked: worked out once, read backwards for the return.
  if (a > b) return [...sgLinesBetween(to, from)].reverse();
  const cached = routes.get(`${a}>${b}`);
  if (cached) return cached;
  // Dijkstra over a few hundred nodes: the cheapest open node each round, by a plain scan.
  const best = new Map(AT.get(a).map((node) => [node.id, { cost: 0, codes: [node.code] }]));
  const done = new Set();
  let found = [];
  while (done.size < best.size) {
    const [id, here] = [...best].filter(([open]) => !done.has(open)).reduce((low, entry) => (entry[1].cost < low[1].cost ? entry : low));
    done.add(id);
    const node = BY_ID.get(id);
    if (node.station === b) { found = here.codes; break; }
    for (const { to: next, cost } of nextOf(node)) {
      const total = here.cost + cost;
      if (best.has(next.id) && best.get(next.id).cost <= total) continue;
      best.set(next.id, { cost: total, codes: here.codes.at(-1) === next.code ? here.codes : [...here.codes, next.code] });
    }
  }
  routes.set(`${a}>${b}`, found);
  return found;
}

const lineOf = (code) => SG_LINES.find((line) => line.code === code);
const tileOf = (line) => ({ text: line.code, bg: line.bg, ink: line.ink, title: line.name });

// The words of a service, kept apart: "North-East Line (NEL)" reads "north east line nel".
const words = (service) => text(service).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// How a service names a line: its full name ("thomson east coast line", "punggol lrt"), "ne line", "nel".
const NAMES = SG_LINES.map((line) => ({ line, re: new RegExp(`\\b(?:${words(line.name)}|${line.code.toLowerCase()}(?:l| line))\\b`, 'g') }));
// Words that say rail and nothing else. A service made of these and line names alone can be tiles.
const RAIL = /\b(?:mrt|lrt|train|metro|subway)\b/;
const FILLER = /\b(?:mrt|lrt|train|metro|subway|take|the|a|then|and|or|to|change|line)\b/g;

// The lines a service names, in the order it names them, and whether it says anything else.
function namedLines(service) {
  const said = words(service);
  const hits = NAMES.flatMap(({ line, re }) => [...said.matchAll(re)].map((hit) => ({ line, at: hit.index })));
  const rest = NAMES.reduce((left, { re }) => left.replace(re, ' '), said).replace(FILLER, ' ').trim();
  return { lines: hits.sort((x, y) => x.at - y.at).map((hit) => hit.line), plain: rest === '', rail: RAIL.test(said) };
}

const serves = (line, station) => !AT.has(key(station)) || AT.get(key(station)).some((node) => node.code === line.code);
const onLine = (line, station) => AT.has(key(station)) && serves(line, station);

/**
 * True when the trip is in Singapore, where these tiles mean something.
 * @param {object | null | undefined} wizardState
 * @returns {boolean}
 */
export function isSingaporeTrip(wizardState) {
  const places = wizardState?.multiCity ? wizardState.destinations || [] : [wizardState?.destination];
  return places.length > 0 && places.every((place) => text(place?.flag).toLowerCase() === 'sg');
}

// "Bus 7, 77 or 106" and nothing more: any other word (a fare, minutes, a second mode) keeps the pill.
const BUSES = /^(?:take\s+)?(?:(?:a|the)\s+)?bus(?:es)?\s+(?:no\.?\s*|service\s+)?(\d{1,3}[a-z]?(?:\s*(?:,|\/|or|and)\s*\d{1,3}[a-z]?)*)$/i;

/**
 * The coloured tiles of one leg of a way in Singapore: line codes for a rail leg, service numbers
 * for a bus leg. [] when the leg is neither, says more than its mode, or nothing is known, so the
 * caller keeps its plain pill and no word of the leg is lost.
 * @param {{ service?: string | null, from?: string | null, to?: string | null }} leg
 * @param {{ local?: boolean }} [given]  local: the trip is in Singapore. On any other trip (the ride
 *   to Changi before a flight out) only a leg that proves itself gets tiles: a Singapore line named in
 *   words, running between two stations of that line. Never a bus: a number alone proves nothing.
 * @returns {{ text: string, bg: string, ink: string, title: string }[]}
 */
export function sgTiles(leg, { local = true } = {}) {
  const service = text(leg?.service).trim();
  const buses = service.match(BUSES);
  if (buses && !local) return [];
  if (buses) return [...new Set(buses[1].toUpperCase().match(/\d{1,3}[A-Z]?/g))].map((number) => ({ text: number, ...BUS, title: `Bus ${number}` }));
  const { lines, plain, rail } = namedLines(service);
  if (!plain || !(rail || lines.length)) return [];
  if (!local) return lines.length > 0 && onLine(lines[0], leg.from) && onLine(lines.at(-1), leg.to) ? lines.map(tileOf) : [];
  // The lines the words name are shown when they can carry the two stations; else the lines between them.
  const fits = lines.length > 0 && serves(lines[0], leg.from) && serves(lines.at(-1), leg.to);
  const between = fits ? [] : sgLinesBetween(leg.from, leg.to).map(lineOf);
  return (between.length ? between : lines).map(tileOf);
}
