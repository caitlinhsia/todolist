// Mind maps: each has a middle, with coloured branches spreading out from it. They all share one big sheet, side by side or
// overlapping. The first map's middle is ''; the others are notes marked `hub`. A topic is a note; anything can sit
// under anything else through its `parent`. It lays itself out, and anything dragged stays where it was put (`spot`).
(root => {
  /* The tree and its layout: no page code, so it can be tested. */
  const isTask = i => i.state !== 'note' && i.state !== 'done';
  // { topics: [{ item, kids, colour }], hubs: [{ item, kids }], loose: [items] }. topics are the first map's. Missing parents and loops are treated as no parent.
  // slots: each topic's own number, for its colour and its side, so nothing swaps about when others come and go.
  function tree(items, { done = false, slots = {} } = {}) {
    const by = new Map(items.map(i => [i.id, i])), up = new Map();
    for (const i of items) {
      let p = by.has(i.parent) ? i.parent : '';
      for (let at = p, seen = new Set([i.id]); at; at = by.get(at)?.parent) { if (seen.has(at)) { p = ''; break; } seen.add(at); }
      up.set(i.id, p);
    }
    const kids = new Map();
    for (const i of [...items].sort((a, b) => a.made - b.made || (a.id < b.id ? -1 : 1))) { const p = up.get(i.id); kids.set(p, [...(kids.get(p) || []), i]); }
    const node = i => ({ item: i, kids: (kids.get(i.id) || []).map(node).filter(Boolean) });
    // A finished thing stays only while something unfinished hangs from it.
    const prune = n => { n.kids = n.kids.map(prune).filter(Boolean); return n.item.state === 'done' && !done && !n.kids.length ? null : n; };
    const topics = [], loose = [], hubs = [];
    for (const i of kids.get('') || []) {
      if (i.hub && i.state === 'note') { hubs.push({ item: i, kids: node(i).kids.map(prune).filter(Boolean) }); continue; }
      const n = prune(node(i));
      if (!n) continue;
      if (i.state === 'note' || i.onmap || n.kids.length) topics.push(n);
      else if (isTask(i)) loose.push(i);
    }
    [topics, ...hubs.map(m => m.kids)].forEach((tops, m) => {
      const used = new Set();
      for (const n of tops) { const k = slots[n.item.id]; if (used.has(k)) delete slots[n.item.id]; else if (k !== undefined) used.add(k); }
      for (const n of tops) { slots[n.item.id] ??= spare(used); used.add(n.slot = slots[n.item.id]); n.colour = (n.slot + m * 2) % 6; }
      tops.sort((a, b) => a.slot - b.slot);
    });
    return { topics, hubs, loose };
  }
  const spare = used => { let k = 0; while (used.has(k)) k++; return k; };
  // Everything under a thing, nearest first, finished or not.
  function under(items, id) {
    const out = [], seen = new Set([id]);
    for (let next = [id]; next.length;) { next = items.filter(i => next.includes(i.parent) && !seen.has(i.id)).map(i => i.id); next.forEach(x => { seen.add(x); out.push(x); }); }
    return out;
  }
  // One map. size(id) gives { w, h }; `hub` is its middle, whose centre is always 0,0. Returns { at: { id: { x, y, w, h, dir } }, lines, x, y, w, h }.
  // Wide: branches fan out to both sides. Narrow: they go up and down from the middle, so a phone can show them.
  function layout(topics, size, { wide = true, closed = new Set(), hub: core = '', gx = 44, gy = 12 } = {}) {
    const at = {}, lines = [], c = size(core), hub = at[core] = { x: -c.w / 2, y: -c.h / 2, ...c, dir: 1 }, mid = b => [b.x + b.w / 2, b.y + b.h / 2];
    const shown = n => closed.has(n.item.id) ? [] : n.kids, spot = n => n.item.spot?.[wide ? 'w' : 'n'], auto = n => shown(n).filter(k => !spot(k)), set = n => shown(n).filter(spot);
    const id = n => n.item.id, sum = (a, gap) => a.reduce((t, k) => t + k + gap, -gap);
    // A thick line from the middle, thinning as it goes.
    const branch = (n, x, y) => {
      const d = x < 0 ? -1 : 1, a = wide ? [x * .22, y * .78] : [0, y * .6], b = wide ? [x - d * Math.min(60, Math.abs(x) * .5), y] : [0, y];
      const side = (px, py, r) => { const l = Math.hypot(px, py) || 1; return [-py / l * r, px / l * r]; };
      const [sx, sy] = side(...a, 6), [mx, my] = side(b[0] - a[0] || a[0], b[1] - a[1] || a[1], 3.6), [ex, ey] = side(x - b[0], y - b[1], 1.8);
      lines.push({ id: id(n), fill: true, d: `M${sx} ${sy}C${a[0] + mx} ${a[1] + my} ${b[0] + mx} ${b[1] + my} ${x + ex} ${y + ey}L${x - ex} ${y - ey}C${b[0] - mx} ${b[1] - my} ${a[0] - mx} ${a[1] - my} ${-sx} ${-sy}Z` });
    };
    // Smaller things sit on their line. It leaves a topic from its side, and other things from the end of their own line.
    const twig = (n, from, top) => {
      const b = at[id(n)], d = b.dir, x2 = d > 0 ? b.x : b.x + b.w, y2 = b.y + b.h - 1;
      if (wide || spot(n)) {
        const x1 = d > 0 ? from.x + from.w : from.x, y1 = top ? from.y + from.h / 2 : from.y + from.h - 1, k = Math.max(14, Math.abs(x2 - x1) * .55) * d;
        lines.push({ id: id(n), d: `M${x1} ${y1}C${x1 + k} ${y1} ${x2 - k} ${y2} ${x2} ${y2}` });
      } else {
        const x1 = (d > 0 ? from.x : from.x + from.w) + d * (top ? 16 : 1), y1 = top ? from.y + from.h / 2 : from.y + from.h - 1;
        lines.push({ id: id(n), d: `M${x1} ${y1}C${x1} ${y2} ${x1} ${y2} ${x2} ${y2}` });
      }
    };
    const tall = n => n.tall = Math.max(size(id(n)).h, sum(auto(n).map(tall), gy));
    // Wide: what hangs from a thing is stacked beside it, level with its middle.
    const beside = (n, top) => {
      const b = at[id(n)], ks = auto(n);
      let y = b.y + b.h / 2 - sum(ks.map(k => k.tall), gy) / 2;
      for (const k of ks) { const s = size(id(k)); at[id(k)] = { x: b.dir > 0 ? b.x + b.w + gx : b.x - gx - s.w, y: y + (k.tall - s.h) / 2, ...s, dir: b.dir }; twig(k, b, top); beside(k); y += k.tall + gy; }
      placed(n, top);
    };
    // Narrow: it runs on from it, away from the middle, a little further in each time. Gives back where it ended.
    const along = (n, y, way, top) => {
      const b = at[id(n)];
      for (const k of auto(n)) {
        const s = size(id(k)), step = top ? 30 : 20;
        at[id(k)] = { x: b.dir > 0 ? b.x + step : b.x + b.w - step - s.w, y: way > 0 ? y + gy : y - gy - s.h, ...s, dir: b.dir };
        twig(k, b, top);
        y = along(k, way > 0 ? y + gy + s.h : y - gy - s.h, way);
      }
      placed(n, top);
      return y;
    };
    const grow = (n, way, top) => { const b = at[id(n)]; if (wide) { tall(n); beside(n, top); } else along(n, way > 0 ? b.y + b.h : b.y, way, top); };
    // Whatever was dragged somewhere stays there, that far from what it hangs from, and its own things follow.
    const put = (k, from, top) => {
      const s = size(id(k)), [px, py] = mid(from), [dx, dy] = spot(k);
      at[id(k)] = { x: px + dx - s.w / 2, y: py + dy - s.h / 2, ...s, dir: dx < 0 ? -1 : 1 };
      top ? branch(k, dx, dy) : twig(k, from, from.top);
      grow(k, dy < 0 ? -1 : 1, top);
    };
    const placed = (n, top) => set(n).forEach(k => put(k, { ...at[id(n)], top }));

    const free = topics.filter(n => !spot(n));
    if (wide) {
      const sides = [[1, []], [-1, []]], high = side => sum(side.map(n => n.tall), gy * 3);
      for (const n of free) { tall(n); sides[n.slot % 2][1].push(n); }
      for (const [dir, side] of sides) {
        const all = high(side);
        let y = -all / 2;
        for (const n of side) {
          // The nearer the top or bottom, the closer in it can come, so the branches fan out all round.
          const s = size(id(n)), cy = y + n.tall / 2, t = all ? Math.min(1, Math.abs(cy) / (all / 2 + 30)) : 0, clear = Math.max(y, -(y + n.tall)) > c.h / 2 + 16;
          const x = (clear ? 34 : c.w / 2 + 46) + 64 * Math.sqrt(1 - t * t);
          at[id(n)] = { x: dir > 0 ? x : -x - s.w, y: cy - s.h / 2, ...s, dir };
          branch(n, ...mid(at[id(n)]));
          beside(n, true);
          y += n.tall + gy * 3;
        }
      }
    } else {
      // Four corners round the middle, then whichever has most room.
      const ends = [[1, -1], [-1, 1], [-1, -1], [1, 1]].map(([dir, way]) => ({ dir, way, y: way * (c.h / 2 + 26) }));
      for (const n of free) {
        const e = ends[n.slot] || ends.reduce((a, b) => Math.abs(b.y) < Math.abs(a.y) ? b : a), s = size(id(n));
        const b = at[id(n)] = { x: e.dir > 0 ? 14 : -14 - s.w, y: e.way > 0 ? e.y : e.y - s.h, ...s, dir: e.dir };
        branch(n, ...mid(b));
        e.y = along(n, e.way > 0 ? b.y + b.h : b.y, e.way, true) + e.way * gy * 2.5;
      }
    }
    topics.filter(spot).forEach(n => put(n, hub, true));
    const b = Object.values(at), x0 = Math.min(...b.map(p => p.x)), y0 = Math.min(...b.map(p => p.y));
    return { at, lines, x: x0, y: y0, w: Math.max(...b.map(p => p.x + p.w)) - x0, h: Math.max(...b.map(p => p.y + p.h)) - y0 };
  }
  // Every map on one sheet: [{ id, item, kids }]. A new one goes beside the others (below, on a phone) until it's dragged somewhere.
  function sheet(maps, size, { wide = true, closed } = {}) {
    const at = {}, lines = [], each = {};
    let end = null;
    for (const m of maps) {
      const one = layout(m.kids, size, { wide, closed, hub: m.id }), spot = m.item?.spot?.[wide ? 'w' : 'n'];
      const [dx, dy] = spot || (end === null || !m.id ? [0, 0] : wide ? [end + 70 - one.x, 0] : [0, end + 50 - one.y]);
      for (const [id, b] of Object.entries(one.at)) at[id] = { ...b, x: b.x + dx, y: b.y + dy };
      lines.push(...one.lines.map(l => ({ ...l, dx, dy })));
      each[m.id] = { x: one.x + dx, y: one.y + dy, w: one.w, h: one.h, cx: dx, cy: dy };
      end = Math.max(end ?? -Infinity, wide ? one.x + dx + one.w : one.y + dy + one.h);
    }
    const b = Object.values(each), x = Math.min(...b.map(p => p.x)), y = Math.min(...b.map(p => p.y));
    return { at, lines, each, x, y, w: Math.max(...b.map(p => p.x + p.w)) - x, h: Math.max(...b.map(p => p.y + p.h)) - y };
  }
  // A small wordless picture of the maps, for the home page. Safe as markup: only numbers go in.
  function sketch(items) {
    const { topics, hubs } = tree(items), maps = [...(topics.length || !hubs.length ? [{ id: '', kids: topics }] : []), ...hubs.map(m => ({ ...m, id: m.item.id }))];
    const by = new Map(items.map(i => [i.id, i])), core = new Set(maps.map(m => m.id)), d = sheet(maps, id => core.has(id) ? { w: 112, h: 92 } : { w: Math.min(200, 40 + by.get(id).text.length * 8), h: 44 }), col = new Map();
    for (const m of maps) for (const n of m.kids) { const walk = k => { col.set(k.item.id, n.colour); k.kids.forEach(walk); }; walk(n); }
    const r = Math.round;
    return `<svg class="sketch" viewBox="${r(d.x - 10)} ${r(d.y - 10)} ${r(d.w + 20)} ${r(d.h + 20)}" aria-hidden="true">${d.lines.map(l => `<path class="map-c${col.get(l.id)}${l.fill ? ' thick' : ''}" transform="translate(${r(l.dx)} ${r(l.dy)})" d="${l.d}"/>`).join('')}${Object.entries(d.at).map(([id, b]) => core.has(id) ? `<ellipse cx="${r(b.x + b.w / 2)}" cy="${r(b.y + b.h / 2)}" rx="56" ry="46"/>` : `<rect class="map-c${col.get(id)}" x="${r(b.x)}" y="${r(b.y + (core.has(by.get(id).parent) ? 4 : 38))}" width="${r(b.w)}" height="${core.has(by.get(id).parent) ? 36 : 6}" rx="${core.has(by.get(id).parent) ? 18 : 3}"/>`).join('')}</svg>`;
  }
  // The maps there are, for a list of them: [{ id, name, n }]. n is how many things are on each.
  function maps(items, name = '') {
    const { topics, hubs } = tree(items), count = ks => ks.reduce((t, k) => t + 1 + count(k.kids), 0);
    return [...(topics.length || name ? [{ id: '', name: name || 'My map', n: count(topics) }] : []), ...hubs.map(m => ({ id: m.item.id, name: m.item.text, n: count(m.kids) }))];
  }
  const pure = { tree, under, layout, sheet, sketch, maps };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  /* The page. Everything is built with textContent, so nothing typed can become markup. */
  const KEY = 'just-this-map', SVG = 'http://www.w3.org/2000/svg', NEW = '*new';
  // on: what's selected ('' is the middle, null is nothing). menu: which buttons it shows. edit: what's being typed.
  const view = { closed: new Set(), done: false, x: 0, y: 0, z: 1, fitted: '', on: null, menu: '', edit: null, moving: '', mine: false, tray: false, want: '', slots: {}, cur: '', wipe: false };
  try { const p = JSON.parse(localStorage.getItem(KEY)); view.closed = new Set(p.closed); view.done = !!p.done; view.slots = p.slots || {}; } catch {}
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ closed: [...view.closed], done: view.done, slots: view.slots })); } catch {} };
  const h = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== false) k in e && k !== 'list' && k !== 'form' ? e[k] = v : e.setAttribute(k, v === true ? '' : v);
    e.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
    return e;
  };
  const cut = t => t.length > 34 ? t.slice(0, 32).trim() + '…' : t;
  let host = null, opts = null, stop = null, drawn = null;

  function close() { stop?.abort(); stop = null; host = null; }
  function leave() { close(); view.on = null; view.edit = null; view.menu = view.moving = ''; view.wipe = false; }
  function again() { if (host?.isConnected) render(host, opts); }
  function render(el, o) {
    const had = host === el && el.contains(document.activeElement) ? document.activeElement.id : '';
    close();
    host = el; opts = o; stop = new AbortController();
    const { signal } = stop, items = o.items, find = id => items.find(i => i.id === id), { topics, hubs, loose } = tree(items, { done: view.done, slots: view.slots });
    const listed = new Map(), homes = new Map([['', '']]), list = (n, home) => { listed.set(n.item.id, n); homes.set(n.item.id, home); n.kids.forEach(k => list(k, home)); };
    topics.forEach(n => list(n, ''));
    hubs.forEach(m => list(m, m.item.id));
    const isHub = id => !id || !!hubs.find(m => m.item.id === id);
    keep();
    if (view.on && !listed.has(view.on)) { view.on = null; view.menu = ''; }
    if (view.moving && !listed.has(view.moving)) view.moving = '';
    if (view.edit && (view.edit.id ? !listed.has(view.edit.id) : view.edit.parent && !listed.has(view.edit.parent))) view.edit = null;
    // The first map is there while there's something in it, or it has a name.
    const first = topics.length > 0 || !!o.hub || (view.edit && (view.edit.id === null || (view.edit.fresh && !view.edit.hub && !view.edit.parent)));
    if (!first && view.on === '') view.on = null;
    if (!homes.has(view.cur) || (!view.cur && !first)) view.cur = first || !hubs.length ? '' : hubs[0].item.id;
    const edit = view.edit, name = o.hub || 'My map', textOf = id => id ? find(id).text : name;
    // What's being typed takes its place on the map straight away.
    if (edit?.fresh) {
      const top = isHub(edit.parent), n = { item: { id: NEW, text: '', state: top ? 'note' : 'inbox', parent: edit.parent }, kids: [] };
      if (edit.hub) hubs.push(n);
      else {
        const among = edit.parent ? listed.get(edit.parent).kids : topics;
        if (top) { n.slot = spare(new Set(among.map(t => t.slot))); n.colour = (n.slot + (hubs.findIndex(m => m.item.id === edit.parent) + 1) * 2) % 6; }
        among.push(n);
      }
    }

    /* What can be done */
    // Taking the last thing off the first map leaves its middle there, like any other map's, until that's deleted too.
    const change = (fn, msg) => o.change(s => { fn(s); if (first && !s.hub) s.hub = name; }, msg);
    const select = (id, menu = '') => { if (id !== null && homes.get(id) !== view.cur) { view.cur = homes.get(id); view.mine = true; } view.on = id; view.menu = menu; view.want = id === null ? '' : `map-n-${id}`; again(); };
    const write = (parent, id = '', hub = false) => { view.wipe = false; view.edit = { parent, id, hub, fresh: !id && id !== null, text: id === null ? name : id ? find(id).text : '' }; view.on = null; view.menu = view.moving = ''; view.tray = false; if (parent) { view.closed.delete(parent); keep(); } view.want = 'map-type'; again(); };
    // Saves what was typed. next: 'more' for another beside it, 'under' for one below it.
    const commit = next => {
      const e = view.edit;
      if (!e) return;
      const text = e.text.replace(/\s+/g, ' ').trim();
      view.edit = null;
      if (!e.fresh) {
        view.on = e.id || ''; if (next) view.want = `map-n-${e.id || ''}`;
        if (text && text !== textOf(e.id || '')) return o.change(s => { if (e.id) s.items.find(i => i.id === e.id).text = text; else s.hub = text.slice(0, 40); });
        return again();
      }
      if (!text) { if (next) view.want = `map-n-${e.parent}`; return again(); }
      const made = o.add(text, e.parent, isHub(e.parent) ? 'note' : 'inbox', e.hub);
      if (e.hub && made) { view.cur = made.id; view.mine = false; }
      if (next && made) { view.edit = { parent: next === 'under' || e.hub ? made.id : e.parent, id: '', fresh: true, text: '' }; view.want = 'map-type'; again(); }
    };
    // What would go with a thing: everything under it that isn't finished.
    const below = id => items.filter(i => i.state !== 'done' && under(items, id).includes(i.id));
    // One thing, with or without what's under it. What stays moves up, and stays on the map.
    const erase = (id, all) => {
      const up = find(id).parent, list = all ? below(id) : [];
      view.on = null; view.menu = ''; view.want = `map-n-${listed.has(up) ? up : ''}`;
      change(s => {
        const kids = s.items.filter(i => i.parent === id);
        if (all) o.logic.clear(s, s.items.filter(i => under(s.items, id).includes(i.id)));
        o.logic.remove(s, id);
        if (!all) kids.forEach(k => { delete k.spot; if (!k.parent && k.state !== 'note') k.onmap = true; });
      }, list.length ? `Deleted ${list.length + 1} things` : `Deleted: ${cut(textOf(id))}`);
    };
    const isOn = id => o.logic.onMap({ items }, id).filter(i => i.state !== 'done');
    const wipe = (id, todos) => {
      const left = maps.find(m => m.id !== id);
      view.on = null; view.menu = ''; view.mine = view.wipe = false; view.cur = left ? left.id : ''; view.want = left ? `map-n-${left.id}` : 'map-start';
      o.change(s => o.logic.wipe(s, id, todos), `Deleted the map: ${cut(textOf(id))}`);
    };
    // sure: the button pressed already said it was the whole map. It still asks if there are to-dos on it.
    const del = (id, sure) => {
      const ask = isHub(id) ? isOn(id).some(isTask) || (!sure && isOn(id).length) : below(id).length;
      if (ask) { select(id, 'delete'); document.querySelector('.map-menu button')?.focus({ preventScroll: true }); }
      else if (isHub(id)) wipe(id, true); else erase(id);
    };
    const can = (id, to) => !isHub(id) && to !== id && (find(id).parent || '') !== to && !under(items, id).includes(to);
    const go = (id, to) => {
      view.moving = '';
      if (!can(id, to)) { again(); return false; }
      view.want = `map-n-${id}`; view.on = id; view.menu = '';
      if (to) { view.closed.delete(to); keep(); }
      change(s => { const x = s.items.find(x => x.id === id); x.parent = to; delete x.spot; if (to) delete x.onmap; else if (x.state !== 'note') x.onmap = true; }, isHub(to) ? `Moved to ${cut(textOf(to))}` : `Moved under ${cut(textOf(to))}`);
      return true;
    };
    const fold = (id, to) => { (to ?? !view.closed.has(id)) ? view.closed.add(id) : view.closed.delete(id); keep(); again(); };

    /* The map itself: a real nested list, with each entry placed over the lines */
    const typing = hint => h('input', { id: 'map-type', value: edit.text, placeholder: hint, 'aria-label': hint, autocomplete: 'off', enterkeyhint: 'done', maxLength: edit.id === null ? 40 : 300 });
    const button = (n, colour, top) => {
      const i = n.item, open = !view.closed.has(i.id), size = n.kids.length, me = edit && (edit.fresh ? i.id === NEW : edit.id === i.id);
      const kind = `map-node ${top ? 'top' : 'leaf'} ${i.state}`;
      const b = me ? h('div', { className: `${kind} typing`, id: `map-n-${i.id}`, 'data-map': i.id }, typing(edit.fresh ? top ? 'New topic' : `Under ${cut(textOf(edit.parent))}` : 'Name'))
        : h('button', { type: 'button', id: `map-n-${i.id}`, className: kind, 'data-map': i.id, 'aria-pressed': String(i.id === view.on), 'aria-expanded': size ? String(open) : undefined },
          h('span', {}, i.text), i.state === 'note' ? null : h('span', { className: 'sr' }, i.state === 'done' ? ', done' : ', to do'), size && !open ? h('small', {}, `+${size}`) : null);
      return h('li', { className: `map-c${colour}` }, b, size && open ? h('ul', {}, n.kids.map(k => button(k, colour))) : null);
    };
    const middle = (id, text) => edit && (id === NEW || (id ? edit.id === id : edit.id === null)) ? h('div', { id: `map-n-${id}`, className: 'map-node middle typing', 'data-map': id }, typing('Name this map'))
      : h('button', { type: 'button', id: `map-n-${id}`, className: 'map-node middle', 'data-map': id, 'aria-pressed': String(view.on === id) }, h('span', {}, text));
    const maps = [...(first ? [{ id: '', item: null, kids: topics }] : []), ...hubs.map(m => ({ id: m.item.id, get item() { return m.item; }, kids: m.kids }))];
    const lines = document.createElementNS(SVG, 'svg'), stage = h('div', { className: 'map-stage' }, maps.map(m => [middle(m.id, m.id ? m.item.text : name), m.kids.length ? h('ul', { 'aria-label': `Topics of ${m.id ? m.item.text || 'the new map' : name}` }, m.kids.map(n => button(n, n.colour, true))) : null]).flat());
    lines.setAttribute('aria-hidden', 'true');
    stage.prepend(lines);

    /* The buttons that float by whatever is selected */
    const act = (label, fn, cls = '') => h('button', { type: 'button', className: cls, onclick: fn }, label);
    const menu = () => {
      if (view.on === null || edit || view.moving || (view.wipe && view.menu !== 'delete')) return null;
      const id = view.on, i = id && find(id), n = listed.get(id);
      const cancel = act('Cancel', () => select(view.wipe ? null : id));
      if (view.menu === 'delete') {
        const todos = (isHub(id) ? isOn(id) : below(id)).filter(isTask).length, many = todos === 1 ? 'the to-do' : `the ${todos} to-dos`;
        if (isHub(id) && todos) return [h('p', {}, `Also delete ${many} on it?`), act(`Delete ${todos === 1 ? 'it' : 'them'} too`, () => wipe(id, true), 'bad'), act(`Keep ${todos === 1 ? 'it' : 'them'} in To do`, () => wipe(id, false)), cancel];
        if (isHub(id)) return [h('p', {}, `Everything on “${cut(textOf(id))}” goes too.`), act('Delete this map', () => wipe(id, true), 'bad'), cancel];
        return [todos ? h('p', {}, `${todos === 1 ? 'One thing' : `${todos} things`} under it ${todos === 1 ? 'is' : 'are'} on your to-do list.`) : null, act(`Delete all ${below(id).length + 1}`, () => erase(id, true), 'bad'), act('Delete only this', () => erase(id), 'bad'), cancel];
      }
      if (isHub(id)) return [act('Add', () => write(id)), act('Rename', () => write('', id || null)), act('Delete this map', () => del(id, true), 'bad')];
      if (view.menu === 'more') return [isTask(i) ? act('Done', () => { view.on = null; view.menu = ''; o.finish(id); }) : null, n.kids.length ? act(view.closed.has(id) ? 'Show what’s under it' : 'Hide what’s under it', () => { view.menu = ''; fold(id); }) : null,
        act('Move', () => { view.moving = id; view.on = null; view.menu = ''; view.want = 'map-n-'; again(); }), act('Edit', () => o.open(id)),
        i.state !== 'note' && !n.kids.length ? act('Take off the map', () => { view.on = null; view.menu = ''; change(s => { const x = s.items.find(x => x.id === id); x.parent = ''; delete x.spot; delete x.onmap; }, 'Off the map. It’s still in To do'); }) : null, act('Back', () => select(id))];
      return [i.state === 'done' ? null : act('Add', () => write(id)), act('Rename', () => write('', id)), act('Delete', () => del(id), 'bad'), act('More', () => { select(id, 'more'); el.querySelector('.map-menu button')?.focus({ preventScroll: true }); })];
    };
    const does = menu(), bar = does && h('div', { className: 'map-menu', role: 'group', 'aria-label': `For ${textOf(view.on)}` }, does);
    // A phone has no room beside a bubble, so there the buttons take the place of the hint, below the map.
    const docked = bar && innerWidth < 700;

    const tool = (d, title, fn) => { const b = h('button', { type: 'button', 'aria-label': title, title, onclick: fn }); b.innerHTML = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; return b; }, strayed = items.some(i => i.spot), any = maps.length;
    const tools = h('div', { className: 'map-tools' }, items.some(i => i.state === 'done' && i.parent) ? h('button', { type: 'button', id: 'map-done', className: 'quiet', onclick: () => { view.done = !view.done; keep(); again(); } }, view.done ? 'Hide done' : 'Show done') : null,
      strayed ? h('button', { type: 'button', id: 'map-tidy', className: 'quiet', onclick: () => { view.mine = false; o.change(s => s.items.forEach(i => { delete i.spot; }), 'Tidied up'); } }, 'Tidy up') : null,
      any ? h('div', { className: 'map-zoom', role: 'group', 'aria-label': 'Zoom' }, tool('M6 12h12', 'Zoom out', () => { view.mine = true; zoom(1 / 1.25); }), tool('M6 12h12M12 6v12', 'Zoom in', () => { view.mine = true; zoom(1.25); }), tool('M5 9V5h4M15 5h4v4M19 15v4h-4M9 19H5v-4', 'See the whole map', () => { view.mine = false; fit(true); })) : null);
    // With more than one map, their names along the top jump to each.
    const tabs = maps.length > 1 && !edit ? h('div', { className: 'map-tabs', role: 'group', 'aria-label': 'Your maps' }, maps.map(m => h('button', { type: 'button', id: `map-m-${m.id}`, 'aria-pressed': String(m.id === view.cur), onclick: () => { view.cur = m.id; view.mine = false; view.on = null; view.menu = ''; view.want = `map-m-${m.id}`; again(); } }, m.id ? m.item.text : name))) : null;
    const port = h('div', { className: 'map-port', role: 'group', 'aria-label': 'Mind map' }, stage, docked ? null : bar, tools,
      any ? null : h('div', { className: 'map-empty' }, h('p', {}, 'A map starts with one big thing in the middle.'), h('button', { type: 'button', id: 'map-start', className: 'main', onclick: () => write('', '', true) }, 'New map')));

    /* Along the bottom */
    const toMap = ids => { view.tray = false; if (ids.length === 1) { view.on = ids[0]; view.menu = ''; view.want = `map-n-${ids[0]}`; } change(s => ids.forEach(id => { const i = s.items.find(i => i.id === id); if (view.cur) i.parent = view.cur; else i.onmap = true; }), ids.length > 1 ? 'All on the map' : 'On the map. Drag it onto a topic'); };
    const tray = any && loose.length ? h('details', { className: 'map-tray', open: view.tray, ontoggle: e => { view.tray = e.target.open; } }, h('summary', { id: 'map-tray' }, `To-dos (${loose.length})`),
      h('div', {}, loose.length > 1 ? act('Add all', () => toMap(loose.map(i => i.id)), 'line') : null, loose.map(i => h('button', { type: 'button', className: 'map-chip', id: `map-t-${i.id}`, 'data-tray': i.id, onclick: () => toMap([i.id]) }, i.text)))) : null;
    const hint = view.wipe ? 'Tap what you want to delete.' : view.moving ? `Where should “${cut(textOf(view.moving))}” go? Tap a bubble.` : edit ? edit.hub ? 'Name it, then press Enter.' : edit.fresh ? 'Enter adds another. Leave it empty to stop.' : 'Enter saves it.' : any ? 'Tap to edit. Drag to move.' : '';
    const foot = h('div', { className: 'map-foot' }, docked ? h('div', { className: 'map-dock' }, bar) : hint ? h('p', { role: 'status' }, hint) : null, h('div', {}, view.moving ? act('Cancel', () => { const id = view.moving; view.moving = ''; select(id); }, 'line') : view.wipe ? act('Stop deleting', () => { view.wipe = false; select(null); }, 'main')
      : !any ? [] : [act('New topic', () => write(view.cur), 'main'), edit ? null : [any ? act('New map', () => { view.want = ''; write('', '', true); }, 'line') : null,
        any && !docked ? act('Delete', () => { if (view.on !== null) return del(view.on); view.wipe = true; again(); }, 'line bad') : null, tray]].flat()));
    el.replaceChildren(h('div', { className: `map${view.moving ? ' moving' : ''}${view.wipe ? ' wiping' : ''}` }, tabs || '', port, foot));

    /* Placing, panning and zooming */
    let press = 0, held = null, over = null, edge = 0, last = null, gap = 0, moved = false;
    const nodes = new Map([...stage.querySelectorAll('.map-node')].map(b => [b.dataset.map, b])), sizes = new Map(), isWide = () => port.clientWidth >= 700;
    let side = '';
    const place = () => {
      stage.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.z})`;
      const p = bar && !docked && drawn?.at[view.on];
      if (!p) return;
      // The buttons go by it, wherever they hide the least: usually right under it.
      const W = port.clientWidth, H = port.clientHeight, w = bar.offsetWidth, t = bar.offsetHeight, z = view.z;
      const box = b => ({ x: b.x * z + view.x, y: b.y * z + view.y, w: b.w * z, h: b.h * z }), me = box(p), mid = me.x + me.w / 2;
      const rest = Object.entries(drawn.at).filter(([id]) => id !== view.on).map(([, b]) => box(b)).filter(b => b.x < W && b.y < H && b.x + b.w > 0 && b.y + b.h > 0);
      if (tools.offsetWidth) rest.push({ x: tools.offsetLeft, y: tools.offsetTop, w: tools.offsetWidth, h: tools.offsetHeight });
      const hides = (x, y, b) => Math.max(0, Math.min(x + w, b.x + b.w) - Math.max(x, b.x)) * Math.max(0, Math.min(y + t, b.y + b.h) - Math.max(y, b.y)) / (b.w * b.h);
      const near = rest.filter(b => Math.abs(b.y + b.h / 2 - me.y - me.h / 2) < 170);
      const ys = [me.y + me.h + 8, me.y - t - 8, ...near.flatMap(b => [b.y + b.h + 8, b.y - t - 8])], xs = [mid - w / 2, me.x, me.x + me.w - w];
      const spots = [...ys.flatMap((y, n) => xs.map((x, m) => [`${n} ${m}`, x, y])), ['right', me.x + me.w + 8, me.y + me.h / 2 - t / 2], ['left', me.x - w - 8, me.y + me.h / 2 - t / 2]].map(([k, x, y]) => {
        x = Math.max(8, Math.min(W - w - 8, x)); y = Math.max(6, Math.min(H - t - 6, y));
        const away = Math.max(0, y - me.y - me.h - 8, me.y - y - t - 8);
        return { k, x, y, cost: 3 * hides(x, y, me) + rest.reduce((n, b) => n + hides(x, y, b), 0) + away / 500 };
      });
      // It stays on the side it's on while the map moves, unless somewhere else is clearly better.
      const best = spots.reduce((a, b) => b.cost < a.cost - .01 ? b : a), same = spots.find(o => o.k === side), at = same && same.cost < best.cost + .3 ? same : best;
      side = at.k;
      bar.style.translate = `${at.x}px ${at.y}px`;
    };
    // Some of the map always stays in sight.
    const hold = () => { const m = 60, z = view.z; view.x = Math.min(port.clientWidth - m - drawn.x * z, Math.max(m - (drawn.x + drawn.w) * z, view.x)); view.y = Math.min(port.clientHeight - m - drawn.y * z, Math.max(m - (drawn.y + drawn.h) * z, view.y)); place(); };
    const zoom = (by, cx = port.clientWidth / 2, cy = port.clientHeight / 2) => { const z = Math.min(2, Math.max(.3, view.z * by)), k = z / view.z; view.x = cx - (cx - view.x) * k; view.y = cy - (cy - view.y) * k; view.z = z; hold(); };
    function fit(whole) {
      const area = whole ? { ...drawn, cx: drawn.x + drawn.w / 2, cy: drawn.y + drawn.h / 2 } : drawn.each[view.cur] || Object.values(drawn.each)[0];
      const w = port.clientWidth, t = port.clientHeight - 60, z = Math.min(1.15, (w - 24) / area.w, t / area.h), least = whole ? .3 : z >= .7 ? z : isWide() ? .8 : .92; // a little smaller if that shows all of it
      view.z = Math.max(least, z);
      // When it can't all fit, the middle of the map goes in the middle.
      const all = z >= least;
      view.x = w / 2 - (all || area.w * view.z <= w - 24 ? area.x + area.w / 2 : area.cx) * view.z;
      view.y = t / 2 + 8 - (all || area.h * view.z <= t ? area.y + area.h / 2 : area.cy) * view.z;
      hold();
    }
    function draw() {
      drawn = sheet(maps, id => sizes.get(id), { wide: isWide(), closed: view.closed });
      if (held?.up) {
        // Only what's being dragged moves. Everything else keeps still, so there's something to aim at.
        const { base, ids, pid } = held, dx = pid === null ? 0 : base.at[pid].x - drawn.at[pid].x, dy = pid === null ? 0 : base.at[pid].y - drawn.at[pid].y, at = { ...base.at };
        for (const id of ids) if (drawn.at[id]) at[id] = { ...drawn.at[id], x: drawn.at[id].x + dx, y: drawn.at[id].y + dy };
        drawn = { ...base, at, lines: [...base.lines.filter(l => !ids.has(l.id)), ...drawn.lines.filter(l => ids.has(l.id)).map(l => ({ ...l, dx: l.dx + dx, dy: l.dy + dy }))] };
      }
      for (const [id, p] of Object.entries(drawn.at)) { const b = nodes.get(id); b.style.left = `${p.x}px`; b.style.top = `${p.y}px`; b.classList.toggle('left', p.dir < 0); }
      lines.replaceChildren(...drawn.lines.map(l => { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', l.d); p.setAttribute('transform', `translate(${l.dx} ${l.dy})`); p.setAttribute('class', `${nodes.get(l.id).closest('li').className}${l.fill ? ' thick' : ''}`); return p; }));
    }
    function arrange() {
      const w = port.clientWidth, wide = isWide();
      if (!w || !any) return;
      stage.style.setProperty('--w', `${wide ? 210 : Math.max(110, w / 2 - 50)}px`);
      nodes.forEach((b, id) => sizes.set(id, { w: b.offsetWidth, h: b.offsetHeight }));
      draw();
      const shape = wide ? 'wide' : 'narrow';
      // It keeps fitting itself until the person moves it.
      // While typing it only moves enough to keep the box in sight.
      if (view.fitted !== shape || !(view.mine || edit)) { view.fitted = shape; view.mine = false; fit(); } else hold();
      if (edit) show(edit.fresh ? NEW : edit.id || '');
    }
    // Brings a thing into sight without moving anything if it already is. On a phone, that means above the keyboard.
    function show(id) {
      const p = drawn?.at[id]; if (!p) return;
      const r = port.getBoundingClientRect(), v = globalThis.visualViewport, m = 16, z = view.z, w = port.clientWidth, x = p.x * z + view.x, y = p.y * z + view.y;
      const t = Math.max(120, Math.min(port.clientHeight, (v ? v.offsetTop + v.height : innerHeight) - r.top)), top = 12;
      view.x += x < m ? m - x : x + p.w * z > w - m ? Math.max(w - m - x - p.w * z, m - x) : 0;
      view.y += y < top ? top - y : y + p.h * z > t - m ? Math.max(t - m - y - p.h * z, top - y) : 0;
      place();
    }
    arrange();
    const watch = new ResizeObserver(arrange);
    watch.observe(port);
    signal.addEventListener('abort', () => { watch.disconnect(); drop(); });
    document.fonts?.ready.then(() => { if (!signal.aborted) arrange(); });
    globalThis.visualViewport?.addEventListener('resize', () => { if (edit) show(edit.fresh ? NEW : edit.id || ''); }, { signal });
    port.addEventListener('focusin', e => { port.scrollTop = port.scrollLeft = 0; if (e.target.matches(':focus-visible') && e.target.dataset.map !== undefined) show(e.target.dataset.map); }, { signal });
    port.addEventListener('wheel', e => {
      if (!any) return;
      e.preventDefault(); view.mine = true;
      const r = port.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) return zoom(Math.exp(-e.deltaY / 200), e.clientX - r.left, e.clientY - r.top);
      view.x -= e.shiftKey ? e.deltaY : e.deltaX; view.y -= e.shiftKey ? 0 : e.deltaY; hold();
    }, { signal, passive: false });

    /* Typing into a bubble */
    const box = el.querySelector('#map-type');
    if (box) {
      const wide = () => { box.style.width = `${Math.min(26, Math.max(8, (box.value || box.placeholder).length + 1))}ch`; };
      wide();
      arrange();
      box.addEventListener('input', () => { view.edit.text = box.value; wide(); arrange(); }, { signal });
      box.addEventListener('keydown', e => {
        if (e.isComposing) return; // still choosing letters, as in Japanese
        if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey && edit.fresh && box.value.trim())) { e.preventDefault(); e.stopPropagation(); commit(e.key === 'Tab' ? 'under' : 'more'); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); view.edit = null; select(edit.fresh ? edit.parent : edit.id || ''); }
      }, { signal });
      box.addEventListener('blur', () => { if (document.hasFocus()) commit(); }, { signal });
      // A press elsewhere on the map keeps the box until the click lands, so the click isn't lost.
      el.firstChild.addEventListener('mousedown', e => { if (e.target !== box) e.preventDefault(); }, { signal });
      el.firstChild.addEventListener('click', e => { if (e.target === box || view.edit !== edit) return; const id = e.target.closest('[data-map]')?.dataset.map; commit(); if (id !== undefined && id !== NEW) select(id); }, { signal, capture: true });
    }

    /* Dragging. A mouse drags straight away; a finger holds first, unless the thing is already selected, so a swipe still moves the map. */
    const fingers = new Map();
    const spotKey = () => isWide() ? 'w' : 'n', carried = id => [id, ...under(items, id)].map(x => nodes.get(x)).filter(Boolean);
    const lift = () => {
      const n = listed.get(held.id), p = drawn.at[held.id], pid = isHub(held.id) ? null : listed.has(n.item.parent) ? n.item.parent : '', from = pid === null ? { x: 0, y: 0, w: 0, h: 0 } : drawn.at[pid];
      Object.assign(held, { base: drawn, pid, ids: new Set([held.id, ...under(items, held.id)]) });
      held.up = true; moved = true; view.mine = true;
      held.n = n; held.was = n.item.spot; held.from = [from.x + from.w / 2, from.y + from.h / 2];
      // Where on the thing it was picked up, so it doesn't jump.
      const [mx, my] = point(held.x, held.y);
      held.off = [p.x + p.w / 2 - mx, p.y + p.h / 2 - my];
      if (bar) bar.hidden = true;
      carried(held.id).forEach(b => b.classList.add('lifted'));
      navigator.vibrate?.(10);
      drag(held.x, held.y);
      edge = requestAnimationFrame(slide);
    };
    const point = (x, y) => { const r = port.getBoundingClientRect(); return [(x - r.left - view.x) / view.z, (y - r.top - view.y) / view.z]; };
    const drag = (x, y) => {
      last = { x, y };
      const [mx, my] = point(x, y);
      // Only for drawing: it is saved when it's let go.
      held.n.item = { ...held.n.item, spot: { ...held.was, [spotKey()]: [Math.round(mx + held.off[0] - held.from[0]), Math.round(my + held.off[1] - held.from[1])] } };
      draw();
      const t = document.elementFromPoint(x, y)?.closest('.map-node'), ok = t && el.contains(t) && !t.classList.contains('typing') && can(held.id, t.dataset.map) ? t : null;
      if (ok !== over) { over?.classList.remove('over'); over = ok; over?.classList.add('over'); }
    };
    // Near an edge the map slides along, so places out of sight can be reached.
    const slide = () => {
      if (!held?.up) return;
      const r = port.getBoundingClientRect(), { x, y } = last, m = 28, near = x < r.left + m || x > r.right - m || y < r.top + m || y > r.bottom - m, far = held.clear ||= !near; // not until it has left the edge it started at
      const dx = !far ? 0 : x < r.left + m ? 6 : x > r.right - m ? -6 : 0, dy = !far ? 0 : y < r.top + m ? 6 : y > r.bottom - m ? -6 : 0;
      if (dx || dy) { view.x += dx; view.y += dy; hold(); drag(x, y); }
      edge = requestAnimationFrame(slide);
    };
    const drop = () => { clearTimeout(press); cancelAnimationFrame(edge); over?.classList.remove('over'); over = null; if (held?.up) carried(held.id).forEach(b => b.classList.remove('lifted')); held = null; };
    port.addEventListener('pointerdown', e => {
      if (e.button || e.target.closest('.map-menu,.map-tools,.map-empty,input')) return;
      const b = e.target.closest('[data-map]');
      if (!fingers.size) moved = false;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size > 1) { const up = held?.up; drop(); moved = true; if (up) again(); const [p, q] = [...fingers.values()]; gap = q ? Math.hypot(p.x - q.x, p.y - q.y) : 0; return; }
      if (b?.dataset.map && !edit && !view.moving && !view.wipe) { held = { id: b.dataset.map, x: e.clientX, y: e.clientY, now: e.pointerType === 'mouse' || b.dataset.map === view.on, up: false }; if (!held.now) press = setTimeout(() => held && lift(), 320); }
    }, { signal });
    addEventListener('pointermove', e => {
      const f = fingers.get(e.pointerId);
      if (!f) return;
      const dx = e.clientX - f.x, dy = e.clientY - f.y;
      if (fingers.size > 1) {
        f.x = e.clientX; f.y = e.clientY;
        const [p, q] = [...fingers.values()], now = Math.hypot(p.x - q.x, p.y - q.y), r = port.getBoundingClientRect();
        view.mine = true;
        if (gap && any) zoom(now / gap, (p.x + q.x) / 2 - r.left, (p.y + q.y) / 2 - r.top);
        gap = now;
        return;
      }
      if (held?.up) return drag(e.clientX, e.clientY);
      if (!moved && Math.hypot(dx, dy) < 7) return;
      if (held?.now) return lift();
      clearTimeout(press); held = null;
      moved = true;
      f.x = e.clientX; f.y = e.clientY;
      if (any) { view.mine = true; view.x += dx; view.y += dy; hold(); }
    }, { signal });
    const lifted = e => {
      if (!fingers.delete(e.pointerId)) return;
      const was = held, to = over?.dataset.map;
      drop();
      if (!was?.up) return;
      if (e.type !== 'pointerup') return again();
      if (to !== undefined) return void go(was.id, to);
      const { spot } = was.n.item;
      o.change(s => { s.items.find(i => i.id === was.id).spot = spot; });
    };
    addEventListener('pointerup', lifted, { signal });
    addEventListener('pointercancel', lifted, { signal });
    port.addEventListener('contextmenu', e => { if (held) e.preventDefault(); }, { signal });
    // The click that ends a drag isn't a press.
    port.addEventListener('click', e => {
      if (moved && e.detail) { moved = false; return; }
      if (e.target.closest('.map-menu,.map-tools,.map-empty,input')) return;
      const id = e.target.closest('[data-map]')?.dataset.map;
      if (view.moving) { if (id !== undefined) go(view.moving, id); return; }
      if (id === NEW) return;
      if (view.wipe) { if (id !== undefined) del(id); return; }
      if (id === undefined) { if (view.on !== null) select(null); }
      else if (view.on === id && !view.menu) write('', id || null); // pressing it again renames it
      else select(id);
    }, { signal });
    addEventListener('keydown', e => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      if (held?.up) { drop(); fingers.clear(); again(); }
      else if (view.moving) { const id = view.moving; view.moving = ''; select(id); }
      else if (view.wipe) { view.wipe = false; select(null); }
      else if (view.menu) select(view.on);
      else if (view.on !== null) { const id = view.on; view.on = null; view.want = `map-n-${id}`; again(); }
    }, { signal });

    /* Arrow keys: up and down through the map, right to unfold, left to fold or go to the parent. Delete deletes. */
    stage.addEventListener('keydown', e => {
      const b = e.target.closest('button.map-node'), all = [...nodes.values()], n = b && listed.get(b.dataset.map);
      if (!b || e.ctrlKey || e.metaKey || e.altKey) return;
      const shut = n && view.closed.has(n.item.id);
      let to;
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (n) del(n.item.id); return; }
      if (e.key === 'Tab' && !e.shiftKey && bar && b.dataset.map === view.on) { e.preventDefault(); return bar.querySelector('button').focus(); }
      if (e.key === 'ArrowDown') to = all[all.indexOf(b) + 1];
      else if (e.key === 'ArrowUp') to = all[all.indexOf(b) - 1];
      else if (e.key === 'Home') to = all[0];
      else if (e.key === 'End') to = all.at(-1);
      else if (e.key === 'ArrowRight') { if (n?.kids.length && shut) { view.want = b.id; e.preventDefault(); return fold(n.item.id, false); } to = n ? n.kids.length && nodes.get(n.kids[0].item.id) : all[1]; }
      else if (e.key === 'ArrowLeft' && n) { if (n.kids.length && !shut) { view.want = b.id; e.preventDefault(); return fold(n.item.id, true); } to = nodes.get(listed.has(n.item.parent) ? n.item.parent : ''); }
      else return;
      e.preventDefault();
      to?.focus();
    }, { signal });

    const want = view.want || had;
    view.want = '';
    const f = want && document.getElementById(want);
    if (f && el.contains(f)) { f.focus({ preventScroll: true }); if (f === box && !edit.fresh && want === 'map-type') f.select(); }
    if (view.on !== null && !view.edit) show(view.on);
  }
  // Which map to open on: its id, or 'new' for one waiting to be named. Before render().
  const go = id => { leave(); view.mine = false; view.cur = id === 'new' ? '' : id; if (id === 'new') { view.edit = { parent: '', id: '', hub: true, fresh: true, text: '' }; view.want = 'map-type'; } };
  root.MindMap = { render, go, close: leave, ...pure };
})(globalThis);
