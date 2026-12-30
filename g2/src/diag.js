// Diagnostics, for testers: off until switched on (the sixth switch of the phone page). With it on
// the plugin writes down how the phone answers when asked where it is, and sends that to Trippy,
// so a page that reads No position can be explained from the server.
// The privacy rule, held in ONE place (`clean`, through which every event and the env pass): an
// event is a flat map of the fields named in FIELDS and of nothing else. A reading is never
// handed on: `shapeOf` reads it here and keeps its shape alone (which keys the host gave and the
// type of each, whether the two figures were numbers in range, the accuracy in whole metres, the
// age of its timestamp). So no coordinate of the phone, a stop or a route, no name of a stop or a
// station, nothing of a trip and no code of the link can be in an event: no field holds one, a
// number is rounded to a whole one, and a text is cut, loses every character that is not plain
// ASCII, and has long decimals and long hex taken out. A text the HOST wrote (the name, message
// and code of an error, the key names of an answer, the launch source) is trusted with nothing:
// every figure in it becomes #, and every word that is not in WORDS, a fixed list of the words a
// fault is told in, becomes ?. So a place name or a coordinate in any notation cannot pass.
// The code of the link goes once in the body, as the credential (`t`), as for a route.
// Off: nothing is noted, nothing is sent, and what was noted is dropped. Never throws, never logs.
// No timer is made or cleared here (SDK 0.0.16 shares timer ids with the Even app): the tick of
// the plugin sends, at most one POST in 20 seconds (5 while the probe runs), and a wait that is
// raced ends a step. A POST that fails waits twice as long each time; a server that is not there
// (404, or "setup") is not asked again this launch.
const PATH = '/functions/v1/trip-diag';
export const DIAG = Object.freeze({ ring: 300, batch: 100, bytes: 48000, gapMs: 20000, hurryMs: 5000, backMs: 120000, yieldMs: 12000, fields: 24, text: 200, error: 120, stepMs: 25000, trialMs: 30000, askMs: 10000, highMs: 20000, browserMs: 15000, fetchMs: 12000 });

/** Every field an event or the env may hold. A key that is not here is dropped. */
export const FIELDS = Object.freeze([
  'pg', 'ms', 'out', 'err', 'msg', 'errCode', 'probing', 'vis', 'why', 'state', 'check', 'reason', 'kept', 'ask', 'timeoutMs',
  'type', 'n', 'keys', 'latOk', 'lngOk', 'zero', 'accM', 'head', 'tsAgeMs', 'len', 'json',
  'started', 'intervalMs', 'distanceFilter', 'heard', 'quietMs', 'gapMs', 'visN', 'hidN',
  'fix', 'ageMs', 'lastAgeMs', 'prior', 'used', 'wide', 'code', 'status', 'count',
  'location', 'directions', 'linked', 'which', 'value', 'src',
  'ver', 'sdk', 'ua', 'lang', 'tz', 'online', 'geo', 'device',
]);
const ALLOWED = new Set(FIELDS);
// The states that send at once: the page the tester is looking at says it has no reading.
const HURRY = new Set(['no-position', 'weak']);

// A text as it may be sent: plain ASCII alone (what is cut can then never be half a character,
// which the server refuses), and with anything that could be a coordinate (a decimal of three
// places or more) or a code (32 hex characters or more) taken out, then cut.
// Scrubbed before it is cut: a cut could leave the first places of a decimal standing.
const plain = (value) => String(value).slice(0, 4000).replace(/[^\x20-\x7e]/g, '');
const textOf = (value, max = DIAG.text) => plain(value).replace(/\d+[.,]\d{3,}/g, '#').replace(/[0-9a-f]{32,}/gi, '#').slice(0, max);

