const test = require('node:test'), assert = require('node:assert');
const L = require('../logic.js'), { lay, finish, tardy, near, toggle, shapes, around } = require('../dayplan.js');
const at = (d, h = 10, m = 0) => new Date(2026, 5, d, h, m).getTime(), now = at(3); // Wednesday 3 June 2026
const make = (...t) => { const s = L.empty(now); t.forEach((x, k) => L.capture(s, x, now + k)); return s; };
const by = (s, t) => s.items.find(i => i.text === t), list = (s, t = now) => L.groups(s, t).find(g => g.key === 'today')?.items.map(i => i.text) || [];
const plan = (s, ...p) => L.planDay(s, p.map(([t, mins]) => ({ id: by(s, t).id, mins })), now);

test('says when it would be done, and when that is late', () => {
  assert.deepEqual(finish([{ mins: 60 }, { mins: 30 }], now), { at: at(3, 11, 30), late: false });
  assert.equal(finish([{ mins: 60 }], at(3, 21)).late, false, '10 on the dot is fine');
  assert.equal(finish([{ mins: 60 }], at(3, 21) + 3e4).late, false, 'nor for a few seconds more');
  assert.equal(finish([{ mins: 60 }], at(3, 21, 1)).late, true);
  assert.equal(finish([{ mins: 5 }], at(4, 1)).late, true, 'after midnight is still that night');
  assert.equal(finish([{ mins: 5 }], at(4, 6)).late, false);
});
test('up to three, in the order tapped', () => {
  let p = []; for (const id of 'abcd') p = toggle(p, id, 15);
  assert.equal(p.map(x => x.id).join(''), 'abd', 'one more takes the last place');
  assert.equal(toggle(toggle(p, 'a'), 'a', 5).map(x => x.id).join(''), 'bda');
  assert.deepEqual([1, 10, 15, 25, 45, 400].map(near), [5, 5, 15, 30, 30, 60]);
});
test('a fourth tapped twice gives the third its place back', () => {
  let p = []; for (const id of 'abcdd') p = toggle(p, id, 15);
  assert.deepEqual(p, [{ id: 'a', mins: 15 }, { id: 'b', mins: 15 }, { id: 'c', mins: 15 }]);
  assert.equal(toggle(p, 'c').length, 2);
});
test('planned on two devices apart, the later plan stays whole on both', () => {
  const S = require('../sync.js'), copy = x => JSON.parse(JSON.stringify(x)), t = now + 6e4;
  for (const edit of [0, 1]) {
    let a = make('a', 'b', 'c', 'd', 'e', 'f', 'g'), A = S.note({}, a.items, t), b = copy(a), B = copy(A);
    const p = (s, names, when) => L.planDay(s, names.split('').map(n => ({ id: by(s, n).id, mins: 15 })), when);
    p(a, 'abc', t + 1e3); p(b, 'def', t + 2e3);
    if (edit) by(a, 'a').touched = t + 3e3;
    A = S.note(A, a.items, t + 3e3); B = S.note(B, b.items, t + 3e3);
    for (let k = 0; k < 3; k++) {
      const x = S.combine(copy(a), A, [B], t + 4e3 + k), y = S.combine(copy(b), B, [A], t + 4e3 + k);
      a = x.state; A = x.book; b = y.state; B = y.book;
      for (const s of [a, b]) { assert.deepEqual(list(s).slice(0, 3), ['d', 'e', 'f']); assert.equal(s.items.filter(i => i.mins || i.pos).length, 3); }
    }
  }
});
test('a timer carries on when a newer plan arrives from another device, and stops when someone moves it there', () => {
  const S = require('../sync.js'), copy = x => JSON.parse(JSON.stringify(x)), t = now + 6e4;
  let a = make('a', 'b', 'c', 'd', 'e', 'f'), A = S.note({}, a.items, t), b = copy(a), B = copy(A);
  const p = (s, names, when) => L.planDay(s, names.split('').map(n => ({ id: by(s, n).id, mins: 15 })), when), id = by(a, 'a').id;
  p(a, 'abc', t + 1e3); L.start(a, id, 15, t + 2e3); p(b, 'def', t + 3e3);
  A = S.note(A, a.items, t + 2e3); B = S.note(B, b.items, t + 3e3);
  const round = k => { const x = S.combine(copy(a), A, [B], t + k), y = S.combine(copy(b), B, [A], t + k); a = x.state; A = x.book; b = y.state; B = y.book; };
  for (const k of [4e3, 5e3, 6e3]) { round(k); assert.equal(L.clean(copy(a), t + k).focus?.id, id); assert.deepEqual(list(b).slice(0, 3), ['d', 'e', 'f']); }
  L.move(b, id, 'later', t + 7e3); B = S.note(B, b.items, t + 7e3); round(8e3);
  assert.equal(a.focus, null);
});
test('the plan becomes today, in order, with the first one next', () => {
  const s = make('a', 'b p1', 'c', 'old today', 'essay fri 5pm');
  L.move(s, by(s, 'c').id, 'today', now);
  const e = by(s, 'essay'); e.remind = L.moment(e);
  assert.ok(plan(s, ['essay', 30], ['a', 5], ['b', 60]));
  assert.deepEqual(L.inState(s, 'today').map(i => [i.text, i.mins]), [['essay', 30], ['a', 5], ['b', 60]]);
  assert.deepEqual(list(s), ['essay', 'a', 'b', 'old']);
  assert.deepEqual([e.due, e.remind, by(s, 'c').state], ['2026-06-05', at(5, 17), 'later']);
  const c = L.clean(JSON.parse(JSON.stringify(s)), now);
  assert.deepEqual(c, JSON.parse(JSON.stringify(s)));
  L.move(s, by(s, 'essay').id, 'done', now);
  assert.equal('mins' in by(s, 'essay'), false);
  assert.equal(L.inState(s, 'today')[0].text, 'a');
});
test('planning again replaces the plan', () => {
  const s = make('a', 'b', 'c', 'd');
  plan(s, ['a', 5], ['b', 5], ['c', 5]); plan(s, ['d', 15], ['a', 30]);
  assert.deepEqual(list(s), ['d', 'a']);
  assert.deepEqual(s.items.filter(i => i.mins || i.pos).map(i => i.text).sort(), ['a', 'd']);
});
test('tomorrow starts clean', () => {
  const s = make('a', 'essay fri'); plan(s, ['essay', 30], ['a', 5]);
  L.rollover(s, at(4, 9));
  assert.deepEqual(list(s, at(4, 9)), []);
  assert.equal(s.items.some(i => 'mins' in i || 'pos' in i), false);
  assert.equal(by(s, 'essay').due, '2026-06-05');
});
test('a repeat in the plan leaves no length behind', () => {
  const s = make('gym every day'); plan(s, ['gym', 30]);
  L.move(s, by(s, 'gym').id, 'done', now);
  assert.equal(s.items.length, 2); assert.equal(s.items.some(i => 'mins' in i), false);
});
test('not during a timer, and nothing odd gets in', () => {
  const s = make('a', 'b'); assert.equal(L.planDay(s, [{ id: 'gone', mins: 5 }], now), false);
  L.bringUp(s, by(s, 'a').id, now); L.start(s, by(s, 'a').id, 5, now);
  assert.equal(plan(s, ['b', 5]), false); assert.ok(s.focus);
  assert.equal('mins' in L.clean({ items: [{ text: 'x', state: 'today', mins: 1e9 }, { text: 'y', state: 'later', mins: 5 }] }, now).items[0], false);
});
test('moving a planned thing to another day takes it out of the plan', () => {
  const s = make('a', 'b'); plan(s, ['a', 5], ['b', 5]);
  L.put(s, by(s, 'a').id, 'tom', '', 'date', now);
  assert.deepEqual([by(s, 'a').due, by(s, 'a').mins, list(s)], ['2026-06-04', undefined, ['b']]);
});

