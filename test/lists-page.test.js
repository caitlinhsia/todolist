// lists.js: what's in a list, and moving things about in it.
const test = require('node:test'), assert = require('node:assert');
const L = require('../logic.js'), Lists = require('../lists.js'), M = require('../map.js');
const NOW = new Date(2026, 5, 17, 15).getTime(), by = (s, t) => s.items.find(i => i.text === t);
const start = (keep = false) => { const s = L.empty(NOW), l = Lists.make(s, 'School', keep, NOW); return { s, id: l.id, add: (t, sec = '') => Lists.addTo(s, l.id, sec, t, NOW)[0], see: () => Lists.one(s, l.id).secs.map(x => [x.text, x.items.map(n => n.item.text)]) }; };

test('sections are added, renamed, moved and folded', () => {
  const { s, id, add, see } = start(), a = Lists.addSec(s, id, ' Week  1 ', NOW), b = Lists.addSec(s, id, 'Week 2', NOW);
  add('one', a.id); add('two', a.id); add('loose');
  assert.deepEqual(see(), [['', ['loose']], ['Week 1', ['one', 'two']], ['Week 2', []]]);
  Lists.setSec(s, id, a.id, { text: 'First', shut: true }); assert.equal(Lists.moveSec(s, id, b.id, -1), true); assert.equal(Lists.moveSec(s, id, b.id, -1), false);
  assert.deepEqual(see().map(x => x[0]), ['', 'Week 2', 'First']); assert.equal(Lists.one(s, id).secs[2].shut, true);
  assert.deepEqual(L.clean(JSON.parse(JSON.stringify(s)), NOW), s);
});
test('deleting a section keeps what was in it, unless it goes too', () => {
  const { s, id, add, see } = start(), a = Lists.addSec(s, id, 'A', NOW), b = Lists.addSec(s, id, 'B', NOW); add('one', a.id); add('two', b.id);
  Lists.dropSec(s, id, a.id, false); assert.deepEqual(see(), [['', ['one']], ['B', ['two']]]);
  Lists.dropSec(s, id, b.id, true); assert.deepEqual(see(), [['', ['one']]]);
});
test('a to-do is put anywhere in any section', () => {
  const { s, id, add, see } = start(), a = Lists.addSec(s, id, 'A', NOW), [x, y, z] = ['x', 'y', 'z'].map(t => add(t));
  Lists.place(s, z.id, id, '', x.id, NOW); assert.deepEqual(see()[0][1], ['z', 'x', 'y']);
  Lists.place(s, y.id, id, a.id, '', NOW); Lists.place(s, x.id, id, a.id, y.id, NOW); assert.deepEqual(see(), [['', ['z']], ['A', ['x', 'y']]]);
  assert.equal(Lists.step(s, z.id, id, 1, NOW), 'A'); assert.deepEqual(see()[1][1], ['z', 'x', 'y']);
  assert.equal(Lists.step(s, z.id, id, 1, NOW), 'A'); assert.deepEqual(see()[1][1], ['x', 'z', 'y']); assert.equal(Lists.step(s, y.id, id, 1, NOW), null);
  assert.deepEqual([add('later', a.id).text, see()[1][1].at(-1)], ['later', 'later']);
  for (let k = 0; k < 80; k++) { Lists.place(s, (k % 2 ? x : z).id, id, a.id, (k % 2 ? z : x).id, NOW); assert.equal(see()[1][1][0], k % 2 ? 'x' : 'z'); }
});
test('notes keep their words, stay out of the day, the map and the topics', () => {
  const { s, id, add } = start(true), i = add('call mom tmr #home p1');
  assert.deepEqual([i.text, i.state, i.due, i.kept], ['call mom tmr #home p1', 'note', '', true]);
  assert.deepEqual([L.groups(s, NOW).length, L.topics(s).length, M.tree(s.items).topics.length, L.onMap(s, '').length], [0, 1, 0, 0]);
  Lists.show(s, id, false, NOW); assert.equal(L.groups(s, NOW)[0].items.length, 1); Lists.show(s, id, true, NOW); assert.equal(L.groups(s, NOW).length, 0);
});
test('the topics there were are lists already, and nothing open is ever out of sight', () => {
  const s = L.empty(NOW); L.capture(s, 'essay #school\nmilk', NOW); const [idea] = L.add(s, 'Biology', NOW), [leaf] = L.add(s, 'Cells', NOW); idea.state = leaf.state = 'note'; leaf.parent = idea.id;
  const [kid] = L.add(s, 'kid', NOW); kid.parent = by(s, 'essay').id;
  assert.deepEqual([Lists.all(s).lists.map(l => [l.text, l.n]), Lists.all(s).none], [[['school', 2]], 1]); // a map of ideas isn't one
  assert.equal(Lists.one(s, by(s, 'school').id).secs[0].items[0].kids[0].item, kid);
  L.move(s, by(s, 'essay').id, 'done', NOW); assert.deepEqual(Lists.one(s, by(s, 'school').id).secs[0].items.map(n => n.item.text), ['kid']);
});
test('deleting a list takes what is open in it, and leaves what is done', () => {
  const { s, id, add } = start(); add('a'); add('b'); const [x] = L.add(s, 'elsewhere', NOW); L.move(s, by(s, 'b').id, 'done', NOW);
  assert.equal(Lists.drop(s, id), 1); assert.deepEqual(s.items.map(i => i.text).sort(), ['b', 'elsewhere']);
});

