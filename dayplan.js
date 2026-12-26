// "Plan my day": pick up to three things, in order, with a rough length for each, and see when they'd be done.
// What confirming it does is planDay() in logic.js.
(root => {
  const LENGTHS = [5, 15, 30, 60], MOST = 3, FEW = 7, LATE = 22;
  // When it would all be done if it started now, and whether that's past 10 in the evening. The day lasts until 4am.
  function finish(picks, now) {
    const at = now + picks.reduce((n, p) => n + p.mins, 0) * 6e4, d = new Date(now - 4 * 36e5);
    return { at, late: Math.floor(at / 6e4) * 6e4 > new Date(d.getFullYear(), d.getMonth(), d.getDate(), LATE).getTime() };
  }
  // The nearest of the lengths on offer.
  const near = mins => LENGTHS.reduce((a, b) => Math.abs(b - mins) < Math.abs(a - mins) ? b : a);
  function toggle(picks, id, mins) {
    if (picks.some(p => p.id === id)) return picks.filter(p => p.id !== id);
    return picks.length < MOST ? [...picks, { id, mins }] : picks;
  }
  // The day as shapes: how much of the bar each thing gets, out of 100. Nothing is too thin to see its number.
  function shapes(picks, least = 9) {
    const all = picks.reduce((n, p) => n + p.mins, 0), wide = picks.map(p => Math.max(least, p.mins / all * 100)), over = wide.reduce((a, b) => a + b, 0) - 100, room = wide.reduce((n, w) => n + w - least, 0);
    return wide.map(w => room ? w - over * (w - least) / room : w);
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { finish, near, toggle, shapes }; return; }

  const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const long = m => m === 60 ? '1 hour' : `${m} min`;
  // o: { items: in list order, picked: what's in today already, mins: the usual length, open(html), sheet, clock(t), done(picks) }
  function open(o) {
    const usual = near(o.mins);
    const lasts = id => o.items.find(i => i.id === id)?.est;
    let picks = o.picked.slice(0, MOST).map(i => ({ id: i.id, mins: i.mins || i.est || usual })), all = o.items.length <= FEW + 1;
    const said = () => {
      if (!picks.length) return 'Nothing picked yet.';
      const { at, late } = finish(picks, Date.now());
      return `<b>Done by ${esc(o.clock(at))}</b> if you start now.${late ? ` That’s a late one. ${picks.length > 1 ? 'Fewer is fine.' : 'Tomorrow is fine too.'}` : ''}`;
    };
    o.open(`<form id="dayplan" class="stackup"><h1 tabindex="-1" autofocus>Plan my day</h1><p>Tap up to three, in the order you’ll do them.</p>
      <ul id="dp-list"></ul><div id="dp-day" aria-hidden="true"></div><p id="dp-said" role="status"></p>
      <div class="row"><button class="main" id="dp-go">Use this plan</button><button type="button" class="quiet" data-a="close">Cancel</button></div></form>`);
    const form = document.getElementById('dayplan'), ul = form.querySelector('ul'), line = form.querySelector('#dp-said'), day = form.querySelector('#dp-day');
    // Each shape keeps its own element, so it grows and shrinks instead of being swapped.
    function shape() {
      const wide = shapes(picks);
      for (const b of [...day.children]) if (!picks.some(p => p.id === b.dataset.of)) b.remove();
      picks.forEach((p, k) => {
        let b = [...day.children].find(x => x.dataset.of === p.id);
        if (!b) { b = document.createElement('div'); b.dataset.of = p.id; b.style.flexGrow = 0; day.append(b); b.offsetWidth; }
        const x = `${root.Pictures.draw(o.items.find(i => i.id === p.id)?.text || '') || `<b>${k + 1}</b>`}<span>${long(p.mins)}</span>`;
        if (b.dataset.x !== x) { b.dataset.x = x; b.innerHTML = x; }
        b.style.flexGrow = wide[k];
      });
    }
    function draw() {
      const at = document.activeElement?.id, full = picks.length === MOST;
      // What's picked is never folded away.
      const show = all ? o.items : o.items.filter((i, k) => k < FEW || picks.some(p => p.id === i.id));
      ul.innerHTML = show.map(i => {
        const n = picks.findIndex(p => p.id === i.id), p = picks[n];
        return `<li><button type="button" id="dp-${esc(i.id)}" data-pick="${esc(i.id)}" aria-pressed="${n >= 0}"${full && n < 0 ? ' disabled' : ''}><i aria-hidden="true">${n < 0 ? '' : n + 1}</i><span>${n < 0 ? '' : `<span class="sr">Number ${n + 1}: </span>`}${esc(i.text)}</span></button>${p ? `<select id="dl-${esc(i.id)}" data-long="${esc(i.id)}" aria-label="How long: ${esc(i.text)}">${[...new Set([...LENGTHS, p.mins])].sort((a, b) => a - b).map(m => `<option value="${m}"${m === p.mins ? ' selected' : ''}>${long(m)}</option>`).join('')}</select>` : ''}</li>`;
      }).join('') + (all ? '' : `<li><button type="button" class="quiet" id="dp-all">Show all ${o.items.length}</button></li>`);
      form.querySelector('#dp-go').disabled = !picks.length;
      say(); shape();
      if (at) document.getElementById(at)?.focus({ preventScroll: true });
    }
    const say = () => { const x = said(); if (line.dataset.x !== x) { line.dataset.x = x; line.innerHTML = x; } };
    form.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b?.id === 'dp-all') { all = true; draw(); ul.querySelectorAll('[data-pick]')[FEW]?.focus(); }
      else if (b?.dataset.pick) { picks = toggle(picks, b.dataset.pick, lasts(b.dataset.pick) || usual); draw(); }
    });
    form.addEventListener('change', e => { const p = picks.find(p => p.id === e.target.dataset.long); if (p) { p.mins = +e.target.value; say(); shape(); } });
    form.addEventListener('submit', e => { e.preventDefault(); if (!picks.length) return; o.sheet.close(); o.done(picks); });
    // The time keeps moving while someone decides.
    const clock = setInterval(() => form.isConnected ? say() : clearInterval(clock), 5000);
    draw();
  }
  root.DayPlan = { open };
})(globalThis);
