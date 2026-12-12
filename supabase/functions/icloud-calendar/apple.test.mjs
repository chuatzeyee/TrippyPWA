import { describe, it, expect } from 'vitest';
import { putRequest } from '../_shared/caldav.mjs';
import { appleSender, createCalendar, discover, removeCalendar } from './apple.mjs';
import { APPLE_ID, AUTH, CAL, HOME, NEW_CAL, NEW_ID, PASSWORD, PRINCIPAL, ROOT, fakeApple, fakeClock, homeXml, onNth, principalXml, reply } from './run.test-kit.mjs';

function setup(rules = []) {
  const apple = fakeApple(rules);
  const time = fakeClock();
  const lines = [];
  const send = appleSender({ fetch: apple.fetch, sleep: time.sleep, now: time.now, log: (...parts) => { lines.push(parts.join(' ')); } });
  return { apple, send, lines, clock: time.clock };
}

describe('appleSender', () => {
  it('sends with redirects off and pauses 350 ms between requests, not before the first', async () => {
    const { apple, send, clock } = setup();
    const req = putRequest({ auth: AUTH, calendarUrl: CAL, uid: 'a', ics: 'x' });
    expect((await send(req, 'put')).status).toBe(201);
    expect(clock.sleeps).toEqual([]);
    await send(req, 'put');
    await send(req, 'put');
    expect(clock.sleeps).toEqual([350, 350]);
    expect(apple.requests[0]).toMatchObject({ method: 'PUT', redirect: 'manual', url: `${CAL}a.ics` });
  });

  it('refuses to send anything to a host that is not Apple, whoever built the request', async () => {
    const { apple, send } = setup();
    const forged = { method: 'PUT', url: 'https://evil.example/a.ics', headers: { Authorization: AUTH }, body: 'x' };
    await expect(send(forged, 'put')).rejects.toThrow('caldav_host');
    await expect(send({ ...forged, url: 'http://caldav.icloud.com/a.ics' }, 'put')).rejects.toThrow('caldav_host');
    expect(apple.requests).toEqual([]);
  });

  it('names what stops a run', async () => {
    const req = putRequest({ auth: AUTH, calendarUrl: CAL, uid: 'a', ics: 'x' });
    const stopFor = async (answer) => (await setup([onNth('PUT', 1, answer)]).send(req, 'put')).stop;
    expect(await stopFor(reply(201))).toBeNull();
    expect(await stopFor(reply(404))).toBeNull();
    expect(await stopFor(reply(401))).toEqual({ kind: 'auth' });
    expect(await stopFor(reply(503, { 'Retry-After': '90' }))).toEqual({ kind: 'wait', retryAfter: 90 });
    expect(await stopFor(reply(429))).toEqual({ kind: 'wait', retryAfter: 1800 });
    expect(await stopFor(reply(301, { Location: 'https://p07-caldav.icloud.com/x' }))).toEqual({ kind: 'moved', url: 'https://p07-caldav.icloud.com/x' });
    expect(await stopFor(reply(302, { Location: '/elsewhere' }))).toEqual({ kind: 'moved', url: 'https://p42-caldav.icloud.com/elsewhere' });
    expect(await stopFor(reply(302, { Location: 'https://evil.example/' }))).toEqual({ kind: 'error', code: 'redirect_host' });
    expect(await stopFor(reply(307))).toEqual({ kind: 'error', code: 'redirect_host' });
    expect(await stopFor(new Error('down'))).toEqual({ kind: 'error', code: 'network' });
  });

  it('logs the request name and the status only when it is not a success', async () => {
    const { send, lines } = setup([onNth('PUT', 2, reply(507, {}, 'body text'))]);
    const req = putRequest({ auth: AUTH, calendarUrl: CAL, uid: 'a', ics: 'x' });
    await send(req, 'put');
    await send(req, 'put');
    expect(lines).toEqual(['put 507']);
  });
});

