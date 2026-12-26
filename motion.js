// Small movements, so changes are easy to follow. render() rebuilds the page, so nothing here is tied to the markup:
// it compares what was there with what is there now, and moves only what changed. Presses never wait for it.
(root => {
  const html = document.documentElement, sheet = document.getElementById('sheet'), less = matchMedia('(prefers-reduced-motion: reduce)');
  const calm = () => less.matches || html.hasAttribute('data-still') || document.hidden;
  const OUT = 'cubic-bezier(.2,.7,.3,1)', ROWS = '.todo[data-id],[data-group]>h2';
  const shown = view => [...view.querySelectorAll(ROWS)].filter(e => e.checkVisibility?.() ?? true); // not the ones folded away
  const nameOf = e => e.dataset.id || `= ${e.parentElement.dataset.group}`, isRow = e => !!e.dataset.id;
  let key = '', was = null, page = null;
  const fresh = new Map(); // when each new row began to appear

  // Two renders often come close together. The second picks up where the first had got to.
  const play = (e, frames, duration, at) => { const gone = performance.now() - at; if (gone < duration) e.animate(frames, { duration, easing: OUT, delay: -gone }); };
  const ghost = (e, r, extra) => {
    const g = e.cloneNode(true), now = [...e.querySelectorAll('input,textarea,select,canvas')];
    g.querySelectorAll('input,textarea,select,canvas').forEach((c, n) => { if (c.matches('canvas')) c.getContext('2d')?.drawImage(now[n], 0, 0); else { c.value = now[n].value; c.checked = now[n].checked; } });
    for (const x of [g, ...g.querySelectorAll('[id]')]) x.removeAttribute('id');
    g.removeAttribute('data-id');
    g.classList.add('leaving');
    g.inert = true;
    g.setAttribute('aria-hidden', 'true');
    Object.assign(g.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, margin: 0, pointerEvents: 'none' }, extra);
    document.body.append(g);
    g.scrollTop = e.scrollTop;
    g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {}).then(() => g.remove());
    return g;
  };

  // A copy of the sheet fades out, so the sheet itself is closed and out of the way at once.
  const leave = () => {
    if (!sheet.open || calm()) return;
    const shade = document.createElement('div');
    shade.className = 'leaving shade';
    document.body.append(shade);
    shade.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {}).then(() => shade.remove());
    ghost(sheet, sheet.getBoundingClientRect(), { zIndex: 5, maxHeight: 'none' });
  };
  const shut = sheet.close;
  sheet.close = function (...a) { leave(); return shut.apply(this, a); };
  sheet.addEventListener('cancel', e => { if (e.target === sheet && !e.defaultPrevented) leave(); });
  document.addEventListener('submit', e => { if (e.target.method === 'dialog' && !e.defaultPrevented) leave(); });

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
    turn(e) { if (!calm()) for (const c of e.children) c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' }); },
    before(view) {
      was = null;
      if (calm()) return;
      const dial = view.querySelector('.dial'), a = document.activeElement;
      was = { dial: dial?.getBoundingClientRect(), ticked: a?.matches('.todo .tick') ? a.closest('li').dataset.id : '', rows: new Map(shown(view).map(e => [nameOf(e), { e, r: e.getBoundingClientRect() }])) };
    },
    after(view, tab, phase = '') {
      const old = key, next = `${tab} ${phase}`, t = performance.now(), before = was;
      key = next;
      was = null;
      if (!before) { page = null; return fresh.clear(); }
      if (old && old !== next) page = { at: t, whole: old.split(' ')[0] !== tab, dial: before.dial };
      if (page && t - page.at < 220) {
        // Only the words fade. The scene and its shade stay put.
        const fade = [{ opacity: 0 }, { opacity: 1 }];
        if (page.whole) view.querySelectorAll(':is(.strip,.hero,.now)>:not(.pane,.dial),.list,.home,.map').forEach(e => play(e, fade, 200, page.at));
        else {
          view.querySelectorAll('.now>:not(.clock),.clock>:not(.dial),.ends').forEach(e => play(e, fade, 220, page.at));
          const dial = view.querySelector('.dial'), a = page.dial, b = dial?.getBoundingClientRect();
          // The pond is drawn inside its dial, so that one doesn't slide.
          if (a?.width && b?.width && !dial.querySelector('.pane')) play(dial, [{ transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width})` }, { transform: 'none' }], 220, page.at);
        }
        return;
      }
      page = null;
      const rows = shown(view), names = rows.map(nameOf), here = new Set(names);
      const added = rows.filter(e => isRow(e) && !before.rows.has(nameOf(e))), gone = [...before.rows].filter(([n, x]) => isRow(x.e) && !here.has(n));
      const stayed = names.filter(n => before.rows.has(n)), order = [...before.rows.keys()].filter(n => here.has(n));
      for (const [n, at] of fresh) if (t - at > 220) fresh.delete(n);
      // One or two things changing is worth showing. A whole new list, or a new order, is not.
      if (added.length > 2 || gone.length > 2 || stayed.join('\n') !== order.join('\n')) return;
      if (before.rows.size) for (const e of added) fresh.set(nameOf(e), t);
      const seen = r => r.bottom > 0 && r.top < innerHeight;
      for (const [n, { e, r }] of gone) if (seen(r)) { const g = ghost(e, r, { zIndex: 1 }); if (n === before.ticked) g.classList.add('ticked'); }
      for (const e of rows) {
        const n = nameOf(e), r = e.getBoundingClientRect(), a = before.rows.get(n)?.r;
        if (fresh.has(n)) play(e, [{ opacity: 0 }, { opacity: 1 }], 220, fresh.get(n));
        if (a && Math.abs(a.top - r.top) > 1 && Math.abs(a.top - r.top) < 260 && (seen(a) || seen(r))) e.animate([{ transform: `translateY(${a.top - r.top}px)` }, { transform: 'none' }], { duration: 200, easing: OUT });
      }
    }
  };
})(globalThis);
