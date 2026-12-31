// Recently deleted. What was deleted here can be put back for 30 days, after the Undo message has gone.
// Kept apart from the list, on this device only: it isn't synced or in a backup.
(root => {
  const KEY = 'just-this-binned', DAY = 864e5, KEEP = 30 * DAY, MOST = 100, ROOM = 2e5;
  const KINDS = ['items', 'pages', 'stickies', 'routines'];
  const all = e => KINDS.flatMap(k => e[k] || []);
  // What one change took away. Things deleted together stay together, such as a map with everything on it.
  function taken(was, now, at) {
    const out = { at };
    for (const k of KINDS) {
      const here = new Set((now[k] || []).map(x => x.id)), gone = (was[k] || []).filter(x => !here.has(x.id) && String(x.text || x.a || '').trim());
      if (gone.length) out[k] = structuredClone(gone);
    }
    return all(out).length ? out : null;
  }
  // The newest first, without what's old or back on the list (by Undo).
  function tidy(list, s, now) {
    const here = new Set(KINDS.flatMap(k => (s[k] || []).map(x => x.id)));
    return (Array.isArray(list) ? list : []).filter(e => e && Number.isFinite(e.at) && now - e.at < KEEP).map(e => {
      const out = { at: e.at };
      for (const k of KINDS) { const left = (Array.isArray(e[k]) ? e[k] : []).filter(x => x && typeof x.id === 'string' && !here.has(x.id)); if (left.length) out[k] = left; }
      return out;
    }).filter(e => all(e).length).sort((a, b) => b.at - a.at).slice(0, MOST);
  }
  // As much as fits in its share of the browser's space. The oldest go first.
  function fit(list) { let used = 0; return list.filter(e => (used += JSON.stringify(e).length) <= ROOM); }
  // Back under new names, because sync remembers the old ones as deleted. What they point at follows.
  function back(s, e, newId, now) {
    const to = new Map(all(e).map(x => [x.id, newId(now)])), here = new Set(s.items.map(i => i.id)), at = id => to.get(id) || (here.has(id) ? id : '');
    for (const k of KINDS) if (e[k]) s[k] = [...(s[k] || []), ...structuredClone(e[k]).map(x => {
      x.id = to.get(x.id);
      if (k !== 'items') return x;
      if (x.links) { x.links = x.links.filter(l => !l.to || at(l.to)).map(l => ({ ...l, to: l.to && at(l.to) })); if (!x.links.length) delete x.links; }
      if (x.of) x.of = at(x.of) || x.of;
      return { ...x, parent: at(x.parent), touched: now, state: x.state === 'today' ? 'later' : x.state, remind: x.remind > now ? x.remind : 0 };
    })];
    return [...to.values()];
  }
  const kind = (k, x) => k === 'pages' ? 'Note' : k === 'stickies' ? 'Sticky note' : k === 'routines' ? 'Routine' : x.list ? 'List' : x.hub ? 'Map' : x.state === 'note' ? 'Note' : 'To-do';
  // What to call it: the list or map itself, if there is one, or else the first thing.
  function label(e) {
    const [k] = KINDS.filter(k => e[k]), x = e.items?.find(i => i.list || i.hub) || e[k][0], n = all(e).length;
    return { text: String(x.text || x.a).split('\n')[0], kind: kind(e.items?.includes(x) ? 'items' : k, x), more: n - 1 };
  }
  const pure = { taken, tidy, fit, back, label };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  /* The page */
  let A;
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  const write = list => { try { if (list.length) localStorage.setItem(KEY, JSON.stringify(fit(list))); else localStorage.removeItem(KEY); } catch { /* no room: the list itself matters more */ } };
  const list = () => tidy(read(), A.s(), Date.now());
  function saw(was, now) { const e = taken(was, now, Date.now()); if (e) write([e, ...tidy(read(), now, Date.now())]); }
  const ago = at => { const n = Math.round((new Date().setHours(12, 0, 0, 0) - new Date(at).setHours(12, 0, 0, 0)) / DAY); return n < 1 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`; };
  function show(said = '') {
    const { esc } = A, has = list();
    A.open(`<div class="stackup"><h1 tabindex="-1" autofocus>Recently deleted</h1><p>${has.length ? 'Kept for 30 days, on this device.' : 'Nothing here. What you delete can be put back for 30 days.'}</p>
      ${has.length ? `<ul role="list" class="binned">${has.map((e, k) => { const { text, kind, more } = label(e), name = text.length > 80 ? `${text.slice(0, 79)}…` : text; return `<li class="row between"><span>${esc(name)}<small>${kind}${more ? ` and ${more} more` : ''}, deleted ${ago(e.at)}</small></span><button type="button" class="line" data-a="binned-back" data-k="${e.at}" id="bk-${k}" aria-label="Put back: ${esc(name)}">Put back</button></li>`; }).join('')}</ul>` : ''}
      <p id="said" role="status">${esc(said)}</p>
      <div class="row">${has.length ? '<button type="button" class="quiet" data-a="binned-clear">Clear these for good</button>' : ''}${A.out()}</div></div>`);
  }
  const actions = {
    binned: () => show(),
    'binned-back': d => {
      const has = list(), e = has.find(x => x.at === +d.k);
      if (!e) return show();
      A.change(s => back(s, e, A.newId, Date.now()));
      write(has.filter(x => x !== e));
      show(`Put back: ${label(e).text.slice(0, 60)}`);
    },
    'binned-clear': () => { write([]); show('Cleared'); }
  };
  root.Binned = { ...pure, saw, count: () => list().length, actions, use: tools => { A = tools; } };
})(globalThis);
