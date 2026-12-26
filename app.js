{
  const L = Logic, KEY = 'just-this', $ = id => document.getElementById(id);
  const view = $('view'), sheet = $('sheet'), toastBox = $('toast'), box = $('thought');
  const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const clone = o => JSON.parse(JSON.stringify(o));

  let s, tab = 'now', choosing = false, skipped = 0, query = '', welcome = '', undoTo = null, toastTimer, syncTimer, rang = false, dumping = false, dumped = [], timing = false, idle = { id: '', since: 0, told: false }, buzzed = { id: '', n: 0, at: 0 };
  const play = name => { if (s.sound) { Sounds.wake(); Sounds.play(name); } };

  function load() {
    try { return L.clean(JSON.parse(localStorage.getItem(KEY)), Date.now()); } catch { return null; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(s)); }
    catch { toast('This browser isn’t letting me save. Copy a backup from Settings.'); }
    clearTimeout(syncTimer);
    syncTimer = setTimeout(sync, 400);
    share(4000);
  }
  // Tells the server about new, changed and cancelled reminders. Anything that fails is tried again next time.
  let warned = false;
  function sync() {
    clearTimeout(syncTimer);
    syncTimer = 0;
    if (!Remind.isOn()) return;
    const { jobs, words } = L.notices(s, Date.now(), Intl.DateTimeFormat().resolvedOptions().timeZone);
    Remind.sync(jobs, words).then(() => warned = false, e => {
      if (!warned) toast(e.why === 'offline' ? 'You’re offline. Reminders will be set when you’re back.' : 'A reminder didn’t get set. I’ll try again next time you open this.');
      warned = true;
    });
  }
  // Every change goes through here, so every change can be undone.
  function change(fn, msg) {
    const before = clone(s);
    welcome = '';
    fn();
    save();
    render();
    if (msg) toast(msg, before); else toast('');
  }
  function toast(msg, before) {
    clearTimeout(toastTimer);
    undoTo = before || null;
    toastBox.innerHTML = msg ? `<span>${esc(msg)}</span>${before ? '<button data-a="undo">Undo</button>' : ''}` : '';
    if (msg) toastTimer = setTimeout(() => toast(''), 8000);
  }

  /* Words */
  function dueText(i) {
    if (!i.due) return '';
    const now = Date.now(), [y, m, d] = i.due.split('-').map(Number), date = new Date(y, m - 1, d);
    if (i.due === L.addDays(now, 0)) return 'Due today';
    if (i.due === L.addDays(now, 1)) return 'Due tomorrow';
    const o = i.due > L.addDays(now, 0) && i.due < L.addDays(now, 7) ? { weekday: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' };
    return (i.due < L.addDays(now, 0) ? 'Was due ' : 'Due ') + date.toLocaleDateString([], o);
  }
  const clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  function whenText(t) {
    const now = Date.now(), day = L.ymd(new Date(t));
    if (day === L.addDays(now, 0)) return `today, ${clock(t)}`;
    if (day === L.addDays(now, 1)) return `tomorrow, ${clock(t)}`;
    return `${new Date(t).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}, ${clock(t)}`;
  }
  const remindText = i => !i.remind ? '' : i.remind > Date.now() ? `${i.follow ? 'Starting' : 'Reminder'} ${whenText(i.remind)}` : i.follow ? 'Time to start' : 'You asked for a reminder';
  const spentText = ms => ms < 6e4 ? '' : `${Math.round(ms / 6e4)} min`;
  const cut = t => t.length > 40 ? t.slice(0, 38).trim() + '…' : t;
  const hint = i => [remindText(i), dueText(i), i.left ? `You left off: ${i.left}` : i.step ? `First: ${i.step}` : ''].filter(Boolean).join(' · ');

  /* Pieces */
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
    if (ms < 6e4) return; // nearly done anyway
    if (s.sound) Sounds.play('pick');
    navigator.vibrate?.([120, 80, 120]);
    if (Float.isOpen()) { paintFloat(); Float.pulse(); } else toast('Still on it?');
  }
  const LATE = 10 * 6e4;
  function paintFloat() {
    if (!Float.isOpen()) return;
    const t = Date.now(), f = s.focus, i = f ? L.get(s, f.id) : L.inState(s, 'today')[0];
    const btn = (a, label, cls = 'line', m = '') => `<button class="${cls}" data-a="${a}" data-id="${esc(i?.id || '')}" data-m="${m}">${label}</button>`;
    // The buttons stay hidden until the pointer is over the window, unless it is waiting for a press.
    const show = (title, ms, btns, { note = '', wait = true } = {}) => Float.paint({ title, time: ms === null ? '' : digits(ms), note, btns, wait });
    if (f) {
      idle = { id: '', since: 0, told: false };
      const over = L.left(f, t) <= 0;
      return show(i.text, L.left(f, t), over ? btn('finish', 'Done', 'main') + btn('extend', '5 more minutes') : btn('pause', f.since === null ? 'Carry on' : 'Pause', 'main') + btn('finish', 'Done'),
        { note: over ? 'Time’s up' : f.since === null ? 'Paused' : t - buzzed.at < 8000 ? 'Still on it?' : '', wait: over || f.since === null });
    }
    if (!i) return L.suggest(s, t).length ? show('What’s next?', null, btn('pick', 'Pick for me', 'main')) : show('Nothing to do', null, '', { note: 'Add a thought in the app.' });
    if (idle.id !== i.id) idle = { id: i.id, since: t, told: false };
    const late = t - idle.since >= LATE || (i.remind > 0 && i.remind <= t);
    if (late && !idle.told) { idle.told = true; if (s.sound) Sounds.play('pick'); }
    const mins = late ? 5 : s.mins;
    show(i.text, mins * 6e4, btn('start', late ? 'Start 5 minutes' : 'Start', 'main', mins) + btn('finish', 'Done'), { note: late ? L.checkIn({}, 1, s.blunt) : '' });
  }

  /* Now */
  const GREET = [['Good morning', 'おはようございます'], ['Good afternoon', 'こんにちは'], ['Good evening', 'こんばんは']];
  function hello() {
    const h = new Date().getHours(), [en, ja] = GREET[h < 5 || h >= 18 ? 2 : h < 12 ? 0 : 1];
    const name = s.name.trim() || (Auth.user()?.name || '').split(' ')[0];
    return `<p class="hi">${en}${name ? `, ${esc(name)}` : ''}</p><p class="ja" lang="ja" aria-hidden="true">${ja}</p>`;
  }
  const pane = '<div class="pane" aria-hidden="true"><i></i></div>';
  // Digits sit in equal boxes, so nothing shifts as they change.
  const digits = ms => { const n = Math.max(0, Math.ceil(ms / 1000)); return [...`${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`].map(c => c === ':' ? '<b>:</b>' : `<i>${c}</i>`).join(''); };
  const time = ms => `<p class="time" id="time" role="timer" data-n="${Math.ceil(ms / 1000)}">${digits(ms)}</p>`;
  const strip = (title, sub = '') => `<section class="band strip">${pane}<div><h1 tabindex="-1">${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div></section>`;
  // One task, one main button. Everything else waits behind More, so there's nothing to weigh up.
  function now() {
    const t = Date.now(), today = L.inState(s, 'today'), open = L.suggest(s, t);
    if (s.focus) return running(t);
    if (!today.length || choosing) return choose(today, open);
    const i = today[0], about = hint(i), soon = open.filter(x => L.pressing(x, t)).length;
    return `<section class="band now">${hello()}${pane}
      <div class="clock">${time(s.mins * 6e4)}
        ${timing ? `<div class="mins" role="group" aria-label="Minutes">${[5, 10, 15, 25, 45].map(m => `<button data-a="mins" data-m="${m}" aria-pressed="${m === s.mins}" aria-label="${m} minutes">${m}</button>`).join('')}<span aria-hidden="true">min</span></div>` : '<button class="quiet" data-a="timing">Change time</button>'}</div>
      <div class="task"><h1 tabindex="-1">${esc(i.text)}</h1>
        ${about ? `<p>${esc(about)}</p>` : ''}
        <div class="row">${act('start', i, 'Start', 'main')}${act('stuck', i, 'I’m stuck', 'quiet')}${act('more', i, 'More', 'quiet')}</div></div>
      <div class="next">${ahead()}${soon ? `<button class="quiet" data-a="soon">${soon === 1 ? '1 other thing needs' : `${soon} other things need`} a look soon</button>` : ''}</div></section>`;
  }
  // Everything else you can do with the task on screen.
  function more(i) {
    const f = s.focus, rest = f ? [] : L.inState(s, 'today').slice(1), room = !f && L.inState(s, 'today').length < L.MAX_TODAY && L.suggest(s, Date.now()).length;
    const w = (a, label, sub, id = i.id) => `<button data-a="via" data-do="${a}" data-id="${esc(id)}">${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</button>`;
    open(`<div class="stackup"><h1>${esc(i.text)}</h1><div class="ways">
      ${f ? w('stop', 'Stop for now', 'It’ll ask where you got to') + w('stuck', 'I’m stuck') : w('finish', 'It’s already done') + w('edit', 'Change it', 'Wording, first step or date') + w('remind', i.remind ? 'Change the reminder' : 'Remind me later', remindText(i))}
      ${Float.supported() ? w('float', Float.isOpen() ? 'Close mini player' : 'Mini player', Float.isOpen() ? '' : 'A small window that stays on top') : ''}
</div>
      ${rest.length || room ? `<h2>Do something else instead</h2><div class="ways">${rest.map(x => w('first', x.text, hint(x), x.id)).join('')}${room ? w('choose', 'Pick another for today') : ''}</div>` : ''}
      <button class="line" data-a="close">Back</button></div>`);
  }
  function choose(today, open) {
    if (dumping || !open.length) {
      const here = dumped.map(id => L.get(s, id)).filter(Boolean).reverse();
      return `${strip(here.length ? 'What else?' : 'What’s on your mind?', here.length ? 'Keep going until your head feels quieter.' : s.items.length ? 'Tasks, worries, ideas, anything. One at a time.' : 'Get it all out of your head here. Then pick one thing, and do just that.')}
        <section class="list dump"><form id="dump"><label class="sr" for="dumpbox">One thought</label><input id="dumpbox" value="${esc(s.draft)}" placeholder="${here.length ? 'And another…' : 'Clean my room…'}" autocomplete="off" enterkeyhint="done"><button class="${here.length ? 'line' : 'main'}">Add</button></form>
        ${here.length ? `<h2>${here.length} out of your head</h2><ul>${here.map(i => `<li><span class="item">${esc(i.text)}</span>${act('drop', i, 'Remove', 'quiet')}</li>`).join('')}</ul>
        <button class="main" data-a="dumped">That’s everything, what’s next?</button>` : ''}
        ${s.items.length || Auth.user() || !Auth.available() ? '' : `<div class="offer"><button class="google" data-a="signin">${G}Continue with Google</button><p>Optional. It can bring in your Classroom assignments and calendar.</p></div>`}</section>`;
    }
    const free = L.MAX_TODAY - today.length;
    return `${strip(today.length ? 'Pick another?' : 'What would help today?', welcome || (today.length ? `Room for ${free} more. One is fine too.` : 'Pick one thing to do first. The rest can wait.'))}
      <section class="list"><ul>${open.slice(0, 5).map(i => `<li><button class="item pick" data-a="choice" data-id="${esc(i.id)}"><span>${esc(i.text)}${hint(i) ? `<small>${esc(hint(i))}</small>` : ''}</span><b>${today.length ? 'Add' : 'Do this'}</b></button></li>`).join('')}</ul>
      <div class="row"><button class="main" data-a="pick">Pick for me</button>
      ${today.length ? '<button class="quiet" data-a="unchoose">That’s enough</button>' : ''}
      ${open.length > 5 ? `<button class="quiet" data-a="go" data-to="thoughts">See all ${open.length}</button>` : ''}${waiting()}</div></section>`;
  }
  function running(t) {
    const f = s.focus, i = L.get(s, f.id), over = L.left(f, t) <= 0;
    return `<section class="band now going">${hello()}${pane}
      <div class="clock">${time(L.left(f, t))}${over || f.since === null ? `<p id="state">${over ? 'Time’s up' : 'Paused'}</p>` : `<button class="quiet" data-a="ambient">${s.ambient ? 'Mute' : 'Play'} ${NOISE[s.scene]}</button>`}</div>
      <div class="task"><h1 tabindex="-1">${esc(i.text)}</h1>
      ${i.step ? `<p>First: ${esc(i.step)}</p>` : ''}
      ${over ? `<p>Stopping here counts. So does carrying on.</p>
        <div class="row">${act('finish', i, 'It’s done', 'main')}<button class="line" data-a="extend">5 more minutes</button><button class="quiet" data-a="stop">Stop here</button></div>`
      : `<div class="row">${act('finish', i, 'Done', 'main')}<button class="line" data-a="pause">${f.since === null ? 'Carry on' : 'Pause'}</button>${act('more', i, 'More', 'quiet')}</div>`}
      </div><div class="next">${ahead()}</div></section>`;
  }
  function timeText(t) {
    const f = s.focus, ms = L.left(f, t);
    if (ms <= 0) return 'Time’s up';
    return (ms < 6e4 ? 'Less than a minute left' : `${Math.ceil(ms / 6e4)} min left`) + (f.since === null ? ', paused' : '');
  }

  /* Thoughts */
  function thoughts() {
    const t = Date.now(), inbox = L.inState(s, 'inbox'), later = L.inState(s, 'later').reverse(), notes = L.inState(s, 'note').reverse();
    const awake = later.filter(i => !L.resting(i, t)), rest = later.filter(i => L.resting(i, t));
    const card = inbox[skipped % (inbox.length || 1)];
    const picked = L.inState(s, 'today'), any = later.length || notes.length || picked.length;
    const top = strip(card ? 'What about this one?' : any ? 'My list' : 'Nothing here yet', card ? (inbox.length > 1 ? `${inbox.length} new things to decide on, one at a time. It’s fine to leave them.` : 'It’s fine to leave it.') : any ? 'New thoughts land here when you add them.' : 'Type anything in the box below. It’ll wait here for you.')
      + (card ? `<section class="list sort"><h2>${esc(card.text)}</h2>
      <div class="row">${act('today', card, 'Do today', 'main')}${act('later', card, 'Do later')}${act('note', card, 'Just a note')}${act('drop', card, 'Let it go')}${inbox.length > 1 ? '<button class="quiet" data-a="skip">Skip</button>' : ''}</div></section>` : '')
      + tray();
    return top + (s.items.length > 6 ? `<section class="list"><label for="find">Find something<input id="find" type="search" value="${esc(query)}" autocomplete="off"></label></section>` : '')
      + `<div id="found">${query ? found() : lists()}</div>`;
    function lists() {
      return section('Today', '', picked) + section('New', '', inbox.filter(i => i !== card)) + section('Later', '', awake, i => act('today', i, 'Today'))
        + section('Notes', 'Nothing to do about these.', notes)
        + (rest.length ? `<section class="list"><details><summary>Untouched for a month (${rest.length})</summary><ul>${rest.map(i => li(i, act('drop', i, 'Let go'))).join('')}</ul></details></section>` : '');
    }
  }
  const where = { inbox: 'New', today: 'Today', later: 'Later', note: 'Note', done: 'Done' };
  function found() {
    const q = query.toLowerCase(), hits = s.items.filter(i => (i.text + ' ' + i.step + ' ' + i.left).toLowerCase().includes(q)).reverse();
    return hits.length ? section('Found', '', hits.slice(0, 50), i => `<small>${where[i.state]}</small>`) : '<section class="list"><p>No match for that.</p></section>';
  }

  /* Google: always optional. Nothing joins the list until it's picked. */
  const G = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.4 38 47 31.9 47 24.6z"/><path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-8-6.2a24 24 0 0 0 0 21.6z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.700-6c-2.200 1.400-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z"/></svg>';
  const SERVICES = { classroom: ['Classroom', 'Assignments and due dates'], calendar: ['Calendar', 'Events in the next seven days'], sync: ['Same list everywhere', 'Kept in a private folder in your Google Drive'] };
  const TROUBLE = { blocked: 'wouldn’t share this. A school account may need an admin to allow it.', offline: 'can’t be reached while you’re offline.', busy: 'is busy. It’ll be checked again later.' };
  let problems = {};
  const entry = e => `<li><span class="item">${esc(e.title)}<small>${esc([SERVICES[e.from]?.[0], e.about, e.from === 'calendar' && e.at ? (e.allDay ? new Date(e.at).toLocaleDateString([], { weekday: 'long' }) : whenText(e.at)) : dueText(e)].filter(Boolean).join(' · '))}</small></span><button class="line" data-a="take" data-key="${esc(e.key)}" aria-label="Add: ${esc(e.title)}">Add</button><button class="quiet" data-a="wave" data-key="${esc(e.key)}" aria-label="Hide: ${esc(e.title)}">Hide</button></li>`;
  // The next event today, with how long there is until it. Kept up to date by tick().
  const nextUp = () => Auth.has('calendar') ? Google.nextUp(Google.feed().calendar, Date.now()) : null;
  function soonText(e) {
    const m = Math.ceil((e.at - Date.now()) / 6e4);
    return `${clock(e.at)}, ${m < 60 ? `in ${m} min` : `in ${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ''}`}`;
  }
  const ahead = () => { const e = nextUp(); return e ? `<p class="ahead" id="ahead">${esc(cut(e.title))}<small>${esc(soonText(e))}</small></p>` : ''; };
  // One quiet line where today is chosen; the entries themselves stay in Thoughts.
  const waiting = () => { const n = Auth.user() && !Auth.expired() ? Google.blend(Google.feed()).length : 0; return n ? `<button class="quiet" data-a="go" data-to="thoughts">${n} from Google to look at</button>` : ''; };
  function tray() {
    if (!Auth.user()) return '';
    const feed = Google.feed(), all = Google.blend(feed), bad = Object.keys(problems).filter(k => Auth.has(k) && TROUBLE[problems[k]]);
    if (Auth.expired()) return `<section class="list"><h2>From Google</h2><p>Google wants you to sign in again.</p><button class="google" data-a="signin">${G}Sign in again</button></section>`;
    if (!all.length && !bad.length) return '';
    return `<section class="list"><h2>From Google</h2><p>Add only what you want to do.</p><ul>${all.slice(0, 6).map(entry).join('')}</ul>${all.length > 6 ? `<details><summary>${all.length - 6} more</summary><ul>${all.slice(6).map(entry).join('')}</ul></details>` : ''}
      ${bad.map(k => `<p>${SERVICES[k][0]} ${TROUBLE[problems[k]]}</p>`).join('')}</section>`;
  }
  function account() {
    const u = Auth.user();
    if (!u && !Auth.available()) return '';
    if (!u) return `<h2>Google</h2><p>Optional. It can bring in Classroom assignments and calendar events, and keep your list the same on every device.</p><div class="row"><button class="google" data-a="signin">${G}Continue with Google</button></div>`;
    return `<h2>Google</h2><p>Signed in as ${esc(u.email)}</p>
      ${Auth.expired() ? `<div class="row"><button class="google" data-a="signin">${G}Sign in again</button></div>` : Auth.offered.map(k => `<div class="row between"><span>${SERVICES[k][0]}<small>${SERVICES[k][1]}</small></span><button class="line" data-a="${Auth.has(k) ? 'unlink' : 'link'}" data-k="${k}" aria-label="${Auth.has(k) ? 'Disconnect' : 'Connect'} ${SERVICES[k][0]}">${Auth.has(k) ? 'Disconnect' : 'Connect'}</button></div>`).join('')}
      <div class="row"><button class="quiet" data-a="signout">Sign out</button><span id="google" role="status"></span></div>`;
  }
  async function refreshGoogle() {
    if (!Auth.user() || Auth.expired()) return;
    problems = await Google.refresh().catch(() => ({}));
    if (tab !== 'done' && !sheet.open && !typing()) render();
  }
  // Typing is never interrupted: the list changes underneath and is redrawn afterwards.
  const typing = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) && view.contains(document.activeElement);
  let shareTimer;
  function share(wait = 0) {
    clearTimeout(shareTimer);
    if (!Auth.has('sync') || Auth.expired()) return;
    shareTimer = setTimeout(() => {
      if (sheet.open) return share(5000);
      Sync.run(() => s, next => { s = next; save(); toast(''); if (!sheet.open && !typing()) render(); }).catch(() => {});
    }, wait);
  }

  /* Done */
  function done() {
    const all = L.inState(s, 'done').sort((a, b) => b.doneAt - a.doneAt), t = Date.now();
    const week = all.filter(i => t - i.doneAt < 7 * L.DAY), older = all.length - week.length;
    const days = Map.groupBy ? Map.groupBy(week, i => L.dayOf(i.doneAt)) : week.reduce((m, i) => { const k = L.dayOf(i.doneAt); m.set(k, [...(m.get(k) || []), i]); return m; }, new Map());
    const name = i => L.dayOf(i.doneAt) === L.dayOf(t) ? 'Today' : new Date(i.doneAt - 4 * 36e5).toLocaleDateString([], { weekday: 'long' });
    return `${strip(week.length ? `${week.length} finished this week` : 'Finished things collect here', week.length ? '' : 'For the days it feels like you got nothing done.')}
      ${week.length ? `<div class="list dots" aria-hidden="true">${'<i></i>'.repeat(Math.min(week.length, 60))}</div>` : ''}
      ${[...days.values()].map(d => section(name(d[0]), '', d.map(i => ({ ...i, due: '', remind: 0, left: '', step: '' })), i => `<small>${spentText(i.spent)}</small>${act('again', i, 'Not done')}`)).join('')}
      ${older ? `<section class="list"><p>And ${older} before that.</p></section>` : ''}`;
  }

  const GROUND = { sea: '#0a2137', pond: '#dfe5dc', peak: '#111c30' };
  function look() {
    if (document.documentElement.dataset.scene !== s.scene) {
      Scene.set(s.scene);
      document.querySelector('meta[name=theme-color]').content = GROUND[s.scene];
    } else Scene.place();
    Scene.still(s.still);
    if (!s.focus) Scene.progress(0);
  }
  function render(focusTop) {
    const a = document.activeElement, id = a?.id, sel = a?.selectionStart, inView = view.contains(a);
    view.innerHTML = { now, thoughts, done }[tab]();
    const back = inView && id && $(id);
    if (back) { back.focus({ preventScroll: true }); if (sel != null) try { back.setSelectionRange(sel, sel); } catch {} }
    else if (inView || focusTop) view.querySelector('h1')?.focus({ preventScroll: true });
    document.querySelectorAll('nav button').forEach(b => b.dataset.to === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    { const n = L.inState(s, 'inbox').length; $('count').textContent = n ? `\u00a0${n}` : ''; }
    // The bars step back: gone while a timer runs, and not there yet on a first visit.
    document.body.dataset.bars = tab === 'now' && s.focus && s.focus.since !== null && L.left(s.focus, Date.now()) > 0 ? 'focus' : tab === 'now' && (dumping || !s.items.length) ? 'first' : '';
    $('capture').hidden = !!$('dump');
    box.placeholder = s.focus ? 'Distracted? Park it here' : 'Add a thought';
    document.title = 'Just This';
    look();
    tick();
  }

  /* Sheets */
  function open(html) { sheet.innerHTML = html; if (!sheet.open) sheet.showModal(); }
  function edit(i) {
    const btn = (st, label) => i.state === st ? '' : `<button type="button" class="line" data-a="${st}" data-id="${esc(i.id)}">${label}</button>`;
    open(`<form method="dialog"><label>Thought<textarea id="e-text" data-f="text" data-id="${esc(i.id)}" rows="2">${esc(i.text)}</textarea></label>
      <label>Smallest first step<input id="e-step" data-f="step" data-id="${esc(i.id)}" value="${esc(i.step)}" autocomplete="off"></label>
      <label>Date, only if it has a real one<input id="e-due" type="date" data-f="due" data-id="${esc(i.id)}" value="${esc(i.due)}"></label>
      <div class="row between"><span>${esc(remindText(i) || 'No reminder')}</span><button type="button" class="line" data-a="remind" data-id="${esc(i.id)}">${i.remind ? 'Change' : 'Remind me'}</button></div>
      <div class="row">${btn('today', 'Today')}${btn('later', 'Later')}${btn('note', 'Just a note')}<button type="button" class="line" data-a="drop" data-id="${esc(i.id)}">Let it go</button></div>
      <button class="main">Close</button></form>`);
  }
  function stuck(i) {
    const w = (k, a, b) => `<button data-a="way" data-k="${k}" data-id="${esc(i.id)}">${a}<small>${b}</small></button>`;
    open(`<div class="stackup"><h1>What’s in the way?</h1><div class="ways">
      ${w('big', 'It’s too big', 'Find a piece that takes two minutes')}
      ${w('unclear', 'I don’t know what to do', 'Work out the first question')}
      ${w('dull', 'It’s boring', 'Do five minutes, then you’re free to stop')}
      ${w('not', 'Not today', 'Put it back in Later')}</div>
      <button class="quiet" data-a="close">Never mind</button></div>`);
  }
  function way(k, i) {
    if (k === 'dull') { sheet.close(); return begin(i.id, 5); }
    if (k === 'not') { sheet.close(); return change(() => { L.move(s, i.id, 'later', Date.now()); if (i.follow) i.remind = 0; }, 'Back in Later'); }
    const big = k === 'big';
    open(`<form id="smaller" data-id="${esc(i.id)}"><h1>${big ? 'What could you do in two minutes?' : 'What do you need to find out?'}</h1>
      <label>${big ? 'It can be silly small' : 'Finding out is the first step'}<input id="small" autocomplete="off" placeholder="${big ? 'Put the letter on the table' : 'Ask Sam which form it is'}"></label>
      <button class="main">Do that for 5 minutes</button></form>`);
    $('small').focus();
  }
  /* Reminders */
  const local = t => { const d = new Date(t); return `${L.ymd(d)}T${d.toTimeString().slice(0, 5)}`; };
  function remind(i) {
    const t = Date.now();
    open(`<form id="remindform" data-id="${esc(i.id)}"><h1>When should I remind you?</h1><p>${esc(i.text)}</p>
      <div class="ways">${L.times(i, t).map(([label, at]) => `<button type="button" class="split" data-a="setremind" data-id="${esc(i.id)}" data-at="${at}">${label}<small>${esc(whenText(at))}</small></button>`).join('')}</div>
      <label>Or pick a time<span class="join"><input id="remindat" type="datetime-local" min="${local(t)}" max="${local(t + 350 * L.DAY)}" value="${i.remind > t ? local(i.remind) : ''}" required><button class="line">Set</button></span></label>
      <label class="check"><input type="checkbox" id="follow" ${(i.remind ? i.follow : s.follow) ? 'checked' : ''}><span>Check on me if I don’t start<small>Again after 10 minutes, then once more at 25</small></span></label>
      <p id="said" role="status"></p>
      <div class="row">${i.remind ? `<button type="button" class="line" data-a="noremind" data-id="${esc(i.id)}">Remove reminder</button>` : ''}<button type="button" class="quiet" data-a="close">Never mind</button></div></form>`);
  }
  const why = {
    install: 'On iPhone and iPad, reminders only work from the Home Screen. In Safari, tap Share, then Add to Home Screen, and open Just This from there.',
    blocked: 'Notifications are blocked for this site. Allow them in your browser or phone settings, then try again.',
    unsupported: 'This browser can’t show notifications. Try Chrome, Edge, Firefox or Safari.',
    setup: 'Reminders haven’t been connected on the server yet.',
    offline: 'You’re offline. Try again when you’re connected.',
    server: 'The reminder service didn’t answer. Try again in a minute.'
  };
  // Runs fn once notifications work; otherwise says why not, and changes nothing.
  async function withNotices(fn) {
    const said = $('said'), busy = on => sheet.querySelectorAll('button,input,select').forEach(b => b.disabled = on);
    try {
      if (!Remind.isOn()) { said.textContent = 'Turning on notifications…'; busy(true); await Remind.enable(); }
      if (said.isConnected) { busy(false); said.textContent = ''; }
      await fn(said);
      return true;
    } catch (e) {
      if (said.isConnected) { busy(false); said.textContent = why[e.why] || why.server; said.scrollIntoView({ block: 'nearest' }); }
      return false;
    }
  }
  const setRemind = (id, at) => {
    if (!(at > Date.now())) { $('said').textContent = 'That time has passed. Pick a later one.'; return; }
    const follow = $('follow') ? $('follow').checked : L.get(s, id)?.follow;
    withNotices(() => {
      if ($('follow')) s.follow = follow;
      sheet.close();
      Remind.clear('i-' + id);
      change(() => { const i = L.get(s, id); if (i) { i.remind = at; i.follow = !!follow; i.touched = Date.now(); } }, follow ? `I’ll check in ${whenText(at)}` : `Reminder set for ${whenText(at)}`);
    });
  };
  // Opened from a notification.
  function nudged(key, how) {
    const i = key === 'work' ? L.inState(s, 'today')[0] : L.get(s, L.idOf(key));
    if (sheet.open) sheet.close();
    if (!i || i.state === 'done') { tab = 'now'; render(); return; }
    if (s.focus?.id === i.id) { tab = 'now'; render(); return; } // already going
    if (key === 'work' && s.focus) { tab = 'now'; render(); return; }
    if (how === 'start') return begin(i.id, 5);
    if (how === 'stuck') return stuck(i);
    const t = Date.now();
    open(`<div class="stackup"><h1>${esc(i.text)}</h1>${i.step ? `<p>First: ${esc(i.step)}</p>` : ''}
      <div class="row"><button class="main" data-a="start" data-m="5" data-id="${esc(i.id)}">Start 5 minutes</button><button class="line" data-a="stuck" data-id="${esc(i.id)}">I’m stuck</button></div>
      <h2>Not now? Pick a new time</h2>
      <div class="ways">${L.times({}, t).map(([label, at]) => `<button class="split" data-a="setremind" data-id="${esc(i.id)}" data-at="${at}">${label}<small>${esc(whenText(at))}</small></button>`).join('')}</div>
      <p id="said" role="status"></p>
      <div class="row"><button class="line" data-a="didit" data-id="${esc(i.id)}">Already done</button><button class="quiet" data-a="noremind" data-id="${esc(i.id)}">Stop reminding me</button></div></div>`);
  }
  function settings() {
    open(`<div class="stackup"><h1>Settings</h1>
      <div class="row between"><span>Scene<small>${Scene.names[s.scene][0]}</small></span><button class="line" data-a="scenes" aria-label="Change scene">Change</button></div>
      <label>What should I call you?<input id="name" value="${esc(s.name)}" maxlength="40" autocomplete="given-name" placeholder="${esc((Auth.user()?.name || 'Your first name').split(' ').slice(0, Auth.user()?.name ? 1 : 3).join(' '))}"></label>
      <label class="check"><input type="checkbox" id="sound" ${s.sound ? 'checked' : ''}>Little sounds</label>
      <div class="row between"><label class="check"><input type="checkbox" id="nudge" ${s.nudge ? 'checked' : ''}>Remind me to look, every day</label>
      <label class="sr" for="nudgeat">Time of the daily reminder</label><input id="nudgeat" type="time" value="${s.nudge || '09:00'}"></div>
      <label class="between">Remind me to work<select id="every">${[[0, 'Off'], [30, 'Every 30 min'], [60, 'Every hour'], [120, 'Every 2 hours']].map(([v, l]) => `<option value="${v}" ${v === s.every ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="row" id="hours" ${s.every ? '' : 'hidden'}><label>From<input id="workfrom" type="time" value="${s.from}"></label><label>Until<input id="workto" type="time" value="${s.to}"></label></div>
      <label class="between"><span>Buzz while a timer runs<small>A soft sound and a glow, to bring you back</small></span><select id="buzz">${[[0, 'Off'], [5, 'Every 5 min'], [10, 'Every 10 min'], [15, 'Every 15 min']].map(([v, l]) => `<option value="${v}" ${v === s.buzz ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${Float.supported() ? `<label class="check"><input type="checkbox" id="auto" ${s.auto ? 'checked' : ''}><span>Open the mini player when I start<small>So it’s there when you switch tabs</small></span></label>` : ''}
      <label class="check"><input type="checkbox" id="blunt" ${s.blunt ? 'checked' : ''}><span>Be blunt with me<small>“Hey! No more procrastinating. Start now.”</small></span></label>
      <label class="check"><input type="checkbox" id="midway" ${s.midway ? 'checked' : ''}><span>Check on me halfway through a timer<small>For timers of 10 minutes or more</small></span></label>
      <div class="row"><button class="line" data-a="testpush">Send a test notification</button></div>
      <p id="said" role="status"></p>
      ${account()}
      <h2>Your list</h2><p>${Auth.has('sync') ? 'Your thoughts stay on your devices and in your own Google Drive.' : 'Your thoughts stay in this browser, on this device.'} Reminders send only a time to the server, never your words.</p>
      <div class="row"><button class="line" data-a="copy">Copy backup</button><span id="copied" role="status"></span></div>
      <label>Restore a backup<textarea id="restore" rows="2" placeholder="Paste it here"></textarea></label>
      <div class="row"><button class="line" data-a="restore">Replace what’s here</button></div>
      <button class="main" data-a="close">Close</button></div>`);
  }

  function scenes() {
    open(`<div class="stackup"><h1>Choose a scene</h1><div class="scenes" role="group" aria-label="Scene">${Object.entries(Scene.names).map(([k, [label, about]]) => `<button data-a="scene" data-k="${k}" aria-pressed="${k === s.scene}"><canvas width="480" height="280" data-k="${k}" aria-hidden="true"></canvas><span>${label}<small>${about}</small></span></button>`).join('')}</div>
      <label class="check"><input type="checkbox" id="still" ${s.still ? 'checked' : ''}><span>Hold the scene still<small>If moving things pull you away</small></span></label>
      <label class="check"><input type="checkbox" id="ambient" ${s.ambient ? 'checked' : ''}><span>Scene sounds<small>Waves, raindrops or a breeze while the timer runs</small></span></label>
      <button class="main" data-a="close">Close</button></div>`);
    sheet.querySelectorAll('canvas').forEach(c => Scene.thumb(c, c.dataset.k));
  }

  /* Timer */
  function begin(id, mins) {
    if (s.sound) Sounds.wake();
    rang = false; tab = 'now'; choosing = dumping = false;
    Remind.clear('i-' + id);
    if (sheet.open) sheet.close();
    change(() => {
      const i = L.get(s, id);
      if (s.focus) L.stop(s, Date.now());
      if (i.state !== 'today') L.bringUp(s, id, Date.now());
      L.start(s, id, mins, Date.now());
      i.left = '';
    });
    play('start');
    // Browsers only allow this straight after a press, so not when a notification started the timer.
    if (s.auto && Float.supported() && !Float.isOpen() && navigator.userActivation?.isActive) openFloat();
    scrollTo(0, 0);
  }
  // Each scene's sound runs with the timer, and while choosing a scene.
  const audible = () => s.ambient && !!((s.focus && s.focus.since !== null && L.left(s.focus, Date.now()) > 0) || (sheet.open && sheet.querySelector('.scenes')));
  const ambient = () => Sounds.ambient(audible() ? s.scene : '');
  const NOISE = { sea: 'waves', pond: 'rain', peak: 'breeze' };
  function tick() {
    ambient();
    paintFloat();
    { const e = $('ahead'), n = e && nextUp(); if (e && !n) e.remove(); else if (n && e.textContent !== cut(n.title) + soonText(n)) e.outerHTML = ahead(); }
    const f = s.focus, t = Date.now();
    if (!f) return;
    const ms = L.left(f, t);
    document.title = ms > 0 ? `${Math.ceil(ms / 6e4)} min · Just This` : 'Time’s up · Just This';
    if (ms <= 0 && !rang) { rang = true; if (s.sound) Sounds.play('timeup'); if (tab === 'now') render(); else toast('Time’s up'); return; }
    if (s.buzz && f.since !== null) buzz(f, t, ms);
    Scene.progress(1 - ms / f.total);
    const e = $('time'), n = String(Math.max(0, Math.ceil(ms / 1000)));
    if (tab === 'now' && e && e.dataset.n !== n) { e.dataset.n = n; e.innerHTML = digits(ms); }
  }
  function arrive() {
    const t = Date.now(), away = t - s.seen;
    const turned = L.rollover(s, t);
    if (turned && s.items.length) welcome = away > 3 * L.DAY ? 'Good to see you. Nothing piled up while you were gone. Pick one.' : 'New day, clean slate. Pick one, up to three.';
    s.seen = t;
    save();
    if (turned) { choosing = false; toast(''); }
    return turned;
  }

  // Adds what was typed on the 'What’s on your mind?' screen and shows it in the list there.
  function jot(text) {
    dumping = true;
    change(() => { dumped.push(...L.add(s, text, Date.now()).map(i => i.id)); s.draft = ''; });
    play('add');
    $('dumpbox')?.focus({ preventScroll: true });
  }

  /* Actions */
  const put = (id, st, msg) => { sheet.close(); change(() => L.move(s, id, st, Date.now()), msg); };
  const endDump = () => { dumping = false; dumped = []; };
  const actions = {
    go: d => { tab = d.to; choosing = timing = false; endDump(); query = ''; skipped = 0; render(true); scrollTo(0, 0); },
    settings, scenes,
    scene: d => { toast(''); s.scene = d.k; save(); look(); ambient(); sheet.querySelectorAll('[data-a=scene]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === d.k)); },
    ambient: () => { s.ambient = !s.ambient; save(); render(); },
    signin: () => Auth.signIn(),
    link: d => Auth.connect(d.k),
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
      const thought = Google.toThought(e);
      Google.hide(e.key);
      change(() => { for (const i of L.add(s, thought.text, Date.now())) i.due = thought.due; });
      toast('Added to your list');
      play('add');
    },
    wave: d => { Google.hide(d.key); render(); },
    dumped: () => {
      if (s.draft.trim()) jot(s.draft);
      const n = dumped.filter(id => L.get(s, id)).length;
      endDump();
      welcome = `${n === 1 ? 'Your thought is' : `All ${n} are`} saved. Pick one thing to do first. The rest can wait.`;
      toast('');
      render(true);
      scrollTo(0, 0);
    },
    close: () => sheet.close(),
    undo: () => { if (undoTo) { s = undoTo; save(); toast(''); render(); } },
    mins: d => { timing = false; change(() => s.mins = +d.m); },
    start: d => begin(d.id, +d.m || s.mins),
    float: async () => {
      if (Float.isOpen()) return Float.close();
      if (s.sound) Sounds.wake();
      if (!await openFloat()) toast('The mini player couldn’t open. Try again.');
    },
    extend: () => begin(s.focus.id, 5),
    more: d => more(L.get(s, d.id)),
    // From the More sheet: close it, then do the thing.
    via: d => { sheet.close(); actions[d.do](d); },
    timing: () => { timing = true; render(); view.querySelector('.mins [aria-pressed=true]')?.focus({ preventScroll: true }); },
    soon: () => { if (L.inState(s, 'today').length < L.MAX_TODAY) actions.choose(); else actions.go({ to: 'thoughts' }); },
    choice: d => { choosing = false; change(() => L.move(s, d.id, 'today', Date.now())); play('pick'); scrollTo(0, 0); view.querySelector('h1')?.focus({ preventScroll: true }); },
    pause: () => change(() => L.pause(s, Date.now())),
    stop: () => {
      const i = L.get(s, s.focus.id);
      change(() => L.stop(s, Date.now()));
      open(`<form id="leftoff" data-id="${esc(i.id)}"><h1>Where did you get to?</h1><label>A note for later you, if you like<input id="left" autocomplete="off" placeholder="Filled in page one, need my tax number"></label><button class="main">OK</button></form>`);
      $('left').focus();
    },
    finish: d => {
      const i = L.get(s, d.id);
      Remind.clear('i-' + i.id);
      change(() => L.move(s, d.id, 'done', Date.now()), `Done: ${cut(i.text)}`);
      play('done');
      scrollTo(0, 0);
    },
    first: d => { change(() => L.first(s, d.id)); scrollTo(0, 0); },
    choose: () => { choosing = true; render(true); scrollTo(0, 0); },
    unchoose: () => { choosing = false; render(true); },
    pick: () => { const i = L.pickForMe(s, Date.now()); choosing = false; change(() => L.move(s, i.id, 'today', Date.now())); play('pick'); scrollTo(0, 0); },
    today: d => {
      if (L.inState(s, 'today').length >= L.MAX_TODAY) return put(d.id, 'later', 'Today has its three. Saved in Later.');
      choosing = false;
      put(d.id, 'today', 'Added to today');
      play('pick');
    },
    later: d => put(d.id, 'later', 'In Later'),
    note: d => put(d.id, 'note', 'Kept as a note'),
    again: d => put(d.id, 'later', 'Back in Later'),
    drop: d => {
      sheet.close();
      change(() => { if (s.focus?.id === d.id) L.stop(s, Date.now()); s.items = s.items.filter(i => i.id !== d.id); }, 'Let go');
    },
    skip: () => { skipped++; render(true); },
    edit: d => edit(L.get(s, d.id)),
    stuck: d => stuck(L.get(s, d.id)),
    way: d => way(d.k, L.get(s, d.id)),
    remind: d => remind(L.get(s, d.id)),
    setremind: d => setRemind(d.id, +d.at),
    noremind: d => { sheet.close(); change(() => L.get(s, d.id).remind = 0, 'Reminder removed'); },
    didit: d => { sheet.close(); actions.finish(d); },
    testpush: () => withNotices(async said => {
      said.textContent = 'Getting ready…';
      const r = await Remind.test(t => said.textContent = t);
      sync(); // the sign-up is new, so reminders already set need to move to it
      const yes = b => b ? 'yes' : 'no';
      said.textContent = (!r.shown ? 'This browser refused to show a notification.'
        : r.direct && r.scheduled ? 'All three tests reached this device. If you didn’t see them pop up, the device is hiding them. Turn off Do Not Disturb or Focus, and allow notifications for your browser in the system settings.'
        : r.direct ? 'The server can reach this device, but the scheduled test didn’t arrive.'
        : r.sent ? 'The server sent it, but it never reached this browser. A VPN, a school or work network, or a browser setting may be blocking it.'
        : 'The notification service turned the test away.')
        + ` (Shown ${yes(r.shown)}, direct ${yes(r.direct)}, code ${r.code}, queued ${yes(r.queued)}, scheduled ${yes(r.scheduled)})`;
    }),
    copy: async () => {
      const text = JSON.stringify(s);
      try { await navigator.clipboard.writeText(text); $('copied').textContent = 'Copied. Paste it somewhere safe.'; }
      catch { $('restore').value = text; $('restore').select(); $('copied').textContent = 'Couldn’t copy. It’s in the box below, copy it from there.'; }
    },
    restore: () => {
      let next = null;
      try { next = L.clean(JSON.parse($('restore').value), Date.now()); } catch {}
      if (!next) { $('copied').textContent = 'That doesn’t look like a backup. Nothing changed.'; return; }
      sheet.close();
      change(() => s = next, 'Backup restored');
    }
  };
  const tap = e => {
    const b = e.target.closest('[data-a]');
    // Another device may have removed it while this screen was waiting to be redrawn.
    if (b?.dataset.id && !L.get(s, b.dataset.id)) { if (sheet.open) sheet.close(); else render(); }
    else if (b) actions[b.dataset.a](b.dataset);
    else if (e.target === sheet) sheet.close();
  };
  // Sound needs a tap first, including after a reload in the middle of a timer.
  document.addEventListener('pointerup', () => { if (s.ambient) { Sounds.wake(); setTimeout(ambient, 150); } });
  document.addEventListener('click', tap);
  document.addEventListener('input', e => {
    const el = e.target, d = el.dataset, i = d.id && L.get(s, d.id);
    if (el.id === 'name') s.name = el.value;
    else if (el.id === 'ambient') { s.ambient = el.checked; ambient(); }
    else if (el.id === 'still') { s.still = el.checked; Scene.still(s.still); }
    else if (d.f && i) { if (d.f !== 'text' || el.value.trim()) i[d.f] = el.value; i.touched = Date.now(); }
    else if (el.id === 'dumpbox') s.draft = el.value;
    else if (el.id === 'sound') { s.sound = el.checked; play('done'); }
    else if (el.id === 'blunt') s.blunt = el.checked;
    else if (el.id === 'auto') s.auto = el.checked;
    else if (el.id === 'buzz') { s.buzz = +el.value; buzzed = { id: '', n: 0, at: 0 }; if (s.buzz) { play('pick'); navigator.vibrate?.([120, 80, 120]); } }
    else if (el.id === 'workfrom' || el.id === 'workto') { if (el.value) s[el.id.slice(4)] = el.value; }
    else if (el.id === 'every') {
      const every = +el.value, set = () => { s.every = every; $('hours').hidden = !every; };
      if (every && !Remind.isOn()) return void withNotices(said => { set(); save(); said.textContent = 'Work reminders on.'; }).then(ok => { if (!ok && $('every')) $('every').value = s.every; });
      set();
    }
    else if (el.id === 'midway') {
      s.midway = el.checked;
      if (s.midway && !Remind.isOn()) return void withNotices(said => { save(); said.textContent = 'I’ll check on you halfway.'; }).then(ok => { if (!ok) { s.midway = false; if ($('midway')) $('midway').checked = false; } });
    }
    else if (el.id === 'nudge' || el.id === 'nudgeat') {
      const time = $('nudgeat').value;
      if (!$('nudge').checked || !time) s.nudge = '';
      else if (Remind.isOn()) s.nudge = time;
      else return void withNotices(said => { s.nudge = time; save(); said.textContent = 'Daily reminder on.'; }).then(ok => { if (!ok && $('nudge')) $('nudge').checked = false; });
    }
    else if (el.id === 'find') { query = el.value.trim(); return render(); }
    else return;
    toast('');
    save();
  });
  document.addEventListener('submit', e => {
    const f = e.target;
    if (f.method === 'dialog') return;
    e.preventDefault();
    if (f.id === 'capture') {
      if (!box.value.trim()) return;
      const text = box.value;
      box.value = '';
      change(() => L.add(s, text, Date.now()), s.focus ? 'Parked. Back to it.' : 'Saved to your list');
      play('add');
    } else if (f.id === 'dump') {
      const text = $('dumpbox').value;
      if (text.trim()) jot(text); else $('dumpbox').focus();
    } else if (f.id === 'remindform') {
      setRemind(f.dataset.id, new Date($('remindat').value).getTime());
    } else if (f.id === 'smaller') {
      const step = $('small').value.trim(), id = f.dataset.id;
      sheet.close();
      if (step) L.get(s, id).step = step;
      begin(id, 5);
    } else if (f.id === 'leftoff') {
      const text = $('left').value.trim(), id = f.dataset.id;
      sheet.close();
      if (text) change(() => L.get(s, id).left = text);
    }
  });
  // A pasted list becomes separate thoughts, even in the one-line box.
  document.addEventListener('paste', e => {
    if (e.target !== box && e.target.id !== 'dumpbox') return;
    const text = e.clipboardData.getData('text');
    if (!text.trim().includes('\n')) return;
    e.preventDefault();
    if (e.target !== box) return jot(text);
    play('add');
    const made = L.add(clone(s), text, Date.now()).length;
    change(() => L.add(s, text, Date.now()), `Added ${made} thoughts`);
  });
  sheet.addEventListener('close', () => { if (!sheet.open) { sheet.innerHTML = ''; render(); } }); // it may have been reopened already
  addEventListener('storage', e => { if (e.key === KEY && !sheet.open) { s = load() || s; toast(''); render(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !sheet.open) { if (arrive()) render(); else tick(); share(); refreshGoogle(); } });
  // Don't lose a change made just before the phone is locked.
  document.addEventListener('visibilitychange', () => { if (document.hidden && syncTimer) sync(); });
  addEventListener('online', sync);
  setInterval(tick, 1000);
  sheet.addEventListener('close', () => ambient());

  s = load() || L.empty(Date.now());
  // Drafts from the old many-line box become separate thoughts.
  if (s.draft.includes('\n')) { L.add(s, s.draft, Date.now()); s.draft = ''; }
  arrive();
  rang = !!s.focus && L.left(s.focus, Date.now()) <= 0;
  render();
  const back = { ok: 'Connected to Google', partly: 'Signed in, but a box was left unticked, so not everything is connected.', cancelled: 'Google sign-in was cancelled.', blocked: 'Your school or workplace blocks this app. An admin can allow it.', setup: 'Google sign-in hasn’t been connected on the server yet.', error: 'Google sign-in didn’t work. Try again.' }[Auth.result];
  if (back) toast(back);
  Auth.onChange(() => { if (!sheet.open && !typing()) render(); });
  Auth.start().then(() => { share(); refreshGoogle(); });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker?.addEventListener('message', e => { if (typeof e.data?.nudged === 'string') nudged(e.data.nudged, e.data.act); });
  const asked = new URLSearchParams(location.search), from = asked.get('r');
  if (from) { history.replaceState(null, '', location.pathname); nudged(from, asked.get('act')); }
}
