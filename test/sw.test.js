const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const code = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8'), AT = 'https://app.test/';
// The worker with a pretend site and pretend storage. site(file, nth time asked) gives the words of a file, or a Response.
function worker(site) {
  const kept = new Map(), on = {}, asked = {}, key = k => new URL(k.url || k, AT + 'sw.js').href.replace(/(?<!sw\.js)\?.*/, '');
  const box = m => ({ match: async k => m.get(key(k))?.clone(), put: async (k, r) => { m.set(key(k), r); }, delete: async k => m.delete(key(k)), keys: async () => [...m.keys()].map(url => ({ url })) });
  const caches = { open: async n => { if (!kept.has(n)) kept.set(n, new Map()); return box(kept.get(n)); }, keys: async () => [...kept.keys()], delete: async n => kept.delete(n) };
  const w = { site, kept, sent: [] };
  const fetch = async u => {
    w.sent.push(u.url || u); const f = new URL(u.url || u, AT).pathname.slice(1) || 'index.html', r = await w.site(f, asked[f] = (asked[f] || 0) + 1);
    return r instanceof Response ? r : new Response(r, { headers: { 'content-type': f === 'index.html' ? 'text/html' : 'text/plain' } });
  };
  const self = { registration: { scope: AT }, clients: { get: async () => ({}), claim() {} }, skipWaiting() {}, addEventListener: (n, f) => on[n] = f };
  vm.runInNewContext(code, { self, caches, fetch, location: { origin: AT.slice(0, -1) }, URL, Response, TextDecoder, Uint8Array, AbortController, Date, Math, Set, Promise, Error, setTimeout: (f, ms, v) => setTimeout(f, 20, v) });
  const ask = (url, more) => new Promise((done, no) => { let took = false; on.fetch({ request: { method: 'GET', url: AT + url, mode: 'cors', ...more }, clientId: more?.from, resultingClientId: more?.to, waitUntil() {}, respondWith: p => { took = true; p.then(done, no); } }); if (!took) done(null); });
  let n = 0;
  w.open = async () => { const id = 'p' + ++n, text = async r => (await r).text(); return { id, page: await text(ask('', { mode: 'navigate', to: id })), part: f => text(ask(f, { from: id })) }; };
  w.ask = ask;
  return w;
}
const version = v => f => f === 'index.html' ? `<script src="app.js"></script>${v}` : `${f} ${v}`;
const both = async p => [p.page.slice(-1), (await p.part('app.js')).slice(-1)];

test('the newest version shows on the next open', async () => {
  const w = worker(version(1)); assert.deepEqual(await both(await w.open()), ['1', '1']);
  w.site = version(2); assert.deepEqual(await both(await w.open()), ['2', '2']);
});
test('a stuck, missing or broken site opens the saved copy', async () => {
  const w = worker(version(1)); await w.open();
  for (const bad of [() => new Promise(() => {}), () => { throw Error('offline'); }, f => f === 'logic.js' ? new Response('', { status: 500 }) : version(2)(f), () => new Response('Sign in', { headers: { 'content-type': 'text/html' } })]) {
    w.site = bad; assert.deepEqual(await both(await w.open()), ['1', '1']);
  }
});
test('a site that changes during the download is not kept', async () => {
  const w = worker(version(1)); await w.open();
  w.site = (f, n) => version(f === 'index.html' || n > 3 ? 3 : 2)(f);
  assert.deepEqual(await both(await w.open()), ['1', '1']);
});
test('a page keeps its own files after a newer version is saved', async () => {
  const w = worker(version(1)), old = await w.open();
  w.site = version(2); await w.open();
  assert.equal(await old.part('app.js'), 'app.js 1');
});
test('the server functions and other sites are left alone', async () => {
  const w = worker(version(1)); await w.open();
  assert.equal(await w.ask('api/key'), null);
  assert.equal(await w.ask('', { url: 'https://other.test/x.js' }), null);
});
test('a share is answered here, with its words after the #, and nothing is sent', async () => {
  const w = worker(version(1)), sent = []; await w.open();
  w.site = f => { sent.push(f); throw Error('offline'); };
  const form = o => ({ method: 'POST', mode: 'navigate', formData: async () => { const f = new FormData(); for (const k in o) f.set(k, o[k]); return f; } });
  const odd = '<b>50% & more</b> #1 ?x=y\n😀 ' + 'é'.repeat(3000), r = await w.ask('share', form({ 'share-title': 'Cake', 'share-text': odd }));
  const to = new URL(r.headers.get('location')), got = new URLSearchParams(to.hash.slice(1));
  assert.deepEqual([r.status, to.origin + to.pathname, to.search], [303, AT, '']);
  assert.equal(got.get('share-title'), 'Cake'); assert.equal(got.get('share-text'), [...odd].slice(0, 2000).join('')); assert.equal(got.get('share-url'), '');
  assert.match((await w.ask('share', { method: 'POST', formData: async () => { throw Error(); } })).headers.get('location'), /#add=$/);
  for (const [url, more] of [['api/share', {}], ['', {}], ['share/x', {}], ['', { url: 'https://other.test/share' }]]) assert.equal(await w.ask(url, { ...form({}), ...more }), null);
  assert.deepEqual(sent, []);
});
test('words shared from another app never reach the network or the saved copy', async () => {
  for (const site of [version(1), () => { throw Error('offline'); }, (f, n) => f === 'logic.js' ? new Response('', { status: 500 }) : version(1)(f)]) {
    const w = worker(site);
    for (const url of ['?share-text=secret', 'index.html?share-text=secret', '?share-title=secret&share-url=x', '?r=secret']) await w.ask(url, { mode: 'navigate', to: 'p' + url.length }).catch(() => {});
    assert.ok(w.sent.length);
    assert.deepEqual(w.sent.filter(u => /secret|\?/.test(u)), []);
    assert.ok(![...w.kept.values()].some(m => [...m.keys()].some(k => k.includes('secret'))));
  }
});
test('requests from the page do not carry its address, which can hold shared words', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), at = html.indexOf('<meta name="referrer" content="strict-origin">');
  assert.ok(at > 0 && at < html.search(/<link|<script/));
});

