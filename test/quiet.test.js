const test = require('node:test'), assert = require('node:assert');
const Q = require('../quiet.js'), P = require('../pace.js'), L = require('../logic.js');
const NOW = new Date(2026, 11, 26, 12).getTime(), MIN = 6e4;
const setup = text => { const s = L.empty(NOW), [i] = L.add(s, text, NOW); L.bringUp(s, i.id, NOW); return [s, i]; };

test('a press on a button that has faded only shows it, but a screen reader’s goes through', () => {
  const finger = { pointerType: 'touch', width: 23, height: 23, pressure: 1, detail: 0 }, mouse = { pointerType: 'mouse', width: 1, height: 1, pressure: .5, detail: 0 };
  assert.ok(Q.unseen(finger, {})); assert.ok(Q.unseen(mouse, {})); assert.ok(!Q.unseen(finger, null));
  assert.ok(!Q.unseen({ ...finger, width: 0, height: 0 }, {})); assert.ok(!Q.unseen({ ...mouse, pressure: 0 }, {}));
});
test('a mouse that barely stirs brings nothing back', () => {
  assert.ok(Q.moved(null, { x: 1, y: 1 })); assert.ok(!Q.moved({ x: 1, y: 1 }, { x: 2, y: 3 })); assert.ok(Q.moved({ x: 1, y: 1 }, { x: 9, y: 1 }));
});
test('time’s up says how many were done this time, and how many are left', () => {
  const [s, i] = setup('grade 28 worksheets');
  i.tally = { of: 28, n: 0 }; L.start(s, i.id, 15, NOW);
  assert.equal(P.gained(i, s.focus.was), '', 'none is not worth saying');
  i.tally = { of: 28, n: 7 }; assert.equal(P.gained(i, s.focus.was), '7 done this time. 21 to go.');
  L.stop(s, NOW + 15 * MIN); L.start(s, i.id, 15, NOW + 60 * MIN);
  i.tally = { of: 28, n: 10 }; assert.equal(P.gained(i, s.focus.was), '3 done this time. 18 to go.');
  i.tally = { of: 28, n: 28 }; assert.equal(P.gained(i, s.focus.was), '21 done this time. That’s all of them.');
  assert.equal(P.gained({ text: 'Essay' }, null), '');
});
test('carrying on, a break or a fresh start after drifting is still the same go, even after a reload', () => {
  const [s, i] = setup('Essay');
  L.setSteps(i, [{ text: 'a', done: true }, { text: 'b' }, { text: 'c' }, { text: 'd' }]);
  L.start(s, i.id, 10, NOW, P.begin(P.USUAL)); L.tickStep(i);
  L.rest(s, i.id, 3, NOW + 10 * MIN, NOW + 10 * MIN, P.next(s.focus.r));
  const back = L.clean(JSON.parse(JSON.stringify(s)), NOW + 11 * MIN), j = L.get(back, i.id);
  L.start(back, j.id, 10, NOW + 13 * MIN, back.rest.r); assert.equal(P.gained(j, back.focus.was), '1 step done this time. 2 to go.');
  L.start(back, j.id, 5, NOW + 23 * MIN); L.tickStep(j); assert.equal(P.gained(j, back.focus.was), '2 steps done this time. 1 to go.');
  const { was } = L.clean(JSON.parse(JSON.stringify(back)), NOW + 24 * MIN).focus; assert.deepEqual(was, ['steps', 1]);
  L.drift(back, NOW + 24 * MIN, NOW + 40 * MIN); L.start(back, j.id, 5, NOW + 40 * MIN, undefined, was); assert.deepEqual(back.focus.was, was);
});
test('a pile first counted partway through a timer starts from none', () => {
  const [s, i] = setup('grade 28 worksheets'); L.start(s, i.id, 15, NOW);
  assert.ok(!('was' in s.focus)); i.tally = { of: 28, n: 4 }; assert.equal(P.gained(i, s.focus.was), '4 done this time. 24 to go.');
  for (const bad of ['x', ['tally', -1], ['nope', 1], [], null]) assert.equal(P.mark(bad), null);
});
test('keeping the buttons is remembered, and nothing else counts as yes', () => {
  assert.equal(L.clean({ items: [], shown: true }, NOW).shown, true);
  for (const x of [false, 'yes', undefined]) assert.ok(!('shown' in L.clean({ items: [], shown: x }, NOW)));
});
