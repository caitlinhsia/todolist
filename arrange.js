// Moving to-dos around by dragging. A mouse drags straight away; a finger holds first, so a swipe still scrolls.
// It only works out where something was dropped. What that means is decided by put() in logic.js.
(root => {
  const HOLD = 350, EDGE = 70, OPEN = 500;
  // o: { on(): whether dragging is allowed, starting(id): shows places that are empty, refuses(id, key): why not, drop(id, key, before), done(): it was let go }
  function start(view, o) {
    let held = null, press = 0, swallow = false;
    const line = document.createElement('li');
    line.className = 'land'; line.setAttribute('aria-hidden', 'true');
    // Days side by side are apart across the page, not only down it.
    const far = (sec, x, y) => { const r = sec.getBoundingClientRect(); return Math.hypot(Math.max(r.left - x, x - r.right, 0), Math.max(r.top - y, y - r.bottom, 0)); };
    const rows = sec => [...sec.querySelectorAll('.todo')].filter(r => r !== held.row);

    function lift() {
      clearTimeout(press);
      const { row, id, x, y } = held, was = row.getBoundingClientRect();
      held.up = true;
      const ghost = held.ghost = row.cloneNode(true);
      ghost.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
      ghost.className += ' ghost'; ghost.setAttribute('aria-hidden', 'true'); ghost.style.width = `${was.width}px`;
      ghost.append(held.why = Object.assign(document.createElement('b'), { className: 'why' }));
      held.dx = x - was.left; held.dy = y - was.top;
      row.classList.add('lifted');
      document.body.classList.add('moving');
      o.starting(id);
      // Empty places appear above it: keep it under the pointer where the page can scroll that far.
      scrollBy(0, row.getBoundingClientRect().top - was.top);
      held.no = new Map([...view.querySelectorAll('[data-group]')].map(sec => [sec, o.refuses(id, sec.dataset.group)]));
      for (const [sec, why] of held.no) sec.classList.toggle('no', !!why);
      document.body.append(ghost);
      navigator.vibrate?.(12);
      aim();
      held.frame = requestAnimationFrame(roll);
    }
    // Where it would land: marked by a line between rows, or by the reason it can't.
    function aim() {
      const { x, y, ghost, dx, dy } = held;
      ghost.style.transform = `translate(${x - dx}px,${y - dy}px)`;
      const sec = [...held.no.keys()].reduce((a, b) => !a || far(b, x, y) < far(a, x, y) ? b : a, null);
      const why = sec ? held.no.get(sec) : '';
      held.why.textContent = why;
      if (!sec || why) { line.remove(); held.sec?.classList.remove('into'); held.shut = held.sec = held.to = null; return; }
      // A folded group takes it at the top. Held there a moment, it opens, to show where else it could go.
      const shut = sec.querySelector('details:not([open])');
      if (shut !== held.shut) { held.sec?.classList.remove('into'); held.shut = shut; held.sec = shut && sec; held.since = performance.now(); shut && sec.classList.add('into'); }
      if (shut) { line.remove(); held.to = { key: sec.dataset.group, before: rows(sec)[0]?.dataset.id || '' }; return; }
      const next = rows(sec).find(r => { const b = r.getBoundingClientRect(); return y < b.top + b.height / 2; });
      const before = next ? next.dataset.id : sec.querySelector('.rest')?.dataset.next || '';
      held.to = { key: sec.dataset.group, before };
      const ul = sec.querySelector('ul');
      if (line.parentNode !== ul || line.nextSibling !== (next || null)) ul.insertBefore(line, next || null);
    }
    // Scrolls when held near the top or bottom.
    function roll() {
      if (!held?.up) return;
      const bar = document.querySelector('nav')?.getBoundingClientRect(), low = bar && bar.top > innerHeight / 2 ? bar.top : innerHeight, y = held.y;
      const by = y < EDGE ? (y - EDGE) / 5 : y > low - EDGE ? (y - low + EDGE) / 5 : 0;
      if (by) { const at = scrollY; scrollBy(0, Math.max(-16, Math.min(16, by))); if (scrollY !== at) aim(); }
      const wide = view.querySelector('.board'), w = wide?.getBoundingClientRect(), side = !w ? 0 : held.x < w.left + EDGE ? (held.x - w.left - EDGE) / 5 : held.x > w.right - EDGE ? (held.x - w.right + EDGE) / 5 : 0;
      if (side) { const at = wide.scrollLeft; wide.scrollLeft += Math.max(-16, Math.min(16, side)); if (wide.scrollLeft !== at) aim(); }
      if (held.shut && !by && far(held.sec, held.x, y) === 0 && performance.now() - held.since > OPEN) { held.shut.open = true; aim(); }
      held.frame = requestAnimationFrame(roll);
    }
    function end(drop) {
      clearTimeout(press);
      const h = held;
      held = null;
      if (!h?.up) return;
      cancelAnimationFrame(h.frame);
      h.ghost.remove(); line.remove(); h.sec?.classList.remove('into');
      document.body.classList.remove('moving');
      h.row.classList.remove('lifted');
      // The click that ends a drag isn't a press.
      swallow = true; setTimeout(() => swallow = false, 60);
      if (drop && h.to) o.drop(h.id, h.to.key, h.to.before); else o.done();
    }
    view.addEventListener('pointerdown', e => {
      if (held) return end(false); // a second finger
      const row = e.target.closest?.('.todo[data-id]');
      if (!row || e.button || !o.on()) return;
      held = { row, id: row.dataset.id, x: e.clientX, y: e.clientY, fromX: e.clientX, fromY: e.clientY, pointer: e.pointerId, mouse: e.pointerType === 'mouse', up: false };
      if (!held.mouse) press = setTimeout(() => held && lift(), HOLD);
    });
    addEventListener('pointermove', e => {
      if (!held || e.pointerId !== held.pointer) return;
      if (held.mouse && !e.buttons) return end(false); // let go outside the window
      held.x = e.clientX; held.y = e.clientY;
      if (held.up) return aim();
      if (Math.hypot(held.x - held.fromX, held.y - held.fromY) < (held.mouse ? 6 : 10)) return;
      if (held.mouse) lift(); else end(false); // a swipe
    });
    addEventListener('pointerup', e => { if (held && e.pointerId === held.pointer) end(true); });
    addEventListener('pointercancel', e => { if (held && e.pointerId === held.pointer) end(false); });
    addEventListener('blur', () => end(false));
    addEventListener('keydown', e => { if (e.key === 'Escape' && held?.up) { e.preventDefault(); end(false); } }, true);
    view.addEventListener('touchmove', e => { if (held?.up && e.cancelable) e.preventDefault(); }, { passive: false });
    view.addEventListener('contextmenu', e => { if (held && !held.mouse) e.preventDefault(); });
    addEventListener('click', e => { if (swallow) { swallow = false; e.preventDefault(); e.stopPropagation(); } }, true);
    return { busy: () => !!held?.up, cancel: () => end(false) };
  }
  root.Arrange = { start };
})(globalThis);
