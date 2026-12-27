// Swiping a to-do to the left deletes it. Only for a finger or a pen: with a mouse there's a button on the row.
// It only follows the finger. What letting go does is up to app.js.
(root => {
  const FAR = 104, START = 12;
  // o: { on(): whether swiping is allowed, drop(id): it was swept away }
  function start(view, o) {
    let held = null, swallow = false;
    const settle = row => { row.style.transform = ''; row.classList.remove('sweeping', 'enough'); row.querySelector(':scope>.away')?.remove(); };
    function end(drop) {
      const h = held;
      held = null;
      if (!h?.going) return;
      swallow = true; setTimeout(() => swallow = false, 60);
      const go = drop && h.by <= -FAR;
      if (!go || !o.drop(h.id)) settle(h.row);
    }
    view.addEventListener('pointerdown', e => {
      if (held) return end(false); // a second finger
      const row = e.target.closest?.('.todo[data-id]');
      if (row && e.pointerType !== 'mouse' && e.isPrimary && o.on()) held = { row, id: row.dataset.id, pointer: e.pointerId, x: e.clientX, y: e.clientY, by: 0, going: false };
    });
    addEventListener('pointermove', e => {
      if (!held || e.pointerId !== held.pointer) return;
      const by = e.clientX - held.x, down = Math.abs(e.clientY - held.y);
      if (!held.going) {
        if (Math.max(Math.abs(by), down) < START) return;
        if (by > 0 || down > -by || !o.on() || !held.row.isConnected) { held = null; return; } // scrolling, being moved, or drawn again
        held.going = true;
        held.row.classList.add('sweeping');
        held.row.append(Object.assign(document.createElement('b'), { className: 'away', textContent: 'Delete', ariaHidden: 'true' }));
      }
      held.by = Math.min(0, by);
      held.row.style.transform = `translateX(${held.by}px)`;
      held.row.classList.toggle('enough', held.by <= -FAR);
    });
    addEventListener('pointerup', e => { if (held && e.pointerId === held.pointer) end(true); });
    addEventListener('pointercancel', e => { if (held && e.pointerId === held.pointer) end(false); });
    // Letting go isn't a press.
    addEventListener('click', e => { if (swallow) { swallow = false; e.preventDefault(); e.stopPropagation(); } }, true);
    return { busy: () => !!held?.going };
  }
  root.Swipe = { start };
})(globalThis);
