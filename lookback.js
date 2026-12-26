// The Done tab: a calm look back. What was finished, and the minutes spent, over the last seven days.
// Nothing here compares days, counts streaks or points out an empty one.
(root => {
  const L = typeof module !== 'undefined' && module.exports ? require('./logic.js') : root.Logic;
  const MIN = 6e4, MOST = 6;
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
  // What a stretch of time held, in words. Empty when there's nothing to say.
  const held = (n, ms) => [n && `${n} finished`, minutes(ms) && `${minutes(ms)} focused`].filter(Boolean).join(', ');
  // One kind sentence, about something real where there is something.
  function words(s, now) {
    const days = week(s, now), n = days.reduce((a, d) => a + d.items.length, 0), ms = days.reduce((a, d) => a + d.ms, 0), last = days.flatMap(d => d.items).sort((a, b) => b.doneAt - a.doneAt)[0];
    if (n) return { title: `${n} finished in the last 7 days`, say: { before: 'Including ', text: last.text, after: '. It all counts.' } };
    if (minutes(ms)) return { title: `${minutes(ms)} focused in the last 7 days`, say: 'Starting counts, even when it isn’t finished yet.' };
    if (s.items.some(i => i.state === 'done')) return { title: 'A quiet week', say: 'Nothing to catch up on. What you finished before is still here.' };
    return { title: 'Finished things collect here', say: 'Finish one thing and it shows up here.' };
  }
  const pure = { week, minutes, held, words };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  /* The page */
  let picked = '', rest = '';
  const name = (key, now, how = 'long') => { const today = L.dayOf(now); return key === today ? 'Today' : how === 'long' && key === L.addDays(dateOf(today).getTime(), -1) ? 'Yesterday' : dateOf(key).toLocaleDateString([], { weekday: how }); };
  // Two rows over the same seven days: a dot for each thing finished, and a bar for the minutes. Each day is a button that says it in words.
  function picture(days, now, esc) {
    const top = Math.max(30 * MIN, ...days.map(d => d.ms)), most = Math.max(...days.map(d => d.ms)), tall = Math.min(MOST, Math.max(1, ...days.map(d => d.items.length)));
    const say = d => { const x = held(d.items.length, d.ms); return `${name(d.key, now)}: ${x || 'a quiet day'}`; };
    rest = held(days.reduce((a, d) => a + d.items.length, 0), days.reduce((a, d) => a + d.ms, 0));
    const on = days.find(d => d.key === picked), marked = days.findLastIndex ? days.findLastIndex(d => d.ms === most) : days.map(d => d.ms).lastIndexOf(most);
    return `<section class="list look" style="--tall:${tall}" aria-label="The last 7 days"><p class="look-keys" aria-hidden="true"><i class="dot"></i>Finished<i class="bar"></i>Time focused</p>
      <div class="look-days" role="group" aria-label="Each day">${days.map((d, k) => { const n = d.items.length, more = n > MOST ? n - MOST + 1 : 0;
        return `<button type="button" id="day-${k}" data-a="lookday" data-k="${d.key}" data-say="${esc(say(d))}" aria-label="${esc(say(d))}" aria-pressed="${d === on}">
          <span class="look-dots">${more ? `<b>+${more}</b>` : ''}${'<i></i>'.repeat(n - more)}</span>
          <span class="look-bar">${minutes(d.ms) ? `${k === marked ? `<b>${minutes(d.ms).replace(' min', 'm').replace(' hr', 'h')}</b>` : ''}<i style="height:${Math.max(4, Math.round(d.ms / top * 64))}px"></i>` : ''}</span>
          <span class="look-name">${esc(name(d.key, now, 'short'))}</span></button>`; }).join('')}</div>
      <p id="looksay" role="status">${esc(on ? say(on) : rest)}</p></section>`;
  }
  // row(item) and head(title, sub) are the app's own ways of drawing a list and the strip above it.
  function render(s, now, { esc, cut, row, strip }) {
    const days = week(s, now), w = words(s, now), all = s.items.filter(i => i.state === 'done').sort((a, b) => b.doneAt - a.doneAt), first = days[0].key;
    if (!days.some(d => d.key === picked)) picked = '';
    const older = all.filter(i => L.dayOf(i.doneAt) < first), full = days.some(d => d.items.length || minutes(d.ms));
    const list = (title, items, sub = '') => `<section class="list"><h2>${esc(title)} <span class="n">${esc(sub)}</span></h2><ul role="list">${items.map(i => row(i)).join('')}</ul></section>`;
    past = { older, row, esc };
    return strip(w.title, typeof w.say === 'string' ? w.say : `${w.say.before}“${cut(w.say.text)}”${w.say.after}`)
      + (full ? picture(days, now, esc) : '')
      + days.filter(d => d.items.length && (!picked || d.key === picked)).reverse().map(d => list(name(d.key, now), d.items, minutes(d.ms) && `${minutes(d.ms)} focused`)).join('')
      + (older.length && !picked ? `<section class="list"><details id="look-past" ${shown ? 'open' : ''}><summary>Earlier (${older.length})</summary><div>${shown ? earlier() : ''}</div></details></section>` : '')
      + (picked ? '<div class="list"><button class="quiet look-all" data-a="lookday" data-k="">Show all 7 days</button></div>' : '');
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
  // Tapping the same day again lets go of it.
  const pick = key => { picked = key === picked ? '' : key; };
  // With a mouse, passing over a day is enough to read it.
  const over = e => {
    const p = document.getElementById('looksay'), b = e.pointerType === 'mouse' && e.target.closest?.('.look-days button');
    if (p && e.pointerType === 'mouse') { const say = b ? b.dataset.say : document.querySelector('.look-days [aria-pressed=true]')?.dataset.say || rest; if (p.textContent !== say) p.textContent = say; }
  };
  document.addEventListener('pointerover', over);
  root.LookBack = { ...pure, render, pick, more };
})(globalThis);
