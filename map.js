// The mind map. A topic is a note; anything can sit under anything else through its `parent`.
// Positions are worked out each time and never saved, so the map can't get messy.
(root => {
  /* The tree and its layout: no page code, so it can be tested. */
  const isTask = i => i.state !== 'note' && i.state !== 'done';
  // { topics: [{ item, kids, colour }], loose: [items] }. Missing parents and loops are treated as no parent.
  function tree(items, { done = false } = {}) {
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
    const topics = [], loose = [];
    for (const i of kids.get('') || []) {
      const n = prune(node(i));
      if (!n) continue;
      if (i.state === 'note' || n.kids.length) topics.push(n);
      else if (isTask(i)) loose.push(i);
    }
    topics.forEach((n, c) => { n.colour = c % 6; });
    return { topics, loose };
  }
  // Everywhere a thing can go, in map order, leaving out itself and whatever hangs from it.
  function places(topics, id) {
    const out = [], walk = (n, depth) => { if (n.item.id === id) return; out.push({ id: n.item.id, text: n.item.text, depth }); n.kids.forEach(k => walk(k, depth + 1)); };
    topics.forEach(n => walk(n, 0));
    return out;
  }
  // size(id) gives { w, h }; '' is the middle. Returns { at: { id: { x, y, w, h } }, lines, w, h }.
  function layout(topics, size, { wide = true, closed = new Set(), gx = 46, gy = 12 } = {}) {
    const at = {}, lines = [], c = size(''), shown = n => closed.has(n.item.id) ? [] : n.kids;
    if (wide) {
      const tall = n => n.tall = Math.max(size(n.item.id).h, shown(n).reduce((sum, k) => sum + tall(k) + gy, -gy));
      // Each topic goes to whichever side is shorter so far.
      const right = [], left = [];
      let r = 0, l = 0;
      for (const n of topics) { const t = tall(n) + gy * 2; if (r <= l) { right.push(n); r += t; } else { left.push(n); l += t; } }
      const put = (n, x, y, dir, from) => {
        const s = size(n.item.id), box = at[n.item.id] = { x: dir > 0 ? x : x - s.w, y: y + (n.tall - s.h) / 2, ...s };
        const x1 = dir > 0 ? from.x + from.w : from.x, y1 = from.y + from.h / 2, x2 = dir > 0 ? box.x : box.x + s.w, y2 = box.y + s.h / 2, m = (x1 + x2) / 2;
        lines.push({ id: n.item.id, d: `M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}` });
        const total = shown(n).reduce((sum, k) => sum + k.tall + gy, -gy);
        let ky = y + (n.tall - total) / 2;
        for (const k of shown(n)) { put(k, dir > 0 ? box.x + s.w + gx : box.x - gx, ky, dir, box); ky += k.tall + gy; }
      };
      at[''] = { x: -c.w / 2, y: -c.h / 2, ...c };
      for (const [side, dir] of [[right, 1], [left, -1]]) {
        let y = -(side.reduce((sum, n) => sum + n.tall + gy * 2, -gy * 2)) / 2;
        for (const n of side) { put(n, dir * (c.w / 2 + gx * 1.4), y, dir, at['']); y += n.tall + gy * 2; }
      }
    } else {
      // On a narrow screen it runs down the page, each level a little further in.
      let y = c.h + gy * 1.5;
      at[''] = { x: 0, y: 0, ...c };
      const put = (n, depth, from) => {
        const s = size(n.item.id), box = at[n.item.id] = { x: Math.min(depth, 6) * 24, y, ...s }, x1 = from.x + 11, y1 = from.y + from.h, y2 = y + s.h / 2;
        lines.push({ id: n.item.id, d: box.x > x1 ? `M${x1} ${y1}V${y2 - 9}Q${x1} ${y2} ${x1 + 9} ${y2}H${box.x}` : `M${x1} ${y1}V${y}` });
        y += s.h + gy * .75;
        shown(n).forEach(k => put(k, depth + 1, box));
      };
      topics.forEach((n, i) => { if (i) y += gy; put(n, 1, at['']); });
    }
    const b = Object.values(at), x0 = Math.min(...b.map(p => p.x)), y0 = Math.min(...b.map(p => p.y));
    return { at, lines, x: x0, y: y0, w: Math.max(...b.map(p => p.x + p.w)) - x0, h: Math.max(...b.map(p => p.y + p.h)) - y0 };
  }
  const pure = { tree, places, layout };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  /* The page. Everything is built with textContent, so nothing typed can become markup. */
  const KEY = 'just-this-map', SVG = 'http://www.w3.org/2000/svg';
  const view = { closed: new Set(), done: false, x: 0, y: 0, z: 1, fitted: '', on: '', moving: false, mine: false, draft: '', tray: false, want: '' };
  try { const p = JSON.parse(localStorage.getItem(KEY)); view.closed = new Set(p.closed); view.done = !!p.done; } catch {}
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ closed: [...view.closed], done: view.done })); } catch {} };
  const h = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== false) k in e && k !== 'list' && k !== 'form' ? e[k] = v : e.setAttribute(k, v === true ? '' : v);
    e.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
    return e;
  };
  const cut = t => t.length > 34 ? t.slice(0, 32).trim() + '…' : t;
  let host = null, opts = null, stop = null, drawn = null;

  function close() { stop?.abort(); stop = null; host = null; }
  function again() { if (host?.isConnected) render(host, opts); }
  function render(el, o) {
    const had = host === el && el.contains(document.activeElement) ? document.activeElement.id : '';
    close();
    host = el; opts = o; stop = new AbortController();
    const { signal } = stop, { topics, loose } = tree(o.items, { done: view.done }), find = id => o.items.find(i => i.id === id);
    const listed = new Map(); // id → node, for what is on the map
    const list = n => { listed.set(n.item.id, n); n.kids.forEach(list); };
    topics.forEach(list);
    if (view.on && !listed.has(view.on) && !loose.some(i => i.id === view.on)) { view.on = ''; view.moving = false; }
    const on = find(view.on), finished = o.items.some(i => i.state === 'done' && i.parent);
    const select = (id, focus = true) => { view.on = id; view.moving = false; if (focus) view.want = id ? `map-n-${id}` : 'map-n-'; again(); };

    /* The map itself: a real nested list, with each entry placed over the lines */
    const button = (n, colour) => {
      const i = n.item, open = !view.closed.has(i.id), size = n.kids.length;
      const b = h('button', { type: 'button', id: `map-n-${i.id}`, className: `map-node ${i.state === 'note' ? 'topic' : i.state}`, 'data-map': i.id, 'aria-pressed': String(i.id === view.on), 'aria-expanded': size ? String(open) : undefined },
        h('span', {}, i.text), i.state === 'note' ? null : h('span', { className: 'sr' }, i.state === 'done' ? ', done' : ', to do'), i.state === 'today' ? h('small', {}, 'Today') : null, size && !open ? h('small', {}, `${size} hidden`) : null);
      return h('li', { className: `map-c${colour}` }, b, size && open ? h('ul', {}, n.kids.map(k => button(k, colour))) : null);
    };
    const middle = h('button', { type: 'button', id: 'map-n-', className: 'map-node middle', 'data-map': '', 'aria-pressed': String(!view.on) }, 'My map');
    const lines = document.createElementNS(SVG, 'svg'), stage = h('div', { className: 'map-stage' }, middle, topics.length ? h('ul', { 'aria-label': 'Topics' }, topics.map(n => button(n, n.colour))) : null);
    lines.setAttribute('aria-hidden', 'true');
    stage.prepend(lines);
    const port = h('div', { className: 'map-port', role: 'group', 'aria-label': 'Mind map' }, stage,
      topics.length ? null : h('div', { className: 'map-empty' }, h('p', {}, 'Start with one big thing. Smaller things hang from it.'), h('div', {}, ['School', 'Home', 'Work'].map(t => h('button', { type: 'button', className: 'line', onclick: () => { view.want = 'map-text'; const i = opts.add(t, '', 'note'); if (i) view.on = i.id; again(); } }, t)))));
    const tool = (label, name, act) => h('button', { type: 'button', 'aria-label': name, onclick: act }, label);
    const tools = h('div', { className: 'map-tools' }, finished ? h('button', { type: 'button', id: 'map-done', className: 'quiet', onclick: () => { view.done = !view.done; keep(); again(); } }, view.done ? 'Hide done' : 'Show done') : null,
      topics.length ? [tool('−', 'Zoom out', () => { view.mine = true; zoom(1 / 1.25); }), tool('+', 'Zoom in', () => { view.mine = true; zoom(1.25); }), h('button', { type: 'button', className: 'quiet', onclick: () => { view.mine = false; fit(true); } }, 'Fit')] : null);

    /* Things that aren't on the map yet */
    const tray = loose.length ? h('details', { className: 'map-tray', open: view.tray, ontoggle: e => { view.tray = e.target.open; } }, h('summary', { id: 'map-tray' }, `Not on the map yet (${loose.length})`),
      h('ul', {}, loose.map(i => h('li', {}, h('button', { type: 'button', id: `map-n-${i.id}`, className: 'map-chip', 'data-map': i.id, 'aria-pressed': String(i.id === view.on) }, i.text))))) : null;

    /* One panel for whatever is selected */
    const add = state => {
      const box = document.getElementById('map-text'), text = box.value.replace(/\s+/g, ' ').trim();
      if (!text) return box.focus();
      const parent = listed.has(view.on) ? view.on : '';
      view.draft = ''; view.want = 'map-text';
      view.closed.delete(parent); keep();
      opts.add(text, parent, state);
      again();
    };
    const go = (id, to) => {
      const i = find(id), p = find(to);
      if (!i || i.parent === to || (to && !places(topics, id).some(x => x.id === to))) return false;
      if (!to && i.state !== 'note' && !listed.has(id)) return false;
      view.moving = false; view.want = `map-n-${id}`;
      if (to) { view.closed.delete(to); keep(); }
      opts.change(s => { const x = s.items.find(x => x.id === id); if (x) x.parent = to; }, p ? `Moved under ${cut(p.text)}` : i.state === 'note' || listed.get(id)?.kids.length ? 'Now a main topic' : 'Taken off the map');
      again();
      return true;
    };
    const mover = i => {
      const spots = places(topics, i.id).filter(p => p.id !== i.parent), off = listed.has(i.id) && i.parent;
      if (!spots.length && !off) return h('p', {}, 'Add another topic first, then you can put this under it.');
      const pick = h('select', { id: 'map-to' }, off ? h('option', { value: '' }, i.state === 'note' || listed.get(i.id).kids.length ? 'Main topic' : 'Take it off the map') : null, spots.map(p => h('option', { value: p.id }, '\u2003'.repeat(p.depth) + cut(p.text))));
      if (spots.length) pick.value = spots[0].id;
      return h('form', { className: 'map-row', onsubmit: e => { e.preventDefault(); go(i.id, pick.value); } }, h('label', { for: 'map-to' }, listed.has(i.id) ? 'Move under' : 'Put under'), pick, h('button', { className: 'line' }, listed.has(i.id) ? 'Move' : 'Put there'));
    };
    const adder = (label, hint, main) => h('form', { className: 'map-row', onsubmit: e => { e.preventDefault(); add(main); } },
      h('label', { className: 'sr', for: 'map-text' }, label), h('input', { id: 'map-text', value: view.draft, placeholder: hint, autocomplete: 'off', enterkeyhint: 'done', oninput: e => { view.draft = e.target.value; } }),
      h('button', { className: 'line' }, 'Add'), main === 'note' ? null : h('button', { type: 'button', className: 'quiet map-as', onclick: () => add('note') }, 'Add as a topic, not a to-do'));
    const quiet = (id, label, act) => h('button', { type: 'button', id, className: 'quiet', onclick: act }, label);
    const node = listed.get(view.on);
    const panel = h('div', { className: 'map-panel' },
      !on ? adder('A new topic', topics.length ? 'Add a topic' : 'Or type your own', 'note')
        : !node ? [h('b', {}, on.text), mover(on), h('div', { className: 'map-row' }, quiet('map-open', 'Open', () => opts.open(on.id)), quiet('map-shut', 'Close', () => select('')))]
        : [h('b', {}, on.text), view.moving ? mover(on) : on.state === 'done' ? null : adder(`Add under ${on.text}`, `Add under ${cut(on.text)}`, 'inbox'),
          h('div', { className: 'map-row' }, isTask(on) ? quiet('map-start', 'Start', () => opts.start(on.id)) : null, quiet('map-open', 'Open', () => opts.open(on.id)),
            quiet('map-move', view.moving ? 'Cancel' : 'Move', () => { view.moving = !view.moving; view.want = view.moving ? 'map-to' : 'map-move'; again(); }),
            node.kids.length ? quiet('map-fold', view.closed.has(on.id) ? 'Unfold' : 'Fold', () => fold(on.id)) : null, quiet('map-shut', 'Close', () => select('')))]);
    const fold = (id, to) => { const shut = to ?? !view.closed.has(id); shut ? view.closed.add(id) : view.closed.delete(id); keep(); again(); };
    el.replaceChildren(h('div', { className: 'map' }, h('div', { className: 'map-top' }, port, tools), tray, panel));

    /* Placing, panning and zooming */
    const nodes = new Map([...stage.querySelectorAll('.map-node')].map(b => [b.dataset.map, b]));
    const place = () => { stage.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.z})`; };
    // Some of the map always stays in sight.
    const hold = () => { const m = 60, z = view.z; view.x = Math.min(port.clientWidth - m - drawn.x * z, Math.max(m - (drawn.x + drawn.w) * z, view.x)); view.y = Math.min(port.clientHeight - m - drawn.y * z, Math.max(m - (drawn.y + drawn.h) * z, view.y)); place(); };
    const zoom = (by, cx = port.clientWidth / 2, cy = port.clientHeight / 2) => { const z = Math.min(2, Math.max(.35, view.z * by)), k = z / view.z; view.x = cx - (cx - view.x) * k; view.y = cy - (cy - view.y) * k; view.z = z; hold(); };
    function fit(whole) {
      const w = port.clientWidth, t = port.clientHeight, pad = 20, wide = w >= 700;
      const z = Math.min(1, (w - pad * 2) / drawn.w, wide || whole ? (t - pad * 2) / drawn.h : 1);
      view.z = Math.max(whole ? .35 : .7, z);
      view.x = wide ? w / 2 - (whole ? drawn.x + drawn.w / 2 : z < view.z ? 0 : drawn.x + drawn.w / 2) * view.z : pad - drawn.x * view.z;
      view.y = wide ? t / 2 - (z < view.z ? 0 : drawn.y + drawn.h / 2) * view.z : pad - drawn.y * view.z;
      hold();
    }
    function arrange() {
      const w = port.clientWidth, wide = w >= 700;
      if (!w) return;
      stage.classList.toggle('down', !wide);
      stage.style.setProperty('--w', `${wide ? 210 : Math.max(150, w - 130)}px`);
      drawn = layout(topics, id => { const b = nodes.get(id); return { w: b.offsetWidth, h: b.offsetHeight }; }, { wide, closed: view.closed });
      for (const [id, p] of Object.entries(drawn.at)) { const b = nodes.get(id); b.style.left = `${p.x}px`; b.style.top = `${p.y}px`; }
      lines.replaceChildren(...drawn.lines.map(l => { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', l.d); p.setAttribute('class', nodes.get(l.id).closest('li').className); return p; }));
      const shape = wide ? 'wide' : 'down';
      // It keeps fitting itself on a wide screen until the person moves it.
      if (view.fitted !== shape || (wide && !view.mine)) { view.fitted = shape; fit(); } else hold();
    }
    // Brings a node into sight without moving anything if it already is.
    function show(id) {
      const p = drawn?.at[id]; if (!p) return;
      const m = 16, z = view.z, w = port.clientWidth, t = port.clientHeight, x = p.x * z + view.x, y = p.y * z + view.y;
      view.x += x < m ? m - x : x + p.w * z > w - m ? Math.max(w - m - x - p.w * z, m - x) : 0;
      view.y += y < m ? m - y : y + p.h * z > t - m ? t - m - y - p.h * z : 0;
      place();
    }
    arrange();
    const watch = new ResizeObserver(arrange);
    watch.observe(port);
    signal.addEventListener('abort', () => { watch.disconnect(); drop(); });
    document.fonts?.ready.then(() => { if (!signal.aborted) arrange(); });
    port.addEventListener('focusin', e => { port.scrollTop = port.scrollLeft = 0; if (e.target.matches(':focus-visible') && e.target.dataset.map !== undefined) show(e.target.dataset.map); }, { signal });
    port.addEventListener('wheel', e => {
      if (!topics.length) return;
      e.preventDefault(); view.mine = true;
      const r = port.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) return zoom(Math.exp(-e.deltaY / 200), e.clientX - r.left, e.clientY - r.top);
      view.x -= e.shiftKey ? e.deltaY : e.deltaX; view.y -= e.shiftKey ? 0 : e.deltaY; hold();
    }, { signal, passive: false });

    /* Dragging. A mouse drags straight away; a finger holds first, so a swipe still moves the map. */
    const fingers = new Map();
    let press = 0, held = null, ghost = null, over = null, edge = 0, last = null, gap = 0, moved = false;
    const target = (x, y) => { const t = document.elementFromPoint(x, y)?.closest('.map-node'); return t && el.contains(t) && t.dataset.map !== held.id ? t : null; };
    const lift = () => {
      held.up = true; moved = true;
      ghost = h('div', { className: 'map-ghost' }, find(held.id).text);
      ghost.style.font = getComputedStyle(port).font;
      document.body.append(ghost);
      navigator.vibrate?.(10);
      drag(held.x, held.y);
      edge = requestAnimationFrame(slide);
    };
    const drag = (x, y) => {
      last = { x, y };
      ghost.style.translate = `${x + 10}px ${y + 10}px`;
      const t = target(x, y);
      if (t !== over) { over?.classList.remove('over'); over = t; over?.classList.add('over'); }
    };
    // Near an edge the map slides along, so places out of sight can be reached.
    const slide = () => {
      if (!ghost) return;
      const r = port.getBoundingClientRect(), { x, y } = last, m = 28, inside = Math.hypot(x - held.x, y - held.y) > 24 && x > r.left - 8 && x < r.right + 8 && y > r.top - 8 && y < r.bottom + 8;
      const dx = !inside ? 0 : x < r.left + m ? 6 : x > r.right - m ? -6 : 0, dy = !inside ? 0 : y < r.top + m ? 6 : y > r.bottom - m ? -6 : 0;
      if (dx || dy) { view.mine = true; view.x += dx; view.y += dy; hold(); drag(x, y); }
      edge = requestAnimationFrame(slide);
    };
    const drop = () => { clearTimeout(press); cancelAnimationFrame(edge); ghost?.remove(); ghost = null; over?.classList.remove('over'); over = null; held = null; };
    el.firstChild.addEventListener('pointerdown', e => {
      if (e.button) return;
      const b = e.target.closest('[data-map]'), inPort = port.contains(e.target);
      if (!b && !inPort) return;
      if (!fingers.size) moved = false;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, inPort });
      if (fingers.size > 1) { drop(); moved = true; const [p, q] = [...fingers.values()]; gap = Math.hypot(p.x - q.x, p.y - q.y); return; }
      if (b?.dataset.map) { held = { id: b.dataset.map, x: e.clientX, y: e.clientY, mouse: e.pointerType === 'mouse', up: false }; if (!held.mouse) press = setTimeout(() => held && lift(), 320); }
    }, { signal });
    addEventListener('pointermove', e => {
      const f = fingers.get(e.pointerId);
      if (!f) return;
      const dx = e.clientX - f.x, dy = e.clientY - f.y;
      if (fingers.size > 1) {
        f.x = e.clientX; f.y = e.clientY;
        const [p, q] = [...fingers.values()], now = Math.hypot(p.x - q.x, p.y - q.y), r = port.getBoundingClientRect();
        view.mine = true;
        if (gap && topics.length) zoom(now / gap, (p.x + q.x) / 2 - r.left, (p.y + q.y) / 2 - r.top);
        gap = now;
        return;
      }
      if (held?.up) return drag(e.clientX, e.clientY);
      if (!moved && Math.hypot(dx, dy) < 7) return;
      if (held?.mouse) return lift();
      clearTimeout(press); held = null;
      if (!f.inPort) return;
      moved = true;
      f.x = e.clientX; f.y = e.clientY;
      if (topics.length) { view.mine = true; view.x += dx; view.y += dy; hold(); }
    }, { signal });
    const lifted = e => {
      if (!fingers.delete(e.pointerId)) return;
      const id = held?.up && e.type === 'pointerup' ? held.id : '', to = id ? target(e.clientX, e.clientY)?.dataset.map : undefined;
      drop();
      if (to !== undefined) go(id, to);
    };
    addEventListener('pointerup', lifted, { signal });
    addEventListener('pointercancel', lifted, { signal });
    // Once something is lifted, the browser mustn't start scrolling the page or the tray.
    el.firstChild.addEventListener('touchmove', e => { if (ghost) e.preventDefault(); }, { signal, passive: false });
    el.firstChild.addEventListener('contextmenu', e => { if (held || ghost) e.preventDefault(); }, { signal });
    el.firstChild.addEventListener('click', e => {
      if (moved && e.detail) { moved = false; if (e.target.closest('[data-map]') || port.contains(e.target)) { e.preventDefault(); return; } }
      const b = e.target.closest('[data-map]');
      if (b) select(b.dataset.map);
      else if (port.contains(e.target) && view.on) select('', false);
    }, { signal });
    addEventListener('keydown', e => {
      if (e.key !== 'Escape' || !(ghost || (view.on && el.contains(document.activeElement)))) return;
      if (ghost) return drop();
      if (view.moving) { view.moving = false; view.want = 'map-move'; again(); } else select('');
    }, { signal });

    /* Arrow keys: up and down through the map, right to unfold, left to fold or go to the parent */
    stage.addEventListener('keydown', e => {
      const b = e.target.closest('.map-node'), all = [...nodes.values()], n = b && listed.get(b.dataset.map);
      if (!b || e.ctrlKey || e.metaKey || e.altKey) return;
      const shut = n && view.closed.has(n.item.id);
      let to;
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
    if (f && el.contains(f)) f.focus({ preventScroll: true });
    if (view.on && f) show(view.on);
  }
  root.MindMap = { render, close, ...pure };
})(globalThis);
