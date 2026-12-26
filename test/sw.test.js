const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const code = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8'), AT = 'https://app.test/';
// The worker with a pretend site and pretend storage. site(file, nth time asked) gives the words of a file, or a Response.
function worker(site) {
  const kept = new Map(), on = {}, asked = {}, key = k => new URL(k.url || k, AT + 'sw.js').href.replace(/(?<!sw\.js)\?.*/, '');
  const box = m => ({ match: async k => m.get(key(k))?.clone(), put: async (k, r) => { m.set(key(k), r); }, delete: async k => m.delete(key(k)), keys: async () => [...m.keys()].map(url => ({ url })) });
  const caches = { open: async n => { if (!kept.has(n)) kept.set(n, new Map()); return box(kept.get(n)); }, keys: async () => [...kept.keys()], delete: async n => kept.delete(n) };
  const w = { site, kept };
  const fetch = async u => {
    const f = new URL(u.url || u, AT).pathname.slice(1) || 'index.html', r = await w.site(f, asked[f] = (asked[f] || 0) + 1);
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
