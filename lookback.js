// The Done tab: a calm look back. What was finished, by day, and how long it took.
// Nothing here adds up to a score, compares days, counts streaks or points out an empty one.
(root => {
  const L = typeof module !== 'undefined' && module.exports ? require('./logic.js') : root.Logic;
  const MIN = 6e4, MOST = 5;
  const dateOf = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };

  // The last seven days, oldest first: { key, items, ms }. A day turns over at 4am, as everywhere in the app.
  function week(s, now) {
    const today = dateOf(L.dayOf(now)).getTime(), days = Array.from({ length: 7 }, (_, k) => ({ key: L.addDays(today, k - 6), items: [], ms: 0 })), by = new Map(days.map(d => [d.key, d]));
    for (const i of s.items) {
      const on = i.state === 'done' && L.dayOf(i.doneAt);
      if (on) by.get(on)?.items.push(i);
      // Finished before the minutes of each day were kept: they go to the day it was finished.
      const spent = i.days || (on && i.spent ? { [on]: i.spent } : {});
      for (const [key, ms] of Object.entries(spent)) if (by.has(key)) by.get(key).ms += ms;
    }
    if (s.focus) by.get(L.dayOf(now)).ms += L.used(s.focus, now);
    for (const d of days) d.items.sort((a, b) => b.doneAt - a.doneAt);
    return days;
  }
  // What was worked on today and isn't finished, the longest first: [{ item, ms }]. A long thing can take days, and those count too.
  function going(s, now) {
    const day = L.dayOf(now), now0 = i => s.focus?.id === i.id ? L.used(s.focus, now) : 0;
    return s.items.filter(i => i.state !== 'done').map(i => ({ item: i, ms: (i.days?.[day] || 0) + now0(i) })).filter(x => x.ms >= MIN).sort((a, b) => b.ms - a.ms);
  }
  function minutes(ms) {
    const m = Math.round(ms / MIN), h = Math.floor(m / 60);
    return m < 1 ? '' : [h && `${h} hr`, (m % 60 || !h) && `${m % 60} min`].filter(Boolean).join(' ');
  }
  // The page says what was finished, so there's only something to say before there is anything on it.
  const words = s => s.items.some(i => i.state === 'done') ? '' : 'What you finish shows up here.';
  // Your week, as one picture. It's there on Sunday, and on Monday for a Sunday that was missed. Monday to Sunday, or null if there's little to show.
  // { key, days: [{ key, items, more }], often }. key is that Sunday. often is what was done on most days, named once so the rest can be seen.
  // From Done it's there on any day: any is true, and it's the seven days up to today, however little they held.
  const LITTLE = 3, OFTEN = 4;
  function recap(s, now, any = false) {
    const today = dateOf(L.dayOf(now)), back = any ? 0 : today.getDay();
    if (back > 1) return null;
    const keys = Array.from({ length: 7 }, (_, k) => L.addDays(today.getTime(), k - 6 - back)), by = new Map(keys.map(k => [k, []])), on = new Map(), same = i => i.text.trim().toLowerCase();
    for (const i of s.items) if (i.state === 'done') by.get(L.dayOf(i.doneAt))?.push(i);
    for (const items of by.values()) for (const t of new Set(items.map(same))) on.set(t, (on.get(t) || 0) + 1);
    const often = new Map(), rest = i => on.get(same(i)) < OFTEN || void often.set(same(i), i.text);
    const days = keys.map(key => ({ key, all: by.get(key).filter(rest) })).filter(d => d.all.length), most = days.length > 4 ? 2 : 3;
    if (!any && (days.length < 2 || days.reduce((n, d) => n + d.all.length, 0) < LITTLE)) return null;
    // On a full day, what took longest is what's named.
    return { key: keys[6], often: [...often.values()].slice(0, 2), days: days.map(({ key, all }) => { const items = [...all].sort((a, b) => (b.spent || 0) - (a.spent || 0) || a.doneAt - b.doneAt).slice(0, most).sort((a, b) => a.doneAt - b.doneAt); return { key, items, more: all.length - items.length }; }) };
  }
  const pure = { week, minutes, words, recap, going };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  /* The page */
  // After midnight the day that's ending goes by its name, since Home already has the new one.
  const name = (key, now, how = 'long') => { const today = L.dayOf(now), late = today !== L.addDays(now, 0); return late ? dateOf(key).toLocaleDateString([], { weekday: how }) : key === today ? 'Today' : how === 'long' && key === L.addDays(dateOf(today).getTime(), -1) ? 'Yesterday' : dateOf(key).toLocaleDateString([], { weekday: how }); };
  // The week as a picture, which opens the whole of it: under each day, a tick for each thing finished, the same as beside it in the lists below.
  // Only days with something finished are here, so there are no gaps to notice.
  const TICK = '<i class="donetick" aria-hidden="true"></i>';
  function picture(all, now, esc) {
    const days = all.filter(d => d.items.length);
    return `<section class="list week" id="recap"><h2 class="lead">Your week</h2><button type="button" class="line" data-a="recap" data-k="all" aria-label="See your week">See it</button>
      <div class="week-days" style="--days:${days.length}" aria-hidden="true">${days.map(({ key, items: { length: n } }) => `<div><b>${n > MOST ? `<small>+${n - MOST + 1}</small>` : ''}${TICK.repeat(n > MOST ? MOST - 1 : n)}</b><span>${esc(name(key, now, 'short'))}</span></div>`).join('')}</div></section>`;
  }
  // row(item), strip(title, sub) and fold(key, title, n, names, inside) are the app's own ways of drawing a list, the strip above it and a folded part.
  function render(s, now, { esc, row, strip, fold }) {
    const days = week(s, now), all = s.items.filter(i => i.state === 'done').sort((a, b) => b.doneAt - a.doneAt), first = days[0].key;
    const older = all.filter(i => L.dayOf(i.doneAt) < first), lists = days.filter(d => d.items.length).reverse(), short = all.length - older.length <= 6;
    past = { older, row, esc };
    const day = (d, k) => { const title = name(d.key, now), ul = `<ul role="list">${d.items.map(i => row(i)).join('')}</ul>`;
      return k && !short ? `<section class="list fold">${fold(`done-${d.key}`, title, 0, d.items.map(i => i.text), ul)}</section>` : `<section class="list"><h2${k ? '' : ' class="lead"'}>${esc(title)}</h2>${ul}</section>`; };
    const on = going(s, now), worked = !on.length ? '' : `<section class="list" id="worked"><h2${lists[0]?.key === days[6].key ? '' : ' class="lead"'}>${days[6].key === L.addDays(now, 0) ? 'Worked on today' : 'Worked on'}</h2><ul role="list">${on.map(x => row(x.item, x.ms)).join('')}</ul></section>`;
    const at = lists[0]?.key === days[6].key ? 1 : 0, drawn = lists.map(day); drawn.splice(at, 0, worked);
    if (words(s)) return worked ? `${strip('Done')}<div id="found">${worked}</div>` : `${strip('Done')}<section class="list blank">${TICK}<p>${words(s)}</p></section>`;
    return `${strip('Done')}<div id="found">${lists.length ? picture(days, now, esc) : ''}${drawn.join('')
      }${older.length ? `<section class="list fold"><details id="look-past" ${shown ? 'open' : ''}><summary><span><h2>Earlier</h2></span></summary><div>${shown ? earlier() : ''}</div></details></section>` : ''}</div>`;
  }
  // Each day by name, with a tick for each thing finished, and how long it took if that's known. lasted(ms) draws that, as on the lists.
  function recapSheet(w, esc, lasted) {
    return `<canvas class="sea" aria-hidden="true"></canvas><div class="recap"><div class="sky" aria-hidden="true"><i></i></div><h1 tabindex="-1" autofocus>Your week</h1><p>What you got done</p>
      <ul role="list">${w.days.map(d => `<li><span>${esc(dateOf(d.key).toLocaleDateString([], { weekday: 'short' }))}</span><div>${d.items.map(i => `<p>${TICK}<span>${esc(i.text)}</span>${lasted(i.spent)}</p>`).join('')}${d.more ? `<p class="more">and ${d.more} more</p>` : ''}</div></li>`).join('')}</ul>
      ${w.often.length ? `<p class="often">Most days: ${esc(w.often.join(', '))}</p>` : ''}<button type="button" class="line" data-a="close">Close</button></div>`;
  }
  // Everything from before this week, by month. It's drawn only once it's opened, and a part at a time: after a year there can be thousands.
  const PART = 200;
  let past = null, shown = 0;
  function earlier() {
    const { older, row, esc } = past, months = [];
    for (const i of older.slice(0, shown)) {
      const d = new Date(i.doneAt), key = `${d.getFullYear()} ${d.getMonth()}`;
      if (months.at(-1)?.key !== key) months.push({ key, d, items: [] });
      months.at(-1).items.push(i);
    }
    return months.map(m => `<h3>${esc(m.d.toLocaleDateString([], { month: 'long', year: 'numeric' }))}</h3><ul role="list">${m.items.map(i => row(i)).join('')}</ul>`).join('')
      + (older.length > shown ? `<button type="button" class="quiet" data-a="lookmore">Show ${Math.min(PART, older.length - shown)} more</button>` : '');
  }
  document.addEventListener('toggle', e => {
    if (e.target.id !== 'look-past' || e.target.open === !!shown) return;
    shown = e.target.open ? PART : 0;
    e.target.lastElementChild.innerHTML = shown ? earlier() : '';
  }, true);
  // The keyboard goes on to the first of the new ones.
  function more() {
    const box = document.querySelector('#look-past > div'), was = shown;
    if (!box) return;
    shown += PART;
    box.innerHTML = earlier();
    box.querySelectorAll('li')[was]?.querySelector('button')?.focus({ preventScroll: true });
  }
  root.LookBack = { ...pure, render, more, recapSheet };
})(globalThis);
