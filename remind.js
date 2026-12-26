// Keeps the server's list of upcoming notifications in step with the app.
// The words of a reminder never leave the device: they wait in a cache that sw.js reads when a push arrives.
(root => {
  const KEY = 'just-this-push';
  const read = () => { try { return { on: false, jobs: {}, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return { on: false, jobs: {} }; } };
  const write = p => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {} };
  const fail = why => Object.assign(new Error(why), { why });
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const isOn = () => read().on && supported() && Notification.permission === 'granted';

  async function call(method, body) {
    let r;
    try { r = await fetch('api/remind', { method, body: JSON.stringify(body), headers: { 'content-type': 'application/json' }, keepalive: true }); }
    catch { throw fail('offline'); }
    if (!r.ok) throw fail(r.status === 503 ? 'setup' : 'server');
    return r.json();
  }
  const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

  async function subscribe() {
    let r;
    try { r = await fetch('api/key'); } catch { throw fail('offline'); }
    if (!r.ok) throw fail('setup');
    const { key } = await r.json();
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(fail('server')), 10000))]);
    let sub = await reg.pushManager.getSubscription();
    if (sub && read().key !== key) { await sub.unsubscribe(); sub = null; }
    try { sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }); }
    catch { throw fail('server'); }
    write({ ...read(), on: true, key });
    return sub;
  }

  // Call from a tap: browsers only show the permission question then.
  async function enable() {
    if (!supported()) throw fail(ios ? 'install' : 'unsupported');
    if (await Notification.requestPermission() !== 'granted') throw fail('blocked');
    await subscribe();
  }

  // jobs: [{ key, at }, or { key, sig, ... } for one that repeats]; words: { key: { title, body } }
  let latest, queue = Promise.resolve();
  function sync(jobs, words) {
    latest = { jobs, words };
    const run = () => navigator.locks ? navigator.locks.request(KEY, work) : work();
    return queue = queue.catch(() => {}).then(run);
  }
  async function work() {
    if (!isOn() || !latest) return;
    const { jobs, words } = latest;
    const cache = await caches.open('reminders');
    await cache.put('words', Response.json(words));
    const p = read(), sig = j => j.sig || String(j.at);
    const stale = Object.keys(p.jobs).filter(k => !jobs.some(j => j.key === k && sig(j) === p.jobs[k].sig));
    const forget = k => { delete p.jobs[k]; write({ ...read(), jobs: p.jobs }); };
    let sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    const fresh = !sub || sub.endpoint !== p.endpoint;
    const drop = fresh ? Object.keys(p.jobs) : stale;
    const needed = jobs.filter(j => fresh || p.jobs[j.key]?.sig !== sig(j));
    if (!drop.length && !needed.length) return;
    let trouble;
    for (const k of drop) {
      if (Number(p.jobs[k].sig) < Date.now()) { forget(k); continue; }
      try { await call('DELETE', { id: p.jobs[k].id }); forget(k); } catch (e) { trouble = e; }
    }
    if (needed.length) {
      sub ||= await subscribe();
      write({ ...read(), endpoint: sub.endpoint });
      for (const j of needed) {
        if (p.jobs[j.key]) continue; // the old one couldn't be cancelled yet
        try { p.jobs[j.key] = { sig: sig(j), id: (await call('POST', { ...j, sub })).id }; write({ ...read(), jobs: p.jobs }); }
        catch (e) { trouble = e; }
      }
    }
    if (trouble) throw trouble;
  }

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
      try { await reg.showNotification('Test 1 of 3', { body: 'From this device.', tag: 'test1', icon: 'icons/icon-192.png' }); } catch { shown = false; }
      say('Sending three tests. Keep this open for up to 30 seconds…');
      const direct = await call('POST', { key: 'testnow', sub });
      let queued = true;
      try { await call('POST', { key: 'test', at: Date.now() + 5e3, sub }); } catch { queued = false; }
      for (let n = 0; n < 25 && !(got.has('test') && got.has('testnow')); n++) await new Promise(r => setTimeout(r, 1000));
      return { shown, direct: got.has('testnow'), code: direct.sent || direct.failed, sent: !!direct.sent, queued, scheduled: got.has('test') };
    } finally { navigator.serviceWorker.removeEventListener('message', hear); }
  }
  root.Remind = { enable, isOn, sync, test, clear };
})(globalThis);