/** The words a text written by the host may keep: how a fault is told, and the keys of a reading. Any other word is sent as ?. */
export const WORDS = new Set((
  'a an the of to in on at is are was not no for from by with and or as it this that be has have had after before when while within during too '
  + 'error err errors exception failed failure fail unknown invalid illegal unsupported supported unavailable available missing found null undefined nan none empty unexpected internal cannot can could unable '
  + 'denied deny refused rejected reject granted grant allowed allow disabled enabled disable enable restricted authorized unauthorized authorization authorisation permission permissions permitted '
  + 'timeout timed time timer out expired cancelled canceled cancel aborted abort interrupted busy pending ready required requires require needed need must off '
  + 'location locations locate position positioning geolocation geo gps gnss network wifi cell provider providers service services fix accuracy accurate precise coarse fine reduced full high medium low balanced best '
  + 'always never use usage background foreground settings setting system os app application user device phone '
  + 'type typeerror rangeerror referenceerror syntaxerror domexception platformexception kclerrordomain object function method call called calling handler bridge flutter inappwebview webview window promise json parse read reading '
  + 'property properties value values argument arguments parameter parameters param params key keys string number boolean array symbol bigint get set start stop update updates request response result results answer '
  + 'data message msg code status state reason info detail details desc description success ok true false yes even hub sdk plugin channel native android ios '
  + 'lat lng lon latitude longitude altitude heading speed timestamp ts coords coord coordinate coordinates horizontal vertical course bearing floor mock mocked source address city country province district street name poi '
  + 'adcode citycode gcj wgs bd amap baidu id event payload body errno ret ms s sec second seconds m meters metres menu glasses'
).split(' '));
// The fields whose text the host wrote.
const HOST = new Set(['err', 'msg', 'errCode', 'keys', 'src']);
// A run of letters is kept when it is a word of the list, or is made of them (locationServiceDisabled, PERMISSION_DENIED).
const known = (run) => WORDS.has(run.toLowerCase()) || run.replace(/([a-z])([A-Z])/g, '$1 $2').split(' ').every((word) => WORDS.has(word.toLowerCase()));
const hostText = (value, max) => plain(value).replace(/[A-Za-z]+/g, (run) => (known(run) ? run : '?')).replace(/[0-9]+/g, '#').slice(0, max);
// The WebView as it names itself, read part by part: the system and its version, the model of the
// phone, the engine and the Even app. Nothing else of the text is sent (an app may append an id).
function agentOf(agent) {
  const text = String(agent ?? '').slice(0, 1000);
  const part = (pattern, say) => { const found = pattern.exec(text); return found ? say(found) : ''; };
  const digits = (version) => version.replace(/\./g, '_');
  return [
    part(/Android (\d{1,2})/, (m) => `Android ${m[1]}`), part(/(?:iPhone|CPU) OS (\d{1,2})[_.](\d{1,2})/, (m) => `iOS ${m[1]}_${m[2]}`), part(/HarmonyOS/, () => 'HarmonyOS'),
    part(/Android [^;)]*; ([A-Za-z0-9 _-]{1,24}?)(?: Build\/[^;)]*)?[;)]/, (m) => m[1]), part(/; wv\)/, () => 'wv'),
    part(/Chrome\/(\d{1,3})/, (m) => `Chrome ${m[1]}`), part(/AppleWebKit\/(\d{1,4})/, (m) => `WebKit ${m[1]}`), part(/Version\/(\d{1,2})/, (m) => `Version ${m[1]}`),
    part(/\b(Even[A-Za-z]{0,12})\/(\d{1,3}(?:\.\d{1,3}){0,2})/, (m) => `${m[1]} ${digits(m[2])}`),
  ].filter(Boolean).join('; ');
}
const kindOf = (kind) => String(kind).toLowerCase().replace(/[^a-z0-9._-]/g, '-').slice(0, 40) || 'event';

/**
 * The one sanitiser: a flat map of the known fields. Text is cut and scrubbed, a number is
 * rounded to a whole one, anything else (an object, a list, a function, NaN) is dropped. What was
 * thrown, under `error`, is read as its name (`err`, or the type of a thing that is no object),
 * its message (`msg`) and its code (`errCode`, or `code` for a number), each a text of the host:
 * known words and # alone, cut to 120 characters.
 * @param {unknown} data
 * @returns {Record<string, string|number|boolean|null>}
 */
