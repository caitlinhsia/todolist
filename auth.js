// Google sign-in, as the page sees it. Signing in is always optional.
(root => {
  const KEY = 'just-this-google', NAMES = ['classroom', 'calendar', 'gmail', 'sync'];
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const write = p => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {} };
  const fail = why => Object.assign(new Error(why), { why });
  const watchers = new Set(), tell = () => watchers.forEach(f => f());
  let key = null, asking = null;

  // Back from Google: 'ok', 'partly' (a box was unticked), 'cancelled', 'blocked' (by a school), 'setup' or 'error'.
  const here = new URL(location.href), result = here.searchParams.get('google');
  if (result) { here.searchParams.delete('google'); history.replaceState(history.state, '', here); }

  async function call(path, body = {}) {
    let r;
    try { r = await fetch(`api/auth/${path}`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }); }
    catch { throw fail('offline'); }
    const b = await r.json().catch(() => ({}));
    if (!r.ok) throw fail(r.status === 503 ? 'setup' : r.status === 401 ? 'signed-out' : 'server');
    return b;
  }
  // A working key, or an error whose `why` is 'signed-out', 'offline', 'setup' or 'server'.
  async function token(renew) {
    if (!renew && key && key.until > Date.now()) return key.value;
    return asking ||= call('token').then(b => {
      key = { value: b.token, until: Date.now() + (b.seconds - 120) * 1000 };
      write({ user: b.user, services: b.services, expired: false });
      tell();
      return key.value;
    }, e => {
      if (e.why === 'signed-out') { key = null; const p = read(); if (p.user) { write({ ...p, expired: true }); tell(); } }
      throw e;
    }).finally(() => { asking = null; });
  }
  const go = names => { location.href = `api/auth/start?add=${names.filter(n => NAMES.includes(n)).join(',')}`; };

  // Whether the server has been set up for Google. Remembered, so the buttons don't flicker in on every visit.
  const SET = 'just-this-google-ready';
  let set = false;
  try { set = localStorage.getItem(SET) === '1'; } catch {}
  async function check() {
    let now;
    try { const r = await fetch('api/auth/token'); if (!r.ok) return; now = !!(await r.json()).ready; } catch { return; } // offline: keep what we knew
    if (now === set) return;
    set = now;
    try { localStorage.setItem(SET, now ? '1' : ''); } catch {}
    tell();
  }

  root.Auth = {
    result,
    available: () => set || !!read().user,
    // What to show as connectable. Gmail is built but held back: see GOOGLE.md.
    offered: ['classroom', 'calendar', 'sync'],
    // { name, email, id }, or null. Known straight away, even offline.
    user: () => read().user || null,
    has: name => (read().services || []).includes(name),
    // True when Google wants the person to sign in again.
    expired: () => !!read().expired,
    signIn: (...names) => go(names.length ? names : read().services || []),
    connect: (...names) => go([...(read().services || []), ...names]),
    async disconnect(name) { const { services } = await call('leave', { service: name }); key = null; const p = read(); write({ ...p, services }); tell(); },
    async signOut({ everywhere = false } = {}) { await call('leave', { everywhere }); key = null; write({}); tell(); },
    token,
    // Call once when the page opens.
    async start() { check(); if (result === 'ok' || result === 'partly' || (read().user && !read().expired)) await token().catch(() => {}); return read().user || null; },
    onChange(f) { watchers.add(f); return () => watchers.delete(f); }
  };
})(globalThis);
