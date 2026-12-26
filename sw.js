// Opens the newest version when the signal is good, and the saved one when it's slow or gone.
// Every page load uses one complete saved set of files, so old and new are never mixed.
const FILES = ['./', 'index.html', 'style.css', 'map.css', 'map.js', 'arrange.js', 'quickadd.js', 'tidy.js', 'stickies.js', 'stickies.css', 'welcome.js', 'welcome.css', 'pictures.js', 'dayplan.js', 'dayplan.css', 'lookback.js', 'lookback.css', 'routines.js', 'routines.css', 'month.js', 'month.css', 'pace.js', 'kits.js', 'pace.css', 'light.css', 'when.js', 'logic.js', 'auth.js', 'google.js', 'sync.js', 'scene.js', 'remind.js', 'sounds.js', 'voice.js', 'float.js', 'motion.js', 'app.js', 'manifest.webmanifest', 'fonts/sea-400.woff2', 'fonts/sea-600.woff2', 'fonts/sea-ja.woff2', 'fonts/pond-400.woff2', 'fonts/pond-600.woff2', 'fonts/pond-ja.woff2', 'fonts/peak-400.woff2', 'fonts/peak-700.woff2', 'fonts/peak-ja.woff2', 'img/mountain.webp', 'img/sea-light.webp', 'img/sea-dark.webp', 'img/pond-light.webp', 'img/pond-dark.webp', 'img/peak-light.webp', 'img/peak-dark.webp', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-192.png', 'icons/maskable-512.png', 'favicon.ico', 'tally.js', 'tally.css', 'notes.css', 'notes.js'];
const SET = 'just-this-set-', NOTES = 'just-this-notes', WAIT = 2500;
const notes = () => caches.open(NOTES);
const noted = async key => (await (await notes()).match(key))?.text();
const path = f => new URL(f, self.registration.scope).pathname;

// A file, whole and really itself: not an error, and not the sign-in page some Wi-Fi shows instead of everything.
async function get(f, signal) {
  const r = await fetch(path(f), { cache: 'no-cache', signal }), page = f === './' || f === 'index.html', html = /text\/html/.test(r.headers.get('content-type') || '');
  if (!r.ok || r.redirected || html !== page) throw Error(f);
  const body = await r.arrayBuffer();
  if (page && !new TextDecoder().decode(body).includes('src="app.js"')) throw Error(f);
  return { f, body, tag: r.headers.get('etag'), headers: { 'content-type': r.headers.get('content-type') || '', etag: r.headers.get('etag') || '' } };
}
const bytes = b => new Uint8Array(b);
const same = (a, b) => a.tag && b.tag ? a.tag === b.tag : a.body.byteLength === b.body.byteLength && bytes(a.body).every((x, k) => x === bytes(b.body)[k]);

// Fetches everything, and keeps it only if all of it arrived. Returns the name of the set to use.
async function update(signal, moved) {
  const take = async f => { const x = await get(f, signal); moved(); return x; };
  const now = await noted('now'), old = now && await caches.open(now), page = await take('./');
  // Whatever the newest page asks for, even files this worker hasn't heard of.
  const asked = [...new TextDecoder().decode(page.body).matchAll(/(?:src|href)="([^":#?]+)"/g)].map(m => m[1]);
  const list = [...new Set([...asked, ...FILES])].filter(f => f !== './');
  const all = [page, ...await Promise.all(list.map(take))];
  const kept = await Promise.all(all.map(async x => {
    const r = await old?.match(path(x.f));
    return !!r && same(x, { tag: r.headers.get('etag'), body: await r.arrayBuffer() });
  }));
  if (now && kept.every(Boolean)) { await tidy(); return now; }
  // Something is new. Look again: if the site changed while this was downloading, it could be half of each.
  const again = await Promise.all(all.map(x => take(x.f)));
  if (!all.every((x, k) => same(x, again[k]))) throw Error('changed on the way');
  const name = SET + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), set = await caches.open(name);
  try { await Promise.all(all.map(x => set.put(path(x.f), new Response(x.body, { headers: x.headers })))); signal.throwIfAborted(); }
  catch (e) { await caches.delete(name); throw e; }
  await (await notes()).put('now', new Response(name));
  await tidy();
  return name;
}
// One at a time. One that's stuck is given up when the page is opened again. One that's slow but moving is left to finish.
let running = null;
function refresh() {
  if (running && Date.now() - running.at < WAIT) return running.done;
  running?.stop.abort();
  const mine = running = { at: Date.now(), stop: new AbortController() };
  return mine.done = update(mine.stop.signal, () => mine.at = Date.now()).finally(() => { if (running === mine) running = null; });
}

// Which set a page is loaded from. Kept outside this worker, which can be replaced while the page is still loading.
const bind = async (id, name) => id && (await notes()).put(`?page=${id}`, new Response(name, { headers: { at: String(Date.now()) } }));
// Sets go once no open page was loaded from them.
async function tidy() {
  const box = await notes(), use = new Set([await noted('now')]);
  for (const k of await box.keys()) {
    const id = new URL(k.url).searchParams.get('page');
    if (!id) continue;
    // A page that has only just begun to load can't be found yet.
    if (Date.now() - (await box.match(k)).headers.get('at') < 6e4 || await self.clients.get(id)) use.add(await noted(k)); else await box.delete(k);
  }
  for (const k of await caches.keys()) if (k.startsWith('just-this-') && k !== NOTES && !use.has(k)) await caches.delete(k);
}

async function open(e) {
  const saved = await noted('now');
  if (saved) await bind(e.resultingClientId, saved); // holds on to it while the update runs
  const fresh = refresh().catch(() => saved);
  e.waitUntil(fresh);
  const name = saved ? await Promise.race([fresh, new Promise(r => setTimeout(r, WAIT, saved))]) : await fresh;
  const r = name && await (await caches.open(name)).match(path('./'));
  // Never the full address: words shared from another app are in it. The page still sees them.
  if (!r) return fetch(path('./'));
  if (name !== saved) await bind(e.resultingClientId, name);
  return r;
}
async function part(e) {
  const name = (e.clientId && await noted(`?page=${e.clientId}`)) || await noted('now');
  return (name && await (await caches.open(name)).match(e.request, { ignoreSearch: true })) || fetch(e.request);
}
// Something shared from another app arrives as a form. It's answered here, and passed to the page after the #, so no address that reaches the server has the words in it.
async function shared(e) {
  let words = 'add=';
  try {
    const form = await e.request.formData();
    words = ['share-title', 'share-text', 'share-url'].map(k => `${k}=${encodeURIComponent([...String(form.get(k) || '')].slice(0, 2000).join(''))}`).join('&');
  } catch {}
  return Response.redirect(new URL(`${path('./')}#${words}`, e.request.url).href, 303);
}
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(refresh()); });
self.addEventListener('activate', e => e.waitUntil(tidy().then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), home = [path('./'), path('index.html')].includes(u.pathname);
  if (e.request.method === 'POST' && u.origin === location.origin && u.pathname === path('share')) return e.respondWith(shared(e));
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith(path('api/'))) return;
  if (e.request.mode === 'navigate') { if (home) e.respondWith(open(e)); return; }
  e.respondWith(part(e));
});

