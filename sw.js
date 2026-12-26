// Newest version when online, last saved version when not.
const CACHE = 'just-this-3';
const FILES = ['./', 'index.html', 'style.css', 'logic.js', 'remind.js', 'sounds.js', 'app.js', 'manifest.webmanifest', 'fonts/figtree.woff2', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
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
  let key = '', words;
  try { key = e.data.json().key; } catch {}
  try { words = (await (await (await caches.open('reminders')).match('words')).json())[key]; } catch {}
  if (key === 'test') words = { title: 'Reminders work', body: 'This is what one looks like.' };
  words ||= { title: 'Just This', body: 'You asked for a reminder.' };
  await self.registration.showNotification(words.title, { body: words.body, tag: key, renotify: !!key, icon: 'icons/icon-192.png', data: { key } });
})()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const key = e.notification.data?.key || '';
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0];
    if (!open) return self.clients.openWindow(`./?r=${encodeURIComponent(key)}`);
    await open.focus();
    open.postMessage({ nudged: key });
  })());
});
