// On a poor connection some of the files may not arrive. Running without them could mistake a good list for a broken one, so nothing starts: it opens again by itself once, then offers a button.
function missing(names) { return !names.every(n => globalThis[n]); }
function incomplete() {
  globalThis.Held?.stop();
  const AGAIN = 'just-this-again';
  let last = Infinity;
  try { last = +sessionStorage.getItem(AGAIN) || 0; sessionStorage.setItem(AGAIN, Date.now()); } catch {}
  if (Date.now() - last > 6e4) setTimeout(() => location.reload(), 800);
  else document.getElementById('view').innerHTML = '<section class="band"><h1>This didn’t open properly</h1><p>Part of it didn’t arrive. Your list is safe.</p><div class="row"><button class="main" id="again">Try again</button></div></section>', document.getElementById('again').onclick = () => location.reload();
}
if (missing(['Arrange', 'Auth', 'Daylight', 'Float', 'Google', 'Held', 'Ink', 'Keep', 'Lists', 'Logic', 'LookBack', 'Month', 'Motion', 'Notes', 'Pace', 'Pictures', 'QuickAdd', 'Quiet', 'Remind', 'Routines', 'Scene', 'Sounds', 'Stickies', 'Swipe', 'Sync', 'Tally', 'Tide', 'Voice', 'Welcome', 'When'])) { incomplete(); throw Error('Part of the app is missing'); }
{
  const L = Logic, KEY = 'just-this', $ = id => document.getElementById(id);
  const view = $('view'), sheet = $('sheet'), toastBox = $('toast'), box = $('thought');
  const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const clone = o => JSON.parse(JSON.stringify(o));

  let s, tab = 'home', chosen = {}, query = '', welcome = '', undoTo = null, toastTimer, syncTimer, rang = false, rungAt = 0, idle = { id: '', since: 0, told: false }, buzzed = { id: '', n: 0, at: 0 };
  const play = name => { if (s.sound) { Sounds.wake(); Sounds.play(name); } };
  // Out loud, if that's on. After a chime, it waits for the chime.
  const say = (parts, chimed) => { if (s.voice) Voice.say(parts, chimed && s.sound ? 1500 : 0); };

  const DAYOLD = KEY + '-dayold'; // the list as it was when today began
  const stored = key => { try { return localStorage.getItem(key); } catch { return null; } };
  // What's half typed in a box that isn't saved until it's finished: a new sticky note, a thought beside the timer, a routine. Only on this device.
  const typed = {
    all: () => { try { return JSON.parse(localStorage.getItem('just-this-typing')) || {}; } catch { return {}; } },
    get: k => typed.all()[k],
    set: (k, v) => { const x = typed.all(); if (!v && !(k in x)) return; if (v) x[k] = v; else delete x[k]; try { if (Object.keys(x).length) localStorage.setItem('just-this-typing', JSON.stringify(x)); else localStorage.removeItem('just-this-typing'); } catch {} }
  };
  const store = (key, text) => { try { localStorage.setItem(key, text); return true; } catch { return false; } };
  const parse = raw => { try { return L.clean(JSON.parse(raw), Date.now()); } catch { return null; } };
  // The spare copies go before anything new is turned away: the day-old one, then the one from keep.js.
  const makeRoom = (key, text) => [DAYOLD, KEY + '-spare', KEY + '-binned'].some(k => !!stored(k) && (localStorage.removeItem(k), store(key, text)));
  let last = null, base = null; // what storage held when this tab last looked, and the list as it was then
  function load() {
    last = stored(KEY);
    let next = parse(last);
    // A save that can't be read is put aside, never written over, and the day-old copy steps in.
    if (!next && last) { store(KEY + '-broken', last); next = parse(stored(DAYOLD)); }
    base = next && JSON.stringify(L.packed(next));
    return next;
  }
  // Another tab may have saved since, perhaps while this one was asleep. Takes in what it did. True if there was anything.
  function catchUp() {
    const raw = stored(KEY);
    if (raw === last) return false;
    // A tab still running an earlier version leaves out what it doesn't know, such as notes. That's not the same as deleting it.
    const theirs = raw && parse(Keep.mend(raw, base) || raw), from = JSON.parse(base);
    last = raw;
    if (!theirs || !from) return false;
    const onto = x => L.clean(L.join(from, L.packed(theirs), L.packed(x)), Date.now());
    s = onto(s);
    // Undo takes back what was done here, and nothing of theirs.
    if (undoTo) undoTo = onto(undoTo);
    if (before) before.was = onto(before.was);
    base = JSON.stringify(L.packed(theirs));
    return true;
  }
  // While typing, once there's a pause: with a long list, saving at every key makes the keys lag.
  let saveTimer = 0;
  const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(save, 300); };
  // False if there was no room.
  // Once there's something to lose, asks the browser not to clear it when the device runs short of room. Firefox would stop and ask the person, so it isn't asked.
  let guarded = false;
  const safekeep = () => { if (guarded || !s.items.length || /Firefox\//.test(navigator.userAgent)) return; guarded = true; try { navigator.storage?.persist?.().catch(() => {}); } catch {} };
  function save() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    catchUp();
    L.shareOut(s, Date.now());
    const text = JSON.stringify(L.packed(s)), kept = store(KEY, text) || makeRoom(KEY, text);
    if (kept) { last = base = text; safekeep(); }
    else toast('This browser isn’t letting me save. Copy a backup from Settings.');
    clearTimeout(syncTimer);
    syncTimer = setTimeout(sync, 400);
    share(4000);
    return kept;
  }
  // Tells the server about new, changed and cancelled reminders. Anything that fails is tried again, less and less often.
  let warned = false, wait = 0;
  function sync() {
    clearTimeout(syncTimer);
    syncTimer = 0;
    catchUp();
    Sync.mark(s);
    if (!Remind.isOn()) return;
    const { jobs, words } = L.notices(s, Date.now(), Intl.DateTimeFormat().resolvedOptions().timeZone);
    Remind.sync(jobs, words).then(() => { warned = false; wait = 0; }, e => {
      if (!warned) toast(e.why === 'offline' ? 'You’re offline. Reminders will be set when you’re back.' : 'A reminder didn’t get set. Trying again while this is open.');
      warned = true;
      wait = Math.min(3e5, wait * 2 || 1e4);
      if (!syncTimer) syncTimer = setTimeout(sync, wait);
    });
  }
  // Every change goes through here, so every change can be undone.
  // msg can be a function, for words that depend on what changed; it may return [words, extra button].
  function change(fn, msg, ms) {
    catchUp();
    const before = clone(s);
    welcome = '';
    fn(s);
    const kept = save();
    if (kept) globalThis.Binned?.saw(before, s);
    render();
    if (!kept) return; // that warning matters more than what was done
    const [say, extra] = [typeof msg === 'function' ? msg() : msg].flat();
    if (say) toast(say, before, extra, ms); else toast('');
  }
  // Deletes without asking, because Undo is right there. One after another counts as one go, so Undo brings them all back.
  let binned = null; // { was, n }: what Undo goes back to, and how many it brings back
  // day: the one that was open, when it's a later one of a repeat.
  function trash(ids, day = '') {
    const all = ids.map(id => L.get(s, id)).filter(Boolean), going = binned && undoTo && binned.was === undoTo ? binned : null, one = all.length === 1 && !going && all[0];
    if (!all.length) return;
    const n = all.length + (going?.n || 0), rest = one && one.repeat && one.due && one.state !== 'done';
    for (const i of all) Remind.clear('i-' + i.id);
    change(() => { for (const i of all) L.remove(s, i.id); }, rest ? ['Deleted, with its repeats', `<button data-a="justone" data-k="${esc(one.id)}" data-day="${day}">${day ? `Just ${esc(shortDay(day))}` : 'Just this one'}</button>`] : n > 1 ? `${n} deleted` : 'Deleted');
    if (!undoTo) return; // it couldn't be saved, and that's what is being said
    if (going) undoTo = going.was;
    binned = { was: undoTo, n };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast(''), n > 1 || rest ? 20000 : 10000);
  }
  function toast(msg, before, extra = '', ms = 8000) {
    clearTimeout(toastTimer);
    undoTo = before || null;
    putBack = '';
    if (!msg) return Motion.out(toastBox);
    toastBox.innerHTML = `<span>${esc(msg)}</span>${extra}${before ? '<button data-a="undo">Undo</button>' : ''}`;
    toastTimer = setTimeout(() => toast(''), ms);
  }

  // An open sheet covers that message. What can't wait (time's up, something about to begin) is said on the sheet as well.
  let noteTimer = 0;
  function overSheet(msg) {
    if (!sheet.open) return;
    clearTimeout(noteTimer); $('sheetnote')?.remove();
    const e = document.createElement('p');
    e.id = 'sheetnote'; e.className = 'toast'; e.setAttribute('role', 'status');
    sheet.append(e); e.innerHTML = `<span>${esc(msg)}</span>`;
    noteTimer = setTimeout(() => e.remove(), 8000);
  }

  /* Words */
  function dueText(i) {
    if (!i.due) return '';
    const now = Date.now(), [y, m, d] = i.due.split('-').map(Number), date = new Date(y, m - 1, d);
    const by = x => L.meets(i) ? x[0].toUpperCase() + x.slice(1) : `Due ${x}`;
    if (i.due === L.addDays(now, 0)) return by('today');
    if (i.due === L.addDays(now, 1)) return by('tomorrow');
    const o = i.due > L.addDays(now, 0) && i.due < L.addDays(now, 7) ? { weekday: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' };
    // Said plainly, not as something missed.
    if (i.due < L.addDays(now, 0)) return `${L.bygone(i, now) ? 'Was' : 'From'} ${i.due === L.addDays(now, -1) ? 'yesterday' : date.toLocaleDateString([], i.due > L.addDays(now, -7) ? { weekday: 'long' } : { day: 'numeric', month: 'short' })}`;
    return by(date.toLocaleDateString([], o));
  }
  const clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  // Where picking a reminder's time starts, so there's little left to change: its own time, 9 on its day, or the next whole hour. Late at night, that's 9 tomorrow.
  function firstGuess(i, t) {
    const own = L.moment(i);
    if (own > t) return own;
    const nine = day => When.date(day).setHours(9, 0, 0, 0), soon = new Date(t + 30 * 6e4);
    if (i.due > L.addDays(t, 0)) return nine(i.due);
    if (soon.getMinutes()) soon.setHours(soon.getHours() + 1, 0, 0, 0);
    const h = soon.getHours();
    return L.ymd(soon) !== L.addDays(t, 0) || h > 21 ? nine(L.addDays(t, 1)) : h < 7 ? nine(L.addDays(t, 0)) : soon.getTime();
  }
  function whenText(t) {
    const now = Date.now(), day = L.ymd(new Date(t));
    if (day === L.addDays(now, 0)) return `today, ${clock(t)}`;
    if (day === L.addDays(now, 1)) return `tomorrow, ${clock(t)}`;
    return `${new Date(t).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}, ${clock(t)}`;
  }
  const remindText = i => !i.remind ? '' : i.remind > Date.now() ? `Reminder ${whenText(i.remind)}` : L.lead(i) && L.moment(i) > Date.now() ? '' : i.follow ? 'Time to start' : 'You asked for a reminder';
  const cut = t => t.length > 40 ? t.slice(0, 38).trim() + '…' : t;
  // How far along the small steps are, or just the first one.
  const count = i => `${i.steps.filter(x => x.done).length} of ${i.steps.length}`;
  // Something spread out shows only today's share of it.
  const today = i => L.spreading(i) && along(i), portion = i => { const a = today(i); return Pace.portion(i, a) + (i.steps && i.step && !a.met ? ` · ${L.doNext(i)}` : ''); };
  const stepText = i => today(i) ? portion(i) : L.spreading(i) && i.off === L.dayOf(Date.now()) ? 'Enough for today' : i.tally ? Tally.words(i.tally) : !i.steps ? L.doNext(i) : i.step ? `${i.steps.length > 1 ? `${i.steps.some(x => x.done) ? count(i) : i.steps.length} steps · ` : ''}${L.doNext(i)}` : 'All steps done';
  // Its time has gone by today. Said plainly, as with a day that has.
  const past = i => i.due === L.addDays(Date.now(), 0) && L.moment(i) > 0 && L.moment(i) < Date.now();
  const hint = i => [remindText(i), past(i) ? `Was ${atText(i)}` : dueText(i) && dueText(i) + (atText(i) && i.remind !== L.moment(i) ? `, ${atText(i)}` : ''), i.left ? `You left off: ${i.left}` : stepText(i)].filter(Boolean).join(' · ');

  // How long it's had, or how long it took last time. For Home and the Timer.
  const sofar = i => { const n = L.spentOn(s, i, Date.now()), last = n < 6e4 && L.lastTime(s, i); return n >= 6e4 ? `${LookBack.minutes(n)} so\u00a0far` : last ? `Last time it took ${LookBack.minutes(last)}` : ''; };
  const facts = i => [hint(i), sofar(i)].filter(Boolean).join(' · ');

  /* Pieces */
  // A thing's picture, in its topic's colour. The colours are worked out once for each drawing of the page.
  let tints = null, untinted = false; // untinted: Home was drawn before map.js, which gives a topic its colour, was here
  const tint = i => { if (!globalThis.MindMap) untinted = true; else return (tints ||= MindMap.colours(s.items)).get(i.id); };
  const face = i => { const t = i && L.topicOf(s, i); return i ? Pictures.draw(i.text, t?.text, t ? tint(i) : undefined) : ''; };
  const li = (i, btn = '') => `<li><button class="item" data-a="edit" data-id="${esc(i.id)}">${esc(i.text)}${hint(i) ? `<small>${esc(hint(i))}</small>` : ''}</button>${btn}</li>`;
  const act = (a, i, label, cls = 'line') => `<button class="${cls}" data-a="${a}" data-id="${esc(i.id)}" aria-label="${esc(label + ': ' + i.text)}">${label}</button>`;
  const section = (title, sub, items, btn) => items.length ? `<section class="list"><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}<ul>${items.map(i => li(i, btn?.(i))).join('')}</ul></section>` : '';

  // The small window that stays on top of other apps.
  async function openFloat() {
    idle = { id: '', since: 0, told: false };
    try { await Float.open({ tap, tick, closed: () => render() }); render(); return true; } catch { return false; }
  }
  // Every so often during a timer, something small to bring a wandering mind back.
  function buzz(f, t, ms) {
    const n = Math.floor(L.used(f, t) / (s.buzz * 6e4));
    if (buzzed.id !== f.id || n < buzzed.n) buzzed = { id: f.id, n, at: 0 };
    if (n === buzzed.n) return;
    buzzed = { id: f.id, n, at: t };
    if (ms < 6e4 || wondering(f)) return; // nearly done anyway, or already being asked
    if (s.sound) Sounds.play('pick');
    navigator.vibrate?.([120, 80, 120]);
    if (Float.isOpen()) { paintFloat(); Float.pulse(); } else toast(`${n * s.buzz} min in. Still on it?`);
  }
  const LATE = 10 * 6e4;
  function paintFloat() {
    if (!Float.isOpen()) return;
    const t = Date.now(), f = s.focus, i = f ? L.get(s, f.id) : L.inState(s, 'today')[0];
    const btn = (a, label, cls = 'line', m = '') => `<button class="${cls}" data-a="${a}" data-id="${esc(i?.id || '')}" data-m="${m}">${label}</button>`;
    // Not beside a pile that's half counted, or steps still to do: it would finish all of it.
    const whole = i?.tally && i.tally.n < i.tally.of || i?.step && i.steps?.length > 1 ? '' : btn('finish', 'Finish');
    // The buttons stay hidden until the pointer is over the window, unless it is waiting for a press.
    const show = (title, ms, btns, { note = '', wait = true, count = '', counting = false, stepping = false, total = f?.total } = {}) => Float.paint({ title, time: ms === null ? '' : digits(ms), gone: total && ms !== null ? Math.min(1, 1 - ms / total).toFixed(4) : '0', note, btns, wait, count, counting, stepping });
    if (f) {
      idle = { id: '', since: 0, told: false };
      const over = L.left(f, t) <= 0, held = f.since === null, nudged = t - buzzed.at < 8000 ? 'Still on it?' : '', line = along(i), more = f.r ? 'One more round' : '5 more min';
      const note = over ? 'Time’s up' : held ? 'Paused' : nudged || (f.r ? `Round ${f.r.k} of ${f.r.of}` : ''), today = line && `${line.did} of ${line.n} today`;
      if (i.tally) {
        const c = i.tally, full = c.n >= c.of, met = line?.met && !full;
        return show(i.text, L.left(f, t), full ? btn('finish', 'Finish', 'main') : held ? btn('pause', 'Carry on', 'main') : met ? btn('enoughstop', 'Stop here', 'main') + btn('enoughmore', 'Keep going') : over ? btn('extend', more, 'main') + btn('tallyone', doneWords(i)) : btn('tallyone', doneWords(i), 'main') + btn('pause', 'Pause'),
          { note, wait: !!(over || held || full || met), counting: true, count: full ? `All ${c.of} done` : met ? 'Enough for today' : today || `${c.n} of ${c.of}` });
      }
      // With small steps, the one to do now is what it says, and it can be ticked there.
      const n = i.step && i.steps?.length > 1 ? i.steps.findIndex(x => !x.done) + 1 : 0;
      return show(i.step || i.text, L.left(f, t), over && pressing() ? btn('stop', 'Stop for now', 'main') + btn('extend', more) : over ? (n ? '' : btn('finish', 'Finish', 'main')) + btn('extend', more, n ? 'main' : 'line') + (n ? btn('ticked', 'Step done') : '') : held ? btn('pause', 'Carry on', 'main') + whole : n ? btn('ticked', 'Step done', 'main') + btn('pause', 'Pause') : btn('pause', 'Pause', 'main') + whole,
        { note, wait: over || held, stepping: !!n && !over && !held, count: n ? `Step ${n} of ${i.steps.length}` : i.steps?.length > 1 ? 'All steps done' : '' });
    }
    // A break, and what comes after it. Ten minutes on, it's an ordinary list again.
    if (s.rest && restLeft(t) > -LATE) {
      const ms = Math.max(0, restLeft(t)), r = s.rest.r, on = L.get(s, s.rest.id), next = on && on.state !== 'done' ? on : null, go = next && `<button class="main" data-a="start" data-id="${esc(next.id)}" data-m="">${r ? `Start round ${r.k}` : ms ? 'Back to it' : 'Start'}</button>`;
      if (ms || next) {
        idle = { id: '', since: 0, told: false };
        return show(ms ? REST[Math.floor(s.rest.at / 1000) % REST.length] : next.text, ms, go || '', { note: ms ? 'Break' : 'Break’s over', wait: !ms, count: r && ms ? `Then round ${r.k} of ${r.of}` : '', total: s.rest.total });
      }
    }
    if (!i) return L.suggest(s, t).length ? show('What’s next?', null, btn('pick', 'Pick for me', 'main')) : show('Nothing to do', null, '', { count: 'Add something in the app.' });
    if (idle.id !== i.id) idle = { id: i.id, since: t, told: false };
    const late = t - idle.since >= LATE || (i.remind > 0 && i.remind <= t);
    if (late && !idle.told) { idle.told = true; if (s.sound) Sounds.play('pick'); }
    const mins = late ? 5 : len(i);
    show(i.text, mins * 6e4, btn('start', late ? 'Start 5 min' : 'Start', 'main', mins) + whole, { note: late ? s.blunt ? 'Hey! Just begin.' : 'Want to do just 5 minutes?' : '' });
  }

  /* Timer */
  const GREET = [['Good morning', 'おはようございます'], ['Good afternoon', 'こんにちは'], ['Good evening', 'こんばんは']];
  function greeting() {
    const h = new Date().getHours(), [en, ja] = GREET[h < 5 || h >= 18 ? 2 : h < 12 ? 0 : 1];
    const name = s.name.trim() || (Auth.user()?.name || '').split(' ')[0];
    return [`${en}${name ? `, ${esc(name)}` : ''}`, ja];
  }
  // Digits sit in equal boxes, so nothing shifts as they change.
  const digits = ms => { const n = Math.max(0, Math.ceil(ms / 1000)); return `<span aria-hidden="true">${[...`${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`].map(c => c === ':' ? '<b>:</b>' : `<i>${c}</i>`).join('')}</span>`; };
  // Only what's inside each is swapped, so one can fade into the other.
  const setTime = (e, ms) => { const to = document.createElement('template'); to.innerHTML = digits(ms); const a = [...e.children], b = [...to.content.children]; if (a.length !== b.length) e.replaceChildren(...b); else a.forEach((x, n) => { if (x.innerHTML !== b[n].innerHTML) x.innerHTML = b[n].innerHTML; }); };
  // For screen readers, which would read the digits one by one.
  const spoken = ms => { const n = Math.max(0, Math.ceil(ms / 1000)), m = Math.floor(n / 60); return [m && `${m} minute${m === 1 ? '' : 's'}`, (n % 60 || !m) && `${n % 60} second${n % 60 === 1 ? '' : 's'}`].filter(Boolean).join(' ') + ' left'; };
  const long = ms => ms > 100 * 6e4 - 1000 ? ' long' : '';
  // The dial: a countdown inside sixty fine lines, one for each minute on a clock. They fade one by one, clockwise from the top, as the time goes.
  const MARKS = [...Array(60)].map((_, n) => { const a = n * Math.PI / 30, at = r => `${(100 + r * Math.sin(a)).toFixed(2)} ${(100 - r * Math.cos(a)).toFixed(2)}`; return `M${at(n % 5 ? 90.5 : 88.5)}L${at(97.5)}`; }).join('');
  const dial = (ms, gone, under = '') => `<div class="dial" id="dial" style="--gone:${gone.toFixed(4)}">
    <svg class="marks" viewBox="0 0 200 200" aria-hidden="true"><mask id="kept" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200"><circle class="kept" cx="100" cy="100" r="94" pathLength="60"/></mask><path class="mark" d="${MARKS}"/><path class="mark lit" d="${MARKS}" mask="url(#kept)"/></svg>
    <p class="time${long(ms)}" id="time" role="timer" aria-label="${spoken(ms)}" data-n="${Math.ceil(ms / 1000)}">${digits(ms)}</p>${under}</div>`;
  const endsAt = ms => `Ends ${clock(Date.now() + ms)}`;
  const icon = d => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const SPEAKER = 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11', SILENT = 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5', DOWN = 'M6 9.500l6 6 6-6';
  const PRESETS = [5, 10, 15, 25, 45];
  const strip = (title, sub = '') => `<section class="band strip"><div><h1 tabindex="-1">${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div></section>`;
  // The Timer tab, on one screen: how long, what you're doing (picked from the list, or new), and Start.
  // What's half typed on the Timer survives a reload.
  let fresh = '';
  try { fresh = sessionStorage.getItem('just-this-fresh') || ''; } catch {}
  const keepFresh = () => { try { sessionStorage.setItem('just-this-fresh', fresh); } catch {} };
  addEventListener('pagehide', keepFresh); document.addEventListener('visibilitychange', keepFresh);
  const list = () => L.groups(s, Date.now()).flatMap(g => g.items), current = () => {
    const t = Date.now(), mine = L.inState(s, 'today').find(i => !L.rested(i, t));
    if (mine) return mine;
    // Lists go by time. What to do next goes by what matters most first, unless the first was put there by hand.
    // An appointment isn't started early, so anything else comes before it.
    const some = list().filter(i => !L.rested(i, t) && !L.early(i, t)), free = some.filter(i => !L.waits(i, t)), all = some[0]?.pos || !free.length ? some : free, now = new Set(L.groups(s, t).find(g => g.key === 'today')?.items || []), day = L.addDays(t, 0);
    return !all[0] || all[0].pos ? all[0] : all.filter(i => now.has(i) && !(i.due < day && i.pri !== 1)).reduce((a, b) => (b.pri || 4) < (a.pri || 4) ? b : a, all[0]);
  };
  // Rounds, when they're chosen on the Timer.
  const rounds = () => s.sets?.on ? s.sets : null;
  // How long to give something: what today's plan says, or the usual.
  const setLen = m => { if (s.sets) s.sets = { ...s.sets, on: false }; const i = current(); if (i?.est || (i && L.usual(s, i))) i.est = m; else s.mins = m; if (i?.mins) i.mins = m; picked = i?.id || 'new'; };
  // Shortened to end in time for whatever is next today, unless the length was picked just now.
  let picked = '', shown = null;
  const len = i => { const m = i?.mins || i?.est || (i && L.usual(s, i)) || s.mins; return picked === (i?.id || 'new') ? m : L.fits(m, nextUp(i), Date.now()); };
  function timer() {
    if (s.focus) return running(Date.now());
    if (s.rest) return resting(Date.now());
    const i = current(), about = i && facts(i), r = rounds(), mins = r ? r.mins : len(i), ms = mins * 6e4;
    shown = r ? null : { id: i?.id, mins };
    return `<section class="band now${i?.tally ? ' counting' : ''}">
      <div class="clock">${dial(ms, 0, `<p class="ends" id="ends">${endsAt(ms)}</p>`)}
        <button class="length" data-a="lengths" aria-haspopup="dialog"><span class="sr">How long: </span>${r ? Pace.say(r) : `${mins} min`}${icon(DOWN)}</button></div>
      <form class="task" id="fresh"><h1 tabindex="-1"${i ? ' class="sr"' : ''}>What are you doing?</h1>
        ${i ? `<button type="button" class="doing" id="doing" data-a="choose" aria-haspopup="dialog">${face(i)}<span><span class="sr">Change: </span><span class="clip">${esc(i.text)}</span>${about ? `<small>${esc(about)}</small>` : ''}</span>${icon(DOWN)}</button>`
          : `<label class="sr" for="freshbox">What are you doing?</label><input id="freshbox" value="${esc(fresh)}" placeholder="Type it here" autocomplete="off" enterkeyhint="go">`}
        ${i ? tallyNow(i) : ''}<div class="row"><button class="main">Start</button>${i?.tally ? '' : split(i)}${i ? act('more', i, 'More', 'quiet').replace('<button', '<button type="button"') : ''}</div></form>
      <div class="next">${source(i)}${ahead()}</div></section>`;
  }
  // How long: the usual lengths, any other, or rounds.
  function lengthForm() {
    const r = rounds(), mins = len(current()), odd = !r && !PRESETS.includes(mins);
    open(`<form id="customform" novalidate><h1 tabindex="-1" autofocus>How long?</h1>
      <div class="row amounts lengths" role="group" aria-label="Minutes">${PRESETS.map(m => `<button type="button" class="line" data-a="mins" data-m="${m}" aria-pressed="${!r && m === mins}" aria-label="${m} minutes">${m}</button>`).join('')}</div>
      <label>Or type the minutes, up to ${L.LONGEST}<span class="join"><input id="custommins" type="number" inputmode="numeric" min="1" max="${L.LONGEST}" step="1" required value="${odd ? mins : ''}"><button class="line">Set</button></span></label><p id="said" role="status"></p>
      <div class="ways"><button type="button" data-a="roundsedit">Rounds<small>${r ? `On. ${Pace.say(r)}` : 'Short sprints, with breaks between'}</small></button></div>
      ${out()}</form>`);
  }
  // Something else: an easier way into the same thing, or another one. A few at first, because a whole list is hard to choose from.
  // With a timer going, whatever is picked starts straight away and the first one keeps its place.
  let everything = false;
  function choose() {
    everything = list().length <= FEW + 2;
    const i = !s.focus && current(), w = (a, m, label) => `<button type="button" data-a="${a}" data-id="${esc(i.id)}" data-m="${m}">${label}</button>`;
    open(`<form id="choose" class="stackup"><h1 tabindex="-1" autofocus>${s.focus ? 'Switch to' : i ? 'Pick one thing' : 'What are you doing?'}</h1>
      ${i ? `<div class="ways">${w('start', 5, `Just 5 minutes of ${esc(cut(i.text))}`)}${i.tally || i.steps ? '' : w('split', '', 'Make it smaller')}</div>` : ''}
      <label><span class="sr">Find it, or type something new</span><input id="chosen" autocomplete="off" enterkeyhint="go" placeholder="Find it, or type something new"></label>
      <div class="options" id="options">${options('')}</div>
      <div class="row between">${list().length > 1 ? '<button type="button" class="line" data-a="pick">Pick for me</button>' : '<span></span>'}<button type="button" class="quiet" data-a="close">Close</button></div></form>`);
  }
  const option = (i, sub, now) => `<button type="button" class="option p${i.pri}" data-a="${s.focus && i.id !== s.focus.id ? 'start' : 'take-up'}" data-id="${esc(i.id)}"${i.id === now ? ' aria-current="true"' : ''}>${face(i)}<span>${esc(i.text)}${sub ? `<small>${esc(sub)}</small>` : ''}</span></button>`;
  function options(q) {
    const now = s.focus?.id || current()?.id, find = q.trim().toLowerCase(), words = wordsOf(), groups = L.groups(s, Date.now());
    // The same finding as on Notes: the words in any order, in its steps or list too, and a slip of the finger forgiven.
    const having = w => groups.map(g => ({ ...g, items: w ? g.items.filter(i => Notes.match(words(i) || '', w)) : g.items })).filter(g => g.items.length);
    let all = having(find);
    if (find && !all.length) { const near = Notes.mend(find, groups.flatMap(g => g.items.map(i => words(i) || ''))); if (near) all = having(near); }
    if (!find && !everything) {
      const some = list().filter(i => i.id !== now && !L.rested(i, Date.now()) && !L.early(i, Date.now())).slice(0, FEW - 1);
      return some.map(i => option(i, about(i, 'some'), now)).join('') + '<button type="button" class="quiet rest" data-a="choose-all">Show everything</button>';
    }
    const exact = all.some(g => g.items.some(i => i.text.toLowerCase() === find));
    return (find && !exact ? `<button class="option new"><span>Add “${esc(q.trim())}”<small>And work on it now</small></span></button>` : '')
      + all.map(g => `<h2>${esc(g.title)}</h2>${g.items.map(i => option(i, about(i, g.key), now)).join('')}`).join('');
  }
  // Back to the assignment or event it came from.
  const source = (i, cls = 'quiet') => { const from = i?.url && Google.place(i.url); return from ? `<a class="source ${cls}" id="source" data-fades href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">Open in ${from}<span class="sr">, in a new tab</span></a>` : ''; };
  // Everything else you can do with the task on screen.
  function more(i) {
    const f = s.focus;
    const w = (a, label, sub, id = i.id) => `<button data-a="via" data-do="${a}" data-id="${esc(id)}">${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</button>`;
    // The few that get used are in sight. How the timer looks, sounds and counts is folded away.
    const counted = i.tally ? w('untally', 'Stop counting') : i.steps ? '' : w('tallyask', 'Count it down', 'Tap once for each one you finish');
    const enough = w('enough', 'How much is enough today?', along(i) ? Pace.words(i, along(i)) : 'Pick a stopping point'), upfront = f && i.tally && i.tally.n < i.tally.of, some = f && !upfront && i.steps?.some(x => !x.done);
    const extras = (upfront ? '' : enough) + counted + w('hear', SOUND, hearing())
      + (s.voice ? w('unvoice', 'Stop speaking out loud') : '') + (Float.supported() ? w('float', Float.isOpen() ? 'Close mini player' : 'Mini player', Float.isOpen() ? '' : 'A small window that stays on top') : '');
    open(`<div class="stackup"><h1>${esc(i.text)}</h1><div class="ways">
      ${f ? w('rest', `Take a ${restMins()} minute break`) + w('stop', 'Stop for now') + (list().length > 1 ? w('choose', 'Switch to something else') : '') + (upfront ? enough : '') + (upfront || some ? w('finish', 'Done with all of it') : '') : w('finish', 'Already done')}${w('stuck', 'I’m stuck')}
      ${f ? '' : w('edit', 'Edit') + w('remind', i.remind ? 'Change the reminder' : 'Remind me', remindText(i))}</div>
      <div class="sets"><details><summary><span>Timer options</span></summary><div class="ways">${extras}</div></details></div>
      ${out()}</div>`);
  }
  const REST = ['Stand up and stretch.', 'Get some water.', 'Look at something far away.', 'Take a slow breath.', 'Walk to another room and back.'];
  const restLeft = t => s.rest.at + s.rest.total - t;
  // After a break it's easy to have lost the place, so it says what this was and what comes next.
  const nextOf = i => i.tally ? '' : i.steps?.find(x => !x.done)?.text || i.step || '';
  function resting(t) {
    const ms = restLeft(t), i = L.get(s, s.rest.id), on = i && i.state !== 'done', over = ms <= 0, r = on && s.rest.r;
    return `<section class="band now going">
      <div class="clock">${dial(Math.max(0, ms), Math.min(1, 1 - ms / s.rest.total), `<p class="ends" id="ends">${over ? 'Break’s over' : endsAt(ms)}</p>`)}${r ? Pace.dots(r, r.k - 1, 0) : ''}</div>
      <div class="task"><h1 tabindex="-1">${over ? r ? `Ready for round ${r.k}?` : on ? esc(i.text) : 'Ready for the next thing?' : 'Taking a break'}</h1>
      ${over ? on ? `<p class="backto">${r ? esc(i.text) : 'Ready when you are.'}${nextOf(i) ? `<small>Next: ${esc(nextOf(i))}</small>` : ''}</p>` : '' : `<p>${REST[Math.floor(s.rest.at / 1000) % REST.length]}</p>`}
      <div class="row">${on ? `<button class="${over ? 'main' : 'line'}" data-a="start" data-id="${esc(i.id)}">${r ? `Start round ${r.k}` : over ? `Start ${len(i)} min` : 'Back to it now'}</button>` : ''}<button class="${on ? 'quiet' : over ? 'main' : 'line'}" data-a="unrest">${r ? 'Stop for now' : over ? on ? 'Something else' : 'Pick something' : 'Stop for now'}</button></div>
      ${nearly() ? ahead() : ''}</div></section>`;
  }
  function running(t) {
    const f = s.focus, i = L.get(s, f.id), over = L.left(f, t) <= 0, held = f.since === null, all = i.tally && i.tally.n >= i.tally.of, r = f.r, line = along(i), met = line?.met && !all, more = i.tally ? !all : !!i.steps?.some(x => !x.done), one = i.tally && !all ? oneDone(i, 'line') : more ? stepOne(i, 'line') : '', got = over ? Pace.gained(i, f.was, L.spreading(i) && line) : '';
    return `<section class="band now going${i.tally ? ' counting' : ''}">
      <div class="clock">${dial(L.left(f, t), Math.min(1, 1 - L.left(f, t) / f.total), `<p class="ends" id="ends">${over ? 'Time’s up' : f.since === null ? 'Paused' : endsAt(L.left(f, t))}</p>${over || f.since === null ? '' : `<button class="hush" data-fades data-a="ambient" aria-label="${s.ambient ? 'Mute' : 'Play'} ${NOISE[s.scene]}" title="${s.ambient ? 'Mute' : 'Play'} ${NOISE[s.scene]}">${icon(s.ambient ? SPEAKER : SILENT)}</button>`}`)}${r ? Pace.dots(r, over ? r.k : r.k - 1, over ? 0 : r.k) : ''}</div>
      <div class="task"><h1 tabindex="-1">${face(i)}${esc(i.text)}</h1>
      ${(over && !i.tally ? '' : tallyNow(i, over || wondering(f))) || stepNow(i, over)}
      ${line && !i.tally && !met && !got && !today(i) ? `<p id="enoughline" data-fades>${Pace.words(i, line)}</p>` : ''}
      ${met ? `<p class="met">That’s enough for today.</p>${got ? `<p>${got}</p>` : ''}
        <div class="row"><button class="main" data-a="enoughstop">Stop here</button><button class="quiet" data-a="enoughmore">Keep going</button></div>`
      : over && r ? `<p>${got || `${r.of} rounds done.`}</p>
        <div class="row">${pressing() ? '<button class="main" data-a="stop">Stop for now</button><button class="line" data-a="extend">One more round</button>' + one : '<button class="main" data-a="extend">One more round</button>' + one + '<button class="line" data-a="stop">Stop for now</button>'}${act('finish', i, 'Finish', 'quiet')}</div>`
      : over ? `${got ? `<p>${got}</p>` : `<p class="sofar">${sofar(i) || 'Stopping here counts.'}</p>`}
        <div class="row">${pressing() ? '<button class="main" data-a="stop">Stop for now</button><button class="line" data-a="extend">5 more minutes</button>' + one + (more ? '' : act('finish', i, 'Finish')) : more ? '<button class="main" data-a="extend">5 more minutes</button>' + one : act('finish', i, 'Finish', 'main') + '<button class="line" data-a="extend">5 more minutes</button>'}${pressing() ? '' : '<button class="quiet" data-a="rest">Take a break</button><button class="quiet" data-a="stop">Stop for now</button>'}${more ? act('finish', i, 'Finish', 'quiet') : ''}</div>`
      : wondering(f) ? `<p class="met" role="status">Still on it?</p>
        <div class="row"><button class="main" data-a="still">Yes</button><button class="line" data-a="drifted">Fresh 5 minutes</button>${more ? '' : act('finish', i, 'Finish', 'quiet')}</div><p>Minds wander. Starting fresh is fine.</p>`
      : `${i.tally && !all && !held ? '' : `<div class="row">${held && !all ? '<button class="main" data-a="pause">Carry on</button>' : more ? stepOne(i, 'main') : act('finish', i, 'Finish', 'main')}</div>`}<div class="row aside" data-fades>${all ? '' : held ? i.tally ? '' : more ? stepOne(i, 'line') : act('finish', i, 'Finish') : '<button class="line" data-a="pause">Pause</button>'}${i.tally ? i.tally.n ? act('tallyback', i, Tally.back(i) > 1 ? 'Undo' : 'Undo one', 'quiet') : '' : split(i)}${act('more', i, 'More', 'quiet')}</div>`}
      </div><div class="next">${source(i)}${ahead()}</div></section>`;
  }

  /* To do */
  const PRI = ['No priority', 'High', 'Medium', 'Low'];
  // A day that's gone keeps its “From”, so last Wednesday can't be read as the next one.
  const dayText = due => { const x = dueText({ due }).replace(/^Due /, ''); return x[0].toUpperCase() + x.slice(1); };
  const atText = i => { const m = L.moment(i); return m ? clock(m) : ''; };
  // The words show what's chosen (or the menu's name), and the real menu lies over them, so a pill is only as wide as it needs to be.
  const menu = (label, words, attrs, now, opts, set = words !== label) => `<label class="pill${set ? ' set' : ''}"><span class="sr">${label}</span><span aria-hidden="true">${esc(words)}</span><select ${attrs}>${opts.map(([v, t]) => `<option value="${esc(v)}" ${v === now ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const pick = (name, label, id, now, opts) => menu(label, now ? opts.find(o => o[0] === now)?.[1] || label : label, `id="${id}-${name}" data-p="${name}"`, now, opts);
  // Date, priority and repeat. The add box shows the date and whatever else has been set, with the rest behind More.
  // The edit sheet has the date and repeat at the top (part 'due') and priority under its own More (part 'rest').
  let wider = false; // whether More was pressed, for what's being typed now
  const REPEATS = { day: { n: 1, unit: 'day', days: [] }, weekday: { n: 1, unit: 'week', days: [1, 2, 3, 4, 5] }, week: { n: 1, unit: 'week', days: [] }, month: { n: 1, unit: 'month', days: [] }, year: { n: 1, unit: 'year', days: [] } };
  const lasting = m => m < 60 || m % 30 ? `${m} min` : m === 60 ? '1 hour' : `${m / 60} hours`;
  const lengths = now => [['', 'No set length'], ...[...new Set([5, 10, 15, 25, 30, 45, 60, 90, 120, ...(now ? [now] : [])])].sort((a, b) => a - b).map(m => [String(m), lasting(m)])];
  const soonest = (t = Date.now()) => [['', 'No date'], [L.addDays(t, 0), 'Today'], [L.addDays(t, 1), 'Tomorrow'], [L.addDays(t, (8 - new Date(t).getDay()) % 7 || 7), 'Next week']];
  function fields(v, id, part = '') {
    const days = soonest();
    if (v.due) { const have = days.find(d => d[0] === v.due), at = atText(v); if (!have) days.push([v.due, dayText(v.due) + (at && `, ${at}`)]); else if (at) have[1] += `, ${at}`; }
    const on = v.base || v.due, said = When.repeatText(v.repeat, on), reps = [['', 'Doesn’t repeat'], ...Object.entries(REPEATS).flatMap(([k, r]) => [[k, When.repeatText(k === 'month' ? When.repeat(r, on) : r, on)], ...(k === 'month' ? monthly(on) : [])])];
    const rep = !said ? '' : reps.find(r => r[1] === said)?.[0] || 'keep';
    if (rep === 'keep') reps.push(['keep', said]);
    const asked = part || wider, less = id === 'n' && !wider && !(v.pri && rep);
    return (part === 'rest' ? '' : pick('due', 'Date', id, v.due, [...days.filter((d, k) => days.findIndex(x => x[0] === d[0]) === k), ['pick', 'Pick a date…']])
      + `<input type="date" id="${id}-date" data-p="due" aria-label="Pick a date" value="${esc(v.due)}" hidden>`)
      + (part === 'due' || !(asked || v.pri) ? '' : pick('pri', 'Priority', id, String(v.pri || ''), [['', 'No priority'], ['1', 'High'], ['2', 'Medium'], ['3', 'Low']]))
      + (part === 'rest' || !(asked || rep) ? '' : pick('repeat', 'Repeat', id, rep, reps))
      + (less ? '<button type="button" class="quiet" data-a="widen" aria-label="More: priority and repeat">More</button>' : '')
      + (v.est && id === 'n' ? pick('est', 'How long', id, String(v.est), lengths(v.est)) : '');
  }
  const dmy = !/^en-US$|^en$/i.test(navigator.language);
  // "pills 8am and 8pm" became one to-do for each time, which is worth saying.
  const manyTimes = made => made.length < 4 && made.every(i => i.at && i.text === made[0].text) && `Added for ${made.map(atText).join(' and ')}`
    || made.length === 2 && made.every(i => i.repeat) && (m => m && made[1].text.startsWith(m[1]) && /^ (?:at night|in the evening)$/.test(made[1].text.slice(m[1].length)) && `Added for every morning and ${/night$/.test(made[1].text) ? 'night' : 'evening'}`)(/^(.*) in the morning$/.exec(made[0].text));
  // What the words in the add box would become, with anything chosen by hand on top.
  function draft() {
    const x = L.empty(0), [i] = L.capture(x, s.draft.split('\n')[0], Date.now(), chosen, { dmy, keep: Ink.plain() });
    return i || { due: '', at: '', pri: 0, repeat: null, ...chosen };
  }
  // "First Monday of every month", for a to-do that's on one, and "Last day of every month". Which one is in the value itself.
  const monthly = on => {
    if (!on) return [];
    const d = When.date(on), n = d.getDate(), last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    return [`nth ${n + 7 > last ? -1 : Math.ceil(n / 7)} ${d.getDay()}`, ...(n === last && n < 31 ? ['last'] : [])].map(k => [k, When.repeatText(oftenOf(k), on)]);
  };
  const oftenOf = k => { const [a, which, day] = k.split(' '); return a === 'nth' ? { n: 1, unit: 'month', days: [+day], which: +which } : a === 'last' ? { n: 1, unit: 'month', days: [], on: 31 } : REPEATS[k]; };
  const chose = (name, v) => name === 'due' ? { due: v } : name === 'pri' ? { pri: +v } : name === 'est' ? { est: +v } : { repeat: v ? oftenOf(v) : null };
  // The day, in words, with a colour of its own. The words say it all, so the colour is never the only sign.
  function whenTag(i) {
    if (!i.due) return '';
    const n = Math.round((When.date(i.due) - When.date(L.addDays(Date.now(), 0))) / L.DAY), gone = n < 0 && L.bygone(i, Date.now()), kind = gone ? 'far' : n < 0 ? 'late' : !n ? 'now' : n === 1 ? 'tom' : n < 8 ? 'week' : 'far';
    return `<span class="dw d-${kind}">${esc((gone ? dayText(i.due).replace(/^From/, 'Was') : dayText(i.due)) + (past(i) ? `, was ${atText(i)}` : atText(i) ? `, ${atText(i)}` : ''))}</span>`;
  }
  // The line under a name: the day first, then the rest.
  const under = (i, g, apart, first = '') => [first && esc(first), i.state === 'note' ? '' : whenTag(i), esc(about(i, g, apart, true))].filter(Boolean).join(' · ');
  function about(i, g, apart, dated) {
    const topic = s.by === 'topic' || g === 'list' ? '' : L.topicOf(s, i)?.text, near = g === 'today' || g === 'tom';
    return [i.pri && s.by !== 'pri' ? `${PRI[i.pri]} priority` : '', !dated && i.due && !(near && (i.due === L.addDays(Date.now(), g === 'today' ? 0 : 1))) ? g === 'today' && i.due > L.addDays(Date.now(), 0) ? dueText(i) : dayText(i.due) : '', dated ? '' : past(i) ? `Was ${atText(i)}` : atText(i), i.est && !apart ? lasting(i.est) : '', When.repeatText(i.repeat, i.base || i.due), topic, i.remind && i.remind !== L.moment(i) ? remindText(i) : '', i.left ? `You left off: ${i.left}` : g === 'list' ? '' : stepText(i)].filter(Boolean).join(' · ');
  }
  const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.500-6.500z"/></svg>';
  // Work on it comes with the mouse or the keyboard. On a phone, a tap opens the to-do, and Start is there.
  // Whether a timer is on, and when it ends, wherever the to-do it's for is shown.
  const BIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7M10.300 10.500v5.500M13.700 10.500v5.500"/></svg>';
  const timing = (f, t = Date.now()) => L.left(f, t) <= 0 ? 'Time’s up' : f.since === null ? 'Paused' : endsAt(L.left(f, t));
  const underway = () => { const f = s.focus, i = f && L.get(s, f.id); return i ? `<div class="row between running"><span>${esc(cut(i.text))}<small>${timing(f)}</small></span><button class="line" data-a="go" data-to="timer">Back to it</button></div>` : ''; };
  // On the sea, how long something takes is a streak of light on the water: 5 minutes is short, an hour is the whole width. Without a length it's a faint glint.
  const lit = i => shine(i.mins || i.est || L.usual(s, i));
  const shine = m => `<b class="glint${m ? '' : ' faint'}" aria-hidden="true"><i style="width:${m ? Math.round(100 * Math.max(.14, Math.sqrt(Math.min(m, 60) / 60))) : 14}%"></i></b>`;
  // The same length in words. On the sea it's only read out, because the light shows it.
  const took = (m, more) => m ? `<span class="est">${more ? ' · ' : ''}${lasting(m)}</span>` : '';
  const binOf = i => `<button class="play bin" id="b-${esc(i.id)}" data-a="bin" data-id="${esc(i.id)}" aria-label="Delete: ${esc(i.text)}" title="Delete">${BIN}</button>`;
  // A web address in a name opens when it's pressed. Anywhere else on the row opens the to-do.
  const URLS = /https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]]/g, links = t => { let at = 0, out = ''; for (const m of String(t).matchAll(URLS)) { out += `${esc(t.slice(at, m.index))}<span class="url" data-url="${esc(m[0])}">${esc(m[0].replace(/^https?:\/\/(www\.)?/, ''))}</span>`; at = m.index + m[0].length; } return out + esc(t.slice(at)); };
  // Todoist can hide an address behind the name. That comes in as the first line of the details.
  const linkIn = i => String(i.text).match(URLS)?.[0] || (/^https?:\/\/\S+$/.test(String(i.desc || '').split('\n')[0]) ? i.desc.split('\n')[0] : '');
  // The same link, in the to-do's own sheet, where its name is a box to type in.
  const address = i => linkIn(i) ? `<a class="source quiet" href="${esc(linkIn(i))}" target="_blank" rel="noopener noreferrer">Open the link<span class="sr">, in a new tab</span></a>` : '';
  const linked = i => !linkIn(i) || String(i.text).match(URLS) ? links(i.text) : `<span class="url" data-url="${esc(linkIn(i))}">${esc(i.text)}</span>`;
  const todoRow = (i, g, more = '') => { const sub = under(i, g, true, s.focus?.id === i.id ? s.focus.since !== null && L.left(s.focus, Date.now()) > 0 ? 'Timer on' : timing(s.focus) : ''); return `<li class="todo p${i.pri}" data-id="${esc(i.id)}"><button class="tick" id="t-${esc(i.id)}" data-a="finish" data-id="${esc(i.id)}" aria-label="Done: ${esc(i.text)}">${face(i)}</button><button class="item" id="o-${esc(i.id)}" data-a="edit" data-id="${esc(i.id)}" aria-keyshortcuts="${s.keys === false ? '' : 'S D L '}Alt+ArrowUp Alt+ArrowDown"><span class="clip">${linked(i)}</span>${sub || i.est ? `<small>${sub}${took(i.est, sub)}</small>` : ''}${more}</button><button class="play" id="w-${esc(i.id)}" data-a="take-up" data-id="${esc(i.id)}" aria-label="Work on: ${esc(i.text)}" title="Work on it">${PLAY}</button>${binOf(i)}${lit(i)}</li>`; };
  // Long groups show their first few, so the page doesn't become a wall. Today and tomorrow are always whole.
  const FEW = 5, whole = new Set(['today', 'tom']);
  // On a longer list only the first group is open. The others are a line each, saying what's in them, and stay as they're left until the app is closed.
  // Whether a list is long is settled on arriving, so ticking something off never makes the page spring open.
  const opened = new Set();
  let short = null, seeking = false; // seeking: the row for finding and grouping is showing
  // A few of what's folded away, and how many more there are, which stays in sight when the names are cut short.
  const peek = names => `<span class="clip">${esc(names.slice(0, 3).map(x => cut(x)).join(', '))}</span>${names.length > 3 ? `<span>&nbsp;and ${names.length - 3} more</span>` : ''}`;
  const fold = (key, title, n, names, inside) => `<details data-fold="${esc(key)}"${opened.has(key) ? ' open' : ''}><summary id="f-${esc(key)}"><span><h2>${esc(title)}</h2>${n ? `<span class="n">${n}</span>` : ''}${names.length ? `<small>${peek(names)}</small>` : ''}</span></summary>${inside}</details>`;
  view.addEventListener('toggle', e => { const k = e.target.dataset?.fold; if (k && !drag.busy()) opened[e.target.open ? 'add' : 'delete'](k); }, true);
  const group = (g, k = 0) => {
    const few = !whole.has(g.key) && g.items.length > FEW + 1, items = few ? g.items.slice(0, FEW) : g.items;
    const folds = k > 0 && !short && g.items.length, all = !k && !seeking ? L.groups(s, Date.now()).reduce((n, x) => n + x.items.length, 0) : 0, find = g.items.length && all > 5;
    const rows = `<ul role="list">${items.map(i => todoRow(i, g.key)).join('')}</ul>${few ? `<button class="quiet rest" data-a="unfold" data-k="${esc(g.key)}" data-next="${esc(g.items[FEW].id)}">Show ${g.items.length - FEW} more</button>` : ''}`;
    if (folds) return `<section class="list fold" data-group="${esc(g.key)}">${fold(g.key, g.title, g.key === 'some' ? 0 : g.items.length, [...g.items].sort((a, b) => (b.pri === 1) - (a.pri === 1)).map(i => i.text), rows)}</section>`;
    return `<section class="list" data-group="${esc(g.key)}"><h2>${esc(g.title)}${k || few ? ` <span class="n">${g.items.length}</span>` : ''}${find || (!k && list().length > 1) ? `<span class="h-acts">${find ? `<button class="quiet" id="seek" data-a="seek">${s.by === 'date' ? 'Find or sort' : BY.find(b => b[0] === s.by)[1]}</button>` : ''}${pickBtn}</span>` : ''}</h2>${rows}</section>`;
  };
  /* Moving things around: by dragging (arrange.js), with Alt and the arrow keys, or from the edit sheet */
  // With a plan, the rest of today waits in one line under it, so a day with too much in it looks like the few things that were picked.
  // Anything put among them by hand counts too: it's today's list down to the last one picked.
  const planned = () => { const all = L.groups(s, Date.now()).find(g => g.key === 'today')?.items || []; return all.slice(0, all.findLastIndex(i => i.state === 'today' && i.mins) + 1); };
  const spare = (g, plan) => { const items = g.items.filter(i => !plan.includes(i)); return !items.length ? '' : `<section class="list fold">${fold('spare', 'If there’s time', items.length, items.map(i => i.text), `<ul role="list">${items.map(i => todoRow(i, g.key)).join('')}</ul>`)}</section>`; };
  // Only Everything can be sorted another way.
  const by = () => Lists.view() === 'all' ? s.by : 'date', upcoming = () => tab === 'todo' && Lists.view() === 'soon';
  const groupOf = id => { const g = L.groups(s, Date.now(), by()).find(g => g.items.some(i => i.id === id)); return g && { ...g, at: g.items.findIndex(i => i.id === id) }; };
  // Something that lands in the folded part of a group shouldn't vanish.
  const reveal = id => { const g = groupOf(id); if (!g) return; opened.add(g.key); if (g.key === 'today' && !planned().some(i => i.id === id)) opened.add('spare'); if (g.at >= FEW) whole.add(g.key); };
  function drop(id, key, before) {
    // Let go where it already was.
    const near = view.querySelector(`.todo[data-id="${CSS.escape(id)}"]`), box = near?.closest('[data-group]'), next = box && [...box.querySelectorAll('.todo[data-id]')].find(e => near.compareDocumentPosition(e) & 4)?.dataset.id;
    if ((Lists.on() || upcoming()) && box?.dataset.group === key && (next || '') === before) return render();
    if (Lists.on()) return change(() => Lists.place(s, id, Lists.current(), key, before, Date.now()), 'Moved');
    if (upcoming()) return change(() => {
      s.moved = true;
      if (dayOfIt(id) !== key || key === L.addDays(Date.now(), 0)) L.toDay(s, id, key, Date.now(), before);
      if (before === undefined || key === L.addDays(Date.now(), 0)) return;
      const others = days().find(d => d.day === key)?.has.filter(i => i.id !== id) || [], k = others.findIndex(i => i.id === before);
      L.between(L.get(s, id), 'pin', others[(k < 0 ? others.length : k) - 1], others[k]);
    }, () => box?.dataset.group === key ? 'Moved' : `Moved to ${dayText(key).replace(/^T/, 't')}`);
    const g = groupOf(id), i = L.get(s, id);
    if (!g || (g.key === key && (g.items[g.at + 1]?.id || '') === before)) return render();
    const lost = [key === 'some' && by() === 'date' && i.at && 'time', key === 'some' && by() === 'date' && i.remind && i.remind === L.moment(i) && 'reminder'].filter(Boolean).join(' and ');
    change(() => { if (L.put(s, id, key, before, by(), Date.now())) { s.moved = true; reveal(id); } }, () => g.key === key ? 'Moved' : `Moved to ${groupOf(id)?.title}${lost ? `, without its ${lost}` : ''}`);
  }
  function nudge(id, dir, across) {
    if (upcoming() && !sheet.open && !across) {
      const day = days().find(d => d.has.some(i => i.id === id && its(i, d))), all = day?.has || [], k = all.findIndex(i => i.id === id);
      return !all[k + dir] ? toast(`Already ${dir < 0 ? 'first' : 'last'}`) : drop(id, day.day, all[k + (dir > 0 ? 2 : -1)]?.id || '');
    }
    if (upcoming() && !sheet.open) {
      const to = dayOfIt(id) && plus(dayOfIt(id), dir);
      return !to || to < L.addDays(Date.now(), 0) ? toast('That’s as early as it goes') : drop(id, to);
    }
    if (tab === 'todo' && Lists.on() && !sheet.open) { let into; return change(() => { into = Lists.step(s, id, Lists.current(), dir, Date.now()); }, () => into === null ? `Already ${dir < 0 ? 'first' : 'last'}` : into ? `Moved, in ${into}` : 'Moved'); }
    const g = groupOf(id);
    if (!g) return;
    if (!g.items[g.at + dir]) return toast(`Already ${dir < 0 ? 'first' : 'last'} in ${g.title}`);
    change(() => { L.step(s, id, by(), dir, Date.now()); reveal(id); }, `Now ${g.at + dir + 1} of ${g.items.length} in ${g.title}`);
  }
  const place = i => { const g = groupOf(i.id); return g && g.items.length > 1 ? `<span role="status">${g.at + 1} of ${g.items.length} in ${esc(g.title)}</span><span><button type="button" class="quiet" data-a="nudge" data-k="-1" data-id="${esc(i.id)}"${g.at ? '' : ' disabled'}>Move up</button><button type="button" class="quiet" data-a="nudge" data-k="1" data-id="${esc(i.id)}"${g.at < g.items.length - 1 ? '' : ' disabled'}>Move down</button></span>` : ''; };
  const drag = Arrange.start(view, {
    on: () => tab === 'todo' && !query && !sheet.open && !picking,
    refuses: (id, key) => Lists.on() ? '' : upcoming() ? '' : L.refuses(s, id, key, by(), Date.now()), drop, done: () => render(),
    // Groups with nothing in them aren't shown, so they appear while there's something to put in them.
    starting: () => {
      if (Lists.on() || Lists.view() === 'today') return; // everywhere it can go is already there
      if (upcoming()) return;
      let last = null;
      for (const g of L.groups(s, Date.now(), s.by, true)) {
        const have = [...view.querySelectorAll('[data-group]')].find(e => e.dataset.group === g.key);
        if (have) { last = have; continue; }
        const box = document.createElement('div');
        box.innerHTML = group(g);
        const e = box.firstChild;
        last ? last.after(e) : $('found').prepend(e);
        last = e;
      }
    }
  });
  // Swept off the list with a finger (swipe.js).
  const sweep = Swipe.start(view, { on: () => !upcoming() && !sheet.open && !picking && !drag.busy(), drop: id => { if (!L.get(s, id)) return false; if (!s.swiped) s.swiped = true; trash([id]); return true; } });
  const BY = [['date', 'By date'], ['pri', 'By priority'], ['topic', 'By list']];
  // Under the add box: the menus while typing, find and group once asked for, or a tip on a short list.
  const plan = open => s.draft || seeking || query ? (s.draft ? fields(draft(), 'n') : '') + (seeking || query ? `<label class="sr" for="find">Find a to-do or a note</label><input id="find" type="search" value="${esc(query)}" placeholder="Find…" autocomplete="off">${menu('Group', BY.find(b => b[0] === s.by)?.[1] || BY[0][1], 'id="by"', s.by, BY, s.by !== 'date')}` : '') : open > 5 || s.items.some(i => i.due || i.repeat) ? '' : open || !touch || tab === 'home' ? tip : `<p>${MIC}</p>`;
  const listed = () => query ? found() : L.groups(s, Date.now(), s.by).map((g, k) => { const plan = g.key === 'today' ? planned() : []; return plan.length ? group({ ...g, items: plan }, k) + spare(g, plan) : group(g, k); }).join('');
  // Everything's ticked off, and some of it today: that's worth saying before asking for more.
  const cleared = () => s.items.some(i => i.state === 'done' && L.dayOf(i.doneAt) === L.dayOf(Date.now()));
  // More due today than fits on a page, and nothing picked yet: the way to pick a few comes first, not last.
  const crowded = () => !s.focus && !planned().length && (L.groups(s, Date.now()).find(g => g.key === 'today')?.items.length || 0) > 5;
  // What else there is to do with a list, by name, in one line at the end of it.
  function tools(open) {
    const all = [['Empty your head', 'id="head-open" data-a="head" aria-haspopup="dialog"'], open > 1 && !s.focus && !crowded() && ['Plan my day', 'data-a="planday"'], !Routines.on() && (open || s.routines?.length || cleared()) && ['Routines', 'id="r-open" data-a="routines" aria-haspopup="dialog"'], Lists.view() === 'today' && !!byHand().length && ['Sort by date', 'id="bydate" data-a="bydate"']].filter(Boolean);
    const inside = `<div class="tools">${all.map(([name, a]) => `<button class="quiet" ${a}>${name}</button>`).join('')}</div>`, tidy = Tidy.line();
    return `${tidy ? `<section class="list tools">${tidy}</section>` : ''}<section class="list">${inside}</section>`;
  }
  /* Several at once: tap the ones to delete, or take a whole group. Every group is open, so nothing is chosen out of sight. */
  let picking = null; // the ids chosen, while choosing
  const pickBtn = '<button class="quiet" id="select" data-a="select">Select</button>';
  const pickDays = () => {
    const t = Date.now(), v = Lists.view();
    return v === 'today' ? [{ key: 'today', title: 'Today', items: L.groups(s, t).find(g => g.key === 'today')?.items || [] }, { key: 'former', title: 'Overdue', items: former(t) }]
      : L.groups(s, t, s.by);
  };
  const pickable = () => Lists.on() ? Lists.groups() : query ? [{ key: 'found', title: 'Found', items: matches().filter(i => !where[i.state]) }].filter(g => g.items.length) : pickDays().filter(g => g.items.length);
  // Where they can go: another day or another list. Notes have no days, so they only go to other lists of notes.
  function mover() {
    const here = Lists.on() ? Lists.current() : null, keep = !!here && L.get(s, here)?.list === 'keep', opt = ([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`;
    const lists = Lists.all(s).lists.filter(l => l.keep === keep && l.id !== here).map(l => ['in:' + l.id, l.text]);
    if (lists.length && here !== Lists.NONE && !keep) lists.push(['in:' + Lists.NONE, 'Not in a list']);
    const group = (name, all) => all.length ? `<optgroup label="${name}">${all.map(opt).join('')}</optgroup>` : '';
    return keep && !lists.length ? '' : `<label class="pill"><span class="sr">Move to</span><span aria-hidden="true">Move</span><select id="pick-move"><option value="" selected>Move to…</option>${keep ? '' : group('Day', [...soonest().slice(1), ['pick', 'Pick a date…'], ['none', 'No date']])}${group('List', lists)}</select></label>`;
  }
  function pickPage() {
    const all = pickable(), ids = all.flatMap(g => g.items.map(i => i.id)), n = (picking = new Set(ids.filter(id => picking.has(id)))).size;
    const kept = Lists.on() && L.get(s, Lists.current())?.list === 'keep'; // notes, which can't be finished
    const row = (i, key) => { const sub = under(i, Lists.on() ? 'list' : key, true); return `<li class="todo pick"><button class="item" role="checkbox" aria-checked="${picking.has(i.id)}" id="p-${esc(i.id)}" data-a="choice" data-id="${esc(i.id)}"><i class="box" aria-hidden="true"></i><span>${esc(i.text)}${sub ? `<small>${sub}</small>` : ''}</span></button></li>`; };
    return `${strip('Select', kept ? 'Tap what you want to move or delete.' : 'Tap what you want to finish, move or delete.')}
      <section class="list top"><div class="row between picks"><button class="quiet" id="pick-all" data-a="chooseall">${n && n === ids.length ? 'Select none' : 'Select all'}</button>${query || Lists.view() !== 'all' ? '' : menu('Group', BY.find(b => b[0] === s.by)?.[1] || BY[0][1], 'id="by"', s.by, BY, true)}<button class="quiet" data-a="unselect">Cancel</button></div></section>
      <div id="found">${all.map(g => { const whole = g.items.every(i => picking.has(i.id)); return `<section class="list" data-group="${esc(g.key)}"><h2>${esc(g.title)} <span class="n">${g.items.length}</span>${all.length > 1 ? `<span class="h-acts"><button class="quiet" id="pg-${esc(g.key)}" data-a="choosegroup" data-k="${esc(g.key)}" aria-label="${whole ? 'None' : 'All'} of these: ${esc(g.title)}">${whole ? 'None' : 'All'} of these</button></span>` : ''}</h2><ul role="list">${g.items.map(i => row(i, g.key)).join('')}</ul></section>`; }).join('')}</div>
      <div class="pickbar"><span role="status">${n ? `${n} selected` : 'None selected'}</span><span class="row">${n ? mover() : ''}${n && !kept ? '<button class="quiet" id="pick-done" data-a="donechosen">Finish</button>' : ''}<button class="main" id="pick-drop" data-a="dropchosen"${n ? '' : ' disabled'}>Delete${n ? ` ${n}` : ''}</button></span></div>`;
  }
  const adder = (open, day) => `<form id="add" class="adder"${day ? ` data-day="${day}"` : ''}><label class="sr" for="new">Add something${day ? ' for today' : ' to do'}</label><span class="ink" aria-hidden="true"></span><input id="new" value="${esc(s.draft)}" placeholder="${day ? 'Add for today…' : open ? 'Add something…' : 'Clean my room'}" autocomplete="off" enterkeyhint="done"><button class="main">Add</button></form>`;
  function howto(open) {
    const mouse = matchMedia('(hover:hover)').matches, tips = [open > 1 && !s.moved && `${mouse ? 'Drag' : 'Hold and drag'} to put things in your own order.`, open && !mouse && !s.swiped && 'Swipe left on one to delete it.'].filter(Boolean);
    return tips.length && !query ? `<p class="hint">${tips.join(' ')}</p>` : '';
  }
  // To do: Today, Upcoming, a list, or everything there is. lists.js draws the menu around them.
  function todo() {
    const routine = Routines.screen();
    if (routine) return routine;
    if (picking) return pickPage();
    if (query || seeking) Lists.to('all');
    const at = Lists.view();
    return Lists.page(!at ? null : at === 'soon' ? { html: board(), acts: ordered() } : at === 'today' ? todayPage() : wholeList());
  }
  // A way back to the order by date, once something was moved by hand.
  const byHand = () => { const t = Date.now(), v = Lists.view(), all = L.groups(s, t); return v === 'soon' ? days(t).flatMap(d => d.has).filter(i => i.pin || (i.pos && !(i.state === 'today' && i.mins) && dayOfIt(i.id) === L.addDays(t, 0))) : (v === 'today' ? all.filter(g => g.key === 'today') : all).flatMap(g => g.items).filter(i => i.pos && !(i.state === 'today' && i.mins)); }; // a day's plan is in its own order
  const ordered = () => byHand().length ? '<button class="quiet" id="bydate" data-a="bydate">Sort by date</button>' : '';
  // The start of today's list, and what's from before that. The rest is in the lists.
  const former = t => (L.groups(s, t).find(g => g.key === 'some')?.items || []).filter(i => L.lapsed(s, i, t));
  function todayPage() {
    const t = Date.now(), items = L.groups(s, t).find(g => g.key === 'today')?.items || [], plans = planned(), old = former(t), first = plans.length ? plans : items, open = list().length;
    const rows = all => `<ul role="list">${all.map(i => todoRow(i, 'today')).join('')}</ul>`;
    return {
      sub: welcome || (!open && cleared() ? 'All done for now.' : ''), acts: items.length + old.length > 1 ? pickBtn : '',
      html: `<section class="list top">${adder(open, L.addDays(t, 0))}<div class="pills" id="plan">${s.draft ? plan(open) : ''}</div>${underway()}${crowded() && !s.draft ? '<button class="line few" data-a="planday">Plan my day</button>' : ''}${Routines.on() ? Routines.line() : ''}</section>
        <div id="found"><section class="list" data-group="today"><h2 class="sr">Today</h2>${rows(first)}${items.length ? '' : `<p class="none">${cleared() ? 'All done for today.' : 'Nothing for today.'}</p>`}</section>${plans.length ? spare({ key: 'today', items }, plans) : ''}
        ${old.length ? `<section class="list fold">${fold('former', 'Overdue', old.length, old.map(i => i.text), rows(old))}</section>` : ''}${howto(items.length)}${tray()}${tools(open)}</div>`
    };
  }
  function wholeList() {
    const open = list().length;
    short ??= open <= 6;
    return { sub: '', acts: s.by === 'date' && !query ? ordered() : '', html: `<section class="list top">${adder(open)}<div class="pills" id="plan">${plan(open)}</div></section><div id="found">${listed() + howto(open) + (query ? '' : tray())}</div>` };
  }
  /* Upcoming: days side by side, a card for each thing. It starts today, and goes on two weeks at a time, a week further with each press. */
  // What comes round every day is only on the day it's due, or it would be on all of them. What's for today is all under Today, and what was put off is under tomorrow.
  let from = '', adding = ''; // the first day showing, if it isn't today, and the day with its box open
  const SHOWN = 14, plus = (day, n) => { const d = When.date(day); return When.ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
  function days(t = Date.now()) {
    const today = L.addDays(t, 0), all = L.groups(s, t), now = all.find(g => g.key === 'today')?.items || [], off = all.find(g => g.key === 'tom')?.items || [], first = from > today ? from : today;
    return Array.from({ length: SHOWN }, (_, k) => {
      const day = plus(first, k), n = Math.round((When.date(day) - When.date(today)) / L.DAY);
      if (!n) return { n, day, has: now };
      const on = onDay(day, t).filter(i => i.due === day ? !now.includes(i) : !Month.daily(i.repeat));
      return { n, day, has: L.sorted(n > 1 ? on : [...on, ...off.filter(i => !on.includes(i))], 'pin') };
    });
  }
  // On its own day it can be ticked and moved. One that's only coming round again can't: it's the same to-do.
  const its = (i, d) => !d.n || i.due === d.day || (d.n === 1 && !falls(i, d.day));
  const dayOfIt = id => { const t = Date.now(), k = L.groups(s, t).find(g => g.items.some(i => i.id === id))?.key; return k === 'today' ? L.addDays(t, 0) : k === 'tom' ? L.addDays(t, 1) : L.get(s, id)?.due || ''; };
  const AGAIN = '<svg class="again" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11a7 7 0 0 1 12-4l2 2m0-5v5h-5M19 13a7 7 0 0 1-12 4l-2-2m0 5v-5h5"/></svg>';
  function card(i, d) {
    const id = esc(i.id), top = L.topicOf(s, i), sec = top?.secs?.find(x => x.id === i.sec)?.text, late = !d.n && i.due && i.due < d.day, sub = [late ? whenTag(i) : esc(past(i) ? `Was ${atText(i)}` : atText(i)), top && esc([top.text, sec].filter(Boolean).join(' / '))].filter(Boolean).join(' · ');
    const small = sub || i.repeat ? `<small>${i.repeat ? `${AGAIN}<span class="sr">Repeats. </span>` : ''}<span>${sub}</span></small>` : '';
    return its(i, d) ? `<li class="todo card p${i.pri}" data-id="${id}"><button class="tick" id="t-${id}" data-a="finish" data-id="${id}" aria-label="Done: ${esc(i.text)}">${face(i)}</button><button class="item" id="o-${id}" data-a="edit" data-id="${id}" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight">${linked(i)}${small}</button>${binOf(i)}</li>`
      : `<li class="card later"><button class="item" id="u-${d.day}-${id}" data-a="edit" data-id="${id}" data-day="${d.day}">${esc(i.text)}${small}</button></li>`;
  }
  function board() {
    const late = former(Date.now()).length;
    const all = days(), first = all[0], name = d => !d.n ? 'Today' : d.n === 1 ? 'Tomorrow' : When.date(d.day).toLocaleDateString([], { weekday: 'long' }), date = d => When.date(d.day).toLocaleDateString([], { month: 'short', day: 'numeric' });
    return `<div class="lbar bbar"><button class="quiet" id="month" data-a="month" data-day="${first.day}" aria-haspopup="dialog">${esc(When.date(first.day).toLocaleDateString([], { month: 'long', year: 'numeric' }))}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></button>
        <div class="bgo"><button class="quiet" id="b-prev" data-a="shift" data-k="-7" aria-label="A week back"${first.n ? '' : ' disabled'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg></button><button class="quiet" id="b-today" data-a="shift" data-k="0">Today</button><button class="quiet" id="b-next" data-a="shift" data-k="7" aria-label="A week on"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 6 6 6-6 6"/></svg></button></div></div>
      <div class="board" id="found">${all.map(d => `<section class="bday" data-group="${d.day}"><h2><button class="day" id="d-${d.day}" data-a="day" data-day="${d.day}">${esc(name(d))} <small>${esc(date(d))}</small></button>${d.has.length ? `<span class="n">${d.has.length}<span class="sr"> to do</span></span>` : ''}</h2>
        <ul role="list">${d.has.map(i => card(i, d)).join('')}</ul>
        ${adding === d.day ? `<form class="ladd" data-day="${d.day}"><label class="sr" for="dn-${d.day}">Add to ${esc(name(d))}</label><input id="dn-${d.day}" placeholder="Add…" autocomplete="off" enterkeyhint="done"></form>` : `<button class="badd" id="da-${d.day}" data-a="dayadd" data-day="${d.day}"><i aria-hidden="true"></i>Add<span class="sr"> to ${esc(name(d))}, ${esc(date(d))}</span></button>`}${!d.n && late ? `<button type="button" class="quiet" id="late" data-a="anytime">See ${late} overdue</button>` : ''}</section>`).join('')}</div>`;
  }
  /* Home: the next thing, then what else is for today or, one tap away, what's coming this week. */
  // What you were in the middle of, and where you got to. Its name opens it, like any other.
  const named = i => `<div class="named p${i.pri}${i.text.length > 48 ? ' wordy' : ''}"><button class="tick" id="h-${esc(i.id)}" data-a="finish" data-id="${esc(i.id)}" aria-label="Done: ${esc(i.text)}"></button><h2><button id="hn-${esc(i.id)}" data-a="edit" data-id="${esc(i.id)}"><span>${esc(i.text)}</span></button></h2></div>`;
  function midway(i) {
    const at = [i.left ? `You left off: ${i.left}` : stepText(i), sofar(i)].filter(Boolean).join(' · ');
    return `<div class="upnext"><p>You were doing</p>${named(i)}<div class="under"><p>${esc(at)}</p>${lit(i)}</div>
      <div class="row">${act('carry', i, 'Carry on', 'main')}${s.focus ? '<button class="line" data-a="stop">Stop for now</button>' : '<button class="line" data-a="choose">Something else</button>'}</div></div>`;
  }
  // One line at most, so Home never fills up with them. What belongs to this hour comes first. The rest wait, and aren't counted as shown until they are.
  const aside = () => !s.focus && !s.rest && Routines.offer() || weekLine() || slid() || spreadOffer() || safeOffer();
  const safeOffer = () => list().length < 3 || Auth.has('sync') || !Welcome.atRisk() ? '' : '<section class="part spread" id="keepsafe"><p>Keep your list safe<small>This browser may clear it if you don’t open it for a week</small></p><button class="quiet" data-a="keep-no" aria-label="Not now: keep your list safe">Not now</button><button class="line" data-a="keep-how" aria-label="Show me how to keep your list safe">Show me</button></section>';
  // Your week, once it's over. Opened once, it's gone from here. Done always has the last seven days.
  const lately = () => { const w = !s.focus && !s.rest && LookBack.recap(s, Date.now()); return w && w.key !== s.recap ? w : null; };
  const weekLine = () => lately() ? `<section class="part spread" id="recap"><p>Your week<small>What you got done</small></p><button class="line" data-a="recap" aria-label="See your week">See it</button></section>` : '';
  function home() {
    const t = Date.now(), all = L.groups(s, t), every = all.flatMap(g => g.items), today = all.find(g => g.key === 'today')?.items || [], f = s.focus, mid = L.get(s, resume), back = mid && mid.state !== 'done' && (!f || f.id === mid.id), i = back ? mid : f ? L.get(s, f.id) : current();
    const mine = planned(), now = (mine.length ? mine : today).filter(x => x !== i);
    const [en, ja] = greeting(), about = i && facts(i);
    const day = new Date(t).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
    return `<section class="band hero"><p class="ja" lang="ja" aria-hidden="true" title="${en.split(',')[0]}">${ja}</p>
      <div class="hello"><h1 tabindex="-1">${en}</h1><p>${welcome || day}</p></div>
      ${back ? midway(i) : i ? `<div class="upnext">${named(i)}<div class="under">${f ? `<p>${[timing(f, t), esc(sofar(i))].filter(Boolean).join(' · ')}</p>` : about ? `<p>${esc(about)}</p>` : '<p></p>'}${lit(i)}</div>
        <div class="row">${f ? '<button class="main" data-a="go" data-to="timer">Back to it</button>' : `${L.waits(i, t) && i.state !== 'today' ? '' : act('start', i, s.rest?.r && s.rest.id === i.id ? `Start round ${s.rest.r.k}` : rounds() ? `Start ${rounds().of} rounds` : `Start ${len(i)} min`, 'main')}${every.length > 1 ? '<button class="line" data-a="choose">Something else</button>' : ''}`}</div>${nearly() ? `<div class="soonest">${ahead()}</div>` : ''}</div>` : `<div class="upnext"><h2>${cleared() ? 'All done for now' : 'What’s on your mind?'}</h2>${cleared() ? '<p>Rest, or add something.</p>' : ''}</div>`}</section>
      <div class="home">
        <section class="part"><form id="add" class="adder"><label class="sr" for="new">Add something to do</label><span class="ink" aria-hidden="true"></span><input id="new" value="${esc(s.draft)}" placeholder="Add something…" autocomplete="off" enterkeyhint="done"><button class="main">Add</button></form><div class="pills" id="plan">${s.draft || !every.length ? plan(0) : ''}</div></section>
        ${aside()}
        ${every.length < 2 && !every.some(x => x.due) ? '' : `<section class="part"><div class="due" role="group" aria-label="What to show"><button id="due-now" aria-pressed="true">Today</button><button id="due-soon" data-a="due" aria-pressed="false">Upcoming</button></div>
          <div id="due-list">${forToday(now, every.filter(x => x !== i && !x.due), leftOut(mine, today, i))}</div></section>`}</div>`;
  }
  // With nothing else for today, things without a day are there to pick from.
  // What a plan left out is still said, as some of it may be due today.
  const leftOut = (plan, today, i) => plan.length ? today.filter(x => x !== i && !plan.includes(x)).length : 0;
  function forToday(now, loose, out = 0) {
    const ifTime = out ? `<button class="quiet" id="due-spare" data-a="sparetime">${out} more if there’s time</button>` : '';
    if (out && !now.length) return `<p class="none">Nothing else in your plan.</p>${ifTime}`;
    const from = now.length ? now : loose, more = from.length - 3;
    return `${now.length ? '' : '<p class="none">Nothing else for today.</p>'}${from.length ? `${now.length ? '' : '<h3>Any time</h3>'}<ul role="list">${from.slice(0, 3).map(x => todoRow(x, 'today')).join('')}</ul>` : ''}${more > 0 ? `<button class="quiet" id="due-all" data-a="go" data-to="todo">${more} more</button>` : ''}${ifTime}`;
  }
  // What falls on a day, counting the days a repeat will come round to.
  const falls = (i, day) => {
    if (!i.due || i.due > day) return false;
    if (i.due === day || !i.repeat) return i.due === day;
    let d = i.base || i.due;
    for (let k = 0; k < 800 && d < day; k++) d = When.next(i.repeat, d, When.date(d).getTime() + L.DAY / 2);
    return d === day && !(i.repeat.end && day > i.repeat.end);
  };
  const onDay = (day, t) => ['inbox', 'today', 'later'].flatMap(st => L.inState(s, st)).filter(i => falls(i, day) || (day === L.addDays(t, 0) && i.due && ((i.due < day && !L.lapsed(s, i, t)) || (L.spreading(i) && !L.rested(i, t))))).sort((a, b) => (a.at || '99').localeCompare(b.at || '99') || (a.pri || 9) - (b.pri || 9));
  function dayList(day) { const has = onDay(day, Date.now()); return has.length ? has.map(i => { const sub = [atText(i), When.repeatText(i.repeat, i.base || i.due)].filter(Boolean).join(' · '); return `<li><span class="slot">${face(i)}</span><button type="button" class="item" data-a="edit" data-id="${esc(i.id)}" data-day="${day}">${esc(i.text)}${sub ? `<small>${esc(sub)}</small>` : ''}</button></li>`; }).join('') : '<li class="none">Nothing planned. That’s fine.</li>'; }
  function monthSheet(day, at = 'day') { const today = L.addDays(Date.now(), 0); Month.open(day || today, at, { today, on: k => onDay(k, Date.now()), often: i => When.repeatText(i.repeat, i.base || i.due), esc, show: open }); }
  // From the month, Back goes back to it. A day gone by shows what was on it, but there's no use adding to it.
  function daySheet(day, from = '') {
    const gone = day < L.addDays(Date.now(), 0);
    open(`<form id="dayform" class="stackup" data-day="${day}" data-from="${from}"><h1 tabindex="-1" autofocus>${esc(When.date(day).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }))}</h1>
      <ul role="list" id="daylist">${dayList(day)}</ul><p id="said" role="status"></p>
      ${gone ? '' : `<label><span class="sr">Add something to this day</span><span class="join"><input id="daybox" autocomplete="off" enterkeyhint="done" placeholder="Add to this day" value="${esc(typed.get(`day ${day}`) || '')}"><button class="line">Add</button></span></label>`}
      ${from ? `<button type="button" class="quiet back" data-a="month" data-day="${day}">Back</button>` : out()}</form>`);
  }
  const touch = matchMedia('(pointer:coarse)').matches;
  const tip = '<p>Try “gym every tue” or “essay fri 3pm”</p>', MIC = touch ? 'You can say it too: tap the microphone on your keyboard.' : `You can say it too: in any box, press ${/Mac/.test(navigator.platform) ? 'the microphone key' : 'Windows and H'}.`;
  const where = { note: 'Note', done: 'Done' };
  // What a to-do can be found by: its own words, and the names of its list and section.
  const wordsOf = (by = new Map(s.items.map(i => [i.id, i])), short = alone()) => i => { if (i.state === 'note' && !i.kept && !short(i)) return null; const list = [by.get(i.parent)].find(x => x?.list || (x && i.state !== 'note')); return [i.text, i.step, i.left, i.desc, ...(i.steps || []).map(x => x.text), list?.text, list?.secs?.find(x => x.id === i.sec)?.text].filter(Boolean).join(' '); };
  // Its date, time and priority find it too, after those with the words themselves.
  const matches = (q = query) => { const words = wordsOf(), a = When.sought(q, Date.now(), { dmy }), own = [], by = []; for (const i of [...s.items].reverse()) { const w = words(i); if (w === null) continue; if (Notes.match(w, q)) own.push(i); else if (a && !where[i.state] && When.fits(i, a) && (!a.words || Notes.match(w, a.words))) by.push(i); } return [...own, ...by.sort((x, y) => (x.due || '9').localeCompare(y.due || '9') || (x.at || '99').localeCompare(y.at || '99'))].sort((a, b) => !!where[a.state] - !!where[b.state]); };
  // One search for both tabs. The tab it's used on comes first. A map's topics are found with the map.
  // A search that finds nothing is tried again with the nearest words there are, and says so.
  function found(q = query, notesFirst = false, mended = false) {
    const hits = matches(q);
    const pages = Notes.search(q), todos = hits.length ? `<section class="list"><h2>To-dos <span class="n">${hits.length}</span>${tab === 'todo' && !mended && hits.some(i => !where[i.state]) ? `<span class="h-acts">${pickBtn}</span>` : ''}</h2><ul role="list">${hits.slice(0, 50).map(i => where[i.state] ? li(i, `<small>${where[i.state]}</small>`) : todoRow(i)).join('')}</ul></section>` : '';
    const all = (notesFirst ? pages + todos : todos + pages) + Stickies.search(x => Notes.match(x, q)), gone = mended ? '' : globalThis.Binned?.among?.(x => Notes.match(x, q)) || '', near = !all && !gone && !mended && Notes.mend(q, [...s.items.map(wordsOf()).filter(Boolean), ...Notes.texts(), ...Stickies.texts()]), again = near && found(near, notesFirst, true);
    return all + gone || (again && `<section class="list"><p>Nothing for “${esc(q.trim())}”. Showing “${esc(near)}”.</p></section>${again}`) || (mended ? '' : '<section class="list"><p>Nothing found.</p></section>');
  }

  /* Notes, and the maps among them */
  // To-dos that were made into notes, from before there were pages. The ones on a map are there.
  const alone = (up = new Set(L.topics(s).map(i => i.id))) => i => i.state === 'note' && !!i.apart && !up.has(i.id) && !i.hub && !i.parent;
  const loose = () => section('Short notes', '', s.items.filter(alone()).reverse());
  const notes = () => Notes.screen();
  const mapTools = { logic: L, task: id => asTask(id), get items() { return s.items; }, get hub() { return s.hub; }, change, finish: id => actions.finish({ id }),
    open: id => edit(L.get(s, id)), opened: id => Notes.at(id), back: () => Notes.actions['note-list'](),
    add: (text, parent = '', state = 'later', hub) => { let made; change(() => { [made] = L.capture(s, text, Date.now()); if (made) { made.parent = parent; made.state = state; if (hub) made.hub = true; if (state === 'note') L.plan(made, { due: '' }, Date.now()); } }); return made && L.get(s, made.id); } };

  /* Google: always optional. Nothing joins the list until it's picked. */
  const SERVICES = { classroom: ['Classroom', 'Pick assignments to add. You still hand them in there.'], calendar: ['Calendar', 'Your next event shows on the Timer, and in Plan my day.'], sync: ['Sync', 'The same list on every device, kept in your Google Drive'] };
  const TROUBLE = { blocked: 'wouldn’t share this. A school account may need an admin to allow it.', offline: 'can’t be reached while you’re offline.', busy: 'is busy. Trying again later.', server: 'isn’t answering. Trying again later.' };
  let problems = {};
  const entry = e => `<li><span class="item">${esc(e.title)}<small>${esc([e.from === 'calendar' && e.at ? (e.allDay ? new Date(e.at).toLocaleDateString([], { weekday: 'long' }) : whenText(e.at)) : dueText(e), e.about].filter(Boolean).join(' · '))}</small></span><button class="line" id="o-${esc(e.key)}" data-a="take" data-key="${esc(e.key)}" aria-label="Add: ${esc(e.title)}">Add</button><button class="quiet" data-a="wave" data-key="${esc(e.key)}" aria-label="Hide: ${esc(e.title)}">Hide</button></li>`;
  // The next event or to-do with a time today, with how long there is until it. Kept up to date by tick(). In its last ten minutes it stays in sight.
  // A routine isn't any one to-do, so nothing is left out while one is showing.
  const busyOn = () => Routines.running() ? null : L.get(s, s.focus?.id || s.rest?.id) || current();
  const nextUp = (i = busyOn()) => L.nextUp(s, i?.id, Date.now(), Auth.has('calendar') ? Google.nextUp(Google.feed().calendar, Date.now()) : null);
  // What to show for it: one that has just begun goes first.
  const atHand = () => L.justBegun(s, busyOn()?.id, Date.now()) || nextUp();
  // It would begin before going on for another turn was over.
  const pressing = () => { const e = atHand(); return !!e && e.at - Date.now() < ((s.focus?.r?.mins || 5) + 1) * 6e4; };
  function soonText(e) {
    const m = Math.ceil((e.at - Date.now()) / 6e4);
    if (m < 1) return `${clock(e.at)}, now`;
    return `${clock(e.at)}, ${m < 60 ? `in ${m} min` : `in ${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ''}`}${e.at - Date.now() > 6e4 && !s.rest && !Routines.running() && s.focus?.since !== null && runs() > e.at ? '. This timer goes past it' : ''}`;
  }
  // When the timer on screen would end.
  const runs = () => Date.now() + (s.focus ? L.left(s.focus, Date.now()) : (rounds()?.mins || len(current())) * 6e4);
  const ahead = () => { const e = atHand(); return e ? `<p class="ahead" id="ahead"${e.at - Date.now() > 10 * 6e4 ? ' data-fades' : ''}>${esc(cut(e.title))}<small>${esc(soonText(e))}</small></p>` : ''; };
  // Everything on offer, kept out of the way in one folded line under the person's own list.
  let putBack = ''; // what Undo should offer again
  // Keeps the place in the offers, for a keyboard: the one after the one that's going, or the one before it.
  const after = key => { const all = [...view.querySelectorAll('[data-a=take]')], k = all.findIndex(b => b.dataset.key === key), id = (all[k + 1] || all[k - 1])?.id; return () => ($(id) || $('f-google'))?.focus({ preventScroll: true }); };
  const choices = () => Google.choices(Google.feed(), new Set(s.items.map(i => i.url).filter(Boolean)), Date.now());
  function tray() {
    if (!Auth.user()) return '';
    const { work, events } = choices(), fresh = Google.unseen(work).length, isOpen = opened.has('google');
    if (isOpen) Google.see(work);
    // Two kinds, a few at a time. Events are for looking at more than for adding, so they wait for a tap, unless they're all there is.
    const part = (k, es) => { const some = whole.has(k) || es.length <= FEW + 1 ? es : es.slice(0, FEW); return `<ul role="list">${some.map(entry).join('')}</ul>${some.length < es.length ? more(k, `Show ${es.length - FEW} more`, es[FEW]) : ''}`; };
    const more = (k, label, next) => `<button class="quiet rest" data-a="unfold" data-k="${k}" data-next="${esc(next.key)}">${label}</button>`;
    const inside = work.length ? part('g-work', work) + (!events.length ? '' : whole.has('g-events') ? `<h3>This week</h3>${part('g-all', events)}` : more('g-events', 'Calendar events', events[0])) : part('g-all', events);
    const stale = Object.keys(problems).some(k => Auth.has(k)) && !Auth.expired() ? '<p>I couldn’t check just now, so this is from last time.</p>' : '';
    const out = Auth.expired() ? `<section class="list ranout"><p>${Auth.has('classroom') || Auth.has('calendar') ? 'Your Google sign-in ran out.' : 'Syncing is paused. Your Google sign-in ran out.'} <button class="quiet" data-a="signin">Sign in again</button></p></section>` : '';
    return `${work.length || events.length ? `<section class="list fold">${fold('google', work.length ? 'From Classroom' : 'From Calendar', fresh && !isOpen ? `${fresh} new` : 0, (work.length ? work : events).map(e => e.title), stale + inside)}</section>` : ''}${out}`;
  }
  function account() {
    const u = Auth.user();
    if (!u && !Auth.available()) return '';
    const row = k => { const on = Auth.has(k), name = SERVICES[k][0], wrong = on && TROUBLE[problems[k]]; return `<div class="row between"><span>${name}<small>${wrong ? `${name} ${wrong}` : SERVICES[k][1]}</small></span><button class="line" data-a="${on ? 'unlink' : 'link'}" data-k="${k}" aria-label="${on ? 'Disconnect' : 'Connect'} ${name}">${on ? 'Disconnect' : 'Connect'}</button></div>`; };
    if (Auth.expired()) return `<div class="row between"><span>Your sign-in ran out<small>Your to-dos and notes are still here.</small></span><button class="line" data-a="signin">Sign in again</button></div>
      <div class="row"><button class="quiet" data-a="signout">Sign out</button><span id="google" role="status"></span></div>`;
    return `<p>${u ? '' : 'Pick any of these. Google asks you to sign in first. '}Nothing joins your list until you add it.</p>${Auth.offered.map(row).join('')}
      ${u ? '<div class="row"><button class="quiet" data-a="signout">Sign out</button><span id="google" role="status"></span></div>' : ''}`;
  }
  // Just back from connecting: says what came of it, once that's known.
  let joined = '';
  function welcomeBack(k) {
    const n = choices().work.length;
    if (TROUBLE[problems[k]] && k !== 'sync') return [`Connected, but ${SERVICES[k][0]} ${TROUBLE[problems[k]]}`];
    if (k === 'sync') return ['Connected. Your list will match on every device you connect.'];
    if (k === 'calendar') return ['Connected. Your next event will show on the Timer.'];
    return n ? [`Connected. ${n === 1 ? 'One assignment is' : `${n} assignments are`} there to pick from, when you want.`, null, '<button data-a="gopick">Look</button>'] : ['Connected. New assignments will show under To do.'];
  }
  async function refreshGoogle() {
    if (!Auth.user() || Auth.expired()) return;
    problems = await Google.refresh().catch(() => ({}));
    if (joined) { const how = joined; joined = ''; toast(...welcomeBack(how)); }
    if (tab !== 'done' && !sheet.open && !typing()) render();
  }
  // Typing is never interrupted: the list changes underneath and is redrawn afterwards.
  const typing = () => drag.busy() || (/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) && view.contains(document.activeElement));
  let shareTimer, cramped = false, missed = 0;
  function share(wait = 0) {
    clearTimeout(shareTimer);
    shareTimer = 0;
    if (!Auth.has('sync') || Auth.expired()) return;
    shareTimer = setTimeout(() => {
      shareTimer = 0;
      if (sheet.open) return share(5000);
      Sync.run(() => s, next => { s = next; save(); toast(''); if (!sheet.open && !typing()) render(); }).then(r => { missed = 0; if (r === 'soon') share(16e3); }, e => {
        // No connection, or Google is busy: tried again by itself, less and less often.
        if (e?.why && !shareTimer) share(Math.min(3e5, 1e4 * 2 ** missed++));
        if (e?.name === 'QuotaExceededError' && !cramped) { cramped = true; toast('Out of room, so syncing is paused. Copy a backup from Settings.'); } });
    }, wait);
  }

  /* Done */
  // How long it took: in words, and as a line of light right after them, in every scene. Nothing if it wasn't timed.
  const lasted = ms => LookBack.minutes(ms) ? `<small>${LookBack.minutes(ms)}</small>${shine(ms / 6e4)}` : '';
  const done = () => LookBack.render(s, Date.now(), { esc, strip, fold, row: (i, ms) => `<li class="finished"><button class="item" data-a="edit" data-id="${esc(i.id)}"><i class="donetick${ms ? ' partly' : ''}" aria-hidden="true"></i><span>${esc(i.text)}</span>${lasted(ms || i.spent)}</button></li>` }) + (allHere ? Binned.link() : '');

  let scene = '';
  function look() {
    Scene.shade(s.shade); // first, so the app opens in the right one
    if (scene !== s.scene) Scene.set(scene = s.scene);
    else Scene.place();
    Scene.still(s.still);
    if (!s.focus) Scene.progress(0);
  }
  // How to find a control again after the page is redrawn, so the keyboard keeps its place.
  const spot = e => e?.id ? `#${CSS.escape(e.id)}` : e?.dataset?.a ? ['a', 'id', 'm', 'day', 'k', 'to'].map(k => e.dataset[k] === undefined ? '' : `[data-${k}="${CSS.escape(e.dataset[k])}"]`).join('') : '';
  // What the page was drawn for. It goes out of date when it's left open.
  const era = () => `${L.addDays(Date.now(), 0)} ${L.dayOf(Date.now())} ${greeting()[0]}`;
  let drawnFor = '';
  // What on Home and in today's list depends on the time: which times have gone by, what's nearly here, and how long there is to start something before it.
  const NEARLY = 30 * 6e4, nearly = () => { const e = atHand(); return !!e && e.at - Date.now() <= NEARLY; };
  const byNow = () => { const t = Date.now(), day = L.addDays(t, 0); return `${s.items.filter(i => i.at && i.due === day && i.state !== 'done' && L.moment(i) <= t).length} ${nearly()} ${nearly() && len(current())} ${pressing()}`; };
  let drawnBy = '', looked = 0;
  // Once a minute, and never under someone's hands.
  function passing() {
    const m = Math.floor(Date.now() / 6e4);
    if (m === looked) return;
    looked = m;
    if ((tab === 'home' || (tab === 'timer' && (s.focus ? s.focus.since !== null && L.left(s.focus, Date.now()) <= 0 : s.rest)) || (tab === 'todo' && !upcoming() && !picking && !seeking && !view.querySelector('.run,details[open]'))) && !sheet.open && !typing() && drawnBy !== byNow()) render();
  }
  function render(focusTop) {
    if (early()) return;
    if (drag.busy()) return drag.cancel(); // it draws again once let go
    if (sweep.busy()) return; // so does this
    if (s.focus && (s.focus.id !== resume || (s.focus.since !== null && L.left(s.focus, Date.now()) > 0))) resume = ''; // it's been carried on, or something else has begun
    if (resume !== onOffer()) keepOffer(resume);
    drawnFor = era(); drawnBy = byNow(); tints = null;
    const a = document.activeElement, same = spot(a), sel = a?.selectionStart, inView = view.contains(a);
    // Ticking something off moves on to the next one, not back to the top.
    const ticks = a?.matches('.todo .tick') ? [...view.querySelectorAll('.todo .tick')].filter(e => e.checkVisibility?.() ?? true) : [], near = (ticks[ticks.indexOf(a) + 1] || ticks.at(-2))?.id;
    if (tab !== 'todo' && Routines.leave()) save();
    Motion.before(view);
    view.innerHTML = { home, todo, timer, notes, done }[tab]();
    const back = inView && ((same && view.querySelector(same)) || (near && $(near)));
    if (back) { back.focus({ preventScroll: true }); if (sel != null) try { back.setSelectionRange(sel, sel); } catch {} }
    else if (inView || focusTop) view.querySelector('h1')?.focus({ preventScroll: true });
    document.querySelectorAll('nav button').forEach(b => b.dataset.to === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    if ($('map')) MindMap.render($('map'), mapTools); else globalThis.MindMap?.close();
    if (tab !== 'todo') { short = null; seeking = false; picking = null; }
    if (tab === 'notes') Notes.after();
    { const n = planned().length || L.groups(s, Date.now()).find(g => g.key === 'today')?.items.length || 0; $('count').textContent = n ? `\u00a0${n}` : ''; }
    document.body.dataset.tab = tab === 'notes' && Notes.inside() ? 'map' : tab; // a note or a map has the page to itself
    document.body.dataset.bars = tab === 'timer' && s.focus && s.focus.since !== null && L.left(s.focus, Date.now()) > 0 ? 'focus' : '';
    // The other tabs have their own box, so there's only ever one.
    document.querySelector('footer').hidden = tab !== 'timer' || !s.focus || L.left(s.focus, Date.now()) <= 0;
    box.placeholder = s.focus ? 'Park a thought' : 'Add something…';
    document.title = 'Just This';
    look();
    Tide.draw(view.querySelector('.now'), tab === 'timer' && !s.rest && (s.focus ? L.get(s, s.focus.id) : current()));
    tick();
    Stickies.draw();
    Ink.paint();
    calmDown();
    mark();
    Motion.after(view, tab, tab === 'notes' ? Notes.inside() ? 'page' : 'list' : tab !== 'timer' ? view.querySelector('.run') ? `run${s.run?.n}` : '' : s.rest ? 'break' : !s.focus ? 'ready' : L.left(s.focus, Date.now()) > 0 ? 'going' : 'over');
  }

  // Once the timer is going, all but the essentials fade (quiet.js). Anything that needs a choice brings them back: a pause, time's up, or enough for today.
  function calmDown() {
    const f = s.focus, i = f && L.get(s, f.id), on = tab === 'timer' && !s.shown && document.body.dataset.bars === 'focus' && !view.querySelector('.met');
    Quiet.set(on, on ? `${f.id} ${f.since} ${f.total} ${!!i.tally && i.tally.n >= i.tally.of} ${!!i.steps && !i.step}` : '');
  }

  /* The browser's Back: out of what's open, then to Home, then out of the app. */
  // Each step in gets a place in the browser's history. n counts them, and deep is how far in that place was.
  // Steps out by hand leave places behind, and Back passes over those.
  const inner = () => sheet.open && sheet.querySelector('.back:not([data-a=close])');
  const practising = () => tab === 'notes' && $('n-back')?.dataset.a === 'note-stop';
  const deep = () => (tab !== 'home') + !!picking + (tab === 'todo' && Lists.inside()) + (tab === 'notes' && Notes.inside()) + practising() + sheet.open + !!inner() + !!$('welcome');
  const spotAt = () => history.state?.n ? history.state : { n: 0, deep: 0 };
  let reached = spotAt().n;
  function mark() {
    for (let p = spotAt(); p.deep < deep(); p = spotAt()) { reached = p.n + 1; history.pushState({ n: reached, deep: p.deep + 1 }, ''); }
  }
  function stepOut() {
    if ($('welcome')) { $('welcome').close(); return $('welcome')?.remove(); }
    if (sheet.open) return inner() ? inner().click() : sheet.close();
    if (practising()) return $('n-back').click();
    if (picking) return actions.unselect();
    if (tab === 'todo' && Lists.inside()) return Lists.back();
    if (tab === 'notes' && Notes.inside()) return actions['note-list']({});
    actions.go({ to: 'home' });
  }
  history.scrollRestoration = 'manual';
  addEventListener('popstate', () => {
    const p = spotAt(), back = p.n < reached;
    if (!p.n && location.hash) return; // a bookmark, read by quick()
    reached = p.n;
    if (!back) return; // Forward has nothing to open again
    if (deep() <= p.deep) return history.back();
    for (let k = 0; k < 5 && deep() > p.deep; k++) stepOut();
  });

  /* Sheets */
  let openedBy = '';
  function open(html) { if (!sheet.open) openedBy = spot(document.activeElement); const last = sheet.open && sheet.querySelector('h1')?.textContent; sheet.innerHTML = html; if (last && last !== sheet.querySelector('h1')?.textContent) { sheet.scrollTop = 0; Motion.turn(sheet); } sheet.setAttribute('aria-label', sheet.querySelector('h1')?.textContent || 'Just This'); if (!sheet.open) sheet.showModal(); else sheet.querySelector('[autofocus]')?.focus(); mark(); }
  // Never leaves the keyboard nowhere.
  function settle(at) { if (document.activeElement === document.body) ((at && document.querySelector(at)) || view.querySelector('h1'))?.focus({ preventScroll: true }); }
  // What a to-do was before its sheet opened, for Undo.
  let before = null;
  // Where it is now, if that's another day, as it may have left the page.
  const wentTo = (was, i) => (was?.due || '') === (i.due || '') || i.state === 'note' || (i.due && i.due < L.addDays(Date.now(), 0)) ? 'Changed' : `Moved to ${i.due ? dayText(i.due).replace(/^T(?=oday|omorrow)/, 't') : groupOf(i.id)?.key === 'today' ? 'today' : 'Any time'}`;
  const said = i => i && JSON.stringify([i.text, i.due, i.at, i.pri, i.repeat, i.parent, i.est]);
  // What's folded away still says what's in it.
  const kept = i => [i.pri && `${PRI[i.pri]} priority`, atText(i), i.est && lasting(i.est), L.topicOf(s, i)?.text].filter(Boolean).join(' · ');
  const replan = i => { $('e-plan').innerHTML = fields(i, 'e', 'due'); $('e-rest').innerHTML = fields(i, 'e', 'rest'); $('e-kept').textContent = kept(i); $('e-spread').innerHTML = spreadRow(i); $('e-stop').innerHTML = stopRow(i); };
  // The day a repeat ends, if it does. It has to leave room for at least one more.
  const secondOf = i => When.next(i.repeat, i.base || i.due, When.date(i.base || i.due).getTime() + L.DAY / 2);
  const skips = i => i.repeat?.off ? `<p class="row between"><span>Not on ${esc(i.repeat.off.map(d => When.date(d).toLocaleDateString([], { month: 'short', day: 'numeric' })).join(', '))}</span><button type="button" class="quiet" data-a="unskip" data-id="${esc(i.id)}">Put back</button></p>` : '';
  const stopRow = i => skips(i) + (i.repeat && i.due ? `<label><span>Repeats until <small id="e-no-end"${i.repeat.end ? ' hidden' : ''}>no end</small></span><input id="e-end" type="date" min="${secondOf(i)}" value="${esc(i.repeat.end || '')}"></label>` : '');
  // Which section of its list it's in, if the list has any.
  const inSection = i => { const secs = L.get(s, i.parent)?.secs; return secs ? `<label>Section<select id="e-sec"><option value="">None</option>${secs.map(x => `<option value="${esc(x.id)}"${x.id === i.sec ? ' selected' : ''}>${esc(x.text)}</option>`).join('')}</select></label>` : ''; };
  const shortDay = day => When.date(day).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  let came = { id: '', day: '' }; // the day it was opened from, when that's a later one of a repeat
  function edit(i, day = '') {
    came = { id: i.id, day: day && i.repeat && day !== i.due && falls(i, day) ? day : '' };
    if (before?.id !== i.id) before = { id: i.id, was: clone(s) };
    const id = esc(i.id), note = i.state === 'note', plain = note || i.state === 'done', topics = s.items.filter(x => x.state === 'note' && !x.kept && x.id !== i.id), topic = L.topicOf(s, i)?.text || '';
    // Starting is the hard part, so it comes first. While something else is being timed, this one takes over, and the other keeps its place.
    const ready = !plain && !s.focus;
    // The heading takes focus, so opening this on a phone doesn't bring up the keyboard.
    open(`<form method="dialog" class="edit"><h1 class="sr" tabindex="-1" autofocus>${note ? 'Edit note' : 'Edit to-do'}</h1><label><span class="sr">What it is</span><textarea id="e-text" data-f="text" data-id="${id}" rows="2">${esc(i.text)}</textarea></label><label><span class="sr">Details</span><textarea id="e-desc" data-f="desc" data-id="${id}" rows="1" maxlength="16000" placeholder="Details">${esc(i.desc || '')}</textarea></label>
      ${source(i) || address(i)}${plain ? '' : `<div class="pills" id="e-plan" data-id="${id}">${fields(i, 'e', 'due')}</div>
      <div class="ways onward">${came.day ? `<button type="button" data-a="skipday" data-id="${id}" data-day="${came.day}">Skip ${esc(shortDay(came.day))}<small>The others stay</small></button>` : ''}<button type="button" data-a="split" data-id="${id}">Break it down${!i.tally && stepText(i) ? `<small>${esc(stepText(i))}</small>` : ''}</button><span id="e-spread">${spreadRow(i)}</span><button type="button" data-a="remind" data-id="${id}">${i.remind ? 'Change the reminder' : 'Remind me'}${i.remind ? `<small>${esc(remindText(i))}</small>` : ''}</button></div>
      <details><summary><span>Priority, time and list<small id="e-kept">${esc(kept(i))}</small></span></summary><div class="stackup">
        <div class="pills" id="e-rest" data-id="${id}">${fields(i, 'e', 'rest')}</div>
        <div class="pair"><label><span>Time <small id="e-no-at" ${i.at ? 'hidden' : ''}>not set</small></span><input id="e-at" type="time" value="${esc(i.at)}"></label><label>List<input id="e-topic" list="e-topics" value="${esc(topic)}" placeholder="None" autocomplete="off"></label></div>
        <div id="e-stop">${stopRow(i)}</div>
        <label>How long it takes<select id="e-est">${lengths(i.est).map(([v, l]) => `<option value="${v}" ${v === String(i.est || '') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <datalist id="e-topics">${topics.map(x => `<option value="${esc(x.text)}">`).join('')}</datalist><span id="e-in">${inSection(i)}</span>
        <div class="row between" id="e-place">${place(i)}</div>
        <div class="row">${act('note', i, 'Make it a note', 'quiet')}</div></div></details>`}
      <div class="row">${ready ? act('start', i, 'Start', 'main') : ''}<button class="${ready ? 'line' : 'main'}">Close</button>${i.state === 'done' ? act('again', i, 'Put back') : note ? act('task', i, 'Make it a to-do') : ready ? '' : s.focus?.id === i.id ? act('take-up', i, 'Back to it') : act('start', i, 'Switch to this')}${act('drop', i, 'Delete', 'quiet')}</div></form>`.replace(/<button (?=class="(?:main|line|quiet)" data-a)/g, '<button type="button" '));
  }
  /* Something big, spread over the days it has left */
  const until = i => `${Pace.each(L.pile(i), L.perDay(i, Date.now()).n)} until ${dayText(i.due)}`;
  const spreadRow = i => L.spreading(i) && L.perDay(i, Date.now()) || L.spreadable(i, Date.now()) ? `<button type="button" data-a="spread" data-id="${esc(i.id)}">${L.spreading(i) ? 'Spread out' : 'Spread it out'}<small>${esc(until(i))}</small></button>` : '';
  // Where a to-do went when its day had gone by. Said once, on Home, and gone tomorrow. The one at the top of the page is in plain sight already.
  function slid() {
    const had = JSON.stringify(s.slid), top = current(), all = s.focus || s.rest ? [] : L.slipped(s, Date.now()).filter(x => x !== top), [i, j] = all;
    if (JSON.stringify(s.slid) !== had) saveSoon();
    if (!i) return '';
    const names = all.length > 2 ? `${cut(i.text)}, ${cut(j.text)} and others` : j ? `${cut(i.text)} and ${cut(j.text)}` : cut(i.text);
    return `<section class="part spread" id="slid"><p>${esc(names)}<small>${j ? 'Still to do. They’re under Overdue in To do.' : `${esc(dayText(i.due))}, still to do. It’s under Overdue in To do.`}</small></p>${j ? '<button class="line" data-a="anytime">Look</button>' : `<button class="line" data-a="totoday" data-id="${esc(i.id)}" aria-label="Do it today: ${esc(i.text)}">Do it today</button>`}</section>`;
  }
  // Offered once, on Home, on a day after it was written down. Left alone, it's gone tomorrow.
  function spreadOffer() {
    const day = L.dayOf(Date.now()), i = !s.focus && !s.rest && L.offer(s, Date.now());
    if (!i || (offered.day === day && offered.id !== i.id)) return '';
    offered = { day, id: i.id };
    if (!i.spread) { i.spread = { on: false, day }; saveSoon(); }
    const b = (a, label, cls) => `<button class="${cls}" data-a="${a}" data-id="${esc(i.id)}" aria-label="${esc(`${label}: ${i.text}`)}">${label}</button>`;
    return `<section class="part spread"><p>${esc(cut(i.text))}<small>${esc(until(i))}?</small></p>${b('spreadset', 'Spread it out', 'line')}${b('spreadno', 'No', 'quiet')}</section>`;
  }
  let offered = { day: '', id: '' };
  function spreadSheet(i) {
    const p = L.pile(i), now = L.spreading(i) && L.perDay(i, Date.now())?.n, id = esc(i.id);
    open(`<div class="stackup"><h1 tabindex="-1" autofocus>A little each day</h1><p>${esc(cut(i.text))}, due ${esc(dayText(i.due))}</p>
      <div class="ways">${Pace.speeds(p, ...L.since(i, Date.now())).map(({ n, by }) => `<button type="button" data-a="spreadset" data-id="${id}" data-n="${n}" aria-pressed="${n === now}">${Pace.each(p, n)}<small>${n === now ? 'Now. ' : ''}Done by ${esc(dayText(by).replace(/^To/, 'to'))}</small></button>`).join('')}</div>
      <div class="row">${L.spreading(i) ? `<button type="button" class="line" data-a="spreadoff" data-id="${id}">Stop spreading it</button>` : ''}<button type="button" class="quiet" data-a="close">Close</button></div></div>`);
  }

  /* Small steps */
  // On the Timer: a button before starting, and only the current step while it runs.
  const split = i => `<button type="button" class="quiet" data-a="split" data-id="${esc(i?.id || '')}">${!i?.steps && !s.focus ? 'Break it down' : 'Steps'}</button>`;
  function stepNow(i, over) {
    if (!i.step && !i.steps) return '';
    if (!i.step) return `<p class="stepdone">That’s every step. Is the whole thing done?</p>`;
    const n = i.steps ? i.steps.findIndex(x => !x.done) + 1 : 1;
    return `<div class="stepnow said"><span>${esc(i.step)}<small>${today(i) ? `Step ${Math.min(today(i).did + 1, today(i).n)} of ${today(i).n} today` : i.steps?.length > 1 ? `Step ${n} of ${i.steps.length}` : 'First step'}</small></span></div>`;
  }
  // While there are steps, the big button is for the one in front of you. Done with all of it is under More.
  const stepOne = (i, cls) => `<button type="button" class="${cls}" id="stepnow" data-a="ticked" data-id="${esc(i.id)}">Step done<span class="sr">: ${esc(i.step)}</span></button>`;
  /* Counting: one tap for each worksheet, and the scene grows */
  // Once it's being counted, how many are left and one big button. tide.js draws the water behind.
  // Once time's up, One done goes in the row underneath, so there's one big button.
  const doneWords = i => { const n = Tally.by(i); return n > 1 ? `${n} pages done` : 'One done'; };
  const oneDone = (i, cls) => `<button type="button" class="${cls}" id="onedone" data-a="tallyone" data-id="${esc(i.id)}">${doneWords(i)}<span class="sr">. ${Tally.words(i.tally)}</span></button>`;
  function tallyNow(i, over = false) {
    const c = i.tally, here = s.focus?.id === i.id;
    if (!c) return '';
    const full = c.n >= c.of, line = along(i), met = line?.met && !full;
    return `${!here || met || (L.left(s.focus, Date.now()) <= 0 && Pace.gained(i, s.focus.was)) ? '' : `<p class="tallied">${line ? Pace.words(i, line) : Tally.words(c)}</p>`}${here && !full && !met && !over ? oneDone(i, 'main onedone') : ''}`;
  }
  /* Enough for today */
  // How far along today's line is, if one was drawn.
  const todayMins = i => ((i.days?.[L.dayOf(Date.now())] || 0) + (s.focus?.id === i.id ? L.used(s.focus, Date.now()) : 0)) / 6e4;
  const along = i => Pace.along(i, todayMins(i), L.dayOf(Date.now()));
  function askEnough(i) {
    const { left, picks, unit } = Pace.amounts(i), id = esc(i.id);
    open(`<form id="enoughform" data-id="${id}"><h1>How much is enough today?</h1>
      <div class="row amounts">${picks.map(n => `<button type="button" class="line" data-a="enoughset" data-id="${id}" data-n="${n}" aria-label="${n} ${unit}">${n}</button>`).join('')}</div>
      <label>${picks.length ? 'Or type how many' : 'How many'} ${unit}<span class="join"><input id="enoughbox" type="number" inputmode="numeric" min="1" max="${Math.min(left, 500)}" required><button class="line">Set</button></span></label>
      <div class="row">${i.enough ? `<button type="button" class="line" data-a="enoughmore" data-id="${id}">Clear</button>` : ''}<button type="button" class="quiet" data-a="close">Skip</button></div></form>`);
  }
  function setEnough(id, n) {
    if (sheet.open) sheet.close();
    change(() => { const i = L.get(s, id), e = Pace.enough(i, n, todayMins(i), L.dayOf(Date.now())); if (e) i.enough = e; i.touched = Date.now(); });
    play('pick');
  }
  function roundsForm() {
    const r = s.sets || Pace.USUAL, pick = (id, label, now, all, unit) => `<label class="between"><span>${label}</span><select id="${id}">${[...new Set([...all, now])].sort((a, b) => a - b).map(n => `<option value="${n}"${n === now ? ' selected' : ''}>${n}${unit}</option>`).join('')}</select></label>`;
    open(`<form id="roundsform"><h1>Rounds</h1><p>Breaks start by themselves. The next round waits for you.</p>
      ${pick('r-of', 'How many', r.of, [2, 3, 4, 5, 6], '')}${pick('r-mins', 'Each round', r.mins, [5, 10, 15, 20, 25], ' min')}${pick('r-rest', 'Breaks', r.rest, [1, 2, 3, 5, 10], ' min')}
      <div class="row"><button class="main">Set</button><button type="button" class="quiet" data-a="close">Cancel</button></div></form>`);
  }
  function tallyAsk(i) {
    open(`<form id="tallyform" data-id="${esc(i.id)}"><h1>How many are there?</h1><p>${esc(i.text)}</p>
      <label>Tap once for each one you finish<input id="tallybox" type="number" inputmode="numeric" min="2" max="${Tally.MOST}" required value="${Tally.find(i.text)?.of || ''}"></label>
      <div class="row"><button class="main">Count it down</button><button type="button" class="quiet" data-a="close">Cancel</button></div></form>`);
    $('tallybox').focus();
  }
  const stepList = i => L.stepsOf(i).map((x, k) => { const b = (a, label, mark, cls = '') => `<button type="button" class="${cls}" data-a="${a}" data-id="${esc(i.id)}" data-n="${k}" aria-label="${label}: ${esc(x.text)}"${a === 'steptick' ? ` aria-pressed="${x.done}"` : ''}>${mark}</button>`;
    return `<li class="${x.done ? 'did' : ''}">${b('steptick', 'Done', '', 'tick')}<textarea data-n="${k}" rows="1" aria-label="Step ${k + 1}" autocomplete="off" enterkeyhint="done">${esc(x.text)}</textarea>${k ? b('stepup', 'Move up', '↑') : ''}${b('stepoff', 'Remove', '×')}</li>`; }).join('');
  const ask = i => L.stepsOf(i).length ? 'What’s next?' : 'What’s one tiny first step?';
  function breakDown(i) {
    const id = esc(i.id), here = s.focus?.id === i.id, kit = !L.stepsOf(i).length && Kits.find(i.text);
    open(`<div class="stackup" id="steps" data-id="${id}"><div><h1 tabindex="-1">Break it down</h1><p>${esc(i.text)}</p></div><ol class="steps" role="list">${stepList(i)}</ol>${kit ? `<div class="ways" id="kit"><button type="button" data-a="kit" data-id="${id}">Use these ${kit.length} steps<small>${esc(kit.slice(0, 2).join(' · '))}…</small></button></div>` : ''}
      <form id="stepadd"><label><span id="stepask">${ask(i)}</span><span class="join"><input id="stepbox" aria-labelledby="stepask" autocomplete="off" enterkeyhint="next" placeholder="${L.stepsOf(i).length ? 'Next step' : 'Open the book'}"><button class="line">Add</button></span></label></form>
      <p class="sr" id="stepsaid" role="status"></p>
      <div class="row">${s.focus ? `<button class="main" data-a="close">${here ? 'Back to it' : 'Save'}</button>` : `<button class="main" data-a="start" data-id="${id}" data-m="5">Start 5 min</button><button class="quiet" data-a="close">Save</button>`}</div></div>`);
    fitSteps(); toSteps();
  }
  // Long steps go onto a second line. Browsers that can't do that by themselves are helped.
  const fitSteps = (all = sheet.querySelectorAll('.steps textarea')) => { if (!CSS.supports('field-sizing', 'content')) for (const e of all) { e.style.height = 'auto'; e.style.height = `${e.scrollHeight + 2}px`; } };
  // On a phone, the keyboard would come up over steps that were opened to be read.
  const toSteps = () => (matchMedia('(hover:none)').matches && sheet.querySelector('.steps li') ? sheet.querySelector('h1') : $('stepbox')).focus();
  sheet.addEventListener('input', e => { if (e.target.matches('.steps textarea')) fitSteps([e.target]); });
  // While something is being added on a phone, the list is short enough to stay above the keyboard. It waits a moment to grow back, so nothing moves under a finger.
  sheet.addEventListener('focusin', e => { if (e.target.id === 'stepbox') $('steps').classList.add('typing'); });
  sheet.addEventListener('focusout', e => { if (e.target.id === 'stepbox') setTimeout(() => { if (document.activeElement?.id !== 'stepbox') $('steps')?.classList.remove('typing'); }, 350); });
  // Saves as it goes, and redraws only the list, so the box keeps the keyboard.
  function resteps(i, list, said) {
    L.setSteps(i, list); L.reshare(i); i.touched = Date.now(); toast(''); save();
    if (!$('steps')) return;
    $('kit')?.remove();
    sheet.querySelector('.steps').innerHTML = stepList(i); fitSteps();
    $('stepask').textContent = ask(i); $('stepbox').placeholder = 'Next step'; $('stepsaid').textContent = said;
  }
  function moreSteps() {
    const el = $('stepbox'), i = el && L.get(s, $('steps').dataset.id), text = el?.value;
    if (!i || !text.trim()) return;
    const x = { step: i.step, steps: i.steps };
    L.addSteps(x, text); el.value = '';
    resteps(i, x.steps, `Added. ${x.steps.length} ${x.steps.length === 1 ? 'step' : 'steps'}.`);
    const list = sheet.querySelector('.steps'); list.scrollTop = list.scrollHeight;
  }
  const stepBtn = (a, n) => (sheet.querySelector(`.steps [data-a=${a}][data-n="${n}"]`) || $('stepbox')).focus();

  function stuck(i) {
    const w = (k, a, b) => `<button data-a="way" data-k="${k}" data-id="${esc(i.id)}">${a}${b ? `<small>${b}</small>` : ''}</button>`;
    open(`<div class="stackup"><h1>What’s in the way?</h1><div class="ways">
      ${w('big', 'It’s too big', 'Break it into small steps')}
      ${w('unclear', 'I don’t know what to do', 'Find out one thing first')}
      ${w('dull', 'It’s boring')}
      ${w('not', 'Not today')}</div>
      ${out()}</div>`);
  }
  // Boring things need something added, not more willpower. Each of these starts straight away.
  function dull(i) {
    const w = (k, a, b, to = i) => `<button data-a="spice" data-k="${k}" data-id="${esc(to.id)}">${a}<small>${esc(b)}</small></button>`, other = L.swap(s, i.id, Date.now());
    open(`<div class="stackup"><h1 tabindex="-1" autofocus>Make it less boring</h1><div class="ways">
      ${w('race', 'Beat the clock', '10 min')}
      ${w('place', 'Do it in another room', '5 min')}
      ${w('music', 'Put on music or a podcast', '5 min')}
      ${other ? w('swap', `Swap to “${cut(other.text)}”`, '5 min', other) : ''}</div>
      <button class="quiet" data-a="stuck" data-id="${esc(i.id)}">Back</button></div>`);
  }
  function spice(k, id) {
    begin(id, k === 'race' ? 10 : 5);
    toast({ race: 'Go! See how far you get.', place: 'Take it with you. The timer’s going.', music: 'Press play on something you like.' }[k] || '');
  }
  function way(k, i) {
    if (k === 'dull') return dull(i);
    if (k === 'big') return breakDown(i);
    if (k === 'not') { sheet.close(); return change(() => { const t = Date.now(), x = L.get(s, i.id); if (!x) return; L.move(s, x.id, 'later', t); if (x.follow) L.hush(x, L.tonight(t)); }, 'Back in the list'); }
    open(`<form id="smaller" data-id="${esc(i.id)}"><h1>What do you need to find out?</h1>
      <label>Finding out is your first step<input id="small" autocomplete="off" placeholder="Ask Sam which form it is"></label>
      <div class="row"><button class="main">Start 5 min</button><button type="button" class="quiet back" data-a="stuck" data-id="${esc(i.id)}">Back</button></div></form>`);
    $('small').focus();
  }
  /* Reminders */
  const local = t => { const d = new Date(t); return `${L.ymd(d)}T${d.toTimeString().slice(0, 5)}`; };
  function remind(i, from) {
    const t = Date.now();
    open(`<form id="remindform" data-id="${esc(i.id)}"><h1>Remind me</h1><p>${esc(i.text)}</p>
      <div class="ways">${L.times(i, t).map(([label, at]) => `<button type="button" class="split" data-a="setremind" data-id="${esc(i.id)}" data-at="${at}">${label}<small>${esc(whenText(at))}</small></button>`).join('')}</div>
      <label>Or pick a time<span class="join"><input id="remindat" aria-label="Or pick a time" type="datetime-local" min="${local(t)}" max="${local(t + 350 * L.DAY)}" value="${local(i.remind > t ? i.remind : firstGuess(i, t))}" required><button class="line">Set</button></span></label>
      <label class="check"><input type="checkbox" id="follow" ${(i.remind ? i.follow : s.follow) ? 'checked' : ''}><span>Check on me if I don’t start<small>${L.moment(i) > t ? 'Once, at its time or 15 minutes after' : 'Once, after 15 minutes'}</small></span></label>
      <p id="said" role="status"></p>
      <div class="row">${i.remind ? `<button type="button" class="line" data-a="noremind" data-id="${esc(i.id)}">Remove reminder</button>` : ''}${from ? `<button type="button" class="quiet back" data-a="edit" data-id="${esc(i.id)}">Back</button>` : '<button type="button" class="quiet" data-a="close">Cancel</button>'}</div></form>`);
  }
  const why = {
    install: 'Reminders need Just This on your Home Screen. In Safari, tap Share, then Add to Home Screen, and open it from there. It opens with an empty list. To bring yours, copy a backup first, in Settings under Your data.',
    get blocked() { return `Notifications are blocked. ${Remind.unblock()}`; },
    closed: 'Notifications are still off. Try again, and choose Allow when it asks.',
    unsupported: 'This browser can’t show notifications. Try Chrome, Edge, Firefox or Safari.',
    setup: 'Reminders aren’t set up on this site yet.',
    offline: 'You’re offline. Try again when you’re connected.',
    server: 'The reminder service didn’t answer. Try again in a minute.'
  };
  // Runs fn once notifications work; otherwise says why not, and changes nothing.
  // To-dos with a time that were added while notifications were off get theirs once they're on. Returns how many there are now.
  function timely() {
    const open = s.items.filter(i => i.at && ['inbox', 'today', 'later'].includes(i.state)), due = open.filter(i => !i.remind && !i.again && L.moment(i) > Date.now());
    if (due.length) { alarm(due); save(); }
    return open.filter(i => i.remind > Date.now()).length;
  }
  async function withNotices(fn) {
    const said = $('said'), busy = on => sheet.querySelectorAll('button:not([data-a=close],.back),input,select').forEach(b => b.disabled = on);
    try {
      if (!Remind.isOn()) { said.textContent = 'Turning on notifications…'; busy(true); await Remind.enable(); timely(); }
      if (!sheet.open || !said.isConnected) return false; // closed while waiting, so it isn't wanted any more
      busy(false); said.textContent = '';
      await fn(said);
      return true;
    } catch (e) {
      if (said.isConnected) { busy(false); said.textContent = why[e.why] || why.server; said.scrollIntoView({ block: 'nearest' }); }
      return false;
    }
  }
  // also: others added with it, each at its own time. "pills 8am and 8pm" is two.
  const setRemind = (id, at, also = []) => {
    if (!(at > Date.now())) { $('said').textContent = 'That time has passed. Pick a later one.'; return; }
    const follow = $('follow') ? $('follow').checked : L.get(s, id)?.follow;
    withNotices(() => {
      if ($('follow')) s.follow = follow;
      sheet.close();
      Remind.clear('i-' + id);
      change(() => { const i = L.get(s, id); if (i) { delete i.late; i.remind = at; i.follow = !!follow; i.touched = Date.now(); } for (const x of also) { const j = L.get(s, x); if (j && L.moment(j) > Date.now()) { j.remind = L.moment(j); j.touched = Date.now(); } } }, also.length ? `Reminders set for ${[id, ...also].map(x => atText(L.get(s, x))).join(' and ')}` : `Reminder set for ${whenText(at)}`);
    }).then(ok => { if (!ok && $('remindform')?.dataset.id === id) $('remindat').value = local(at); }); // what was picked stays picked
  };
  // Opened from a notification.
  function nudged(key, how) {
    const i = key === 'work' ? L.inState(s, 'today')[0] : L.get(s, L.idOf(key));
    if (sheet.open) sheet.close();
    if (!i || i.state === 'done') { tab = 'timer'; render(); return; }
    if (s.focus?.id === i.id) { tab = 'timer'; render(); return; } // already going
    if (key === 'work' && s.focus) { tab = 'timer'; render(); return; }
    if (how === 'start') return begin(i.id, 5);
    if (how === 'stuck') return stuck(i);
    // Starting comes first, then putting it off. Any other time, and taking the reminder off, are one tap further.
    const t = Date.now(), at = key === 'work' ? 0 : L.rung(i), id = esc(i.id), soon = L.lead(i) && L.moment(i) > t, late = !soon && at && t - at > 10 * 6e4, also = at ? s.items.filter(x => x !== i && ['inbox', 'today', 'later'].includes(x.state) && Math.floor(L.rung(x) / 6e4) === Math.floor(at / 6e4)) : [];
    open(`<div class="stackup"><h1>${esc(i.text)}</h1>${soon || late || i.step ? `<p>${[soon && `It’s at ${clock(L.moment(i))}.`, late && `This was for ${L.ymd(new Date(at)) === L.addDays(t, 0) ? clock(at) : whenText(at)}.`, i.step && esc(L.doNext(i))].filter(Boolean).join(' ')}</p>` : ''}
      <div class="row"><button class="main" data-a="start" data-m="5" data-id="${id}">Start 5 min</button><button class="line" data-a="setremind" data-id="${id}" data-at="${t + 6e5}">In 10 minutes</button><button class="line" data-a="didit" data-id="${id}">Done</button></div>
      ${also.length ? `<p>Then: ${esc(also.slice(0, 3).map(x => cut(x.text)).join(', '))}${also.length > 3 ? ` and ${also.length - 3} more` : ''}</p>` : ''}
      <p id="said" role="status"></p>
      <div class="row"><button class="quiet" data-a="remind" data-id="${id}">Another time</button><button class="quiet" data-a="stuck" data-id="${id}">I’m stuck</button>${out()}</div></div>`);
  }
  // Done or Later, pressed on a notification without opening the app.
  function pressed(list) {
    catchUp();
    Sync.mark(s); // anything from before keeps its own time
    const before = clone(s), said = [];
    let any = false;
    for (const x of list) {
      const text = cut(L.get(s, L.idOf(x.key))?.text || '');
      if (!L.pressed(s, x)) continue;
      any = true;
      Sync.mark(s, x.on);
      if (x.act === 'done') said.push(`Done: ${text}`); else if (x.to > Date.now()) said.push(`Reminder ${whenText(x.to)}`);
    }
    if (!any) return;
    const kept = save();
    if (!sheet.open && !typing()) render();
    if (kept && said.length) toast(said.length > 1 ? `${said.length} changes from your notifications` : said[0], before);
  }
  const takePresses = () => { if (allHere && 'caches' in window) Remind.presses(pressed).catch(() => {}); };
  // The way out of a sheet is always last and always plain. Back goes to the sheet before, Close goes back to the page, and Cancel drops what was picked.
  const out = from => `<button type="button" class="quiet back" data-a="${from || 'close'}">${from ? 'Back' : 'Close'}</button>`;
  function settings() {
    // Folded into groups, and a group that was open stays open when this is redrawn.
    const was = new Set([...sheet.querySelectorAll('details[open]')].map(d => d.id));
    const group = (id, title, about, inside) => inside && `<details id="set-${id}" ${was.has(`set-${id}`) ? 'open' : ''}><summary><span>${title}${about ? `<small>${about}</small>` : ''}</span></summary><div class="stackup">${inside}</div></details>`;
    // What people change most is in sight, and says how it is now. The rest is under More.
    const way = (a, title, now) => `<button data-a="${a}" data-from="settings">${title}<small${a === 'notify' ? ' id="noted"' : ''}>${now}</small></button>`, google = account();
    const rest = `<div class="sets">${group('name', 'Your name', esc(s.name || 'Not set'), `
      <label>First name<input id="name" value="${esc(s.name)}" maxlength="40" autocomplete="given-name" placeholder="${esc((Auth.user()?.name || 'Your first name').split(' ').slice(0, Auth.user()?.name ? 1 : 3).join(' '))}"></label>`)}
      ${group('timer', 'Timer', '', `
      <label class="check"><input type="checkbox" id="shown" ${s.shown ? 'checked' : ''}><span>Keep buttons showing<small>Or they fade while a timer runs</small></span></label>
      ${Float.supported() ? `<label class="check"><input type="checkbox" id="auto" ${s.auto ? 'checked' : ''}><span>Open the mini player when I start${MAC ? '<small>On a Mac, a full-screen window can hide it. If it does, leave full screen, or try starting the timer in a Chrome tab instead of the app.</small>' : ''}</span></label>` : '<p>The mini player needs Chrome or Edge on a computer.</p>'}`)}
      ${group('google', 'Google', Auth.user() ? `Signed in as ${esc(Auth.user().email)}` : 'Optional. Classroom, Calendar and syncing', google)}
      ${group('backup', 'Your data', '', `
      <p>${Auth.has('sync') ? 'Your to-dos and notes stay on your devices and in your own Google Drive.' : 'Your to-dos and notes stay in this browser, on this device.'} Reminders send a time to the server, never your words.</p>
      <div class="row between"><span>Coming from Todoist?<small>Bring your tasks with you</small></span><button class="line" data-a="moving">Bring in</button></div>
      <div class="row between"><span>Recently deleted<small>Put something back, for 30 days</small></span><button class="line" data-a="binned">See it</button></div>
      <p>A backup keeps a copy of everything, in case you lose this device.</p>
      <div class="row"><button class="line" data-a="savefile">Save as a file</button><button class="quiet" data-a="copy">Copy backup</button></div><p id="copied" role="status"></p>
      <label>Restore a backup<textarea id="restore" rows="2" placeholder="Paste it here, or choose the file"></textarea></label><input type="file" id="backupfile" accept=".txt,.json,text/plain,application/json" hidden>
      <div class="row"><button class="line" data-a="openfile">Choose a file</button><button class="line" data-a="restore">Replace everything</button></div><p id="restored" role="status"></p>`)}
      ${group('help', 'Help', '', `<p>${MIC}</p>
      <div class="row"><button class="quiet" data-a="tour">Show me around</button>${matchMedia('(hover:hover) and (pointer:fine)').matches ? '<button class="quiet" data-a="keys">Keyboard shortcuts</button>' : ''}</div>`)}</div>`;
    open(`<div class="stackup"><h1 tabindex="-1" autofocus>Settings</h1>
      <div class="ways onward">${way('scenes', 'Look', `${Scene.names[s.scene][0]}. ${shaded()}`)}${way('hear', SOUND, hearing())}${way('notify', 'Notifications', notices())}</div>
      ${Welcome.row()}
      <div class="sets rest-of">${group('more', `Your name, timer, ${google ? 'Google, ' : ''}data and help`, '', rest)}</div>
      <p id="said" role="status"></p>
      ${out()}</div>`);
  }

  /* When notifications come: each one, its time, and whether it's on */
  const hour = at => clock(new Date(`2000-01-01T${at}`).getTime());
  const EVERY = [[0, 'Off'], [30, 'Every 30 min'], [60, 'Every hour'], [120, 'Every 2 hours']];
  const notices = () => !Remind.isOn() ? 'Off' : [s.nudge && `Daily at ${hour(s.nudge)}`, s.every && EVERY.find(e => e[0] === s.every)[1].toLowerCase().replace(/^e/, 'E')].filter(Boolean).join(' · ') || 'Only for to-dos with a time';
  function notify() {
    open(`<div class="stackup notify"><h1 tabindex="-1" autofocus>Notifications</h1>
      ${Remind.isOn() ? '' : '<div class="row between off"><span>Off on this device<small>Turn on to get any of these</small></span><button class="main" data-a="noticeson">Turn on</button></div>'}
      <section><div class="row between"><label class="check"><input type="checkbox" id="nudge" ${s.nudge ? 'checked' : ''}><span>Once a day</span></label>
      <label class="sr" for="nudgeat">Time of the daily notification</label><input id="nudgeat" type="time" value="${s.nudge || '09:00'}" ${s.nudge ? '' : 'hidden'}></div></section>
      <section><label class="between"><span>Through the day</span><select id="every">${EVERY.map(([v, l]) => `<option value="${v}" ${v === s.every ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="row" id="hours" ${s.every ? '' : 'hidden'}><label>From<input id="workfrom" type="time" value="${s.from}"></label><label>Until<input id="workto" type="time" value="${s.to}"></label></div></section>
      <section><p><b>For one to-do</b><br>Open it, then Remind me. Or type a time when you add it, like <i>essay fri 3pm</i>.</p></section>
      <details><summary><span>More</span></summary><div class="stackup"><label class="check"><input type="checkbox" id="midway" ${s.midway ? 'checked' : ''}><span>Notify me halfway through a timer<small>For timers of 10 minutes or more</small></span></label>
      <label class="between"><span>Buzz while a timer runs</span><select id="buzz">${[[0, 'Off'], [5, 'Every 5 min'], [10, 'Every 10 min'], [15, 'Every 15 min']].map(([v, l]) => `<option value="${v}" ${v === s.buzz ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="check"><input type="checkbox" id="blunt" ${s.blunt ? 'checked' : ''}><span>Be blunt with me<small>“Hey! Just begin. Start now.”</small></span></label>
      <div class="row"><button type="button" class="quiet" data-a="testpush">Send a test</button></div>
      </div></details>
      <p id="said" role="status"></p>
      ${out('settings')}</div>`);
  }

  /* Everything you hear: the sound behind the timer, the small sounds, and speaking */
  const SOUND = Voice.supported() ? 'Sound and voice' : 'Sound';
  const HEAR = { '': 'Goes with the scene', rain: 'Steady rain', hum: 'Low hum', fire: 'Crackling fire', off: 'Off' };
  const hears = () => s.ambient ? s.hum || '' : 'off', hearing = () => HEAR[hears()] + (s.voice ? ' · Speaking out loud' : '');
  function hear(from) {
    open(`<div class="stackup hears"><h1 tabindex="-1" autofocus>${SOUND}</h1>
      <fieldset class="picks"><legend>While a timer runs</legend>${Object.entries(HEAR).map(([k, label]) => `<label class="check"><input type="radio" name="hum" value="${k}" ${k === hears() ? 'checked' : ''}>${label}</label>`).join('')}</fieldset>
      <label>Volume<input id="loud" type="range" min="1" max="10" value="${s.loud || 5}" ${s.ambient ? '' : 'disabled'}></label>
      <label class="check"><input type="checkbox" id="sound" ${s.sound ? 'checked' : ''}><span>Sound effects</span></label>
      ${Voice.supported() ? `<label class="check"><input type="checkbox" id="voice" ${s.voice ? 'checked' : ''}><span>Speak out loud<small>As well as the chimes. To-dos, timers and routines.${touch ? ' A locked or silent phone may stay quiet.' : ''}${Voice.flat() ? ' The voice here sounds a little robotic. A Premium one, downloaded in this device’s accessibility settings, may sound better.' : ''}</small></span></label>` : ''}
      <p id="said" role="status"></p>
      ${out(from)}</div>`);
    ambient();
  }
  // Light, dark, or whichever suits the hour.
  const SHADES = [['', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']];
  const shaded = () => s.shade ? `Always ${s.shade}.` : 'Light by day, dark in the evening.';
  function scenes(from) {
    open(`<div class="stackup"><h1 tabindex="-1" autofocus>Look</h1><div class="shades" role="group" aria-label="Light or dark">${SHADES.map(([k, t]) => `<button data-a="shade" data-k="${k}" aria-pressed="${k === (s.shade || '')}">${t}</button>`).join('')}</div><p id="shaded">${s.shade ? '' : shaded()}</p><div class="scenes" role="group" aria-label="Scene">${Object.entries(Scene.names).map(([k, [label, about]]) => `<button data-a="scene" data-k="${k}" aria-pressed="${k === s.scene}"><span class="views" aria-hidden="true">${['light', 'dark'].map(m => `<img src="img/${k}-${m}.webp" width="480" height="280" alt="">`).join('')}</span><span>${label}<small>${about}</small></span></button>`).join('')}</div>
      <label class="check"><input type="checkbox" id="still" ${s.still ? 'checked' : ''}><span>Keep the scene still</span></label>
      ${out(from)}</div>`);
    Scene.ready();
  }

  /* Starting and ticking */
  const half = Voice.halfway();
  // Longer after a long one.
  const restMins = () => s.focus && s.focus.total >= 45 * 6e4 ? 10 : 5;
  // r: which round this is, when working in rounds. longer: the same thing, carried on past time's up.
  function begin(id, mins, r, longer, was) {
    if (s.sound) Sounds.wake();
    rang = false; tab = 'timer'; fresh = ''; picked = '';
    Remind.clear('i-' + id);
    if (sheet.open) sheet.close();
    let how = '';
    const other = s.focus && s.focus.id !== id && L.get(s, s.focus.id);
    change(() => {
      const i = L.get(s, id);
      if (s.focus) L.stop(s, Date.now());
      if (i.state !== 'today') L.bringUp(s, id, Date.now());
      L.start(s, id, mins, Date.now(), r, was);
      how = L.portioned(i, Kits.long(i.text));
      i.left = '';
    });
    // Undo keeps the timer going, and leaves the job in one piece from now on.
    if (how === 'steps') { const back = clone(s), i = L.get(back, id); L.setSteps(i, []); i.whole = true; toast(`In ${L.get(s, id).steps.length} small steps`, back); }
    else if (other && other.state !== 'done') toast(`${cut(other.text)} is kept for later`);
    play('start');
    say(longer ? [`${mins} more minutes`] : [L.get(s, id).text, r && `Round ${r.k} of ${r.of}`, Voice.minutes(mins)]);
    // Browsers only allow this straight after a press, so not when a notification started the timer.
    if (s.auto && Float.supported() && !Float.isOpen() && navigator.userActivation?.isActive) openFloat().then(ok => { if (!ok) toast('The mini player couldn’t open. Try it from More, under Timer options.'); });
    scrollTo(0, 0);
  }
  // Starts the usual way: the round that's waiting, the first of some rounds, or one timer.
  function go(id) {
    const r = s.rest?.r && s.rest.id === id ? s.rest.r : rounds() && Pace.begin(rounds());
    r ? begin(id, r.mins, r) : begin(id, len(L.get(s, id)));
  }
  // Each scene's sound runs with the timer, and while choosing a scene.
  const audible = () => s.ambient && !!((s.focus && s.focus.since !== null && L.left(s.focus, Date.now()) > 0) || (sheet.open && sheet.querySelector(s.hum ? '.hears' : '.scenes,.hears')));
  const ambient = () => {
    const f = s.focus, on = audible(), trying = sheet.open && sheet.querySelector('.scenes,.hears'); // one being tried out is as loud as it will be
    Sounds.volume(s.loud || 5);
    if (on) Sounds.settle(f && !trying ? Sounds.near(L.left(f, Date.now()), f.total) : 1);
    Sounds.ambient(on ? s.hum || s.scene : '');
  };
  const NOISE = { sea: 'waves', pond: 'rain', peak: 'breeze' };
  // The end of a timer or a break. One found long afterwards, when the computer wakes, is only shown.
  // If nobody stirs for a minute, it rings once more. After that it waits quietly.
  const FRESH = 2 * 6e4;
  const endOf = f => f.since !== null && f.since + f.total - f.used;
  function chime(t, end) { if (t - end >= FRESH) return; if (s.sound) Sounds.play('timeup'); rungAt = t; }
  function again(t) {
    if (!rungAt || t - rungAt < 6e4) return;
    const waiting = s.focus ? s.focus.since !== null && L.left(s.focus, t) <= 0 : !!s.rest && restLeft(t) <= 0;
    if (waiting && s.sound && t - rungAt < FRESH) Sounds.play('timeup');
    rungAt = 0;
  }
  for (const kind of ['pointermove', 'pointerdown', 'keydown']) addEventListener(kind, () => { rungAt = 0; }, { passive: true, capture: true });
  function tickRest(t) {
    const ms = restLeft(t), e = $('time'), n = String(Math.max(0, Math.ceil(ms / 1000)));
    document.title = ms > 0 ? `Break, ${Math.ceil(ms / 6e4)} min · Just This` : 'Break’s over · Just This';
    if (ms <= 0 && !rang) { rang = true; chime(t, t + ms); if (ms > -FRESH) say(['Break’s over'], true); overSheet('Break’s over'); if (tab === 'timer') render(); else toast('Break’s over'); return; }
    headsUp(nextUp(), t); // a break is when it's easiest to lose track
    if (tab === 'timer' && e && e.dataset.n !== n) { e.dataset.n = n; setTime(e, ms); e.setAttribute('aria-label', spoken(ms)); Motion.ring($('dial'), Math.min(1, 1 - ms / s.rest.total)); }
  }
  let cued = '';
  function headsUp(e, t, act = '') {
    if (!e || e.at - t > 5 * 6e4 || cued === e.title + e.at) return;
    cued = e.title + e.at;
    if (s.sound) Sounds.play('pick');
    navigator.vibrate?.(120);
    const m = Math.ceil((e.at - t) / 6e4);
    say([`${e.title} in ${m} min`]);
    toast(`${cut(e.title)} in ${m} min`, null, act); overSheet(`${cut(e.title)} in ${m} min`);
  }
  // How many minutes are left, beside Timer, while another tab is showing. A break counts too.
  // How many there are to do can wait until then.
  function leftover() {
    const t = Date.now(), ms = tab === 'timer' ? null : s.focus ? L.left(s.focus, t) : s.rest ? restLeft(t) : null, n = ms === null || ms <= 0 ? '' : String(Math.ceil(ms / 6e4)), e = $('minsleft');
    if ((e.dataset.n || '') !== n) { e.dataset.n = n; e.innerHTML = n && `<span aria-hidden="true">\u00a0${n > 99 ? `${Math.round(n / 60)}h` : n}</span><span class="sr">, ${n} min left</span>`; $('count').hidden = !!n; }
  }
  function tick() {
    if (early()) return;
    // Left open overnight: the new day starts by itself, unless something is going on.
    if (drawnFor && (drawnFor !== era() || s.day !== L.dayOf(Date.now())) && !s.focus && !s.rest && !sheet.open && !typing()) { arrive(); return render(); }
    passing();
    Routines.tick();
    Stickies.quiet(); leftover();
    ambient();
    again(Date.now());
    paintFloat();
    { const e = $('ahead'), n = e && atHand(); if (e && !n) e.remove(); else if (n && e.textContent !== cut(n.title) + soonText(n)) e.outerHTML = ahead(); }
    if (!s.focus && s.rest) return tickRest(Date.now());
    if (!s.focus && shown && tab === 'timer' && !sheet.open && !typing() && !rounds() && shown.id === current()?.id && len(current()) !== shown.mins) return render();
    const f = s.focus, t = Date.now(), end = $('ends'), says = end && (!f ? endsAt((rounds()?.mins || len(current())) * 6e4) : f.since !== null && L.left(f, t) > 0 ? endsAt(L.left(f, t)) : '');
    if (says && end.textContent !== says) end.textContent = says;
    if (!f) return;
    const ms = L.left(f, t), coming = nextUp();
    // Said once, five minutes before the next thing, while there's still time to stop.
    if (f.since !== null && ms > 0) headsUp(coming, t, '<button data-a="stop">Stop here</button>');
    document.title = ms > 0 ? `${Math.ceil(ms / 6e4)} min · Just This` : 'Time’s up · Just This';
    // Between rounds the break starts by itself, from when the round ended.
    const up = ms <= 0 && f.since !== null && Pace.next(f.r);
    if (up) {
      const end = endOf(f);
      chime(t, end);
      if (t - end < FRESH) { say(['Round done', `Take a break for ${Voice.minutes(up.rest)}`], true); overSheet('Round done. Time for a break.'); }
      rang = false;
      L.rest(s, f.id, up.rest, t, end, up); save(); render();
      if (tab !== 'timer') toast(restLeft(t) > 0 ? 'Round done. Time for a break.' : 'Round done');
      return;
    }
    if (ms <= 0 && !rang) { const end = endOf(f) || t; rang = true; chime(t, end); if (t - end < FRESH) say(['Time’s up'], true); overSheet('Time’s up'); if (tab === 'timer') render(); else { if (tab === 'home' && !sheet.open && !typing()) render(); toast('Time’s up'); } return; }
    // Enough minutes for today: said once, when it happens.
    const now = L.get(s, f.id), line = now?.enough && along(now), el = $('enoughline');
    if (line?.met && line.n && Pace.kind(now) === 'mins' && !view.querySelector('.met') && tab === 'timer') { play('done'); render(); return; }
    if (line && el && el.textContent !== Pace.words(now, line)) el.textContent = Pace.words(now, line);
    if (half(`${f.id} ${f.total}`, f.total - ms, f.total)) { if (s.sound) Sounds.play('half'); say(['Halfway'], true); }
    if (s.buzz && f.since !== null) buzz(f, t, ms);
    Scene.progress(1 - ms / f.total);
    const e = $('time'), n = String(Math.max(0, Math.ceil(ms / 1000)));
    if (tab === 'timer' && e && e.dataset.n !== n) { e.dataset.n = n; e.className = 'time' + long(ms); setTime(e, ms); e.setAttribute('aria-label', spoken(ms)); Motion.ring($('dial'), Math.min(1, 1 - ms / f.total)); }
  }
  // Coming back partway through something: a timer still going opens on the Timer. A paused or finished one waits on Home, with one button to carry on.
  // One still going also asks “Still on it?”, once, and only here: never beside the other.
  const LEFT = 'just-this-left', AWAY = 5 * 6e4, WANDER = 3 * 6e4;
  let resume = '', asking = null; // { id, since, left }: the timer it's about, and when they left. Never saved.
  // What Home offers to carry on with outlasts a reload, for two days at most.
  const OFFER = 'just-this-offer';
  const onOffer = () => { try { const x = JSON.parse(localStorage.getItem(OFFER)); return x && Date.now() - x.at < 2 * L.DAY && L.get(s, x.id) ? x.id : ''; } catch { return ''; } };
  const keepOffer = id => { try { if (id) localStorage.setItem(OFFER, JSON.stringify({ id, at: Date.now() })); else localStorage.removeItem(OFFER); } catch {} };
  const wondering = f => !!asking && !!f && f.id === asking.id && f.since === asking.since;
  const leave = () => { try { localStorage.setItem(LEFT, Date.now()); } catch {} };
  addEventListener('pagehide', leave); document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
  function comeBack(f, t) {
    let left = 0;
    try { left = +localStorage.getItem(LEFT) || 0; } catch {}
    const going = !!f && f.since !== null && L.left(f, t) > 0;
    asking = null;
    if (!f || !left || t - left < (going ? WANDER : AWAY) || t - left > 2 * L.DAY || Float.isOpen() || !L.get(s, f.id)) return false;
    if (Routines.leave()) save();
    if (s.focus && going) { tab = 'timer'; if (left > f.since) { asking = { id: f.id, since: f.since, left }; say(['Still on it?']); } }
    // A round that ended meanwhile is followed by its break, so that's what to come back to, until ten minutes after it.
    else if (Pace.next(f.r) && f.since !== null && t < endOf(f) + (f.r.rest + 10) * 6e4) { resume = ''; tab = 'timer'; }
    else { resume = f.id; tab = 'home'; welcome = ''; }
    return true;
  }
  function arrive() {
    const news = catchUp(), t = Date.now(), away = t - s.seen, f = s.focus;
    if (s.items.length && s.day !== L.dayOf(t)) { const text = JSON.stringify(L.packed(s)); if (text.length < 6e5) store(DAYOLD, text); else localStorage.removeItem(DAYOLD); } // no second copy of a very long list: it could fill the store
    const turned = L.rollover(s, t);
    if (turned && s.items.length) welcome = 'Pick one thing to start.';
    s.seen = t;
    save();
    if (turned) { toast(''); resume = ''; }
    return (!typing() && comeBack(f, t)) || turned || news;
  }

  // Something with a time gets a reminder for it, once reminders are on.
  function alarm(made) { if (Remind.isOn()) for (const i of made) if (L.moment(i) > Date.now() && !(i.remind > Date.now() && L.lead(i))) { i.remind = L.moment(i); i.follow = false; } } // one set for before its time stays
  // Typed under a day on Upcoming or the calendar. If the words named another day, it says where it went.
  function addUnder(day, text) {
    let made, away = '';
    change(() => alarm(made = L.capture(s, text, Date.now(), {}, { each: true, dmy, day })), () => { const off = made.filter(i => i.due !== day); return away = off.length ? off.length > 1 ? `${off.length} went to other days` : `Added for ${whenDay(off[0])}` : ''; });
    return away;
  }
  // Before four in the morning, "tomorrow" often means the day that has already begun. It isn't guessed: the day is named, and the other one is a press away.
  const weekday = day => When.date(day).toLocaleDateString([], { weekday: 'long' }), askRemind = i => `<button data-a="remind" data-id="${esc(i.id)}" data-at="${L.moment(i)}">Remind me</button>`;
  function unslept(i, text) {
    const t = Date.now(), today = L.addDays(t, 0);
    return today !== L.dayOf(t) && i.due === L.addDays(t, 1) && !i.repeat && (!i.at || L.moment({ ...i, due: today }) > t) && /\b(?:tom|tmr|tmm|tmw|2mor?r?o)/i.test(text);
  }
  // day: for when no other was said, as in Today.
  function put(text, day = '') {
    if (!text.trim()) return;
    let made = [];
    const parts = Object.keys(chosen).length || text.includes('\n') ? [] : L.apart(text); // three or more in one go was probably typed in a rush
    change(() => { made = L.capture(s, text, Date.now(), chosen, { each: true, dmy, keep: Ink.plain() }); if (day && !('due' in chosen)) for (const i of made) if (!i.due) L.plan(i, { due: day }, Date.now()); alarm(made); s.draft = ''; chosen = {}; wider = false; }, () => {
      const [i] = made, timed = made.length === 1 && L.moment(i) > Date.now() && !i.remind;
      if (made.length === 1 && unslept(i, text)) return [`Added for ${weekday(i.due)}${i.at ? `, ${atText(i)}` : ''}`, `<button data-a="daybefore" data-id="${esc(i.id)}">Make it ${weekday(L.addDays(Date.now(), 0))}</button>`];
      const many = made.length > 1 && manyTimes(made), ask = many && made.every(x => L.moment(x) > Date.now() && !x.remind);
      return many ? [many, ask ? `<button data-a="remind" data-id="${esc(i.id)}" data-at="${L.moment(i)}" data-also="${esc(made.slice(1).map(x => x.id).join(' '))}">Remind me</button>` : ''] : made.length > 1 ? `Added ${made.length} things` : parts.length > 2 ? ['Added 1 thing', splitUp(parts, x => put(x, day))] : !i?.due ? 'Added' : [`Added for ${whenDay(i)}`, timed ? askRemind(i) : ''];
    });
    play('add');
    // Heard back, so what was said or typed can be checked without reading it.
    say(made.length > 1 ? [manyTimes(made) || `Added ${made.length} things`] : [`Added: ${made[0]?.text}`, made[0]?.due && whenDay(made[0])], true);
    $('new')?.focus({ preventScroll: true });
  }
  // Several thoughts at once, one on each line. What's typed is kept until it's added, even if this is closed by accident.
  const HEAD = 'just-this-head';
  function head() {
    let was = '';
    try { was = localStorage.getItem(HEAD) || ''; } catch {}
    open(`<form id="headform"><h1>Empty your head</h1><label>One thought on each line<textarea id="head" rows="6">${esc(was)}</textarea></label>
      <div class="row"><button class="main">Add</button><button type="button" class="quiet" id="head-split" hidden></button><button type="button" class="quiet" data-a="close">Close</button></div></form>`);
    // One long run is offered back with each thought on its own line, to look at and change before it's added.
    const e = $('head'), split = $('head-split'), parted = () => e.value.split('\n').flatMap(l => l.trim() ? L.apart(l) : []);
    const offer = () => { const n = parted().length; split.hidden = n <= e.value.split('\n').filter(l => l.trim()).length; split.textContent = `Split into ${n} lines`; };
    split.addEventListener('click', () => {
      const x = parted().join('\n');
      e.focus(); e.select();
      if (!document.execCommand?.('insertText', false, x) || e.value !== x) { e.value = x; e.dispatchEvent(new Event('input')); } // the first way can be undone with the keyboard
    });
    offer(); e.addEventListener('input', offer);
    e.focus(); e.setSelectionRange(e.value.length, e.value.length);
    e.addEventListener('input', () => { try { localStorage.setItem(HEAD, e.value); } catch {} });
    e.addEventListener('keydown', x => { if (x.key === 'Enter' && (x.ctrlKey || x.metaKey)) { x.preventDefault(); e.form.requestSubmit(); } });
  }
  // Added as one before it was split: that can still be done, from the message.
  let lump = [], lumpBy = null;
  const splitUp = (x, add) => { lump = x; lumpBy = add; return `<button data-a="unlump">Split into ${x.length}</button>`; };
  function pour(text) {
    let made = [];
    if (!L.capture(clone(s), text, Date.now(), {}, { dmy }).length) return $('head').focus();
    try { localStorage.removeItem(HEAD); } catch {}
    sheet.close();
    // Shown where all of them can be seen, or a page with only today's could look as if they were lost.
    change(() => { made = L.capture(s, text, Date.now(), {}, { each: true, dmy }); alarm(made); if (tab === 'todo' && ['today', 'soon'].includes(Lists.view()) && made.some(i => i.due !== L.addDays(Date.now(), 0))) Lists.to('all'); }, () => { const more = L.apart(text); return [`Added ${made.length} ${made.length === 1 ? 'thing' : 'things'}`, made.length === 1 && more.length > 1 ? splitUp(more, pour) : '']; });
    play('add');
  }
  const whenDay = i => { const d = dayText(i.due).replace(/^From /, ''); return (/^To/.test(d) ? d.toLowerCase() : d) + (i.at ? `, ${atText(i)}` : ''); };

  /* Actions */
  // A note made into a to-do keeps its words, and any day and time in them count.
  function asTask(id) {
    const now = Date.now(), i = L.get(s, id), p = When.parse(i.text, now, { dmy, not: ['pri', 'topic'] });
    L.move(s, id, 'later', now);
    if (p.due && !i.due) { L.plan(i, { due: p.due, at: p.at, repeat: p.repeat }, now); alarm([i]); }
  }
  // Something on the list already, by its name, so doing it doesn't add it twice. "essay for 45 min" is the essay, and 45 minutes is how long it takes. With another day or a repeat it's a new thing.
  // Whether a line from a note is waiting on the list already. Nothing is changed.
  const onList = text => {
    const low = x => x.trim().replace(/\s+/g, ' ').toLowerCase(), made = L.capture(L.empty(Date.now()), text, Date.now(), {}, { each: true, dmy }), all = list();
    return made.length > 0 && made.every(m => all.some(i => low(i.text) === low(m.text) && (!m.due || m.due === i.due || !!(m.repeat && i.repeat))));
  };
  function sameAs(text) {
    const t = Date.now(), low = x => x.trim().replace(/\s+/g, ' ').toLowerCase(), all = list(), exact = text.trim() && all.find(i => low(i.text) === low(text));
    if (exact || !text.trim()) return exact || null;
    const p = When.parse(text, t, { dmy }), i = !p.repeat && all.find(i => low(i.text) === low(p.text) && (!p.due || p.due === i.due || L.timed(i, text, p, t, { dmy })));
    if (!i) return null;
    const own = p.at && (L.timed(i, text, p, t, { dmy }) || { at: p.at });
    if (p.long || p.pri || own) change(() => { if (p.long) span(i, p.long); if (p.pri || own) L.plan(i, { ...(p.pri && { pri: p.pri }), ...own }, t); if (own) alarm([i]); i.touched = t; });
    return i;
  }
  const typeFirst = () => { $('freshbox')?.focus(); toast('Type what you’re doing first'); };
  const send = (id, st, msg) => { sheet.close(); change(() => L.move(s, id, st, Date.now()), msg); };
  Ink.use(() => ({ dmy, not: L.cleared(chosen) }));
  Stickies.use({ bin: BIN, half: typed, s: () => s, tab: () => tab, esc, open, change, save, toast, newId: () => L.newId(Date.now()), left: f => L.left(f, Date.now()),
    todo: (text, then) => change(() => { alarm(L.capture(s, text, Date.now(), {}, { each: true, dmy })); then(s); }, 'Now on your to-do list') });
  // An Undo still on offer keeps whatever has been written in a note since.
  Lists.use({ s: () => s, esc, open, change, save, toast, render, strip, cut, dayText, about, under, links, linked, row: todoRow, bin: binOf, alarm, play, dmy, due: () => L.groups(s, Date.now()).find(g => g.key === 'today')?.items.length || 0, leave: () => { query = ''; seeking = false; picking = null; adding = ''; },
    // Added to a day in Upcoming. Its box stays, for the next one.
    onto: (day, text, box) => { addUnder(day, text); play('add'); $(box).value = ''; $(box).focus({ preventScroll: true }); },
    busy: () => drag.busy(), here: () => tab === 'todo' });
  Notes.use({ ready: () => allHere, s: () => s, bin: BIN, typed: fn => { if (undoTo) fn(undoTo); }, esc, open, change, save, toast, render, strip, loose, alone, found, here: () => { tab = 'notes'; query = ''; }, newId: () => L.newId(Date.now()), todo: text => { let made; change(() => alarm(made = L.capture(s, text, Date.now(), {}, { each: true, dmy })), 'Now on your to-do list'); return made; },
    todos: all => change(() => { for (const x of all) alarm(L.capture(s, x, Date.now(), {}, { each: true, dmy })); }, `Added ${all.length} things`), onList, day: i => i?.due ? whenDay(i) : '' });
  Routines.use({ soon: () => nearly() ? ahead() : '', warn: () => headsUp(nextUp(), Date.now()), half: typed, s: () => s, here: () => { tab = 'todo'; query = ''; }, esc, open, change, save, render, dial, glow: () => Scene.glow(), play: (k, on = true) => { if (on) play(k); }, say, hush: Voice.quiet,
    paint: (e, d, ms, gone) => { e.dataset.n = Math.ceil(ms / 1000); e.className = 'time' + long(ms); setTime(e, ms); e.setAttribute('aria-label', spoken(ms)); Motion.ring(d, gone); } });
  // Home opens before the last few files are here (map.js, kits.js, dayplan.js, tidy.js, todoist.js, binned.js and some styles). Typing works straight away. A press is held until they are (first.js), then goes ahead.
  let allHere = false;
  const early = () => !allHere && tab !== 'home'; // only Home can be drawn without them
  const fetched = (e, at, url) => new Promise(done => { e.onload = e.onerror = done; e[at] = url; });
  async function rest() {
    const styles = [...document.querySelectorAll('link[data-later]')].map(l => fetched(l, 'href', l.dataset.later));
    await Promise.all([...styles, ...['map.js', 'kits.js', 'dayplan.js', 'tidy.js', 'todoist.js', 'binned.js'].map(f => { const e = document.createElement('script'), here = fetched(e, 'src', f); document.head.append(e); return here; })]);
    if (missing(['Binned', 'DayPlan', 'Kits', 'MindMap', 'Tidy', 'Todoist'])) { incomplete(); throw Error('Part of the app is missing'); }
    Tidy.use({ s: () => s, esc, open, change, toast, play, about: i => [dueText(i), stepText(i)].filter(Boolean).join(' · '), clear: id => Remind.clear('i-' + id) });
    Todoist.use({ s: () => s, esc, open, out, change, alarm, play, dmy, show: () => { if (Routines.leave()) save(); tab = 'todo'; query = ''; seeking = false; Lists.enter(); scrollTo(0, 0); } });
    Binned.use({ s: () => s, esc, open, out, change });
    Object.assign(actions, Tidy.actions, Todoist.actions, Binned.actions);
  }
  let ticked = { id: '', at: 0 };
  const actions = {
    ...Lists.actions, ...Routines.actions, ...Stickies.actions, ...Notes.actions,
    go: d => { if (Routines.leave()) save(); if (tab === 'notes' && d.to === 'notes') Notes.home(); else Notes.unfind(); if (tab === 'todo' && d.to === 'todo') Lists.home(); tab = d.to; picking = null; query = ''; welcome = ''; if (!undoTo) toast(''); render(true); scrollTo(0, 0); },
    settings, choose, keys, notify,
    scenes: d => scenes(d.from),
    hear: d => hear(d.from),
    due: () => { if (Routines.leave()) save(); actions.go({ to: 'todo' }); Lists.to('soon'); from = ''; render(true); },
    dayadd: d => { adding = adding === d.day ? '' : d.day; render(); (adding ? $(`dn-${d.day}`) : $(`da-${d.day}`))?.focus({ preventScroll: true }); $(`dn-${d.day}`)?.scrollIntoView({ block: 'nearest' }); },
    // From the month, a day opens there on the board. Anywhere else, it opens by itself.
    day: d => { if (upcoming() && d.from === 'month') { from = d.day; sheet.close(); render(); $('found').scrollLeft = 0; return $(`d-${d.day}`)?.focus({ preventScroll: true }); } daySheet(d.day, d.from); },
    bydate: () => {
      if (!Lists.view()) return Lists.byDate();
      const ids = byHand().map(i => i.id);
      change(() => { for (const id of ids) { const i = L.get(s, id); delete i.pin; delete i.pos; } }, 'Sorted by date'); settle('h1');
    },
    shift: d => { const today = L.addDays(Date.now(), 0), to = +d.k ? plus(from > today ? from : today, +d.k) : ''; from = to > today ? to : ''; render(); $('found').scrollLeft = 0; settle(`#b-${+d.k ? 'next' : 'today'}`); },
    month: d => monthSheet(d.day, d.at),
    nudge: d => { nudge(d.id, +d.k); $('e-place').innerHTML = place(L.get(s, d.id)); ($('e-place').querySelector(`[data-k="${d.k}"]:enabled`) || $('e-place').querySelector('button:enabled'))?.focus(); },
    widen: () => { wider = true; Motion.shift(view, () => { $('plan').innerHTML = plan(0); }); $(draft().pri ? 'n-repeat' : 'n-pri').focus(); },
    seek: () => { seeking = true; Lists.to('all'); render(); $('find')?.focus(); },
    unfold: d => { whole.add(d.k); render(); $('o-' + d.next)?.focus({ preventScroll: true }); },
    scene: d => { toast(''); s.scene = d.k; save(); look(); ambient(); sheet.querySelectorAll('[data-a=scene]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === d.k)); },
    shade: d => {
      if (d.k) s.shade = d.k; else delete s.shade;
      save(); look();
      sheet.querySelectorAll('[data-a=shade]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === d.k));
      $('shaded').textContent = s.shade ? '' : shaded();
    },
    ambient: () => { s.ambient = !s.ambient; if (undoTo) undoTo.ambient = s.ambient; save(); render(); },
    signin: () => Auth.signIn(),
    link: d => { try { sessionStorage.setItem('just-this-asked', d.k); } catch {} Auth.connect(d.k); },
    unlink: async d => {
      const said = $('google');
      try { await Auth.disconnect(d.k); settings(); } catch { said.textContent = 'That didn’t go through. Try again.'; }
    },
    signout: async () => {
      const said = $('google');
      try { await Auth.signOut(); settings(); } catch { said.textContent = 'That didn’t go through. Try again.'; }
    },
    take: d => {
      const e = Object.values(Google.feed()).flat().find(x => x.key === d.key);
      if (!e) return;
      const thought = Google.toThought(e), next = after(e.key);
      Google.hide(e.key);
      change(() => { for (const i of L.add(s, thought.text, Date.now())) { i.due = thought.due; if (thought.url) i.url = thought.url; } }, 'Added to your list');
      putBack = e.key;
      play('add');
      next();
    },
    wave: d => { const next = after(d.key); Google.hide(d.key); render(); toast('Hidden', clone(s)); putBack = d.key; next(); },
    gopick: () => { toast(''); opened.add('google'); tab = 'todo'; Lists.to('today'); render(); $('f-google')?.focus(); $('f-google')?.scrollIntoView({ block: 'center' }); },
    close: () => sheet.close(),
    tour: () => { sheet.close(); Welcome.greet(true); },
    renew: () => { save(); location.reload(); },
    undo: () => { ticked.id = ''; if (putBack) Google.unhide(putBack); if (undoTo) { const { draft } = s; s = undoTo; if (draft) s.draft = draft; save(); /* what's half typed stays */ toast(''); render(); settle(); } },
    lengths: lengthForm,
    mins: d => { sheet.close(); change(() => setLen(+d.m)); },
    // With rounds on, each to-do is a whole set of them. What's kept is the usual length, for when rounds are off again.
    planday: () => { const r = rounds(), set = r && Math.min(180, r.of * (r.mins + r.rest) - r.rest); DayPlan.open({ items: list(), picked: (planned().length ? planned() : (L.groups(s, Date.now()).find(g => g.key === 'today')?.items || []).slice(0, 3)).map(i => r && i.mins === s.mins ? { ...i, mins: 0 } : i), mins: set || s.mins, exact: !!r, events: Auth.has('calendar') ? Google.feed().calendar : [], face, when: whenTag, meets: L.meets, due: id => { const i = L.get(s, id); return i ? L.moment(i) : 0; }, open, sheet, clock, done: picks => { tab = 'home'; scrollTo(0, 0); change(() => L.planDay(s, picks.map(p => p.mins === set ? { ...p, mins: s.mins } : p), Date.now()), () => { const n = leftOut(planned(), L.groups(s, Date.now()).find(g => g.key === 'today')?.items || []); return n ? `Planned. ${n} more for today, if there’s time.` : 'Planned'; }); play('pick'); scrollTo(0, 0); } }); },
    start: d => +d.m ? begin(d.id, +d.m) : go(d.id),
    float: async () => {
      if (Float.isOpen()) return Float.close();
      if (s.sound) Sounds.wake();
      if (!await openFloat()) toast('The mini player couldn’t open. Try again.');
    },
    carry: d => {
      const f = s.focus;
      if (f?.id !== d.id) return actions.start({ id: d.id });
      if (L.left(f, Date.now()) <= 0) return actions.extend();
      tab = 'timer';
      if (f.since === null) actions.pause(); else render(true);
      scrollTo(0, 0);
    },
    head,
    extend: () => { const { id, r } = s.focus, more = r && Pace.another(r); begin(id, more ? r.mins : 5, more, !more); },
    still: () => { Voice.quiet(); render(true); },
    drifted: () => {
      const f = s.focus;
      if (!wondering(f)) return render();
      L.drift(s, asking.left, Date.now());
      asking = null;
      begin(f.id, 5, f.r, true, f.was); // still the same go at it
    },
    rest: () => { Voice.quiet(); if (s.sound) Sounds.wake(); rang = false; tab = 'timer'; const mins = restMins(); change(() => L.rest(s, s.focus?.id || '', mins, Date.now(), Date.now(), s.focus?.r)); play('pick'); scrollTo(0, 0); },
    unrest: () => { change(() => { delete s.rest; }); },
    more: d => more(L.get(s, d.id)),
    // From the More sheet: close it, then do the thing.
    via: d => { sheet.close(); actions[d.do](d); },
    // Puts it on the Timer, ready to start. A timer already running is left alone.
    'take-up': d => {
      if (sheet.open) sheet.close();
      resume = '';
      const busy = s.focus && s.focus.id !== d.id ? L.get(s, s.focus.id) : null;
      tab = 'timer'; fresh = ''; query = '';
      if (busy) { render(true); toast(`Still timing: ${cut(busy.text)}`, null, `<button data-a="start" data-id="${esc(d.id)}">Switch</button>`); }
      else { change(() => { delete s.rest; if (!s.focus) L.bringUp(s, d.id, Date.now(), true); }); play('pick'); $('doing')?.focus({ preventScroll: true }); }
      scrollTo(0, 0);
    },
    pause: () => { Voice.quiet(); change(() => L.pause(s, Date.now())); },
    unvoice: () => { Voice.quiet(); change(() => { delete s.voice; }, 'Speaking is off'); },
    stop: () => {
      const i = L.get(s, s.focus.id);
      Voice.quiet();
      // Counted, or in steps, it already knows where you got to, so there's nothing to say. Otherwise a note is there to leave, but nobody is made to.
      const known = i.tally ? Tally.words(i.tally) : i.steps?.length > 1 && count(i) ? `${count(i)} steps done` : i.steps?.length > 1 ? 'It’s all here for next time' : '';
      change(() => L.stop(s, Date.now()), known ? `Stopped. ${known}.` : ['Stopped', `<button data-a="leftoff" data-id="${esc(i.id)}">Leave a note</button>`]);
    },
    'choose-all': () => { everything = true; $('options').innerHTML = options($('chosen').value); $('options').querySelector('button')?.focus({ preventScroll: true }); },
    leftoff: d => {
      const i = L.get(s, d.id);
      if (!i) return;
      open(`<form id="leftoff" data-id="${esc(i.id)}"><h1>Where did you get to?</h1><label>A note for next time, if you like<input id="left" autocomplete="off" placeholder="Page one done, start on page two"></label><button class="main">OK</button></form>`);
      $('left').focus();
    },
    finish: d => {
      // A double tap finishes a repeating thing once, not tomorrow's as well.
      if (d.id === ticked.id && Date.now() - ticked.at < 700) return;
      ticked = { id: d.id, at: Date.now() };
      const i = L.get(s, d.id), timed = s.focus?.id === d.id, had = timed ? L.spentOn(s, i, Date.now()) : 0, took = had >= 6e4 ? ` in ${LookBack.minutes(had)}` : '';
      Remind.clear('i-' + i.id);
      if (timed) Voice.quiet();
      change(() => L.move(s, d.id, 'done', Date.now()), () => [L.get(s, d.id)?.state === 'later' ? `Done${took}. Next: ${whenDay(L.get(s, d.id))}` : `Done${took}: ${cut(i.text)}`, timed ? '<button data-a="rest">Take a break</button>' : '']);
      play('done');
      say([`Done: ${i.text}`], true);
      Scene.glow();
      if (tab === 'timer') scrollTo(0, 0);
    },
    pick: () => { const up = s.focus ? null : current(), i = L.pickForMe(s, Date.now(), Math.random, s.focus?.id || up?.id) || up; if (!i) { if (sheet.open) sheet.close(); return toast('Nothing else for now'); } resume = ''; if (s.focus) return go(i.id); if (sheet.open) sheet.close(); tab = 'timer'; fresh = ''; change(() => { delete s.rest; L.bringUp(s, i.id, Date.now(), true); }); play('pick'); scrollTo(0, 0); },
    note: d => { sheet.close(); change(() => { L.move(s, d.id, 'note', Date.now()); const i = L.get(s, d.id); if (i && !i.parent && !i.onmap) i.apart = true; if (L.get(s, i?.parent)?.list) i.kept = true; }, 'Now a note'); },
    task: d => { sheet.close(); change(() => asTask(d.id), 'Now a to-do'); },
    recap: d => { const over = LookBack.recap(s, Date.now()), w = d.k ? LookBack.recap(s, Date.now(), true) : over; if (!w) return; open(LookBack.recapSheet(w, esc, lasted)); sheet.querySelector('.recap').classList.toggle('long', sheet.scrollHeight > sheet.clientHeight + 2);
      { const c = sheet.querySelector('.sea'), a = () => sheet.getBoundingClientRect(), sky = sheet.querySelector('.sky'); Scene.view(c, window, () => { const b = sky.getBoundingClientRect(), hz = parseFloat(getComputedStyle(sheet).getPropertyValue('--sea')); return { wide: c.clientWidth, week: true, hz: s.scene === 'peak' && c.clientWidth < 760 ? hz * .46 : hz, x: b.left + b.width / 2 - a().left, foot: c.clientHeight, tall: innerHeight, text: [sheet.querySelector('h1').getBoundingClientRect().left - a().left, b.right - a().left], band: hz * 1.3, y: hz * (s.scene !== 'peak' ? .62 : c.clientWidth < 760 ? .25 : .36), r: 25 }; }); } if (over) s.recap = over.key; save(); render(); },
    lookmore: () => LookBack.more(),
    again: d => send(d.id, 'later', 'Back in the list'),
    drop: d => { const day = came.id === d.id && $('e-text')?.dataset.id === d.id ? came.day : ''; sheet.close(); trash([d.id], day); },
    skipday: d => { sheet.close(); change(() => L.skipDay(s, d.id, d.day, Date.now()), `Skipped ${shortDay(d.day)}`); },
    unskip: d => { const i = L.get(s, d.id); if (!i?.repeat) return; const { off, ...rest } = i.repeat; i.repeat = rest; i.touched = Date.now(); toast(''); save(); $('e-stop').innerHTML = stopRow(i); $('e-end').focus({ preventScroll: true }); },
    bin: d => onward(d.id, () => trash([d.id])),
    // Only the next one of a repeat, when all of it has just been deleted.
    justone: d => {
      if (!undoTo || !L.get(undoTo, d.k)) return;
      const was = undoTo, back = clone(was);
      if (d.day) L.skipDay(back, d.k, d.day, Date.now()); else L.skip(back, d.k, Date.now());
      s = back; save(); render(); toast(d.day ? `Skipped ${shortDay(d.day)}` : `Deleted just this one. Next: ${whenDay(L.get(s, d.k))}`, was); settle();
    },
    select: () => { if (sheet.open) sheet.close(); picking = new Set(); seeking = false; toast(''); render(true); scrollTo(0, 0); },
    unselect: () => { picking = null; render(); ($('select') || view.querySelector('h1'))?.focus({ preventScroll: true }); },
    choice: d => { if (!picking.delete(d.id)) picking.add(d.id); render(); },
    chooseall: () => { const ids = pickable().flatMap(g => g.items.map(i => i.id)); picking = new Set(ids.every(id => picking.has(id)) ? [] : ids); render(); },
    choosegroup: d => { const ids = (pickable().find(g => g.key === d.k)?.items || []).map(i => i.id), all = ids.every(id => picking.has(id)); for (const id of ids) picking[all ? 'delete' : 'add'](id); render(); },
    movedate: () => { const d = $('pick-date'); if (d?.value >= '2000') actions.movechosen({ day: d.value }); else d?.focus(); },
    movechosen: ({ day }) => {
      const list = day.startsWith('in:') && day.slice(3), chosen = [...picking];
      if (list !== false) {
        let n;
        if (!chosen.length) return;
        picking = null;
        change(() => { n = Lists.placeAll(s, chosen, list, Date.now()); }, () => !n ? 'Already there' : list === Lists.NONE ? `Took ${n} out of ${n > 1 ? 'their lists' : 'its list'}` : `Moved ${n} to ${cut(L.get(s, list)?.text || '')}`);
        view.querySelector('h1')?.focus({ preventScroll: true }); return scrollTo(0, 0);
      }
      const ids = chosen, to = day === 'none' ? '' : day, name = to ? dayText(to).replace(/^T(?=oday|omorrow)/, 't') : 'Any time'; let r;
      if (!ids.length) return;
      picking = null;
      change(() => { r = L.moveAll(s, ids, to, Date.now()); }, () => `${r.moved ? `Moved ${r.moved} to ${name}` : r.stayed ? 'Nothing moved' : 'Already there'}${r.stayed ? `. ${r.stayed} stayed: ${r.stayed > 1 ? 'they repeat' : 'it repeats'}, or the timer is on` : ''}`);
      view.querySelector('h1')?.focus({ preventScroll: true }); scrollTo(0, 0);
    },
    donechosen: () => {
      const ids = [...picking].filter(id => { const i = L.get(s, id); return i && i.state !== 'done' && i.state !== 'note'; });
      if (!ids.length) return;
      if (ids.length === 1) { picking = null; actions.finish({ id: ids[0] }); } // heard and said as when it's ticked
      else {
        picking = null;
        for (const id of ids) Remind.clear('i-' + id);
        if (ids.includes(s.focus?.id)) Voice.quiet();
        let next = 0;
        change(() => { for (const id of ids) { L.move(s, id, 'done', Date.now()); if (L.get(s, id)?.state !== 'done') next++; } }, () => `${ids.length} done${next ? `. ${next === 1 ? 'One repeats, and comes' : `${next} repeat, and come`} back` : ''}`);
        play('done'); say([`${ids.length} done`], true); Scene.glow();
      }
      view.querySelector('h1')?.focus({ preventScroll: true }); scrollTo(0, 0);
    },
    dropchosen: () => { const ids = [...picking]; if (!ids.length) return; picking = null; trash(ids); view.querySelector('h1')?.focus({ preventScroll: true }); scrollTo(0, 0); },
    edit: d => { const i = L.get(s, d.id); edit(i, d.day); say([i.text, dueText(i), i.state !== 'done' && !i.tally && L.doNext(i)]); },
    stuck: d => stuck(L.get(s, d.id)),
    split: d => {
      // Something just typed on the Timer is what's meant, so it goes on the list first.
      if (!sheet.open && !s.focus && fresh.trim()) {
        const text = fresh; let made;
        fresh = '';
        change(() => { [made] = L.capture(s, text, Date.now(), {}, { dmy }); alarm([made]); L.bringUp(s, made.id, Date.now(), true); });
        return breakDown(made);
      }
      const i = L.get(s, d.id);
      if (i) breakDown(i); else typeFirst();
    },
    roundsedit: () => roundsForm(),
    spread: d => spreadSheet(L.get(s, d.id)),
    spreadset: d => { if (sheet.open) sheet.close(); change(() => L.spreadOut(L.get(s, d.id), +d.n || 0, Date.now()), () => { const i = L.get(s, d.id), a = along(i); return a ? `Spread out. ${Pace.portion(i, a)}.` : 'Spread out'; }); play('pick'); },
    anytime: () => { opened.add('former'); Lists.to('today'); tab = 'todo'; query = ''; welcome = ''; render(true); $('f-former')?.scrollIntoView({ block: 'center' }); $('f-former')?.focus({ preventScroll: true }); },
    totoday: d => { change(() => L.put(s, d.id, 'today', undefined, 'date', Date.now()), 'In Today'); settle('#new'); },
    spreadno: d => { change(() => L.unspread(L.get(s, d.id), Date.now())); settle('#new'); },
    spreadoff: d => { sheet.close(); change(() => L.unspread(L.get(s, d.id), Date.now()), 'No longer spread out'); },
    enough: d => askEnough(L.get(s, d.id)),
    enoughset: d => setEnough(d.id, +d.n),
    enoughmore: d => { if (sheet.open) sheet.close(); change(() => { const i = L.get(s, d.id || s.focus.id); delete i.enough; i.touched = Date.now(); }); },
    enoughstop: () => {
      const id = s.focus.id;
      change(() => L.enough(s, id, Date.now()), 'Enough for today. It’s here again tomorrow.');
      play('done'); Scene.glow(); scrollTo(0, 0);
    },
    kit: d => { const i = L.get(s, d.id), kit = Kits.find(i.text); resteps(i, kit.map(text => ({ text, done: false })), `Added. ${kit.length} steps.`); play('pick'); toSteps(); },
    tallyask: d => tallyAsk(L.get(s, d.id)),
    untally: d => change(() => { const i = L.get(s, d.id); delete i.tally; i.whole = true; i.touched = Date.now(); }, 'Stopped counting'),
    tallyone: d => {
      let i = L.get(s, d.id);
      if (!i?.tally || i.tally.n >= i.tally.of) return;
      let by = 1;
      change(() => { i = L.get(s, d.id); if (i?.tally) { Tally.step(i, by = Tally.by(i)); i.touched = Date.now(); } });
      if (!i?.tally) return;
      const all = i.tally.n === i.tally.of, met = along(i)?.met;
      play(all || met ? 'done' : 'add');
      // Every tenth gets a little more light, and so does the last.
      if (all || met || i.tally.n % 10 < by) Scene.glow();
      if (met && !all) view.querySelector('[data-a=enoughstop]')?.focus({ preventScroll: true });
      if (all) view.querySelector('.task [data-a=finish]')?.focus({ preventScroll: true });
    },
    tallyback: d => { change(() => { const i = L.get(s, d.id); Tally.step(i, -Tally.back(i)); i.touched = Date.now(); }); if (!view.contains(document.activeElement)) settle('#onedone'); },
    ticked: d => { const was = L.get(s, d.id).step; change(() => { const i = L.get(s, d.id); if (i?.step === was) L.tickStep(i); }, `Done: ${cut(was)}`); play('add'); },
    steptick: d => { const i = L.get(s, d.id), n = +d.n, list = L.stepsOf(i), on = !list[n].done; resteps(i, list.map((x, k) => k === n ? { ...x, done: on } : x), on ? 'Ticked' : 'Unticked'); if (on) play('add'); stepBtn('steptick', n); },
    stepup: d => { const i = L.get(s, d.id), n = +d.n, list = [...L.stepsOf(i)]; [list[n - 1], list[n]] = [list[n], list[n - 1]]; resteps(i, list, `Now step ${n}`); n > 1 ? stepBtn('stepup', n - 1) : stepBtn('steptick', 0); },
    stepoff: d => { const i = L.get(s, d.id), n = +d.n, list = L.stepsOf(i); resteps(i, list.filter((x, k) => k !== n), 'Removed'); stepBtn('stepoff', Math.min(n, list.length - 2)); },
    way: d => way(d.k, L.get(s, d.id)),
    spice: d => spice(d.k, d.id),
    remind: d => { remind(L.get(s, d.id), sheet.open && $('e-text')?.dataset.id === d.id); if (d.at) setRemind(d.id, +d.at, d.also?.split(' ')); },
    setremind: d => setRemind(d.id, +d.at),
    unlump: () => { const x = lump; lump = []; if (x.length < 2 || !undoTo) return; actions.undo(); lumpBy(x.join('\n')); },
    sparetime: () => { opened.add('spare'); Lists.to('today'); actions.go({ to: 'todo' }); $('f-spare')?.scrollIntoView({ block: 'center' }); },
    daybefore: d => change(() => { const i = L.get(s, d.id); if (i) L.plan(i, { due: L.addDays(Date.now(), 0) }, Date.now()); }, () => { const i = L.get(s, d.id); return i ? [`Moved to today, ${weekday(i.due)}${i.at ? `, ${atText(i)}` : ''}`, L.moment(i) > Date.now() && !i.remind ? askRemind(i) : ''] : ''; }),
    noremind: d => { sheet.close(); change(() => { const i = L.get(s, d.id); i.remind = 0; delete i.again; }, 'Reminder removed'); },
    didit: d => { sheet.close(); actions.finish(d); },
    noticeson: () => withNotices(() => { save(); notify(); const n = timely(); $('said').textContent = `Notifications are on.${n ? ` ${n === 1 ? 'The to-do' : `The ${n} to-dos`} with a time will remind you.` : ''}`; }),
    testpush: () => withNotices(async said => {
      said.textContent = 'Getting ready…';
      const r = await Remind.test(t => said.textContent = t);
      sync(); // the sign-up is new, so reminders already set need to move to it
      const yes = b => b ? 'yes' : 'no';
      said.textContent = (!r.shown ? 'This browser wouldn’t show a notification. Check that they’re allowed in its settings.'
        : r.direct && r.scheduled ? 'All three arrived. Didn’t see them? Turn off Do Not Disturb or Focus, and allow notifications in your device’s settings.'
        : r.direct ? 'Notifications reach this device, but the timed test didn’t arrive. Try again in a minute.'
        : r.sent ? 'Sent, but it didn’t arrive. A VPN, or school or work wifi, may be blocking it.'
        : 'The test couldn’t be sent. Try again in a minute.')
        + ` (For fixing problems: shown ${yes(r.shown)}, direct ${yes(r.direct)}, code ${r.code}, queued ${yes(r.queued)}, scheduled ${yes(r.scheduled)})`;
    }),
    'keep-no': () => { Welcome.told(); render(); },
    // On the Home Screen it starts empty, so the list is copied first and pasted there.
    'keep-how': () => { const how = Welcome.how(); open(`<div class="stackup"><h1 tabindex="-1" autofocus>Keep your list safe</h1><ol class="w-how"><li>Copy your list with the button below.</li>${how.map(x => `<li>${x}</li>`).join('')}<li>There, open the last line of Settings, then Your data, and paste it under Restore a backup.</li></ol>
      <div class="row"><button class="main" data-a="copy">Copy my list</button><button class="quiet" data-a="close">Close</button></div><p id="copied" role="status"></p><textarea id="restore" rows="3" aria-label="Your list, to copy" hidden></textarea></div>`); Welcome.told(); },
    copy: async () => {
      const text = JSON.stringify(s);
      try { await navigator.clipboard.writeText(text); backedUp('Copied. Paste it somewhere safe.'); }
      catch { if (!$('restore')) return; // closed in the meantime
        $('restore').hidden = false; $('restore').value = text; $('restore').select(); backedUp('Couldn’t copy. Copy it from the box below.'); }
    },
    // Phones get their own share menu, to put it in Files or send it. Plain text, as that's the one kind they all take.
    savefile: async () => {
      const name = `just-this-backup-${L.addDays(Date.now(), 0)}.txt`, file = new File([JSON.stringify(s)], name, { type: 'text/plain' });
      if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return backedUp('Saved. Keep it somewhere safe.'); }
        catch (e) { if (e.name === 'AbortError') return; } // closed without choosing
      }
      const a = document.createElement('a'), url = URL.createObjectURL(file);
      a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      backedUp('Saved to your downloads.');
    },
    openfile: () => $('backupfile')?.click(),
    restore: () => {
      let next = null;
      const raw = L.rescue($('restore').value);
      try { next = L.clean(raw, Date.now()); } catch {}
      if (!next) { $('restored').textContent = /"items"\s*:/.test($('restore').value) ? 'Part of that backup is missing. Nothing changed.' : 'That doesn’t look like a backup. Nothing changed.'; return; }
      // Replacing everything takes a second press.
      const b = sheet.querySelector('[data-a=restore]'), count = x => ['items', 'pages', 'stickies', 'routines'].reduce((sum, k) => sum + (x[k]?.length || 0), 0), n = count(s), has = count(next), when = raw.seen > 0 && raw.seen <= Date.now() ? `, ${(w => /^From/.test(w) ? `f${w.slice(1)}` : 'from today')(dayText(L.ymd(new Date(raw.seen))))}` : '';
      if (n && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = `Yes, replace all ${n}`; $('restored').textContent = `This swaps the ${n} thing${n === 1 ? '' : 's'} you have now for the ${has} in the backup${when}.`; return; }
      sheet.close();
      next.focus = null; delete next.rest; delete next.run; delete next.ran; // a timer from back then isn't running now
      change(() => s = next, 'Backup restored');
    }
  };
  const backedUp = said => { const e = $('copied'); if (e) { e.textContent = said; e.scrollIntoView({ block: 'nearest' }); } };
  // Once something's ticked off, the next one slides into its place. The second half of a double tap isn't meant for that one.
  let ticking = { at: 0, x: 0, y: 0 };
  const twice = e => { const was = ticking; ticking = { at: Date.now(), x: e.clientX, y: e.clientY }; return ticking.at - was.at < 300 && Math.hypot(ticking.x - was.x, ticking.y - was.y) < 24; };
  // As a real link, since window.open is this file's own open(), which fills the sheet.
  const visit = url => { const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.click(); };
  const tap = e => {
    const go = e.target.closest?.('.url');
    if (go && !sheet.contains(go)) { visit(go.dataset.url); return; }
    const b = e.target.closest('[data-a]');
    if (['finish', 'bin'].includes(b?.dataset.a) && e.detail && twice(e)) return; // no count: it came from a key
    // Another device may have removed it while this screen was waiting to be redrawn.
    if (b?.dataset.id && !L.get(s, b.dataset.id)) { if (sheet.open) sheet.close(); else render(); }
    else if (b) { if (b.dataset.a !== 'drifted') asking = null; actions[b.dataset.a](b.dataset); } // doing anything else is a yes
    else if (e.target === sheet) sheet.close();
    if (s.voice && (s.focus || s.rest)) Voice.wake();
    mark();
  };
  // Sound needs a tap first, including after a reload in the middle of a timer.
  for (const kind of ['pointerup', 'keydown']) document.addEventListener(kind, () => {
    if (s.ambient) { Sounds.wake(); setTimeout(ambient, 150); }
    else if (s.sound && (s.focus || s.rest)) Sounds.wake(); // or its end would be silent
  });
  document.addEventListener('click', tap);
  document.addEventListener('keydown', e => {
    const row = e.altKey && !e.ctrlKey && !e.metaKey && (upcoming() ? /^Arrow/ : /^Arrow(Up|Down)$/).test(e.key) && !query && tab !== 'notes' && !sheet.open && document.activeElement?.closest('.todo[data-id]');
    if (!row) return;
    e.preventDefault();
    nudge(row.dataset.id, /Up|Left/.test(e.key) ? -1 : 1, /Left|Right/.test(e.key));
    document.activeElement.scrollIntoView({ block: 'nearest' });
  });
  document.addEventListener('input', e => {
    if (e.target.id === 'freshbox') fresh = e.target.value;
    if (e.target.id === 'chosen') $('options').innerHTML = options(e.target.value);
    const el = e.target, d = el.dataset, i = d.id && L.get(s, d.id);
    if (el.id === 'name') s.name = el.value;
    else if (el.name === 'hum') {
      s.ambient = el.value !== 'off';
      if (s.ambient) { if (el.value) s.hum = el.value; else delete s.hum; }
      $('loud').disabled = !s.ambient;
      Sounds.wake(); setTimeout(ambient, 100);
    }
    else if (el === box) return typed.set('park', el.value);
    else if (el.id === 'daybox') return typed.set(`day ${$('dayform').dataset.day}`, el.value);
    else if (el.id === 'jotbox') { s.draft = el.value; chosen = {}; saveSoon(); }
    else if (el.id === 'keys') { if (el.checked) delete s.keys; else s.keys = false; }
    else if (el.id === 'loud') { if (+el.value === 5) delete s.loud; else s.loud = +el.value; ambient(); }
    else if (el.id === 'still') { s.still = el.checked; Scene.still(s.still); }
    else if (d.f && i) { if (d.f !== 'text' || el.value.trim()) i[d.f] = el.value; i.touched = Date.now(); }
    else if (el.id === 'new') {
      s.draft = el.value;
      if (!s.draft) { chosen = {}; wider = false; }
      if (query) { query = ''; $('found').innerHTML = listed(); }
      Motion.shift(view, () => { $('plan').innerHTML = plan(tab === 'home' ? 0 : L.groups(s, Date.now()).reduce((n, g) => n + g.items.length, 0)); });
      return saveSoon();
    }
    else if (el.id === 'by') { s.by = el.value; save(); return render(); }
    else if (el.id === 'backupfile') {
      const [file] = el.files; el.value = '';
      if (file) file.text().then(text => { if (!$('restore')) return; $('restore').value = text; $('restored').textContent = `Ready: ${file.name}. Press “Replace everything”.`; $('restored').scrollIntoView({ block: 'nearest' }); const b = sheet.querySelector('[data-a=restore]'); delete b.dataset.sure; b.textContent = 'Replace everything'; }).catch(() => { $('restored').textContent = 'That file couldn’t be opened.'; });
      return;
    }
    else if (el.id === 'pick-move') {
      if (el.value !== 'pick') { if (el.value) actions.movechosen({ day: el.value }); return; }
      // It waits for Move, because a date typed in counts as picked after its first number.
      el.closest('.row').innerHTML = `<input type="date" id="pick-date" aria-label="Move to" value="${L.addDays(Date.now(), 0)}"><button class="main" data-a="movedate">Move</button>`;
      const d = $('pick-date'); d.focus(); d.addEventListener('keydown', x => { if (x.key === 'Enter') { x.preventDefault(); actions.movedate(); } });
      try { d.showPicker(); } catch {}
      return;
    }
    else if (el.id === 'sound') { s.sound = el.checked; play('done'); }
    else if (el.id === 'voice') {
      if (!el.checked) { delete s.voice; Voice.quiet(); }
      else {
        s.voice = 'on';
        Voice.test(['This is how it sounds']).then(ok => {
          if (ok) return;
          delete s.voice; save();
          if ($('voice')) { $('voice').checked = false; $('said').textContent = 'This browser has no private voice, so speaking stays off.'; $('said').scrollIntoView({ block: 'nearest' }); }
        });
      }
    }
    else if (el.id === 'blunt') s.blunt = el.checked;
    else if (el.id === 'auto') s.auto = el.checked;
    else if (el.id === 'shown') { if (el.checked) s.shown = true; else delete s.shown; }
    else if (el.id === 'buzz') { s.buzz = +el.value; buzzed = { id: '', n: 0, at: 0 }; if (s.buzz) { play('pick'); navigator.vibrate?.([120, 80, 120]); } }
    else if (el.id === 'workfrom' || el.id === 'workto') { if (el.value) s[el.id.slice(4)] = el.value; }
    else if (el.id === 'every') {
      const every = +el.value, set = () => { s.every = every; $('hours').hidden = !every; };
      if (every && !Remind.isOn()) return void withNotices(said => { set(); save(); said.textContent = 'Reminders through the day are on.'; }).then(ok => { if (!ok && $('every')) $('every').value = s.every; });
      set();
    }
    else if (el.id === 'midway') {
      s.midway = el.checked;
      if (s.midway && !Remind.isOn()) return void withNotices(said => { save(); said.textContent = 'Halfway notification on.'; }).then(ok => { if (!ok) { s.midway = false; if ($('midway')) $('midway').checked = false; } });
    }
    else if (el.id === 'nudge' || el.id === 'nudgeat') {
      const time = $('nudgeat').value;
      $('nudgeat').hidden = !$('nudge').checked;
      if (!$('nudge').checked || !time) s.nudge = '';
      else if (Remind.isOn()) s.nudge = time;
      else return void withNotices(said => { s.nudge = time; save(); said.textContent = 'Daily reminder is on.'; }).then(ok => { if (!ok && $('nudge')) { $('nudge').checked = false; $('nudgeat').hidden = true; } });
    }
    else if (el.id === 'find') { query = el.value.trim(); return render(); }
    else return;
    toast('');
    if (el.id === 'name' || el.id === 'loud' || d.f) saveSoon(); else save();
  });
  // An empty time box can look like a set time in Safari (a grey 12:30), so the label says when there isn't one.
  const showTime = i => { $('e-at').value = i.at; $('e-no-at').hidden = !!i.at; };
  const span = (i, m) => { if (m) i.est = m; else delete i.est; };
  // The one being edited was deleted somewhere else, such as in another tab. Its sheet can't save anything any more.
  const astray = () => {
    const id = sheet.open && $('e-text')?.dataset.id;
    if (!id || L.get(s, id)) return false;
    sheet.close(); render(); toast('That’s been deleted');
    return true;
  };
  // Date, priority and repeat menus, and the parts of the edit sheet that depend on them.
  document.addEventListener('change', e => {
    if (sheet.contains(e.target) && astray()) return;
    // An Undo from before this would take this back too, without saying so. Closing offers a new one.
    if ($('e-text') && sheet.contains(e.target)) toast('');
    const el = e.target, name = el.dataset.p, t = Date.now();
    if (el.closest('.steps')) {
      const i = L.get(s, $('steps').dataset.id), list = L.stepsOf(i), n = +el.dataset.n;
      // Emptied by accident: the old words come back. Remove is the button for removing.
      if (!el.value.trim()) el.value = list[n].text;
      else { L.setSteps(i, list.map((x, k) => k === n ? { ...x, text: el.value.replace(/\s*\n\s*/g, ' ') } : x)); i.touched = t; toast(''); save(); }
      return;
    }
    // Adding "every thur", "tmr", "p1" or "#school" to the words of something already there sets it, as it does in the add box. A time by itself keeps the day it has.
    if (el.id === 'e-text' && $('e-plan')) {
      const i = L.get(s, el.dataset.id), read = x => When.parse(x, t, { dmy }), was = read(el.defaultValue), p = read(el.value), own = i && L.timed(i, el.value, p, t, { dmy });
      if (!i || !(p.repeat || p.due || p.long || p.pri || p.topic) || (p.due === was.due && p.at === was.at && !!p.repeat === !!was.repeat && p.long === was.long && p.pri === was.pri && p.topic === was.topic)) return;
      if (p.long) { span(i, p.long); $('e-est').innerHTML = lengths(i.est).map(([v, l]) => `<option value="${v}">${l}</option>`).join(''); $('e-est').value = i.est; }
      if (p.due || p.repeat) L.plan(i, { due: p.due, ...(p.at && { at: p.at }), ...(p.repeat && { repeat: p.repeat }), ...own }, t);
      if (p.pri) L.plan(i, { pri: p.pri }, t);
      if (p.topic) i.parent = L.topic(s, p.topic, t).id;
      i.text = el.value = el.defaultValue = p.text; i.touched = t;
      if (i.at) alarm([i]);
      save(); showTime(i); replan(i);
      return;
    }
    if (el.id === 'e-est') {
      const i = L.get(s, $('e-plan').dataset.id);
      span(i, +el.value); i.touched = t; save(); $('e-kept').textContent = kept(i);
      return;
    }
    if (el.id === 'e-end') {
      const i = L.get(s, $('e-plan').dataset.id), day = el.value, first = secondOf(i), say = (words, shown) => { $('e-no-end').textContent = words; $('e-no-end').hidden = !shown; };
      if (day && day < '2000') return; // still typing the year
      if (day && day < first) return say(`needs ${dayText(first)} or later`, true);
      const { end, ...rest } = i.repeat;
      i.repeat = day ? { ...rest, end: day } : rest; i.touched = t; save();
      say('no end', !day); $('e-plan').innerHTML = fields(i, 'e', 'due');
      return;
    }
    if (el.id === 'e-sec') { const i = L.get(s, $('e-plan').dataset.id); Lists.place(s, i.id, i.parent, el.value, undefined, t); return save(); }
    if (el.id === 'e-at' || el.id === 'e-topic') {
      const i = L.get(s, $('e-plan').dataset.id);
      if (el.id === 'e-at') L.plan(i, { at: el.value, ...(el.value && !i.due && { due: L.addDays(t, 0) }) }, t), alarm(el.value ? [i] : []);
      else { const x = el.value.trim() && L.topic(s, el.value.trim(), t); i.parent = x && x !== i ? x.id : ''; delete i.sec; delete i.ord; delete i.hand; L.untangle(s); $('e-in').innerHTML = inSection(i); }
      i.touched = t; save();
      if (el.id === 'e-at') { $('e-no-at').textContent = 'not set'; $('e-no-at').hidden = !!i.at; }
      replan(i);
      return;
    }
    if (!name) return;
    const at = el.closest('.pills'), i = at.dataset.id && L.get(s, at.dataset.id);
    if (el.value === 'pick') {
      const d = at.querySelector('input[type=date]');
      el.closest('label').hidden = true; d.hidden = false; d.focus();
      try { d.showPicker(); } catch {}
      return;
    }
    if (el.type === 'date' && !(el.value >= '2000')) return;
    if (el.value === 'keep') return;
    if (i) {
      L.plan(i, chose(name, el.value), t);
      if (name === 'due' && !i.due && i.state === 'today' && s.focus?.id !== i.id) i.state = 'later'; // no date isn't today
      i.touched = t; save(); showTime(i);
    } else Object.assign(chosen, chose(name, el.value));
    if (i) replan(i); else { at.innerHTML = fields(draft(), 'n'); Ink.paint(); }
    (at.querySelector(`select[data-p=${name}]`))?.focus();
  });
  const inBox = e => e.dataset.many || e.value; // several lines, if they were pasted
  document.addEventListener('submit', e => {
    const f = e.target;
    if (f.method === 'dialog') return;
    e.preventDefault();
    if (f.id === 'stepadd') moreSteps();
    else if (f.id === 'capture') {
      if (!inBox(box).trim()) return;
      const text = inBox(box);
      box.value = ''; typed.set('park');
      change(() => alarm(L.capture(s, text, Date.now(), {}, { each: true, dmy })), s.focus ? 'Parked. Back to it.' : 'Added to your list');
      play('add');
    } else if (f.id === 'add') {
      put(inBox($('new')), f.dataset.day);
    } else if (f.id === 'jot') {
      const text = inBox($('jotbox'));
      if (!text.trim()) return $('jotbox').focus();
      $('jotbox').removeAttribute('id'); // added, so closing has nothing to keep
      sheet.close();
      put(text);
    } else if (f.id === 'fresh') {
      const text = $('freshbox')?.value || '';
      // Straight to begin(), with nothing waited for: the mini player may only open right after a press.
      let id = current()?.id;
      const same = sameAs(text);
      if (same) id = same.id;
      else if (text.trim()) change(() => { const [i] = L.capture(s, text, Date.now(), {}, { dmy }); alarm([i]); id = i.id; });
      if (id) go(id); else typeFirst();
    } else if (f.id === 'choose') {
      const text = $('chosen').value.trim(), same = sameAs(text);
      if (same) return s.focus && s.focus.id !== same.id ? go(same.id) : actions['take-up']({ id: same.id });
      if (!text) return $('chosen').focus();
      let made;
      sheet.close();
      change(() => { [made] = L.capture(s, text, Date.now(), {}, { dmy }); alarm([made]); if (!s.focus) L.bringUp(s, made.id, Date.now(), true); });
      s.focus ? go(made.id) : actions['take-up']({ id: made.id });
    } else if (f.id === 'dayform') {
      const text = inBox($('daybox')), day = f.dataset.day;
      if (!text.trim()) return $('daybox').focus();
      $('said').textContent = addUnder(day, text);
      play('add'); typed.set(`day ${day}`);
      $('daybox').value = ''; $('daylist').innerHTML = dayList(day); $('daybox').focus();
    } else if (f.id === 'remindform') {
      setRemind(f.dataset.id, new Date($('remindat').value).getTime());
    } else if (f.id === 'smaller') {
      const step = $('small').value.trim(), id = f.dataset.id;
      sheet.close();
      if (step) { const i = L.get(s, id); if (i.steps) L.addSteps(i, step, true); else i.step = step; }
      begin(id, 5);
    } else if (f.id === 'customform') {
      const m = Math.round(+$('custommins').value);
      if (!(m >= 1 && m <= L.LONGEST)) { $('said').textContent = `Any number from 1 to ${L.LONGEST}.`; return $('custommins').select(); }
      sheet.close();
      change(() => { setLen(m); s.custom = m; });
    } else if (f.id === 'roundsform') {
      const v = id => +$(id).value, r = { of: v('r-of'), mins: v('r-mins'), rest: v('r-rest') };
      sheet.close();
      change(() => { s.sets = Pace.sets({ on: true, ...r }) || s.sets; });
    } else if (f.id === 'enoughform') {
      const n = Math.round(+$('enoughbox').value);
      if (n >= 1) setEnough(f.dataset.id, n);
    } else if (f.id === 'tallyform') {
      const id = f.dataset.id, of = Math.round(+$('tallybox').value);
      sheet.close();
      if (of >= 2 && of <= Tally.MOST) { change(() => { const i = L.get(s, id); i.tally = { of, n: 0 }; i.touched = Date.now(); }); play('pick'); }
    } else if (f.id === 'headform') {
      pour($('head').value);
    } else if (f.id === 'leftoff') {
      const text = $('left').value.trim(), id = f.dataset.id;
      sheet.close();
      if (text) change(() => L.get(s, id).left = text);
    }
  });
  // A pasted list becomes separate thoughts, even in the one-line box.
  document.addEventListener('paste', e => {
    const add = e.target.matches?.('#new,#jotbox,#daybox,.ladd input');
    if (e.target !== box && !add && e.target.id !== 'stepbox') return;
    const text = e.clipboardData.getData('text');
    if (!text.trim().includes('\n')) return;
    e.preventDefault();
    if (e.target.id === 'stepbox') { const el = e.target; for (const t of text.split('\n')) { el.value = t; moreSteps(); } el.value = ''; return; }
    // A box keeps to one line, so all of them are handed over beside it, with whatever was typed already, as if Add was pressed.
    const el = e.target;
    el.dataset.many = el.value.slice(0, el.selectionStart) + text + el.value.slice(el.selectionEnd);
    el.form.requestSubmit();
    delete el.dataset.many;
  });
  // Single keys, for a computer. Never while typing, with a sheet open, or with Ctrl, Alt or Cmd held.
  // D and L only work on a to-do that has been moved to, so typing with no box open can't finish anything.
  const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
  const KEYS = [['Anywhere', [['N', 'Note a thought, without leaving the page'], ['S', 'Start, pause or carry on'], ['F', 'Find in your list'], ['1 – 5', 'Home, To do, Timer, Notes, Done'], ['Esc', 'Leave the box you’re typing in, so these work'], [MAC ? '⌘ Z' : 'Ctrl Z', 'Undo, while Undo is showing']]],
    ['In your list', [['↑ ↓', 'Move from one to the next'], ['Enter', 'Open it'], ['S', 'Start it'], ['D', 'Done'], ['L', 'Later: move it on a day'], ['Delete', 'Delete it']]],
    ['On a map', [['A – Z', 'Just type, to add under the chosen topic'], ['↑ ↓', 'Move from one to the next'], ['← →', 'Fold it up, or open it'], ['Delete', 'Delete it']]]];
  function keys() {
    open(`<div class="stackup"><h1 tabindex="-1" autofocus>Keyboard shortcuts</h1>${KEYS.map(([name, all]) => `<section><h2>${name}</h2><dl class="keys">${all.map(([k, what]) => `<div><dt><kbd>${k}</kbd></dt><dd>${what}</dd></div>`).join('')}</dl></section>`).join('')}
      <label class="check"><input type="checkbox" id="keys" ${s.keys === false ? '' : 'checked'}><span>Use these keys</span></label>
      ${out()}</div>`);
  }
  // A thought from anywhere: the box on this page if there is one, or a small one over it. What's typed is kept if it's closed.
  function jot() {
    const here = [box, $('new')].find(e => e?.checkVisibility?.() ?? e?.offsetParent);
    if (here) return here.focus();
    open(`<form id="jot"><h1>What’s on your mind?</h1><label class="sr" for="jotbox">Add something to do</label><span class="join"><span class="ink" aria-hidden="true"></span><input id="jotbox" autocomplete="off" enterkeyhint="done" placeholder="Add something…" value="${esc(s.draft)}"><button class="main">Add</button></span>
      ${out()}</form>`);
    const e = $('jotbox'); Ink.paint(e); e.focus(); e.setSelectionRange(e.value.length, e.value.length);
  }
  // Up and down go through what's next on Home, folded lines and to-dos. Past either end, the page scrolls as usual.
  const stops = () => [...view.querySelectorAll('.upnext .main, .fold summary, .todo .item, .coming .item')].filter(e => e.checkVisibility?.() ?? true);
  const stopOf = e => { const row = e?.closest?.('.todo'); return row ? row.querySelector('.item') : e; };
  function step(dir) {
    const all = stops(), a = document.activeElement, at = all.indexOf(stopOf(a)), next = at < 0 ? dir > 0 && (!view.contains(a) || a.matches('h1,#new')) && all[0] : all[at + dir] || (dir < 0 && $('new'));
    if (!next) return false;
    next.focus({ preventScroll: true }); next.scrollIntoView({ block: 'nearest' });
    return true;
  }
  // The to-do that's been moved to, or nothing.
  const chosenId = () => { const a = document.activeElement; return (a?.closest?.('.todo') || a?.closest?.('.upnext [data-id]'))?.dataset.id; };
  // Does something to it, then goes to the one that took its place.
  function onward(id, fn) {
    const all = stops(), at = all.indexOf(stopOf(document.activeElement)), near = [...all.slice(at + 1), ...all.slice(0, at).reverse()].filter(e => e.dataset.id !== id).map(e => e.id).filter(Boolean);
    fn();
    const next = near.map($).find(e => e && (e.checkVisibility?.() ?? true)) || stops()[0] || $('new');
    next?.focus({ preventScroll: true }); next?.scrollIntoView({ block: 'nearest' });
  }
  // From today or no day to tomorrow, and from a later day to the day after it.
  function putOff(id) {
    const now = Date.now(), i = L.get(s, id), key = L.groups(s, now).find(g => g.items.includes(i))?.key;
    if (!key) return;
    const near = key === 'today' || key === 'some', why = s.focus?.id === id ? 'The timer is on this' : near ? L.refuses(s, id, 'tom', 'date', now) : L.spreading(i) ? 'It’s spread over the days until it’s due' : '';
    if (why) return toast(why);
    onward(id, () => {
      const day = near ? L.addDays(now, 1) : L.addDays(When.date(i.due).getTime() + 12 * 36e5, 1);
      Remind.clear('i-' + id);
      change(() => { if (near) L.put(s, id, 'tom', '', 'date', now); else Tidy.decide(s, id, day, now); }, () => `${dayText(day)}: ${cut(L.get(s, id).text)}`);
      play('add');
    });
  }
  document.addEventListener('keydown', e => {
    const typing = e.target.closest?.('input,textarea,select,[contenteditable]');
    if (!allHere || e.defaultPrevented || e.isComposing || e.altKey || s.keys === false || document.querySelector('dialog[open]')) return;
    const k = e.key.toLowerCase(), arrow = { arrowdown: 1, arrowup: -1 }[k];
    if (e.ctrlKey || e.metaKey) { if (k === 'z' && !e.shiftKey && !typing && !e.repeat && undoTo) { e.preventDefault(); actions.undo(); } return; }
    // Down from an empty add box goes into the list.
    if (arrow) { if (!e.shiftKey && ['home', 'todo'].includes(tab) && (!typing || (typing.id === 'new' && !typing.value && arrow > 0)) && step(arrow)) e.preventDefault(); return; }
    if (picking && !typing && ['escape', 'delete', 'backspace'].includes(k)) { e.preventDefault(); return k === 'escape' ? actions.unselect() : actions.dropchosen(); }
    // Out of a box, so these keys work again. What was typed stays. (Escape empties a search box by itself first.)
    if (k === 'escape' && typing?.matches('#view input') && !(typing.type === 'search' && typing.value)) { e.preventDefault(); typing.blur(); return; }
    if (typing || e.repeat || (picking && ['s', 'd', 'l'].includes(k))) return;
    const to = ['home', 'todo', 'timer', 'notes', 'done'][k - 1], id = chosenId();
    const page = to => actions.go({ to });
    if (to) page(to);
    else if (k === '?') keys();
    else if (k === 'n') jot();
    else if (k === 'f') { if (!$('find')) { if (tab !== 'todo') page('todo'); actions.seek(); } $('find')?.focus(); }
    else if (id && ['s', 'd', 'l'].includes(k) && L.get(s, id)?.state === 'note') return; // it's only a note
    else if (k === 'd' && id) onward(id, () => actions.finish({ id }));
    else if (k === 'l' && id) putOff(id);
    else if ((k === 'delete' || k === 'backspace') && id) actions.bin({ id });
    else if (k === 's' && !(s.rest && restLeft(Date.now()) > 0)) {
      if (s.focus && L.left(s.focus, Date.now()) > 0) actions.pause();
      else if (!s.focus && (id || current())) go(id || current().id);
      else return page('timer');
    } else return;
    e.preventDefault();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target.matches?.('.steps textarea')) { e.preventDefault(); $('stepbox').focus(); } });
  // Escape goes back to the sheet before, if there is one, as Back does. Before motion.js hears of it, so nothing fades away.
  sheet.addEventListener('cancel', e => { if (e.target === sheet && e.cancelable && inner()) { e.preventDefault(); inner().click(); } }, true);
  sheet.addEventListener('close', () => { if (!sheet.open) { moreSteps(); // a step still in the box counts
    sheet.innerHTML = ''; render(); settle(openedBy);
    const b = before, now = b && L.get(s, b.id); before = null;
    if (now && now.state !== 'done' && !s.focus && !toastBox.textContent && said(now) !== said(L.get(b.was, b.id))) toast(`${wentTo(L.get(b.was, b.id), now)}: ${cut(now.text)}`, b.was); } }); // it may have been reopened already
  addEventListener('storage', e => { if (e.key === KEY) { catchUp(); toast(''); if (!astray() && !sheet.open) render(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !sheet.open) { if (arrive()) render(); else tick(); takePresses(); share(); refreshGoogle(); } });
  // Don't lose a change made just before the phone is locked.
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (saveTimer) save(); if (syncTimer) sync(); if (shareTimer) share(); } });
  // With the phone keyboard up, Start stays in sight under the box.
  globalThis.visualViewport?.addEventListener('resize', () => { if (document.activeElement?.id === 'freshbox') view.querySelector('#fresh .main')?.scrollIntoView({ block: 'nearest' }); });
  addEventListener('pagehide', () => { if (saveTimer) save(); });
  addEventListener('online', () => { sync(); missed = 0; share(1000); });
  // In a hidden tab, the end still comes on time.
  const beat = () => {
    const f = s.focus, end = !document.hidden ? 0 : f ? endOf(f) : s.rest && s.rest.at + s.rest.total;
    Sounds.at(end > Date.now() ? end : 0, onTime);
  }, onTime = () => { tick(); beat(); };
  setInterval(onTime, 1000);
  document.addEventListener('visibilitychange', beat);
  sheet.addEventListener('close', () => ambient());
  // Safari shows made-up minutes beside a typed hour, so a half-typed time looks finished, and Save would do nothing. This says why, even if the time is folded away.
  sheet.addEventListener('invalid', e => {
    const fold = e.target.closest('details'); if (fold) fold.open = true;
    if (e.target.id === 'e-at') { $('e-no-at').textContent = 'needs hours and minutes'; $('e-no-at').hidden = false; }
  }, true);

  s = load();
  const unread = last && !s ? 'Your list couldn’t be read, so this is a new one' : last && stored(KEY + '-broken') === last ? 'Your last save couldn’t be read, so this is the copy from before' : '';
  s ||= L.empty(Date.now());
  base ||= JSON.stringify(L.packed(s));
  // Asks the browser not to clear the list when space runs low. Firefox would put up a question, so not there.
  if (!/firefox/i.test(navigator.userAgent)) navigator.storage?.persist?.().catch(() => {});
  // Drafts from the old many-line box become separate things.
  if (s.draft.includes('\n')) { L.add(s, s.draft, Date.now()); s.draft = ''; }
  arrive();
  // A day that has gone by can't be added to, so what was half typed for it moves to the add box.
  for (const [k, t] of Object.entries(typed.all())) if (/^day /.test(k) && k.slice(4) < L.addDays(Date.now(), 0) && !s.draft) { s.draft = String(t); typed.set(k); save(); }
  { const t = typed.get('park'); if (t && (s.focus || s.draft)) box.value = t; else if (t) { s.draft = t; typed.set('park'); save(); } }
  rang = !!s.focus && L.left(s.focus, Date.now()) <= 0;
  if (!s.focus && !s.rest) resume ||= onOffer();
  if ((s.focus || s.rest) && !resume) tab = 'timer';
  const plain = tab === 'home' && !location.search && !location.hash; // not in the middle of a timer, or opened from a link or a reminder
  if (plain) { render(); Held.some('#add button,#toast [data-a=undo]'); }
  const arrived = (plain ? new Promise(shown => { requestAnimationFrame(() => setTimeout(shown)); setTimeout(shown, 500); }) : Promise.resolve()).then(rest); // no frames are drawn in a tab that's behind another
  const back = { ok: 'Connected to Google', partly: 'Signed in, but one permission was left off. You can connect it in Settings.', cancelled: 'Google sign-in was cancelled.', blocked: 'Your school or workplace blocks this app. An admin can allow it.', setup: 'Google sign-in isn’t set up on this site yet.', error: 'Google sign-in didn’t work. Try again.' }[Auth.result];
  let meant = '';
  try { meant = sessionStorage.getItem('just-this-asked'); sessionStorage.removeItem('just-this-asked'); } catch {}
  if (Auth.result === 'ok' && Object.hasOwn(SERVICES, meant || '')) joined = meant;
  else if (back || unread) toast(back || unread);
  Auth.onChange(() => { if (!sheet.open && !typing()) render(); });
  Auth.start().then(() => { share(); refreshGoogle(); });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker?.addEventListener('message', e => { if (typeof e.data?.nudged === 'string') arrived.then(() => nudged(e.data.nudged, e.data.act)); if (e.data?.pressed) takePresses(); if (e.data?.newer) { newer = true; offer(); } });
  // Says so when this window is an old version. Asked on opening and on coming back, at most every ten minutes. Never reloads by itself.
  let newer = false, asked = 0;
  const offer = () => { if (!sheet.open && !toastBox.textContent) toast('A new version is ready', null, '<button data-a="renew">Open it</button>', 20000); };
  const newest = () => { if (document.hidden) return; if (newer) return offer(); if (Date.now() - asked > 6e5) { asked = Date.now(); navigator.serviceWorker?.controller?.postMessage({ newest: true }); } };
  addEventListener('focus', newest); document.addEventListener('visibilitychange', newest); sheet.addEventListener('close', () => { if (newer) offer(); }); setTimeout(newest, 5000);
  // From a link, a shortcut or another app's Share. Cleared from the address, so a reload doesn't bring it back.
  const quick = () => {
    const q = QuickAdd.read(location.search, location.hash);
    if (!q) return;
    // It's a place of its own, after the ones already here, so Back can tell which way it's going.
    history.replaceState({ n: ++reached, deep: 0 }, '', location.pathname);
    if (sheet.open) sheet.close();
    if (Routines.leave()) save();
    if (q.text) { s.draft = QuickAdd.join(s.draft, q.text); save(); }
    tab = q.to === 'timer' ? 'timer' : 'todo';
    render(true);
    if (q.to === 'add') { const e = $('new'); e?.focus(); e?.setSelectionRange(e.value.length, e.value.length); }
    else if (q.to === 'timer') ($('freshbox') || view.querySelector('#fresh .main'))?.focus();
  };
  arrived.then(() => {
    allHere = true;
    if (!plain || (untinted && !typing())) render();
    takePresses();
    Stickies.recover(); Routines.recover();
    const asked = new URLSearchParams(location.search), from = asked.get('r');
    if (from) { history.replaceState(null, '', location.pathname); nudged(from, asked.get('act')); }
    quick();
    addEventListener('hashchange', quick); // a bookmark used while the app is already open
    Held.go();
  });
  Welcome.greet();
}
