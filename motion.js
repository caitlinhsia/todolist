// Small movements, so changes are easy to follow. render() rebuilds the page, so nothing here is tied to the markup:
// it compares what was there with what is there now, and moves only what changed. Presses never wait for it.
(root => {
  const html = document.documentElement, sheet = document.getElementById('sheet'), less = matchMedia('(prefers-reduced-motion: reduce)');
  const calm = () => less.matches || html.hasAttribute('data-still') || document.hidden;
  // One kind of movement everywhere: this long, easing out. Things slide to where they now belong, new words fade in, and what goes is gone first, so words don't cross. The same as --soften in style.css.
  const TIME = 200, GONE = 120, OUT = 'cubic-bezier(.2,.7,.3,1)', IN = [{ opacity: 0 }, { opacity: 1 }];
  // The to-dos and the headings of their groups, then everything else that gets pushed along by them.
  const ROWS = '.todo[data-id],[data-group]>h2,[data-fold]>summary,#also-line,#add,#plan,.upnext .row,.home .head,.week,.spread,.rest,.tools';
  const shown = view => [...view.querySelectorAll(ROWS)].filter(e => e.checkVisibility?.() ?? true); // not the ones folded away
  const isRow = e => e.matches('.todo'), nameOf = e => isRow(e) ? e.dataset.id : `= ${e.id || e.className} ${e.closest('[data-group]')?.dataset.group || ''}`;
  let key = '', was = null, page = null;
  const fresh = new Map(); // when each new row began to appear

  // Two renders often come close together. The second picks up where the first had got to.
  const play = (e, frames, at) => { const gone = performance.now() - at; if (gone < TIME) e.animate(frames, { duration: TIME, easing: OUT, delay: -gone }); };
  const seen = r => r.bottom > 0 && r.top < innerHeight;
  // Slides something from where it was. From further off than half a screen it would only be a blur.
  const slide = (e, a) => { const b = e.getBoundingClientRect(), by = a.top - b.top; if (Math.abs(by) > 1 && Math.abs(by) < innerHeight / 2 && (seen(a) || seen(b))) e.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: TIME, easing: OUT }); };
  const ghost = (e, r, extra, host = document.body) => {
    const g = e.cloneNode(true), now = [...e.querySelectorAll('input,textarea,select,canvas')];
    g.querySelectorAll('input,textarea,select,canvas').forEach((c, n) => { if (c.matches('canvas')) c.getContext('2d')?.drawImage(now[n], 0, 0); else { c.value = now[n].value; c.checked = now[n].checked; } });
    for (const x of [g, ...g.querySelectorAll('[id]')]) x.removeAttribute('id');
    g.removeAttribute('data-id');
    g.classList.add('leaving');
    g.inert = true;
    g.setAttribute('aria-hidden', 'true');
    Object.assign(g.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, margin: 0, pointerEvents: 'none' }, extra);
    host.append(g);
    g.scrollTop = e.scrollTop;
    g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: GONE, easing: OUT, fill: 'forwards' }).finished.catch(() => {}).then(() => g.remove());
    return g;
  };

  // A copy of the sheet fades out, so the sheet itself is closed and out of the way at once.
  const leave = () => {
    if (!sheet.open || calm()) return;
    ghost(sheet, sheet.getBoundingClientRect(), { zIndex: 5, maxHeight: 'none' });
  };
  const shut = sheet.close;
  sheet.close = function (...a) { leave(); return shut.apply(this, a); };
  sheet.addEventListener('cancel', e => { if (e.target === sheet && !e.defaultPrevented) leave(); });
  document.addEventListener('submit', e => { if (e.target.method === 'dialog' && !e.defaultPrevented) leave(); });

  // Folding and unfolding. What's below slides along, and what's inside fades.
  addEventListener('click', e => {
    const d = e.target.closest?.('summary')?.parentElement;
    if (!d || e.defaultPrevented || calm() || d.matches('.map-tray')) return;
    e.preventDefault();
    const inside = [...d.children].slice(1), were = [], top = d.closest('#view,dialog') || document.body;
    for (let n = d; n && n !== top; n = n.parentElement) for (const x of n.parentElement.children) if (x !== n) were.push([x, x.getBoundingClientRect()]);
    const words = d.querySelector('summary>span'), title = words?.querySelector('h2'), stood = title?.getBoundingClientRect();
    if (d.open) for (const x of inside) { const r = x.getBoundingClientRect(); if (r.height && seen(r)) ghost(x, r, { zIndex: 1 }, d.parentElement); }
    d.open = !d.open;
    if (d.open) for (const x of inside) x.animate(IN, { duration: TIME, easing: OUT });
    for (const [x, r] of were) if (r.height) slide(x, r);
    if (title) slide(words, { top: words.getBoundingClientRect().top + stood.top - title.getBoundingClientRect().top, bottom: stood.bottom });
  });

  // The ring round the time shortens over the second, in steps too small to see. A CSS transition would redraw it on every frame of the screen, all the time the timer runs.
  let ringing = 0;
  function ring(dial, gone) {
    clearTimeout(ringing);
    const from = +dial.style.getPropertyValue('--gone') || 0, by = gone - from, to = v => dial.style.setProperty('--gone', v.toFixed(5));
    const steps = calm() ? 1 : Math.min(20, Math.max(1, Math.ceil(Math.abs(by) * dial.offsetWidth * 3 * (devicePixelRatio || 1) / .5))); // half a dot each
    let n = 0;
    (function step() { to(from + by * ++n / steps); if (n < steps && dial.isConnected) ringing = setTimeout(step, 1000 / steps); })();
  }

  root.Motion = {
    ring,
    // One sheet giving way to another: the new words fade in.
    turn(e) { if (!calm()) for (const c of e.children) c.animate(IN, { duration: TIME, easing: OUT }); },
    // Something small that goes: it fades, then it's taken away.
    out(e, done) {
      e.getAnimations().forEach(a => a.cancel());
      if (calm() || !e.firstChild) return done();
      e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: GONE, easing: OUT }).finished.then(done, () => {});
    },
    stay(e) { e.getAnimations().forEach(a => a.cancel()); },
    // A change made in place, without a new page.
    shift(view, change) {
      const were = calm() ? [] : shown(view).map(e => [e, e.getBoundingClientRect()]);
      change();
      for (const [e, r] of were) if (e.isConnected) slide(e, r);
    },
    before(view) {
      was = null;
      if (calm()) return;
      const dial = view.querySelector('.dial'), a = document.activeElement;
      was = { now: !!view.querySelector('.now'), next: view.querySelector('.upnext h2')?.textContent, dial: dial?.getBoundingClientRect(), ticked: a?.matches('.todo .tick') ? a.closest('li').dataset.id : '', rows: new Map(shown(view).map(e => [nameOf(e), { e, r: e.getBoundingClientRect() }])) };
    },
    after(view, tab, phase = '') {
      const old = key, at = `${tab} ${phase}`, t = performance.now(), before = was;
      key = at;
      was = null;
      if (!before) { page = null; return fresh.clear(); }
      if (old && old !== at) page = { at: t, whole: old.split(' ')[0] !== tab || !before.now || !view.querySelector('.now'), dial: before.dial };
      if (page && t - page.at < TIME) {
        // Only the words fade. The scene and its shade stay put.
        if (page.whole) view.querySelectorAll(':is(.strip,.hero,.now)>:not(.pane,.dial),.list,.home,.map').forEach(e => play(e, IN, page.at));
        else {
          view.querySelectorAll('.now>:not(.clock),.clock>:not(.dial),.ends').forEach(e => play(e, IN, page.at));
          const dial = view.querySelector('.dial'), a = page.dial, b = dial?.getBoundingClientRect();
          // The pond is drawn inside its dial, so that one doesn't slide.
          if (a?.width && b?.width && !dial.querySelector('.pane')) play(dial, [{ transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width})` }, { transform: 'none' }], page.at);
        }
        return;
      }
      page = null;
      // The next thing on Home, once it's a different one.
      const next = view.querySelector('.upnext h2');
      if (next && before.next && before.next !== next.textContent) for (const e of next.parentElement.children) if (!e.matches('.row')) play(e, IN, t);
      const rows = shown(view), names = rows.map(nameOf), here = new Set(names);
      const added = rows.filter(e => isRow(e) && !before.rows.has(nameOf(e))), gone = [...before.rows].filter(([n, x]) => isRow(x.e) && !here.has(n));
      const stayed = names.filter(n => before.rows.has(n)), order = [...before.rows.keys()].filter(n => here.has(n));
      for (const [n, at] of fresh) if (t - at > TIME) fresh.delete(n);
      // One or two things changing is worth showing. A whole new list, or a new order, is not.
      if (added.length > 2 || gone.length > 2 || stayed.join('\n') !== order.join('\n')) return;
      if (before.rows.size) for (const e of added) fresh.set(nameOf(e), t);
      for (const [n, { e, r }] of gone) if (seen(r)) { const g = ghost(e, r, { zIndex: 1 }); if (n === before.ticked) g.classList.add('ticked'); }
      for (const e of rows) {
        const n = nameOf(e), a = before.rows.get(n)?.r;
        if (fresh.has(n)) play(e, IN, fresh.get(n));
        if (a) slide(e, a);
      }
    }
  };
})(globalThis);
