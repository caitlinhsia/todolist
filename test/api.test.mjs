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
const { GET } = await import('../api/key.mjs'), { POST, DELETE } = await import('../api/remind.mjs'), { POST: send } = await import('../api/send.mjs'), { vapid } = await import('../api/_push.mjs');

const ec = createECDH('prime256v1'); ec.generateKeys();
const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: ec.getPublicKey('base64url'), auth: randomBytes(16).toString('base64url') } };
const req = (method, body, headers) => new Request('https://app.test/api/remind', { method, body: typeof body === 'string' ? body : JSON.stringify(body), headers });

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
    const at = Date.now() + 36e5, r = await POST(req('POST', { key: 'i-abc', at, sub }));
    assert.deepEqual(await r.json(), { id: 'm:msg_12345678' });
    const c = calls.at(-1);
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
  await t.test('accepts follow-ups and the halfway check', async () => {
    for (const key of ['f1-abc', 'f2-abc', 'mid']) assert.equal((await POST(req('POST', { key, at: Date.now() + 1e5, sub }))).status, 200);
    assert.equal((await POST(req('POST', { key: 'f3-abc', at: Date.now() + 1e5, sub }))).status, 400);
  });
  await t.test('far away: a schedule that knows it is once only', async () => {
    const at = Date.now() + 30 * 864e5, r = await POST(req('POST', { key: 'i-abc', at, sub }));
    assert.match((await r.json()).id, /^s:jt-/);
    assert.equal(JSON.parse(calls.at(-1).body).once, at);
  });
  await t.test('daily: in the person’s own time zone', async () => {
    await POST(req('POST', { key: 'daily', time: '08:05', tz: 'America/Los_Angeles', sub }));
    assert.equal(calls.at(-1).headers['upstash-cron'], 'CRON_TZ=America/Los_Angeles 5 8 * * *');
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
});
