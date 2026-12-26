const test = require('node:test'), assert = require('node:assert');
const L = require('../logic.js'), P = require('../pace.js'), Y = require('../sync.js');
const NOW = new Date(2026, 5, 15, 10).getTime(), DAY = L.DAY, MIN = 6e4; // a Monday
const setup = (text = 'grade 28 worksheets', days = 4) => { const s = L.empty(NOW), [i] = L.add(s, text, NOW - 2 * DAY); i.due = L.addDays(NOW, days); return [s, i]; };
const morning = (s, now) => { L.rollover(s, now); L.shareOut(s, now); };
const did = (i, n) => { i.tally = { of: i.tally.of, n: i.tally.n + n }; };
const group = (s, i, now) => L.groups(s, now).find(g => g.items.includes(i)).key;

test('a pile due on Friday is shared over the days before it, and each day shows only its share', () => {
  const [s, i] = setup();
  assert.equal(L.offer(s, NOW), i); assert.equal(L.perDay(i, NOW).n, 7);
  L.spreadOut(i, 0, NOW); L.shareOut(s, NOW);
  assert.deepEqual(i.tally, { of: 28, n: 0 }); assert.equal(group(s, i, NOW), 'today'); assert.equal(i.due, L.addDays(NOW, 4));
  assert.equal(P.portion(i, P.along(i, 0, L.dayOf(NOW))), '7 for today'); did(i, 3); assert.equal(P.portion(i, P.along(i, 0, L.dayOf(NOW))), '3 of 7 for today');
  L.shareOut(s, NOW); assert.equal(i.enough.from, 0, 'the share holds still through the day'); assert.equal(L.perDay(i, NOW).n, 7);
  did(i, 4); assert.ok(L.rested(i, NOW)); assert.equal(group(s, i, NOW), 'tom'); assert.ok(!L.suggest(s, NOW).includes(i));
});
test('a missed day is shared out again, and by the last day it is simply what is left', () => {
  const [s, i] = setup(); L.spreadOut(i, 0, NOW); L.shareOut(s, NOW); did(i, 7);
  morning(s, NOW + 2 * DAY); assert.deepEqual([i.enough.n, i.enough.from], [11, 7], '21 over two days, Tuesday missed');
  morning(s, NOW + 3 * DAY); assert.ok(!('enough' in i)); assert.equal(group(s, i, NOW + 3 * DAY), 'today');
  morning(s, NOW + 5 * DAY); assert.ok(!('enough' in i)); assert.equal(group(s, i, NOW + 5 * DAY), 'today');
});
test('steps are spread too', () => {
  const [s, i] = setup('Essay', 4); L.setSteps(i, 'abcdef'.split('').map(text => ({ text, done: false })));
  L.spreadOut(i, 0, NOW); L.shareOut(s, NOW); assert.equal(P.portion(i, P.along(i, 0, L.dayOf(NOW))), '2 steps for today');
  L.tickStep(i); L.tickStep(i); assert.ok(L.rested(i, NOW));
  morning(s, NOW + DAY); assert.equal(i.enough.n, 2); assert.equal(P.each(i, 1), '1 step a day');
});
test('it is offered on one day only, and never to someone who has just written it down', () => {
  const [s, i] = setup(); i.made = NOW - 5 * MIN; assert.equal(L.offer(s, NOW), null);
  i.made = NOW - 2 * DAY; i.spread = { on: false, day: L.dayOf(NOW) }; assert.equal(L.offer(s, NOW), i); assert.equal(L.offer(s, NOW + DAY), null);
  L.unspread(i, NOW); assert.equal(L.offer(s, NOW), null); assert.ok(L.spreadable(i, NOW), 'still there in the to-do itself');
  for (const [text, days] of [['Essay', 5], ['grade 28 worksheets', 1], ['buy 2 pens', 5]]) { const [z] = setup(text, days); assert.equal(L.offer(z, NOW), null, text); }
  const [r, x] = setup(); x.repeat = { n: 1, unit: 'week' }; assert.equal(L.offer(r, NOW), null);
});
test('more a day can be chosen, and it never becomes too little', () => {
  const [s, i] = setup();
  assert.deepEqual(P.speeds(L.pile(i), L.dayOf(NOW)), [{ n: 7, by: '2026-06-18' }, { n: 10, by: '2026-06-17' }, { n: 14, by: '2026-06-16' }]);
  L.spreadOut(i, 10, NOW); L.shareOut(s, NOW); assert.equal(i.enough.n, 10); assert.deepEqual(L.clean(JSON.parse(JSON.stringify(s)), NOW).items[0].spread, i.spread);
  morning(s, NOW + 2 * DAY); assert.equal(i.enough.n, 14);
  L.unspread(i, NOW + 2 * DAY); L.shareOut(s, NOW + 2 * DAY); assert.ok(!('enough' in i)); assert.equal(group(s, i, NOW + 2 * DAY), 'week');
});
test('keep going clears the line for the day, and starting again after stopping does too', () => {
  const [s, i] = setup(); L.spreadOut(i, 0, NOW); L.shareOut(s, NOW); did(i, 7);
  L.start(L.bringUp(s, i.id, NOW) || s, i.id, 15, NOW); assert.ok(!('enough' in i)); L.shareOut(s, NOW); assert.ok(!('enough' in i));
  L.enough(s, i.id, NOW + 15 * MIN); assert.equal(group(s, i, NOW), 'tom'); assert.equal(L.perDay(i, NOW).n, 7, '21 left, over the three days from tomorrow');
  morning(s, NOW + DAY); assert.equal(i.enough.n, 7); assert.equal(group(s, i, NOW + DAY), 'today');
});
test('moving it to tomorrow leaves today’s share, not the day it is due', () => {
  const [s, i] = setup(), due = i.due; L.spreadOut(i, 0, NOW); L.shareOut(s, NOW);
  L.put(s, i.id, 'tom', '', 'date', NOW); assert.equal(i.due, due); assert.equal(group(s, i, NOW), 'tom');
  L.put(s, i.id, 'today', '', 'date', NOW); assert.equal(i.due, due); assert.equal(group(s, i, NOW), 'today');
  L.plan(i, { due: L.addDays(NOW, 2) }, NOW); L.shareOut(s, NOW); assert.equal(i.enough.n, 14, 'a new date, a new share');
  L.put(s, i.id, 'some', '', 'date', NOW); assert.ok(!('spread' in i));
});
test('sharing out in the morning never wins over work done on another device', () => {
  const [s, i] = setup(); L.spreadOut(i, 0, NOW); L.shareOut(s, NOW);
  const phone = L.clean(s, NOW), laptop = L.clean(s, NOW), start = Y.note({}, s.items, NOW);
  const p = phone.items[0]; did(p, 7); p.touched = NOW + MIN; const pb = Y.note(start, phone.items, NOW + MIN);
  morning(laptop, NOW + DAY); const out = Y.combine(laptop, start, [pb], NOW + DAY).state; L.shareOut(out, NOW + DAY);
  assert.equal(out.items[0].tally.n, 7); assert.equal(out.items[0].enough.n, 7); assert.equal(out.items[0].enough.from, 7);
});
test('time’s up counts against today’s share', () => {
  const [s, i] = setup(); L.spreadOut(i, 0, NOW); L.shareOut(s, NOW); L.start(s, i.id, 15, NOW); did(i, 5);
  assert.equal(P.gained(i, s.focus.was, P.along(i, 0, L.dayOf(NOW))), '5 done this time. 2 to go today.');
  did(i, 2); assert.equal(P.gained(i, s.focus.was, P.along(i, 0, L.dayOf(NOW))), '7 done this time.');
});
