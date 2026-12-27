// In the box for adding something, the words that were understood ("tmr", "fri 3pm", "p1") have a slightly darker square behind them.
// The box itself is untouched, so typing, the caret and dictation work as ever: a copy of the words, unseen, lies behind it and holds only the squares.
// Pressing a square turns its words back into plain ones.
(root => {
  const BOXES = '#new,#jotbox';
  let how = () => ({}), keep = [];
  const use = fn => { how = fn; };
  const plain = () => keep;
  const slide = e => { const t = e.previousElementSibling?.firstChild; if (t?.style) t.style.translate = `${-e.scrollLeft}px 0`; };

  function paint(e = document.querySelector('#jotbox') || document.querySelector('#new')) {
    const under = e?.previousElementSibling;
    if (!under?.matches('.ink')) return;
    const raw = e.value;
    keep = keep.filter(w => When.asWord(w).test(raw));
    const spans = raw && When.spans(raw, Date.now(), { ...how(), keep }), line = document.createElement('span');
    let at = 0;
    for (const [from, to] of spans || []) {
      const m = document.createElement('mark');
      m.textContent = raw.slice(from, to);
      line.append(raw.slice(at, from), m);
      at = to;
    }
    if (at) line.append(raw.slice(at)); // with no squares there's nothing to hold
    under.replaceChildren(line);
    if (at) { Object.assign(under.style, { left: `${e.offsetLeft}px`, top: `${e.offsetTop}px`, width: `${e.offsetWidth}px`, height: `${e.offsetHeight}px` }); slide(e); }
  }
  // The copy lies under the box, so the square is found by where the press was.
  function press(x) {
    const e = x.target;
    if (!x.detail || !e.matches?.(BOXES) || e.selectionStart !== e.selectionEnd) return;
    const hit = [...e.previousElementSibling.querySelectorAll('mark')].find(m => { const r = m.getBoundingClientRect(); return x.clientX >= r.left - 3 && x.clientX <= r.right + 3 && x.clientY >= r.top - 6 && x.clientY <= r.bottom + 6; });
    if (!hit) return;
    keep = [...keep, hit.textContent];
    e.dispatchEvent(new Event('input', { bubbles: true }));
  }
  document.addEventListener('click', press);
  // Before the app reads the box, so words that are no longer there aren't still being kept plain.
  document.addEventListener('input', x => { if (x.target.matches?.(BOXES)) paint(x.target); });
  document.addEventListener('scroll', x => { if (x.target.matches?.(BOXES)) slide(x.target); }, true);
  document.addEventListener('selectionchange', () => { const e = document.activeElement; if (e?.matches?.(BOXES)) slide(e); });
  addEventListener('resize', () => paint());
  document.fonts?.addEventListener?.('loadingdone', () => paint());
  root.Ink = { use, plain, paint };
})(globalThis);
