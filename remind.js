// Keeps the server's list of upcoming notifications in step with the app.
// The words of a reminder never leave the device: they wait in a cache that sw.js reads when a push arrives.
(root => {
  const KEY = 'just-this-push';
  let spare = null; // when storage is full, so nothing is booked over and over
  const read = () => { const p = { on: false, jobs: {}, gone: [] }; try { return { ...p, ...(spare || JSON.parse(localStorage.getItem(KEY))) }; } catch { return p; } };
  const write = p => { try { localStorage.setItem(KEY, JSON.stringify(p)); spare = null; } catch { spare = p; } };
  // Without a limit, one request that hangs would hold up every reminder after it.
  const soon = () => AbortSignal.timeout?.(15000);
  const fail = why => Object.assign(new Error(why), { why });
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  // Where to allow notifications again, on this device: once they're refused, a site can't ask.
  function unblock(ua = navigator.userAgent, own = matchMedia('(display-mode: standalone)').matches, apple = ios) {
    const then = 'Then come back and try again.';
    if (apple) return `Open your phone or tablet’s Settings, tap Notifications, then Just This, and turn on Allow Notifications. ${then}`;
    if (/Android/.test(ua)) return own ? `Open your phone’s Settings, tap Apps, then Just This, then Notifications, and turn them on. ${then}` : `Tap the icon to the left of the web address, then Permissions, and turn on Notifications. ${then}`;
    if (/Safari\//.test(ua) && !/Chrom|Edg|Firefox/.test(ua)) return `In the Safari menu, choose Settings, then Websites, then Notifications, and pick Allow for this site. ${then}`;
    return `Click the icon to the left of the web address and allow notifications. ${then}`;
  }

  const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const isOn = () => read().on && supported() && Notification.permission === 'granted';

  async function call(method, body) {
    let r;
    try { r = await fetch('api/remind', { method, body: JSON.stringify(body), headers: { 'content-type': 'application/json' }, keepalive: true, signal: soon() }); }
    catch { throw fail('offline'); }
    if (!r.ok) throw fail(r.status === 503 ? 'setup' : 'server');
    return r.json();
  }
  const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

  const within = (ms, what) => Promise.race([what, new Promise((_, no) => setTimeout(() => no(fail('server')), ms))]);
  async function subscribe() {
    let r;
    try { r = await fetch('api/key', { signal: soon() }); } catch { throw fail('offline'); }
    if (!r.ok) throw fail('setup');
    const { key } = await r.json();
    const reg = await within(10000, navigator.serviceWorker.ready);
    let sub = await reg.pushManager.getSubscription();
    if (sub && read().key !== key) { await sub.unsubscribe(); sub = null; }
    try { sub ||= await within(20000, reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) })); }
    catch { throw fail('server'); }
    write({ ...read(), on: true, key });
    return sub;
  }

  // Call from a tap: browsers only show the permission question then.
  async function enable() {
    if (!supported()) throw fail(ios ? 'install' : 'unsupported');
    const said = await Notification.requestPermission();
    if (said !== 'granted') throw fail(said === 'denied' ? 'blocked' : 'closed');
    await subscribe();
  }

  // jobs: [{ key, at }, or { key, sig, ... } for one that repeats]; words: { key: { title, body } }
  let latest, queue = Promise.resolve();
  function sync(jobs, words) {
    latest = { jobs, words };
    const run = () => navigator.locks ? navigator.locks.request(KEY, work) : work();
    return queue = queue.catch(() => {}).then(run);
  }
  // A few at a time, so that locking the phone straight away doesn't leave most of them behind.
  async function each(list, fn) {
    let trouble;
    for (let k = 0; k < list.length; k += 10) await Promise.all(list.slice(k, k + 10).map(x => fn(x).catch(e => { trouble = e; })));
    return trouble;
  }
  const sig = j => j.sig || String(j.at), HOP = 6 * 864e5, STALE = 3 * 864e5;
  // Repeating and far-off ones are passed along on the server, and one dropped on the way would never be missed. So they're booked afresh now and then.
  const worn = (old, j, now) => now - (old.on || 0) > STALE && !!(j.sig || (old.on && j.at - old.on > HOP));
  // If the server's key has changed, nothing sent to the old sign-up arrives.
  let checked = false;
  async function current(sub) {
    if (checked || !sub) return sub;
    let key;
    try { const r = await fetch('api/key', { signal: soon() }); if (!r.ok) return sub; ({ key } = await r.json()); } catch { return sub; }
    checked = true;
    return key === read().key ? sub : subscribe();
  }
  // p.jobs is what's booked: { key: { sig, id, on, open } }. `open` means it was sent but not answered. p.gone is what still has to be cancelled.
  async function work() {
    if (!isOn() || !latest) return;
    const { jobs, words } = latest, now = Date.now(), cache = await caches.open('reminders');
    await cache.put('words', Response.json(words));
    let sub = await current(await (await navigator.serviceWorker.ready).pushManager.getSubscription());
    const p = read(), fresh = !sub || sub.endpoint !== p.endpoint;
    // What sw.js managed to send off by itself since, once there was a connection.
    const did = await cache.match('did').then(r => r?.json()).catch(() => null) || [];
    for (const j of Object.values(p.jobs)) if (did.includes(j.id)) delete j.open;
    p.gone = p.gone.filter(g => !did.includes(g.id));
    await Promise.all([cache.delete('did'), cache.delete('unsent')]);
    const keep = () => write({ ...read(), jobs: p.jobs, gone: p.gone, endpoint: p.endpoint });
    const wanted = new Map(jobs.map(j => [j.key, j]));
    for (const [k, old] of Object.entries(p.jobs)) {
      const j = wanted.get(k);
      // Asked again under the same name, a single one can't be booked twice.
      if (j && !fresh && sig(j) === old.sig && !worn(old, j, now) && !(old.open && j.sig && navigator.onLine !== false)) continue;
      delete p.jobs[k];
      if (!(Number(old.sig) < now)) p.gone.push({ id: old.id, until: Number(old.sig) || 0 });
    }
    p.gone = p.gone.filter(g => !g.until || g.until > now).slice(-300);
    // Soonest first. What's new goes before what's cancelled: sw.js can tell when an old one turns up.
    const needed = jobs.filter(j => (!p.jobs[j.key] || p.jobs[j.key].open) && !(j.at <= now)).sort((a, b) => (a.at || 0) - (b.at || 0));
    const count = () => { for (const [k, j] of Object.entries(p.jobs)) if (words[k]?.next) j.many = true; else delete j.many; };
    count(); keep();
    let trouble;
    if (needed.length) {
      try {
        sub ||= await subscribe();
        p.endpoint = sub.endpoint;
        // Written down before asking, so an answer that never comes back can't leave one nobody knows about.
        for (const j of needed) p.jobs[j.key] ||= { sig: sig(j), id: `c:jt-${crypto.randomUUID()}`, on: now, open: true };
        count(); keep();
      } catch (e) { trouble = e; }
    }
    await cache.put('ids', Response.json(Object.fromEntries(Object.entries(p.jobs).map(([k, j]) => [k, j.id]))));
    const off = navigator.onLine === false && (needed.length || p.gone.length) ? fail('offline') : null;
    if (off) { await leave(cache, needed, p, sub); throw off; }
    if (needed.length && !trouble) trouble = await each(needed, async j => {
      const { open, ...job } = p.jobs[j.key], { id } = await call('POST', { ...j, id: job.id.slice(5), sub });
      p.jobs[j.key] = { ...job, id };
      keep();
    });
    const stuck = await each([...p.gone], async g => { await call('DELETE', { id: g.id }); p.gone = p.gone.filter(x => x !== g); keep(); });
    if (trouble || stuck) { await leave(cache, needed, p, sub); throw trouble || stuck; }
  }
  // Leaves what couldn't be sent for sw.js, which the browser wakes when there's a connection, even with the app closed. (Not on iPhone or in Firefox.)
  async function leave(cache, needed, p, sub) {
    const book = sub ? needed.filter(j => p.jobs[j.key]?.open).map(j => ({ ...j, id: p.jobs[j.key].id.slice(5), sub })) : [];
    await cache.put('unsent', Response.json({ book, cancel: p.gone.map(g => g.id) }));
    try { await (await navigator.serviceWorker.ready).sync?.register('remind'); } catch {}
  }
  /* For sync.js, so that something finished on one device stops ringing on the others. The names of bookings are shared, never through our server. */
  // One that speaks for several has a + in front. Versions that don't know about those leave it alone.
  const rings = () => Object.fromEntries(Object.entries(read().jobs).filter(([k, j]) => /^(i|f[12]|n\d+)-/.test(k) && !j.open).map(([k, j]) => [j.many ? `+${k}` : k, { id: j.id, at: Number(j.sig) }]));
  // Cancels bookings of another device. Returns those that worked.
  async function cut(ids) { const done = []; await each(ids, async id => { await call('DELETE', { id }); done.push(id); }); return done; }
  // Another device cancelled these. Any that are wanted after all are booked again.
  const lost = ids => {
    const has = () => Object.values(read().jobs).some(j => ids.includes(j.id));
    if (!has()) return;
    const drop = async () => { const p = read(); for (const [k, j] of Object.entries(p.jobs)) if (ids.includes(j.id)) delete p.jobs[k]; write(p); };
    queue = queue.catch(() => {}).then(() => navigator.locks ? navigator.locks.request(KEY, drop) : drop());
    if (latest) sync(latest.jobs, latest.words).catch(() => {});
  };
  // Buttons pressed on a notification, which sw.js has dealt with as far as it can. `apply` makes the changes to the list.
  function presses(apply) {
    const run = async () => {
      const box = await caches.open('reminders'), found = [];
      for (const k of await box.keys()) if (/\/press-[^/]+$/.test(k.url)) found.push({ k, ...await (await box.match(k)).json() });
      if (!found.length) return;
      found.sort((a, b) => a.on - b.on);
      // What sw.js booked is taken over under the same names, so it isn't booked twice.
      const p = read();
      for (const x of found) for (const j of x.book) {
        const old = p.jobs[j.key], id = `c:jt-${j.id}`;
        if (old && old.id !== id && Number(old.sig) > Date.now()) p.gone.push({ id: old.id, until: Number(old.sig) });
        p.jobs[j.key] = { sig: String(j.at), id, on: x.on, open: true };
      }
      write(p);
      apply(found);
      await Promise.all(found.map(x => box.delete(x.k)));
    };
    return queue = queue.catch(() => {}).then(() => navigator.locks ? navigator.locks.request(KEY, run) : run());
  }
  // One that never got booked, with the app still open when its time comes: shown from here instead.
  const shown = new Set();
  setInterval(() => {
    if (!latest || !isOn()) return;
    const now = Date.now(), p = read();
    for (const j of latest.jobs) {
      const old = p.jobs[j.key], name = `${j.key}@${j.at}`;
      if (!(j.at < now - 15e3) || j.at < now - 6e5 || shown.has(name) || (old && !old.open && old.sig === sig(j))) continue;
      shown.add(name);
      navigator.serviceWorker.ready.then(r => r.active?.postMessage({ show: j.key, at: j.at })).catch(() => {});
    }
  }, 5000);

  // Takes down a notification that has been dealt with.
  const clear = async tag => {
    try { for (const n of await (await navigator.serviceWorker.ready).getNotifications({ tag })) n.close(); } catch {}
  };

  // Three notifications by three routes, to find out where things stop: from this device, straight from the server, and through the scheduler.
  // sw.js reports each push that gets here, even if the device then hides it.
  async function test(say) {
    const got = new Set(), hear = e => { if (e.data?.arrived) got.add(e.data.arrived); };
    navigator.serviceWorker.addEventListener('message', hear);
    try {
      const reg = await navigator.serviceWorker.ready;
      await reg.update().catch(() => {});
      await (await reg.pushManager.getSubscription())?.unsubscribe(); // a fresh sign-up, in case the old one went bad
      const sub = await subscribe();
      let shown = true;
      try { await reg.showNotification('Test 1 of 3', { body: 'From this device.', tag: 'test1', icon: 'icons/ko-icon-192.png' }); } catch { shown = false; }
      say('Sending three tests. Keep this open for up to 30 seconds…');
      const direct = await call('POST', { key: 'testnow', sub });
      let queued = true;
      try { await call('POST', { key: 'test', at: Date.now() + 5e3, sub }); } catch { queued = false; }
      for (let n = 0; n < 25 && !(got.has('test') && got.has('testnow')); n++) await new Promise(r => setTimeout(r, 1000));
      return { shown, direct: got.has('testnow'), code: direct.sent || direct.failed, sent: !!direct.sent, queued, scheduled: got.has('test') };
    } finally { navigator.serviceWorker.removeEventListener('message', hear); }
  }
  root.Remind = { unblock, presses, rings, cut, lost, enable, isOn, sync, test, clear };
})(globalThis);
