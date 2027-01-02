// Notes: pages to keep, in a few layouts. Mind maps are listed here too, but they live among the to-dos (map.js).
// Kept as s.pages = [{ id, kind, text, made, touched, a?, sum?, rows?, cols? }]. text is the title, rows are [{ q?, a?, b?, c? }].
(root => {
  const str = x => typeof x === 'string' ? x : '', num = (x, d) => Number.isFinite(x) ? x : d;
  const cap = (x, n) => str(x).slice(0, n).replace(/[\ud800-\udbff]$/, '');
  const CELLS = ['q', 'a', 'b', 'c'], THINGS = ['First thing', 'Second thing', 'Third thing'], TITLE = 120, LONG = 40000, CELL = 4000, ROWS = 400;
  // What each layout is good for, not who it's for.
  const KINDS = {
    page: ['Blank page', 'Just write. The quickest.'],
    map: ['Mind map', 'For ideas that branch off each other.'],
    cornell: ['Questions and notes', 'For a class. Then test yourself.'],
    cards: ['Flashcards', 'For words, dates and facts.'],
    compare: ['Compare', 'Two or three things, side by side.'],
    steps: ['Steps', 'What happens, in order.'],
    explain: ['Talk it through', 'Say it out loud, then hear it back.']
  };
  const rowed = k => ['cornell', 'cards', 'compare', 'steps'].includes(k);
  const words = p => [p.text, p.a, p.sum, ...(p.cols || []), ...(p.rows || []).flatMap(r => CELLS.map(c => r[c]))].filter(x => x && x.trim());
  const blank = p => !words(p).length;
  const rawLines = p => [p.a, ...(p.rows || []).flatMap(r => CELLS.map(c => r[c])), p.sum].flatMap(x => str(x).split('\n')).map(x => x.replace(/^\s*(?:[-*•–]\s+|\d{1,2}[.)]\s+)/, '').trim());
  const BOX = /^\[([ xX]?)\](?:\s+|$)/, lines = p => rawLines(p).map(x => x.replace(BOX, '')).filter(Boolean);
  // What could become a to-do. Lines with a box in front ("[] call Ms. Ray") were meant to be, so they're first. Ticked ones are done already.
  const boxes = p => rawLines(p).filter(x => /^\[ ?\]\s+\S/.test(x)).map(x => x.replace(BOX, ''));
  // The web addresses in it, each one once. A box you type in can't have links, so they're listed under the note.
  const urls = p => [...new Set(words(p).flatMap(x => x.match(/https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]]/g) || []))].slice(0, 12);
  const chosen = p => { const all = rawLines(p); return [...new Set([...boxes(p), ...all.filter(x => x && !BOX.test(x))])]; };
  const title = p => p.text.trim() || (p.cols || []).map(c => c.trim()).filter(Boolean).join(' and ') || short(listed(lines(p)[0] || '')?.[0] || thoughts(lines(p))[0] || lines(p)[0] || 'Untitled', 60).replace(/:$/, '');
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
  // How many slips of the finger are between two words: one letter wrong, missing, extra, or swapped with the next.
  function slips(a, b) {
    let was = [], row = Array.from({ length: b.length + 1 }, (_, k) => k);
    for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) { next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], was[j - 2] + 1); } was = row; row = next; }
    return row[b.length];
  }
  // What was probably meant by a search that found nothing: each word that isn't there becomes the nearest one that is. '' if there's none near enough.
  function mend(q, texts) {
    const all = plain(texts.join(' ')), known = [...new Set(all.match(/[\p{L}\p{N}']{3,}/gu) || [])], out = plain(q).split(/\s+/).filter(Boolean).map(w => {
      if (all.includes(w)) return w;
      let best = '', near = w.length < 4 ? 0 : w.length < 8 ? 1 : 2;
      for (const v of known) if (v.length >= w.length - near) for (const x of v.length > w.length + near ? [v.slice(0, w.length)] : [v]) { const n = slips(w, x); if (n && (n < near || (n === near && !best))) { best = v; near = n; } }
      return best;
    });
    return out.every(Boolean) && out.join(' ') !== plain(q).trim() ? out.join(' ') : '';
  }
  // The line that was looked for, to tell one note from another.
  const excerpt = (p, q) => { const w = plain(q).split(/\s+/).filter(Boolean), own = lines(p).filter(x => x !== title(p)), x = own.find(l => w.every(y => plain(l).includes(y))) || own.find(l => w.some(y => plain(l).includes(y))) || own[0] || '', at = Math.max(0, Math.min(...w.map(y => plain(x).indexOf(y)).filter(n => n >= 0), x.length) - 30); return x.length <= 90 ? x : `${at && at < x.length ? '…' : ''}${x.slice(at < x.length ? at : 0).slice(0, 90)}…`; };
  // What a mind map made from a note starts with: its main points, short enough to sit in a bubble.
  const short = (x, n) => x.length <= n ? x : `${x.slice(0, n).replace(/\s+\S*$/, '')}…`;
  // Thoughts often come out as one long run, so a long line, or the only one, is taken apart where it pauses. Short lines are left as they are.
  // Not inside a date: "March 3, 2027", "Friday, March 3", "Friday, 3pm".
  const pause = x => x.split(/,\s+(?!(?:19|20)\d\d\b|(?:jan|feb|mar|apr|may|june?|july?|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d|\d{1,2}(?::\d\d)?\s*[ap]\.?m\b)(?:(?:and|then)\s+)*|[、，]\s*/i), ends = x => x.replace(/[\s.,;。、，]+$/, '').trim();
  const thoughts = all => all.flatMap(l => all.length > 1 && l.length <= 60 ? [l] : l.split(/(?<=[.!?;])(?<!\b(?:e\.g|i\.e|dr|mr|mrs|ms|st|vs)\.)\s+|(?<=[。！？])\s*/i).flatMap(x => all.length > 1 && x.length <= 60 ? [x] : pause(x)).map(ends)).filter(Boolean);
  // "Food: milk, eggs" is a name, then what's listed under it.
  const listed = x => { const [, name, rest] = /^([^:]{2,40}):\s+(.+)$/.exec(x) || [], parts = name ? pause(rest).map(ends).filter(Boolean) : []; return parts.length > 1 ? [name, ...parts] : null; };
  // [{ text, kids }]. What's set in under a line, or listed after a colon, hangs from it. In the other layouts, what's written beside something does.
  // Every word is kept, however long. Something said twice in one place is there once.
  function branches(p) {
    const main = { cornell: 'q', cards: 'q', compare: 'q', steps: 'a' }[p.kind], out = [], top = { text: title(p), kids: out };
    const add = (to, x) => { const text = x.replace(/\s+/g, ' ').trim(); if (!text) return null; if (to === out && text === top.text) return top; let b = p.kind !== 'steps' && to.find(b => b.text === text); if (!b) to.push(b = { text, kids: [] }); return b; };
    const apart = x => thoughts(str(x).split('\n').flatMap(l => lines({ a: l })));
    if (main) {
      for (const r of p.rows || []) {
        const beside = p.kind === 'compare' ? (p.cols || []).map((c, j) => { const x = str(r['abc'[j]]).replace(/\s+/g, ' ').trim(); return x && `${c.trim() || THINGS[j]}: ${x}`; }).filter(Boolean) : apart(r[main === 'q' ? 'a' : 'q']);
        const b = add(out, str(r[main]));
        beside.forEach(x => add(b ? b.kids : out, x));
      }
      apart(p.sum).forEach(x => add(out, x));
      return out;
    }
    const few = lines(p).length;
    let open = false, over = []; // what a set-in line could hang from, outermost first, with how far in each is
    const last = b => { over = b ? [[-1, b]] : []; };
    for (const l of [p.a, p.sum].flatMap(x => str(x).split('\n'))) {
      const [x] = lines({ a: l });
      if (!x) { open = false; continue; }
      const set = /^(?:\s{2,}|\t)/.test(l), deep = over.length && (set || (open && /^\s*[-*•–]\s/.test(l))), list = !deep && listed(x);
      if (list) { const [name, ...parts] = list, b = add(out, name); parts.forEach(y => add(b.kids, y)); last(null); continue; }
      if (deep) {
        const far = /^\s*/.exec(l)[0].replace(/\t/g, '  ').length;
        while (over.length > 1 && over.at(-1)[0] >= far) over.pop();
        over.push([far, add(over.at(-1)[1].kids, ends(x) || x)]);
        continue;
      }
      open = /:$/.test(x) || (x.length <= 60 && !/^\s*(?:[-*•–]\s|\d{1,2}[.)]\s)/.test(l)); // dashes after a plain line belong to it
      last((few > 1 && x.length <= 60 ? [x.replace(/:$/, '')] : thoughts([x])).map(y => add(out, y)).at(-1));
    }
    return out;
  }
  const points = p => { const all = bs => bs.flatMap(b => [b.text, ...all(b.kids)]); return all(branches(p)); };
  // A note as it's read out: sentence by sentence, since the voice takes a little at a time.
  function aloud(p) {
    const own = p.kind === 'steps' ? (p.rows || []).filter(r => str(r.a).trim()).flatMap((r, k) => [`Step ${k + 1}`, r.a, r.q]) : p.kind === 'compare' ? (p.rows || []).flatMap(r => [r.q, ...(p.cols || []).map((c, j) => str(r['abc'[j]]).trim() && `${c.trim() || THINGS[j]}: ${r['abc'[j]]}`)]).concat(p.sum) : lines(p);
    const parts = [p.text, ...own].flatMap(x => str(x).split('\n')).flatMap(x => x.match(/[^.!?]+[.!?]*/g) || []).flatMap(x => x.match(/\S(?:.{0,148}\S)?(?=\s|$)|\S{1,150}/g) || []);
    let room = 8000;
    return parts.filter(x => (room -= x.length) > 0);
  }
  // A list being typed goes on by itself: what Enter should put on the next line, or how much to take away where a line has nothing after its dash. null for plain writing.
  function carry(v, at) {
    const from = v.lastIndexOf('\n', at - 1) + 1, end = v.indexOf('\n', at), m = /^(\s*)([-*•]\s+\[[ xX]?\]|[-*•]|\[[ xX]?\]|(\d{1,3})([.)]))(\s+)(.*)$/.exec(v.slice(from, at));
    if (!m) return null;
    if (!(m[6] + v.slice(at, end < 0 ? v.length : end)).trim()) return { cut: at - from };
    if (!m[6]) return null; // right after the dash: only a new line
    return { add: `\n${m[1]}${m[3] ? +m[3] + 1 + m[4] : m[2].replace(/[xX](?=\])/, ' ')}${m[5]}` };
  }
  const pure = { urls, chosen, carry, KINDS, points, branches, thoughts, aloud, match, mend, excerpt, tidy, put, remove, title, lines, blank, ready };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  /* The page. A is what app.js lends. */
  const $ = id => document.getElementById(id), view = $('view'), sheet = $('sheet'), L = () => root.Logic;
  let A, cur = '', draft = null, map = null, source = '', find = '', covered = false, shown = new Set(), timed = new Set(), deal = null, reading = 0;
  const all = () => A.s().pages || [], page = () => all().find(p => p.id === cur) || (draft?.id === cur ? draft : null);
  const day = t => { const d = new Date(t), now = new Date(); return d.toDateString() === now.toDateString() ? 'Today' : d.toLocaleDateString([], { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() && { year: 'numeric' }) }); };
  const hush = () => { if (reading) { clearInterval(reading); reading = 0; root.Voice.quiet(); } };
  const shut = () => { hush(); cur = ''; draft = map = deal = null; source = ''; covered = false; shown.clear(); timed.clear(); };

  // A small drawing of each layout.
  const D = {
    page: 'M4 6h16M4 12h16M4 18h10', map: 'M3 12h6M9 12c5 0 5-6 11-6M9 12h11M9 12c5 0 5 6 11 6', cornell: 'M9 4v16M3 8h3M3 14h3M13 8h8M13 14h6', cards: 'M3 9h13v10H3zM8 5h13v10',
    compare: 'M12 4v16M3 8h6M3 14h5M15 8h6M15 14h5', steps: 'M3 19h6v-5h6V9h6V4', explain: 'M3 5h18v11H11l-4 4v-4H3z'
  };
  const pic = k => `<svg class="n-pic" viewBox="0 0 24 24" aria-hidden="true"><path d="${D[k]}"/></svg>`;

  /* The list */
  function maps() {
    const s = A.s(), short = A.alone();
    return root.MindMap.maps(s.items, s.hub).map(m => { const on = L().onMap(s, m.id), own = m.id && L().get(s, m.id); return { id: m.id, kind: 'map', name: m.name || 'New map', touched: Math.max(0, own?.touched || 0, ...on.map(i => i.touched || 0)), topics: on.filter(i => i.state === 'note' && !short(i)).flatMap(i => [i.text, i.about].filter(Boolean)) }; });
  }
  function entries() {
    const s = all().map(p => ({ id: p.id, kind: p.kind, name: title(p), touched: p.touched, p }));
    return [...s, ...maps()].sort((a, b) => b.touched - a.touched);
  }
  const card = e => `<li class="n-card"><button type="button" class="n-open" data-a="note-open" data-nid="${A.esc(e.id)}" data-kind="${e.kind}"><b>${A.esc(e.name)}</b>${e.kind === 'map' ? `${pic('map')}<span class="sr">, mind map</span>` : ''}</button><button type="button" class="play bin" data-a="note-drop" data-nid="${A.esc(e.id)}" data-kind="${e.kind}" aria-label="Delete: ${A.esc(e.name)}" title="Delete">${A.bin}</button></li>`;
  // Notes with these words, for the search here and the one on To do. The to-dos on a map are found as to-dos.
  function search(q) {
    const hits = entries().filter(e => match(e.p ? words(e.p).join(' ') : [e.name, ...e.topics].join(' '), q)).map(e => ({ ...e, line: e.p ? excerpt(e.p, q) : e.topics.find(t => match(t, q)) || '' }));
    return hits.length ? `<section class="list n-hits"><h2>Notes <span class="n">${hits.length}</span></h2><ul role="list">${hits.slice(0, 50).map(e => `<li><button type="button" class="item" data-a="note-open" data-nid="${A.esc(e.id)}" data-kind="${e.kind}"><span class="clip">${A.esc(e.name)}</span>${[e.kind !== 'page' && KINDS[e.kind][0], e.line].some(Boolean) ? `<small>${A.esc([e.kind !== 'page' && KINDS[e.kind][0], e.line].filter(Boolean).join(' · '))}</small>` : ''}</button></li>`).join('')}</ul></section>` : '';
  }
  const texts = () => entries().flatMap(e => e.p ? words(e.p) : [e.name, ...e.topics]);
  // By when each was last changed, newest first.
  const age = t => { const now = Date.now(), d = L().dayOf(t || now); return d >= L().dayOf(now) ? 'Today' : d >= L().dayOf(now - 7 * 864e5) ? 'Previous 7 days' : 'Older'; };
  const groups = list => ['Today', 'Previous 7 days', 'Older'].map(g => [g, list.filter(e => age(e.touched) === g)]).filter(([, some]) => some.length).map(([g, some]) => `<h2>${g}</h2><ul class="n-cards" role="list">${some.map(card).join('')}</ul>`).join('');
  // With a lot of notes, the older ones wait behind one line until the app is closed.
  const FIRST_FEW = 14;
  let every = false;
  const shownAs = list => {
    if (find.trim()) return A.found(find.trim(), true);
    const some = every || list.length <= FIRST_FEW + 2 ? list : list.slice(0, FIRST_FEW), rest = list.length - some.length;
    return `<section class="list n-list">${groups(some)}${rest ? `<button type="button" class="quiet rest" data-a="note-rest">Show ${rest} more</button>` : ''}</section>${A.loose()}${root.Binned?.actions && A.ready() ? root.Binned.link(true) : ''}`;
  };
  function list() {
    const every = entries(), many = every.length > 3 || (every.length && A.s().items.length > 5);
    if (!many) find = '';
    return `${A.strip('Notes', every.length ? '' : 'For anything you want to keep.')}<section class="list top n-list"><div class="n-top"><button type="button" class="main" id="n-new" data-a="note-new">New note</button><button type="button" class="quiet" data-a="note-make" data-kind="map">New map</button>${many ? `<label class="n-find"><span class="sr">Find a note or a to-do</span><input id="n-find" type="search" value="${A.esc(find)}" placeholder="Find…" autocomplete="off"></label>` : ''}</div></section><div id="n-all">${shownAs(every)}</div>`;
  }

  /* One note */
  const area = (f, label, value, more = {}) => `<label class="n-field ${more.cls || ''}"><span class="${more.say ? 'n-say' : 'sr'}">${label}</span><textarea id="n-${f}" data-f="${f}" rows="${more.rows || 1}" maxlength="${more.max || LONG}" placeholder="${more.ph || ''}">${A.esc(value || '')}</textarea></label>`;
  const cell = (k, c, label, value, more) => area(`${k}-${c}`, label, value, { max: CELL, ...more });
  // Moving and removing wait behind three dots, on the one being worked on.
  const ONE = { cornell: 'part', cards: 'card', compare: 'row', steps: 'step' };
  const dots = (p, k, n) => n > 1 || p.kind === 'steps' ? `<button type="button" class="n-dots" id="n-dots-${k}" data-a="note-row" data-k="${k}" aria-haspopup="dialog" aria-label="Change ${ONE[p.kind]} ${k + 1}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.500 10h.01M10 10h.01M15.500 10h.01"/></svg></button>` : '';
  const more = label => `<div class="row"><button type="button" class="line" id="n-more" data-a="note-more">${label}</button></div>`;
  const step = (p, r, k, n) => `<li class="n-row">${cell(k, 'a', `Step ${k + 1}`, r.a, { ph: k ? 'Then what?' : 'What happens first?' })}${str(r.q).trim() || timed.has(k) ? cell(k, 'q', `When, for step ${k + 1}`, r.q, { ph: 'When?', cls: 'n-when' }) : ''}${covered ? '' : dots(p, k, n)}</li>`;
  const BODY = {
    page: p => area('a', 'Your note', p.a, { cls: 'n-paper', rows: 4, ph: 'Start writing…' }),
    cornell: (p, rows) => `<div class="n-rows">${rows.map((r, k) => `<div class="n-row n-two">${cell(k, 'q', `Question ${k + 1}`, r.q, { ph: 'Question or key word', cls: 'n-strong' })}${covered && r.a && !shown.has(k) ? `<button type="button" class="n-cover" id="n-show-${k}" data-a="note-show" data-k="${k}">Say it first, then look</button>` : cell(k, 'a', `Notes ${k + 1}`, r.a, { ph: 'Notes', rows: 2 })}${covered ? '' : dots(p, k, rows.length)}</div>`).join('')}</div>${covered ? '' : more('Add another part') + area('sum', 'In a sentence or two', p.sum, { say: 1, ph: 'What was it all about?' })}`,
    cards: (p, rows) => `<div class="n-rows">${rows.map((r, k) => `<div class="n-row">${cell(k, 'q', `Card ${k + 1}, question`, r.q, { ph: 'Question', cls: 'n-strong' })}${cell(k, 'a', `Card ${k + 1}, answer`, r.a, { ph: 'Answer' })}${dots(p, k, rows.length)}</div>`).join('')}</div>${more('Add a card')}`,
    compare: (p, rows) => { const cols = p.cols || ['', '']; return `<div class="n-cols n-heads" style="--n:${cols.length}">${cols.map((c, k) => area(`col-${k}`, `Thing ${k + 1}`, c, { max: 60, ph: THINGS[k], cls: 'n-strong' })).join('')}</div>
      <div class="n-rows">${rows.map((r, k) => `<div class="n-row">${cell(k, 'q', `What to compare ${k + 1}`, r.q, { ph: k ? 'What else?' : 'What to compare, like size or cost', cls: 'n-about-row' })}<div class="n-cols" style="--n:${cols.length}">${cols.map((c, j) => cell(k, 'abc'[j], A.esc(c.trim()) || THINGS[j], r['abc'[j]], { say: 1, ph: 'Write here' })).join('')}</div>${dots(p, k, rows.length)}</div>`).join('')}</div>${more('Add a row')}${area('sum', 'So what’s the main difference?', p.sum, { say: 1, ph: 'In one sentence' })}`; },
    steps: (p, rows) => {
      if (!covered) return `<ol class="n-rows n-steps">${rows.map((r, k) => step(p, r, k, rows.length)).join('')}</ol>${more('Add a step')}`;
      const all = told(p), upto = Math.min(all.length, shown.size + 1);
      return `<ol class="n-rows n-steps">${all.slice(0, upto).map(k => step(p, rows[k], k, rows.length)).join('')}</ol>${upto < all.length ? `<button type="button" class="n-cover" id="n-next" data-a="note-next">What comes next? Say it, then look</button>` : '<p id="n-next" tabindex="-1">That’s every step.</p>'}`;
    },
    explain: p => area('a', 'Say it out loud, like to a friend. Then write what you said.', p.a, { say: 1, rows: 7, cls: 'n-paper', ph: 'So basically…' }) + area('sum', 'Where did I get stuck?', p.sum, { say: 1, ph: 'That’s the part to look up again' })
  };
  const told = p => (p.rows || []).map((r, k) => str(r.a).trim() ? k : -1).filter(k => k >= 0);
  const rowsOf = p => p.rows?.length ? p.rows : [{}];
  const top = '<button type="button" class="quiet n-back" id="n-back" data-a="note-list">All notes</button>';
  // The one thing each layout is best for, if it has one, and whether there's enough written for it.
  const study = p => {
    if (reading) return ['note-read', 'Stop', true];
    const some = p.kind === 'cards' ? ready(p).length : p.kind === 'steps' ? told(p).length > 1 : p.kind === 'explain' ? str(p.a).trim() : (p.rows || []).some(r => str(r.a).trim());
    return { cards: ['note-deal', 'Practice', some], cornell: ['note-cover', covered ? 'Show it all' : 'Test yourself', some], steps: ['note-cover', covered ? 'Show it all' : 'Test yourself', some], explain: root.Voice.supported() && ['note-read', 'Hear it back', some] }[p.kind];
  };
  // A blank page has no layout of its own, so what's done with it next is there instead, and nothing waits under More.
  const bare = p => p.kind === 'page';
  const next = p => [['note-lines', 'Make a to-do', lines(p).length], ['note-map', 'Make a map', points(p).length > 1]];
  const best = p => { if (bare(p) && !reading) return next(p).map(([a, label, on]) => `<button type="button" class="quiet" data-a="${a}" ${on ? '' : 'disabled'}>${label}</button>`).join(''); const b = study(p); return b ? `<button type="button" class="line" id="n-go" data-a="${b[0]}" ${b[2] ? '' : 'disabled'}>${b[1]}</button>` : ''; };
  const linkList = p => urls(p).map(u => `<li><a href="${A.esc(u)}" target="_blank" rel="noopener noreferrer"><span class="sr">Open </span>${A.esc(u.replace(/^https?:\/\/(www\.)?/, ''))}</a></li>`).join('');
  function sheetOf(p) {
    if (deal) return practise(p);
    return `<section class="list n-note n-is-${p.kind}${blank(p) ? ' n-fresh' : ''}"><h1 class="sr" tabindex="-1">${KINDS[p.kind][0]}</h1><div class="n-bar">${top}<span class="row"><span id="n-best">${best(p)}</span>${bare(p) ? '' : '<button type="button" class="quiet" id="n-menu" data-a="note-menu" aria-haspopup="dialog">More</button>'}</span></div>
      <label class="n-title"><span class="sr">Title</span><textarea id="n-text" data-f="text" rows="1" maxlength="${TITLE}" placeholder="Title">${A.esc(p.text)}</textarea></label>
      ${BODY[p.kind](p, rowsOf(p))}
      <ul class="n-links" id="n-links" role="list" aria-label="Links in this note">${linkList(p)}</ul>
      <div class="row n-del">${bare(p) && root.Voice.supported() ? '<button type="button" class="quiet" data-a="note-read">Read it to me</button>' : ''}<button type="button" class="quiet" data-a="note-drop" data-nid="${p.id}" data-kind="${p.kind}">Delete this note</button></div></section>`;
  }
  const way = (a, label, sub = '', k = '') => `<button type="button" data-a="${a}"${k}>${label}${sub ? `<small>${sub}</small>` : ''}</button>`;
  // Everything else a note can do.
  function menu() {
    const p = page(), some = lines(p).length;
    A.open(`<div class="stackup"><h1 tabindex="-1">${A.esc(short(title(p), 60))}</h1><div class="ways">
      ${some ? way('note-lines', 'Make a to-do', 'From a line in it') : ''}${some && root.Voice.supported() && p.kind !== 'explain' ? way('note-read', 'Read it to me') : ''}
      ${points(p).length > 1 ? way('note-map', 'Make a map', 'Your note stays too') : ''}${p.kind === 'compare' && (p.cols || []).length < 3 ? way('note-third', 'Compare a third thing') : ''}</div><button type="button" class="quiet back" data-a="close">Close</button></div>`);
    sheet.querySelector('h1').focus();
  }
  function rowMenu(k) {
    const p = page(), n = rowsOf(p).length, what = ONE[p.kind], at = ` data-k="${k}"`;
    A.open(`<div class="stackup"><h1 tabindex="-1">${what[0].toUpperCase() + what.slice(1)} ${k + 1}</h1><div class="ways">${p.kind === 'steps' && !str(p.rows?.[k]?.q).trim() ? way('note-when', 'Say when it happens', '', at) : ''}${k ? way('note-up', 'Move up', '', at) : ''}${k < n - 1 ? way('note-down', 'Move down', '', at) : ''}${n > 1 ? way('note-less', 'Remove', '', at) : ''}</div><button type="button" class="quiet back" data-a="close">Close</button></div>`);
    sheet.querySelector('h1').focus();
  }
  // Read out by the device's own voice. The button says Stop until it's finished.
  function read() {
    if (reading) hush();
    else {
      const id = cur, end = () => { if (cur !== id) return; clearInterval(reading); reading = 0; paint(); };
      let still = 0;
      reading = setInterval(() => { still = speechSynthesis.speaking || speechSynthesis.pending ? 0 : still + 1; if (still > 3) end(); }, 500);
      root.Voice.test(aloud(page())).then(ok => { if (!ok) { end(); A.toast('This browser has no private voice.'); } else if (!reading || cur !== id) root.Voice.quiet(); });
    }
    paint();
  }
  const paint = () => { const e = $('n-best'), p = page(), had = e?.contains(document.activeElement); if (!e || !p) return; e.innerHTML = best(p); if (had) $('n-go')?.focus({ preventScroll: true }); };
  // The note stays as it is. The map is new, with the note's title in the middle.
  function mapped() {
    // Each is a moment after the one before, which keeps them in the order they were written.
    const p = page(), from = branches(p); let hub, now = Date.now();
    if (sheet.open) sheet.close();
    A.change(s => {
      const note = (text, parent) => { const [i] = L().add(s, text, now++); if (i) { i.state = 'note'; i.parent = parent; } return i; };
      hub = note(title(p), ''); if (!hub) return;
      hub.hub = true; const hang = (bs, id) => bs.forEach(b => { const i = note(b.text, id); if (i) hang(b.kids, i.id); });
      hang(from, hub.id);
    }, 'Made a map');
    if (hub) { openMap(hub.id); source = p.id; }
  }
  // Flashcards, one at a time. "Again" puts a card at the back of the pile.
  function practise(p) {
    const k = deal.left[0], r = p.rows?.[k];
    const bar = `<div class="n-bar"><button type="button" class="quiet n-back" id="n-back" data-a="note-stop">Back to the cards</button></div>`;
    if (!r) return `<section class="list n-note">${bar}<h1 tabindex="-1">That’s all of them</h1><p class="none">You went through ${deal.of} ${deal.of === 1 ? 'card' : 'cards'}.</p><div class="row"><button type="button" class="main" data-a="note-deal">Go again</button></div></section>`;
    return `<section class="list n-note">${bar}<p class="none">${deal.left.length} left</p><div class="n-face"${deal.up ? '' : ' data-a="note-turn"'}><h1 tabindex="-1">${A.esc(r.q)}</h1>${deal.up ? `<p id="n-answer" tabindex="-1">${A.esc(r.a)}</p>` : ''}</div>
      <div class="row">${deal.up ? '<button type="button" class="main" data-a="note-knew">Got it</button><button type="button" class="line" data-a="note-again">Again later</button>' : '<button type="button" class="main" id="n-turn" data-a="note-turn">Show the answer</button>'}</div></section>`;
  }
  function screen() {
    // The map made from a note has gone, most likely undone: back to the note.
    if (source && !L().get(A.s(), map)) { const id = source; shut(); cur = id; }
    // So has one that was deleted: back to the list.
    if (map !== null && map !== 'new' && !(map ? L().get(A.s(), map) : root.MindMap.maps(A.s().items, A.s().hub).some(m => !m.id))) shut();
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
    if (t.id === 'n-find') { find = t.value; $('n-all').innerHTML = shownAs(entries()); return; }
    if (!f || !cur || !t.closest('.n-note')) return;
    if (f === 'text' || f.startsWith('col-')) { const v = t.value.replace(/\n/g, ' '); if (v !== t.value) t.value = v; }
    const [k, c] = f.split('-');
    write(p => { if (k === 'col') { p.cols = [...(p.cols || ['', ''])]; p.cols[+c] = t.value; } else if (c) row(p, +k)[c] = t.value; else p[f] = t.value; });
    grow(t);
    if (k === 'col') view.querySelectorAll(`textarea[data-f$="-${'abc'[c]}"]`).forEach(e => { e.previousElementSibling.textContent = t.value.trim() || THINGS[c]; });
    const go = $('n-go'), b = page() && study(page());
    if (go && b) go.disabled = !b[2];
    const p = page();
    if (p) view.querySelector('.n-note').classList.toggle('n-fresh', blank(p));
    if (p) { const now = linkList(p), box = $('n-links'); if (box && box.dataset.has !== now) { box.innerHTML = now; box.dataset.has = now; } }
    if (p && bare(p)) { if (!reading) next(p).forEach(([a,, on]) => { const b = view.querySelector(`#n-best [data-a=${a}]`); if (b) b.disabled = !on; }); }
  });
  let added = null; // the dash or number put there last: { t, from, n }
  document.addEventListener('beforeinput', e => {
    const t = e.target;
    if (e.inputType !== 'insertLineBreak' || e.isComposing || !e.cancelable || t.selectionStart !== t.selectionEnd || !t.matches?.('.n-note textarea, #e-desc, #l-desc')) return;
    const c = carry(t.value, t.selectionStart);
    if (!c) return;
    e.preventDefault();
    if (c.cut) t.setSelectionRange(t.selectionStart - c.cut, t.selectionStart);
    document.execCommand(c.cut ? 'delete' : 'insertText', false, c.add); // this way the phone's own undo still works
    added = c.add ? { t, from: t.selectionStart - c.add.length + 1, n: c.add.length - 1 } : null;
  });
  // Someone who types the dash themselves gets theirs, not two.
  document.addEventListener('input', e => {
    const { t, from, n } = added || {};
    if (!t || e.target !== t || e.isComposing) return;
    const own = t.value.slice(from + n, t.selectionStart);
    if (/^(?:[-*•]|\[[ xX]?\]|\d{1,3}[.)])\s$/.test(own)) { added = null; t.setSelectionRange(from, from + n); document.execCommand('delete'); t.setSelectionRange(from + own.length, from + own.length); }
    else if (own.length > 5 || t.selectionStart < from + n) added = null;
  });
  // Enter in the title goes on to the note.
  view.addEventListener('keydown', e => { if (e.target.id === 'n-text' && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); view.querySelectorAll('.n-note textarea')[1]?.focus(); } });

  // Enter goes on to the answer of a card, and at the end of a step to the next one. In the middle of a step it still starts a new line.
  view.addEventListener('keydown', e => {
    const t = e.target, [k, c] = (t.dataset?.f || '').split('-'), p = c && page();
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || !p || covered) return;
    if (p.kind === 'cards' && c === 'q') { e.preventDefault(); $(`n-${k}-a`).focus(); }
    if (p.kind !== 'steps' || c !== 'a' || t.selectionStart !== t.value.length) return;
    e.preventDefault();
    if ($(`n-${+k + 1}-a`)) $(`n-${+k + 1}-a`).focus(); else if (t.value.trim()) actions['note-more']();
  });
  // The three dots stay by whichever was used last, so nothing moves or goes as it's reached for.
  view.addEventListener('focusin', e => { const r = e.target.closest('.n-row'); if (r) { view.querySelector('.n-now')?.classList.remove('n-now'); r.classList.add('n-now'); } });

  const to = id => { A.render(); const e = $(id) || view.querySelector('h1'); e?.focus({ preventScroll: true }); e?.scrollIntoView({ block: 'nearest' }); };
  const start = () => { A.render(true); scrollTo(0, 0); };
  function openMap(id) { shut(); map = id; root.MindMap.go(id); start(); }
  function make(kind) {
    if (kind === 'map') return openMap('new');
    const now = Date.now();
    shut(); cur = A.newId(); draft = { id: cur, kind, text: '', made: now, touched: now, ...(kind === 'compare' && { cols: ['', ''] }) };
    start();
    // Straight to writing. The title can wait. At once, or a phone wouldn't bring up its keyboard.
    view.querySelectorAll('.n-note textarea')[1]?.focus({ preventScroll: true });
  }
  // The marked ones, then any with a day or a time in them, then the rest.
  const picks = p => {
    const all = thoughts(chosen(p)), first = new Set(thoughts(boxes(p))), when = x => { const r = root.When.parse(x.slice(0, 200), Date.now(), {}); return !!(r.due || r.at); };
    return all.map(x => [x, first.has(x) ? 0 : when(x) ? 1 : 2]).sort((a, b) => a[1] - b[1]).map(x => x[0]).slice(0, 200);
  };
  function pickLines() {
    const p = page() || draft, own = $('n-a'), [from, to] = own ? [own.selectionStart, own.selectionEnd] : [0, 0], said = own ? own.value.slice(from, to).trim() : '';
    // Words already picked out are the to-do.
    if (said && said.length <= 200 && !said.includes('\n')) { own.setSelectionRange(to, to); return A.todo(said); }
    const some = picks(p);
    const on = some.map(x => A.onList(x)), left = on.filter(x => !x).length;
    A.open(`<div class="stackup"><h1 tabindex="-1">Make a to-do</h1>${some.length ? `<ul class="n-lines">${some.map((x, k) => `<li><span>${A.esc(x.slice(0, 200))}</span>${on[k] ? '<small>On your list</small>' : `<button type="button" class="line" data-a="note-todo" data-k="${k}" aria-label="Add to my list: ${A.esc(x.slice(0, 80))}">Add</button>`}</li>`).join('')}</ul>` : '<p>Write something first, then pick a line here.</p>'}<div class="row"><button type="button" class="main" data-a="close">Done</button>${left > 2 ? '<button type="button" class="line" data-a="note-todos">Add all</button>' : ''}</div></div>`);
    sheet.querySelector('h1').focus();
  }
  function drop({ nid, kind }) {
    if (sheet.open) sheet.close();
    const inside = kind !== 'map' && cur === nid;
    if (kind !== 'map' && !all().some(p => p.id === nid)) { shut(); return start(); } // nothing in it yet
    if (inside) shut();
    if (kind === 'map') {
      const s = A.s(), some = L().onMap(s, nid).some(i => ['inbox', 'today', 'later'].includes(i.state));
      A.change(x => L().wipe(x, nid, false), some ? 'Map deleted. Its to-dos are still on your list' : 'Map deleted');
    } else A.change(s => remove(s, nid), 'Note deleted');
    (view.querySelector('.n-open') || $('n-new'))?.focus({ preventScroll: true });
  }
  // With speaking turned on, cards are read out too.
  const hear = side => { const r = page()?.rows?.[deal?.left[0]]; if (r && A.s().voice) root.Voice.say([r[side]]); };
  function swap(k, by) { sheet.close(); timed.clear(); write(p => { row(p, Math.max(k, k + by)); [p.rows[k], p.rows[k + by]] = [p.rows[k + by], p.rows[k]]; }); to(`n-dots-${k + by}`); }
  const actions = {
    'note-rest': () => { every = true; $('n-all').innerHTML = shownAs(entries()); document.querySelectorAll('.n-open')[FIRST_FEW]?.focus({ preventScroll: true }); },
    'note-new': () => make('page'), 'note-make': d => make(d.kind), 'note-drop': drop, 'note-lines': pickLines,
    'note-open': d => { A.here(); if (d.kind === 'map') return openMap(d.nid); shut(); cur = d.nid; start(); },
    'note-list': () => { shut(); start(); },
    'note-more': () => { let k; write(p => { k = Math.min(ROWS - 1, Math.max(1, (p.rows || []).length)); row(p, k); }); if (k === undefined) return; to(`n-${k}-${page()?.kind === 'steps' ? 'a' : 'q'}`); },
    'note-less': d => { sheet.close(); timed.clear(); const id = cur; A.change(s => { const p = structuredClone(page()); p.rows.splice(+d.k, 1); p.touched = Date.now(); draft = p; if (!blank(p)) put(s, p); else remove(s, id); }, 'Removed'); $('n-more')?.focus({ preventScroll: true }); },
    'note-up': d => swap(+d.k, -1), 'note-down': d => swap(+d.k, 1), 'note-when': d => { sheet.close(); timed.add(+d.k); to(`n-${d.k}-q`); },
    'note-menu': menu, 'note-row': d => rowMenu(+d.k), 'note-map': mapped,
    'note-read': () => { if (sheet.open) sheet.close(); read(); },
    'note-third': () => { sheet.close(); write(p => { p.cols = [...(p.cols || ['', '']), '']; }); to('n-col-2'); },
    'note-cover': () => { covered = !covered; shown.clear(); to('n-go'); }, 'note-show': d => { shown.add(+d.k); to(`n-${d.k}-a`); },
    'note-next': () => { shown.add(shown.size); to('n-next'); },
    'note-deal': () => { const left = ready(page()); deal = { left, of: left.length, up: false }; start(); hear('q'); },
    'note-turn': () => { deal.up = true; to('n-answer'); hear('a'); },
    'note-knew': () => { deal.left.shift(); deal.up = false; start(); hear('q'); }, 'note-again': () => { deal.left.push(deal.left.shift()); deal.up = false; start(); hear('q'); },
    'note-stop': () => { deal = null; to('n-go'); },
    'note-todo': d => { const x = picks(page() || draft)[+d.k], b = sheet.querySelector(`[data-a=note-todo][data-k="${d.k}"]`); if (!x || b.getAttribute('aria-disabled')) return; const made = A.todo(x), said = made?.length === 1 && A.day(made[0]) ? `Added for ${A.day(made[0])}` : 'Added'; b.textContent = said; b.setAttribute('aria-disabled', 'true'); b.setAttribute('aria-label', said); },
    // Everything that isn't on the list yet. Undo takes them all back.
    'note-todos': () => { const all = picks(page() || draft).filter(x => !A.onList(x)); sheet.close(); if (all.length) A.todos(all); }
  };
  root.Notes = { ...pure, actions, at: id => { map = id; }, screen, after, home: () => { shut(); find = ''; }, unfind: () => { find = ''; }, search, texts, inside: () => map !== null || !!cur, use: tools => { A = tools; } };
})(globalThis);
