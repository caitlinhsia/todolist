import test from 'node:test';
import assert from 'node:assert';
import { GET as start } from '../api/auth/start.mjs';
import { GET as callback } from '../api/auth/callback.mjs';
import { POST as token, GET as setUp } from '../api/auth/token.mjs';
import { POST as leave } from '../api/auth/leave.mjs';
import { SERVICES, scopesFor, seal, unseal } from '../api/auth/_google.mjs';

const site = 'https://app.test';
const req = (path, { method = 'GET', cookies = {}, origin = site, body } = {}) => new Request(site + path, { method, body: body && JSON.stringify(body), headers: { cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; '), ...(method === 'POST' && { origin }) } });
const jar = (r, had = {}) => { const c = { ...had }; for (const s of r.headers.getSetCookie()) { const [, k, v, age] = /^([^=]+)=([^;]*).*Max-Age=(\d+)/.exec(s); if (+age) c[k] = v; else delete c[k]; } return c; };
const jwt = o => `x.${Buffer.from(JSON.stringify(o)).toString('base64url')}.y`;
let calls = [], answer;
globalThis.fetch = async (url, o) => { const b = Object.fromEntries(o.body); calls.push({ url, ...b }); const [status, body] = answer(b); return Response.json(body, { status }); };
const grant = scope => () => [200, { refresh_token: 'long-lived', id_token: jwt({ sub: '7', email: 'a@b.c', given_name: 'Zoë', name: 'Zoë Q' }), scope }];
async function signIn(add, scope = scopesFor(add), had = {}) {
  const r = start(req(`/api/auth/start?add=${add.join(',')}`, { cookies: had })), to = new URL(r.headers.get('location')), cookies = jar(r, had);
  answer = grant(scope);
  const back = await callback(req(`/api/auth/callback?code=c&state=${to.searchParams.get('state')}`, { cookies }));
  return { to, cookies: jar(back, cookies), where: back.headers.get('location'), raw: back.headers.getSetCookie().join() };
}

test('says so when it has not been set up', async () => {
  delete process.env.GOOGLE_CLIENT_ID;
  assert.equal(start(req('/api/auth/start')).headers.get('location'), '/?google=setup');
  assert.deepEqual(await setUp().json(), { ready: false });
  assert.equal((await token(req('/api/auth/token', { method: 'POST' }))).status, 503);
});
test('tells the page whether Google is set up', async () => {
  const { GET } = await import('../api/auth/token.mjs');
  assert.deepEqual(await GET().json(), { ready: false });
});
test('with Google connected', async t => {
  Object.assign(process.env, { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'shh', GOOGLE_GMAIL: 'on' });
  await t.test('plain sign-in asks only for a name and address', async () => {
    const { to, cookies, where, raw } = await signIn([]);
    assert.equal(to.searchParams.get('scope'), 'openid email profile');
    assert.equal(to.searchParams.get('redirect_uri'), 'https://app.test/api/auth/callback');
    assert.equal(where, '/?google=ok');
    assert.ok(!raw.includes('long-lived') && raw.includes('HttpOnly; Secure; SameSite=Lax'));
    assert.deepEqual(unseal(cookies['__Host-jt-session']).user, { id: '7', email: 'a@b.c', name: 'Zoë' });
    assert.ok(!cookies['__Host-jt-flow']);
  });
  await t.test('everything it can ask for is read-only, apart from its own folder', () => {
    for (const s of Object.values(SERVICES).flat()) assert.match(s, /\.readonly$|gmail\.metadata$|drive\.appdata$/);
  });
  await t.test('connecting one more keeps the others', async () => {
    const a = await signIn(['calendar']), b = await signIn(['gmail'], scopesFor(['calendar', 'gmail']), a.cookies);
    assert.equal(b.to.searchParams.get('login_hint'), 'a@b.c');
    assert.deepEqual(unseal(b.cookies['__Host-jt-session']).services, ['calendar', 'gmail']);
  });
  await t.test('Gmail stays off unless it is switched on, even for someone who had it', async () => {
    const { cookies } = await signIn(['calendar', 'gmail']);
    delete process.env.GOOGLE_GMAIL;
    try {
      assert.ok(!(await signIn(['calendar', 'gmail'])).to.searchParams.get('scope').includes('gmail'));
      answer = () => [200, { access_token: 'short', expires_in: 3599 }];
      const r = await token(req('/api/auth/token', { method: 'POST', cookies }));
      assert.deepEqual((await r.json()).services, ['calendar']);
      assert.ok(!calls.at(-1).scope.includes('gmail'));
    } finally { process.env.GOOGLE_GMAIL = 'on'; }
  });
  await t.test('an unticked box is not treated as connected', async () => {
    const { where, cookies } = await signIn(['calendar', 'gmail'], scopesFor(['calendar']));
    assert.equal(where, '/?google=partly');
    assert.deepEqual(unseal(cookies['__Host-jt-session']).services, ['calendar']);
  });
  await t.test('a forged or cancelled return signs nobody in', async () => {
    const r = start(req('/api/auth/start')), state = new URL(r.headers.get('location')).searchParams.get('state'), cookies = jar(r);
    for (const [q, c, want] of [[`code=c&state=wrong`, cookies, 'error'], [`code=c&state=${state}`, {}, 'error'], [`error=access_denied&state=${state}`, cookies, 'cancelled'], [`error=admin_policy_enforced&state=${state}`, cookies, 'blocked']]) {
      const b = await callback(req(`/api/auth/callback?${q}`, { cookies: c }));
      assert.equal(b.headers.get('location'), `/?google=${want}`);
      assert.ok(!jar(b)['__Host-jt-session']);
    }
  });
  await t.test('hands out short keys, only to this site and only for what is on', async () => {
    const { cookies } = await signIn(['calendar', 'gmail']);
    answer = () => [200, { access_token: 'short', expires_in: 3599 }];
    const ask = o => token(req('/api/auth/token', { method: 'POST', cookies, ...o }));
    const text = await (await ask()).text();
    assert.ok(text.includes('"token":"short"') && !text.includes('long-lived'));
    assert.equal((await ask({ origin: 'https://evil.test' })).status, 403);
    assert.equal((await ask({ cookies: {} })).status, 401);
    assert.equal((await ask({ cookies: { '__Host-jt-session': seal({ a: 1 }).slice(0, -3) + 'AAA' } })).status, 401);
    const off = await leave(req('/api/auth/leave', { method: 'POST', cookies, body: { service: 'gmail' } }));
    assert.deepEqual(await off.json(), { services: ['calendar'] });
    await ask({ cookies: jar(off, cookies) });
    assert.equal(calls.at(-1).scope, scopesFor(['calendar']));
  });
  await t.test('an ended sign-in is cleared, a Google hiccup is not', async () => {
    const { cookies } = await signIn([]), ask = () => token(req('/api/auth/token', { method: 'POST', cookies }));
    answer = () => [400, { error: 'invalid_grant' }];
    let r = await ask(); assert.equal(r.status, 401); assert.ok(!jar(r, cookies)['__Host-jt-session']);
    answer = () => [500, {}];
    r = await ask(); assert.equal(r.status, 502); assert.ok(jar(r, cookies)['__Host-jt-session']);
  });
  await t.test('signing out here leaves other devices alone; everywhere removes access', async () => {
    const { cookies } = await signIn([]); calls = []; answer = () => [200, {}];
    const out = body => leave(req('/api/auth/leave', { method: 'POST', cookies, body }));
    assert.ok(!jar(await out({}), cookies)['__Host-jt-session']); assert.equal(calls.length, 0);
    await out({ everywhere: true }); assert.equal(calls[0].token, 'long-lived');
  });
});
