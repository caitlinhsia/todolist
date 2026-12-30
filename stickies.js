// Sticky notes: a few words on paper, kept on one tab.
// On a wide screen they sit on the page and can be moved. On a phone they wait behind the button at the top, so they never cover anything.
// Kept as s.stickies = [{ id, text, tab, c?, x?, y? }]. x is how far from the middle of the page, y how far down, both in pixels.
(root => {
  const TABS = { home: 'Home', todo: 'To do', timer: 'Timer', notes: 'Notes', done: 'Done' }, COLOURS = ['Sand', 'Blue', 'Green', 'Rose'], LONG = 280, MOST = 60;
  const place = (n, lo, hi) => Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : null;
  // Accepts anything. Returns null if there never were any; an empty list means the last one was deleted on purpose.
  function tidy(raw) {
    if (!Array.isArray(raw)) return null;
    const ids = new Set(), out = [];
    for (const r of raw) {
      if (!r || !/^[\w-]{1,60}$/.test(r.id) || r.id === '__proto__' || ids.has(r.id) || typeof r.text !== 'string') continue;
      const text = [...r.text.trim()].slice(0, LONG).join('').trim(), x = place(r.x, -3000, 3000), y = place(r.y, 0, 20000);
      if (!text) continue;
      ids.add(r.id);
      out.push({ id: r.id, text, tab: Object.hasOwn(TABS, r.tab) ? r.tab : 'home', ...([1, 2, 3].includes(r.c) && { c: r.c }), ...(x !== null && y !== null && { x, y }) });
    }
    return out;
  }
  // Notes are replaced, never changed in place.
  const put = (s, n) => { const list = s.stickies || [], [ok] = tidy([n]) || []; if (ok) s.stickies = list.some(x => x.id === n.id) ? list.map(x => x.id === n.id ? ok : x) : [...list, ok]; };
  const remove = (s, id) => { s.stickies = (s.stickies || []).filter(n => n.id !== id); };
  // The first free place for a note, trying the right edge, then the left, then further in. All in page pixels.
  function free(size, page, taken) {
    const { w, h } = size, right = page.right - w - 16, left = page.left + 16, xs = [right, left];
    for (let d = 60; d < (right - left) / 2; d += 60) xs.push(right - d, left + d);
    for (const x of xs) for (let y = page.top; y + h <= page.bottom; y += 24) if (!taken.some(t => x < t.right + 8 && x + w > t.left - 8 && y < t.bottom + 8 && y + h > t.top - 8)) return { x, y };
    return { x: right, y: page.top };
  }
  const pure = { tidy, put, remove, free };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  /* The page. A is what app.js lends. */
  const $ = id => document.getElementById(id), layer = $('stickies'), sheet = $('sheet'), view = $('view'), button = $('sticky-new');
  const wide = matchMedia('(min-width:1000px) and (min-height:480px)'), W = 184, TOP = 72;
  let A, held = null, dragged = false, writing = null, spots = new Map();
  const all = () => A?.s().stickies || [], here = () => all().filter(n => n.tab === A.tab()), find = id => all().find(n => n.id === id);
  const paper = (n, more = '') => `<button type="button" class="sticky c${n.c || 0}" data-a="sticky" data-sid="${n.id}" ${more}><span class="sr">Sticky note: </span><span>${A.esc(n.text)}</span></button>`;
  // Its bin comes right after it, as one button can't hold another.
  const bin = n => `<button type="button" class="st-bin" data-a="sticky-bin" data-sid="${n.id}" aria-label="Delete sticky note: ${A.esc(n.text.slice(0, 60))}" title="Delete">${A.bin}</button>`;
  const middle = () => document.documentElement.clientWidth / 2;
  const within = (x, y, h) => ({ x: Math.max(8 - middle(), Math.min(middle() - W - 8, x)), y: Math.max(TOP, Math.min(Math.max(innerHeight, view.offsetTop + view.offsetHeight) - h - 8, y)) });
  const set = (e, p) => { for (const x of [e, e.nextElementSibling]) { x.style.left = `${p.x}px`; x.style.top = `${p.y}px`; } };
  // What a new note shouldn't land on.
  function taken(but) {
    const m = middle();
    return [...view.querySelectorAll('button,input,select,textarea,h1,h2,h3,p,li,.dial'), ...layer.querySelectorAll('.sticky')].filter(e => e !== but && e.style.visibility !== 'hidden').map(e => e.getBoundingClientRect()).filter(r => r.width && r.height)
      .map(r => ({ left: r.left - m, right: r.right - m, top: r.top + scrollY, bottom: r.bottom + scrollY }));
  }
  // Nothing to look at while a timer or a routine is going.
  const busy = () => { const f = A.s().focus; return !!f && f.since !== null && A.left(f) > 0 || (A.tab() === 'todo' && !$('new')); };
  function hush() { const b = busy(), was = layer.hidden; layer.hidden = button.hidden = b; return was !== b; }
  const quiet = () => { if (hush()) draw(); };
  function draw() {
    if (held || !A) return;
    const mine = here(), n = mine.length, many = wide.matches ? n < all().length : !!n, focused = layer.contains(document.activeElement) && document.activeElement.id;
    hush();
    button.innerHTML = `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M3 3h14v9l-5 5H3zM17 12h-5v5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg><span class="long">${(wide.matches ? many : all().length) ? `Sticky notes ${all().length}` : 'Sticky note'}</span><span class="short" aria-hidden="true">${many ? `Notes ${wide.matches ? all().length : n}` : 'Note'}</span>`;
    if (!wide.matches || !n || layer.hidden) { layer.innerHTML = ''; return; }
    layer.innerHTML = mine.map(x => paper(x, `id="st-${x.id}" aria-describedby="st-how" style="visibility:hidden"`) + bin(x)).join('') + '<span id="st-how" hidden>Press Enter to change it, or the arrow keys to move it.</span><span class="sr" role="status" id="st-said"></span>';
    const els = [...layer.querySelectorAll('.sticky')];
    // Those with a place first, so the others can go around them.
    for (const own of [true, false]) mine.forEach((x, k) => {
      if ((x.y !== undefined) !== own) return;
      const e = els[k], h = e.offsetHeight;
      let p = own ? x : spots.get(x.id);
      if (!p) { p = free({ w: W, h }, { left: -middle(), right: middle(), top: TOP + 16, bottom: innerHeight }, taken(e)); spots.set(x.id, p); }
      set(e, within(p.x, p.y, h)); e.style.visibility = '';
    });
    if (focused) $(focused)?.focus({ preventScroll: true });
  }
  const keep = (id, p) => { const n = find(id); if (n) { put(A.s(), { ...n, x: p.x, y: p.y }); A.save(); } };
  const at = e => ({ x: parseFloat(e.style.left), y: parseFloat(e.style.top) });

  layer.addEventListener('pointerdown', e => {
    const b = e.target.closest('.sticky');
    dragged = false;
    if (!b || e.button || held) return;
    held = { b, id: b.dataset.sid, from: at(b), x: e.pageX, y: e.pageY, on: false };
    b.setPointerCapture(e.pointerId);
  });
  layer.addEventListener('pointermove', e => {
    if (!held) return;
    const dx = e.pageX - held.x, dy = e.pageY - held.y;
    if (!held.on && Math.hypot(dx, dy) < 5) return;
    held.on = dragged = true;
    held.b.classList.add('lifted');
    set(held.b, within(held.from.x + dx, held.from.y + dy, held.b.offsetHeight));
  });
  const drop = ok => { const h = held; held = null; if (!h?.on) return; h.b.classList.remove('lifted'); if (ok) keep(h.id, at(h.b)); draw(); };
  layer.addEventListener('pointerup', () => drop(true));
  layer.addEventListener('pointercancel', () => drop(false));
  // Letting go after a move is not a tap. A key press (detail 0) always counts.
  layer.addEventListener('click', e => { if (dragged && e.detail) { e.stopPropagation(); dragged = false; } });
  layer.addEventListener('keydown', e => {
    const b = e.target.closest('.sticky'), way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === 'Escape' && held) { e.preventDefault(); return drop(false); }
    if (!b || !way || held || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const by = e.shiftKey ? 80 : 16, p = at(b), q = within(p.x + way[0] * by, p.y + way[1] * by, b.offsetHeight);
    set(b, q); keep(b.dataset.sid, q);
    b.scrollIntoView({ block: 'nearest' });
    $('st-said').textContent = q.x === p.x && q.y === p.y ? 'At the edge' : `Moved ${e.key.slice(5).toLowerCase()}`;
  });
  wide.addEventListener('change', () => draw());
  let wait; addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(draw, 120); });

  function edit(id) {
    const n = id ? find(id) : { text: '', tab: A.tab() };
    if (!n) return draw();
    A.open(`<form method="dialog" id="sticky-form" class="sticky-form"><h1>Sticky note</h1>
      <label class="sr" for="sticky-text">What it says</label><textarea id="sticky-text" class="paper c${n.c || 0}" rows="4" maxlength="${LONG}" placeholder="A few words" autofocus>${A.esc(n.text)}</textarea>
      <fieldset class="papers"><legend class="sr">Color</legend>${COLOURS.map((name, k) => `<label class="c${k}"><input type="radio" name="paper" value="${k}" ${k === (n.c || 0) ? 'checked' : ''}><span class="sr">${name}</span></label>`).join('')}</fieldset>
      <div class="row between"><button class="main">Done</button>${id ? '<button type="button" class="quiet" data-a="sticky-drop">Delete</button>' : ''}</div>
      ${id ? '<button type="button" class="line" data-a="sticky-todo">Make it a to-do</button>' : ''}<span id="sticky-link">${linkOf(n.text)}</span></form>`);
    writing = { ...n, id: n.id || A.newId(), fresh: !id };
    const t = $('sticky-text'); t.focus(); t.setSelectionRange(t.value.length, t.value.length);
  }
  // A box you type in can't have a link, so it's under the note.
  function linkOf(text) { const [u] = root.Notes.urls({ text }); return u ? `<a class="source line" href="${A.esc(u)}" target="_blank" rel="noopener noreferrer">Open the link<span class="sr">, in a new tab</span></a>` : ''; }
  sheet.addEventListener('input', e => { if (e.target.id !== 'sticky-text') return; const now = linkOf(e.target.value), box = $('sticky-link'); if (box.innerHTML !== now) box.innerHTML = now; });
  const colour = () => +sheet.querySelector('[name=paper]:checked')?.value || 0;
  sheet.addEventListener('change', e => { if (e.target.name === 'paper') $('sticky-text').className = `paper c${e.target.value}`; });
  // Kept as it's typed too, in case the page goes away before it's closed.
  sheet.addEventListener('input', () => { const t = $('sticky-text'); if (t && writing) A.half.set('sticky', { id: writing.id, fresh: writing.fresh, tab: writing.tab, text: t.value, c: colour() }); });
  function recover() {
    const x = A.half.get('sticky'), text = String(x?.text || '').trim(), n = x && find(x.id);
    if (!x || $('sticky-text')) return;
    if (text && !n && x.fresh && all().length >= MOST) return; // no room yet, so it waits
    if (!text || (!n && !x.fresh) || (n && n.text === text && (n.c || 0) === x.c)) return A.half.set('sticky');
    A.change(s => put(s, { ...(n || { id: x.id, tab: TABS[x.tab] ? x.tab : 'home' }), text, c: x.c }), 'Kept your sticky note');
    A.half.set('sticky'); // only once it's saved
  }
  sheet.addEventListener('keydown', e => { if (e.target.id === 'sticky-text' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sheet.close(); } });
  // However it's closed, the words are kept.
  sheet.addEventListener('close', () => {
    const t = $('sticky-text'), n = writing;
    writing = null;
    if (n) A.half.set('sticky');
    if (sheet.open || !t || !n) return;
    const text = t.value.trim(), c = colour(), isNew = n.fresh && !find(n.id);
    const was = find(n.id) || n;
    if (text === was.text && c === (was.c || 0)) return;
    if (!text) return find(n.id) ? A.change(s => remove(s, n.id), 'Sticky note deleted') : undefined;
    if (isNew && all().length >= MOST) return A.toast('That’s a lot of sticky notes. Delete one first.');
    // Its place may have changed on another device while it was open.
    const { fresh, ...first } = n, next = { ...first, ...find(n.id), text, c };
    A.change(s => put(s, next));
    // A new one stays where it first lands.
    if (isNew && $('st-' + next.id)) { keep(next.id, at($('st-' + next.id))); }
  });
  const row = n => `<div class="stuck">${paper(n)}${bin(n)}</div>`;
  function stack() {
    const mine = here(), others = all().filter(n => n.tab !== A.tab());
    if (!all().length || (wide.matches && !others.length)) return edit(); // here they're all in sight already
    A.open(`<div class="stackup"><h1 tabindex="-1">Sticky notes</h1>${mine.length ? `<div class="stack">${mine.map(row).join('')}</div>` : ''}
      ${Object.entries(TABS).map(([k, name]) => { const list = others.filter(n => n.tab === k); return list.length ? `<h2>On ${name}</h2><div class="stack">${list.map(row).join('')}</div>` : ''; }).join('')}
      <div class="row between"><button type="button" class="main" data-a="sticky-add">Add one</button><button type="button" class="quiet" data-a="close">Close</button></div></div>`);
    sheet.querySelector('h1').focus();
  }
  const texts = () => all().map(n => n.text);
  const search = fits => { const hits = all().filter(n => fits(n.text)); return hits.length ? `<section class="list"><h2>Sticky notes <span class="n">${hits.length}</span></h2><div class="stack">${hits.map(n => paper(n)).join('')}</div></section>` : ''; };
  const leave = fn => { const n = writing, text = $('sticky-text')?.value.trim(); writing = null; A.half.set('sticky'); sheet.close(); if (n && !n.fresh) fn(n, text || n.text); };
  const actions = {
    'sticky-new': stack, 'sticky-add': () => edit(), sticky: d => edit(d.sid),
    'sticky-drop': () => leave(n => A.change(s => remove(s, n.id), 'Sticky note deleted')),
    'sticky-bin': d => { if (sheet.open) sheet.close(); if (find(d.sid)) A.change(s => remove(s, d.sid), 'Sticky note deleted'); },
    'sticky-todo': () => leave((n, text) => A.todo(text.replace(/\s*\n\s*/g, ' '), s => remove(s, n.id)))
  };
  root.Stickies = { ...pure, actions, texts, search, draw, quiet, recover, use: tools => { A = tools; } };
})(globalThis);