/* Notifications */
function phone({ words, ids }) {
  const w = worker(version(1)), on = {}, shown = [], asked = [], box = new Map();
  if (words) box.set('words', JSON.stringify(words)); if (ids) box.set('ids', JSON.stringify(ids));
  const self = { registration: { scope: AT, getNotifications: async () => [], showNotification: async (title, o) => { shown.push({ title, ...o }); } }, clients: { matchAll: async () => [] }, addEventListener: (n, f) => on[n] = f };
  const caches = { open: async () => ({ match: async k => box.has(k) ? new Response(box.get(k)) : undefined, put: async (k, r) => { box.set(k, await r.text()); } }) };
  vm.runInNewContext(code, { self, caches, fetch: async (u, o) => { asked.push([o.method, JSON.parse(o.body).id]); return new Response('{}'); }, location: { origin: AT.slice(0, -1) }, URL, Response, Date, Math, Set, Promise, Error, Object, JSON, setTimeout });
  const fire = (n, data) => new Promise((yes, no) => { let p; on[n]({ data, waitUntil: x => { p = x; } }); Promise.resolve(p).then(yes, no); });
  return { shown, asked, push: m => fire('push', { json: () => m }), tell: m => fire('message', m) };
}
test('a reminder rings once, even when it is delivered twice', async () => {
  const p = phone({ words: { 'i-a': { title: 'Essay', body: 'Go', at: 5 } } });
  await p.push({ key: 'i-a', at: 5 }); await p.push({ key: 'i-a', at: 5 });
  assert.deepEqual(p.shown.map(n => [n.title, n.silent, n.renotify, n.tag]), [['Essay', false, true, 'i-a'], ['Essay', true, false, 'i-a']]);
  await p.tell({ show: 'i-a', at: 5 }); assert.equal(p.shown.length, 2, 'and the open app adds nothing');
});
test('one for something finished or moved arrives without a sound, and says so', async () => {
  const p = phone({ words: { 'i-moved': { title: 'Essay', at: 900 } } });
  for (const m of [{ key: 'i-moved', at: 5 }, { key: 'i-done', at: 5 }, { key: 'timer', at: 5 }, { key: 'n3-done', at: 5 }]) await p.push(m);
  assert.deepEqual(p.shown.map(n => [n.title, n.silent, n.tag]), Array(4).fill(['Just This', true, 'old'])); assert.deepEqual(p.asked, []);
});
test('without its words a reminder still rings, and a repeating one is not cancelled for it', async () => {
  const p = phone({});
  await p.push({ key: 'daily', chain: 'jt-1', at: 5 }); await p.push({ key: 'i-a', at: 5 });
  assert.deepEqual(p.shown.map(n => n.silent), [false, false]); assert.deepEqual(p.asked, []);
});
test('a second chain of the same repeating reminder is stopped, and the real one goes on', async () => {
  const p = phone({ words: { daily: { title: 'Hi', body: 'x' } }, ids: { daily: 'c:jt-real' } });
  await p.push({ key: 'daily', chain: 'jt-real', at: 5 }); await p.push({ key: 'daily', chain: 'jt-stray', at: 5 });
  assert.deepEqual(p.shown.map(n => n.silent), [false, true]); assert.deepEqual(p.asked, [['DELETE', 'c:jt-stray']]);
});
test('the open app can show one that never got sent off, unless it has been dealt with', async () => {
  const p = phone({ words: { 'i-a': { title: 'Essay', at: 5 } } });
  await p.tell({ show: 'i-a', at: 5 }); await p.tell({ show: 'i-b', at: 5 });
  assert.deepEqual(p.shown.map(n => n.title), ['Essay']);
});
test('back online with the app closed: reminders left behind are sent off, and kept if that fails', async () => {
  for (const ok of [true, false]) {
    const on = {}, sent = [], box = new Map([['unsent', JSON.stringify({ book: [{ key: 'i-a', at: Date.now() + 9e5, id: 'x1' }, { key: 'i-old', at: 5, id: 'x2' }], cancel: ['c:jt-9'] })]]);
    const caches = { open: async () => ({ match: async k => box.has(k) ? new Response(box.get(k)) : undefined, put: async (k, r) => { box.set(k, await r.text()); }, delete: async k => box.delete(k) }) };
    vm.runInNewContext(code, { self: { addEventListener: (n, f) => on[n] = f }, navigator: {}, caches, fetch: async (u, o) => { const b = JSON.parse(o.body); sent.push(`${o.method} ${b.key || b.id}`); return new Response('{}', { status: ok || o.method === 'DELETE' ? 200 : 502 }); }, location: {}, Response, Date, Promise, JSON, Error });
    let p; on.sync({ tag: 'remind', waitUntil: x => { p = x; } });
    if (ok) await p; else await assert.rejects(p);
    assert.deepEqual(sent.sort(), ['DELETE c:jt-9', 'POST i-a']);
    assert.deepEqual(JSON.parse(box.get('did')), ok ? ['c:jt-x1', 'c:jt-9'] : ['c:jt-9']);
    assert.equal(box.has('unsent'), !ok); if (!ok) assert.deepEqual(JSON.parse(box.get('unsent')).book.map(j => j.id), ['x1']);
  }
});
