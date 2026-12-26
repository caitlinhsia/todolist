// A calm look at a whole month. Opened from the week on Home. Each day shows pictures for what's on it, and opens the same sheet as the week does.
// Days gone by show nothing: all that could be left on them is what didn't get done.
(root => {
  const FAR = 12; // months either way
  const two = n => String(n).padStart(2, '0'), key = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  const dateOf = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  // The rows of a month: seven to a row, '' for the spaces before the first and after the last. first is the day a week starts on, 0 for Sunday.
  function weeks(day, first = 0) {
    const d = dateOf(day), y = d.getFullYear(), m = d.getMonth(), lead = (new Date(y, m, 1).getDay() - first + 7) % 7, last = new Date(y, m + 1, 0).getDate();
    const cells = [...Array(lead).fill(''), ...Array.from({ length: last }, (_, k) => key(new Date(y, m, k + 1)))];
    while (cells.length % 7) cells.push('');
    return Array.from({ length: cells.length / 7 }, (_, k) => cells.slice(k * 7, k * 7 + 7));
  }
  // The same day another month, or its last one: January 31 goes to February 28.
  function shift(day, n) { const d = dateOf(day), y = d.getFullYear(), m = d.getMonth() + n; return key(new Date(y, m, Math.min(d.getDate(), new Date(y, m + 1, 0).getDate()))); }
  const apart = (a, b) => { const x = dateOf(a), y = dateOf(b); return (y.getFullYear() - x.getFullYear()) * 12 + y.getMonth() - x.getMonth(); };
  const within = (day, today) => Math.abs(apart(today, day)) <= FAR;
  // Where a key goes from a day, or '' for a key that isn't for moving. It stays put at the far ends.
  function move(day, press, today, first = 0) {
    const by = n => { const d = dateOf(day); d.setDate(d.getDate() + n); return key(d); }, at = (dateOf(day).getDay() - first + 7) % 7;
    const to = { ArrowLeft: () => by(-1), ArrowRight: () => by(1), ArrowUp: () => by(-7), ArrowDown: () => by(7), Home: () => by(-at), End: () => by(6 - at), PageUp: () => shift(day, -1), PageDown: () => shift(day, 1) }[press]?.();
    return !to ? '' : within(to, today) ? to : day;
  }
  // What a day is called out loud.
  // The names of the first few, since the pictures that show them can't be heard.
  const said = (names, past, most = 3) => {
    const n = names.length, more = n - most;
    return past ? '' : !n ? ', nothing to do' : `, ${n} to do: ${names.slice(0, most).join(', ')}${more > 0 ? `, and ${more} more` : ''}`;
  };
  // What a day looks like: a few pictures, then one small dot if there's anything else. What comes round every day would fill
  // every day with the same picture, so in the week it only counts towards the dot, and the month names it once underneath.
  // draw(item) gives a picture, or '' if there isn't one.
  const daily = r => !!r && ((r.unit === 'day' && r.n === 1) || (r.unit === 'week' && r.n === 1 && r.days?.length > 4));
  function marks(has, most, draw) {
    const pics = has.filter(i => !daily(i.repeat)).map(draw).filter(Boolean).slice(0, most);
    return `<span class="marksof">${pics.join('')}${has.length > pics.length ? '<i></i>' : ''}</span>`;
  }
  const pure = { daily, marks, weeks, shift, move, within, said };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  const start = () => { try { const l = new Intl.Locale(navigator.language); return (l.getWeekInfo?.() || l.weekInfo).firstDay % 7; } catch { return 0; } };
  // on(day) gives what falls on a day, draw(item) its picture and often(item) how it repeats. at is the control to be on: 'prev', 'next', or the day itself.
  function open(day, at, given) {
    const { today, on, draw, often, esc, show } = given;
    if (!within(day, today)) day = today;
    const first = start(), rows = weeks(day, first), name = dateOf(day).toLocaleDateString([], { month: 'long', year: 'numeric' });
    const go = (n, word, id) => { const to = `${shift(day, n).slice(0, 8)}01`; return `<button type="button" class="quiet" id="m-${id}" data-a="month" data-day="${to}" data-at="${id}" aria-describedby="m-name"${within(to, today) ? '' : ' disabled'}>${word}<span class="sr"> month</span></button>`; };
    const stop = at === 'day' || day.slice(0, 7) !== today.slice(0, 7) ? day : today; // the one day Tab goes to
    const same = new Map(); // what comes round every day this month
    const cell = k => {
      if (!k) return '<span role="gridcell"></span>';
      const d = dateOf(k), past = k < today, has = past ? [] : on(k);
      for (const i of has) if (daily(i.repeat)) same.set(i.id, i);
      return `<span role="gridcell"><button type="button" class="${past ? 'gone' : ''}" data-a="day" data-day="${k}" data-from="month" tabindex="${k === stop ? 0 : -1}"${k === today ? ' aria-current="date"' : ''} aria-label="${esc(d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }) + said(has.map(i => i.text), past))}"><b>${d.getDate()}</b>${marks(has.filter(i => !daily(i.repeat)), 2, draw)}</button></span>`;
    };
    const names = Array.from({ length: 7 }, (_, k) => { const d = new Date(2023, 0, 1 + first + k); return `<span role="columnheader" aria-label="${esc(d.toLocaleDateString([], { weekday: 'long' }))}">${esc(d.toLocaleDateString([], { weekday: 'narrow' }))}</span>`; }).join('');
    const body = rows.map(r => `<div role="row">${r.map(cell).join('')}</div>`).join(''), all = [...same.values()];
    const every = all.length ? `<p class="m-daily">${all.slice(0, 2).map(i => `${esc(often(i))}: ${esc(i.text)}`).join('<br>')}${all.length > 2 ? `<br>And ${all.length - 2} more like that` : ''}</p>` : '';
    show(`<div class="stackup month"><div class="row between"><h1 id="m-name">${esc(name)}</h1><div class="m-go">${go(-1, 'Previous', 'prev')}${go(1, 'Next', 'next')}</div></div>
      <div role="grid" id="m-grid" aria-labelledby="m-name"><div role="row" class="m-names">${names}</div>${body}</div>
      ${every}
      <button type="button" class="quiet back" data-a="close">Close</button></div>`);
    const grid = document.getElementById('m-grid'), to = at !== 'day' && document.getElementById(`m-${at}`);
    (to && !to.disabled ? to : grid.querySelector('[tabindex="0"]')).focus();
    grid.addEventListener('keydown', e => {
      const from = e.target.dataset?.day, to = from && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && move(from, e.key, today, first);
      if (!to) return;
      e.preventDefault();
      if (to.slice(0, 7) !== from.slice(0, 7)) return open(to, 'day', given);
      const b = grid.querySelector(`[data-day="${to}"]`);
      e.target.tabIndex = -1; b.tabIndex = 0; b.focus();
    });
  }
  root.Month = { ...pure, open };
})(globalThis);
