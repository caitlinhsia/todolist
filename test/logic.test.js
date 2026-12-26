const test = require('node:test'), assert = require('node:assert');
const L = require('../logic.js');
const at = (d, h = 10) => new Date(2026, 5, d, h).getTime();
const setup = (...t) => { const s = L.empty(at(1)); L.add(s, t.join('\n'), at(1)); return s; };

test('a brain dump becomes one thought per line, without bullets', () => {
  const s = setup('- call mum', '', '2. rent', '[ ] bins', '3 eggs');
  assert.deepEqual(s.items.map(i => i.text), ['call mum', 'rent', 'bins', '3 eggs']);
});
test('today holds three', () => {
  const s = setup('a', 'b', 'c', 'd'), ids = s.items.map(i => i.id);
  assert.deepEqual(ids.map(id => L.move(s, id, 'today', at(1))), [true, true, true, false]);
  assert.equal(L.get(s, ids[3]).state, 'inbox');
});
test('unfinished things return to later on a new day and are offered first', () => {
  const s = setup('a', 'b'), a = s.items[0];
  L.move(s, a.id, 'today', at(1));
  assert.equal(L.rollover(s, at(2, 2)), false, '2am is still the same day');
  assert.equal(L.rollover(s, at(2)), true);
  assert.equal(a.state, 'later');
  assert.equal(L.suggest(s, at(2))[0], a);
});
test('a date coming up beats everything else', () => {
  const s = setup('a', 'b', 'c');
  s.items[0].carried = true;
  s.items[1].due = '2026-06-03';
  assert.equal(L.pickForMe(s, at(2)).text, 'b');
  s.items[1].due = '2026-06-20';
  assert.equal(L.pickForMe(s, at(2)).text, 'a');
});
test('later items rest after a month unless they have a date', () => {
  const s = setup('a', 'b');
  s.items.forEach(i => i.state = 'later');
  s.items[1].due = '2026-12-01';
  const now = at(1) + 31 * L.DAY;
  assert.deepEqual(L.suggest(s, now).map(i => i.text), ['b']);
});
test('timer pauses, and never counts more than was set', () => {
  const s = setup('a'), i = s.items[0], t = at(1), m = 6e4;
  L.move(s, i.id, 'today', t);
  L.start(s, i.id, 10, t);
  L.pause(s, t + 4 * m);
  assert.equal(L.left(s.focus, t + 90 * m), 6 * m);
  L.pause(s, t + 90 * m);
  assert.equal(L.left(s.focus, t + 92 * m), 4 * m);
  L.stop(s, t + 900 * m);
  assert.equal(i.spent, 10 * m);
});
test('finishing mid-timer keeps the time and clears the timer', () => {
  const s = setup('a'), i = s.items[0], t = at(1);
  L.move(s, i.id, 'today', t);
  L.start(s, i.id, 10, t);
  L.move(s, i.id, 'done', t + 3 * 6e4);
  assert.equal(s.focus, null);
  assert.equal(i.spent, 3 * 6e4);
});
test('damaged backups are refused or repaired', () => {
  assert.equal(L.clean({ nope: 1 }, at(1)), null);
  const s = L.clean({ items: [null, { text: 'x', state: 'odd', due: '<b>' }, { text: ' ' }], focus: { id: 'gone', total: 5 } }, at(1));
  assert.equal(s.items.length, 1);
  assert.equal(s.items[0].state, 'inbox');
  assert.equal(s.items[0].due, '');
  assert.equal(s.focus, null);
});
