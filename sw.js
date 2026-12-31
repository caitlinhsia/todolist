// Opens the newest version when the signal is good, and the saved one when it's slow or gone.
// Every page load uses one complete saved set of files, so old and new are never mixed.
const FILES = ['./', 'index.html', 'style.css', 'map.css', 'map.js', 'arrange.js', 'swipe.js', 'lists.js', 'lists.css', 'quickadd.js', 'tidy.js', 'todoist.js', 'binned.js', 'stickies.js', 'stickies.css', 'welcome.js', 'welcome.css', 'pictures.js', 'pictures.css', 'dayplan.js', 'dayplan.css', 'lookback.js', 'lookback.css', 'routines.js', 'routines.css', 'month.js', 'month.css', 'pace.js', 'kits.js', 'pace.css', 'light.css', 'keep.js', 'first.js', 'tide.js', 'quiet.js', 'quiet.css', 'look.css', 'when.js', 'logic.js', 'auth.js', 'google.js', 'sync.js', 'scene.js', 'remind.js', 'sounds.js', 'voice.js', 'float.js', 'ink.js', 'motion.js', 'app.js', 'manifest.webmanifest', 'fonts/news-300.woff2', 'fonts/news-400.woff2', 'fonts/news-500.woff2', 'fonts/kaku-ja.woff2', 'img/mountain.webp', 'img/sea-light.webp', 'img/sea-dark.webp', 'img/pond-light.webp', 'img/pond-dark.webp', 'img/peak-light.webp', 'img/peak-dark.webp', 'icons/icon.svg', 'icons/icon-180.png', 'icons/ko-icon-192.png', 'icons/ko-icon-512.png', 'icons/short-add.png', 'icons/short-timer.png', 'icons/short-list.png', 'icons/ko-maskable-192.png', 'icons/ko-maskable-512.png', 'favicon.ico', 'tally.js', 'tally.css', 'notes.css', 'notes.js'];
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

