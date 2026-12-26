// Notes: pages to keep, in a few layouts. Mind maps are listed here too, but they live among the to-dos (map.js).
// Kept as s.pages = [{ id, kind, text, made, touched, a?, sum?, rows?, cols? }]. text is the title, rows are [{ q?, a?, b?, c? }].
(root => {
  const str = x => typeof x === 'string' ? x : '', num = (x, d) => Number.isFinite(x) ? x : d;
  const cap = (x, n) => str(x).slice(0, n).replace(/[\ud800-\udbff]$/, '');
  const CELLS = ['q', 'a', 'b', 'c'], TITLE = 120, LONG = 40000, CELL = 4000, ROWS = 400;
  // What each layout is good for, not who it's for.
  const KINDS = {
    page: ['Blank page', 'Just write. The quickest.'],
    map: ['Mind map', 'For ideas that branch off each other.'],
    cornell: ['Questions and notes', 'For a class or a chapter. Cover your notes to test yourself.'],
    cards: ['Flashcards', 'For words, dates and facts to remember.'],
    compare: ['Compare', 'Two or three things side by side.'],
    steps: ['Steps', 'What happens first, next and last.'],
    explain: ['Explain it simply', 'Say it like you’re telling a friend, and find where you get stuck.']
  };
  const rowed = k => ['cornell', 'cards', 'compare', 'steps'].includes(k);
  const words = p => [p.text, p.a, p.sum, ...(p.cols || []), ...(p.rows || []).flatMap(r => CELLS.map(c => r[c]))].filter(x => x && x.trim());
  const blank = p => !words(p).length;
  const lines = p => [p.a, ...(p.rows || []).flatMap(r => CELLS.map(c => r[c])), p.sum].flatMap(x => str(x).split('\n')).map(x => x.replace(/^\s*(?:[-*•–]\s+|\d{1,2}[.)]\s+)/, '').trim()).filter(Boolean);
  const title = p => p.text.trim() || (p.cols || []).map(c => c.trim()).filter(Boolean).join(' and ') || (lines(p)[0] || 'Untitled').slice(0, 60);
  // Accepts anything. Returns null if there never were any; an empty list means the last one was deleted on purpose.
  function tidy(raw, now = Date.now()) {
    if (!Array.isArray(raw)) return null;
    const ids = new Set(), out = [];
    for (const r of raw) {
      if (!r || !/^[\w-]{1,60}$/.test(r.id) || r.id === '__proto__' || ids.has(r.id)) continue;
      const kind = r.kind !== 'map' && Object.hasOwn(KINDS, r.kind) ? r.kind : 'page', p = { id: r.id, kind, text: cap(r.text, TITLE), made: num(r.made, now), touched: num(r.touched, now) };
      if (str(r.a)) p.a = cap(r.a, LONG);
      if (str(r.sum)) p.sum = cap(r.sum, LONG);
      if (rowed(kind) && Array.isArray(r.rows)) {
        const rows = r.rows.slice(0, ROWS).map(x => Object.fromEntries(CELLS.filter(c => str(x?.[c])).map(c => [c, cap(x[c], CELL)])));
        while (rows.length && !Object.keys(rows.at(-1)).length) rows.pop(); // only the last ones, so the others keep their places
        if (rows.length) p.rows = rows;
      }
      if (kind === 'compare') p.cols = [0, 1, 2].slice(0, r.cols?.length === 3 ? 3 : 2).map(k => cap(r.cols?.[k], 60));
      if (blank(p)) continue;
      ids.add(p.id); out.push(p);
    }
    return out;
  }
  // Notes are replaced, never changed in place.
  const put = (s, p) => { const list = s.pages || []; s.pages = list.some(x => x.id === p.id) ? list.map(x => x.id === p.id ? p : x) : [...list, p]; };
  const remove = (s, id) => { s.pages = (s.pages || []).filter(p => p.id !== id); };
  // Cards to go through: only those with both sides.
  const ready = p => (p.rows || []).map((r, k) => [r, k]).filter(([r]) => str(r.q).trim() && str(r.a).trim()).map(([, k]) => k);
  // Every word has to be there, in any order. Accents and capitals don't matter.
  const plain = x => str(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").toLowerCase();
  const match = (hay, q) => { const h = plain(hay), w = plain(q).split(/\s+/).filter(Boolean); return w.length > 0 && w.every(x => h.includes(x)); };
  // The line that was looked for, to tell one note from another.
  const excerpt = (p, q) => { const w = plain(q).split(/\s+/).filter(Boolean), own = lines(p).filter(x => x !== title(p)), x = own.find(l => w.every(y => plain(l).includes(y))) || own.find(l => w.some(y => plain(l).includes(y))) || own[0] || '', at = Math.max(0, Math.min(...w.map(y => plain(x).indexOf(y)).filter(n => n >= 0), x.length) - 30); return x.length <= 90 ? x : `${at && at < x.length ? '…' : ''}${x.slice(at < x.length ? at : 0).slice(0, 90)}…`; };
  const pure = { KINDS, match, excerpt, tidy, put, remove, title, lines, blank, ready };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  /* The page. A is what app.js lends. */
  const $ = id => document.getElementById(id), view = $('view'), sheet = $('sheet'), L = () => root.Logic;
  let A, cur = '', draft = null, map = null, find = '', covered = false, shown = new Set(), deal = null;
  const all = () => A.s().pages || [], page = () => all().find(p => p.id === cur) || (draft?.id === cur ? draft : null);
  const day = t => { const d = new Date(t), now = new Date(); return d.toDateString() === now.toDateString() ? 'Today' : d.toLocaleDateString([], { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() && { year: 'numeric' }) }); };
  const shut = () => { cur = ''; draft = map = deal = null; covered = false; shown.clear(); };

  // A small drawing of each layout.
  const D = {
    page: 'M14 20h36M14 30h36M14 40h28M14 50h33', map: 'M32 36L16 20M32 36L50 22M32 36L48 54M32 36L15 52M10 17h11v6H10zM45 18h11v7H45zM43 51h11v7H43zM9 50h11v6H9zM25 31h14v10H25z',
    cornell: 'M24 8v44M4 52h56M9 18h9M9 32h9M30 18h24M30 26h19M30 34h24M30 42h16M10 61h40', cards: 'M10 22h36v26H10zM17 15h37v27M18 32h20M18 39h12',
    compare: 'M32 8v56M10 17h15M39 17h15M10 29h15M39 29h15M10 38h11M39 38h13M10 47h14M39 47h9', steps: 'M16 18v36M16 18h.1M16 36h.1M16 54h.1M25 18h27M25 36h21M25 54h25', explain: 'M10 14h38v22H26l-8 8v-8h-8zM17 22h24M17 29h16M12 56h34'
  };
  const pic = k => `<svg class="n-pic" viewBox="0 0 64 72" aria-hidden="true"><path class="n-sheet" d="M4 2h56v56l-12 12H4z"/><path class="n-fold" d="M60 58H48v12z"/><path d="${D[k]}"/></svg>`;

  /* The list */
  function maps() {
    const s = A.s(), short = A.alone();
    return root.MindMap.maps(s.items, s.hub).map(m => { const on = L().onMap(s, m.id), own = m.id && L().get(s, m.id); return { id: m.id, kind: 'map', name: m.name || 'New map', about: `${m.n} ${m.n === 1 ? 'thing' : 'things'}`, touched: Math.max(0, own?.touched || 0, ...on.map(i => i.touched || 0)), topics: on.filter(i => i.state === 'note' && !short(i)).map(i => i.text) }; });
  }
  function entries() {
    const s = all().map(p => ({ id: p.id, kind: p.kind, name: title(p), about: lines(p).filter(x => x !== title(p)).slice(0, 4).join('\n'), touched: p.touched, p }));
    return [...s, ...maps()].sort((a, b) => b.touched - a.touched);
  }
  const card = e => `<li class="n-card"><button type="button" class="n-open" data-a="note-open" data-nid="${A.esc(e.id)}" data-kind="${e.kind}"><b>${A.esc(e.name)}</b>${e.about ? `<span class="n-about">${A.esc(e.about)}</span>` : ''}<small>${KINDS[e.kind][0]} · ${e.touched ? day(e.touched) : 'New'}</small></button><button type="button" class="n-bin" data-a="note-drop" data-nid="${A.esc(e.id)}" data-kind="${e.kind}" aria-label="Delete: ${A.esc(e.name)}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2M6 6l.7 10h6.600L14 6"/></svg></button></li>`;
  // Notes with these words, for the search here and the one on To do. The to-dos on a map are found as to-dos.
  function search(q) {
    const hits = entries().filter(e => match(e.p ? words(e.p).join(' ') : [e.name, ...e.topics].join(' '), q)).map(e => ({ ...e, line: e.p ? excerpt(e.p, q) : e.topics.find(t => match(t, q)) || e.about }));
    return hits.length ? `<section class="list n-hits"><h2>Notes <span class="n">${hits.length}</span></h2><ul role="list">${hits.slice(0, 50).map(e => `<li><button type="button" class="item" data-a="note-open" data-nid="${A.esc(e.id)}" data-kind="${e.kind}"><span class="clip">${A.esc(e.name)}</span><small>${A.esc([KINDS[e.kind][0], e.line].filter(Boolean).join(' · '))}</small></button></li>`).join('')}</ul></section>` : '';
  }
  const listed = list => find.trim() ? A.found(find.trim(), true) : `<section class="list n-list">${list.length ? `<ul class="n-cards" role="list">${list.map(card).join('')}</ul>` : ''}</section>${A.loose()}`;
  function list() {
    const every = entries(), many = every.length > 3 || (every.length && A.s().items.length > 5);
    if (!many) find = '';
    return `${A.strip('Notes', every.length ? '' : 'For anything you want to keep. Tap New note to start.')}<section class="list top n-list"><div class="n-top"><button type="button" class="main" id="n-new" data-a="note-new" aria-haspopup="dialog">New note</button>${many ? `<label class="n-find"><span class="sr">Find a note or a to-do</span><input id="n-find" type="search" value="${A.esc(find)}" placeholder="Find…" autocomplete="off"></label>` : ''}</div></section><div id="n-all">${listed(every)}</div>`;
  }
  // The two that suit most things. The rest are there for when they're wanted.
  const FIRST = ['page', 'map'];
  function choose() {
    const ways = ks => `<div class="ways n-kinds">${ks.map(k => `<button type="button" data-a="note-make" data-kind="${k}">${pic(k)}<span>${KINDS[k][0]}<small>${KINDS[k][1]}</small></span></button>`).join('')}</div>`;
    A.open(`<div class="stackup"><h1 tabindex="-1">New note</h1>${ways(FIRST)}<details class="n-rest"><summary><span>More layouts<small>For studying, comparing and steps</small></span></summary>${ways(Object.keys(KINDS).filter(k => !FIRST.includes(k)))}</details><div class="row"><button type="button" class="quiet" data-a="close">Close</button></div></div>`);
    sheet.querySelector('[data-kind]').focus();
  }

  /* One note */
  const area = (f, label, value, more = {}) => `<label class="n-field ${more.cls || ''}"><span class="${more.say ? 'n-say' : 'sr'}">${label}</span><textarea id="n-${f}" data-f="${f}" rows="${more.rows || 1}" maxlength="${more.max || LONG}" placeholder="${more.ph || ''}">${A.esc(value || '')}</textarea></label>`;
  const cell = (k, c, label, value, more) => area(`${k}-${c}`, label, value, { max: CELL, ...more });
  const off = (k, what, n) => n > 1 ? `<button type="button" class="quiet n-off" id="n-off-${k}" data-a="note-less" data-k="${k}" aria-label="Remove ${what} ${k + 1}">Remove</button>` : '';
  const more = label => `<div class="row"><button type="button" class="line" id="n-more" data-a="note-more">${label}</button></div>`;
  const BODY = {
    page: p => area('a', 'Your note', p.a, { cls: 'n-paper', rows: 12, ph: 'Start writing…' }),
    cornell: (p, rows) => `<div class="n-rows">${rows.map((r, k) => `<div class="n-row n-two">${cell(k, 'q', `Question ${k + 1}`, r.q, { ph: 'Question or key word' })}${covered && r.a && !shown.has(k) ? `<button type="button" class="n-cover" id="n-show-${k}" data-a="note-show" data-k="${k}">Show the notes</button>` : cell(k, 'a', `Notes ${k + 1}`, r.a, { ph: 'Notes', rows: 3 })}${covered ? '' : off(k, 'part', rows.length)}</div>`).join('')}</div>${covered ? '' : more('Add another part') + area('sum', 'In a sentence or two', p.sum, { say: 1, rows: 2, ph: 'What was it all about?' })}`,
    cards: (p, rows) => `<div class="n-rows">${rows.map((r, k) => `<div class="n-row">${cell(k, 'q', `Card ${k + 1}, question`, r.q, { ph: 'Question', cls: 'n-strong' })}${cell(k, 'a', `Card ${k + 1}, answer`, r.a, { ph: 'Answer' })}${off(k, 'card', rows.length)}</div>`).join('')}</div>${more('Add a card')}`,
    compare: (p, rows) => { const cols = p.cols || ['', '']; return `<div class="n-cols" style="--n:${cols.length}">${cols.map((c, k) => area(`col-${k}`, `Thing ${k + 1}`, c, { max: 60, ph: THINGS[k], cls: 'n-strong' })).join('')}</div>${cols.length < 3 ? '<div class="row"><button type="button" class="quiet" id="n-third" data-a="note-third">Add a third thing</button></div>' : ''}
      <div class="n-rows">${rows.map((r, k) => `<div class="n-row">${cell(k, 'q', `What to compare ${k + 1}`, r.q, { ph: 'What to compare', cls: 'n-strong' })}<div class="n-cols" style="--n:${cols.length}">${cols.map((c, j) => cell(k, 'abc'[j], A.esc(c.trim()) || THINGS[j], r['abc'[j]], { say: 1, rows: 2 })).join('')}</div>${off(k, 'row', rows.length)}</div>`).join('')}</div>${more('Add a row')}`; },
    steps: (p, rows) => `<ol class="n-rows n-steps">${rows.map((r, k) => `<li class="n-row">${cell(k, 'a', `Step ${k + 1}`, r.a, { ph: 'What happens', cls: 'n-strong' })}${cell(k, 'q', `When, for step ${k + 1}`, r.q, { ph: 'When, if it matters' })}<div class="n-acts">${k ? `<button type="button" class="quiet" id="n-up-${k}" data-a="note-up" data-k="${k}" aria-label="Move step ${k + 1} up">Move up</button>` : ''}${off(k, 'step', rows.length)}</div></li>`).join('')}</ol>${more('Add a step')}`,
    explain: p => area('a', 'Say it like you’re telling a friend who’s never heard of it', p.a, { say: 1, rows: 7, cls: 'n-paper' }) + area('sum', 'Where did I get stuck?', p.sum, { say: 1, rows: 3, ph: 'That’s the part to look up again' })
  };
  const THINGS = ['First thing', 'Second thing', 'Third thing'];
  const rowsOf = p => p.rows?.length ? p.rows : [{}];
  const top = '<button type="button" class="quiet n-back" id="n-back" data-a="note-list">All notes</button>';
  function sheetOf(p) {
    if (deal) return practise(p);
    const can = p.kind === 'cards' ? ready(p).length : p.kind === 'cornell' ? (p.rows || []).some(r => str(r.a).trim()) : 0;
    return `<section class="list n-note"><h1 class="sr" tabindex="-1">${KINDS[p.kind][0]}</h1><div class="n-bar">${top}<span class="row">
      ${p.kind === 'cards' ? `<button type="button" class="line" id="n-go" data-a="note-deal" ${can ? '' : 'disabled'}>Practice</button>` : p.kind === 'cornell' ? `<button type="button" class="line" id="n-go" data-a="note-cover" ${can ? '' : 'disabled'}>${covered ? 'Uncover' : 'Cover the notes'}</button>` : ''}</span></div>
      <label class="n-title"><span class="sr">Title</span><textarea id="n-text" data-f="text" rows="1" maxlength="${TITLE}" placeholder="Title">${A.esc(p.text)}</textarea></label>
      ${BODY[p.kind](p, rowsOf(p))}
      <div class="row between n-foot"><button type="button" class="quiet" id="n-todo" data-a="note-lines">Turn a line into a to-do</button><button type="button" class="quiet" data-a="note-drop" data-nid="${p.id}" data-kind="${p.kind}">Delete note</button></div></section>`;
  }
  // Flashcards, one at a time. "Again" puts a card at the back of the pile.
  function practise(p) {
    const k = deal.left[0], r = p.rows?.[k];
    const bar = `<div class="n-bar"><button type="button" class="quiet n-back" id="n-back" data-a="note-stop">Back to the cards</button></div>`;
    if (!r) return `<section class="list n-note">${bar}<h1 tabindex="-1">That’s all of them</h1><p class="none">You went through ${deal.of} ${deal.of === 1 ? 'card' : 'cards'}.</p><div class="row"><button type="button" class="main" data-a="note-deal">Go again</button></div></section>`;
    return `<section class="list n-note">${bar}<p class="none">${deal.left.length} left</p><div class="n-face"><h1 tabindex="-1">${A.esc(r.q)}</h1>${deal.up ? `<p id="n-answer" tabindex="-1">${A.esc(r.a)}</p>` : ''}</div>
      <div class="row">${deal.up ? '<button type="button" class="main" data-a="note-knew">Got it</button><button type="button" class="line" data-a="note-again">Again later</button>' : '<button type="button" class="main" id="n-turn" data-a="note-turn">Show the answer</button>'}</div></section>`;
  }
  function screen() {
    if (map !== null) return `<div class="n-bar n-over">${top}</div><h1 class="sr" tabindex="-1">Mind map</h1><div id="map"></div>`;
    const p = cur && page();
    if (!p) { shut(); return list(); }
    return sheetOf(p);
  }
  // Every box is as tall as what's in it.
  const grow = e => { e.style.height = 'auto'; e.style.height = `${e.scrollHeight + 2}px`; };
  function after() { view.querySelectorAll('.n-note textarea').forEach(grow); }
  let wait; addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(after, 100); });

  // Saved as it's typed. One with nothing in it isn't kept.
  function write(fn) {
    const p = structuredClone(page() || draft);
    if (!p) return;
    fn(p); p.touched = Date.now(); draft = p;
    if (!blank(p)) put(A.s(), p); else if (all().some(x => x.id === p.id)) remove(A.s(), p.id); else return;
    A.typed(s => { const p = all().find(p => p.id === cur); if (p) put(s, p); });
    A.save();
  }
  const row = (p, k) => { p.rows ||= []; while (p.rows.length <= k) p.rows.push({}); return p.rows[k]; };
  view.addEventListener('input', e => {
    const t = e.target, f = t.dataset?.f;
    if (t.id === 'n-find') { find = t.value; $('n-all').innerHTML = listed(entries()); return; }
    if (!f || !cur || !t.closest('.n-note')) return;
    if (f === 'text' || f.startsWith('col-')) { const v = t.value.replace(/\n/g, ' '); if (v !== t.value) t.value = v; }
    const [k, c] = f.split('-');
    write(p => { if (k === 'col') { p.cols = [...(p.cols || ['', ''])]; p.cols[+c] = t.value; } else if (c) row(p, +k)[c] = t.value; else p[f] = t.value; });
    grow(t);
    if (k === 'col') view.querySelectorAll(`textarea[data-f$="-${'abc'[c]}"]`).forEach(e => { e.previousElementSibling.textContent = t.value.trim() || THINGS[c]; });
    const go = $('n-go'), p = page();
    if (go) go.disabled = !(p.kind === 'cards' ? ready(p).length : (p.rows || []).some(r => str(r.a).trim()));
  });
  // Enter in the title goes on to the note.
  view.addEventListener('keydown', e => { if (e.target.id === 'n-text' && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); view.querySelectorAll('.n-note textarea')[1]?.focus(); } });

  const to = id => { A.render(); const e = $(id) || view.querySelector('h1'); e?.focus({ preventScroll: true }); e?.scrollIntoView({ block: 'nearest' }); };
  const start = () => { A.render(true); scrollTo(0, 0); };
  function openMap(id) { shut(); map = id; root.MindMap.go(id); start(); }
  function make(kind) {
    // The page is drawn again once this closes, which would take away the box for the new map's name. So the map waits for that.
    if (kind === 'map') sheet.addEventListener('close', () => openMap('new'), { once: true });
    sheet.close();
    if (kind === 'map') return;
    const now = Date.now();
    shut(); cur = A.newId(); draft = { id: cur, kind, text: '', made: now, touched: now, ...(kind === 'compare' && { cols: ['', ''] }) };
    start();
    // Straight to writing. The title can wait. At once, or a phone wouldn't bring up its keyboard.
    view.querySelectorAll('.n-note textarea')[1]?.focus({ preventScroll: true });
  }
  function pickLines() {
    const some = lines(page() || draft).slice(0, 200);
    A.open(`<div class="stackup"><h1 tabindex="-1">Turn a line into a to-do</h1>${some.length ? `<ul class="n-lines">${some.map((x, k) => `<li><span>${A.esc(x.slice(0, 200))}</span><button type="button" class="line" data-a="note-todo" data-k="${k}" aria-label="Add to my list: ${A.esc(x.slice(0, 80))}">Add</button></li>`).join('')}</ul>` : '<p>Write something first, then pick a line here.</p>'}<div class="row"><button type="button" class="main" data-a="close">Done</button></div></div>`);
    sheet.querySelector('h1').focus();
  }
  function drop({ nid, kind }) {
    const inside = kind !== 'map' && cur === nid;
    if (kind !== 'map' && !all().some(p => p.id === nid)) { shut(); return start(); } // nothing in it yet
    if (inside) shut();
    if (kind === 'map') {
      const s = A.s(), some = L().onMap(s, nid).some(i => ['inbox', 'today', 'later'].includes(i.state));
      A.change(x => L().wipe(x, nid, false), some ? 'Map deleted. Its to-dos are still on your list' : 'Map deleted');
    } else A.change(s => remove(s, nid), 'Note deleted');
    (view.querySelector('.n-open') || $('n-new'))?.focus({ preventScroll: true });
  }
  const actions = {
    'note-new': choose, 'note-make': d => make(d.kind), 'note-drop': drop, 'note-lines': pickLines,
    'note-open': d => { A.here(); if (d.kind === 'map') return openMap(d.nid); shut(); cur = d.nid; start(); },
    'note-list': () => { shut(); start(); },
    'note-more': () => { let k; write(p => { k = Math.min(ROWS - 1, Math.max(1, (p.rows || []).length)); row(p, k); }); if (k === undefined) return; to(`n-${k}-${page()?.kind === 'steps' ? 'a' : 'q'}`); },
    'note-less': d => { const id = cur; A.change(s => { const p = structuredClone(page()); p.rows.splice(+d.k, 1); p.touched = Date.now(); draft = p; if (!blank(p)) put(s, p); else remove(s, id); }, 'Removed'); $('n-more')?.focus({ preventScroll: true }); },
    'note-up': d => { const k = +d.k; write(p => { row(p, k); [p.rows[k - 1], p.rows[k]] = [p.rows[k], p.rows[k - 1]]; }); to(k > 1 ? `n-up-${k - 1}` : `n-${k - 1}-a`); },
    'note-third': () => { write(p => { p.cols = [...(p.cols || ['', '']), '']; }); to('n-col-2'); },
    'note-cover': () => { covered = !covered; shown.clear(); to('n-go'); }, 'note-show': d => { shown.add(+d.k); to(`n-${d.k}-a`); },
    'note-deal': () => { const left = ready(page()); deal = { left, of: left.length, up: false }; start(); },
    'note-turn': () => { deal.up = true; to('n-answer'); },
    'note-knew': () => { deal.left.shift(); deal.up = false; start(); }, 'note-again': () => { deal.left.push(deal.left.shift()); deal.up = false; start(); },
    'note-stop': () => { deal = null; to('n-go'); },
    'note-todo': d => { const x = lines(page() || draft)[+d.k], b = sheet.querySelector(`[data-a=note-todo][data-k="${d.k}"]`); if (!x || b.getAttribute('aria-disabled')) return; A.todo(x.slice(0, 200)); b.textContent = 'Added'; b.setAttribute('aria-disabled', 'true'); b.setAttribute('aria-label', 'Added'); }
  };
  root.Notes = { ...pure, actions, screen, after, home: () => { shut(); find = ''; }, unfind: () => { find = ''; }, search, inside: () => map !== null || !!cur, use: tools => { A = tools; } };
})(globalThis);
