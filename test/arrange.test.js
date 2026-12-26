const test = require('node:test'), assert = require('node:assert');
const L = require('../logic.js');
const at = (d, h = 10) => new Date(2026, 5, d, h).getTime(); // 3 June 2026 is a Wednesday
const now = at(3);
const make = (...t) => { const s = L.empty(now); t.forEach((x, k) => L.capture(s, x, now + k)); return s; };
const by = (s, t) => s.items.find(i => i.text === t), id = (s, t) => by(s, t)?.id || '';
const list = (s, key, how) => L.groups(s, now, how).find(g => g.key === key)?.items.map(i => i.text).join('') || '';
const put = (s, t, key, before = '', how = 'date') => L.put(s, id(s, t), key, id(s, before), how, now);

test('a thing dropped somewhere stays there, and few others are touched', () => {
  const s = make('a', 'b', 'c', 'd', 'e');
  assert.equal(list(s, 'some'), 'edcba');
  put(s, 'a', 'some', 'e'); assert.equal(list(s, 'some'), 'aedcb');
  put(s, 'e', 'some'); assert.equal(list(s, 'some'), 'adcbe');
  assert.equal(s.items.filter(i => i.pos).length, 2);
  put(s, 'c', 'some', 'd'); assert.equal(list(s, 'some'), 'acdbe');
  assert.equal(s.items.filter(i => i.pos).length, 3);
  L.capture(s, 'new p1', now + 9);
  assert.equal(list(s, 'some'), 'acnewdbe', 'new things go under what was put on top');
  assert.equal(list(L.clean(JSON.parse(JSON.stringify(s)), now), 'some'), 'acnewdbe');
});
test('any drop lands exactly where it was put, however many there are', () => {
  const s = make(...'abcdefgh');
  let seed = 7; const R = n => (seed = (seed * 16807) % 2147483647) % n;
  for (let k = 0; k < 3000; k++) {
    const order = [...list(s, 'some')], x = order.splice(R(8), 1)[0], to = R(8);
    put(s, x, 'some', order[to]);
    order.splice(to, 0, x);
    assert.equal(list(s, 'some'), order.join(''));
  }
});
test('the same gap can be used again and again', () => {
  const s = make('a', 'b', 'c'); put(s, 'a', 'some', 'c'); put(s, 'b', 'some', 'c');
  for (let k = 0; k < 300; k++) { const [, y, z] = list(s, 'some'); put(s, z, 'some', y); assert.equal(list(s, 'some')[1], z); }
});
test('moving to another group sets what the group is about', () => {
  const s = make('a', 'b tmr 5pm', 'c #school p2', 'd p1');
  put(s, 'a', 'tom', 'b'); assert.deepEqual([by(s, 'a').due, list(s, 'tom')], ['2026-06-04', 'ab']);
  put(s, 'a', 'today'); assert.equal(by(s, 'a').due, '2026-06-03');
  put(s, 'a', 'some'); assert.equal(by(s, 'a').due, '');
  put(s, 'a', 'p2', 'c', 'pri'); assert.deepEqual([by(s, 'a').pri, list(s, 'p2', 'pri')], [2, 'ac']);
  put(s, 'a', id(s, 'school'), '', 'topic'); assert.equal(by(s, 'a').parent, id(s, 'school'));
  put(s, 'a', '', '', 'topic'); assert.equal(by(s, 'a').parent, '');
});
test('a timed reminder moves along, and clearing the date ends it', () => {
  const s = make('b tmr 5pm'), b = by(s, 'b'); b.remind = L.moment(b);
  put(s, 'b', 'today'); assert.equal(b.remind, at(3, 17));
  put(s, 'b', 'some'); assert.deepEqual([b.at, b.remind], ['', 0]);
});
test('leaving today keeps a reminder that checks in', () => {
  const s = make('a'), a = by(s, 'a'); L.move(s, a.id, 'today', now); a.remind = at(3, 15); a.follow = true;
  put(s, 'a', 'tom'); assert.deepEqual([a.state, a.due, a.remind], ['later', '2026-06-04', at(3, 15)]);
});
test('moving one of a repeat leaves the rest on their own days', () => {
  for (const [t, moved, next] of [['x every 5th', 'today', '2026-07-05'], ['x every tue', 'tom', '2026-06-16'], ['x every fri', 'today', '2026-06-12']]) {
    const s = make(t), x = by(s, 'x'), r = JSON.stringify(x.repeat), due = x.due;
    put(s, 'x', moved);
    assert.equal(JSON.stringify(x.repeat), r); assert.equal(x.base, due);
    const c = L.clean(JSON.parse(JSON.stringify(s)), now), y = by(c, 'x');
    L.move(c, y.id, 'done', now); assert.deepEqual([y.due, y.base], [next, undefined], t);
    L.move(c, L.inState(c, 'done')[0].id, 'later', now); assert.deepEqual([c.items.length, y.due, y.base], [1, x.due, due]);
  }
  const s = make('x every day'); assert.equal(put(s, 'x', 'some'), false); assert.equal(by(s, 'x').due, '2026-06-03');
});
test('places that make no sense are refused', () => {
  const s = make('a', 'w sat', 'f june 30', 'n #school');
  assert.equal(put(s, 'a', 'week'), false); assert.equal(put(s, 'a', 'after'), false);
  put(s, 'a', 'today'); L.bringUp(s, id(s, 'a'), now); L.start(s, id(s, 'a'), 5, now);
  assert.equal(put(s, 'a', 'tom'), false); assert.ok(s.focus);
  by(s, 'school').parent = id(s, 'w');
  assert.equal(put(s, 'w', id(s, 'school'), '', 'topic'), false);
  assert.equal(L.put(s, 'gone', 'today', '', 'date', now), false);
});
test('one step up or down, stopping at the ends', () => {
  const s = make('a', 'b', 'c'), go = (t, d) => L.step(s, id(s, t), 'date', d, now);
  assert.equal(go('c', -1), false); go('c', 1); assert.equal(list(s, 'some'), 'bca'); go('c', 1); assert.equal(list(s, 'some'), 'bac');
  assert.equal(go('c', 1), false); go('c', -1); assert.equal(list(s, 'some'), 'bca');
});
test('a new date or finishing forgets the place, and a damaged one is dropped', () => {
  const s = make('a', 'b'), a = by(s, 'a'); put(s, 'a', 'some', 'b'); assert.ok(a.pos);
  L.plan(a, { pri: 1 }, now); assert.ok(a.pos);
  L.plan(a, { due: '2026-06-09' }, now); assert.equal('pos' in a, false);
  assert.equal('pos' in L.clean({ items: [{ text: 'x', pos: 'up' }] }, now).items[0], false);
});
