const test = require('node:test'), assert = require('node:assert');
const L = require('../logic.js'), B = require('../lookback.js'), Sync = require('../sync.js');
const NOW = new Date(2026, 5, 17, 15).getTime(), DAY = 864e5, MIN = 6e4;
const add = (s, text, over = {}, now = NOW) => { const [i] = L.add(s, text, now); return Object.assign(i, over); };
const spend = (s, i, mins, now) => { L.move(s, i.id, 'today', now); L.start(s, i.id, mins, now); L.stop(s, now + mins * MIN); };

test('minutes are kept for the day they were spent, not the day it was finished', () => {
  const s = L.empty(NOW), i = add(s, 'essay');
  spend(s, i, 20, NOW - 2 * DAY); spend(s, i, 10, NOW - 2 * DAY); spend(s, i, 5, NOW);
  L.move(s, i.id, 'done', NOW + 6 * MIN);
  const w = B.week(s, NOW + 7 * MIN);
  assert.deepEqual(w.map(d => Math.round(d.ms / MIN)), [0, 0, 0, 0, 30, 0, 5]);
  assert.deepEqual(w.map(d => d.items.length), [0, 0, 0, 0, 0, 0, 1]);
  assert.equal(w.length, 7); assert.equal(w[6].key, L.dayOf(NOW));
});
test('just after midnight still belongs to the evening', () => {
  const late = new Date(2026, 5, 18, 1).getTime(), s = L.empty(late), i = add(s, 'late', {}, late);
  L.move(s, i.id, 'done', late);
  const w = B.week(s, late);
  assert.equal(w[6].key, '2026-06-17'); assert.equal(w[6].items.length, 1);
});
test('a timer still running counts, and older saves use the day of finishing', () => {
  const s = L.empty(NOW), i = add(s, 'now');
  L.move(s, i.id, 'today', NOW); L.start(s, i.id, 30, NOW);
  add(s, 'old', { state: 'done', doneAt: NOW - DAY, spent: 12 * MIN });
  assert.deepEqual(B.week(s, NOW + 10 * MIN).slice(5).map(d => d.ms / MIN), [12, 10]);
});
test('a repeating thing doesn’t count its minutes twice, and putting it back returns them', () => {
  const s = L.empty(NOW), [i] = L.capture(s, 'laundry', NOW, { due: L.addDays(NOW, 0), repeat: { n: 1, unit: 'day' } }, {});
  spend(s, i, 10, NOW);
  L.move(s, i.id, 'done', NOW + 11 * MIN);
  assert.ok(!('days' in i));
  assert.equal(B.week(s, NOW + 12 * MIN)[6].ms, 10 * MIN);
  spend(s, i, 5, NOW + 12 * MIN);
  L.move(s, s.items.find(x => x.state === 'done').id, 'later', NOW + 20 * MIN);
  assert.equal(i.days[L.dayOf(NOW)], 15 * MIN);
  assert.equal(B.week(s, NOW + 21 * MIN)[6].ms, 15 * MIN);
});
test('the record is cleaned, and absent when unused', () => {
  const s = L.clean({ items: [{ id: 'a', text: 'a' }, { id: 'b', text: 'b', days: { '2026-06-17': 5, nope: 9, '2026-06-16': -1, '2026-06-15': 'x' } }, { id: 'c', text: 'c', days: [1] }] }, NOW);
  assert.ok(!('days' in s.items[0]) && !('days' in s.items[2])); assert.deepEqual(s.items[1].days, { '2026-06-17': 5 });
  assert.deepEqual(L.clean(s, NOW).items, s.items);
});
test('it reaches the other device', () => {
  const a = L.empty(NOW), i = add(a, 'essay'), one = Sync.combine(a, {}, [], NOW);
  const b = Sync.combine(L.empty(NOW), {}, [one.book], NOW + 1);
  spend(one.state, L.get(one.state, i.id), 15, NOW);
  const two = Sync.combine(one.state, one.book, [b.book], NOW + 20 * MIN), there = Sync.combine(b.state, b.book, [two.book], NOW + 21 * MIN);
  assert.equal(L.get(there.state, i.id).days[L.dayOf(NOW)], 15 * MIN);
});
test('there are only words while there is nothing to show', () => {
  const s = L.empty(NOW);
  assert.match(B.words(s), /shows up here/);
  add(s, 'dishes', { state: 'done', doneAt: NOW - 30 * DAY });
  assert.equal(B.words(s), '');
  assert.equal(B.minutes(125 * MIN), '2 hr 5 min'); assert.equal(B.minutes(60 * MIN), '1 hr'); assert.equal(B.minutes(20e3), '');
});

test('your week: there on Sunday and Monday, without totals, and not after a week with little in it', () => {
  const sun = new Date(2026, 5, 21, 18).getTime(), s = L.empty(sun), done = (text, ago, spent = 0) => add(s, text, { state: 'done', doneAt: sun - ago * DAY, spent });
  done('Essay', 1, 60 * MIN); done('Laundry', 1);
  assert.equal(B.recap(s, sun), null, 'one day');
  done('Read', 6); done('Too long ago', 7);
  for (let k = 0; k < 5; k++) done('Take pills', k);
  const w = B.recap(s, sun);
  assert.equal(w.key, '2026-06-21'); assert.deepEqual(w.often, ['Take pills']);
  assert.deepEqual(w.days.map(d => [d.key, d.items.map(i => i.text).sort(), d.more]), [['2026-06-15', ['Read'], 0], ['2026-06-20', ['Essay', 'Laundry'], 0]]);
  assert.deepEqual(B.recap(s, sun + DAY), w, 'the same week on Monday');
  for (const n of [-1, 2, 3, 4, 5]) assert.equal(B.recap(s, sun + n * DAY), null);
  done('Long one', 1, 90 * MIN); done('Quick one', 1);
  const full = B.recap(s, sun).days[1]; assert.equal(full.items.length, 3); assert.equal(full.more, 1); assert.ok(full.items.some(i => i.text === 'Long one'));
  const any = B.recap(s, sun + 3 * DAY, true); assert.equal(any.key, '2026-06-24', 'from Done, the seven days up to today'); assert.ok(any.days.every(d => d.key > '2026-06-17'));
  const one = L.empty(sun); add(one, 'Only this', { state: 'done', doneAt: sun }); assert.equal(B.recap(one, sun), null); assert.deepEqual(B.recap(one, sun, true).days.map(d => d.items.length), [1], 'and however little they held');
  assert.equal(L.clean({ ...s, recap: w.key }, sun).recap, w.key); assert.ok(!('recap' in L.clean({ ...s, recap: 'x' }, sun)));
});
test('work on something unfinished shows for the day it was done', () => {
  const s = L.empty(NOW), i = add(s, 'essay'), j = add(s, 'reading'), k = add(s, 'email'); add(s, 'untouched');
  spend(s, i, 15, NOW); spend(s, j, 25, NOW + 20 * MIN); spend(s, k, 5, NOW + 50 * MIN); L.move(s, k.id, 'done', NOW + 56 * MIN);
  assert.deepEqual(B.going(s, NOW + 60 * MIN).map(x => [x.item.text, x.ms / MIN]), [['reading', 25], ['essay', 15]]);
  L.move(s, i.id, 'today', NOW + 60 * MIN); L.start(s, i.id, 15, NOW + 60 * MIN);
  assert.equal(B.going(s, NOW + 75 * MIN)[0].ms, 30 * MIN, 'a running timer counts');
  L.stop(s, NOW + 75 * MIN); assert.deepEqual(B.going(s, NOW + DAY), []);
});
