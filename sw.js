// Newest version when online, last saved version when not.
const CACHE = 'just-this-31';
const FILES = ['./', 'index.html', 'style.css', 'map.css', 'map.js', 'arrange.js', 'quickadd.js', 'welcome.js', 'welcome.css', 'dayplan.js', 'dayplan.css', 'lookback.js', 'lookback.css', 'routines.js', 'routines.css', 'when.js', 'logic.js', 'auth.js', 'google.js', 'sync.js', 'scene.js', 'remind.js', 'sounds.js', 'float.js', 'motion.js', 'app.js', 'manifest.webmanifest', 'fonts/sea-400.woff2', 'fonts/sea-600.woff2', 'fonts/sea-ja.woff2', 'fonts/pond-400.woff2', 'fonts/pond-600.woff2', 'fonts/pond-ja.woff2', 'fonts/peak-400.woff2', 'fonts/peak-700.woff2', 'fonts/peak-ja.woff2', 'img/mountain.webp', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('just-this-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin || e.request.url.includes('/api/')) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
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