export function clean(data) {
  const out = {};
  if (!data || typeof data !== 'object' || Array.isArray(data)) return out;
  let given = [];
  try { given = Object.entries(data); } catch { return out; }
  const failure = data.error;
  try {
    if (failure && typeof failure === 'object') {
      given.push(['err', String(failure.name ?? 'Error')], ['msg', String(failure.message ?? '')]);
      if (typeof failure.code === 'number' || typeof failure.code === 'string') given.push([typeof failure.code === 'number' ? 'code' : 'errCode', failure.code]);
    } else if (failure !== undefined && failure !== null) given.push(['err', typeof failure], ['msg', String(failure)]);   // a bridge often rejects with a bare text
  } catch { /* an error that cannot be read */ }
  for (const [key, value] of given) {
    if (!ALLOWED.has(key) || Object.keys(out).length >= DIAG.fields) continue;
    if (value === null || typeof value === 'boolean') out[key] = value;
    else if (typeof value === 'string') out[key] = HOST.has(key) ? hostText(value, key === 'keys' ? DIAG.text : DIAG.error) : textOf(value);
    else if (typeof value === 'number' && Number.isFinite(value)) out[key] = Math.round(value);
  }
  return out;
}

// "accuracy:number,latitude:number": the keys of an answer and the type of each, one level deep.
function keysOf(value, deep = true) {
  return Object.keys(value).slice(0, 16).map((key) => {
    const item = value[key];
    const type = item === null ? 'null' : Array.isArray(item) ? 'array' : typeof item;
    return `${/^[\w.-]{1,24}$/.test(key) ? key : '?'}:${type}${deep && type === 'object' ? `(${keysOf(item, false)})` : ''}`;
  }).join(deep ? ',' : ' ');
}
const figure = (value, most) => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= most;

/**
 * The shape of what the host answered when asked for a reading, and nothing of the reading itself.
 * A text (a host that answers JSON as text) is read for its keys in the same way.
 * @param {unknown} answer  what the call of the SDK or the raw call gave
 * @param {number} nowMs    epoch ms, for the age of its timestamp
 */
export function shapeOf(answer, nowMs) {
  const type = answer === null ? 'null' : Array.isArray(answer) ? 'array' : typeof answer;
  if (type === 'string') {
    let inner = null;
    try { inner = JSON.parse(answer); } catch { /* no JSON */ }
    const read = inner && typeof inner === 'object' && !Array.isArray(inner);
    return { ...(read ? shapeOf(inner, nowMs) : {}), type, len: answer.length, json: Boolean(read) };
  }
  if (type !== 'object') return { type };
  const lat = answer.latitude ?? answer.lat;
  const lng = answer.longitude ?? answer.lng ?? answer.lon;
  const stamp = answer.timestamp;
  return {
    type, n: Object.keys(answer).length, keys: keysOf(answer), latOk: figure(lat, 90), lngOk: figure(lng, 180), zero: lat === 0 && lng === 0,
    accM: figure(answer.accuracy, Infinity) ? answer.accuracy : null, head: figure(answer.heading, Infinity),
    // A timestamp in seconds is read as one.
    tsAgeMs: figure(stamp, Infinity) ? nowMs - (stamp < 1e11 ? stamp * 1000 : stamp) : null,
  };
}

/**
 * @param {object} given
 * @param {Function} given.fetchImpl  fetch
 * @param {string} given.origin       the one origin the plugin talks to
 * @param {() => number} given.now    epoch ms
 * @param {(ms: number) => Promise<void>} given.wait  resolves after that long; raced, never cleared
 * @param {() => { settings: object, link: string }} given.state  what the plugin knows (data.js): the switches, and the
 *   code of the calendar link, the credential of the request
 * @param {() => string} given.page   the name of the page now up; 'closed' once the glasses page is
 * @param {object} given.bridge       locate, and for the probe: probe and device (bridge.js)
 * @param {object|null} [given.nav]   the navigator of the WebView
 * @param {object} [given.env]        what is known at launch: { ver, sdk, tz }
 * @param {(ms: number) => Promise<object>|null} [given.trial]  the stream tried for that long (app-sight.js); null when it is not to be tried
 */
