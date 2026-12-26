// Pace: working in rounds with breaks between them, and choosing how much is enough for today.
// No page code in here, so it can be tested with `node --test`.
(root => {
  const whole = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
  /* Rounds */
  const USUAL = { on: false, of: 3, mins: 10, rest: 3 };
  // What's chosen on the Timer: { on, of, mins, rest }. null when it has never been used.
  const sets = r => r && whole(r.of, 2, 12) && whole(r.mins, 1, 60) && whole(r.rest, 1, 30) ? { on: !!r.on, of: r.of, mins: r.mins, rest: r.rest } : null;
  // The one under way: round k of so many. It travels with the timer, and with the break before it.
  const round = r => { const x = sets(r); return x && whole(r.k, 1, 99) && r.k <= x.of ? { k: r.k, of: x.of, mins: x.mins, rest: x.rest } : null; };
  const begin = r => ({ k: 1, of: r.of, mins: r.mins, rest: r.rest });
  const next = r => r && r.k < r.of ? { ...r, k: r.k + 1 } : null;
  const another = r => ({ ...r, k: r.of + 1, of: r.of + 1 });
  const say = r => `${r.of} rounds of ${r.mins} min, ${r.rest} min breaks`;
  // A dot for each: done, now, still to come. done: how many are finished.
  const dots = (r, done, now) => `<p class="rounds" data-fades><span class="sr">${now ? `Round ${now} of ${r.of}` : `${done} of ${r.of} rounds done`}</span>${Array.from({ length: r.of }, (_, k) => `<i${k < done ? ' class="on"' : k + 1 === now ? ' class="here"' : ''}></i>`).join('')}</p>`;

  /* Enough for today */
  // What a to-do is measured in: things counted, steps, or minutes.
  const kind = i => i.tally ? 'tally' : i.steps?.length > 1 ? 'steps' : 'mins';
  const at = (i, mins) => { const k = kind(i); return k === 'tally' ? i.tally.n : k === 'steps' ? i.steps.filter(x => x.done).length : mins; };
  // { day, kind, n, from }: n more of them than there were. Only good on its own day.
  const tidy = (e, day) => e && e.day === day && ['tally', 'steps', 'mins'].includes(e.kind) && whole(e.n, 1, 500) && whole(e.from, 0, 1440) ? { day, kind: e.kind, n: e.n, from: e.from } : null;
  const enough = (i, n, mins, day) => tidy({ day, kind: kind(i), n, from: Math.floor(at(i, mins)) }, day);
  // How far along: { n, did, met }, or null if there's no line, or it was for something else.
  function along(i, mins, day) {
    const e = tidy(i.enough, day);
    if (!e || e.kind !== kind(i)) return null;
    const did = Math.min(e.n, Math.max(0, Math.floor(at(i, mins)) - e.from));
    return { n: e.n, did, met: did >= e.n };
  }
  const UNIT = { tally: '', steps: ' steps', mins: ' min' };
  const words = (i, a) => `${a.did} of ${a.n}${UNIT[kind(i)]} for today`;
  // Amounts to tap, none of them more than what's left.
  function amounts(i) {
    const k = kind(i), left = k === 'tally' ? i.tally.of - i.tally.n : k === 'steps' ? i.steps.filter(x => !x.done).length : Infinity;
    return { left, picks: ({ tally: [5, 10, 15, 20], steps: [1, 2, 3], mins: [10, 20, 30, 60] })[k].filter(n => n < left), unit: { tally: 'more', steps: 'more steps', mins: 'minutes' }[k] };
  }

  /* What this go at it came to */
  // Where a pile or a set of steps stood when the timer began: [kind, how many were done].
  const here = i => kind(i) === 'mins' ? null : [kind(i), at(i, 0)];
  const mark = w => Array.isArray(w) && ['tally', 'steps'].includes(w[0]) && whole(w[1], 0, 500) ? [w[0], w[1]] : null;
  // For when time's up: "7 done this time. 21 to go." Nothing if none were, because that isn't worth saying.
  function gained(i, was) {
    const k = kind(i), from = mark(was);
    if (k === 'mins') return '';
    const done = at(i, 0), n = done - (from?.[0] === k ? from[1] : 0), left = (k === 'tally' ? i.tally.of : i.steps.length) - done;
    if (n < 1) return '';
    return `${n}${k === 'steps' ? n === 1 ? ' step' : ' steps' : ''} done this time. ${left ? `${left} to go.` : 'That’s all of them.'}`;
  }

  const api = { here, mark, gained, USUAL, sets, round, begin, next, another, say, dots, kind, enough, tidy, along, words, amounts };
  root.Pace = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
