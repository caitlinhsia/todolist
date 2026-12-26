// A calm look at a whole month. Opened from the week on Home. Each day shows a dot for what's on it, and opens the same sheet as the week does.
// Late things look like anything else here: nothing is red, and nothing is counted for days gone by.
(root => {
  const DOTS = 3, FAR = 12; // months either way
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
  const said = (n, past) => past ? (n ? ', something here' : '') : `, ${n || 'nothing'} to do`;
  const pure = { weeks, shift, move, within, said };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  const start = () => { try { const l = new Intl.Locale(navigator.language); return (l.getWeekInfo?.() || l.weekInfo).firstDay % 7; } catch { return 0; } };
  // on(day) gives what falls on a day. at is the control to be on: 'prev', 'next', or the day itself.
  function open(day, at, { today, on, esc, show }) {
    if (!within(day, today)) day = today;
    const first = start(), rows = weeks(day, first), name = dateOf(day).toLocaleDateString([], { month: 'long', year: 'numeric' });
    const go = (n, word, id) => { const to = `${shift(day, n).slice(0, 8)}01`; return `<button type="button" class="quiet" id="m-${id}" data-a="month" data-day="${to}" data-at="${id}" aria-describedby="m-name"${within(to, today) ? '' : ' disabled'}>${word}<span class="sr"> month</span></button>`; };
    const stop = at === 'day' || day.slice(0, 7) !== today.slice(0, 7) ? day : today; // the one day Tab goes to
    const cell = k => {
      if (!k) return '<span role="gridcell"></span>';
      const d = dateOf(k), has = on(k), past = k < today;
      return `<span role="gridcell"><button type="button" class="${past ? 'gone' : ''}" data-a="day" data-day="${k}" data-from="month" tabindex="${k === stop ? 0 : -1}"${k === today ? ' aria-current="date"' : ''} aria-label="${esc(d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }) + said(has.length, past))}"><b>${d.getDate()}</b><span class="marksof">${'<i></i>'.repeat(Math.min(DOTS, has.length))}</span></button></span>`;
    };
    const names = Array.from({ length: 7 }, (_, k) => { const d = new Date(2023, 0, 1 + first + k); return `<span role="columnheader" aria-label="${esc(d.toLocaleDateString([], { weekday: 'long' }))}">${esc(d.toLocaleDateString([], { weekday: 'narrow' }))}</span>`; }).join('');
    show(`<div class="stackup month"><div class="row between"><h1 id="m-name">${esc(name)}</h1><div class="m-go">${go(-1, 'Previous', 'prev')}${go(1, 'Next', 'next')}</div></div>
      <div role="grid" id="m-grid" aria-labelledby="m-name"><div role="row" class="m-names">${names}</div>${rows.map(r => `<div role="row">${r.map(cell).join('')}</div>`).join('')}</div>
      <button type="button" class="quiet back" data-a="close">Back</button></div>`);
    const grid = document.getElementById('m-grid'), to = at !== 'day' && document.getElementById(`m-${at}`);
    (to && !to.disabled ? to : grid.querySelector('[tabindex="0"]')).focus();
    grid.addEventListener('keydown', e => {
      const from = e.target.dataset?.day, to = from && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && move(from, e.key, today, first);
      if (!to) return;
      e.preventDefault();
      if (to.slice(0, 7) !== from.slice(0, 7)) return open(to, 'day', { today, on, esc, show });
      const b = grid.querySelector(`[data-day="${to}"]`);
      e.target.tabIndex = -1; b.tabIndex = 0; b.focus();
    });
  }
  root.Month = { ...pure, open };
})(globalThis);
