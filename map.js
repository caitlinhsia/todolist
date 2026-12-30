// Mind maps: each has a middle, with branches spreading out from it, all in one quiet colour until one is given its own. Each is a page of its own, listed with the notes. The first map's middle is ''; the others are notes marked `hub`. A topic is a note; anything can sit
// under anything else through its `parent`. It lays itself out, and anything dragged stays where it was put (`spot`).
(root => {
  /* The tree and its layout: no page code, so it can be tested. */
  const isTask = i => i.state !== 'note' && i.state !== 'done';
  // The colour a thing was given, 0 to 5, or the one it hangs from has. 'p' is plain.
  const hue = (i, up = 'p') => i.hue ? i.hue - 1 : up;
  // { topics: [{ item, kids, colour }], hubs: [{ item, kids }], loose: [items] }. topics are the first map's. Missing parents and loops are treated as no parent.
  // slots: each topic's own number, for its side, so nothing swaps about when others come and go.
  function tree(all, { done = false, slots = {} } = {}) {
    const items = all.filter(i => !i.kept && i.list !== 'keep'); // lists of notes stay lists (lists.js)
    const by = new Map(items.map(i => [i.id, i])), up = new Map();
    for (const i of items) {
      let p = by.has(i.parent) ? i.parent : '';
      for (let at = p, seen = new Set([i.id]); at; at = by.get(at)?.parent) { if (seen.has(at)) { p = ''; break; } seen.add(at); }
      up.set(i.id, p);
    }
    const kids = new Map();
    for (const i of [...items].sort((a, b) => a.made - b.made || (a.id < b.id ? -1 : 1))) { const p = up.get(i.id), have = kids.get(p); have ? have.push(i) : kids.set(p, [i]); }
    const node = i => ({ item: i, kids: (kids.get(i.id) || []).map(node).filter(Boolean) });
    // A finished thing stays only while something unfinished hangs from it.
    const prune = n => { n.kids = n.kids.map(prune).filter(Boolean); return n.item.state === 'done' && !done && !n.kids.length ? null : n; };
    const topics = [], loose = [], hubs = [];
    for (const i of kids.get('') || []) {
      if (i.hub && i.state === 'note') { hubs.push({ item: i, kids: node(i).kids.map(prune).filter(Boolean) }); continue; }
      const n = prune(node(i));
      if (!n) continue;
      if ((i.state === 'note' && !i.apart) || i.onmap || n.kids.length) topics.push(n);
      else if (isTask(i)) loose.push(i);
    }
    [topics, ...hubs.map(m => m.kids)].forEach(tops => {
      const used = new Set();
      for (const n of tops) { const k = slots[n.item.id]; if (used.has(k)) delete slots[n.item.id]; else if (k !== undefined) used.add(k); }
      for (const n of tops) { slots[n.item.id] ??= spare(used); used.add(n.slot = slots[n.item.id]); n.colour = hue(n.item); }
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
  // One map. size(id) gives { w, h }, and with a detail beside or under the words, how big the words are: { mw, mh } and dy, how far down they start. `hub` is its middle, whose centre is always 0,0. Returns { at: { id: { x, y, w, h, dir } }, lines, x, y, w, h }.
  // Wide: branches fan out to both sides. Narrow: they go up and down from the middle, so a phone can show them.
  function layout(topics, size, { wide = true, closed = new Set(), hub: core = '', gx = 44, gy = 12 } = {}) {
    const at = {}, lines = [], c = size(core), hub = at[core] = { x: -c.w / 2, y: -c.h / 2, ...c, dir: 1 }, mid = b => [b.x + b.w / 2, b.y + b.h / 2];
    const ww = b => b.mw ?? b.w, hh = b => b.mh ?? b.h, ty = b => b.y + (b.dy || 0), core2 = b => [b.dir > 0 ? b.x + ww(b) / 2 : b.x + b.w - ww(b) / 2, ty(b) + hh(b) / 2], end = b => b.dir > 0 ? b.x + ww(b) : b.x + b.w - ww(b);
    // Above the middle a detail goes over its topic, so the line up to it stays clear.
    const over = (b, up) => { if (up && b.inset !== undefined) Object.assign(b, { over: true, dy: b.h - b.mh }); return b; };
    const shown = n => closed.has(n.item.id) ? [] : n.kids, spot = n => n.item.spot?.[wide ? 'w' : 'n'], auto = n => shown(n).filter(k => !spot(k)), set = n => shown(n).filter(spot);
    const id = n => n.item.id, sum = (a, gap) => a.reduce((t, k) => t + k + gap, -gap);
    // A thin line from the middle.
    const branch = (n, x, y) => {
      const d = x < 0 ? -1 : 1, a = wide ? [x * .22, y * .78] : [0, y * .6], b = wide ? [x - d * Math.min(60, Math.abs(x) * .5), y] : [0, y];
      const side = (px, py, r) => { const l = Math.hypot(px, py) || 1; return [-py / l * r, px / l * r]; };
      const [sx, sy] = side(...a, 1), [mx, my] = side(b[0] - a[0] || a[0], b[1] - a[1] || a[1], .85), [ex, ey] = side(x - b[0], y - b[1], .75);
      lines.push({ id: id(n), fill: true, d: `M${sx} ${sy}C${a[0] + mx} ${a[1] + my} ${b[0] + mx} ${b[1] + my} ${x + ex} ${y + ey}L${x - ex} ${y - ey}C${b[0] - mx} ${b[1] - my} ${a[0] - mx} ${a[1] - my} ${-sx} ${-sy}Z` });
    };
    // Smaller things sit on their line. It leaves a topic from its side, and other things from the end of their own line.
    const twig = (n, from, top) => {
      const b = at[id(n)], d = b.dir, x2 = d > 0 ? b.x : b.x + b.w, y2 = ty(b) + hh(b) - 1;
      if (wide || spot(n)) {
        const x1 = end(from), y1 = top ? ty(from) + hh(from) / 2 : ty(from) + hh(from) - 1;
        // Past a detail first, then out to what hangs from it.
        const x0 = d > 0 ? Math.max(x1, Math.min(x2 - 14, from.x + from.w)) : Math.min(x1, Math.max(x2 + 14, from.x)), kk = Math.max(14, Math.abs(x2 - x0) * .55) * d;
        lines.push({ id: id(n), d: `M${x1} ${y1}${x0 === x1 ? '' : `L${x0} ${y1}`}C${x0 + kk} ${y1} ${x2 - kk} ${y2} ${x2} ${y2}` });
      } else {
        const x1 = (d > 0 ? from.x : from.x + from.w) + d * (top ? 16 : 1), y1 = top ? ty(from) + hh(from) / 2 : ty(from) + hh(from) - 1;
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
      if (top) over(at[id(k)], dy < 0);
      top ? branch(k, ...core2(at[id(k)])) : twig(k, from, from.top);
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
          at[id(n)] = { x: dir > 0 ? x : -x - s.w, y: cy - s.h / 2, ...s, dir }; over(at[id(n)], cy < 0);
          branch(n, ...core2(at[id(n)]));
          beside(n, true);
          y += n.tall + gy * 3;
        }
      }
    } else {
      // Four corners round the middle, then whichever has most room.
      const ends = [[1, -1], [-1, 1], [-1, -1], [1, 1]].map(([dir, way]) => ({ dir, way, y: way * (c.h / 2 + 26) }));
      for (const n of free) {
        const e = ends[n.slot] || ends.reduce((a, b) => Math.abs(b.y) < Math.abs(a.y) ? b : a), s = size(id(n));
        const b = at[id(n)] = { x: e.dir > 0 ? 14 : -14 - s.w, y: e.way > 0 ? e.y : e.y - s.h, ...s, dir: e.dir }; over(b, e.way < 0);
        branch(n, ...core2(b));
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
  // A curved line between two bubbles, bowing whichever way hides the fewest others. boxes: everything on the map by id.
  // Returns { d, x, y }, with x and y a clear place on it for its label.
  function tie(boxes, a, b, w = 20, h = 20) {
    const p = boxes[a], q = boxes[b], mid = r => [r.x + r.w / 2, r.y + r.h / 2], [ax, ay] = mid(p), [bx, by] = mid(q), dx = bx - ax, dy = by - ay, long = Math.hypot(dx, dy) || 1;
    const others = Object.entries(boxes).filter(([id]) => id !== a && id !== b).map(([, r]) => r), inside = (x, y, r, m) => x > r.x - m && x < r.x + r.w + m && y > r.y - m && y < r.y + r.h + m;
    const room = ([x, y]) => Object.values(boxes).filter(r => Math.abs(x - r.x - r.w / 2) < (w + r.w) / 2 + 2 && Math.abs(y - r.y - r.h / 2) < (h + r.h) / 2 + 2).length;
    let best = null;
    for (const bow of [.14, -.14, .32, -.32, .55, -.55, .85, -.85, 1.2, -1.2]) {
      const off = bow * Math.max(long, 90), cx = (ax + bx) / 2 - dy / long * off, cy = (ay + by) / 2 + dx / long * off;
      const pts = Array.from({ length: 41 }, (_, k) => { const t = k / 40, u = 1 - t; return [u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by]; });
      const out = pts.filter(([x, y]) => !inside(x, y, p, 3) && !inside(x, y, q, 3)), hits = out.filter(([x, y]) => others.some(r => inside(x, y, r, 5))).length;
      const line = out.length < 2 ? pts : out, half = line.length / 2;
      // The clearest place for the label, as near the middle as it can be.
      const [tight, at] = line.map((o, k) => [room(o) * 20 + Math.abs(k - half), o]).reduce((m, n) => n[0] < m[0] ? n : m);
      const cost = hits * 3 + Math.abs(bow) * 6 + (out.length < 3 ? 40 : 0) + tight / 2;
      if (!best || cost < best.cost) best = { cost, out: line, at };
    }
    const { out, at } = best, n = v => Math.round(v * 10) / 10;
    return { d: out.map(([x, y], k) => `${k ? 'L' : 'M'}${n(x)} ${n(y)}`).join(''), x: n(at[0]), y: n(at[1]) };
  }
  // A small wordless picture of the maps, for the home page. Safe as markup: only numbers go in.
  function sketch(items, wide = true) {
    const { topics, hubs } = tree(items), maps = [...(topics.length || !hubs.length ? [{ id: '', kids: topics }] : []), ...hubs.map(m => ({ ...m, id: m.item.id }))];
    const by = new Map(items.map(i => [i.id, i])), core = new Set(maps.map(m => m.id)), d = sheet(maps, id => core.has(id) ? { w: 112, h: 92 } : { w: Math.min(200, 40 + by.get(id).text.length * 8), h: 44 }, { wide }), col = new Map();
    for (const m of maps) for (const n of m.kids) { const walk = (k, c) => { col.set(k.item.id, c); k.kids.forEach(x => walk(x, hue(x.item, c))); }; walk(n, n.colour); }
    const r = Math.round;
    return `<svg class="sketch" viewBox="${r(d.x - 10)} ${r(d.y - 10)} ${r(d.w + 20)} ${r(d.h + 20)}" aria-hidden="true">${d.lines.map(l => `<path class="map-c${col.get(l.id)}${l.fill ? ' thick' : ''}" transform="translate(${r(l.dx)} ${r(l.dy)})" d="${l.d}"/>`).join('')}${Object.entries(d.at).map(([id, b]) => core.has(id) ? `<ellipse cx="${r(b.x + b.w / 2)}" cy="${r(b.y + b.h / 2)}" rx="46" ry="36"/>` : `<rect class="map-c${col.get(id)}" x="${r(b.x)}" y="${r(b.y + (core.has(by.get(id).parent) ? 8 : 40))}" width="${r(b.w)}" height="${core.has(by.get(id).parent) ? 28 : 4}" rx="${core.has(by.get(id).parent) ? 9 : 2}"/>`).join('')}</svg>`;
  }
  // The maps there are, for a list of them: [{ id, name, n }]. n is how many things are on each.
  function maps(items, name = '') {
    const { topics, hubs } = tree(items), count = ks => ks.reduce((t, k) => t + 1 + count(k.kids), 0);
    return [...(topics.length || name ? [{ id: '', name: name || 'My map', n: count(topics) }] : []), ...hubs.map(m => ({ id: m.item.id, name: m.item.text, n: count(m.kids) }))];
  }
  // The colour each thing has on its map: Map of id to 0-5. Plain ones aren't in it.
  function colours(items, slots = {}) {
    const { topics, hubs } = tree(items, { slots }), out = new Map(), walk = (n, c) => { if (c !== 'p') out.set(n.item.id, c); n.kids.forEach(k => walk(k, hue(k.item, c))); };
    [topics, ...hubs.map(m => m.kids)].flat().forEach(n => walk(n, n.colour));
    return out;
  }
  const pure = { tree, under, layout, sheet, sketch, maps, tie, colours };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }
  const TAP = matchMedia('(pointer:coarse)').matches ? 'Tap' : 'Click';

  /* The page. Everything is built with textContent, so nothing typed can become markup. */
  const KEY = 'just-this-map', SVG = 'http://www.w3.org/2000/svg', NEW = '*new';
  // on: what's selected ('' is the middle, null is nothing). menu: which buttons it shows. edit: what's being typed.
  const view = { closed: new Set(), done: false, x: 0, y: 0, z: 1, fitted: '', on: null, menu: '', edit: null, moving: '', mine: false, tray: false, want: '', linking: null, tie: null, slots: {}, cur: '', last: null, wipe: false, dragged: false };
  try { const p = JSON.parse(localStorage.getItem(KEY)); view.closed = new Set(p.closed); view.done = !!p.done; view.slots = p.slots || {}; view.dragged = !!p.dragged; } catch {}
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ closed: [...view.closed], done: view.done, slots: view.slots, dragged: view.dragged })); } catch {} };
  const h = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== false) k in e && k !== 'list' && k !== 'form' ? e[k] = v : e.setAttribute(k, v === true ? '' : v);
    e.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
    return e;
  };
  const cut = t => t.length > 34 ? t.slice(0, 32).trim() + '…' : t;
  let host = null, opts = null, stop = null, drawn = null;

  function close() { stop?.abort(); stop = null; host = null; }
  function leave() { close(); view.on = null; view.edit = null; view.menu = view.moving = ''; view.wipe = false; view.linking = view.tie = null; }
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
    if (view.linking && !listed.has(view.linking) && !hubs.some(m => m.item.id === view.linking)) view.linking = null;
    // The first map is there while there's something in it, or it has a name.
    const first = topics.length > 0 || !!o.hub || (view.edit && (view.edit.id === null || (view.edit.fresh && !view.edit.hub && !view.edit.parent)));
    if (!first && view.on === '') view.on = null;
    if (!homes.has(view.cur) || (!view.cur && !first)) view.cur = first || !hubs.length ? '' : hubs[0].item.id;
    // What's added is an idea, not a to-do, unless it goes under a to-do. "Make it a to-do" is the way in.
    const kind = up => isHub(up) || find(up).state === 'note' ? 'note' : 'inbox';
    const edit = view.edit, name = o.hub || 'My map', textOf = id => id ? find(id).text : name;
    // What's being typed takes its place on the map straight away.
    if (edit?.fresh) {
      const top = isHub(edit.parent), n = { item: { id: NEW, text: '', state: kind(edit.parent), parent: edit.parent }, kids: [] };
      if (edit.hub) hubs.push(n);
      else {
        const among = edit.parent ? listed.get(edit.parent).kids : topics;
        if (top) { n.slot = spare(new Set(among.map(t => t.slot))); n.colour = 'p'; }
        among.push(n);
      }
    }

    /* What can be done */
    // Taking the last thing off the first map leaves its middle there, like any other map's, until that's deleted too.
    const change = (fn, msg) => o.change(s => { fn(s); if (first && !s.hub) s.hub = name; }, msg);
    const select = (id, menu = '') => { view.tray = false; if (id !== null && homes.has(id)) view.cur = homes.get(id); view.on = id; view.tie = view.linking = null; view.menu = menu; view.want = id === null ? '' : `map-n-${id}`; again(); };
    const write = (parent, id = '', hub = false) => { view.wipe = false; view.edit = { parent, id, hub, fresh: !id && id !== null, text: id === null ? name : id ? find(id).text : '' }; view.on = view.tie = view.linking = null; view.menu = view.moving = ''; view.tray = false; if (parent) { view.closed.delete(parent); keep(); } view.want = 'map-type'; again(); };
    // Saves what was typed. next: 'more' for another beside it, 'under' for one below it.
    const commit = next => {
      const e = view.edit;
      if (!e) return;
      const text = e.text.replace(/\s+/g, ' ').trim();
      view.edit = null;
      if (e.about) {
        view.on = e.about; view.want = `map-n-${e.about}`;
        const was = find(e.about)?.about || '';
        return text === was ? again() : o.change(s => { const x = s.items.find(i => i.id === e.about); if (text) x.about = text; else delete x.about; }, text ? '' : 'Detail removed');
      }
      if (e.tie) { const t = tieOf(e.tie); view.want = `map-l-${e.tie}`; return t && text !== t.text ? change(s => o.logic.relabel(s, t.a, t.b, text)) : again(); }
      if (!e.fresh) {
        view.on = e.id || ''; if (next) view.want = `map-n-${e.id || ''}`;
        if (text && text !== textOf(e.id || '')) return o.change(s => { if (e.id) s.items.find(i => i.id === e.id).text = text; else s.hub = text.slice(0, 40); });
        return again();
      }
      if (!text && e.hub) return o.back();
      if (!text) { if (next) view.want = `map-n-${e.parent}`; return again(); }
      const made = o.add(text, e.parent, kind(e.parent), e.hub);
      if (e.hub && made) { view.cur = made.id; view.mine = false; o.opened(made.id); }
      if (next && made) { view.edit = { parent: next === 'under' || e.hub ? made.id : e.parent, id: '', fresh: true, text: '' }; view.want = 'map-type'; again(); }
    };
    const explain = id => { view.edit = { about: id, text: find(id).about || '' }; view.on = null; view.menu = ''; view.want = 'map-type'; again(); };
    const paintIt = (id, k) => { view.want = `map-hue-${k}`; change(s => { const x = s.items.find(i => i.id === id); if (k) x.hue = k; else delete x.hue; }); };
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
        if (!all) kids.forEach(k => { delete k.spot; delete k.apart; if (!k.parent && k.state !== 'note') k.onmap = true; });
      }, list.length ? `Deleted ${list.length + 1} things` : `Deleted: ${cut(textOf(id))}`);
    };
    // Connections. Something folded away is stood in for by whatever it's folded into.
    const seen = id => { for (let at = id, k = 0; k < 99; k++) { if (isHub(at)) return at || first ? at : undefined; const n = listed.get(at); if (!n) return undefined; let up = n.item.parent, shut = ''; for (let j = 0; listed.has(up) && j < 99; j++) { if (view.closed.has(up)) shut = up; up = find(up).parent; } return shut || at; } };
    const allTies = items.flatMap(i => (i.links || []).map(l => ({ a: i.id, b: l.to, key: `${i.id}>${l.to}`, text: l.text || '', from: seen(i.id), to: seen(l.to) }))).filter(t => t.from !== undefined && t.to !== undefined && t.from !== t.to);
    // One end may be on another map, where there's no line to draw. It's listed with the thing's buttons instead.
    const here = id => (homes.has(id) ? homes.get(id) : id) === view.cur, ties = allTies.filter(t => here(t.from) && here(t.to)), far = id => allTies.filter(t => !ties.includes(t) && (t.a === id || t.b === id));
    if (view.tie && !allTies.some(t => t.key === view.tie)) view.tie = null;
    const tieOf = key => allTies.find(t => t.key === key), called = t => `“${cut(textOf(t.a))}” and “${cut(textOf(t.b))}”`;
    const pick = key => { view.on = null; view.menu = ''; view.linking = null; view.tie = key; view.want = `map-l-${key}`; again(); };
    const connect = id => { view.linking = id; view.on = view.tie = null; view.menu = ''; view.want = `map-n-${id}`; again(); };
    const join = (a, b) => {
      if (a === b) return;
      const had = o.logic.linkOf({ items }, a, b), [from, to] = had ? [had.from, had.link.to] : a ? [a, b] : [b, a];
      if (had) return pick(`${from}>${to}`);
      view.linking = null; view.on = null; view.menu = ''; view.tie = `${from}>${to}`; view.want = `map-l-${view.tie}`;
      change(s => o.logic.link(s, a, b), 'Connected');
    };
    const part = t => { view.tie = null; view.want = `map-n-${t.from}`; change(s => o.logic.unlink(s, t.a, t.b), 'Deleted the connection'); };
    const label = t => { view.edit = { tie: t.key, text: t.text }; view.want = 'map-type'; again(); };
    const joined = id => { const to = allTies.filter(t => t.a === id || t.b === id).map(t => textOf(t.a === id ? t.b : t.a) + (t.text ? ` (${t.text})` : '')); return to.length ? h('span', { className: 'sr' }, `, connected to ${to.join(' and ')}`) : null; };
    // It keeps its place on the map.
    const task = id => { view.menu = ''; view.want = `map-n-${id}`; change(s => { o.task(id); const x = s.items.find(x => x.id === id); if (!x.parent) x.onmap = true; }, `Now a to-do: ${cut(textOf(id))}`); };
    const isOn = id => o.logic.onMap({ items }, id).filter(i => i.state !== 'done');
    const wipe = (id, todos) => {
      const left = maps.find(m => m.id !== id);
      view.on = null; view.menu = ''; view.mine = view.wipe = false; view.cur = left ? left.id : ''; view.want = left ? `map-n-${left.id}` : 'map-start';
      o.change(s => o.logic.wipe(s, id, todos), `Deleted the map: ${cut(textOf(id))}`);
      document.getElementById('n-new')?.focus({ preventScroll: true });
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
      view.want = `map-n-${id}`; view.on = id; view.menu = ''; view.cur = homes.has(to) ? homes.get(to) : to;
      if (to) { view.closed.delete(to); keep(); }
      change(s => { const x = s.items.find(x => x.id === id); x.parent = to; delete x.spot; delete x.apart; if (to) delete x.onmap; else if (x.state !== 'note') x.onmap = true; }, isHub(to) ? `Moved to ${cut(textOf(to))}` : `Moved under ${cut(textOf(to))}`);
      return true;
    };
    const fold = (id, to) => { (to ?? !view.closed.has(id)) ? view.closed.add(id) : view.closed.delete(id); keep(); again(); };

    /* The map itself: a real nested list, with each entry placed over the lines */
    const typing = hint => h('textarea', { id: 'map-type', rows: 1, value: edit.text, placeholder: hint, 'aria-label': hint, autocomplete: 'off', enterkeyhint: 'done', maxLength: edit.about ? 200 : edit.tie || edit.id === null ? 40 : 300 });
    const wideMap = (host.clientWidth || innerWidth) >= 700;
    const button = (n, colour, top) => {
      const i = n.item, open = !view.closed.has(i.id), size = n.kids.length, me = edit && (edit.fresh ? i.id === NEW : edit.id === i.id);
      const look = `map-node ${top ? 'top' : 'leaf'} ${i.state}${isTask(i) ? ' m-task' : ''}${/\S{19}/.test(i.text) ? '' : ' m-word'}`;
      const b = me ? h('div', { className: `${look} typing`, id: `map-n-${i.id}`, 'data-map': i.id }, typing(edit.fresh ? top ? 'New topic' : `Under ${cut(textOf(edit.parent))}` : 'Name'))
        : h('button', { type: 'button', id: `map-n-${i.id}`, className: look, 'data-map': i.id, 'aria-pressed': String(i.id === view.on), 'aria-expanded': size ? String(open) : undefined },
          h('span', {}, i.text), i.state === 'note' ? null : h('span', { className: 'sr' }, i.state === 'done' ? ', done' : ', to do'), joined(i.id), size && !open ? h('small', {}, `+${size}`) : null);
      // A few words explaining it, in a small bubble of their own. Pressing it changes them.
      const beside = wideMap && !(size && open) ? 'side' : 'under';
      const note = edit?.about === i.id ? h('div', { className: `map-about ${beside} typing`, 'data-about': i.id }, typing('Explain it in a few words'))
        : i.about ? h('button', { type: 'button', className: `map-about ${beside}${view.on === i.id ? ' all' : ''}`, 'data-about': i.id, 'aria-label': `Detail for ${i.text}: ${i.about}` }, h('span', {}, i.about)) : null;
      return h('li', { className: `map-c${colour}` }, b, note, size && open ? h('ul', {}, n.kids.map(k => button(k, hue(k.item, colour)))) : null);
    };
    const middle = (id, text) => edit && (id === NEW || (id ? edit.id === id : edit.id === null)) ? h('div', { id: `map-n-${id}`, className: 'map-node middle typing', 'data-map': id }, typing('Name this map'))
      : h('button', { type: 'button', id: `map-n-${id}`, className: 'map-node middle', 'data-map': id, 'aria-pressed': String(view.on === id) }, h('span', {}, text), joined(id));
    const maps = [...(first ? [{ id: '', item: null, kids: topics }] : []), ...hubs.map(m => ({ id: m.item.id, get item() { return m.item; }, kids: m.kids }))];
    const shown = maps.filter(m => m.id === (edit?.hub ? NEW : view.cur));
    if (view.last !== view.cur) { view.last = view.cur; view.mine = false; }
    const lines = document.createElementNS(SVG, 'svg'), stage = h('div', { className: 'map-stage' }, shown.map(m => [middle(m.id, m.id ? m.item.text : name), m.kids.length ? h('ul', { 'aria-label': `Topics of ${m.id ? m.item.text || 'the new map' : name}` }, m.kids.map(n => button(n, n.colour, true))) : null]).flat());
    lines.setAttribute('aria-hidden', 'true');
    // Each connection has a button on it: its label, or a dot. It comes before the bubbles, so it never covers one.
    const knots = new Map(ties.map(t => [t.key, edit?.tie === t.key ? h('div', { className: 'map-knot typing' }, typing('What links them?'))
      : h('button', { type: 'button', id: `map-l-${t.key}`, className: `map-knot${t.text ? '' : ' bare'}`, 'data-tie': t.key, 'aria-pressed': String(view.tie === t.key), 'aria-label': `Connection between ${called(t)}${t.text ? `: ${t.text}` : ''}` }, t.text)]));
    stage.prepend(lines, ...knots.values());
    // With a mouse, a connection can also be dragged out of the bubble that's selected.
    const grip = view.on !== null && !edit && !view.moving && !view.wipe && matchMedia('(hover:hover)').matches ? h('span', { className: 'map-grip', title: 'Drag to connect', 'aria-hidden': 'true' }) : null;
    if (grip) stage.append(grip);

    /* The buttons that float by whatever is selected */
    const act = (label, fn, cls = '') => h('button', { type: 'button', className: cls, onclick: fn }, label);
    const menu = () => {
      const t = !edit && view.tie && tieOf(view.tie);
      if (t && !ties.includes(t)) { const end = here(t.from) ? t.to : t.from; return [act(`Go to ${cut(textOf(end))}`, () => select(end)), act('Disconnect', () => part(t), 'bad'), act('Close', () => { view.tie = null; again(); })]; }
      if (t) return [act(t.text ? 'Change label' : 'Label', () => label(t)), act('Delete', () => part(t), 'bad'), act('Close', () => { view.tie = null; again(); })];
      if (view.on === null || edit || view.moving || view.linking !== null || (view.wipe && view.menu !== 'delete')) return null;
      const id = view.on, i = id && find(id), n = listed.get(id);
      const cancel = act('Cancel', () => select(view.wipe ? null : id));
      if (view.menu === 'delete') {
        const todos = (isHub(id) ? isOn(id) : below(id)).filter(isTask).length, many = todos === 1 ? 'the to-do' : `the ${todos} to-dos`;
        if (isHub(id) && todos) return [h('p', {}, `Also delete ${many} on it?`), act(`Delete ${todos === 1 ? 'it' : 'them'} too`, () => wipe(id, true), 'bad'), act(`Keep ${todos === 1 ? 'it' : 'them'} in To do`, () => wipe(id, false)), cancel];
        if (isHub(id)) return [h('p', {}, `Everything on “${cut(textOf(id))}” goes too.`), act('Delete this map', () => wipe(id, true), 'bad'), cancel];
        return [todos ? h('p', {}, `${todos === 1 ? 'One thing' : `${todos} things`} under it ${todos === 1 ? 'is' : 'are'} on your to-do list.`) : null, act(`Delete all ${below(id).length + 1}`, () => erase(id, true), 'bad'), act('Delete only this', () => erase(id), 'bad'), cancel];
      }
      const away = far(id).map(t => act(`Connected to ${cut(textOf(t.a === id ? t.b : t.a))}`, () => { pick(t.key); el.querySelector('.map-menu button')?.focus({ preventScroll: true }); }));
      if (isHub(id)) return [act('Add', () => write(id)), act('Connect', () => connect(id)), act('Rename', () => write('', id || null)), act('Delete this map', () => del(id, true), 'bad'), ...away];
      if (view.menu === 'color') return [h('div', { className: 'map-hues', role: 'group', 'aria-label': 'Color' }, ['Plain', 'Red', 'Blue', 'Green', 'Gold', 'Purple', 'Teal'].map((label, k) => h('button', { type: 'button', id: `map-hue-${k}`, className: `map-c${k ? k - 1 : 'p'}`, title: label, 'aria-label': label, 'aria-pressed': String((i.hue || 0) === k), onclick: () => paintIt(id, k) }))), act('Done', () => select(id))];
      if (view.menu === 'more') return [i.state === 'note' ? act('Make it a to-do', () => task(id)) : null, act('Connect', () => connect(id)), act('Color', () => { select(id, 'color'); el.querySelector('.map-hues button')?.focus({ preventScroll: true }); }), i.about ? act('Remove the detail', () => { view.menu = ''; change(s => { delete s.items.find(x => x.id === id).about; }, 'Detail removed'); }) : null, ...away, isTask(i) ? act('Done', () => { view.on = null; view.menu = ''; o.finish(id); }) : null, n.kids.length ? act(view.closed.has(id) ? 'Show what’s under it' : 'Hide what’s under it', () => { view.menu = ''; fold(id); }) : null,
        act('Move', () => { view.moving = id; view.on = null; view.menu = ''; view.want = `map-n-${view.cur}`; again(); }), isTask(i) ? act('Open the to-do', () => o.open(id)) : null,
        i.state !== 'note' && !n.kids.length ? act('Take off the map', () => { view.on = null; view.menu = ''; change(s => { const x = s.items.find(x => x.id === id); x.parent = ''; delete x.spot; delete x.onmap; }, 'Off the map. It’s still in To do'); }) : null, act('Back', () => select(id))];
      return [i.state === 'done' ? null : act('Add', () => write(id)), act('Detail', () => explain(id)), act('Rename', () => write('', id)), act('Delete', () => del(id), 'bad'), act('More', () => { select(id, 'more'); el.querySelector('.map-menu button')?.focus({ preventScroll: true }); })];
    };
    const does = menu(), bar = does && h('div', { className: 'map-menu', role: 'group', 'aria-label': `For ${view.tie ? 'this connection' : textOf(view.on)}` }, does);
    // A phone has no room beside a bubble, so there the buttons take the place of the hint, below the map.
    const docked = bar && (innerWidth < 700 || (view.tie && !ties.some(t => t.key === view.tie)));

    const tool = (d, title, fn) => { const b = h('button', { type: 'button', 'aria-label': title, title, onclick: fn }); b.innerHTML = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; return b; }, strayed = [...homes].some(([id, home]) => home === view.cur && id !== home && find(id)?.spot), any = maps.length;
    const small = innerWidth < 700, nearer = () => [tool('M6 12h12', 'Zoom out', () => { view.mine = true; zoom(1 / 1.25); }), tool('M6 12h12M12 6v12', 'Zoom in', () => { view.mine = true; zoom(1.25); })];
    const tools = h('div', { className: 'map-tools' }, items.some(i => i.state === 'done' && i.parent) ? h('button', { type: 'button', id: 'map-done', className: 'quiet', onclick: () => { view.done = !view.done; keep(); again(); } }, view.done ? 'Hide done' : 'Show done') : null,
      strayed ? h('button', { type: 'button', id: 'map-tidy', className: 'quiet', onclick: () => { view.mine = false; const all = new Set(o.logic.onMap({ items }, view.cur).map(i => i.id)); o.change(s => s.items.forEach(i => { if (all.has(i.id)) delete i.spot; }), 'Lined up'); } }, 'Line them up') : null,
      any ? h('div', { className: 'map-zoom', role: 'group', 'aria-label': 'Zoom' }, small ? null : nearer(), h('button', { type: 'button', className: 'map-whole', onclick: () => { view.mine = true; fit(true); } }, 'See it all')) : null);
    // Each map is a page of its own. The others are only named here while something could go to them.
    const tabs = maps.length > 1 && (view.moving || view.linking !== null) ? h('div', { className: 'map-tabs', role: 'group', 'aria-label': 'Your maps' }, maps.map(m => h('button', { type: 'button', id: `map-m-${m.id}`, 'aria-pressed': String(m.id === view.cur), onclick: () => { view.cur = m.id; view.mine = false; view.on = null; view.menu = ''; view.want = `map-m-${m.id}`; again(); } }, m.id ? m.item.text : name))) : null;
    const port = h('div', { className: 'map-port', role: 'group', 'aria-label': 'Mind map' }, stage, docked ? null : bar, tools,
      any ? null : h('div', { className: 'map-empty' }, h('p', {}, 'A map starts with one big thing in the middle.'), h('button', { type: 'button', id: 'map-start', className: 'main', onclick: () => write('', '', true) }, 'New map')));

    /* Along the bottom */
    const toMap = ids => { view.tray = false; if (ids.length === 1) { view.on = ids[0]; view.menu = ''; view.want = `map-n-${ids[0]}`; } change(s => ids.forEach(id => { const i = s.items.find(i => i.id === id); if (view.cur) i.parent = view.cur; else i.onmap = true; }), ids.length > 1 ? 'All on the map' : 'On the map. Drag it onto a topic'); };
    // One button for a new topic. Everything else waits under More. On a phone two fingers zoom, and the buttons for it are in here too.
    const tray = any ? h('details', { className: 'map-tray', open: view.tray, ontoggle: e => { view.tray = e.target.open; } }, h('summary', { id: 'map-tray' }, 'Map options'),
      h('div', {}, act('Delete things', () => { view.tray = false; view.on = view.tie = null; view.menu = ''; view.wipe = true; again(); }, 'line bad'), small ? h('div', { className: 'map-zoom', role: 'group', 'aria-label': 'Zoom' }, nearer()) : null,
        loose.length ? [h('p', {}, `${TAP} a to-do to put it on the map`), loose.map(i => h('button', { type: 'button', className: 'map-chip', id: `map-t-${i.id}`, 'data-tray': i.id, onclick: () => toMap([i.id]) }, i.text)), loose.length > 1 ? act('Add all', () => toMap(loose.map(i => i.id)), 'line') : null].flat() : null)) : null;
    const hint = view.wipe ? `${TAP} what you want to delete.` : view.linking !== null ? `${TAP} what “${cut(textOf(view.linking))}” connects to.` : view.moving ? `Where should “${cut(textOf(view.moving))}” go? ${TAP} a bubble.` : edit ? edit.tie ? 'Enter saves it.' : edit.hub ? 'Name it, then press Enter.' : edit.fresh ? 'Enter adds another. Leave it empty to stop.' : 'Enter saves it.' : any && listed.size && !view.dragged ? TAP === 'Tap' ? 'To move a topic, hold it, then drag.' : 'Drag a topic to move it.' : '';
    const foot = h('div', { className: 'map-foot' }, docked ? h('div', { className: 'map-dock' }, bar) : hint ? h('p', { role: 'status' }, hint) : null, h('div', {}, view.linking !== null ? act('Cancel', () => select(view.linking), 'line') : view.moving ? act('Cancel', () => { const id = view.moving; view.moving = ''; select(id); }, 'line') : view.wipe ? act('Stop deleting', () => { view.wipe = false; select(null); }, 'main')
      : !any ? [] : [act('New topic', () => write(view.cur), 'main'), edit ? null : tray].flat()));
    el.replaceChildren(h('div', { className: `map${view.moving ? ' moving' : ''}${view.linking !== null ? ' linking' : ''}${view.wipe ? ' wiping' : ''}` }, tabs || '', port, foot));

    /* Placing, panning and zooming */
    let press = 0, held = null, over = null, edge = 0, last = null, gap = 0, moved = false;
    const nodes = new Map([...stage.querySelectorAll('.map-node')].map(b => [b.dataset.map, b])), abouts = new Map([...stage.querySelectorAll('.map-about')].map(b => [b.dataset.about, b])), sizes = new Map(), isWide = () => port.clientWidth >= 700;
    let side = '';
    const place = () => {
      stage.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.z})`;
      // "See it all" is only there when some of it is out of sight. Its place is kept, so nothing moves.
      const whole = tools?.querySelector('.map-whole');
      if (whole && drawn) {
        const l = drawn.x * view.z + view.x, u = drawn.y * view.z + view.y, seen = l > -2 && u > -2 && l + drawn.w * view.z < port.clientWidth + 2 && u + drawn.h * view.z < port.clientHeight + 2;
        if (seen && document.activeElement === whole) stage.querySelector('.map-node')?.focus({ preventScroll: true });
        (whole.previousElementSibling ? whole : whole.parentElement).style.visibility = seen ? 'hidden' : '';
      }
      const p = bar && !docked && (view.tie ? drawn?.ties[view.tie] : drawn?.at[view.on]);
      if (!p) return;
      // The buttons go by it, wherever they hide the least: usually right under it.
      const W = port.clientWidth, H = port.clientHeight, w = bar.offsetWidth, t = bar.offsetHeight, z = view.z;
      const box = b => ({ x: b.x * z + view.x, y: b.y * z + view.y, w: b.w * z, h: b.h * z }), me = box(grip ? { ...p, y: p.y - 28, h: p.h + 28 } : p), mid = me.x + me.w / 2;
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
      drawn = sheet(shown, id => sizes.get(id), { wide: isWide(), closed: view.closed });
      if (held?.up) {
        // Only what's being dragged moves. Everything else keeps still, so there's something to aim at.
        const { base, ids, pid } = held, dx = pid === null ? 0 : base.at[pid].x - drawn.at[pid].x, dy = pid === null ? 0 : base.at[pid].y - drawn.at[pid].y, at = { ...base.at };
        for (const id of ids) if (drawn.at[id]) at[id] = { ...drawn.at[id], x: drawn.at[id].x + dx, y: drawn.at[id].y + dy };
        drawn = { ...base, at, lines: [...base.lines.filter(l => !ids.has(l.id)), ...drawn.lines.filter(l => ids.has(l.id)).map(l => ({ ...l, dx: l.dx + dx, dy: l.dy + dy }))] };
      }
      for (const [id, p] of Object.entries(drawn.at)) { const b = nodes.get(id), a = abouts.get(id), left = p.dir < 0, set = (e, x, y) => { e.style.left = `${x}px`; e.style.top = `${y}px`; e.classList.toggle('left', left); };
        set(b, left && a ? p.x + p.w - p.mw : p.x, p.y + (p.dy || 0));
        if (a) { const w = a.offsetWidth; p.inset === undefined ? set(a, left ? p.x : p.x + p.w - w, p.y + (p.h - a.offsetHeight) / 2) : set(a, left ? p.x + p.w - p.inset - w : p.x + p.inset, p.over ? p.y : p.y + p.mh + 5); a.classList.toggle('above', !!p.over); }
      }
      lines.replaceChildren(...drawn.lines.map(l => { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', l.d); p.setAttribute('transform', `translate(${l.dx} ${l.dy})`); p.setAttribute('class', `${nodes.get(l.id).closest('li').className}${l.fill ? ' thick' : ''}`); return p; }));
      drawn.ties = {};
      for (const t of ties) {
        const k = knots.get(t.key), w = k.offsetWidth, ht = k.offsetHeight, bare = k.classList.contains('bare'), c = tie(drawn.at, t.from, t.to, bare ? 20 : w, bare ? 20 : 26);
        drawn.ties[t.key] = { x: c.x - w / 2, y: c.y - ht / 2, w, h: ht };
        k.style.left = `${c.x - w / 2}px`; k.style.top = `${c.y - ht / 2}px`;
        // The one that's seen, and a wide clear one over it to press.
        for (const kind of ['tie', 'tie-press']) { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', c.d); p.setAttribute('class', `${kind}${view.tie === t.key ? ' on' : ''}`); if (kind === 'tie-press') p.dataset.tie = t.key; lines.append(p); }
      }
      if (grip) { const p = drawn.at[view.on]; grip.style.left = `${p.x + p.w / 2 - 11}px`; grip.style.top = `${p.y - 26}px`; }
    }
    let room = ''; // the space it was last arranged for
    const space = () => `${port.clientWidth} ${port.clientHeight}`;
    function arrange() {
      const w = port.clientWidth, wide = isWide();
      room = space();
      if (!w || !any) return;
      stage.style.setProperty('--w', `${wide ? 210 : Math.max(110, w / 2 - 50)}px`);
      nodes.forEach((b, id) => {
        const w = b.offsetWidth, h = b.offsetHeight, a = abouts.get(id), aw = a?.offsetWidth, ah = a?.offsetHeight, side = a?.classList.contains('side'), inset = b.classList.contains('top') ? 28 : 14;
        sizes.set(id, !a ? { w, h } : side ? { w: w + 12 + aw, h: Math.max(h, ah), mw: w, mh: h, dy: Math.max(0, ah - h) / 2 } : { w: Math.max(w, inset + aw), h: h + 5 + ah, mw: w, mh: h, dy: 0, inset });
      });
      draw();
      const shape = wide ? 'wide' : 'narrow';
      // It keeps fitting itself until the person moves it.
      // While typing it only moves enough to keep the box in sight.
      if (view.fitted !== shape || !(view.mine || edit)) { view.fitted = shape; view.mine = false; fit(); } else hold();
      if (edit) show(edit.tie || edit.about || (edit.fresh ? NEW : edit.id || ''));
    }
    // Brings a thing into sight without moving anything if it already is. On a phone, that means above the keyboard.
    function show(id) {
      const p = drawn?.at[id] || drawn?.ties?.[id]; if (!p) return;
      // While something is typed the map gets a little smaller, if that keeps all of it in sight.
      const near = (port.clientWidth - 32) / drawn.w;
      if (edit && near < view.z && near >= .85) { const k = near / view.z, cy = port.clientHeight / 2; view.x *= k; view.y = cy - (cy - view.y) * k; view.z = near; }
      const r = port.getBoundingClientRect(), v = globalThis.visualViewport, m = 16, z = view.z, w = port.clientWidth, x = p.x * z + view.x, y = p.y * z + view.y;
      const t = Math.max(120, Math.min(port.clientHeight, (v ? v.offsetTop + v.height : innerHeight) - r.top)), top = 12;
      view.x += x < m ? m - x : x + p.w * z > w - m ? Math.max(w - m - x - p.w * z, m - x) : 0;
      // If all of it fits across, none of it hangs off the side while something is typed.
      const l = drawn.x * z + view.x, over = l + drawn.w * z - (w - m);
      if (edit && drawn.w * z <= w - 2 * m + 1) view.x += l < m ? m - l : over > 0 ? -over : 0;
      view.y += y < top ? top - y : y + p.h * z > t - m ? Math.max(t - m - y - p.h * z, top - y) : 0;
      place();
    }
    arrange();
    const watch = new ResizeObserver(() => { if (space() !== room) arrange(); }); // it also calls once at the start, with nothing new
    watch.observe(port);
    signal.addEventListener('abort', () => { watch.disconnect(); drop(); });
    if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => { if (!signal.aborted) arrange(); });
    globalThis.visualViewport?.addEventListener('resize', () => { if (edit) show(edit.tie || edit.about || (edit.fresh ? NEW : edit.id || '')); }, { signal });
    port.addEventListener('focusin', e => { port.scrollTop = port.scrollLeft = 0; const id = e.target.dataset.map ?? e.target.dataset.tie; if (e.target.matches(':focus-visible') && id !== undefined) show(id); }, { signal });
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
      // As wide as the words, then taller, so large letters are never cut off.
      const wide = () => { box.style.width = `${Math.min(26, Math.max(8, (box.value || box.placeholder).length + 1))}ch`; box.style.height = 'auto'; box.style.height = `${box.scrollHeight}px`; };
      wide();
      arrange();
      box.addEventListener('input', () => { view.edit.text = box.value; wide(); arrange(); }, { signal });
      box.addEventListener('keydown', e => {
        if (e.isComposing) return; // still choosing letters, as in Japanese
        if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey && edit.fresh && box.value.trim())) { e.preventDefault(); e.stopPropagation(); commit(e.key === 'Tab' ? 'under' : 'more'); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); view.edit = null; if (edit.hub) return o.back(); if (edit.tie) return pick(edit.tie); if (edit.about) return select(edit.about); select(edit.fresh ? edit.parent : edit.id || ''); }
      }, { signal });
      // Kept if the page goes away part way through a word.
      for (const [on, name] of [[document, 'visibilitychange'], [globalThis, 'pagehide']]) on.addEventListener(name, () => { if ((name === 'pagehide' || document.hidden) && view.edit === edit && box.value.trim()) commit(); }, { signal, capture: true });
      box.addEventListener('blur', () => { if (document.hasFocus()) commit(); }, { signal });
      // A press elsewhere on the map keeps the box until the click lands, so the click isn't lost.
      el.firstChild.addEventListener('mousedown', e => { if (e.target !== box) e.preventDefault(); }, { signal });
      el.firstChild.addEventListener('click', e => { if (e.target === box || view.edit !== edit) return; const id = e.target.closest('[data-map]')?.dataset.map; commit(); if (id !== undefined && id !== NEW) select(id); }, { signal, capture: true });
    }

    /* Dragging. A mouse drags straight away; a finger holds first, unless the thing is already selected, so a swipe still moves the map. */
    const fingers = new Map();
    const spotKey = () => isWide() ? 'w' : 'n', carried = id => [id, ...under(items, id)].flatMap(x => [nodes.get(x), abouts.get(x)]).filter(Boolean);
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
    // Drawing a connection out to another bubble. Letting go anywhere else, or just pressing, asks for the other one instead.
    const pull = e => {
      e.preventDefault();
      const from = view.on, p = drawn.at[from], line = document.createElementNS(SVG, 'path'), off = new AbortController(), x0 = p.x + p.w / 2, y0 = p.y;
      let to = null;
      line.setAttribute('class', 'tie on'); lines.append(line); moved = true; if (bar) bar.hidden = true;
      grip.setPointerCapture(e.pointerId);
      const end = keep => { off.abort(); to?.classList.remove('over'); moved = false; if (keep && to) join(from, to.dataset.map); else if (keep) connect(from); else again(); };
      const on = { signal: AbortSignal.any ? AbortSignal.any([signal, off.signal]) : off.signal };
      grip.addEventListener('pointermove', m => {
        const [x, y] = point(m.clientX, m.clientY), t = document.elementsFromPoint(m.clientX, m.clientY).map(n => n.closest('.map-node')).find(Boolean), ok = t && el.contains(t) && t.dataset.map !== from ? t : null;
        line.setAttribute('d', `M${x0} ${y0}L${x} ${y}`);
        if (ok !== to) { to?.classList.remove('over'); to = ok; to?.classList.add('over'); }
      }, on);
      grip.addEventListener('pointerup', () => end(true), on);
      grip.addEventListener('pointercancel', () => end(false), on);
      addEventListener('keydown', k => { if (k.key === 'Escape') { k.stopImmediatePropagation(); end(false); } }, { ...on, capture: true });
    };
    port.addEventListener('pointerdown', e => {
      if (e.button || e.target.closest('.map-menu,.map-tools,.map-empty,textarea')) return;
      if (grip && e.target === grip) return pull(e);
      const b = e.target.closest('[data-map]');
      if (!fingers.size) moved = false;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size > 1) { const up = held?.up; drop(); moved = true; if (up) again(); const [p, q] = [...fingers.values()]; gap = q ? Math.hypot(p.x - q.x, p.y - q.y) : 0; return; }
      if (b?.dataset.map && !isHub(b.dataset.map) && !edit && !view.moving && !view.wipe && view.linking === null) { held = { id: b.dataset.map, x: e.clientX, y: e.clientY, now: e.pointerType === 'mouse' || b.dataset.map === view.on, up: false }; if (!held.now) press = setTimeout(() => held && lift(), 320); }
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
      if (to !== undefined) { view.dragged = true; keep(); return void go(was.id, to); }
      const { spot } = was.n.item;
      view.dragged = true; keep();
      o.change(s => { s.items.find(i => i.id === was.id).spot = spot; });
    };
    addEventListener('pointerup', lifted, { signal });
    addEventListener('pointercancel', lifted, { signal });
    port.addEventListener('contextmenu', e => { if (held) e.preventDefault(); }, { signal });
    // The click that ends a drag isn't a press.
    port.addEventListener('click', e => {
      if (moved && e.detail) { moved = false; return; }
      if (e.target.closest('.map-menu,.map-tools,.map-empty,textarea')) return;
      const id = e.target.closest('[data-map]')?.dataset.map;
      if (view.linking !== null) { if (id !== undefined) join(view.linking, id); return; }
      const knot = e.target.closest('[data-tie]')?.dataset.tie;
      if (knot && !view.moving) { if (view.wipe) part(tieOf(knot)); else if (view.tie === knot) label(tieOf(knot)); else pick(knot); return; }
      if (view.moving) { if (id !== undefined) go(view.moving, id); return; }
      if (id === NEW) return;
      const about = !view.wipe && e.target.closest('button[data-about]')?.dataset.about;
      if (about) return view.on === about || wideMap ? explain(about) : select(about); // on a phone the first press shows all of it
      if (view.wipe) { if (id !== undefined) del(id); return; }
      if (id === undefined) { if (view.on !== null || view.tie) select(null); }
      else if (view.on === id && !view.menu) write('', id || null); // pressing it again renames it
      else select(id);
    }, { signal });
    addEventListener('keydown', e => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      if (held?.up) { drop(); fingers.clear(); again(); }
      else if (view.linking !== null) select(view.linking);
      else if (view.tie) { const t = tieOf(view.tie); view.tie = null; view.want = `map-n-${t.from}`; again(); }
      else if (view.moving) { const id = view.moving; view.moving = ''; select(id); }
      else if (view.wipe) { view.wipe = false; select(null); }
      else if (view.menu) select(view.on);
      else if (view.on !== null) { const id = view.on; view.on = null; view.want = `map-n-${id}`; again(); }
    }, { signal });

    /* Arrow keys: up and down through the map, right to unfold, left to fold or go to the parent. Delete deletes. */
    stage.addEventListener('keydown', e => {
      const knot = !e.ctrlKey && !e.metaKey && !e.altKey && e.target.closest('button.map-knot');
      if (knot && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); return part(tieOf(knot.dataset.tie)); }
      if (knot && e.key === 'Tab' && !e.shiftKey && bar && knot.dataset.tie === view.tie) { e.preventDefault(); return bar.querySelector('button').focus(); }
      const b = e.target.closest('button.map-node'), all = [...nodes.values()], n = b && listed.get(b.dataset.map);
      if (!b || e.ctrlKey || e.metaKey || e.altKey) return;
      // Typing on a topic starts another one under it, so the letters aren't taken for shortcuts.
      if (/^\p{L}$/u.test(e.key) && !e.repeat && !e.isComposing && n?.item.state !== 'done' && !view.linking && !view.moving && !view.wipe) {
        e.preventDefault(); e.stopPropagation(); write(b.dataset.map);
        const box = el.querySelector('#map-type'); if (box) { box.value = e.key; box.dispatchEvent(new Event('input')); box.setSelectionRange(1, 1); }
        return;
      }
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
    if ((view.on !== null || view.tie) && !view.edit) show(view.tie || view.on);
  }
  // Which map to open on: its id, or 'new' for one waiting to be named. Before render().
  const go = id => { leave(); view.mine = false; view.cur = id === 'new' ? '' : id; if (id === 'new') { view.edit = { parent: '', id: '', hub: true, fresh: true, text: '' }; view.want = 'map-type'; } };
  // The same colours for the list, kept so a topic never changes sides when another one goes.
  const paint = items => { const was = JSON.stringify(view.slots), out = colours(items, view.slots); if (JSON.stringify(view.slots) !== was) keep(); return out; };
  root.MindMap = { render, go, close: leave, ...pure, colours: paint };
})(globalThis);
