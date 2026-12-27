const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const code = fs.readFileSync(path.join(__dirname, '..', 'remind.js'), 'utf8');
// remind.js on a pretend device with a pretend scheduler. `net` decides what happens to a request: 'ok', 'down' (never sent), 'lost' (done, but the answer never arrives).
function device() {
  const kept = {}, cache = {}, d = { booked: new Map(), calls: [], net: () => 'ok', key: 'AAAA', n: 0, sub: null, kept, cache, told: [] };
  const make = () => ({ endpoint: 'https://push.test/' + ++d.n, unsubscribe: async () => { d.sub = null; } });
  const fetch = async (u, o = {}) => {
    const m = o.method || 'GET', b = o.body && JSON.parse(o.body), how = d.net(m, b);
    if (how === 'down') throw Error('down');
    if (how === 'broken') return new Response('{}', { status: 502 });
    if (u === 'api/key') return Response.json({ key: d.key });
    d.calls.push(m + (b.key ? ' ' + b.key : ''));
    const id = m === 'POST' ? `c:jt-${b.id}` : b.id;
    if (m === 'POST') d.booked.set(id, { key: b.key, at: b.at, to: b.sub.endpoint }); else d.booked.delete(id);
    if (how === 'lost') throw Error('lost');
    return Response.json({ id });
  };
  const reg = { active: { postMessage: m => d.told.push(m) }, pushManager: { getSubscription: async () => d.sub, subscribe: async () => d.sub = make() } };
  d.nav = { userAgent: 'x', platform: 'x', serviceWorker: { ready: Promise.resolve(reg) } };
  d.now = Date.now();
  class Clock extends Date { static now() { return d.now; } }
  const Notification = { permission: 'granted', requestPermission: async () => 'granted' };
  const page = () => { const g = { navigator: d.nav, Notification, PushManager: 1, fetch, Response, AbortSignal, atob, crypto, Date: Clock, setTimeout, setInterval: f => { d.tick = f; },
    localStorage: { getItem: k => kept[k] ?? null, setItem: (k, v) => { if (d.full) throw Error('full'); kept[k] = v; } }, caches: { open: async () => ({ put: async (k, r) => { cache[k] = await r.json(); }, match: async k => { const v = cache[k.url?.split('/').pop() ?? k]; return v && Response.json(v); }, delete: async k => delete cache[k.url?.split('/').pop() ?? k], keys: async () => Object.keys(cache).map(k => ({ url: 'https://app.test/' + k })) }) } };
  g.window = g; vm.runInNewContext(code, g); return g.Remind; };
  d.page = page; d.left = () => [...d.booked.values()].map(j => j.key).sort();
  return d;
}
const soon = d => [{ key: 'i-a', at: d.now + 6e5 }, { key: 'daily', time: '09:00', tz: 'UTC', sig: 'daily 09:00 UTC' }];
const ready = async () => { const d = device(), r = d.page(); await r.enable(); return [d, r]; };

