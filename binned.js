// Recently deleted. What was deleted here can be put back for 30 days, after the Undo message has gone.
// Kept apart from the list, on this device only: it isn't synced or in a backup.
(root => {
  const KEY = 'just-this-binned', DAY = 864e5, KEEP = 30 * DAY, MOST = 100, ROOM = 5e5;
  const KINDS = ['items', 'pages', 'stickies', 'routines'];
  const all = e => KINDS.flatMap(k => e[k] || []);
  // What one change took away. Things deleted together stay together, such as a map with everything on it.
  function taken(was, now, at) {
    const out = { at }, due = (s, id) => (s.items || []).find(i => i.id === id)?.due;
    // One of a repeat that wasn't done after all: its finished copy goes as the repeat takes that date back. Nothing was deleted.
    const undone = x => x.state === 'done' && !!x.of && due(now, x.of) === x.due && due(was, x.of) !== x.due;
    for (const k of KINDS) {
      const here = new Set((now[k] || []).map(x => x.id)), gone = (was[k] || []).filter(x => !here.has(x.id) && !undone(x) && String(x.text || x.a || '').trim());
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
  // As much as fits in its share of the browser's space. The oldest go first, and one too big to keep doesn't push out the rest.
  function fit(list) { let used = 0; return list.filter(e => { const n = JSON.stringify(e).length; if (used + n > ROOM) return false; used += n; return true; }); }
  // Back under the names they had, so that bringing in the same Todoist file again finds them. Sync goes by the latest change, so they stay back.
  function back(s, e, now) {
    const ids = new Set(all(e).map(x => x.id)), here = new Set(s.items.map(i => i.id)), at = id => ids.has(id) || here.has(id) ? id : '';
    for (const k of KINDS) if (e[k]) s[k] = [...(s[k] || []), ...structuredClone(e[k]).map(x => {
      if (k !== 'items') return x;
      if (x.links) { x.links = x.links.filter(l => !l.to || at(l.to)); if (!x.links.length) delete x.links; }
      return { ...x, parent: at(x.parent), touched: now, state: x.state === 'today' ? 'later' : x.state, remind: x.remind > now ? x.remind : 0 };
    })];
    if (s.gone) { s.gone = s.gone.filter(id => !ids.has(id)); if (!s.gone.length) delete s.gone; }
  }
  const holds = (e, x) => x.state === 'note' && e.items.some(c => c.parent === x.id); // a list from before lists had a mark of their own
  const kind = (k, x) => k === 'pages' ? 'Note' : k === 'stickies' ? 'Sticky note' : k === 'routines' ? 'Routine' : x.list ? 'List' : x.hub ? 'Map' : x.state === 'note' ? 'Note' : 'To-do';
  // What to call it: the list or map itself, if there is one, or else the first thing.
  function label(e) {
    const [k] = KINDS.filter(k => e[k]), x = e.items?.find(i => i.list || i.hub) || e.items?.find(i => holds(e, i)) || e[k][0], n = all(e).length;
    return { text: String(x.text || x.a).split('\n')[0], kind: e.items?.includes(x) && !x.hub && holds(e, x) ? 'List' : kind(e.items?.includes(x) ? 'items' : k, x), more: n - 1 };
  }
  const pure = { taken, tidy, fit, back, label };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  /* The page */
  let A;
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  const write = list => { try { if (list.length) localStorage.setItem(KEY, JSON.stringify(fit(list))); else localStorage.removeItem(KEY); } catch { /* no room: the list itself matters more */ } };
  const list = () => tidy(read(), A.s(), Date.now());
  function saw(was, now) { const e = taken(was, now, Date.now()); if (e) write([e, ...tidy(read(), was, Date.now())]); } // by the list as it was: something deleted, undone and deleted again is there once
  const ago = at => { const n = Math.round((new Date().setHours(12, 0, 0, 0) - new Date(at).setHours(12, 0, 0, 0)) / DAY); return n < 1 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`; };
  // The way in, on Done and Notes. In Notes only for what was kept there.
  // For a search: how many of the deleted have these words.
  const among = fits => {
    const n = list().filter(e => all(e).some(x => fits([x.text, x.a, x.desc, x.body].filter(v => typeof v === 'string').join('\n')))).length;
    return n ? `<section class="list"><p>${n === 1 ? 'One match was deleted.' : `${n} matches were deleted.`}</p><button type="button" class="quiet flush" data-a="binned">Recently deleted</button></section>` : '';
  };
  const link = (notes = false) => list().some(e => !notes || e.pages || e.items?.some(i => i.hub)) ? '<section class="list"><button type="button" class="quiet flush" data-a="binned">Recently deleted</button></section>' : '';
  function show(said = '') {
    const { esc } = A, has = list();
    A.open(`<div class="stackup"><h1 tabindex="-1" autofocus>Recently deleted</h1><p>${has.length ? 'Kept for 30 days, on this device.' : 'Nothing here. What you delete can be put back for 30 days.'}</p>
      ${has.length ? `<ul role="list" class="binned">${has.map((e, k) => { const { text, kind, more } = label(e), name = text.length > 80 ? `${text.slice(0, 79)}…` : text; return `<li class="row between"><span>${esc(name)}<small>${kind}${more ? ` and ${more} more` : ''}, deleted ${ago(e.at)}</small></span><button type="button" class="line" data-a="binned-back" data-k="${e.at}" id="bk-${k}" aria-label="Put back: ${esc(name)}">Put back</button></li>`; }).join('')}</ul>` : ''}
      <p id="said" role="status">${esc(said)}</p>
      <div class="row">${has.length ? '<button type="button" class="quiet" data-a="binned-clear" id="bk-clear">Clear these for good</button>' : ''}${A.out()}</div></div>`);
  }
  const actions = {
    binned: () => show(),
    'binned-back': d => {
      const has = list(), e = has.find(x => x.at === +d.k);
      if (!e) return show();
      A.change(s => back(s, e, Date.now()));
      write(has.filter(x => x !== e));
      show(`Put back: ${label(e).text.slice(0, 60)}`);
    },
    // There's no way back from this one, so it takes two.
    'binned-clear': () => {
      const b = document.getElementById('bk-clear'), n = list().length;
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = `Yes, clear ${n === 1 ? 'it' : `all ${n}`}`; document.getElementById('said').textContent = 'This can’t be undone.'; return; }
      write([]); show('Cleared');
    }
  };
  root.Binned = { ...pure, saw, link, among, actions, use: tools => { A = tools; } };
})(globalThis);
