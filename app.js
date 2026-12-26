{
  const L = Logic, KEY = 'just-this', $ = id => document.getElementById(id);
  const view = $('view'), sheet = $('sheet'), toastBox = $('toast'), box = $('thought');
  const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const clone = o => JSON.parse(JSON.stringify(o));

  let s, tab = 'now', choosing = false, skipped = 0, query = '', welcome = '', undoTo = null, toastTimer, syncTimer, rang = false, dumping = false, dumped = [], idle = { id: '', since: 0, told: false };
  const play = name => { if (s.sound) { Sounds.wake(); Sounds.play(name); } };

  function load() {
    try { return L.clean(JSON.parse(localStorage.getItem(KEY)), Date.now()); } catch { return null; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(s)); }
    catch { toast('This browser isn’t letting me save. Copy a backup from Settings.'); }
    clearTimeout(syncTimer);
    syncTimer = setTimeout(sync, 400);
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

  // A one-hour dial. The red is time you have; five minutes looks as small as it is.
  function dial(min) {
    const at = (m, r) => { const a = m / 30 * Math.PI; return [50 + r * Math.sin(a), 50 - r * Math.cos(a)].map(v => v.toFixed(2)); };
    const ticks = Array.from({ length: 60 }, (_, m) => {
      const big = m % 5 === 0, [a, b] = at(m, big ? 35.5 : 37), [c, d] = at(m, 39.5);
      return `<path d="M${a} ${b}L${c} ${d}" stroke="var(--tick)" stroke-width="${big ? 1.1 : .5}"/>`;
    }).join('');
    const nums = [0, 15, 30, 45].map(m => { const [x, y] = at(m, 30); return `<text x="${x}" y="${y}">${m}</text>`; }).join('');
    return `<svg class="dial" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="52.5" r="47" fill="var(--tick)" opacity=".16"/>
      <circle cx="50" cy="50" r="47" fill="var(--red)"/><circle cx="50" cy="50" r="42" fill="var(--face)"/>${ticks}${nums}
      <circle class="wedge" id="wedge" cx="50" cy="50" r="12.75" fill="none" stroke="var(--red)" stroke-width="25.5" pathLength="60" stroke-dasharray="${min} 60" transform="rotate(-90 50 50)"/>
      <circle cx="50" cy="51" r="6.5" fill="var(--tick)" opacity=".25"/><circle cx="50" cy="50" r="6.5" fill="var(--face)"/><circle cx="50" cy="50" r="2" fill="var(--tick)"/></svg>`;
  }

  // The small window that stays on top of other apps.
  const floatBtn = () => Float.supported() ? `<button class="quiet" data-a="float">${Float.isOpen() ? 'Close small window' : 'Keep in view'}</button>` : '';
  const LATE = 10 * 6e4;
  function paintFloat() {
    if (!Float.isOpen()) return;
    const t = Date.now(), f = s.focus, i = f ? L.get(s, f.id) : L.inState(s, 'today')[0];
    const btn = (a, label, cls = 'line', m = '') => `<button class="${cls}" data-a="${a}" data-id="${esc(i?.id || '')}" data-m="${m}">${label}</button>`;
    const show = (title, line, btns, min) => Float.paint(`${dial(0)}<div><h1>${esc(title)}</h1>${line ? `<p>${esc(line)}</p>` : ''}<div class="row">${btns}</div></div>`, min);
    if (f) {
      idle = { id: '', since: 0, told: false };
      const over = L.left(f, t) <= 0;
      return show(i.text, timeText(t), btn('finish', 'Done', 'main') + (over ? btn('more', '5 more minutes') : btn('pause', f.since === null ? 'Carry on' : 'Pause')), L.left(f, t) / 6e4);
    }
    if (!i) return L.suggest(s, t).length ? show('What’s next?', '', btn('pick', 'Pick for me', 'main'), 0) : show('Nothing to do', 'Add a thought in the app.', '', 0);
    if (idle.id !== i.id) idle = { id: i.id, since: t, told: false };
    const late = t - idle.since >= LATE || (i.remind > 0 && i.remind <= t);
    if (late && !idle.told) { idle.told = true; if (s.sound) Sounds.play('pick'); }
    const mins = late ? 5 : s.mins;
    show(i.text, late ? L.checkIn(i, 1, s.blunt) : i.step ? `First: ${i.step}` : '', btn('start', `Start ${mins} minutes`, 'main', mins) + btn('finish', 'Done'), mins);
  }

  /* Now */
  function now() {
    const t = Date.now(), today = L.inState(s, 'today'), open = L.suggest(s, t);
    if (s.focus) return running(today, t);
    if (!today.length || choosing) return choose(today, open);
    const i = today[0], rest = today.slice(1);
    const soon = open.filter(x => L.pressing(x, t));
    const doneToday = L.inState(s, 'done').filter(x => L.dayOf(x.doneAt) === s.day).length;
    return `<section class="band one">${dial(s.mins)}<div>
      <h1 tabindex="-1">${esc(i.text)}</h1>
      ${hint({ ...i, step: '' }) ? `<p>${esc(hint({ ...i, step: '' }))}</p>` : ''}
      <label>What’s the smallest first step?<input id="step" data-id="${esc(i.id)}" value="${esc(i.step)}" placeholder="Open the laptop. Find the form." autocomplete="off"></label>
      <div class="mins" role="group" aria-label="Minutes">${[5, 10, 15, 25, 45].map(m => `<button data-a="mins" data-m="${m}" aria-pressed="${m === s.mins}" aria-label="${m} minutes">${m}</button>`).join('')}</div>
      <div class="row">${act('start', i, `Start ${s.mins} minutes`, 'main')}${act('finish', i, 'Done', 'line')}</div>
      <div class="row tight">${act('stuck', i, 'I’m stuck', 'quiet')}${act('remind', i, i.remind ? 'Change reminder' : 'Remind me', 'quiet')}${floatBtn()}</div>
      </div></section>
      ${section('After this', '', rest, x => act('first', x, 'Do first'))}
      ${section('Coming up', 'These have a date or a reminder and aren’t in today yet.', soon, x => act('today', x, 'Today'))}
      <section class="list row">${today.length < L.MAX_TODAY && open.length ? '<button class="line" data-a="choose">Pick another for today</button>' : ''}
      ${doneToday ? `<p>${doneToday} done today</p>` : ''}</section>`;
  }
  function choose(today, open) {
    if (dumping || !open.length) {
      const here = dumped.map(id => L.get(s, id)).filter(Boolean).reverse();
      return `<section class="band"><div class="dump"><h1 tabindex="-1">${here.length ? 'What else?' : s.items.length ? 'Nothing left to pick. What’s on your mind?' : 'What’s on your mind?'}</h1>
        <p>Type one thing, then press Add. Tasks, worries, ideas, anything.</p>
        <form id="dump"><label class="sr" for="dumpbox">One thought</label><input id="dumpbox" value="${esc(s.draft)}" placeholder="${here.length ? 'And another…' : 'Math homework'}" autocomplete="off" enterkeyhint="done"><button class="line">Add</button></form>
        ${here.length ? `<div class="list"><h2>${here.length} out of your head</h2><ul>${here.map(i => `<li><span class="item">${esc(i.text)}</span>${act('drop', i, 'Remove', 'quiet')}</li>`).join('')}</ul></div>
        <button class="main" data-a="dumped">That’s everything</button>` : ''}</div></section>`;
    }
    const free = L.MAX_TODAY - today.length;
    return `<section class="band"><h1 tabindex="-1">${today.length ? 'Pick another?' : 'What would help today?'}</h1>
      <p>${welcome || (today.length ? `Room for ${free} more. One is fine too.` : 'Pick one. You can have up to three.')}</p>
      <div class="list"><ul>${open.slice(0, 5).map(i => li(i, act('today', i, 'Today'))).join('')}</ul></div>
      <div class="row" style="margin-top:14px"><button class="main" data-a="pick">Pick for me</button>
      ${today.length ? '<button class="quiet" data-a="unchoose">That’s enough</button>' : ''}
      ${open.length > 5 ? `<button class="quiet" data-a="go" data-to="thoughts">See all ${open.length}</button>` : ''}</div></section>`;
  }
  function running(today, t) {
    const f = s.focus, i = L.get(s, f.id), over = L.left(f, t) <= 0;
    return `<section class="band one">${dial(L.left(f, t) / 6e4)}<div>
      <h1 tabindex="-1">${esc(i.text)}</h1>
      ${i.step ? `<p>First: ${esc(i.step)}</p>` : ''}
      <div class="time" id="time">${timeText(t)}</div>
      ${over ? `<p>Stopping here counts. So does carrying on.</p>
        <div class="row">${act('finish', i, 'It’s done', 'main')}<button class="line" data-a="more">5 more minutes</button><button class="quiet" data-a="stop">Stop here</button></div>`
      : `<div class="row">${act('finish', i, 'Done', 'main')}<button class="line" data-a="pause">${f.since === null ? 'Carry on' : 'Pause'}</button><button class="quiet" data-a="stop">Stop</button>${act('stuck', i, 'I’m stuck', 'quiet')}</div>`}
      ${floatBtn() ? `<div class="row tight">${floatBtn()}</div>` : ''}
      </div></section>`;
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
    const top = card ? `<section class="band sort"><p>${inbox.length} to sort. It’s fine to leave them.</p><h1 tabindex="-1">${esc(card.text)}</h1>
      <div class="row">${act('today', card, 'Do today', 'main')}${act('later', card, 'Do later')}${act('note', card, 'Just a note')}${act('drop', card, 'Let it go')}</div>
      ${inbox.length > 1 ? '<div><button class="quiet" data-a="skip">Skip</button></div>' : ''}</section>`
      : `<section class="band"><h1 tabindex="-1">${later.length || notes.length ? 'All sorted' : 'Nothing here yet'}</h1><p>${later.length || notes.length ? 'New thoughts land here when you add them.' : 'Type anything in the box below. It’ll wait here for you.'}</p></section>`;
    return top + (s.items.length > 6 ? `<section class="list"><label for="find">Find something<input id="find" type="search" value="${esc(query)}" autocomplete="off"></label></section>` : '')
      + `<div id="found">${query ? found() : lists()}</div>`;
    function lists() {
      return section('Not sorted', '', inbox.filter(i => i !== card)) + section('Later', '', awake, i => act('today', i, 'Today'))
        + section('Notes', 'Nothing to do about these.', notes)
        + (rest.length ? `<section class="list"><details><summary>Untouched for a month (${rest.length})</summary><ul>${rest.map(i => li(i, act('drop', i, 'Let go'))).join('')}</ul></details></section>` : '');
    }
  }
  const where = { inbox: 'Not sorted', today: 'Today', later: 'Later', note: 'Note', done: 'Done' };
  function found() {
    const q = query.toLowerCase(), hits = s.items.filter(i => (i.text + ' ' + i.step + ' ' + i.left).toLowerCase().includes(q)).reverse();
    return hits.length ? section('Found', '', hits.slice(0, 50), i => `<small>${where[i.state]}</small>`) : '<section class="list"><p>No match for that.</p></section>';
  }

  /* Done */
  function done() {
    const all = L.inState(s, 'done').sort((a, b) => b.doneAt - a.doneAt), t = Date.now();
    const week = all.filter(i => t - i.doneAt < 7 * L.DAY), older = all.length - week.length;
    const days = Map.groupBy ? Map.groupBy(week, i => L.dayOf(i.doneAt)) : week.reduce((m, i) => { const k = L.dayOf(i.doneAt); m.set(k, [...(m.get(k) || []), i]); return m; }, new Map());
    const name = i => L.dayOf(i.doneAt) === L.dayOf(t) ? 'Today' : new Date(i.doneAt - 4 * 36e5).toLocaleDateString([], { weekday: 'long' });
    return `<section class="band"><h1 tabindex="-1">${week.length ? `You finished ${week.length} ${week.length === 1 ? 'thing' : 'things'} in the last seven days` : 'Finished things collect here'}</h1>
      ${week.length ? `<div class="dots" aria-hidden="true">${'<i></i>'.repeat(Math.min(week.length, 60))}</div>` : '<p>For the days it feels like you got nothing done.</p>'}</section>
      ${[...days.values()].map(d => section(name(d[0]), '', d.map(i => ({ ...i, due: '', remind: 0, left: '', step: '' })), i => `<small>${spentText(i.spent)}</small>${act('again', i, 'Not done')}`)).join('')}
      ${older ? `<section class="list"><p>And ${older} before that.</p></section>` : ''}`;
  }

  function render(focusTop) {
    const a = document.activeElement, id = a?.id, sel = a?.selectionStart, inView = view.contains(a);
    view.innerHTML = { now, thoughts, done }[tab]();
    const back = inView && id && $(id);
    if (back) { back.focus({ preventScroll: true }); if (sel != null) try { back.setSelectionRange(sel, sel); } catch {} }
    else if (inView || focusTop) view.querySelector('h1')?.focus({ preventScroll: true });
    document.querySelectorAll('nav button').forEach(b => b.dataset.to === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    $('count').textContent = L.inState(s, 'inbox').length || '';
    $('capture').hidden = !!$('dump');
    box.placeholder = s.focus ? 'Distracted? Park it here' : 'Got a thought? Put it here';
    document.title = 'Just This';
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
    const said = $('said'), busy = on => sheet.querySelectorAll('button,input').forEach(b => b.disabled = on);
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
    const i = L.get(s, L.idOf(key));
    if (sheet.open) sheet.close();
    if (!i || i.state === 'done') { tab = 'now'; render(); return; }
    if (s.focus?.id === i.id) { tab = 'now'; render(); return; } // already going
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
      <label class="check"><input type="checkbox" id="sound" ${s.sound ? 'checked' : ''}>Little sounds</label>
      <div class="row between"><label class="check"><input type="checkbox" id="nudge" ${s.nudge ? 'checked' : ''}>Remind me to look, every day</label>
      <label class="sr" for="nudgeat">Time of the daily reminder</label><input id="nudgeat" type="time" value="${s.nudge || '09:00'}"></div>
      <label class="check"><input type="checkbox" id="blunt" ${s.blunt ? 'checked' : ''}><span>Be blunt with me<small>“Hey! No more procrastinating. Start now.”</small></span></label>
      <label class="check"><input type="checkbox" id="midway" ${s.midway ? 'checked' : ''}><span>Check on me halfway through a timer<small>For timers of 10 minutes or more</small></span></label>
      <div class="row"><button class="line" data-a="testpush">Send a test notification</button></div>
      <p id="said" role="status"></p>
      <p>Your thoughts stay in this browser, on this device. Reminders send only a time to the server, never your words.</p>
      <div class="row"><button class="line" data-a="copy">Copy backup</button><span id="copied" role="status"></span></div>
      <label>Restore a backup<textarea id="restore" rows="2" placeholder="Paste it here"></textarea></label>
      <div class="row"><button class="line" data-a="restore">Replace what’s here</button></div>
      <button class="main" data-a="close">Close</button></div>`);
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
    scrollTo(0, 0);
  }
  function tick() {
    paintFloat();
    const f = s.focus, t = Date.now();
    if (!f) return;
    const ms = L.left(f, t);
    document.title = ms > 0 ? `${Math.ceil(ms / 6e4)} min · Just This` : 'Time’s up · Just This';
    if (ms <= 0 && !rang) { rang = true; if (s.sound) Sounds.play('timeup'); if (tab === 'now') render(); else toast('Time’s up'); return; }
    const w = $('wedge'), e = $('time');
    if (tab === 'now' && w && e) {
      w.setAttribute('stroke-dasharray', `${Math.max(0, ms / 6e4)} 60`);
      const words = timeText(t);
      if (e.textContent !== words) e.textContent = words;
    }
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
    go: d => { tab = d.to; choosing = false; endDump(); query = ''; skipped = 0; render(true); scrollTo(0, 0); },
    settings,
    dumped: () => {
      if (s.draft.trim()) jot(s.draft);
      const n = dumped.filter(id => L.get(s, id)).length;
      endDump();
      welcome = `${n === 1 ? 'Your thought is' : `All ${n} are`} saved in Thoughts. Pick one to do first. The rest can wait.`;
      toast('');
      render(true);
      scrollTo(0, 0);
    },
    close: () => sheet.close(),
    undo: () => { if (undoTo) { s = undoTo; save(); toast(''); render(); } },
    mins: d => change(() => s.mins = +d.m),
    start: d => begin(d.id, +d.m || s.mins),
    float: async () => {
      if (Float.isOpen()) return Float.close();
      if (s.sound) Sounds.wake();
      idle = { id: '', since: 0, told: false };
      try { await Float.open({ tap, tick, closed: () => render() }); render(); }
      catch { toast('The small window couldn’t open. Try again.'); }
    },
    more: () => begin(s.focus.id, 5),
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
    if (b) actions[b.dataset.a](b.dataset);
    else if (e.target === sheet) sheet.close();
  };
  document.addEventListener('click', tap);
  document.addEventListener('input', e => {
    const el = e.target, d = el.dataset, i = d.id && L.get(s, d.id);
    if (el.id === 'step') i.step = el.value;
    else if (d.f && i) { if (d.f !== 'text' || el.value.trim()) i[d.f] = el.value; i.touched = Date.now(); }
    else if (el.id === 'dumpbox') s.draft = el.value;
    else if (el.id === 'sound') { s.sound = el.checked; play('done'); }
    else if (el.id === 'blunt') s.blunt = el.checked;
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
      change(() => L.add(s, text, Date.now()), s.focus ? 'Parked. Back to it.' : 'Saved in Thoughts');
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
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !sheet.open) { if (arrive()) render(); else tick(); } });
  // Don't lose a change made just before the phone is locked.
  document.addEventListener('visibilitychange', () => { if (document.hidden && syncTimer) sync(); });
  addEventListener('online', sync);
  setInterval(tick, 1000);

  s = load() || L.empty(Date.now());
  // Drafts from the old many-line box become separate thoughts.
  if (s.draft.includes('\n')) { L.add(s, s.draft, Date.now()); s.draft = ''; }
  arrive();
  rang = !!s.focus && L.left(s.focus, Date.now()) <= 0;
  render();
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker?.addEventListener('message', e => { if (typeof e.data?.nudged === 'string') nudged(e.data.nudged, e.data.act); });
  const asked = new URLSearchParams(location.search), from = asked.get('r');
  if (from) { history.replaceState(null, '', location.pathname); nudged(from, asked.get('act')); }
}