test('books once, and nothing more while nothing changes', async () => {
  const [d, r] = await ready(); await r.sync(soon(d), {}); await r.sync(soon(d), {}); await d.page().sync(soon(d), {});
  assert.deepEqual(d.left(), ['daily', 'i-a']); assert.equal(d.calls.length, 2);
  assert.equal(d.cache.ids.daily, [...d.booked].find(([, j]) => j.key === 'daily')[0]);
});
test('an answer lost on the way doesn’t lead to two of the same', async () => {
  const [d, r] = await ready(); d.net = m => m === 'POST' ? 'lost' : 'ok';
  await assert.rejects(r.sync(soon(d), {})); assert.deepEqual(d.left(), ['daily', 'i-a']);
  d.net = () => 'ok'; await d.page().sync(soon(d), {});
  assert.deepEqual(d.left(), ['daily', 'i-a']);
});
test('a new time is booked even when the old one can’t be cancelled yet, and that is tried again', async () => {
  const [d, r] = await ready(); await r.sync([{ key: 'i-a', at: d.now + 6e5 }], {});
  d.net = m => m === 'DELETE' ? 'broken' : 'ok';
  await assert.rejects(r.sync([{ key: 'i-a', at: d.now + 9e5 }], {})); assert.equal(d.booked.size, 2);
  d.net = () => 'ok'; await r.sync([{ key: 'i-a', at: d.now + 9e5 }], {});
  assert.deepEqual([...d.booked.values()].map(j => j.at), [d.now + 9e5]);
});
test('a new sign-up takes every reminder with it, even if cancelling the old ones fails', async () => {
  const [d, r] = await ready(); await r.sync(soon(d), {}); d.sub = null; d.net = m => m === 'DELETE' ? 'broken' : 'ok';
  await assert.rejects(r.sync(soon(d), {})); d.net = () => 'ok'; await r.sync(soon(d), {});
  assert.deepEqual([...d.booked.values()].map(j => [j.key, j.to]).sort(), [['daily', d.sub.endpoint], ['i-a', d.sub.endpoint]]);
});
test('when the server’s key changes, the device signs up again', async () => {
  const [d, r] = await ready(); await r.sync(soon(d), {}); const was = d.sub.endpoint; d.key = 'BBBB';
  await d.page().sync(soon(d), {});
  assert.notEqual(d.sub.endpoint, was); assert.ok([...d.booked.values()].every(j => j.to === d.sub.endpoint)); assert.equal(d.booked.size, 2);
});
test('repeating ones are booked afresh every few days, single ones are left', async () => {
  const [d, r] = await ready(), jobs = [{ key: 'i-a', at: d.now + 5 * 864e5 }, soon(d)[1]]; await r.sync(jobs, {}); d.calls.length = 0;
  d.now += 4 * 864e5; await r.sync(jobs, {});
  assert.deepEqual(d.calls, ['POST daily', 'DELETE']); assert.deepEqual(d.left(), ['daily', 'i-a']);
});
test('offline: nothing is lost, and one that comes due with the app open is shown from here, once', async () => {
  const [d, r] = await ready(), jobs = [{ key: 'i-a', at: d.now + 6e4 }]; d.net = () => 'down'; d.nav.onLine = false;
  await assert.rejects(r.sync(jobs, { 'i-a': { title: 'x' } }), { why: 'offline' }); assert.ok(d.cache.words['i-a']);
  d.tick(); assert.equal(d.told.length, 0); d.now += 8e4; d.tick(); d.tick(); await null;
  assert.deepEqual(d.told.map(m => ({ ...m })), [{ show: 'i-a', at: jobs[0].at }]);
  const [e, q] = await ready(); await q.sync([{ key: 'i-a', at: e.now + 6e4 }], {}); e.now += 8e4; e.tick(); await null; assert.equal(e.told.length, 0, 'not when it was booked');
});
test('full storage doesn’t mean booking the same thing over and over', async () => {
  const [d, r] = await ready(); d.full = true;
  await r.sync(soon(d), {}); await r.sync(soon(d), {}); assert.equal(d.booked.size, 2);
});
test('offline: what couldn’t be sent is left for sw.js, and what it sent isn’t sent again', async () => {
  const [d, r] = await ready(); await r.sync(soon(d), {}); d.calls.length = 0; d.net = () => 'down'; d.nav.onLine = false;
  const jobs = [{ key: 'i-b', at: d.now + 6e5 }, { key: 'daily', time: '10:00', tz: 'UTC', sig: 'daily 10' }];
  for (let k = 0; k < 3; k++) await assert.rejects(r.sync(jobs, {}));
  const { book, cancel } = d.cache.unsent;
  assert.deepEqual([book.map(j => j.key).sort(), cancel.length], [['daily', 'i-b'], 2], 'trying again adds nothing');
  assert.ok(book.every(j => j.sub && j.id));
  d.cache.did = [...book.map(j => `c:jt-${j.id}`), ...cancel]; d.net = () => 'ok'; d.nav.onLine = true;
  await d.page().sync(jobs, {}); assert.deepEqual(d.calls, []); assert.ok(!d.cache.unsent);
});
test('a booking another device cancelled is made again only if it is still wanted', async () => {
  const [d, r] = await ready(), [a] = soon(d), b = { key: 'i-b', at: d.now + 7e5 }; await r.sync([a, b], {});
  const all = r.rings(); assert.deepEqual(Object.keys(all).sort(), ['i-a', 'i-b']); d.calls.length = 0;
  r.lost([all['i-a'].id, 'c:jt-other']); await r.sync([a, b], {}); assert.deepEqual(d.calls, ['POST i-a']);
  const now = r.rings(); d.calls.length = 0; r.lost([now['i-b'].id]); await r.sync([a], {}); assert.ok(!d.calls.includes('POST i-b') || !d.left().includes('i-b'));
});

test('what a notification button booked is taken over, not booked twice', async () => {
  const [d, r] = await ready(); await r.sync([{ key: 'f1-a', at: d.now + 6e5 }], {});
  const at = d.now + 9e5, id = 'sw-0123456789abcdef'; d.booked.set('c:jt-' + id, { key: 'i-a', at });
  d.cache['press-1-a'] = { key: 'i-a', act: 'later', on: d.now, to: at, book: [{ key: 'i-a', at, id }] };
  const got = []; await r.presses(l => got.push(...l)); await r.presses(l => got.push(...l));
  assert.deepEqual(got.map(x => x.act), ['later']);
  await r.sync([{ key: 'i-a', at }], {});
  assert.deepEqual([...d.booked.keys()], ['c:jt-' + id]);
});

test('one that speaks for several is shared under a name older versions leave alone', async () => {
  const L = require('../logic.js'), S = require('../sync.js'), [d, r] = await ready(), jobs = [{ key: 'i-a', at: d.now + 6e5 }, { key: 'i-b', at: d.now + 9e5 }];
  await r.sync(jobs, { 'i-a': { title: 'A', next: { key: 'i-c' } }, 'i-b': { title: 'B' } }); assert.deepEqual(Object.keys(r.rings()).sort(), ['+i-a', 'i-b']); assert.equal(L.idOf('+i-a'), '');
  await r.sync(jobs, { 'i-a': { title: 'A' }, 'i-b': { title: 'B' } }); assert.deepEqual(Object.keys(r.rings()).sort(), ['i-a', 'i-b']);
  const s = L.empty(d.now), [a, c] = L.add(s, 'a\nc', d.now - 1e6), at = d.now + 6e5; a.remind = c.remind = at; L.move(s, a.id, 'done', d.now - 1e6);
  const book = S.note({}, s.items, d.now - 1e6), cut = rings => S.needless(s, book, [{ rings }], [], d.now).cut, one = { id: 'c:jt-a', at };
  assert.deepEqual(cut({ ['+i-' + a.id]: one }), []); c.remind = 0; assert.deepEqual(cut({ ['+i-' + a.id]: one }), ['c:jt-a'], 'nobody else needs it');
});

test('the way out of a sheet stays on while notifications are being turned on', () => {
  const app = require('node:fs').readFileSync(require('node:path').join(__dirname, '../app.js'), 'utf8');
  const off = app.match(/busy = on => sheet\.querySelectorAll\('([^']+)'\)/);
  assert.ok(off, 'withNotices still switches the sheet off while it waits');
  assert.match(off[1], /:not\(\[data-a=close\],\s*\.back\)/, 'neither Close nor Back is switched off');
});