test('shapes fill the bar, in proportion, and none is too thin', () => {
  assert.deepEqual(shapes([{ mins: 30 }]), [100]);
  assert.deepEqual(shapes([{ mins: 60 }, { mins: 30 }, { mins: 30 }]), [50, 25, 25]);
  for (const m of [[5, 60, 60], [5, 5, 180], [1, 480, 1], [5, 5, 5]]) {
    const w = shapes(m.map(mins => ({ mins })));
    assert.ok(Math.abs(w.reduce((a, b) => a + b) - 100) < 1e-9 && Math.min(...w) >= 9 - 1e-9, m.join());
  }
  assert.deepEqual(shapes([]), []);
});
test('events in the calendar take their time, and what they interrupt carries on after', () => {
  const e = (key, from, to, o = {}) => ({ key, title: key, at: from, end: to, allDay: false, ...o });
  const said = (picks, events, t = now) => { const d = lay(picks, t, events); return [d.at, d.parts.map(p => `${p.key} ${Math.round(p.mins)}`).join(', ')]; };
  const a = { id: 'a', mins: 60 }, b = { id: 'b', mins: 15 };
  assert.deepEqual(said([a, b], []), [at(3, 11, 15), 'a 60, b 15']);
  assert.deepEqual(said([a, b], [e('class', at(3, 10, 20), at(3, 11))]), [at(3, 11, 55), 'a 20, class 40, a+1 40, b 15']);
  assert.deepEqual(said([a, b], [e('class', at(3, 11), at(3, 12))]), [at(3, 12, 15), 'a 60, class 60, b 15'], 'between two');
  assert.deepEqual(said([a], [e('class', at(3, 11), at(3, 12))]), [at(3, 11), 'a 60'], 'done just in time');
  assert.deepEqual(said([b], [e('class', at(3, 9), at(3, 10, 30))]), [at(3, 10, 45), 'class 30, b 15'], 'already on');
  assert.deepEqual(said([b], [e('two', at(3, 10, 10), at(3, 10, 40)), e('one', at(3, 10), at(3, 10, 30)), e('inside', at(3, 10, 5), at(3, 10, 20))]), [at(3, 10, 55), 'one 30, two 10, b 15'], 'overlapping');
  assert.deepEqual(said([b], [e('trip', at(3, 0), at(4, 0), { allDay: true }), e('free', at(3, 10), 0), e('old', at(3, 10), undefined), e('on call', at(3, 0), at(4, 0)), e('gone', at(3, 8), at(3, 9))]), [at(3, 10, 15), 'b 15']);
  assert.equal(finish([a], at(3, 20), [e('film', at(3, 20, 30), at(3, 22))]).late, true);
});
test('a day full of events still fits the bar', () => {
  const w = shapes(Array.from({ length: 14 }, (_, k) => ({ mins: k ? 1 : 200 })));
  assert.ok(Math.abs(w.reduce((a, b) => a + b) - 100) < 1e-9 && Math.min(...w) > 0);
});
test('the app hands Plan my day everything it asks for', () => {
  const read = f => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', f), 'utf8');
  const given = read('app.js').match(/DayPlan\.open\(\{(.*?)done: picks/)[1];
  for (const [, name] of read('dayplan.js').matchAll(/\bo\.(\w+)/g)) if (name !== 'done') assert.match(given, new RegExp(`\\b${name}\\b`), name);
});
test('a plan that would miss a time today says which', () => {
  const p = [{ id: 'a', mins: 60 }, { id: 'b', mins: 30 }], due = o => id => o[id] || 0;
  assert.equal(tardy(p, now, [], due({ b: at(3, 11) }))?.id, 'b');
  assert.equal(tardy(p, now, [], due({ b: at(3, 11, 30) })), undefined, 'just in time');
  assert.equal(tardy(p, now, [], due({ a: at(3, 9), b: at(2, 9) })), undefined, 'already past');
  assert.equal(tardy(p, now, [], due({})), undefined);
  assert.equal(tardy(p, now, [{ key: 'e', title: 'Class', at: at(3, 10, 30), end: at(3, 11, 30) }], due({ a: at(3, 11, 30) }))?.id, 'a', 'something in the calendar pushes it back');
  assert.equal(tardy(p, now, [{ key: 'e', title: 'Class', at: at(3, 10, 30), end: at(3, 11, 30) }], due({ a: at(3, 12), b: at(3, 12, 30) })), undefined);
});
test('something at a set time is kept for then, and the rest goes around it', () => {
  const p = [{ id: 'a', mins: 60 }, { id: 'call', mins: 15 }, { id: 'b', mins: 30 }], set = o => id => o[id] || 0;
  const late = around(p, now, [], set({ call: now + 5 * 36e5 })); assert.deepEqual(late.rest.map(x => x.id), ['a', 'b']); assert.equal(finish(late.rest, now, late.events).at, now + 90 * 6e4, 'done long before the call');
  const soon = around(p, now, [], set({ call: now + 70 * 6e4 })); assert.equal(finish(soon.rest, now, soon.events).at, now + 105 * 6e4, 'stops for it, then carries on');
  assert.equal(around(p, now, [], set({ call: now - 1 })).rest.length, 3, 'its time has gone');
});
test('a call happens at its time, and an essay is due by it', () => {
  const at = '17:00';
  for (const text of ['Call grandma', 'Dentist', 'Dinner with mia', 'Soccer practice', 'Pick up sam']) assert.ok(L.meets({ text, at }), text);
  for (const text of ['Finish the essay', 'History class essay', 'Make dinner', 'Buy party stuff', 'Practice for recital', 'Book haircut', 'Trash']) assert.ok(!L.meets({ text, at }), text);
  assert.ok(!L.meets({ text: 'Dentist', at: '' }));
});
