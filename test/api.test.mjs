import test from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import { createHash, createHmac, createECDH, randomBytes } from 'node:crypto';
import { generateRequestDetails } from 'web-push';

const calls = [];
const fake = http.createServer((q, r) => { let b = ''; q.on('data', d => b += d).on('end', () => {
  calls.push({ method: q.method, url: decodeURIComponent(q.url), headers: q.headers, body: b });
  r.setHeader('content-type', 'application/json');
  r.end(JSON.stringify({ messageId: 'msg_12345678', scheduleId: q.headers['upstash-schedule-id'], cancelled: 1 }));
}); });
await new Promise(r => fake.listen(0, r));
test.after(() => fake.close());
const { GET } = await import('../api/key.mjs'), { POST, DELETE } = await import('../api/remind.mjs'), { POST: send } = await import('../api/send.mjs'), { nextTime, vapid } = await import('../api/_push.mjs');

const ec = createECDH('prime256v1'); ec.generateKeys();
const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: ec.getPublicKey('base64url'), auth: randomBytes(16).toString('base64url') } };
const req = (method, body, headers) => new Request('https://app.test/api/remind', { method, body: typeof body === 'string' ? body : JSON.stringify(body), headers });

test('repeating reminders keep to the hours chosen, in the right time zone', () => {
  const p = { every: 60, from: '09:00', to: '21:00', tz: 'America/New_York' }, at = (p, t) => new Date(nextTime(p, Date.parse(t))).toISOString();
  assert.equal(at(p, '2026-06-01T14:20:00Z'), '2026-06-01T15:20:00.000Z');
  assert.equal(at(p, '2026-06-02T00:30:00Z'), '2026-06-02T13:00:00.000Z', 'after 9pm waits for 9am');
  assert.equal(at(p, '2026-06-01T07:10:00Z'), '2026-06-01T13:00:00.000Z', 'before 9am waits too');
  const night = { ...p, from: '20:00', to: '02:00' };
  assert.equal(at(night, '2026-06-02T04:30:00Z'), '2026-06-02T05:30:00.000Z');
  assert.equal(at(night, '2026-06-02T05:30:00Z'), '2026-06-03T00:00:00.000Z');
  const daily = { time: '08:05', tz: 'America/New_York' };
  assert.equal(at(daily, '2026-06-01T12:05:00Z'), '2026-06-02T12:05:00.000Z', 'on the dot means tomorrow');
  assert.equal(at(daily, '2026-03-07T13:05:00Z'), '2026-03-08T12:05:00.000Z', 'clocks go forward');
  assert.equal(at(daily, '2026-10-31T12:05:00Z'), '2026-11-01T13:05:00.000Z', 'clocks go back');
  assert.equal(at({ ...p, tz: 'America/New_York' }, '2026-03-08T01:30:00Z'), '2026-03-08T02:30:00.000Z'.replace('02:30', '13:00'), 'the first of the day too, on the day they go forward');
});
test('says so when it has not been set up', async () => {
  assert.equal(GET().status, 503);
  assert.equal((await POST(req('POST', {}))).status, 503);
});
test('with QStash connected', async t => {
  Object.assign(process.env, { QSTASH_URL: `http://localhost:${fake.address().port}`, QSTASH_TOKEN: 'secret-token', QSTASH_CURRENT_SIGNING_KEY: 'sig_a', QSTASH_NEXT_SIGNING_KEY: 'sig_b' });
  await t.test('the derived key signs a valid push', async () => {
    const { key } = await GET().json();
    assert.equal(Buffer.from(key, 'base64url').length, 65);
    const d = await generateRequestDetails(sub, '{}', { vapidDetails: { subject: 'https://app.test/', ...vapid() } });
    assert.ok(d.headers.Authorization.includes(key));
  });
  await t.test('soon: one delayed message', async () => {
    const at = Date.now() + 36e5, id = 'a1b2c3d4-0000-4000-8000-000000000000', r = await POST(req('POST', { key: 'i-abc', at, id, sub }));
    assert.deepEqual(await r.json(), { id: `c:jt-${id}` }, 'under the name the device picked, so it can cancel it even if this answer is lost');
    const c = calls.at(-1);
    assert.equal(c.headers['upstash-label'], `jt-${id}`);
    assert.equal(c.headers['upstash-deduplication-id'], `jt-${id}-${at}`);
    assert.equal(JSON.parse(c.body).at, at);
    assert.match((await (await POST(req('POST', { key: 'i-abc', at, id: '../x', sub }))).json()).id, /^c:jt-[\w-]{36}$/);
    assert.ok(c.url.endsWith('/https://app.test/api/send'), c.url);
    assert.equal(+c.headers['upstash-not-before'], Math.ceil(at / 1000));
  });
  await t.test('always uses https for its own address', async () => {
    const { site } = await import('../api/_push.mjs');
    assert.equal(site(new Request('http://app.test/api/send')).href, 'https://app.test/');
    const r = req('POST', { key: 'test', at: Date.now() + 1e4, sub });
    await POST(new Request(r.url.replace('https:', 'http:'), { method: 'POST', body: await r.text() }));
    assert.ok(calls.at(-1).url.endsWith('/https://app.test/api/send'), calls.at(-1).url);
  });
  await t.test('the direct test skips the scheduler and says what happened', async () => {
    const before = calls.length, r = await POST(req('POST', { key: 'testnow', sub }));
    assert.equal(r.status, 200);
    const b = await r.json();
    assert.ok('sent' in b || 'failed' in b);
    assert.equal(calls.length, before);
  });
  await t.test('accepts every kind the app asks for: breaks, follow-ups, repeats and the halfway check', async () => {
    for (const key of ['f1-abc', 'f2-abc', 'mid', 'rest', 'n0-abc', 'n15-abc']) assert.equal((await POST(req('POST', { key, at: Date.now() + 1e5, sub }))).status, 200);
    assert.equal((await POST(req('POST', { key: 'f3-abc', at: Date.now() + 1e5, sub }))).status, 400);
  });
  await t.test('far away: passed along every few days until its time, then sent', async () => {
    const until = Date.now() + 13 * 864e5, r = await POST(req('POST', { key: 'i-abc', at: until, sub }));
    let m = JSON.parse(calls.at(-1).body);
    assert.equal((await r.json()).id, 'c:' + m.chain);
    assert.ok(!calls.at(-1).url.includes('schedules'));
    const signed = m => { const body = JSON.stringify(m), b = o => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000);
      const head = `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ iss: 'Upstash', sub: 'https://app.test/api/send', exp: now + 300, nbf: now - 5, iat: now, body: createHash('sha256').update(body).digest('base64url') })}`;
      return req('POST', body, { 'upstash-signature': `${head}.${createHmac('sha256', 'sig_a').update(head).digest('base64url')}` }); };
    const times = [m.at];
    while (m.at < until) {
      const n = calls.length;
      assert.deepEqual(await (await send(signed(m))).json(), { waiting: true });
      assert.equal(calls.length, n + 1);
      m = JSON.parse(calls.at(-1).body); times.push(m.at);
      assert.ok(times.length < 5);
    }
    assert.equal(times.length, 3);
    assert.equal(m.at, until);
    const n = calls.length, last = await (await send(signed(m))).json();
    assert.ok(!last.waiting, 'the last one goes to the device');
    assert.equal(calls.slice(n).filter(c => c.method === 'POST').length, 0, 'and books nothing more');
  });
  await t.test('repeating: books the first of a chain, not a schedule', async () => {
    const r = await POST(req('POST', { key: 'daily', time: '08:05', tz: 'America/Los_Angeles', sub })), c = calls.at(-1);
    const { id } = await r.json(), m = JSON.parse(c.body);
    assert.match(id, /^c:jt-/);
    assert.equal(id, 'c:' + m.chain);
    assert.equal(c.headers['upstash-label'], m.chain);
    assert.equal(+c.headers['upstash-not-before'], Math.ceil(m.at / 1000));
    assert.equal(new Date(m.at).toLocaleTimeString('en-GB', { timeZone: 'America/Los_Angeles' }), '08:05:00');
    assert.ok(m.at > Date.now() && m.at < Date.now() + 26 * 36e5);
    assert.equal((await DELETE(req('DELETE', { id }))).status, 200);
    assert.ok(calls.at(-1).url.includes('label=' + m.chain), calls.at(-1).url);
  });
  await t.test('work reminders wait for a running timer, and refuse odd plans', async () => {
    const plan = { key: 'work', every: 60, from: '00:00', to: '23:59', tz: 'UTC', sub }, after = Date.now() + 25 * 6e4;
    await POST(req('POST', { ...plan, after }));
    assert.equal(JSON.parse(calls.at(-1).body).at, after + 36e5);
    for (const odd of [{ every: 1 }, { from: '9' }, { tz: 'X * *' }]) assert.equal((await POST(req('POST', { ...plan, ...odd }))).status, 400);
  });
  await t.test('other sites are refused, and so is far too much from one place', async () => {
    const body = { key: 'i-a', at: Date.now() + 1e5, sub }, from = (origin, ip) => ({ ...(origin && { origin }), ...(ip && { 'x-real-ip': ip }) }), n = calls.length;
    assert.equal((await POST(req('POST', body, from('https://evil.test')))).status, 403);
    assert.equal((await DELETE(req('DELETE', { id: 'c:jt-12345678' }, from('null')))).status, 403);
    assert.equal(calls.length, n);
    assert.equal((await POST(req('POST', body, from('https://app.test')))).status, 200);
    let last; for (let k = 0; k < 601; k++) last = (await POST(req('POST', {}, from('', '1.2.3.4')))).status;
    assert.equal(last, 429); assert.equal((await POST(req('POST', body, from('', '5.6.7.8')))).status, 200);
  });
  await t.test('a repeating one ends by itself months after the app was last opened', async () => {
    const at = Math.floor(Date.now() / 6e4) * 6e4, m = { sub, key: 'work', chain: 'jt-87654321', plan: { every: 30, from: '00:00', to: '23:59', tz: 'UTC' }, at };
    const b = o => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000);
    const go = async m => { const body = JSON.stringify(m), n = calls.length, head = `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ iss: 'Upstash', sub: 'https://app.test/api/send', exp: now + 300, nbf: now - 5, iat: now, body: createHash('sha256').update(body).digest('base64url') })}`;
      await send(req('POST', body, { 'upstash-signature': `${head}.${createHmac('sha256', 'sig_a').update(head).digest('base64url')}` })); return calls.slice(n).filter(c => c.method === 'POST').map(c => JSON.parse(c.body)); };
    const [next] = await go({ ...m, born: at - 5 * 864e5 }); assert.equal(next.born, at - 5 * 864e5);
    assert.deepEqual(await go({ ...m, born: at - 91 * 864e5 }), []);
  });
  await t.test('cancel', async () => {
    assert.equal((await DELETE(req('DELETE', { id: 'm:msg_12345678' }))).status, 200);
    assert.equal(calls.at(-1).method, 'DELETE');
    assert.equal((await DELETE(req('DELETE', { id: 'm:../../x' }))).status, 400);
  });
  await t.test('refuses other addresses and odd input', async () => {
    const at = Date.now() + 1e5;
    for (const endpoint of ['https://evil.test/x', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.test/x'])
      assert.equal((await POST(req('POST', { key: 'i-a', at, sub: { ...sub, endpoint } }))).status, 400);
    assert.equal((await POST(req('POST', { key: 'daily', time: '08:05', tz: 'X * *', sub }))).status, 400);
    assert.equal((await POST(req('POST', 'nope'))).status, 400);
  });
  await t.test('send only accepts QStash', async () => {
    const body = JSON.stringify({ sub: { ...sub, endpoint: 'https://evil.test' }, key: 'i-a' });
    assert.equal((await send(req('POST', body))).status, 401);
    const b = o => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000);
    const head = `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ iss: 'Upstash', sub: 'https://app.test/api/send', exp: now + 300, nbf: now - 5, iat: now, body: createHash('sha256').update(body).digest('base64url') })}`;
    const sig = k => `${head}.${createHmac('sha256', k).update(head).digest('base64url')}`;
    assert.equal((await send(req('POST', body, { 'upstash-signature': sig('wrong') }))).status, 401);
    assert.deepEqual(await (await send(req('POST', body, { 'upstash-signature': sig('sig_a') }))).json(), { skipped: true });
  });
  await t.test('each one books the next, once, even if the push fails', async () => {
    const at = Math.floor(Date.now() / 6e4) * 6e4, m = { sub, key: 'work', chain: 'jt-12345678', plan: { every: 30, from: '00:00', to: '23:59', tz: 'UTC' }, at }, body = JSON.stringify(m);
    const b = o => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000);
    const head = `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ iss: 'Upstash', sub: 'https://app.test/api/send', exp: now + 300, nbf: now - 5, iat: now, body: createHash('sha256').update(body).digest('base64url') })}`;
    const from = calls.length, r = await send(req('POST', body, { 'upstash-signature': `${head}.${createHmac('sha256', 'sig_a').update(head).digest('base64url')}` }));
    assert.equal(r.status, 200);
    const booked = calls.slice(from).filter(c => c.method === 'POST');
    assert.equal(booked.length, 1);
    assert.equal(JSON.parse(booked[0].body).at, at + 30 * 6e4);
    assert.equal(booked[0].headers['upstash-deduplication-id'], `jt-12345678-${at + 30 * 6e4}`);
  });
});
