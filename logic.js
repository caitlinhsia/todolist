// The rules of the app, with no page code in here, so they can be tested with `node --test`.
(root => {
  const DAY = 864e5, MAX_TODAY = 3, REST_DAYS = 30;
  const STATES = ['inbox', 'today', 'later', 'note', 'done'];
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  // The day turns over at 4am, so a late night doesn't wipe the plan at midnight.
  const dayOf = now => ymd(new Date(now - 4 * 36e5));
  const addDays = (now, n) => { const d = new Date(now); d.setDate(d.getDate() + n); return ymd(d); };
  let n = 0;
  const newId = now => now.toString(36) + '-' + (n++).toString(36) + Math.random().toString(36).slice(2, 6);

  const empty = now => ({ v: 1, day: dayOf(now), seen: now, items: [], focus: null, mins: 15, sound: true, draft: '' });

  // Accepts anything (old saves, pasted backups) and returns a state that is safe to use, or null.
  function clean(raw, now) {
    if (!raw || !Array.isArray(raw.items)) return null;
    const num = (x, d) => Number.isFinite(x) ? x : d, str = x => typeof x === 'string' ? x : '';
    const s = empty(now), ids = new Set();
    for (const r of raw.items) {
      if (!r || !str(r.text).trim()) continue;
      let id = str(r.id) || newId(now);
      if (ids.has(id)) id = newId(now);
      ids.add(id);
      s.items.push({
        id, text: r.text, step: str(r.step), left: str(r.left),
        state: STATES.includes(r.state) ? r.state : 'inbox',
        due: /^\d{4}-\d\d-\d\d$/.test(r.due) ? r.due : '',
        made: num(r.made, now), touched: num(r.touched, now),
        doneAt: r.state === 'done' ? num(r.doneAt, now) : 0,
        spent: Math.max(0, num(r.spent, 0)), carried: !!r.carried
      });
    }
    s.day = str(raw.day) || s.day;
    s.seen = num(raw.seen, now);
    s.mins = Math.min(60, Math.max(1, num(raw.mins, 15)));
    s.sound = raw.sound !== false;
    s.draft = str(raw.draft);
    const f = raw.focus;
    if (f && s.items.some(i => i.id === f.id && i.state === 'today') && num(f.total, 0) > 0)
      s.focus = { id: f.id, total: f.total, used: Math.max(0, num(f.used, 0)), since: Number.isFinite(f.since) ? f.since : null };
    return s;
  }

  const get = (s, id) => s.items.find(i => i.id === id);
  const inState = (s, st) => s.items.filter(i => i.state === st);

  // One line, one thought. Bullets and numbering from pasted lists are dropped.
  function add(s, text, now) {
    const made = text.split('\n')
      .map(l => l.replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+)?(?:\[[ xX]?\]\s*)?/, '').trim())
      .filter(Boolean)
      .map(t => ({ id: newId(now), text: t, step: '', left: '', state: 'inbox', due: '', made: now, touched: now, doneAt: 0, spent: 0, carried: false }));
    s.items.push(...made);
    return made;
  }

  // Returns false when today is already full.
  function move(s, id, state, now) {
    const i = get(s, id);
    if (!i) return false;
    if (state === 'today' && i.state !== 'today' && inState(s, 'today').length >= MAX_TODAY) return false;
    if (s.focus?.id === id && state !== 'today') stop(s, now);
    i.state = state;
    i.touched = now;
    i.doneAt = state === 'done' ? now : 0;
    i.carried = false;
    if (state === 'today') { s.items.splice(s.items.indexOf(i), 1); s.items.push(i); }
    return true;
  }
  // Puts one of today's things at the front.
  function first(s, id) {
    const i = get(s, id);
    s.items.splice(s.items.indexOf(i), 1);
    s.items.unshift(i);
  }

  // A new day starts clean. Unfinished things go back to Later and are offered first.
  function rollover(s, now) {
    if (s.focus && left(s.focus, now) > 0 && s.focus.since !== null) return false;
    if (s.day === dayOf(now)) return false;
    if (s.focus) stop(s, now);
    for (const i of inState(s, 'today')) { i.state = 'later'; i.carried = true; }
    s.day = dayOf(now);
    return true;
  }

  const dueSoon = (i, now, days = 2) => !!i.due && i.due <= addDays(now, days);
  const resting = (i, now) => i.state === 'later' && !i.due && !i.carried && now - i.touched > REST_DAYS * DAY;

  // What to offer when choosing: dates first, then what was left over, then the newest.
  function suggest(s, now) {
    const rank = i => dueSoon(i, now) ? 0 : i.carried ? 1 : 2;
    return s.items.filter(i => (i.state === 'inbox' || i.state === 'later') && !resting(i, now))
      .sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? a.due.localeCompare(b.due) : 0) || b.touched - a.touched);
  }
  function pickForMe(s, now, rnd = Math.random) {
    const all = suggest(s, now);
    if (!all.length) return null;
    return dueSoon(all[0], now) || all[0].carried ? all[0] : all[Math.floor(rnd() * all.length)];
  }

  const used = (f, now) => Math.min(f.total, f.used + (f.since === null ? 0 : Math.max(0, now - f.since)));
  const left = (f, now) => f.total - used(f, now);
  function start(s, id, mins, now) {
    if (s.focus) stop(s, now);
    first(s, id);
    get(s, id).touched = now;
    s.focus = { id, total: mins * 6e4, used: 0, since: now };
  }
  function pause(s, now) {
    const f = s.focus;
    if (f.since === null) f.since = now;
    else { f.used = used(f, now); f.since = null; }
  }
  function stop(s, now) {
    if (!s.focus) return;
    const i = get(s, s.focus.id);
    if (i) i.spent += used(s.focus, now);
    s.focus = null;
  }

  const api = { DAY, MAX_TODAY, ymd, dayOf, addDays, empty, clean, get, inState, add, move, first, rollover, dueSoon, resting, suggest, pickForMe, used, left, start, pause, stop };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(globalThis);