const ABOUT = /^(?:i|f[12]|n\d{1,2})-(.+)$/, MIN = 6e4;
// The push only carries a key and its time. The words are kept on the device by remind.js.
async function nudge({ key = '', chain = '', at = 0 }, pushed) {
  const box = await caches.open('reminders'), file = async n => { try { return await (await box.match(n)).json(); } catch { return null; } };
  const all = await file('words'), ids = await file('ids'), seen = await file('seen') || {}, test = /^test/.test(key), about = ABOUT.exec(key);
  let words = all?.[key];
  // A repeating one that was switched off, or replaced, but is still coming.
  const stray = !!chain && !!all && (ids ? ids[key] !== `c:${chain}` : !words);
  // Finished, or moved to another time, since this was sent off.
  const old = !test && !!all && (words ? !!(at && words.at && words.at !== at) : !!about || /^(mid|timer|rest)$/.test(key) || stray);
  // The same one twice: the scheduler promises at least once, not only once.
  const twice = !!at && !test && !!seen[`${key}@${at}`];
  if (!pushed && (old || twice || !words)) return;
  if (at && !test) await box.put('seen', new Response(JSON.stringify({ ...Object.fromEntries(Object.entries(seen).filter(([, t]) => t > Date.now() - 2 * 864e5)), [`${key}@${at}`]: Date.now() })));
  if (stray) await fetch('api/remind', { method: 'DELETE', body: JSON.stringify({ id: `c:${chain}` }), headers: { 'content-type': 'application/json' } }).catch(() => {});
  if (key === 'testnow') words = { title: 'Test 2 of 3', body: 'Sent over the internet.' };
  if (key === 'test') words = { title: 'Test 3 of 3', body: 'Reminders work.' };
  if (test) for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage({ arrived: key });
  // Browsers insist that every push shows something, so this one does it without a sound.
  if (old) return self.registration.showNotification('Just This', { body: /^(f[12]-|mid$)/.test(key) ? 'Already on it? Carry on.' : 'Already dealt with. Nothing to do.', tag: 'old', silent: true, icon: 'icons/ko-icon-192.png', data: { key } });
  words ||= { title: 'Just This', body: key === 'work' ? 'Got 5 minutes for one thing?' : key === 'rest' ? 'Break’s over.' : 'You asked for a reminder.' };
  // Already being asked to start something? Then this one arrives without a sound.
  // The same goes for one just after another, one more nudge while the last is still unanswered, and a timer or a passing nudge that turns up late.
  const now = Date.now(), late = !!at && now - at > 10 * MIN, showing = test ? [] : await self.registration.getNotifications(), nudging = /^(work|daily)$/.test(key);
  const quiet = twice || stray || (late && /^(work|timer|mid|rest)$/.test(key)) || (nudging && (showing.some(n => n.tag.startsWith('i-') || (key === 'work' && n.tag === 'work')) || Object.entries(seen).some(([k, t]) => /^(i|f[12]|n\d+)-/.test(k) && t > now - 10 * MIN)));
  // One about a real to-do takes the place of a general nudge.
  if (about) for (const n of showing) if (/^(work|daily)$/.test(n.tag)) n.close();
  const said = about && late ? `This was for ${new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Still want to do it?${words.then ? ` ${words.then}` : ''}` : words.body;
  const start = { action: 'start', title: 'Start 5 min' }, done = { action: 'done', title: 'Done' }, later = { action: 'later', title: 'Later (10 min)' };
  await self.registration.showNotification(words.title, {
    // Check-ins about the same thing replace each other instead of piling up.
    body: said, ...(at && { timestamp: at }), tag: about ? `i-${about[1]}` : key, renotify: !!key && !quiet, silent: quiet, icon: 'icons/ko-icon-192.png', data: { key, at },
    requireInteraction: !!words.stay,
    // Android and most computers show only the first two, and iPhones none.
    actions: about ? [start, later, done] : key === 'work' && words.start ? [start] : []
  });
}
self.addEventListener('push', e => { let sent = {}; try { sent = e.data.json(); } catch {} e.waitUntil(nudge(sent, true)); });
// Back online with the app closed: sends off what remind.js had to leave behind, under the names it already gave them.
async function catchUp() {
  const box = await caches.open('reminders'), left = await box.match('unsent').then(r => r?.json());
  if (!left) return;
  left.book = left.book.filter(j => !(j.at <= Date.now()));
  const did = [], ask = (method, body, id) => fetch('api/remind', { method, body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }).then(r => { if (!r.ok) throw Error(r.status); did.push(id); });
  const all = await Promise.allSettled([...left.book.map(j => ask('POST', j, `c:jt-${j.id}`)), ...left.cancel.map(id => ask('DELETE', { id }, id))]);
  await box.put('did', new Response(JSON.stringify(did)));
  if (all.some(x => x.status === 'rejected')) {
    await box.put('unsent', new Response(JSON.stringify({ book: left.book.filter(j => !did.includes(`c:jt-${j.id}`)), cancel: left.cancel.filter(id => !did.includes(id)) })));
    throw Error('some left'); // the browser tries again later
  }
  await box.delete('unsent');
}
self.addEventListener('sync', e => { if (e.tag === 'remind') e.waitUntil(navigator.locks ? navigator.locks.request('just-this-push', catchUp) : catchUp()); });
// From remind.js, for one that couldn't be sent off in time while the app was open.
// An open page asks whether it's still the newest. A window left open for days, or opened on a slow connection, would otherwise go on with the old one.
async function newer(client) {
  const mine = await noted(`?page=${client.id}`), now = await refresh();
  if (mine && now !== mine) client.postMessage({ newer: true });
}
self.addEventListener('message', e => {
  if (e.data?.newest && e.source) e.waitUntil(newer(e.source).catch(() => {}));
  if (typeof e.data?.show === 'string') e.waitUntil(nudge({ key: e.data.show, at: e.data.at }, false)); 
});
// What one says about its own to-do only.
const bare = w => { const { next, then, alone, ...own } = w || {}; return { ...own, ...alone }; };
// Done or Later, pressed on the notification. The list can't be reached from here, so what was pressed is left for the app, and the reminders are put right straight away.
async function press(key, act, at) {
  const box = await caches.open('reminders'), file = async n => { try { return await (await box.match(n)).json(); } catch { return null; } };
  const id = ABOUT.exec(key)[1], on = Date.now(), all = await file('words') || {}, ids = await file('ids') || {}, say = all[key] || all[`i-${id}`];
  const old = ['i', 'f1', 'f2'].map(k => `${k}-${id}`), was = old.map(k => all[k]), book = [], cancel = [];
  if (act === 'later') for (const [k, mins] of [[0, 10], ...(say?.stay ? [[1, 25]] : [])]) book.push({ key: old[k], at: on + mins * MIN, id: `sw-${crypto.randomUUID()}` });
  const to = book[0]?.at || 0, words = Object.fromEntries(book.map((j, k) => [j.key, { title: 'Just This', body: 'You asked for a reminder.', ...bare(say), ...bare(was[k]), at: j.at }]));
  // A check-in that also spoke for others: they're booked again without this one.
  for (const k of old) {
    const { key: other, ...rest } = all[k]?.next || {};
    if (!other || !(rest.at > on) || all[k].at > (at || on) + 26 * MIN) continue;
    book.push({ key: other, at: rest.at, id: `sw-${crypto.randomUUID()}` }); words[other] = rest;
  }
  // Written down first, in case the browser stops this halfway.
  await box.put(`press-${on}-${id}`, new Response(JSON.stringify({ key, act, at: at || on, on, to, book })));
  for (const k of old) {
    if (all[k]?.at > (at || on) + 26 * MIN) continue; // a check-in for its next date
    if (ids[k]) cancel.push(ids[k]);
    delete all[k]; delete ids[k];
  }
  book.forEach(j => { all[j.key] = words[j.key]; ids[j.key] = `c:jt-${j.id}`; });
  await Promise.all([box.put('words', new Response(JSON.stringify(all))), box.put('ids', new Response(JSON.stringify(ids)))]);
  for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage({ pressed: true });
  const ask = async (method, body) => { const r = await fetch('api/remind', { method, body: JSON.stringify(body), headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout?.(15000) }); if (!r.ok) throw Error(r.status); };
  // One that can't be cancelled arrives without a sound, and the app tries again.
  const gone = Promise.allSettled(cancel.map(id => ask('DELETE', { id })));
  if (book.length) {
    const sub = await self.registration.pushManager.getSubscription(), sent = await Promise.allSettled(book.map(j => sub ? ask('POST', { ...j, sub }) : Promise.reject(Error('no sign-up'))));
    const left = book.filter((j, k) => sent[k].status === 'rejected').map(j => ({ ...j, sub }));
    if (left.length) try {
      if (!sub) throw Error('no sign-up');
      const keep = async () => { const u = await file('unsent') || { book: [], cancel: [] }; await box.put('unsent', new Response(JSON.stringify({ ...u, book: [...u.book, ...left] }))); };
      await (navigator.locks ? navigator.locks.request('just-this-push', keep) : keep());
      await self.registration.sync.register('remind');
    } catch {
      // Saying so beats a reminder that quietly never comes.
      await self.registration.showNotification(words[left[0].key].title, { body: 'I couldn’t set that. Tap to pick a time.', tag: `i-${ABOUT.exec(left[0].key)[1]}`, icon: 'icons/ko-icon-192.png', data: { key: left[0].key, at } });
    }
  }
  await gone;
}
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const key = e.notification.data?.key || '', act = e.action || '';
  if (/^(done|later)$/.test(act) && ABOUT.test(key)) return e.waitUntil(press(key, act, e.notification.data.at));
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0];
    if (!open) return self.clients.openWindow(`./?r=${encodeURIComponent(key)}&act=${encodeURIComponent(act)}`);
    await open.focus().catch(() => {});
    open.postMessage({ nudged: key, act });
  })());
});
