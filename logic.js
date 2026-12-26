// The rules of the app, with no page code in here, so they can be tested with `node --test`.
(root => {
  const DAY = 864e5, MAX_TODAY = 3, REST_DAYS = 30, MIN = 6e4;
  // Minutes after a reminder to check in again, if the thing hasn't been started.
  const FOLLOW = [10, 25];
  const SCENES = ['sea', 'pond', 'peak'];
  const STATES = ['inbox', 'today', 'later', 'note', 'done'];
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  // The day turns over at 4am, so a late night doesn't wipe the plan at midnight.
  const dayOf = now => ymd(new Date(now - 4 * 36e5));
  const addDays = (now, n) => { const d = new Date(now); d.setDate(d.getDate() + n); return ymd(d); };
  let n = 0;
  const newId = now => now.toString(36) + '-' + (n++).toString(36) + Math.random().toString(36).slice(2, 6);

  const empty = now => ({ v: 1, day: dayOf(now), seen: now, items: [], focus: null, mins: 15, sound: true, nudge: '', draft: '', follow: true, blunt: true, midway: false, auto: true, buzz: 0, every: 0, from: '09:00', to: '21:00', scene: 'sea', still: false, ambient: true, name: '' });

  // Accepts anything (old saves, pasted backups) and returns a state that is safe to use, or null.
  function clean(raw, now) {
    if (!raw || !Array.isArray(raw.items)) return null;
    const num = (x, d) => Number.isFinite(x) ? x : d, str = x => typeof x === 'string' ? x : '';
    const s = empty(now), ids = new Set();
    for (const r of raw.items) {
      if (!r || !str(r.text).trim()) continue;
      let id = /^[\w-]{1,60}$/.test(r.id) ? r.id : newId(now);
      if (ids.has(id)) id = newId(now);
      ids.add(id);
      s.items.push({
        id, text: r.text, step: str(r.step), left: str(r.left),
        state: STATES.includes(r.state) ? r.state : 'inbox',
        due: /^\d{4}-\d\d-\d\d$/.test(r.due) ? r.due : '',
        remind: Math.max(0, num(r.remind, 0)), follow: !!r.follow,
        made: num(r.made, now), touched: num(r.touched, now),
        doneAt: r.state === 'done' ? num(r.doneAt, now) : 0,
        spent: Math.max(0, num(r.spent, 0)), carried: !!r.carried
      });
    }
    s.day = str(raw.day) || s.day;
    s.seen = num(raw.seen, now);
    s.mins = Math.min(60, Math.max(1, num(raw.mins, 15)));
    s.sound = raw.sound !== false;
    s.nudge = /^\d\d:\d\d$/.test(raw.nudge) ? raw.nudge : '';
    s.draft = str(raw.draft);
    s.follow = raw.follow !== false;
    s.blunt = raw.blunt !== false;
    s.midway = !!raw.midway;
    s.auto = raw.auto !== false;
    if ([5, 10, 15].includes(raw.buzz)) s.buzz = raw.buzz;
    if ([30, 60, 120].includes(raw.every)) s.every = raw.every;
    for (const k of ['from', 'to']) if (/^([01]\d|2[0-3]):[0-5]\d$/.test(raw[k])) s[k] = raw[k];
    s.scene = SCENES.includes(raw.scene) ? raw.scene : 'sea';
    s.still = !!raw.still;
    s.ambient = raw.ambient !== false;
    s.name = str(raw.name).slice(0, 40);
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
      .map(t => ({ id: newId(now), text: t, step: '', left: '', state: 'inbox', due: '', remind: 0, follow: false, made: now, touched: now, doneAt: 0, spent: 0, carried: false }));
    s.items.push(...made);
    return made;
  }

  // Returns false when today is already full.
  function move(s, id, state, now) {
    const i = get(s, id);
    if (!i) return false;
    if (state === 'today' && i.state !== 'today' && inState(s, 'today').length >= MAX_TODAY) return false;
    if (s.focus?.id === id && state !== 'today') stop(s, now);
    // Put aside: stop checking whether it was started. A time set on something not yet in today is kept.
    if (i.follow && (state === 'note' || (state === 'later' && i.state === 'today'))) i.remind = 0;
    i.state = state;
    i.touched = now;
    i.doneAt = state === 'done' ? now : 0;
    i.carried = false;
    if (state === 'done') i.remind = 0;
    if (state === 'today') { s.items.splice(s.items.indexOf(i), 1); s.items.push(i); }
    return true;
  }
  // Puts one of today's things at the front.
  function first(s, id) {
    const i = get(s, id);
    s.items.splice(s.items.indexOf(i), 1);
    s.items.unshift(i);
  }

  // Makes something the one thing now, even when today is full.
  function bringUp(s, id, now) {
    const today = inState(s, 'today');
    if (get(s, id).state !== 'today' && today.length >= MAX_TODAY) { today.at(-1).state = 'later'; today.at(-1).carried = true; }
    move(s, id, 'today', now);
    first(s, id);
    get(s, id).remind = 0;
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
  const pressing = (i, now) => dueSoon(i, now) || (i.remind > 0 && i.remind <= now);
  const resting = (i, now) => i.state === 'later' && !i.due && !i.remind && !i.carried && now - i.touched > REST_DAYS * DAY;

  // What to offer when choosing: dates and reminders first, then what was left over, then the newest.
  function suggest(s, now) {
    const rank = i => pressing(i, now) ? 0 : i.carried ? 1 : 2;
    return s.items.filter(i => (i.state === 'inbox' || i.state === 'later') && !resting(i, now))
      .sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? a.due.localeCompare(b.due) : 0) || b.touched - a.touched);
  }
  function pickForMe(s, now, rnd = Math.random) {
    const all = suggest(s, now);
    if (!all.length) return null;
    return pressing(all[0], now) || all[0].carried ? all[0] : all[Math.floor(rnd() * all.length)];
  }

  const used = (f, now) => Math.min(f.total, f.used + (f.since === null ? 0 : Math.max(0, now - f.since)));
  const left = (f, now) => f.total - used(f, now);
  function start(s, id, mins, now) {
    if (s.focus) stop(s, now);
    first(s, id);
    get(s, id).touched = now;
    get(s, id).remind = 0;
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

  // Ready-made times, so nobody has to work one out.
  function times(i, now) {
    const at = (days, h) => { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(h, 0, 0, 0); return d.getTime(); };
    const out = [['In 10 minutes', now + 6e5], ['In an hour', now + 36e5]];
    if (new Date(now).getHours() < 17) out.push(['This evening', at(0, 18)]);
    out.push(['Tomorrow morning', at(1, 9)]);
    if (i.due) { const [y, m, d] = i.due.split('-').map(Number), t = new Date(y, m - 1, d, 9).getTime(); if (t > at(1, 9)) out.push(['The morning of its date', t]); }
    return out;
  }
  // What a check-in says. n is 0 at the chosen time, then 1 and 2 for the follow-ups.
  function checkIn(i, n, blunt) {
    const lines = blunt
      ? ['Time to start. Go.', 'Hey! No more procrastinating. Start now.', 'Last check-in. Start 5 minutes, or pick a new time.']
      : ['Time to start, if you’re ready.', 'Want to do just 5 minutes?', 'Last check-in. 5 minutes now, or a new time?'];
    return i.step ? `${lines[n]} First: ${i.step}` : lines[n];
  }
  const idOf = key => /^(?:i|f[12])-(.+)$/.exec(key)?.[1] || '';

  // The notifications that should exist right now, and the words for each.
  function notices(s, now, tz) {
    const jobs = [], words = {};
    for (const i of s.items) if (i.remind && i.state !== 'done') {
      const key = 'i-' + i.id;
      words[key] = { title: i.text, body: i.follow ? checkIn(i, 0, s.blunt) : i.step ? `First: ${i.step}` : 'You asked for a reminder.', stay: i.follow };
      if (i.remind > now) jobs.push({ key, at: i.remind });
      // Starting it, finishing it or picking a new time changes i.remind, which cancels these.
      if (i.follow) FOLLOW.forEach((mins, k) => {
        const key = `f${k + 1}-${i.id}`, at = i.remind + mins * MIN;
        words[key] = { title: i.text, body: checkIn(i, k + 1, s.blunt), stay: true };
        if (at > now) jobs.push({ key, at });
      });
    }
    if (s.focus && s.focus.since !== null) {
      words.timer = { title: 'Time’s up', body: get(s, s.focus.id).text };
      if (left(s.focus, now) > 0) jobs.push({ key: 'timer', at: s.focus.since + s.focus.total - s.focus.used });
      if (s.midway && s.focus.total >= 10 * MIN) {
        const at = s.focus.since + s.focus.total / 2 - s.focus.used;
        words.mid = { title: 'Still on it?', body: `${get(s, s.focus.id).text}. If you drifted off, just come back.` };
        if (at > now) jobs.push({ key: 'mid', at });
      }
    }
    if (s.nudge) { jobs.push({ key: 'daily', time: s.nudge, tz, sig: `daily ${s.nudge} ${tz}` }); words.daily = { title: 'What would help today?', body: 'Pick one thing. One is plenty.' }; }
    if (s.every) {
      // Starts counting again from when the timer ends, so it stays quiet during one and just after.
      const f = s.focus, after = f && f.since !== null ? f.since + f.total - f.used : 0, top = inState(s, 'today')[0];
      jobs.push({ key: 'work', every: s.every, from: s.from, to: s.to, tz, after, sig: `work ${s.every} ${s.from} ${s.to} ${tz} ${after}` });
      words.work = { title: top ? top.text : 'Time to get something done', body: s.blunt ? 'Hey! Back to work. Just start 5 minutes.' : 'Got 5 minutes for this?', start: !!top };
    }
    return { jobs, words };
  }

  const api = { DAY, MAX_TODAY, ymd, dayOf, addDays, empty, clean, get, inState, add, move, first, rollover, dueSoon, pressing, resting, bringUp, times, checkIn, idOf, notices, suggest, pickForMe, used, left, start, pause, stop };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(globalThis);
