// Lists: each one can be opened and seen whole, in sections, with small steps and details in place. A list can also be only notes.
// A list is a note that things hang from, as topics always were: { list: 'do' | 'keep', secs: [{ id, text, shut? }], desc, ord }.
// What's in it has sec (which section), ord (its place, once it was moved or brought in) and desc. In a list of notes, each is state 'note' with kept: true,
// so it's never in Today, suggested, or reminded about.
(root => {
  const node = typeof module !== 'undefined' && module.exports, L = node ? require('./logic.js') : root.Logic;
  const OPEN = ['inbox', 'today', 'later'], NONE = 'none', open = i => OPEN.includes(i.state);
  const num = x => Number.isFinite(x) ? x : Infinity;
  const inOrder = all => all.map((x, k) => [x, k]).sort(([a, j], [b, k]) => (num(a.ord) === num(b.ord) ? 0 : num(a.ord) - num(b.ord)) || a.made - b.made || j - k).map(x => x[0]);

  // What hangs from what: { under: Map(list id or 'none' → what's at its top), kids: Map(id → what's under that) }.
  // Something under a finished to-do moves up, so it's never out of sight.
  function layout(s) {
    const by = new Map(s.items.map(i => [i.id, i])), parents = new Set(s.items.filter(i => i.state !== 'done').map(i => i.parent)), under = new Map(), kids = new Map();
    const shown = i => open(i) || (i.state === 'note' && !i.list && !i.hub && (i.kept || (!!i.parent && !parents.has(i.id))));
    const push = (m, k, i) => m.has(k) ? m.get(k).push(i) : m.set(k, [i]);
    for (const i of s.items) {
      if (!shown(i)) continue;
      let p = by.get(i.parent);
      for (let k = 0; p && !shown(p) && p.state !== 'note' && k < 99; k++) p = by.get(p.parent);
      if (p && p !== i && shown(p)) push(kids, p.id, i);
      else push(under, p && p !== i ? p.id : NONE, i);
    }
    // Leaf ideas on a map aren't to-dos, so a topic with nothing else isn't a list.
    for (const [id, all] of under) if (id !== NONE && !by.get(id).list && !all.some(i => open(i) || i.kept)) under.delete(id);
    return { by, under, kids };
  }
  const count = (at, all) => all.reduce((n, i) => n + (open(i) ? 1 : 0) + count(at, at.kids.get(i.id) || []), 0);
  // Every list: { id, text, keep, n, next, names }.
  function all(s) {
    const at = layout(s), ids = new Set([...s.items.filter(i => i.list && i.state === 'note').map(i => i.id), ...at.under.keys()]);
    ids.delete(NONE);
    const lists = [...ids].map(id => at.by.get(id)).sort((a, b) => (num(a.ord) === num(b.ord) ? 0 : num(a.ord) - num(b.ord)) || a.text.localeCompare(b.text)).map(i => {
      const mine = inOrder(at.under.get(i.id) || []), secs = (i.secs || []).filter(x => mine.some(m => m.sec === x.id));
      return { id: i.id, text: i.text, keep: i.list === 'keep', n: count(at, mine), next: mine.filter(x => open(x) && x.due).sort((a, b) => (a.due + (a.at || '99')).localeCompare(b.due + (b.at || '99')))[0] || null, names: (secs.length > 1 ? secs : mine).slice(0, 3).map(x => x.text) };
    });
    return { lists, none: count(at, at.under.get(NONE) || []) };
  }
  // One list: { id, item, keep, secs: [{ id, text, shut, items: [{ item, kids }] }] }. What's in no section comes first.
  function one(s, id) {
    const at = layout(s), item = id === NONE ? null : at.by.get(id);
    if (id !== NONE && (!item || item.state !== 'note' || !(item.list || at.under.has(id)))) return null;
    // To-dos go by date and then by how much they matter, inside each section. Notes stay in the order they were written.
    const keep = item?.list === 'keep', node = i => ({ item: i, kids: (keep ? inOrder(at.kids.get(i.id) || []) : L.sorted(at.kids.get(i.id) || [], 'hand')).map(node) }), mine = keep ? inOrder(at.under.get(id) || []) : L.sorted(at.under.get(id) || [], 'hand'), secs = item?.secs || [], known = new Set(secs.map(x => x.id));
    return { id, item, keep, secs: [{ id: '', text: '', items: mine.filter(i => !known.has(i.sec)).map(node) }, ...secs.map(x => ({ ...x, items: mine.filter(i => i.sec === x.id).map(node) }))] };
  }
  const flat = nodes => nodes.flatMap(n => [n.item, ...flat(n.kids)]);

  // Gives x a place at k among the others. Numbers as few of them as it can, so two devices rarely change the same things.
  function seat(others, k, x) {
    const a = others[k - 1], b = others[k];
    if ((!a || a.ord !== undefined) && (!b || b.ord !== undefined) && !(a && b && !(b.ord - a.ord > 1e-6))) x.ord = a && b ? (a.ord + b.ord) / 2 : a ? a.ord + 1 : b ? b.ord - 1 : 1;
    else [...others.slice(0, k), x, ...others.slice(k)].forEach((i, n) => i.ord = n + 1);
  }
  const own = (s, id) => { const i = L.get(s, id); if (i && !i.list) i.list = 'do'; return i; };
  const label = (t, n = 60) => String(t).replace(/\s+/g, ' ').trim().slice(0, n);
  function make(s, name, keep, now) {
    const [i] = L.add(s, 'x', now);
    Object.assign(i, { text: label(name) || 'New list', state: 'note', list: keep ? 'keep' : 'do' });
    const others = all(s).lists.map(l => L.get(s, l.id)).filter(x => x !== i);
    if (others.some(x => x.ord !== undefined)) seat(others, others.length, i);
    return i;
  }
  // Puts something in a section of the list it's in: just before another thing there, last for '', or wherever its date puts it if before is left out.
  function place(s, id, listId, sec, before, now) {
    const i = L.get(s, id), l = one(s, listId);
    if (!i || !l) return false;
    const to = l.secs.find(x => x.id === sec) || l.secs[0], others = to.items.map(n => n.item).filter(x => x !== i), k = others.findIndex(x => x.id === before);
    if (l.item) i.parent = l.id;
    if (to.id) i.sec = to.id; else delete i.sec;
    delete i.spot;
    if (l.keep) seat(others, k < 0 ? others.length : k, i);
    else if (before === undefined) delete i.hand;
    else L.between(i, 'hand', others[(k < 0 ? others.length : k) - 1], others[k]);
    i.touched = now;
    return true;
  }
  // Several at once, into a list, or out of every list (NONE). What belongs to another one that's going comes along with it. Returns how many moved.
  function placeAll(s, ids, listId, now) {
    const going = new Set(ids), to = listId === NONE ? '' : listId; let n = 0;
    if (to && !one(s, to)) return 0;
    for (const id of ids) {
      const i = L.get(s, id);
      if (!i || i === L.get(s, to) || i.parent && going.has(i.parent) || (i.parent || '') === to) continue;
      i.parent = to; for (const k of ['sec', 'ord', 'hand', 'spot']) delete i[k];
      i.touched = now; n++;
    }
    if (n) L.untangle(s);
    return n;
  }
  // One step up or down, and on into the next section at the end of one. Returns the name of the section it's in, or null if there's nowhere to go.
  function step(s, id, listId, dir, now) {
    const l = one(s, listId), at = l ? l.secs.findIndex(x => x.items.some(n => n.item.id === id)) : -1;
    if (at < 0) return null;
    const mine = l.secs[at].items.map(n => n.item.id), k = mine.indexOf(id), next = l.secs[at + dir];
    if (mine[k + dir]) place(s, id, listId, l.secs[at].id, mine[k + (dir > 0 ? 2 : -1)] || '', now);
    else if (next) place(s, id, listId, next.id, dir > 0 ? next.items[0]?.item.id || '' : '', now);
    else return null;
    return mine[k + dir] ? l.secs[at].text : next.text;
  }
  // Adds typed lines at the end of a section. In a list of notes the words are kept exactly as they are.
  function addTo(s, listId, sec, text, now, opts) {
    const l = one(s, listId);
    if (!l) return [];
    const made = l.keep ? L.add(s, text, now) : L.capture(s, text, now, {}, opts), last = l.secs.find(x => x.id === sec)?.items.at(-1)?.item;
    made.forEach((i, k) => {
      if (l.keep) Object.assign(i, { state: 'note', kept: true });
      if (i.parent && !l.keep) return; // "#work" says another list
      if (l.item) i.parent = l.id;
      if (sec) i.sec = sec;
      if (l.keep && last?.ord !== undefined) i.ord = last.ord + k + 1;
    });
    return made;
  }
  // Notes or to-dos. Days and times are kept, so changing back brings them back.
  function show(s, listId, keep, now) {
    const l = one(s, listId);
    if (!l?.item) return;
    l.item.list = keep ? 'keep' : 'do'; l.item.touched = now;
    for (const i of l.secs.flatMap(x => flat(x.items))) {
      if (keep && open(i)) { if (s.focus?.id === i.id) s.focus = null; L.move(s, i.id, 'note', now); i.kept = true; i.remind = 0; }
      else if (!keep && i.kept) { delete i.kept; L.move(s, i.id, 'inbox', now); }
    }
  }
  function addSec(s, listId, name, now) {
    const i = own(s, listId), text = label(name);
    if (!i || !text) return null;
    const sec = { id: L.newId(now), text };
    i.secs = [...(i.secs || []), sec]; i.touched = now;
    return sec;
  }
  function setSec(s, listId, sec, set) {
    const i = L.get(s, listId);
    if (i?.secs) i.secs = i.secs.map(x => { if (x.id !== sec) return x; const { shut, ...y } = { ...x, ...set }; return shut ? { ...y, shut: true } : y; });
  }
  function moveSec(s, listId, sec, dir) {
    const i = L.get(s, listId), k = i?.secs ? i.secs.findIndex(x => x.id === sec) : -1;
    if (k < 0 || !i.secs[k + dir]) return false;
    const all = [...i.secs];
    [all[k], all[k + dir]] = [all[k + dir], all[k]];
    i.secs = all;
    return true;
  }
  // What was in it stays in the list, unless it's to go too.
  function dropSec(s, listId, sec, too) {
    const l = one(s, listId), x = l?.secs.find(x => x.id === sec);
    if (!l?.item || !sec || !x) return;
    if (too) for (const i of flat(x.items)) L.remove(s, i.id);
    l.item.secs = l.item.secs.filter(y => y.id !== sec);
    if (!l.item.secs.length) delete l.item.secs;
  }
  function moveList(s, id, dir) {
    const mine = all(s).lists, me = mine.find(l => l.id === id), same = mine.filter(l => l.keep === me?.keep).map(l => L.get(s, l.id)), k = same.findIndex(i => i.id === id);
    if (k < 0 || !same[k + dir]) return false;
    seat(same.filter(i => i.id !== id), k + dir, same[k]);
    return true;
  }
  // The list and everything open in it. What's finished stays in Done. Returns how many things went with it.
  function drop(s, id) {
    const l = one(s, id), gone = l?.item ? l.secs.flatMap(x => flat(x.items)) : [];
    for (const i of gone) L.remove(s, i.id);
    if (l?.item) L.remove(s, id);
    return gone.length;
  }
  const pure = { NONE, all, one, flat, make, place, placeAll, step, addTo, show, addSec, setSec, moveSec, dropSec, moveList, drop };
  if (node) { module.exports = pure; return; }

  /* The page. A is what app.js lends. */
  const $ = id => document.getElementById(id), sheet = $('sheet'), wide = matchMedia('(min-width:1000px)');
  let A, at = 'today'; // what's open: 'today', 'soon', 'all', a list, or '' for the names of the lists
  const VIEWS = ['today', 'soon', 'all'], NAMES = { today: 'Today', soon: 'Upcoming', all: 'Everything' }, isView = id => VIEWS.includes(id);
  const DOTS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>';
  const esc = t => A.esc(t), now = () => Date.now();
  const nameOf = id => isView(id) ? NAMES[id] : id === NONE ? 'Not in a list' : L.get(A.s(), id)?.text || '';
  const first = lists => lists.find(l => !l.keep) || lists[0];
  // The open one. On a wide page there's always one beside the names.
  function current() {
    const s = A.s();
    if (at && !isView(at) && !one(s, at)) at = '';
    return at || (wide.matches ? first(all(s).lists)?.id || (all(s).none ? NONE : '') : '');
  }
  const tabs = () => `<div class="due" role="group" aria-label="What to show">${[['today', 'Today'], ['soon', 'Upcoming'], ['lists', 'Lists']].map(([k, name]) => `<button id="as-${k}" data-a="as" data-k="${k}" aria-pressed="${k === 'lists' ? at !== 'today' && at !== 'soon' : at === k}">${name}</button>`).join('')}</div>`;

  // Only names, and how many are waiting. What's in them is one tap away.
  function names(cur) {
    const { lists, none } = all(A.s());
    const row = l => `<li><button class="lrow" id="l-${esc(l.id)}" data-a="list" data-k="${esc(l.id)}"${cur === l.id ? ' aria-current="true"' : ''}><b>${esc(l.text)}</b>${l.n ? `<small>${l.n}<span class="sr"> to do</span></small>` : ''}</button></li>`;
    const todo = lists.filter(l => !l.keep), part = (title, some, sr) => some.length ? `<section class="list lnames"><h2${sr ? ' class="sr"' : ''}>${title}</h2><ul role="list">${some.map(row).join('')}</ul></section>` : '';
    if (none) todo.push({ id: NONE, text: nameOf(NONE), n: none });
    return `${part('To do', todo, true)}${part('Notes', lists.filter(l => l.keep).map(l => ({ ...l, n: 0 })))}
      <section class="list lmore">${lists.length ? '' : '<p>A list for each part of your life, or for things you only want to keep.</p>'}<div class="tools"><button class="quiet" id="l-new" data-a="listnew" aria-haspopup="dialog">New list</button>${A.s().items.filter(i => ['inbox', 'today', 'later'].includes(i.state)).length > 5 ? '<button class="quiet" id="l-find" data-a="seek">Find</button>' : ''}<button class="quiet" id="l-all" data-a="list" data-k="all"${cur === 'all' ? ' aria-current="true"' : ''}>Everything</button>${lists.length ? '' : '<button class="quiet" data-a="moving">From Todoist</button>'}</div></section>`;
  }
  // Small steps and smaller to-dos, under what they belong to.
  function under(n) {
    const i = n.item, id = esc(i.id), steps = L.stepsOf(i);
    if (!steps.length && !n.kids.length) return '';
    const step = (x, k) => i.state === 'note' ? `<li><i class="dot" aria-hidden="true"></i><span>${esc(x.text)}</span></li>` : `<li><button class="lstep" role="checkbox" aria-checked="${x.done}" id="ls-${id}-${k}" data-a="lstep" data-id="${id}" data-n="${k}"><i aria-hidden="true"></i><span>${esc(x.text)}</span></button></li>`;
    const kid = x => { const j = x.item, sub = A.under(j, 'list', false); return `<li>${j.state === 'note' ? '<i class="dot" aria-hidden="true"></i>' : `<button class="tick" id="t-${esc(j.id)}" data-a="finish" data-id="${esc(j.id)}" aria-label="Done: ${esc(j.text)}"></button>`}<button class="item" id="o-${esc(j.id)}" data-a="edit" data-id="${esc(j.id)}">${esc(j.text)}${sub ? `<small>${sub}</small>` : ''}${details(j)}</button></li>${under(x)}`; };
    return `<li class="lsub"><ul role="list">${steps.map(step).join('')}${n.kids.map(kid).join('')}</ul></li>`;
  }
  const details = i => i.desc ? `<small class="desc">${A.links(i.desc)}</small>` : '';
  const kept = i => `<li class="todo keep" data-id="${esc(i.id)}"><i class="dot" aria-hidden="true"></i><button class="item" id="o-${esc(i.id)}" data-a="edit" data-id="${esc(i.id)}" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown">${A.linked(i)}${details(i)}</button>${A.bin(i)}</li>`;
  const rows = x => `<ul role="list">${x.items.map(n => (n.item.state === 'note' ? kept(n.item) : A.row(n.item, 'list', details(n.item))) + under(n)).join('')}</ul>`;
  const adder = (l, x) => { const to = x.text || nameOf(l.id); return `<form class="ladd" data-sec="${esc(x.id)}"><label class="sr" for="la-${esc(x.id)}">Add to ${esc(to)}</label><input id="la-${esc(x.id)}" placeholder="${x.text ? 'Add…' : `Add to ${esc(to)}…`}" autocomplete="off" enterkeyhint="done"></form>`; };
  function inside(l) {
    const adds = x => l.id === NONE ? '' : adder(l, x);
    return l.secs.map(x => !x.id
      ? `<section class="list lsec" data-group=""><h2 class="sr">${esc(nameOf(l.id))}</h2>${rows(x)}${adds(x)}</section>`
      : `<section class="list lsec fold" data-group="${esc(x.id)}"><details data-sec="${esc(x.id)}"${x.shut ? '' : ' open'}><summary id="f-${esc(x.id)}"><span><h2>${esc(x.text)}</h2>${x.items.length ? `<span class="n">${x.items.length}</span>` : ''}</span></summary>${rows(x)}${adds(x)}</details><button class="ldots" id="sm-${esc(x.id)}" data-a="sec" data-k="${esc(x.id)}" aria-haspopup="dialog" aria-label="Change the section ${esc(x.text)}">${DOTS}</button></section>`).join('')
      + (l.item ? '<section class="list"><button class="quiet" id="sec-new" data-a="secnew" aria-haspopup="dialog">Add a section</button></section>' : '');
  }
  // For Today, Upcoming and Everything, app.js gives what's in them: { html, acts, sub }.
  function page(body) {
    const cur = current(), l = cur && !isView(cur) && one(A.s(), cur);
    const about = l?.item?.desc ? `<p class="desc">${esc(l.item.desc)}</p>` : '', more = l ? `<button class="quiet" id="l-more" data-a="${l.item ? 'listmenu' : 'select'}"${l.item ? ' aria-haspopup="dialog"' : ''}>${l.item ? 'More' : 'Select'}</button>` : '';
    const top = (name, acts, sub = '') => `<section class="list lhead"><div class="lbar"><h2>${esc(name)}</h2><span class="h-acts">${acts}</span></div>${sub}</section>`;
    if (wide.matches && !body) return `${A.strip('To do', '')}<div class="ltwo"><div class="lside"><section class="list">${tabs()}</section>${names(cur)}</div>${l ? `<div id="found">${top(nameOf(cur), more, about)}${inside(l)}</div>` : ''}</div>`;
    if (l) return `${A.strip(esc(nameOf(cur)), '')}<section class="list lhead"><div class="lbar"><button class="quiet" id="l-back" data-a="listback">All lists</button>${more}</div>${about}</section><div id="found">${inside(l)}</div>`;
    return `${A.strip(body && cur === 'all' ? 'Everything' : 'To do', body?.sub || '')}<section class="list ltabs${cur === 'soon' ? ' bwide' : ''}">${tabs()}${body?.acts ? `<span class="h-acts">${body.acts}</span>` : ''}</section>${body ? body.html : names('')}`;
  }

  /* Sheets */
  const moved = l => !!l && !l.keep && l.secs.some(x => x.items.some(n => n.item.hand));
  const kinds = keep => `<div class="due lkind" role="radiogroup" aria-label="What it's for">${[['do', 'To do'], ['keep', 'Notes']].map(([k, name]) => `<label><input type="radio" name="kind" value="${k}"${(k === 'keep') === keep ? ' checked' : ''}><span>${name}</span></label>`).join('')}</div><p class="soft">Notes have no circles to tick, and stay out of Today and reminders.</p>`;
  function menu() {
    const l = one(A.s(), current());
    if (!l?.item) return;
    A.open(`<form id="listform" class="stackup"><h1 class="sr" tabindex="-1" autofocus>Change this list</h1><label>Name<input id="l-name" maxlength="60" value="${esc(l.item.text)}" autocomplete="off"></label><label>Details<textarea id="l-desc" rows="2" maxlength="8000" placeholder="If you want">${esc(l.item.desc || '')}</textarea></label>${kinds(l.keep)}
      <div class="ways"><button type="button" data-a="select">Select several<small>To move or delete them together</small></button>${moved(l) ? '<button type="button" data-a="bydate">Sort by date again<small>What you moved by hand goes back in order</small></button>' : ''}<button type="button" data-a="listdrop">Delete this list<small>And what’s in it. You can undo it.</small></button></div>
      <div class="row"><button class="main">Save</button><button type="button" class="line" data-a="close">Cancel</button><button type="button" class="quiet" data-a="listmove" data-k="-1">Move up</button><button type="button" class="quiet" data-a="listmove" data-k="1">Move down</button></div></form>`);
  }
  function section(id) {
    const l = one(A.s(), current()), k = l ? l.secs.findIndex(x => x.id === id) : -1, x = l?.secs[k], n = x?.items.length;
    if (!l?.item || (id && k < 1)) return;
    A.open(`<form id="secform" data-sec="${esc(id || '')}" class="stackup"><h1 tabindex="-1">${id ? 'Section' : 'New section'}</h1><label>Name<input id="sec-name" maxlength="60" value="${esc(x && id ? x.text : '')}" autocomplete="off"></label>
      <div class="row"><button class="main">${id ? 'Save' : 'Add'}</button><button type="button" class="line" data-a="close">Cancel</button>${id ? `<button type="button" class="quiet" data-a="secmove" data-k="-1"${k > 1 ? '' : ' disabled'}>Move up</button><button type="button" class="quiet" data-a="secmove" data-k="1"${k < l.secs.length - 1 ? '' : ' disabled'}>Move down</button>` : ''}</div>
      ${id ? `<div class="ways"><button type="button" data-a="secdrop">Delete the section${n ? '<small>What’s in it stays in the list</small>' : ''}</button>${n ? `<button type="button" data-a="secdrop" data-k="too">Delete it and the ${n === 1 ? 'one thing' : `${n} things`} in it<small>You can undo it</small></button>` : ''}</div>` : ''}</form>`);
    if (!id) $('sec-name').focus(); else sheet.querySelector('h1').focus();
  }
  const secOf = () => $('secform')?.dataset.sec;
  const actions = {
    as: d => { A.leave(); at = d.k === 'lists' ? '' : d.k; A.toast(''); A.render(); $(`as-${d.k}`)?.focus({ preventScroll: true }); },
    list: d => { A.leave(); at = d.k; A.toast(''); A.render(!wide.matches); if (!wide.matches) scrollTo(0, 0); },
    listback: () => { const was = at; at = ''; A.render(true); scrollTo(0, 0); $(`l-${was}`)?.focus({ preventScroll: true }); $(`l-${was}`)?.scrollIntoView({ block: 'nearest' }); },
    listnew: () => { A.open(`<form id="listform" class="stackup" data-new="1"><h1 tabindex="-1">New list</h1><label>Name<input id="l-name" maxlength="60" autocomplete="off" placeholder="Apartment"></label>${kinds(false)}<div class="row"><button class="main">Add</button><button type="button" class="line" data-a="close">Cancel</button></div></form>`); $('l-name').focus(); },
    listmenu: menu,
    listmove: d => { const id = current(); let went; A.change(s => { went = moveList(s, id, +d.k); }, () => went ? 'Moved' : `Already ${d.k < 0 ? 'first' : 'last'}`); },
    listdrop: () => { const id = current(), name = nameOf(id); let n = 0; sheet.close(); at = ''; A.change(s => { n = drop(s, id); }, () => n ? `Deleted ${A.cut(name)} and ${n === 1 ? 'one thing' : `${n} things`}` : `Deleted ${A.cut(name)}`, 20000); },
    sec: d => section(d.k), secnew: () => section(''),
    secmove: d => { const sec = secOf(), id = current(), typed = $('sec-name').value; A.change(s => { moveSec(s, id, sec, +d.k); }, 'Moved'); section(sec); $('sec-name').value = typed; sheet.querySelector(`[data-a=secmove][data-k="${d.k}"]:enabled`)?.focus(); },
    secdrop: d => { const sec = secOf(), id = current(); sheet.close(); A.change(s => dropSec(s, id, sec, d.k === 'too'), 'Section deleted', 20000); },
    lstep: d => { A.change(s => { const i = L.get(s, d.id), n = +d.n; L.setSteps(i, L.stepsOf(i).map((x, k) => k === n ? { ...x, done: !x.done } : x)); i.touched = now(); }); }
  };
  document.addEventListener('submit', e => {
    const f = e.target;
    if (f.matches('.ladd')) {
      const box = f.querySelector('input'), text = box.dataset.many || box.value, id = current(), sec = f.dataset.sec;
      if (!text.trim()) return;
      if (f.dataset.day) return A.onto(f.dataset.day, text, box.id);
      box.value = '';
      let made = [];
      A.change(s => { made = addTo(s, id, sec, text, now(), { each: true, dmy: A.dmy }); A.alarm(made.filter(open)); }, () => {
        // "#work" sends it to another list. Without a word, it would seem to be gone.
        const away = made.filter(i => i.parent && i.parent !== id), [to] = away;
        return !to ? '' : away.some(i => i.parent !== to.parent) ? 'Added to other lists' : `Added to ${A.cut(nameOf(to.parent))}`;
      });
      A.play('add');
      const next = $(`la-${sec}`); next?.focus({ preventScroll: true }); next?.scrollIntoView({ block: 'nearest' });
    } else if (f.id === 'listform') {
      const name = $('l-name').value, keep = f.elements.kind.value === 'keep', desc = $('l-desc')?.value.trim(), id = current(), fresh = !!f.dataset.new;
      if (!name.trim()) return $('l-name').focus();
      sheet.close();
      A.change(s => {
        if (fresh) { at = make(s, name, keep, now()).id; return; }
        const i = own(s, id);
        i.text = label(name); i.touched = now();
        if (desc) i.desc = desc; else delete i.desc;
        if ((i.list === 'keep') !== keep) show(s, id, keep, now());
      }, fresh ? 'List added' : 'Saved');
      if (fresh) { scrollTo(0, 0); $('la-')?.focus({ preventScroll: true }); }
    } else if (f.id === 'secform') {
      const name = $('sec-name').value, sec = f.dataset.sec, id = current();
      if (!name.trim()) return $('sec-name').focus();
      sheet.close();
      let made;
      A.change(s => { if (sec) setSec(s, id, sec, { text: label(name) }); else made = addSec(s, id, name, now()); }, sec ? 'Saved' : 'Section added');
      if (made) $(`la-${made.id}`)?.focus();
    }
  });
  // Folding is remembered. The page opens some by itself, which isn't a change.
  document.addEventListener('toggle', e => {
    const sec = e.target.dataset?.sec, id = sec && current(), x = sec && L.get(A.s(), id)?.secs?.find(x => x.id === sec);
    if (x && !!x.shut === e.target.open && !A.busy()) { setSec(A.s(), id, sec, { shut: !e.target.open }); A.save(); }
  }, true);
  wide.addEventListener('change', () => { if (A?.here() && !sheet.open) A.render(); });
  // Forgets what was moved by hand in the open list.
  function byDate() { const id = current(); if (sheet.open) sheet.close(); A.change(s => { for (const i of one(s, id).secs.flatMap(x => flat(x.items))) delete i.hand; }, 'Sorted by date'); }
  root.Lists = { ...pure, byDate, actions, page, tabs, use: tools => { A = tools; }, on: () => !isView(at), view: () => isView(at) ? at : '', to: k => { at = k; }, enter: () => { at = ''; }, inside: () => !!at && !isView(at), back: () => actions.listback({}), home: () => { at = 'today'; }, current: () => isView(at) ? '' : current(),
    groups: () => { const l = one(A.s(), current()); return l ? l.secs.map(x => ({ key: x.id, title: x.text || nameOf(l.id), items: flat(x.items) })).filter(g => g.items.length) : []; } };
})(globalThis);