export function createDiag({ fetchImpl, origin, now, wait, state, page, bridge, nav = null, env = {}, trial = null }) {
  const bornAt = now();
  const on = () => state().settings?.diagnostics === true;
  // The probe asks the phone where it is: only with Location on too, and the glasses page open.
  const mayLocate = () => state().settings?.location === true && page() !== 'closed';
  let sid = '';
  while (sid.length < 12) sid += Math.random().toString(36).slice(2);
  sid = sid.replace(/[^a-z0-9]/g, '').slice(0, 12).padEnd(8, '0');
  const lang = String(nav?.language ?? '');
  let facts = { ...env, ua: agentOf(nav?.userAgent), lang: /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,3}$/.test(lang) ? lang : '', geo: Boolean(nav?.geolocation) };
  let events = [];
  let seq = 0;
  let posting = false;
  let lastPostAt = -Infinity;
  let hurry = false;
  let was = false;           // Diagnostics was on at the last look
  let probed = false;        // the probe has run by itself this launch
  let probing = false;
  let stepping = false;      // a step of the probe is asking the host now
  let asks = 0;              // readings of position.js the host has not answered yet
  let askedAt = 0;
  let flying = Promise.resolve();   // ends when the last of them is answered
  let fails = 0;             // POSTs in a row that did not get through: each doubles the wait
  let dead = false;          // the server is not there (404, or not set up): not asked again this launch

  function note(kind, data) {
    try {
      if (!on()) { events = []; return; }
      const d = clean({ pg: page(), ...data });
      events = [...events, { at: Math.max(0, Math.round(now() - bornAt)), k: kindOf(kind), d }].slice(-DIAG.ring);
      // A reading the host never answered is looked into as a null one is.
      if (kind === 'pos.guard') probe('guard');
      // Each answer of the probe goes at once too: a tester may close the page before the next tick.
      if (HURRY.has(d.state) || HURRY.has(d.check) || /^probe\.(?!start)/.test(kind)) { hurry = true; Promise.resolve().then(pump); }
    } catch { /* an event that cannot be noted is no event */ }
  }

  const bodyOf = (code, count) => JSON.stringify({ v: 1, t: code, ver: String(env.ver ?? ''), sid, seq, env: clean({ ...facts, online: nav?.onLine }), events: events.slice(0, count) });
  const bytesOf = (text) => new TextEncoder().encode(text).length;

  // One POST of the oldest events. They are kept for the next one unless the server took them or will never take them.
  async function flush() {
    const code = state().link;
    if (!on() || posting || !events.length || !code) return false;
    posting = true;
    lastPostAt = now();
    let out = 'offline';
    let status = 0;
    let batch = [];
    try {
      let count = Math.min(events.length, DIAG.batch);
      let body = bodyOf(code, count);
      while (count > 1 && bytesOf(body) > DIAG.bytes) { count = Math.ceil(count / 2); body = bodyOf(code, count); }
      batch = events.slice(0, count);
      const signal = typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(DIAG.fetchMs) : undefined;
      const response = await fetchImpl(`${origin}${PATH}`, { method: 'POST', body, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', keepalive: true, signal });
      status = response?.status ?? 0;
      out = status === 400 ? 'refused' : 'failed';
      const answer = status === 200 ? await response.json() : null;
      if (answer?.ok === true) out = 'ok'; else if (answer?.linked === false) out = 'unlinked'; else if (answer?.reason === 'busy') out = 'busy';
      // The function is not there, or its table is not: the kill switch of the server. Not asked again this launch.
      if (status === 404 || answer?.reason === 'setup') out = 'stopped';
    } catch { /* offline, or an answer that is no JSON: as `out` stands */ }
    posting = false;
    dead = out === 'stopped';
    fails = ['offline', 'failed', 'busy'].includes(out) ? fails + 1 : 0;
    // Taken, or never to be taken (no link, or a body the server refuses): these events are done.
    if (out === 'ok' || out === 'unlinked' || out === 'refused') events = events.filter((event) => !batch.includes(event));
    if (out === 'ok') seq += 1;
    // A POST that did not get through is itself a finding (kept with the events it could not send).
    else if (['offline', 'failed', 'busy', 'stopped'].includes(out) && events.at(-1)?.k !== 'flush.fail') note('flush.fail', { out, status });
    return out === 'ok';
  }
  // Send when there is something to send and the last POST is long enough ago: twice as long after
  // each one that failed, two minutes at most.
  function pump() {
    if (!on()) { events = []; return Promise.resolve(false); }
    const gap = Math.min((hurry ? DIAG.hurryMs : DIAG.gapMs) * 2 ** Math.min(fails, 8), Math.max(DIAG.backMs, DIAG.gapMs));
    if (dead || !events.length || posting || now() - lastPostAt < gap) return Promise.resolve(false);
    hurry = false;
    return flush();
  }

  const outOf = (answer) => ({ out: answer === null || answer === undefined ? 'null' : 'object', ...shapeOf(answer, now()) });

  // One step of the probe: noted with how long it took and what came, never with what was read.
  function step(kind, asked, work, read = outOf, raced = true) {
    if (!on() || !mayLocate()) return Promise.resolve();
    if (!work) { note(kind, { ...asked, out: 'none' }); return Promise.resolve(); }
    return (async () => {
      // A reading position.js is waiting for goes first: a step never holds one up (the page would
      // say No position because of Diagnostics). One the host has left unanswered is not waited for.
      if (asks > 0 && now() - askedAt < DIAG.yieldMs) await Promise.race([flying, wait(DIAG.yieldMs)]);
      if (!on() || !mayLocate()) return;
      const from = now();
      const LATE = {};
      stepping = true;
      try {
        const answer = await (raced ? Promise.race([Promise.resolve().then(work), wait(DIAG.stepMs).then(() => LATE)]) : work());
        note(kind, { ...asked, ms: now() - from, ...(answer === LATE ? { out: 'late' } : read(answer)) });
      } catch (error) {
        note(kind, { ...asked, ms: now() - from, out: 'threw', error });
      } finally { stepping = false; }
    })().catch(() => null);
  }

  // The probe: the same question asked in every way the phone has, one after the other, to see
  // which of them answers. Only with Location on (it asks the phone where it is).
  // ponytail: diagnosis only. What a step reads is not handed to position.js, also when it is the
  // one way that answers. Upgrade path: once the server shows which step answers on the phones
  // that read No position, make that step the fallback of `locate` in bridge.js.
  async function probe(why) {
    if (probing || !on() || !mayLocate() || (why !== 'tap' && probed)) return false;
    probing = true;
    if (why !== 'tap') probed = true;
    const from = now();
    note('probe.start', { why });
    try {
      const host = typeof bridge.probe === 'function';
      // The raw call first: it alone tells an answer the SDK threw away from no answer at all.
      await step('probe.raw', { ask: 'high', timeoutMs: DIAG.askMs }, host && (() => bridge.probe('high', DIAG.askMs, true)));
      await step('probe.medium', { ask: 'medium', timeoutMs: DIAG.askMs }, host && (() => bridge.probe('medium', DIAG.askMs)));
      await step('probe.low', { ask: 'low', timeoutMs: DIAG.askMs }, host && (() => bridge.probe('low', DIAG.askMs)));
      await step('probe.high', { ask: 'high', timeoutMs: DIAG.highMs }, host && (() => bridge.probe('high', DIAG.highMs)));
      const permissions = nav?.permissions;
      await step('probe.permission', {}, typeof permissions?.query === 'function' && (() => permissions.query({ name: 'geolocation' })), (answer) => ({ out: ['granted', 'denied', 'prompt'].includes(answer?.state) ? answer.state : 'none' }));
      const browser = nav?.geolocation;
      // The reading of the WebView stays inside this function: its accuracy alone is noted.
      await step('probe.browser', { timeoutMs: DIAG.browserMs }, typeof browser?.getCurrentPosition === 'function' && (() => new Promise((resolve) => {
        browser.getCurrentPosition(
          (reading) => resolve({ out: 'fix', accM: reading?.coords?.accuracy }),
          (error) => resolve({ out: 'error', code: error?.code, msg: String(error?.message ?? '') }),
          { enableHighAccuracy: true, timeout: DIAG.browserMs, maximumAge: 0 },
        );
      })), (answer) => answer);
      // ponytail: an experiment (1.1.9), the last step. A launch whose page was never in front: is a
      // stream started out of sight given readings? It runs for 30 s (app-sight.js; its readings go to
      // position.js) and ends itself, so it is not raced. Upgrade path: if the rows show `heard` above
      // 0, make it the Location rule (a stream at every launch); if not, delete this step.
      const tried = typeof trial === 'function' && on() && mayLocate() ? trial(DIAG.trialMs) : null;
      if (tried) await step('probe.stream', { timeoutMs: DIAG.trialMs }, () => tried, (answer) => (answer?.replaced === true ? { out: 'replaced' } : { out: 'ran', started: answer?.started ?? null, heard: answer?.heard, kept: answer?.kept }), false);
      note('probe.end', { ms: now() - from });
    } finally { probing = false; }
    return true;
  }

  return {
    /** Write one event down; nothing while Diagnostics is off. `data` passes through `clean`. */
    note,
    /**
     * One reading for position.js through the bridge. Off: the call of the bridge and nothing
     * else. On: the call is noted (what was asked, how long it took, what came and its shape), and
     * the first one of a launch that gives nothing starts the probe. It answers what the bridge answers.
     * The host is asked at once, as with Diagnostics off: never behind a step of the probe
     * (`probing` says one was asking when this began, `vis` whether the page was in front).
     */
    locate(timeoutMs) {
      if (typeof bridge.locate !== 'function') return null;
      if (!on()) return bridge.locate(timeoutMs);
      const from = now();
      const during = stepping;
      asks += 1;
      askedAt = from;
      const run = (async () => {
        let error = null;
        let answer = null;
        try { answer = await bridge.locate(timeoutMs, (thrown) => { error = thrown; }); } finally { asks -= 1; }
        const none = answer === null || answer === undefined;
        const vis = globalThis.document?.visibilityState;
        note('locate', { ask: 'high', timeoutMs, ms: now() - from, probing: during, vis: vis === 'visible' || vis === 'hidden' ? vis : null, ...(error ? { out: 'threw', error } : outOf(answer)) });
        if (error || none) probe(error ? 'threw' : 'null');
        return answer;
      })();
      flying = run.then(() => null, () => null);
      return run;
    },
    /** The probe, asked for by a tap on the Location page of the Display test. */
    probe: () => probe('tap'),
    /** The tick of the plugin: one POST when there is something to send, 20 s after the last one at the earliest. */
    tick: pump,
    /** The glasses page closed: what waits is sent now (the POST outlives the page), the rest on the ticks that follow. */
    closing() { if (!fails) { hurry = true; lastPostAt = -Infinity; } return pump(); },
    /** The launch signal of the Even app: from where the plugin was opened (the app menu, the glasses menu). */
    launched(source) { facts = { ...facts, src: String(source ?? '') }; note('launch', { src: facts.src }); },
    /**
     * A setting changed, or the plugin started. Off: what was noted is dropped. Switched on: the
     * first event, and the model of the glasses is asked for once (never a serial number).
     * @param {string} [which]  the setting that changed, '' for none
     */
    switched(which = '') {
      const is = on();
      const { settings, link } = state();
      if (!is) { events = []; hurry = false; }
      if (is && was && which) note('setting', { which, value: String(settings[which]) });
      if (is && !was) {
        note('diag.on', { location: settings.location === true, directions: settings.directions === true, linked: Boolean(link) });
        if (typeof bridge.device === 'function' && !('device' in facts)) {
          facts = { ...facts, device: null };
          Promise.resolve().then(() => bridge.device()).then((model) => { facts = { ...facts, device: model === null || model === undefined ? null : /^[\w .-]{1,16}$/.test(String(model)) ? String(model) : '?' }; }, () => null);
        }
      }
      was = is;
    },
    /** How many events wait to be sent (for tests). */
    waiting: () => events.length,
  };
}
