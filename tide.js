// The tide: soft water that rises up the Timer, behind the words, as a counted pile goes down.
// It moves only when something is counted off, so it can't be taken for the time running out.
(root => {
  const less = matchMedia('(prefers-reduced-motion: reduce)'), LONG = 1800;
  let id = null, from = 0, to = 0, began = -1e9, water = null;
  const ease = t => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
  const now = () => from + (to - from) * ease((performance.now() - began) / LONG);
  // How much of the way down it is, as a percentage of its own height. A little always shows once one is done.
  const down = v => `translateY(${((1 - (v ? .22 + .78 * v : 0)) * 100).toFixed(2)}%)`;

  // From under the dial to the foot of the page. Beside the dial, on a phone held sideways, it stops halfway up.
  function fit() {
    const page = water?.parentElement, dial = page?.querySelector('.dial');
    if (!dial) return;
    const a = page.getBoundingClientRect(), b = dial.getBoundingClientRect();
    water.style.top = `${Math.round(Math.min(b.bottom - a.top + 8, a.height * .62))}px`;
  }
  // Called after every redraw, which starts the page afresh. i: what's on the Timer. Picks up wherever the water had got to.
  function draw(page, i) {
    water = null;
    if (!page || !i?.tally) { id = null; return; }
    const level = i.tally.n / i.tally.of;
    if (id !== i.id) { id = i.id; from = to = level; }
    else if (level !== to) { from = now(); to = level; began = performance.now(); }
    water = document.createElement('div');
    water.className = 'tide'; water.setAttribute('aria-hidden', 'true');
    const wave = water.appendChild(document.createElement('i'));
    wave.style.transform = down(to);
    page.prepend(water);
    fit();
    const gone = performance.now() - began;
    if (gone < LONG && from !== to && !less.matches && !document.documentElement.hasAttribute('data-still')) wave.animate([{ transform: down(from) }, { transform: down(to) }], { duration: LONG, delay: -gone, easing: 'cubic-bezier(.33,1,.68,1)' });
  }
  addEventListener('resize', fit);
  document.fonts?.ready.then(fit);
  root.Tide = { draw };
})(globalThis);
