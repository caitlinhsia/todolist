// A quiet screen: a few seconds into a timer, everything but the dial, the task and its one button fades away.
// Moving the mouse, pressing a key or tapping an empty spot brings it all back. What fades is chosen in quiet.css.
// Nothing is taken off the page: the space stays, a screen reader still finds it, and the keyboard's focus shows it.
(root => {
  const AFTER = 5000;
  // Whether a press reaches a button that can't be seen, and so should only show it.
  // A screen reader's press has no size. It has read the button out, so it goes through.
  const unseen = (e, faded) => faded && !(e.width === 0 && e.height === 0) && !(e.pointerType === 'mouse' && e.width === 1 && e.height === 1 && e.pressure === 0 && e.detail === 0);
  // A mouse nudged by the desk, or a page moving under it, isn't someone looking for a button.
  const moved = (a, b) => !a || Math.hypot(a.x - b.x, a.y - b.y) > 3;
  const pure = { AFTER, unseen, moved };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  const body = document.body, FADES = '[data-fades],header,nav';
  let on = false, key = '', timer = 0, at = null, swallow = false;
  const quiet = () => body.hasAttribute('data-quiet');
  const busy = () => !!document.querySelector('dialog[open]') || !!document.activeElement?.matches('input,textarea') && !!document.activeElement.value;
  function wait() {
    clearTimeout(timer);
    if (on) timer = setTimeout(() => { if (busy()) wait(); else body.setAttribute('data-quiet', ''); }, AFTER);
  }
  function wake() { body.removeAttribute('data-quiet'); wait(); }
  // Called after every redraw. go: a timer is running and nothing needs choosing. now: what's on screen; when that changes, everything shows again.
  function set(go, now) {
    if (go === on && now === key) return;
    on = go; key = now;
    wake();
  }

  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const to = { x: e.clientX, y: e.clientY };
    if (!moved(at, to)) return;
    at = to; if (on) wake();
  }, { passive: true, capture: true });
  addEventListener('pointerdown', e => {
    swallow = false;
    if (!on) return;
    if (!quiet()) return wait();
    const hidden = e.target.closest?.(FADES);
    swallow = !!unseen(e, hidden && +getComputedStyle(hidden).opacity < .25); // while it's still fading it can be seen, so the press counts
    // One done, a step, the box for thoughts and a message can all be used without bringing the rest back.
    if (hidden || !e.target.closest?.('button,a,input,#toast')) wake();
  }, true);
  addEventListener('click', e => {
    if (!swallow || e.detail === 0) return; // no count: it came from a key
    swallow = false;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  addEventListener('keydown', () => { swallow = false; if (on) wake(); }, true);
  addEventListener('focusin', e => { if (on && e.target.closest?.(FADES)) wake(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && on) wake(); });

  root.Quiet = { ...pure, set };
})(globalThis);
