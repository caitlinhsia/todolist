const test = require('node:test'), assert = require('node:assert');
const T = require('../tally.js'), H = require('../herd.js'), L = require('../logic.js');
const NOW = new Date(2026, 11, 26, 12).getTime();

test('finds how many there are to do', () => {
  for (const [text, of, what] of [['grade 40 worksheets', 40, 'worksheets'], ['Read 20 pages', 20, 'pages'], ['40 math worksheets', 40, 'math worksheets'], ['write 12 thank you cards', 12, 'thank you cards'], ['fold 30 shirts, then rest', 30, 'shirts'], ['grade 5 essays', 5, 'essays']])
    assert.deepEqual(T.find(text), { of, what }, text);
});
test('leaves other numbers alone', () => {
  for (const text of ['read for 20 minutes', 'gym at 5', 'chapter 12 questions', 'run 5 miles', 'pay $40 fees', 'dinner for 8 friends', '1 essay', 'essay 3 class', 'buy milk', 'pages 10-20 notes', 'call 2 is less', 'walk 10000 steps', 'room 40 keys', 'week 3 readings', '2 weeks'])
    assert.equal(T.find(text), null, text);
});
test('counting stays between none and all, and never changes a shared copy', () => {
  const i = { tally: { of: 2, n: 0 } }, was = i.tally;
  T.step(i, -1); assert.equal(i.tally.n, 0);
  T.step(i, 1); T.step(i, 1); T.step(i, 1);
  assert.deepEqual(i.tally, { of: 2, n: 2 }); assert.equal(was.n, 0);
  assert.equal(T.words(i.tally), 'All 2 done');
  assert.equal(T.words({ of: 40, n: 13 }), '13 done, 27 to go');
});
test('the marks and the scene agree, and big piles share', () => {
  const on = c => (T.marks(c).match(/class="on"/g) || []).length, all = c => (T.marks(c).match(/<i/g) || []).length;
  for (const of of [2, 7, 40, 60, 61, 100, 101, 500]) for (const n of [0, 1, of - 1, of]) {
    assert.equal(on({ of, n }), H.size(n, of)); assert.ok(all({ of, n }) <= H.MOST);
    if (n < of) assert.ok(on({ of, n }) < all({ of, n }), `${n} of ${of} doesn't look finished`);
  }
  assert.equal(all({ of: 40, n: 0 }), 40); assert.equal(H.size(100, 100), 50);
});
test('a count is kept, checked, and starts again with a repeat', () => {
  const s = L.empty(NOW), [i] = L.add(s, 'grade 40 worksheets', NOW);
  i.tally = { of: 40, n: 13 };
  assert.deepEqual(L.clean(JSON.parse(JSON.stringify(s)), NOW).items[0].tally, { of: 40, n: 13 });
  for (const bad of [{ of: 1 }, { of: 1e9 }, 'x', { of: 2.5 }]) { i.tally = bad; assert.equal('tally' in L.clean(s, NOW).items[0], false); }
  i.tally = { of: 40, n: 99 }; assert.equal(L.clean(s, NOW).items[0].tally.n, 40);
  Object.assign(i, { tally: { of: 40, n: 40 }, due: '2026-12-26', repeat: { n: 1, unit: 'week', days: [] } });
  L.move(s, i.id, 'done', NOW);
  assert.deepEqual(L.get(s, i.id).tally, { of: 40, n: 0 });
  const copy = s.items.find(x => x.state === 'done');
  assert.equal(copy.tally.n, 40);
  L.move(s, copy.id, 'later', NOW);
  assert.equal(L.get(s, i.id).tally.n, 40);
});
test('everything in the scene has a real place, in every scene and shape', () => {
  assert.equal(H.at('sea', 40, .46, 0, true), null);
  for (const [n, of] of [[1, 2], [13, 40], [40, 40], [500, 500]]) {
    H.set(`x${n}`, n, of);
    for (const kind of ['sea', 'pond', 'peak']) for (const as of [.46, 1, 1.8, 4]) {
      const r = H.at(kind, 40, as, 0, true), v = [...r.spots.slice(0, r.n * 4)];
      assert.ok(v.every(Number.isFinite)); assert.equal(r.n, H.size(n, of));
      for (let k = 0; k < r.n; k++) { assert.ok(Math.abs(v[k * 4]) <= as / 2 + .02 || kind === 'pond'); assert.ok(v[k * 4 + 1] > 0 && v[k * 4 + 1] < 1); }
    }
  }
  H.set(null);
});
test('a small window gets larger lanterns and cranes, in the same places', () => {
  const Herd = require('../herd.js'); Herd.set('small', 5, 40);
  for (const kind of ['sea', 'peak']) {
    const a = [...Herd.at(kind, 40, 1.5, 0, true).spots.slice(0, 20)], b = [...Herd.at(kind, 40, 1.5, 0, true, 2).spots.slice(0, 20)];
    a.forEach((v, k) => assert.ok(Math.abs(b[k] - v * (k % 4 === 2 ? 2 : 1)) < 1e-6));
  }
  Herd.set(null);
});