test('a list goes by date, then by how much it matters, and one moved by hand keeps its place', () => {
  const { s, id, add } = start(), a = Lists.addSec(s, id, 'A', NOW).id, see = (x = s) => Lists.one(x, id).secs[1].items.map(n => n.item.text).join(' '), move = (t, before) => Lists.place(s, by(s, t).id, id, a, before && by(s, before).id, NOW);
  for (const [text, due, pri, at] of [['none', '', 0], ['matters', '', 1], ['fri', '2026-06-19', 0], ['friday1', '2026-06-19', 1], ['late', '2026-06-01', 0], ['noon', '2026-06-19', 3, '12:00']]) L.plan(add(text, a), { due, pri, ...(at && { at }) }, NOW);
  assert.equal(see(), 'late noon friday1 fri matters none');
  move('none', 'noon'); assert.equal(see(), 'late none noon friday1 fri matters');
  // The others still sort themselves around it, and it stays where it is once its neighbours go.
  L.plan(by(s, 'matters'), { due: '2026-06-02' }, NOW); assert.equal(see(), 'late none matters noon friday1 fri');
  L.move(s, by(s, 'late').id, 'done', NOW); assert.equal(see(), 'none matters noon friday1 fri');
  move('fri', 'none'); assert.equal(see(), 'fri none matters noon friday1'); move('noon', ''); assert.equal(see(), 'fri none matters friday1 noon'); move('matters', 'none'); assert.equal(see(), 'fri matters none friday1 noon');
  assert.equal(see(L.clean(JSON.parse(JSON.stringify(s)), NOW)), 'fri matters none friday1 noon', 'after a reload');
  assert.equal(by(s, 'friday1').hand, undefined, 'only what was moved is changed');
  for (const t of ['fri', 'matters', 'none', 'noon']) delete by(s, t).hand; assert.equal(see(), 'matters noon friday1 fri none');
  by(s, 'fri').hand = ['x']; assert.equal('hand' in by(L.clean(s, NOW), 'fri'), false);
});
test('notes stay in the order they were written, whatever their dates', () => {
  const { s, id, add, see } = start(true); for (const t of ['c', 'a', 'b']) add(t); by(s, 'b').due = '2026-06-01'; assert.deepEqual(see()[0][1], ['c', 'a', 'b']);
});
test('several go to another list together, and their steps come along', () => {
  const L = require('../logic.js'), P = require('../lists.js'), s = L.empty(0), a = P.make(s, 'A', false, 1), b = P.make(s, 'B', false, 1), [big] = L.add(s, 'big', 1), [step] = L.add(s, 'step', 1);
  Object.assign(big, { state: 'inbox', parent: a.id, sec: 'q', ord: 3 }); Object.assign(step, { state: 'inbox', parent: big.id });
  assert.equal(P.placeAll(s, [big.id, step.id], b.id, 2), 1); assert.deepEqual([big.parent, step.parent, big.sec, big.ord], [b.id, big.id, undefined, undefined]);
  assert.equal(P.placeAll(s, [big.id], b.id, 2), 0, 'already there'); assert.equal(P.placeAll(s, [big.id], 'gone', 2), 0); assert.equal(P.placeAll(s, [big.id], P.NONE, 2), 1); assert.equal(big.parent, '');
});