// The push only carries a key. The words are kept on the device by remind.js.
self.addEventListener('push', e => e.waitUntil((async () => {
  let key = '', chain = '', words;
  try { ({ key, chain } = e.data.json()); } catch {}
  try { words = (await (await (await caches.open('reminders')).match('words')).json())[key]; } catch {}
  if (key === 'testnow') words = { title: 'Test 2 of 3', body: 'Sent over the internet.' };
  if (key === 'test') words = { title: 'Test 3 of 3', body: 'Reminders work.' };
  if (/^test/.test(key)) for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage({ arrived: key });
  const about = /^(?:i|f[12])-(.+)$/.exec(key);
  if (!words && /^(f[12]-|mid$)/.test(key)) words = { title: 'Just This', body: 'Already on it? Carry on.' };
  // One that was switched off but is still coming: stop it for good.
  if (!words && chain) await fetch('api/remind', { method: 'DELETE', body: JSON.stringify({ id: `c:${chain}` }), headers: { 'content-type': 'application/json' } }).catch(() => {});
  words ||= { title: 'Just This', body: key === 'work' ? 'Got 5 minutes for one thing?' : key === 'rest' ? 'Break’s over.' : 'You asked for a reminder.' };
  // Already being asked to start something? Then this one arrives without a sound.
  const quiet = key === 'work' && (await self.registration.getNotifications()).some(n => n.tag.startsWith('i-'));
  await self.registration.showNotification(words.title, {
    // Check-ins about the same thing replace each other instead of piling up.
    body: words.body, tag: about ? `i-${about[1]}` : key, renotify: !!key && !quiet, silent: quiet, icon: 'icons/icon-192.png', data: { key },
    requireInteraction: !!words.stay,
    actions: about ? [{ action: 'start', title: 'Start 5 minutes' }, { action: 'stuck', title: 'I’m stuck' }] : key === 'work' && words.start ? [{ action: 'start', title: 'Start 5 minutes' }] : []
  });
})()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const key = e.notification.data?.key || '', act = e.action || '';
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0];
    if (!open) return self.clients.openWindow(`./?r=${encodeURIComponent(key)}&act=${encodeURIComponent(act)}`);
    await open.focus();
    open.postMessage({ nudged: key, act });
  })());
});
