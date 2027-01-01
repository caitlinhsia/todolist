// Routines: short lists done the same way each time, one step on screen at a time.
// Kept as s.routines = [{ id, text, steps: [{ text, mins? }] }]. The one under way is s.run, on this device only, and only for today.
(root => {
  const MOST = 40, LONGEST = 180, MIN = 6e4;
  const str = x => typeof x === 'string' ? x : '';
  const step = (text, mins) => ({ text, ...(Number.isInteger(mins) && mins > 0 && mins <= LONGEST && { mins }) });

  // How long: "3 min", "1.5 hours", "1 hr 30 min", "half an hour". At the end of a step, or in front of it.
  const LONG = '(?:(\\d{1,2}(?:\\.\\d{1,2})?|half an|an)[ -]*(?:hours?|hrs?|h)(?:\\s*(?:and )?(\\d{1,2}) ?(?:minutes?|mins?|m))?|(\\d{1,3})[ -]*(?:minutes?|mins?))';
  const LAST = new RegExp(`^(.*?\\S)[\\s,(–-]+${LONG}\\)?\\.?$`, 'i'), FIRST = new RegExp(`^${LONG}[\\s:–-]+(?:of )?(?!(?:before|after|early|earlier|late|later|until|till|to|from|each|every|per|or|and|max|rule|left)\\b)([\\p{L}\\d].*)$`, 'iu');
  const mins = (h, m, only) => Math.round(only ? +only : (/half/i.test(h) ? .5 : /an/i.test(h) ? 1 : +h) * 60 + +(m || 0));
  function timed(t) {
    const x = t.replace(/\d+\s*(?:-|–|to|or)\s*(?=\d+ ?(?:minutes?|mins?)\)?\.?$)/i, ''), a = x.match(LAST), b = !a && t.match(FIRST); // "2-3 min" gets the longer one
    const n = a ? mins(...a.slice(2)) : b ? mins(...b.slice(1, 4)) : 0, name = a ? a[1].replace(/(?:\s+for)?(?:\s+about)?$/i, '') : b && b[4][0].toUpperCase() + b[4].slice(1);
    return n > 0 && n <= LONGEST && name && !/\b(?:every|each|last|first|next)$/i.test(name) ? step(name, n) : step(t);
  }
  // One step per line. "Brush teeth 3 min" gets a countdown. Bullets and numbers from a pasted list are dropped.
  function read(text) {
    return str(text).split('\n').map(line => timed(line.replace(/^\s*(?:[-*•–]\s+|\d{1,2}[.)]\s+)/, '').trim().slice(0, 200))).filter(x => x.text).slice(0, MOST);
  }
  const write = steps => steps.map(x => x.text + (x.mins ? ` ${x.mins} min` : '')).join('\n');

  // Accepts anything. Returns null if there never were any; an empty list means the last one was deleted on purpose.
  function tidy(raw) {
    if (!Array.isArray(raw)) return null;
    const ids = new Set(), out = [];
    for (const r of raw) {
      if (!r || !/^[\w-]{1,60}$/.test(r.id) || r.id === '__proto__' || ids.has(r.id) || !Array.isArray(r.steps)) continue;
      const text = str(r.text).trim().slice(0, 60), steps = r.steps.filter(x => str(x?.text).trim()).slice(0, MOST).map(x => step(x.text.trim(), x.mins));
      if (!text || !steps.length) continue;
      ids.add(r.id); out.push({ id: r.id, text, steps });
    }
    return out;
  }
  // Left halfway, it waits until the day is over.
  function under(run, list, day) {
    const r = run && run.day === day && list?.find(x => x.id === run.id);
    if (!r || !Number.isInteger(run.n) || run.n < 0) return null;
    return { id: r.id, day, n: Math.min(run.n, r.steps.length - 1), used: Number.isFinite(run.used) ? Math.max(0, run.used) : 0, since: Number.isFinite(run.since) ? run.since : null };
  }

  const find = (s, id) => s.routines?.find(r => r.id === id);
  // Lists are replaced, never changed in place, because Undo and syncing keep the old ones.
  function save(s, r) { const list = s.routines || []; s.routines = list.some(x => x.id === r.id) ? list.map(x => x.id === r.id ? r : x) : [...list, r]; }
  function remove(s, id) { s.routines = (s.routines || []).filter(r => r.id !== id); if (s.run?.id === id) delete s.run; if (s.ran?.[id]) { const { [id]: _, ...ran } = s.ran; s.ran = ran; } }
  const start = (s, id, day, now) => { const d = new Date(now); s.run = { id, day, n: 0, used: 0, since: now }; s.ran = { ...s.ran, [id]: { day, at: d.getHours() * 60 + d.getMinutes() } }; };
  // When each was last started: its day, and the minute of it. On this device only, and never shown.
  function times(raw, list) {
    const out = {};
    for (const { id } of list) { const x = raw && Object.hasOwn(raw, id) && raw[id]; if (x && typeof x.day === 'string' && Number.isInteger(x.at) && x.at >= 0 && x.at < 1440) out[id] = { day: x.day, at: x.at }; }
    return Object.keys(out).length ? out : null;
  }
  // The one that's usually started around now, if it hasn't been today. One that's not been used for two weeks isn't offered any more.
  const NEAR = 120, RECENT = 14 * 864e5;
  function due(s, day, now) {
    const d = new Date(now), at = d.getHours() * 60 + d.getMinutes(), off = r => { const x = Math.abs(s.ran[r.id].at - at); return Math.min(x, 1440 - x); };
    return (s.routines || []).filter(r => s.ran?.[r.id] && s.ran[r.id].day !== day && Date.parse(day) - Date.parse(s.ran[r.id].day) <= RECENT && off(r) <= NEAR).sort((a, b) => off(a) - off(b))[0] || null;
  }
  // On to another step. Returns false when that was the last one.
  function go(s, by, now) {
    const n = s.run.n + by;
    if (n >= find(s, s.run.id).steps.length) { delete s.run; return false; }
    s.run = { ...s.run, n: Math.max(0, n), used: 0, since: now };
    return true;
  }
  // The whole of it goes in Done, as one thing.
  const finished = (s, name, now) => { for (const i of root.Logic.add(s, name, now)) Object.assign(i, { state: 'done', doneAt: now }); };
  const used = (run, now) => run.used + (run.since === null ? 0 : Math.max(0, now - run.since));
  const pause = (s, now) => { s.run = { ...s.run, used: used(s.run, now), since: null }; };
  // If the app was closed in the middle, the time away doesn't count.
  const resume = (s, now) => { s.run = { ...s.run, since: now }; };
  const left = (s, now) => { const m = find(s, s.run.id).steps[s.run.n].mins; return m ? Math.max(0, m * MIN - used(s.run, now)) : null; };

  // Ready to add. The words are chosen so that every step finds a picture.
  const EXAMPLES = [
    ['Morning', 'Drink some water\nWash face and brush teeth 5 min\nGet dressed 5 min\nEat something 15 min\nBag, keys, phone'],
    ['Homework', 'Put my phone in another room\nGet water\nOpen the book for what’s due first\nDo the easiest homework 10 min\nWrite down where to start next'],
    ['Before bed', 'Plug in my phone\nPut out tomorrow’s clothes\nPack my bag 5 min\nBrush teeth 3 min\nLights out']
  ];

  const pure = { EXAMPLES, times, due, read, write, tidy, under, find, save, remove, start, go, used, pause, resume, left };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  /* The pages. A is what app.js lends: its state, and its own ways of drawing and saving. */
  const sheet = document.getElementById('sheet'), $ = id => document.getElementById(id);
  let A, showing = false, ended = '', rung = '', tapped = 0;
  const half = root.Voice.halfway();
  const today = () => root.Logic.dayOf(Date.now());
  // One that's on screen when the day turns, at 4am, carries on. One left open overnight doesn't.
  const LATE = 120 * MIN;
  function active() {
    const s = A.s(), day = today();
    if (showing && !ended && s.run && s.run.day !== day && s.run.since !== null && Date.now() - s.run.since < LATE) s.run = { ...s.run, day };
    return under(s.run, s.routines, day);
  }
  const count = r => `${r.steps.length} step${r.steps.length === 1 ? '' : 's'}`;

  // How far along, without reading: what's behind you is filled in, and where you are is outlined. Skipped steps look the same as done ones.
  const bars = (r, n) => `<span class="r-bars" aria-hidden="true">${r.steps.map((x, k) => `<i${k < n ? ' class="did"' : k === n ? ' class="on"' : ''}></i>`).join('')}</span>`;

  // The one line on the To do tab.
  function line() {
    const s = A.s(), run = active(), r = run && find(s, run.id), names = (s.routines || []).map(x => x.text).join(', ');
    return r ? `<div class="r-line"><span class="item">${A.esc(r.text)}<small>Step ${run.n + 1} of ${r.steps.length}</small>${bars(r, run.n)}</span><button class="quiet" data-a="routine-end">Not today</button><button class="line" id="r-open" data-a="routine-on" aria-label="Carry on: ${A.esc(r.text)}">Carry on</button></div>`
      : `<div class="r-line"><button class="item" id="r-open" data-a="routines" aria-haspopup="dialog"><span>Routines</span><small>${A.esc(names || 'The same few steps, one at a time')}</small></button><b aria-hidden="true">Open</b></div>`;
  }

  // On Home: the one that was put down, or the one usually done around now.
  function offer() {
    if (active()) return `<section class="part">${line()}</section>`;
    const r = due(A.s(), today(), Date.now());
    return r ? `<section class="part"><div class="r-line"><span class="item">${A.esc(r.text)}<small>${count(r)}</small></span><button class="line" data-a="routine-start" data-rid="${r.id}" aria-label="Start ${A.esc(r.text)}">Start</button></div></section>` : '';
  }
  // The screen stays on while a step is showing, so there's nothing to unlock with wet hands. Not for long after the last press.
  const AWAKE = 15 * MIN;
  let lamp = null, dim = 0;
  function light(on) {
    clearTimeout(dim);
    if (!on || document.hidden) { lamp?.then(l => l?.release()).catch(() => {}); lamp = null; return; }
    dim = setTimeout(light, AWAKE, false);
    lamp ||= navigator.wakeLock?.request('screen').then(l => { l.addEventListener('release', () => { lamp = null; }); return l; }).catch(() => { lamp = null; }) || null;
  }
  document.addEventListener('visibilitychange', () => { if (showing && !ended) light(!document.hidden); });
  // One step, over the scene, in the place of the list.
  const face = ms => { const over = ms <= 0; return `<p class="ends">${over ? 'No rush' : ''}</p>`; };
  function screen() {
    if (ended) return `<section class="band now going run"><div class="task"><p>${A.esc(ended)}</p><h1 tabindex="-1">All done</h1><p>It’ll be on Home around this time tomorrow.</p><div class="row"><button class="main" data-a="routine-leave">Back to my list</button></div></div></section>`;
    const s = A.s(), run = showing && active();
    if (!run) { showing = false; return ''; }
    const r = find(s, run.id), x = r.steps[run.n], ms = left({ ...s, run }, Date.now());
    return `<section class="band now going run${ms === null ? '' : ' timed'}">
      ${ms === null ? '' : `<div class="clock">${A.dial(ms, 1 - ms / (x.mins * MIN), face(ms))}</div>`}
      <div class="task"><p>${A.esc(r.text)}, step ${run.n + 1} of ${r.steps.length}</p>${bars(r, run.n)}<h1 tabindex="-1">${root.Pictures.draw(x.text)}${A.esc(x.text)}</h1>
        <div class="row"><button class="main" data-a="routine-next" data-done="1">Done</button></div>
        <div class="row"><button class="quiet" data-a="routine-next">Skip</button>${run.n ? '<button class="quiet" data-a="routine-back">Back a step</button>' : ''}<button class="quiet" data-a="routine-leave">Stop for now</button></div>${A.soon()}</div></section>`;
  }
  // Each step out loud, if that's on. The first one comes with the routine's name.
  function speak() {
    const run = active(), r = run && find(A.s(), run.id), x = r?.steps[run.n];
    if (x) A.say([!run.n && r.text, x.text, x.mins && root.Voice.minutes(x.mins)]);
  }
  // Once a second, from app.js.
  function tick() {
    const run = showing && !ended && active(), dial = run && document.querySelector('.run .dial');
    if (run) { A.warn(); if (!sheet.open && !!A.soon() !== !!$('ahead')) A.render(); } // the bus, while getting ready
    if (!dial?.isConnected) return;
    const s = { ...A.s(), run }, ms = left(s, Date.now()), e = dial.querySelector('.time'), n = String(Math.ceil(ms / 1000)), key = `${run.id} ${run.n}`;
    if (ms === null || e.dataset.n === n) return;
    const all = find(s, run.id).steps[run.n].mins * MIN;
    A.paint(e, dial, ms, 1 - ms / all);
    if (half(key, all - ms, all)) A.say(['Halfway']);
    if (ms <= 0 && rung !== key) { rung = key; A.play('timeup'); A.say(['Time’s up'], true); dial.querySelector('.ends').outerHTML = face(0); }
  }
  // Going to another screen keeps the place. True if there was something to put down.
  function leave() {
    const was = showing && !ended && active();
    showing = false; ended = ''; light(false);
    if (was) { pause(A.s(), Date.now()); A.hush(); }
    return !!was;
  }
  const show = fn => { showing = true; ended = ''; rung = ''; if (sheet.open) sheet.close(); A.here(); A.change(fn); light(true); top(); speak(); };
  const top = () => { scrollTo(0, 0); document.querySelector('#view h1')?.focus({ preventScroll: true }); };

  /* The sheets */
  function all() {
    unhalf(); // saved, or cancelled
    const mine = A.s().routines || [], names = new Set(mine.map(r => r.text)), more = EXAMPLES.map((x, k) => [...x, k]).filter(x => !names.has(x[0]));
    const ideas = `${more.length ? `<ul class="r-list">${more.map(([name, , k]) => `<li><button type="button" class="item" data-a="routine-edit" data-k="${k}">${name}<small>${A.esc(read(EXAMPLES[k][1]).slice(0, 2).map(x => x.text).join(', '))}…</small></button><button type="button" class="line" data-a="routine-add" data-k="${k}" aria-label="Start ${name}">Start</button></li>`).join('')}</ul>` : ''}<div class="row"><button type="button" class="line" data-a="routine-edit">Make my own</button></div>`;
    A.open(`<div class="stackup"><h1 tabindex="-1" autofocus>Routines</h1>
      ${mine.length ? `<ul class="r-list">${mine.map(r => `<li><button type="button" class="item" data-a="routine-edit" data-rid="${r.id}" aria-label="Edit ${A.esc(r.text)}, ${count(r)}">${A.esc(r.text)}<small>${count(r)}</small></button><button type="button" class="line" id="r-go-${r.id}" data-a="routine-start" data-rid="${r.id}" aria-label="Start ${A.esc(r.text)}">Start</button></li>`).join('')}</ul>` : ''}
      ${mine.length ? `<div class="sets"><details><summary><span>Add a routine<small>${more.length ? `${more.map(x => x[0]).join(', ')} or your own` : 'Make your own'}</small></span></summary>${ideas}</details></div>` : ideas}
      <button type="button" class="quiet back" data-a="close">Close</button></div>`);
  }
  // What's half typed in the form waits for it to be opened again, if the page went away or there were no steps to save yet.
  const halfKey = f => `routine ${f.dataset.rid || f.dataset.k}`, unhalf = () => { const f = $('r-form'); if (f) A.half.set(halfKey(f)); };
  sheet.addEventListener('input', e => { const f = e.target.closest('#r-form'); if (f) A.half.set(halfKey(f), { id: f.dataset.nid, name: $('r-name').value, steps: $('r-steps').value }); });
  function recover() {
    for (const [k, x] of Object.entries(A.half.all())) {
      if (!k.startsWith('routine ') || $('r-form')) continue;
      const steps = read(String(x.steps || '')), was = find(A.s(), x.id), text = String(x.name || '').trim().slice(0, 60) || was?.text || 'My routine';
      if (!steps.length) continue;
      if (!was || was.text !== text || write(was.steps) !== write(steps)) A.change(s => save(s, { ...was, id: x.id, text, steps }), `Kept your routine: ${text}`);
      A.half.set(k); // only once it's saved
    }
  }
  function edit(d) {
    const r = d.rid && find(A.s(), d.rid), [name, steps] = r ? [r.text, write(r.steps)] : EXAMPLES[d.k] || ['', ''];
    A.open(`<form id="r-form" data-rid="${r ? r.id : ''}" data-k="${d.k ?? 'new'}" data-nid="${r ? r.id : root.Logic.newId(Date.now())}"><h1 tabindex="-1">${r ? 'Edit routine' : 'New routine'}</h1>
      <label>Name<input id="r-name" value="${A.esc(name)}" maxlength="60" autocomplete="off" placeholder="After school"></label>
      <label>Steps, one on each line<textarea id="r-steps" rows="7" placeholder="Bag down, shoes off&#10;Eat something 10 min">${A.esc(steps)}</textarea></label>
      <p id="r-how" role="status">Add a time, like “5 min”, for a countdown.</p>
      <div class="row">${r ? '<button class="main">Save</button>' : '<button class="main" value="go">Start</button><button class="line">Save</button>'}<button type="button" class="quiet" data-a="routines">Cancel</button>${r ? `<button type="button" class="quiet r-off" data-a="routine-drop" data-rid="${r.id}">Delete</button>` : ''}</div></form>`);
    const x = A.half.get(halfKey($('r-form')));
    if (x) { $('r-name').value = x.name; $('r-steps').value = x.steps; }
    $(name ? 'r-steps' : 'r-name').focus();
    sheet.scrollTop = 0;
  }
  // What's in the form, if it can be kept.
  function kept(f) {
    const steps = read($('r-steps').value), text = $('r-name').value.trim() || (f.dataset.rid ? find(A.s(), f.dataset.rid)?.text : 'My routine');
    return steps.length && text ? { id: f.dataset.nid, text, steps } : null;
  }
  document.addEventListener('submit', e => {
    if (e.target.id !== 'r-form') return;
    e.preventDefault();
    const r = kept(e.target);
    if (!r) { $('r-how').textContent = 'Type at least one step first.'; return $('r-steps').focus(); }
    unhalf();
    e.target.removeAttribute('id'); // saved, so closing has nothing to do
    A.change(s => save(s, r));
    A.play('add');
    if (e.submitter?.value === 'go') actions['routine-start']({ rid: r.id }); else all();
  });
  // Closed with Escape or a tap outside: what was typed is kept, as everywhere else in the app.
  sheet.addEventListener('close', () => {
    const f = !sheet.open && $('r-form');
    if (!f) return;
    if ($('r-name').value === $('r-name').defaultValue && $('r-steps').value === $('r-steps').defaultValue) return unhalf();
    const r = kept(f);
    if (r) { unhalf(); A.change(s => save(s, r), `Saved: ${r.text}`); }
  });

  const actions = {
    routines: all,
    'routine-edit': edit,
    // One tap, and it's kept and under way. A double tap doesn't press whatever comes next.
    'routine-add': d => {
      const x = EXAMPLES[d.k], now = Date.now();
      if (!x || now - tapped < 400) return;
      tapped = now;
      const r = { id: root.Logic.newId(now), text: x[0], steps: read(x[1]) };
      A.change(s => save(s, r)); actions['routine-start']({ rid: r.id });
    },
    'routine-drop': d => { const r = find(A.s(), d.rid); unhalf(); $('r-form')?.removeAttribute('id'); sheet.close(); if (r) A.change(s => remove(s, r.id), `Deleted: ${r.text}`); },
    'routine-start': d => { if (find(A.s(), d.rid)) { show(s => start(s, d.rid, today(), Date.now())); A.play('pick'); } else all(); },
    'routine-on': () => show(s => { if (active()) resume(s, Date.now()); }),
    'routine-end': () => A.change(s => { delete s.run; }, 'Put away'),
    'routine-back': () => show(s => { if (active()) go(s, -1, Date.now()); }),
    // A double tap is one tap, so no step is lost.
    'routine-next': d => {
      const now = Date.now(), run = active();
      if (now - tapped < 300) return;
      tapped = now;
      if (!run) return A.render();
      const name = find(A.s(), run.id).text;
      let more;
      A.change(s => { more = go(s, 1, now); if (!more) { ended = name; finished(s, name, now); } });
      A.play(more ? 'add' : 'done', d.done || !more);
      light(more); if (more) speak(); else { A.glow(); A.say(['All done']); }
      top();
    },
    'routine-leave': () => { if (leave()) A.save(); A.render(true); scrollTo(0, 0); }
  };
  root.Routines = { ...pure, actions, on: active, line, offer, screen, tick, leave, recover, running: () => showing && !ended && !!active(), use: tools => { A = tools; } };
})(globalThis);
