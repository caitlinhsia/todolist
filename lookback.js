// The Done tab: a calm look back. What was finished, and the minutes spent, over the last seven days.
// Nothing here adds up to a score, compares days, counts streaks or points out an empty one.
(root => {
  const L = typeof module !== 'undefined' && module.exports ? require('./logic.js') : root.Logic;
  const MIN = 6e4, MOST = 6, NAMED = 3;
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
  function minutes(ms) {
    const m = Math.round(ms / MIN), h = Math.floor(m / 60);
    return m < 1 ? '' : [h && `${h} hr`, (m % 60 || !h) && `${m % 60} min`].filter(Boolean).join(' ');
  }
  // What a day held, in words: the things themselves, then the time.
  const held = (names, ms) => [names.length && names.slice(0, NAMED).join(', ') + (names.length > NAMED ? ' and more' : ''), minutes(ms) && `${minutes(ms)} focused`].filter(Boolean).join('. ');
  // The list below says what was finished, so there's only something to say before there is one.
  const words = s => s.items.some(i => i.state === 'done' || i.days) ? '' : 'What you finish shows up here.';
  // Your week, as one picture. It's there on Sunday, and on Monday for a Sunday that was missed. Monday to Sunday, or null if there's little to show.
  // { key, days: [{ key, items, more }], often }. key is that Sunday. often is what was done on most days, named once so the rest can be seen.
  const LITTLE = 3, OFTEN = 4;
  function recap(s, now) {
    const today = dateOf(L.dayOf(now)), back = today.getDay();
    if (back > 1) return null;
    const keys = Array.from({ length: 7 }, (_, k) => L.addDays(today.getTime(), k - 6 - back)), by = new Map(keys.map(k => [k, []])), on = new Map(), same = i => i.text.trim().toLowerCase();
    for (const i of s.items) if (i.state === 'done') by.get(L.dayOf(i.doneAt))?.push(i);
    for (const items of by.values()) for (const t of new Set(items.map(same))) on.set(t, (on.get(t) || 0) + 1);
    const often = new Map(), rest = i => on.get(same(i)) < OFTEN || void often.set(same(i), i.text);
    const days = keys.map(key => ({ key, all: by.get(key).filter(rest) })).filter(d => d.all.length), most = days.length > 4 ? 2 : 3;
    if (days.length < 2 || days.reduce((n, d) => n + d.all.length, 0) < LITTLE) return null;
    // On a full day, what took longest is what's named.
    return { key: keys[6], often: [...often.values()].slice(0, 2), days: days.map(({ key, all }) => { const items = [...all].sort((a, b) => (b.spent || 0) - (a.spent || 0) || a.doneAt - b.doneAt).slice(0, most).sort((a, b) => a.doneAt - b.doneAt); return { key, items, more: all.length - items.length }; }) };
  }
  // How long its line of light is, in percent: the longest thing is the whole width, unless that was under half an hour. Never too short to see.
  const reach = (ms, top) => Math.round(Math.max(14, Math.min(1, (ms || 0) / Math.max(top, 30 * MIN)) * 100));
  const pure = { week, minutes, held, words, recap, reach };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  /* The page */
  const TAP = 'Pick a day to see what it held.';
  let picked = '';
  // After midnight the day that's ending goes by its name, since Home already has the new one.
  const name = (key, now, how = 'long') => { const today = L.dayOf(now), late = today !== L.addDays(now, 0); return late ? dateOf(key).toLocaleDateString([], { weekday: how }) : key === today ? 'Today' : how === 'long' && key === L.addDays(dateOf(today).getTime(), -1) ? 'Yesterday' : dateOf(key).toLocaleDateString([], { weekday: how }); };
  // A dot for each thing finished, and a bar for the minutes. Only days with something in them are here, so there are no gaps to notice.
  function picture(all, now, { esc, cut }) {
    const days = all.filter(d => d.items.length || minutes(d.ms)), top = Math.max(30 * MIN, ...days.map(d => d.ms)), tall = Math.min(MOST, Math.max(1, ...days.map(d => d.items.length)));
    const say = d => `${name(d.key, now)}: ${held(d.items.map(i => cut(i.text)), d.ms)}`, on = days.find(d => d.key === picked);
    return `<div class="look" style="--tall:${tall};--days:${days.length}"><p class="look-keys" aria-hidden="true"><i class="dot"></i>Finished<i class="bar"></i>Time focused</p>
      <div class="look-days" role="group" aria-label="Each day">${days.map((d, k) => { const n = d.items.length;
        return `<button type="button" id="day-${k}" data-a="lookday" data-k="${d.key}" data-say="${esc(say(d))}" aria-label="${esc(say(d))}" aria-pressed="${d === on}">
          <span class="look-dots">${n > MOST ? '<b>+</b>' : ''}${'<i></i>'.repeat(Math.min(n, MOST - (n > MOST)))}</span>
          <span class="look-bar">${minutes(d.ms) ? `<i style="height:${Math.max(4, Math.round(d.ms / top * 64))}px"></i>` : ''}</span>
          <span class="look-name">${esc(name(d.key, now, 'short'))}</span></button>`; }).join('')}</div>
      <p id="looksay" role="status">${esc(on ? say(on) : TAP)}</p></div>`;
  }
  // row(item), head(title, sub) and fold(key, title, n, names, inside) are the app's own ways of drawing a list, the strip above it and a folded part.
  function render(s, now, { esc, cut, row, strip, fold, top = '' }) {
    const days = week(s, now), all = s.items.filter(i => i.state === 'done').sort((a, b) => b.doneAt - a.doneAt), first = days[0].key;
    if (!days.some(d => d.key === picked)) picked = '';
    const older = all.filter(i => L.dayOf(i.doneAt) < first), full = days.some(d => d.items.length || minutes(d.ms)), lists = days.filter(d => d.items.length).reverse(), short = all.length - older.length <= 6;
    past = { older, row, esc };
    const day = (d, k) => { const title = name(d.key, now), ul = `<ul role="list">${d.items.map(i => row(i)).join('')}</ul>`;
      return k && !short ? `<section class="list fold">${fold(`done-${d.key}`, title, 0, d.items.map(i => i.text), ul)}</section>` : `<section class="list"><h2>${esc(title)}</h2>${ul}</section>`; };
    return `${strip('Done', words(s))}<div id="found">${top}${lists.map(day).join('')
      }${older.length ? `<section class="list fold"><details id="look-past" ${shown ? 'open' : ''}><summary><span><h2>Earlier</h2></span></summary><div>${shown ? earlier() : ''}</div></details></section>` : ''
      }${full ? `<section class="list fold">${fold('look', 'The last 7 days', 0, [], picture(days, now, { esc, cut }))}</section>` : ''}</div>`;
  }
  // The light of a low sun or moon on the water: a line for each thing finished.
  function recapSheet(w, esc) {
    const top = Math.max(...w.days.flatMap(d => d.items.map(i => i.spent || 0)));
    return `<canvas class="sea" aria-hidden="true"></canvas><div class="recap"><div class="sky" aria-hidden="true"><i></i></div><h1 tabindex="-1" autofocus>Your week</h1><p>What you got done</p>
      <ul role="list">${w.days.map(d => `<li><span>${esc(dateOf(d.key).toLocaleDateString([], { weekday: 'short' }))}</span><div>${d.items.map(i => `<p>${esc(i.text)}</p><b aria-hidden="true"><i style="width:${reach(i.spent, top)}%"></i></b>`).join('')}${d.more ? `<p class="more">and ${d.more} more</p>` : ''}</div></li>`).join('')}</ul>
      ${top ? '<p class="often">A longer light took longer.</p>' : ''}${w.often.length ? `<p class="often">Most days: ${esc(w.often.join(', '))}</p>` : ''}<button type="button" class="line" data-a="close">Close</button></div>`;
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
  // Pressing the same day again lets go of it.
  const pick = key => { picked = key === picked ? '' : key; };
  // With a mouse, passing over a day is enough to read it.
  const over = e => {
    const p = document.getElementById('looksay'), b = e.pointerType === 'mouse' && e.target.closest?.('.look-days button');
    if (p && e.pointerType === 'mouse') { const say = b ? b.dataset.say : document.querySelector('.look-days [aria-pressed=true]')?.dataset.say || TAP; if (p.textContent !== say) p.textContent = say; }
  };
  document.addEventListener('pointerover', over);
  root.LookBack = { ...pure, render, pick, more, recapSheet };
})(globalThis);
