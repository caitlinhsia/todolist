// So the site can go back to an earlier version without anyone losing what only a newer one knows about.
// An earlier version drops notes, sticky notes and anything else it hasn't heard of the first time it saves, and writes v: 1.
// This keeps a spare copy of each v: 2 save. When it next finds a v: 1 save, it puts back what's missing. It runs before app.js reads anything.
(root => {
  const TOP = ['pages', 'stickies', 'sets', 'shade', 'hum', 'loud', 'keys', 'voice', 'shown', 'slid', 'hops', 'ran', 'recap', 'swiped'], ITEM = ['url', 'est', 'links', 'tally', 'enough', 'spread', 'whole', 'apart', 'hue', 'about', 'list', 'secs', 'sec', 'kept', 'ord', 'hand', 'pin', 'desc'];
  // What the earlier version changed stays changed. Only what it couldn't have known is filled in.
  function refill(old, spare) {
    const out = { ...old, v: spare.v }, was = new Map((Array.isArray(spare.items) ? spare.items : []).filter(Boolean).map(i => [i.id, i]));
    const fill = (to, from, names) => { for (const k of names) if (to[k] === undefined && from[k] !== undefined) to[k] = from[k]; return to; };
    out.items = old.items.map(i => {
      const w = i && was.get(i.id), x = w ? fill({ ...i }, w, ITEM) : i;
      // A repeat that was finished there has moved on to its next date, and starts counting afresh.
      if (w && x.tally && !i.tally && i.repeat && i.due > w.due) x.tally = { of: x.tally.of, n: 0 };
      return x;
    });
    return fill(out, spare, TOP);
  }
  // The raw text of both. Returns what to save, or nothing if all is well.
  function mend(raw, spareRaw) {
    try {
      const old = JSON.parse(raw), spare = JSON.parse(spareRaw);
      return Array.isArray(old?.items) && !(old.v > 1) && spare?.v > 1 ? JSON.stringify(refill(old, spare)) : '';
    } catch { return ''; }
  }
  const pure = { refill, mend };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  const KEY = 'just-this', SPARE = 'just-this-spare', MOST = 1e6; // a very long save has no spare: it would take the room the save itself needs
  let last;
  try {
    const raw = localStorage.getItem(KEY), better = raw && mend(raw, localStorage.getItem(SPARE));
    if (better) localStorage.setItem(KEY, better);
    if (!raw) localStorage.removeItem(SPARE); // cleared on purpose
  } catch {}
  function copy() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw === last || !raw || !/"v":2\b/.test(raw)) return;
      last = raw;
      if (raw.length < MOST) localStorage.setItem(SPARE, raw); else localStorage.removeItem(SPARE);
    } catch { try { localStorage.removeItem(SPARE); } catch {} }
  }
  setInterval(copy, 5000);
  addEventListener('pagehide', copy);
  document.addEventListener('visibilitychange', () => { if (document.hidden) copy(); });
  root.Keep = pure;
})(globalThis);