describe('discover', () => {
  it('asks the root for the principal, then the principal for the calendar home', async () => {
    const { apple, send } = setup();
    expect(await discover(send, AUTH)).toEqual({ kind: 'ok', homeUrl: HOME });
    expect(apple.requests.map((r) => `${r.method} ${r.url}`)).toEqual([`PROPFIND ${ROOT}`, `PROPFIND ${PRINCIPAL}`]);
    for (const req of apple.requests) expect(req.headers).toMatchObject({ Authorization: AUTH, Depth: '0' });
  });

  it('reports a 401 as refused, at either step', async () => {
    expect(await discover(setup([onNth('PROPFIND', 1, reply(401, {}, '<html>Unauthorized</html>'))]).send, AUTH)).toEqual({ kind: 'auth' });
    const second = setup([onNth('PROPFIND', 2, reply(401))]);
    expect(await discover(second.send, AUTH)).toEqual({ kind: 'auth' });
    expect(second.apple.requests).toHaveLength(2);
  });

  it('reports busy with the time to wait', async () => {
    expect(await discover(setup([onNth('PROPFIND', 1, reply(503, { 'Retry-After': '300' }))]).send, AUTH)).toEqual({ kind: 'wait', retryAfter: 300 });
  });

  it('follows a move to another Apple host, and no other', async () => {
    const moved = setup([onNth('PROPFIND', 1, reply(301, { Location: 'https://p42-caldav.icloud.com/' }))]);
    expect(await discover(moved.send, AUTH)).toEqual({ kind: 'ok', homeUrl: HOME });
    expect(moved.apple.requests.map((r) => r.url)).toEqual([ROOT, 'https://p42-caldav.icloud.com/', 'https://p42-caldav.icloud.com/1234567/principal/']);
    const hostile = setup([onNth('PROPFIND', 1, reply(301, { Location: 'https://evil.example/' }))]);
    expect(await discover(hostile.send, AUTH)).toEqual({ kind: 'error', code: 'redirect_host' });
    expect(hostile.apple.requests).toHaveLength(1);
    const loop = setup([(req) => (req.method === 'PROPFIND' ? reply(302, { Location: 'https://p42-caldav.icloud.com/' }) : undefined)]);
    expect(await discover(loop.send, AUTH)).toEqual({ kind: 'error', code: 'redirect' });
    expect(loop.apple.requests.length).toBeLessThanOrEqual(4);
  });

  it('refuses a principal or a home on a host that is not Apple, and sends nothing there', async () => {
    const principal = setup([onNth('PROPFIND', 1, reply(207, {}, principalXml('https://evil.example/1/principal/')))]);
    expect(await discover(principal.send, AUTH)).toEqual({ kind: 'error', code: 'no_principal' });
    expect(principal.apple.requests).toHaveLength(1);
    const home = setup([onNth('PROPFIND', 2, reply(207, {}, homeXml('https://evil.example/1/calendars/')))]);
    expect(await discover(home.send, AUTH)).toEqual({ kind: 'error', code: 'no_home' });
    expect(home.apple.requests.some((r) => r.url.includes('evil'))).toBe(false);
  });

  it('reports any other answer by its status, and an oversized answer as unreadable', async () => {
    expect(await discover(setup([onNth('PROPFIND', 1, reply(500))]).send, AUTH)).toEqual({ kind: 'error', code: 'principal_500' });
    expect(await discover(setup([onNth('PROPFIND', 2, reply(403))]).send, AUTH)).toEqual({ kind: 'error', code: 'home_403' });
    const big = setup([onNth('PROPFIND', 1, reply(207, {}, `${principalXml()}${' '.repeat(300_000)}`))]);
    expect(await discover(big.send, AUTH)).toEqual({ kind: 'error', code: 'no_principal' });
  });

  it('says nothing that holds the password, the header, the Apple ID or an answer', async () => {
    const { send, lines } = setup([onNth('PROPFIND', 1, reply(401, {}, `refused ${APPLE_ID} ${PASSWORD}`))]);
    const result = await discover(send, AUTH);
    const said = JSON.stringify({ lines, result });
    for (const secret of [PASSWORD, AUTH, AUTH.slice(6), APPLE_ID, 'refused']) expect(said).not.toContain(secret);
    expect(lines).toEqual(['principal 401']);
  });
});

describe('createCalendar', () => {
  it('makes the calendar under the home and gives its address', async () => {
    const { apple, send } = setup();
    expect(await createCalendar(send, { auth: AUTH, homeUrl: HOME, id: NEW_ID })).toEqual({ kind: 'ok', calendarUrl: NEW_CAL });
    expect(apple.requests[0]).toMatchObject({ method: 'MKCALENDAR', url: NEW_CAL });
  });

  it('reports refusal, a missing home and other answers', async () => {
    const outcome = (answer) => createCalendar(setup([onNth('MKCALENDAR', 1, answer)]).send, { auth: AUTH, homeUrl: HOME, id: NEW_ID });
    expect(await outcome(reply(401))).toEqual({ kind: 'auth' });
    expect(await outcome(reply(404))).toEqual({ kind: 'missing' });
    expect(await outcome(reply(403))).toEqual({ kind: 'error', code: 'mkcalendar_403' });
    expect(await outcome(reply(503))).toEqual({ kind: 'wait', retryAfter: 1800 });
  });
});

describe('removeCalendar', () => {
  it('is done on 204 and on 404, and not on anything else', async () => {
    const outcome = (answer) => removeCalendar(setup([onNth('DELETE', 1, answer)]).send, { auth: AUTH, calendarUrl: CAL });
    expect(await outcome(reply(204))).toBe(true);
    expect(await outcome(reply(404))).toBe(true);
    expect(await outcome(reply(401))).toBe(false);
    expect(await outcome(reply(500))).toBe(false);
    expect(await outcome(new Error('down'))).toBe(false);
  });

  it('does not ask a host that is not Apple, and does not throw', async () => {
    const { apple, send } = setup();
    expect(await removeCalendar(send, { auth: AUTH, calendarUrl: 'https://evil.example/cal/' })).toBe(false);
    expect(await removeCalendar(send, { auth: AUTH, calendarUrl: null })).toBe(false);
    expect(apple.requests).toEqual([]);
  });

  it('refuses to delete the calendar home or the root', async () => {
    const { apple, send } = setup();
    expect(await removeCalendar(send, { auth: AUTH, calendarUrl: HOME, homeUrl: HOME })).toBe(false);
    expect(await removeCalendar(send, { auth: AUTH, calendarUrl: ROOT, homeUrl: HOME })).toBe(false);
    expect(await removeCalendar(send, { auth: AUTH, calendarUrl: 'https://p42-caldav.icloud.com/1234567/calendars/home/', homeUrl: HOME })).toBe(false);
    expect(apple.requests).toEqual([]);
  });
});
