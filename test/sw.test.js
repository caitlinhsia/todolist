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
  w.newest = async id => { const told = []; let p; on.message({ data: { newest: true }, source: { id, postMessage: m => told.push(m.newer) }, waitUntil: x => { p = x; } }); await p; return told; };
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
test('a page left open is told once a newer version is there', async () => {
  const w = worker(version(1)), old = await w.open();
  assert.deepEqual(await w.newest(old.id), []);
  w.site = () => { throw Error('offline'); }; assert.deepEqual(await w.newest(old.id), []);
  w.site = version(2); assert.deepEqual(await w.newest(old.id), [true]);
  const now = await w.open(); assert.deepEqual([await both(now), await w.newest(now.id)], [['2', '2'], []]);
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
function phone({ words, ids, down, up = [] }) {
  const w = worker(version(1)), on = {}, shown = [], asked = [], told = [], sent = [], box = new Map();
  if (words) box.set('words', JSON.stringify(words)); if (ids) box.set('ids', JSON.stringify(ids));
  const self = { registration: { scope: AT, getNotifications: async () => up, pushManager: { getSubscription: async () => ({ endpoint: 'x' }) }, showNotification: async (title, o) => { shown.push({ title, ...o }); } }, clients: { matchAll: async () => [{ postMessage: m => told.push(m) }] }, addEventListener: (n, f) => on[n] = f };
  const caches = { open: async () => ({ match: async k => box.has(k) ? new Response(box.get(k)) : undefined, put: async (k, r) => { box.set(k, await r.text()); } }) };
  vm.runInNewContext(code, { self, caches, fetch: async (u, o) => { const b = JSON.parse(o.body); if (down) throw Error('down'); asked.push([o.method, b.id]); if (o.method === 'POST') sent.push(b); return new Response('{}'); }, navigator: {}, crypto, AbortSignal, location: { origin: AT.slice(0, -1) }, URL, Response, Date, Math, Set, Promise, Error, Object, JSON, setTimeout });
  const fire = (n, data) => new Promise((yes, no) => { let p; on[n]({ data, waitUntil: x => { p = x; } }); Promise.resolve(p).then(yes, no); });
  const click = (action, data) => new Promise((yes, no) => { let p; on.notificationclick({ action, notification: { close() {}, data }, waitUntil: x => { p = x; } }); Promise.resolve(p).then(yes, no); });
  const file = n => JSON.parse(box.get(n) ?? 'null'), left = () => [...box.keys()].filter(k => k.startsWith('press-')).map(file);
  return { shown, asked, told, sent, file, left, click, push: m => fire('push', { json: () => m }), tell: m => fire('message', m) };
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

test('Later is always one of the first two buttons', async () => {
  const acts = async (words, key) => { const p = phone({ words }); await p.push({ key, at: 5 }); return p.shown[0].actions.map(a => a.action).join(); };
  const all = { 'i-a': { title: 'A', at: 5 }, 'f1-a': { title: 'A', at: 5 }, 'f2-a': { title: 'A', at: 9 } };
  assert.equal(await acts({ 'i-a': { title: 'A', at: 5 } }, 'i-a'), 'start,later,done');
  assert.equal(await acts(all, 'i-a'), 'start,later,done');
  assert.equal(await acts({ work: { title: 'A', start: true } }, 'work'), 'start');
});
const at = Date.now(), asking = { 'i-a': { title: 'Essay', body: 'Go', stay: true, at }, 'f1-a': { title: 'Essay', body: 'Still?', at: at + 6e5 }, 'f2-a': { title: 'Essay', body: 'Last', at: at + 15e5 }, 'n4-a': { title: 'Essay', at: at + 864e5 } };
test('Done on a notification stops the check-ins, keeps its next dates, and is left for the app', async () => {
  const p = phone({ words: asking, ids: { 'i-a': 'c:0', 'f1-a': 'c:1', 'f2-a': 'c:2', 'n4-a': 'c:4' } });
  await p.click('done', { key: 'i-a', at });
  assert.deepEqual([Object.keys(p.file('words')), p.file('ids')], [['n4-a'], { 'n4-a': 'c:4' }]);
  assert.deepEqual(p.asked, [['DELETE', 'c:0'], ['DELETE', 'c:1'], ['DELETE', 'c:2']]);
  assert.deepEqual(p.left().map(x => [x.key, x.act, x.at, x.book]), [['i-a', 'done', at, []]]); assert.equal(p.told.length, 1);
  await p.push({ key: 'f1-a', at: at + 6e5 }); assert.equal(p.shown[0].silent, true);
});
test('Later books it again with its check-in, and the new one rings', async () => {
  const p = phone({ words: asking });
  await p.click('later', { key: 'i-a', at });
  const [x] = p.left(); assert.deepEqual(p.sent.map(j => [j.key, Math.round((j.at - x.on) / 6e4), !!j.sub]), [['i-a', 10, true], ['f1-a', 25, true]]);
  assert.ok(!JSON.stringify(p.sent).includes('Essay')); assert.equal(x.to, p.sent[0].at);
  await p.push({ key: 'i-a', at: x.to }); assert.deepEqual([p.shown[0].title, p.shown[0].silent, p.shown[0].body], ['Essay', false, 'Go']);
});
test('Later with no connection says so, when nothing can send it afterwards', async () => {
  const p = phone({ words: { 'i-a': { title: 'Essay', at } }, down: true });
  await p.click('later', { key: 'i-a', at });
  assert.deepEqual(p.shown.map(n => n.body), ['I couldn’t set that. Tap to pick a time.']); assert.equal(p.file('unsent').book.length, 1);
});

test('one seen late says when it was for, and a timer that ended long ago makes no sound', async () => {
  const now = Date.now(), then = now - 36e5, p = phone({ words: { 'i-a': { title: 'Call', body: 'It’s time.', then: 'Then: milk.', at: then }, 'i-b': { title: 'Milk', body: 'Go', at: now }, timer: { title: 'Time’s up', at: then } } });
  await p.push({ key: 'i-a', at: then }); await p.push({ key: 'i-b', at: now }); await p.push({ key: 'timer', at: then });
  assert.match(p.shown[0].body, /^This was for .*\d.* Still want to do it\? Then: milk\.$/); assert.equal(p.shown[0].timestamp, then);
  assert.deepEqual(p.shown.map(n => n.silent), [false, false, true]); assert.equal(p.shown[1].body, 'Go');
});
test('general nudges keep quiet beside a to-do, or while the last one is unanswered, and make way for a to-do', async () => {
  const words = { work: { title: 'Essay', body: 'Go' }, daily: { title: 'Hi', body: 'x' }, 'i-a': { title: 'Call', body: 'Go' } }, up = [], p = phone({ words, up });
  await p.push({ key: 'work', at: Date.now() }); assert.equal(p.shown[0].silent, false);
  let closed = 0; up.push({ tag: 'work', close: () => closed++ });
  await p.push({ key: 'work', at: Date.now() + 1 }); assert.equal(p.shown[1].silent, true);
  await p.push({ key: 'i-a', at: Date.now() }); assert.equal(closed, 1); assert.equal(p.shown[2].silent, false); up.length = 0;
  await p.push({ key: 'daily', at: Date.now() }); assert.equal(p.shown[3].silent, true, 'just after one about a to-do');
});

test('Done or Later on the first of several leaves the check-in of the others, without the first', async () => {
  const now = Date.now(), at = now - 1000, then = now + 9e5;
  const words = { 'i-a': { title: 'A, and 2 more', body: 'Go. Then: C, D.', then: 'Then: C, D.', alone: { title: 'A', body: 'Go.' }, stay: true, at, next: { key: 'i-c', title: 'C', at } },
    'f1-a': { title: 'A, and 2 more', body: 'Last. Then: C, D.', then: 'Then: C, D.', alone: { title: 'A', body: 'Last.' }, stay: true, at: then, next: { key: 'f1-c', title: 'C, and 1 more', body: 'Last. Then: D.', then: 'Then: D.', at: then, next: { key: 'f1-d', title: 'D', body: 'Last.', at: then } } } };
  for (const act of ['done', 'later']) {
    const p = phone({ words, ids: { 'i-a': 'c:0', 'f1-a': 'c:1' } }); await p.click(act, { key: 'i-a', at });
    const mine = p.sent.filter(j => j.key === 'f1-c'); assert.deepEqual(mine.map(j => j.at), [then], act); assert.deepEqual(p.file('words')['f1-c'].title, 'C, and 1 more');
    assert.equal(p.file('ids')['f1-c'], `c:jt-${mine[0].id}`); const [x] = p.left(); assert.equal(!!x.to, act === 'later');
    if (act === 'later') { const w = p.file('words'); assert.deepEqual([w['i-a'].title, w['i-a'].body, w['f1-a'].body, w['f1-a'].next], ['A', 'Go.', 'Last.', undefined]); }
    else assert.equal(p.sent.length, 1);
    assert.ok(!/title|body/.test(JSON.stringify(p.sent)), 'no words are sent');
  }
});
