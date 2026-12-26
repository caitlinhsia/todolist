// "Tidy up": a gentle way through what's left over, one thing at a time, so an old list never becomes a pile.
// Each choice is saved as it's made. Taking one back puts back that one thing and touches nothing else, so a running timer is safe.
(root => {
  const node = typeof module !== 'undefined' && module.exports, L = node ? require('./logic.js') : root.Logic, W = node ? require('./when.js') : root.When;
  const FROM = 3, OLD = 14 * L.DAY, MOST = 10;
  // From an earlier day, or without a date and left alone for two weeks. Something with a reminder still to come already has its moment.
  const left = (s, i, now) => ['inbox', 'today', 'later'].includes(i.state) && s.focus?.id !== i.id && !(i.remind > now) && (i.due ? i.due < L.dayOf(now) : now - i.touched >= OLD);
  // The latest first: those are the easiest to remember.
  const leftovers = (s, now) => s.items.filter(i => left(s, i, now)).sort((a, b) => !a.due - !b.due || b.due.localeCompare(a.due) || b.touched - a.touched);
  const offer = (s, now) => leftovers(s, now).length >= FROM;

  // To another day, or to no day (''). Its reminder goes with it, or goes away.
  function reday(i, day, now) {
    const { repeat, due: from, base = i.due } = i, had = i.remind || i.again || 0, timed = had === L.moment(i);
    // A time already gone today would only be late again. A repeat keeps its time for the days to come.
    const at = !repeat && day && i.at && L.moment({ due: day, at: i.at }) <= now ? '' : i.at;
    L.plan(i, { due: day, at }, now); // moves a reminder set for its own time
    if (repeat && day) { i.repeat = repeat; if (base !== day) i.base = base; } // only this one moves
    if (had && !timed) {
      i.remind = 0; delete i.again;
      if (repeat) i.again = had; // comes back with the next one
      else if (day && from) { const d = new Date(had); d.setDate(d.getDate() + Math.round((W.date(day) - W.date(from)) / L.DAY)); if (d.getTime() > now) i.remind = d.getTime(); }
    }
    if (i.state === 'today' && day !== L.addDays(now, 0)) i.state = 'later';
    delete i.mins;
    Object.assign(i, { carried: false, touched: now });
  }
  // what: 'today', a day, 'whenever', 'skip' or 'go'. Returns what undo() needs, or null if it can't be done.
  function decide(s, id, what, now) {
    const i = L.get(s, id);
    if (!i || (what === 'skip') > !!i.repeat || (what === 'whenever' && i.repeat)) return null;
    const was = { item: structuredClone(i), at: s.items.indexOf(i), kids: s.items.filter(x => x.parent === id).map(x => x.id),
      // Connections from other things, which go when it does.
      links: s.items.flatMap(x => (x.links || []).some(l => l.to === id) ? [[x.id, structuredClone(x.links)]] : []) };
    if (what === 'go') L.remove(s, id);
    else if (what === 'skip') L.skip(s, id, now);
    else reday(i, what === 'today' ? L.addDays(now, 0) : what === 'whenever' ? '' : what, now);
    return was;
  }
  function undo(s, was) {
    const k = s.items.findIndex(i => i.id === was.item.id);
    s.items.splice(k < 0 ? was.at : k, k < 0 ? 0 : 1, structuredClone(was.item));
    for (const i of s.items) if (was.kids.includes(i.id)) i.parent = was.item.id;
    for (const [id, links] of was.links) { const i = L.get(s, id); if (i) i.links = structuredClone(links); }
    if (s.gone) { s.gone = s.gone.filter(id => id !== was.item.id); if (!s.gone.length) delete s.gone; }
  }
  // Tomorrow, the weekend and next week, soonest first, without saying the same day twice.
  function days(now) {
    const d = new Date(now).getDay(), all = [['Tomorrow', 1], [d % 6 ? 'The weekend' : 'Next weekend', (6 - d + 7) % 7 || 7], ['Next week', (8 - d) % 7 || 7]];
    return all.filter((x, k) => all.findIndex(y => y[1] === x[1]) === k).sort((a, b) => a[1] - b[1]).map(([name, n]) => [name, L.addDays(now, n)]);
  }
  const pure = { leftovers, offer, decide, undo, days };
  if (node) { module.exports = pure; return; }

  /* The sheet. A is what app.js lends. */
  const sheet = document.getElementById('sheet'), $ = id => document.getElementById(id);
  let A, ids = [], done = [], more = false, tapped = 0;
  const line = () => offer(A.s(), Date.now()) ? '<button class="quiet" id="tidy" data-a="tidy" aria-haspopup="dialog">Tidy up</button>' : '';
  const back = () => done.length ? '<button type="button" class="quiet" data-a="tidy-back">Back a step</button>' : '';
  const long = day => W.date(day).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' });
  const show = html => { A.open(`<div class="stackup" id="tidying">${html}</div>`); sheet.scrollTop = 0; sheet.querySelector('h1').focus(); };
  function draw() {
    const s = A.s(), now = Date.now();
    // Another tab may have dealt with some of them.
    ids = ids.filter((id, k) => k < done.length || (L.get(s, id) && left(s, L.get(s, id), now)));
    const i = L.get(s, ids[done.length]);
    if (done.length >= ids.length) return show(`<h1 tabindex="-1">All sorted</h1><p>${more ? 'That’s plenty for now. The rest can wait.' : 'You looked at every one. That was the hard part.'}</p>
      <div class="row between"><button type="button" class="main" data-a="close">Back to my list</button>${back()}</div>`);
    const b = (k, label, sub) => `<button type="button" data-a="tidy-pick" data-k="${k}">${label}${sub ? `<small>${A.esc(sub)}</small>` : ''}</button>`;
    let next = '';
    if (i.repeat) { const x = structuredClone(i); L.skip({ items: [x] }, x.id, now); next = long(x.due); }
    const about = A.about(i) || `Added ${new Date(i.made).toLocaleDateString([], { day: 'numeric', month: 'short' })}`;
    show(`<p>${done.length + 1} of ${ids.length}</p><div><h1 class="tidy-what" tabindex="-1">${A.esc(i.text)}</h1><p>${A.esc(about)}</p></div>
      <div class="ways">${b('today', 'Today')}<button type="button" data-a="tidy-days">Another day</button>${i.repeat ? b('skip', 'Skip this one', `Next: ${next}`) + b('go', 'Stop repeating it', 'Deletes it, and every one to come') : b('whenever', 'Keep for whenever', 'No date, no rush') + b('go', 'Let it go', 'Deletes it')}</div>
      <div class="row between"><button type="button" class="quiet" data-a="close">Stop for now</button>${back()}</div>`);
  }
  function pickDay() {
    const now = Date.now(), i = L.get(A.s(), ids[done.length]);
    if (!i) return draw();
    show(`<div><h1 class="tidy-what" tabindex="-1">Which day?</h1><p>${A.esc(i.text)}</p></div>
      <div class="ways">${days(now).map(([name, day]) => `<button type="button" data-a="tidy-pick" data-k="${day}">${name}<small>${A.esc(long(day))}</small></button>`).join('')}</div>
      <form id="tidyday"><label>Or pick a date<span class="join"><input type="date" id="tidydate" min="${L.addDays(now, 0)}" required><button class="line">Set</button></span></label></form>
      <div class="row"><button type="button" class="quiet" data-a="tidy-same">Back</button></div>`);
  }
  // A double tap is one tap: the second would land on the next thing, perhaps on Let it go.
  function pick(what) {
    const now = Date.now(), id = ids[done.length], i = id && L.get(A.s(), id);
    if (now - tapped < 400) return;
    tapped = now;
    if (!i || !left(A.s(), i, now)) return draw();
    let was;
    A.change(s => { was = decide(s, id, what, now); });
    if (was) { done.push(was); A.clear(id); A.play(what === 'go' ? 'pick' : 'add'); }
    draw();
  }
  document.addEventListener('submit', e => {
    if (e.target.id !== 'tidyday') return;
    e.preventDefault();
    const day = $('tidydate').value;
    if (W.valid(day) && day >= L.addDays(Date.now(), 0)) pick(day); else $('tidydate').focus();
  });
  // Closed at any point: what was decided stays, and Undo takes back the whole round.
  sheet.addEventListener('close', () => {
    if (sheet.open || !$('tidying') || !done.length) return;
    const before = structuredClone(A.s()), n = done.length;
    for (const was of done.reverse()) undo(before, was);
    done = [];
    A.toast(`Tidied ${n} ${n === 1 ? 'thing' : 'things'}`, before);
  });
  const actions = {
    tidy: () => { const all = leftovers(A.s(), Date.now()); done = []; more = all.length > MOST; ids = all.slice(0, MOST).map(i => i.id); draw(); },
    'tidy-pick': d => pick(d.k), 'tidy-days': () => { if (Date.now() - tapped >= 400) pickDay(); }, 'tidy-same': draw,
    'tidy-back': () => { const was = done.pop(); if (was) A.change(s => undo(s, was)); tapped = Date.now(); draw(); }
  };
  root.Tidy = { ...pure, actions, line, use: tools => { A = tools; } };
})(globalThis);
