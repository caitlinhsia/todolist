// "Plan my day": pick up to three things, in order, with a rough length for each, and see when they'd be done.
// What confirming it does is planDay() in logic.js.
(root => {
  const LENGTHS = [5, 15, 30, 60], MOST = 3, FEW = 7, LATE = 22;
  // What happens when, starting now: each pick in turn, pausing for anything in the calendar and carrying on after it.
  // Events that wouldn't be reached are left out, and so is anything over 12 hours, which is more a note than an appointment.
  function lay(picks, now, events = []) {
    const busy = events.filter(e => !e.allDay && e.end > e.at && e.end > now && e.end - e.at <= 12 * 36e5).sort((a, b) => a.at - b.at), parts = [];
    let at = now;
    for (const p of picks) for (let left = p.mins * 6e4, k = 0; left > 0;) {
      // Under a minute before an event isn't worth starting in.
      if (busy[0] && busy[0].at - at < 6e4) {
        const e = busy.shift(), from = Math.max(at, e.at);
        if (e.end > from) { parts.push({ key: e.key, event: e, mins: (e.end - from) / 6e4 }); at = e.end; }
        continue;
      }
      const ms = Math.min(left, busy[0] ? busy[0].at - at : left);
      parts.push({ key: `${p.id}${k ? `+${k}` : ''}`, id: p.id, mins: ms / 6e4 }); k++; at += ms; left -= ms;
    }
    return { at, parts };
  }
  // When it would all be done if it started now, and whether that's past 10 in the evening. The day lasts until 4am.
  function finish(picks, now, events) {
    const { at } = lay(picks, now, events), d = new Date(now - 4 * 36e5);
    return { at, late: Math.floor(at / 6e4) * 6e4 > new Date(d.getFullYear(), d.getMonth(), d.getDate(), LATE).getTime() };
  }
  // The first pick that would be finished after the time it's due, if that time is still to come. due(id) is when, or 0.
  function tardy(picks, now, events, due) {
    const { parts } = lay(picks, now, events), ends = new Map();
    let at = now;
    for (const p of parts) { if (p.event) at = Math.max(at, p.event.at); at += p.mins * 6e4; if (p.id) ends.set(p.id, at); }
    return picks.find(p => due(p.id) > now && Math.floor(ends.get(p.id) / 6e4) > Math.floor(due(p.id) / 6e4));
  }
  // Picks that happen at a set time, like a call, are kept for then: the rest goes around them, the way it does around the calendar. at(id) is when, or 0.
  function around(picks, now, events = [], at) {
    const set = picks.filter(p => at(p.id) > now);
    return { rest: picks.filter(p => !set.includes(p)), events: [...events, ...set.map(p => ({ key: `at-${p.id}`, id: p.id, at: at(p.id), end: at(p.id) + p.mins * 6e4 }))] };
  }
  // The nearest of the lengths on offer.
  const near = mins => LENGTHS.reduce((a, b) => Math.abs(b - mins) < Math.abs(a - mins) ? b : a);
  function toggle(picks, id, mins) {
    // A fourth takes the third one's place. Tapped again, it gives it back.
    const out = picks[MOST - 1];
    if (out?.id === id && out.out) return [...picks.slice(0, MOST - 1), out.out];
    if (picks.some(p => p.id === id)) return picks.filter(p => p.id !== id);
    return [...picks.slice(0, MOST - 1), { id, mins, ...(out && { out: { id: out.id, mins: out.mins } }) }];
  }
  // The day as shapes: how much of the bar each thing gets, out of 100. Nothing is too thin to see its number.
  function shapes(picks, least = Math.min(9, 60 / picks.length)) {
    const all = picks.reduce((n, p) => n + p.mins, 0), wide = picks.map(p => Math.max(least, p.mins / all * 100)), over = wide.reduce((a, b) => a + b, 0) - 100, room = wide.reduce((n, w) => n + w - least, 0);
    return wide.map(w => room ? w - over * (w - least) / room : w);
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { around, lay, finish, tardy, near, toggle, shapes }; return; }

  const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const long = m => m === 60 ? '1 hour' : m > 60 ? [`${Math.floor(m / 60)} hr`, m % 60 && `${m % 60} min`].filter(Boolean).join(' ') : `${m} min`;
  const DATE = '<svg class="pic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.500 6.500h15v13h-15zM4.500 10.500h15M8.500 4v4M15.500 4v4"/></svg>';
  // o: { items: in list order, picked: what's in today already, mins: the usual length, exact: not to be rounded, events: from the calendar, face(item): its picture, when(item): when it's due, as HTML, open(html), sheet, clock(t), done(picks) }
  function open(o) {
    const usual = o.exact ? Math.min(180, o.mins) : near(o.mins); // with rounds on, one to-do is a whole set of them
    const lasts = id => !o.exact && o.items.find(i => i.id === id)?.est;
    let timing = false; // first what, then how long
    let picks = o.picked.slice(0, MOST).map(i => ({ id: i.id, mins: i.mins || (!o.exact && i.est) || usual })), all = o.items.length <= FEW + 1;
    const said = () => {
      const now = Date.now(), text = id => o.items.find(i => i.id === id), { rest, events } = around(picks, now, o.events, id => o.meets(text(id)) ? o.due(id) : 0), { at, late } = finish(rest, now, events), met = lay(rest, now, events).parts.filter(p => p.event).map(p => p.event), missed = tardy(rest, now, events, o.due), it = missed && o.items.find(i => i.id === missed.id);
      const short = t => esc(t.length > 40 ? `${t.slice(0, 38).trim()}…` : t), name = e => `${short(e.id ? text(e.id).text : e.title)} at ${esc(o.clock(e.at))}`;
      const later = events.filter(e => e.id && !met.includes(e)).sort((a, b) => a.at - b.at).map(name), list = later.length > 1 ? `${later.slice(0, -1).join(', ')} and ${later.at(-1)}` : later[0];
      if (!rest.length) return `<b>${list}.</b>`;
      return `<b>Done by ${esc(o.clock(at))}</b> if you start now.${met.length > 2 ? ` That includes ${met.length} things at set times.` : met.length ? ` That includes ${met.map(name).join(' and ')}.` : ''}${list ? ` After that: ${list}.` : ''}${late ? ` That’s a late one. ${picks.length > 1 ? 'Fewer is fine.' : 'Tomorrow is fine too.'}` : ''}${it ? ` That’s too late for “${short(it.text)}”, due at ${esc(o.clock(o.due(it.id)))}.${picks[0].id === it.id ? '' : ` <button type="button" class="line" data-first="${esc(it.id)}">Do it first</button>`}` : ''}`;
    };
    o.open(`<form id="dayplan" class="stackup"><h1 tabindex="-1" autofocus>Plan my day</h1><p id="dp-how"></p>
      <ul id="dp-list"></ul><button type="button" class="quiet" id="dp-all">Show all ${o.items.length}</button><div id="dp-day" aria-hidden="true"></div><p id="dp-said" role="status"></p>
      <div class="row"><button class="main" id="dp-go">Use this plan</button><button type="button" class="line" id="dp-long">Change times</button><button type="button" class="quiet" id="dp-back">Back</button><button type="button" class="quiet" id="dp-no" data-a="close">Cancel</button></div></form>`);
    const form = document.getElementById('dayplan'), ul = form.querySelector('ul'), line = form.querySelector('#dp-said'), day = form.querySelector('#dp-day');
    // Each shape keeps its own element, so it grows and shrinks instead of being swapped.
    function shape() {
      const { parts } = lay(picks, Date.now(), o.events), wide = shapes(parts);
      for (const b of [...day.children]) if (!parts.some(p => p.key === b.dataset.of)) b.remove();
      parts.forEach((p, k) => {
        let b = [...day.children].find(x => x.dataset.of === p.key);
        if (!b) { b = document.createElement('div'); b.dataset.of = p.key; b.classList.toggle('event', !!p.event); b.style.flexGrow = 0; }
        if (day.children[k] !== b) { day.insertBefore(b, day.children[k] || null); b.offsetWidth; }
        const x = p.event ? `${DATE}<span>${esc(o.clock(p.event.at))}</span>` : `<b>${picks.findIndex(x => x.id === p.id) + 1}</b><span>${long(Math.max(1, Math.round(p.mins)))}</span>`;
        if (b.dataset.x !== x) { b.dataset.x = x; b.innerHTML = x; }
        b.style.flexGrow = wide[k];
      });
    }
    function draw() {
      const at = document.activeElement?.id, part = id => form.querySelector(id);
      part('h1').textContent = timing ? 'How long for each?' : 'Plan my day';
      part('#dp-how').textContent = timing ? 'A guess is fine.' : picks.length < MOST ? 'Pick up to three, in order.' : o.items.length > MOST ? 'Three is plenty. Tap another to swap it in.' : 'Three is plenty.';
      part('#dp-back').hidden = day.hidden = !timing;
      line.hidden = !picks.length; part('#dp-long').hidden = timing || !picks.length;
      part('#dp-no').hidden = timing; part('#dp-all').hidden = timing || all; ul.classList.toggle('long', all && !timing && o.items.length > FEW + 1);
      part('#dp-go').disabled = !picks.length;
      if (timing) {
        ul.innerHTML = picks.map((p, n) => { const i = o.items.find(i => i.id === p.id); return `<li><span class="dp-what"><i aria-hidden="true">${n + 1}</i><span>${esc(i.text)}</span></span><select id="dl-${esc(i.id)}" data-long="${esc(i.id)}" aria-label="How long: ${esc(i.text)}">${[...new Set([...LENGTHS, p.mins])].sort((a, b) => a - b).map(m => `<option value="${m}"${m === p.mins ? ' selected' : ''}>${long(m)}</option>`).join('')}</select></li>`; }).join('');
        say(); shape();
        return;
      }
      // What's picked is never folded away.
      const show = all ? o.items : o.items.filter((i, k) => k < FEW || picks.some(p => p.id === i.id));
      ul.innerHTML = show.map(i => {
        const n = picks.findIndex(p => p.id === i.id);
        return `<li><button type="button" id="dp-${esc(i.id)}" data-pick="${esc(i.id)}" aria-pressed="${n >= 0}"><i aria-hidden="true">${n < 0 ? '' : n + 1}</i><span class="dp-name"><span>${n < 0 ? '' : `<span class="sr">Number ${n + 1}: </span>`}${esc(i.text)}</span>${o.when(i) ? ` <small>${o.when(i)}</small>` : ''}</span>${o.face(i)}</button></li>`;
      }).join('');
      if (picks.length) say();
      if (at) document.getElementById(at)?.focus({ preventScroll: true });
    }
    const say = () => { const x = said(); if (line.dataset.x !== x) { line.dataset.x = x; line.innerHTML = x; } };
    const go = form.querySelector('#dp-go');
    const turn = on => { timing = on; draw(); o.sheet.scrollTop = 0; form.querySelector('h1').focus(); };
    form.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b?.id === 'dp-back') turn(false); else if (b?.id === 'dp-long') turn(true);
      else if (b?.id === 'dp-all') { all = true; draw(); ul.querySelectorAll('[data-pick]')[FEW]?.focus(); }
      else if (b?.dataset.first) { picks = [picks.find(p => p.id === b.dataset.first), ...picks.filter(p => p.id !== b.dataset.first)]; draw(); go.focus({ preventScroll: true }); }
      else if (b?.dataset.pick) { picks = toggle(picks, b.dataset.pick, lasts(b.dataset.pick) || usual); draw(); }
    });
    form.addEventListener('change', e => { const p = picks.find(p => p.id === e.target.dataset.long); if (p) { p.mins = +e.target.value; say(); shape(); } });
    form.addEventListener('submit', e => { e.preventDefault(); if (!picks.length) return; o.sheet.close(); o.done(picks); });
    // The time keeps moving while someone decides.
    const clock = setInterval(() => form.isConnected ? picks.length && (say(), timing && shape()) : clearInterval(clock), 5000);
    draw();
  }
  root.DayPlan = { open };
})(globalThis);
