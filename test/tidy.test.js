const test = require('node:test'), assert = require('node:assert');
const L = require('../logic.js'), T = require('../tidy.js'), Sync = require('../sync.js');
const NOW = new Date(2026, 5, 17, 15).getTime(), DAY = 864e5, at = (d, h, m = 0) => new Date(2026, 5, d, h, m).getTime(); // a Wednesday
const add = (s, text, over = {}) => { const [i] = L.add(s, text, NOW); return Object.assign(i, over); };
const weekly = { n: 1, unit: 'week', days: [2] };

test('only what’s really left over, and only once there are three', () => {
  const s = L.empty(NOW);
  add(s, 'slipped', { due: '2026-06-15' }); add(s, 'old', { touched: NOW - 15 * DAY });
  add(s, 'new'); add(s, 'today', { due: '2026-06-17' }); add(s, 'ahead', { due: '2026-08-01', touched: NOW - 60 * DAY }); add(s, 'done', { due: '2026-06-01', state: 'done' }); add(s, 'note', { state: 'note', touched: 0 });
  add(s, 'reminder to come', { due: '2026-06-10', remind: NOW + DAY });
  assert.deepEqual(T.leftovers(s, NOW).map(i => i.text), ['slipped', 'old']); assert.equal(T.offer(s, NOW), false);
  const i = add(s, 'later slip', { due: '2026-06-16' });
  assert.deepEqual(T.leftovers(s, NOW).map(i => i.text), ['later slip', 'slipped', 'old']); assert.ok(T.offer(s, NOW));
  s.focus = { id: i.id, total: 1, used: 0, since: NOW }; assert.equal(T.offer(s, NOW), false);
  assert.ok(!T.leftovers(s, new Date(2026, 5, 18, 1).getTime()).some(i => i.text === 'today')); // the night still belongs to the day
});
test('every choice settles it, and undo puts it back exactly', () => {
  for (const what of ['today', '2026-06-20', 'whenever', 'go']) {
    const s = L.empty(NOW); add(s, 'first'); const i = add(s, 'x', { due: '2026-06-10', pri: 2, state: 'today', carried: true }); add(s, 'kid', { parent: i.id }); const last = add(s, 'last');
    L.link(s, last.id, i.id); L.link(s, i.id, s.items[0].id);
    const was = structuredClone(s), u = T.decide(s, i.id, what, NOW), x = L.get(s, i.id);
    assert.equal(x?.due, { today: '2026-06-17', '2026-06-20': '2026-06-20', whenever: '' }[what]);
    assert.ok(!T.leftovers(s, NOW).length, what); assert.deepEqual(L.clean(s, NOW).items, s.items);
    T.undo(s, u); assert.deepEqual(s, was, what);
  }
});
test('kept for whenever, it isn’t asked about again for two weeks', () => {
  const s = L.empty(NOW), i = add(s, 'x', { touched: NOW - 30 * DAY });
  T.decide(s, i.id, 'whenever', NOW);
  assert.equal(T.leftovers(s, NOW + 13 * DAY).length, 0); assert.equal(T.leftovers(s, NOW + 14 * DAY).length, 1);
});
test('a reminder moves with its thing, or goes', () => {
  const go = (over, what) => { const s = L.empty(NOW), i = add(s, 'x', over); T.decide(s, i.id, what, NOW); return i; };
  const timed = { due: '2026-06-15', at: '17:00', remind: at(15, 17) };
  assert.equal(go(timed, '2026-06-20').remind, at(20, 17)); assert.equal(go(timed, 'today').remind, at(17, 17));
  const gone = go({ due: '2026-06-15', at: '09:00', remind: at(15, 9) }, 'today'); assert.deepEqual([gone.at, gone.remind, gone.again], ['', 0, undefined]);
  const kept = go(timed, 'whenever'); assert.deepEqual([kept.due, kept.at, kept.remind, kept.again], ['', '', 0, undefined]);
  assert.equal(go({ due: '2026-06-15', remind: at(14, 18) }, '2026-06-20').remind, at(19, 18)); // the evening before
  assert.equal(go({ due: '2026-06-15', remind: at(14, 18) }, 'today').remind, 0);
  assert.equal(go({ touched: 0, remind: at(1, 9) }, '2026-06-20').remind, 0);
  for (const what of ['today', 'whenever', '2026-06-20']) { const s = L.empty(NOW), i = add(s, 'x', { due: '2026-06-15', remind: at(14, 9), follow: true }); T.decide(s, i.id, what, NOW); assert.ok(L.notices(s, NOW, 'UTC').jobs.every(j => j.at > NOW)); }
});
test('a repeat can move just this one, be skipped, or stop, but not lose its date', () => {
  const s = L.empty(NOW), i = add(s, 'gym', { due: '2026-06-16', at: '09:00', repeat: weekly, remind: at(16, 9), steps: [{ text: 'bag', done: true }, { text: 'go', done: false }], step: 'go' }), was = structuredClone(s);
  assert.equal(T.decide(s, i.id, 'whenever', NOW), null); assert.deepEqual(s, was);
  const moved = T.decide(s, i.id, 'today', NOW), a = L.get(s, i.id);
  assert.deepEqual([a.due, a.base, a.at, a.repeat], ['2026-06-17', '2026-06-16', '09:00', weekly]);
  T.undo(s, moved); assert.deepEqual(s, was);
  const u = T.decide(s, i.id, 'skip', NOW), b = L.get(s, i.id);
  assert.deepEqual([b.due, b.remind, b.step, s.items.length], ['2026-06-23', at(23, 9), 'bag', 1]); // not counted as done
  T.undo(s, u); assert.deepEqual(s, was);
  const c = add(s, 'once'); assert.equal(T.decide(s, c.id, 'skip', NOW), null);
});
test('a repeat moved from its day keeps its usual early reminder for the next one', () => {
  const s = L.empty(NOW), i = add(s, 'bins', { due: '2026-06-16', repeat: weekly, remind: at(15, 18) });
  T.decide(s, i.id, '2026-06-19', NOW); assert.equal(i.remind, 0);
  L.move(s, i.id, 'done', at(19, 12)); assert.deepEqual([i.due, i.remind], ['2026-06-23', at(22, 18)]);
});
test('quick dates never repeat a day', () => {
  for (let d = 14; d < 21; d++) { const all = T.days(at(d, 12)), now = L.addDays(at(d, 12), 0); assert.equal(new Set(all.map(x => x[1])).size, all.length); assert.ok(all.every(x => x[1] > now)); }
  assert.deepEqual(T.days(at(20, 12)).map(x => x[0]), ['Tomorrow', 'Next week', 'Next weekend']);
  assert.deepEqual(T.days(NOW), [['Tomorrow', '2026-06-18'], ['The weekend', '2026-06-20'], ['Next week', '2026-06-22']]);
});
test('choices, and taking one back, reach the other device', () => {
  const s = L.empty(NOW), i = add(s, 'x', { due: '2026-06-10' }), one = Sync.combine(s, {}, [], NOW - 5), b = Sync.combine(L.empty(NOW), {}, [one.book], NOW - 4), u = T.decide(one.state, i.id, 'go', NOW);
  const two = Sync.combine(one.state, one.book, [b.book], NOW + 1); assert.equal(Sync.combine(b.state, b.book, [two.book], NOW + 2).state.items.length, 0);
  T.undo(two.state, u); const three = Sync.combine(two.state, two.book, [], NOW + 3); assert.equal(Sync.combine(b.state, b.book, [three.book], NOW + 4).state.items[0].due, '2026-06-10');
});
