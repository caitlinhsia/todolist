const test = require('node:test'), assert = require('node:assert/strict'), S = require('../sounds.js'), L = require('../logic.js');
for (const name of S.names) test(`the ${name} sound is even, never too loud, and loops without a click`, () => {
  const { out, level } = S.make(name), loudest = level * S.strength(10);
  assert.ok(level > 0 && Number.isFinite(level));
  for (const o of out) {
    let top = 0, jump = 0;
    for (let i = 0; i < o.length; i++) { assert.ok(Number.isFinite(o[i])); top = Math.max(top, Math.abs(o[i])); if (i) jump = Math.max(jump, Math.abs(o[i] - o[i - 1])); }
    assert.ok(top * level < .6, `peak ${top * level}`);
    assert.ok(top * loudest <= S.MOST + 1e-6, `turned right up ${top * loudest}`);
    assert.ok(Math.abs(o[0] - o.at(-1)) <= jump, 'the seam is no rougher than the rest');
  }
});
test('the chosen sound and volume are kept, and nonsense is dropped', () => {
  const now = Date.now(), s = L.empty(now);
  assert.ok(!('hum' in L.clean(s, now)) && !('loud' in L.clean(s, now)));
  const kept = L.clean({ ...s, hum: 'rain', loud: 8 }, now); assert.deepEqual([kept.hum, kept.loud], ['rain', 8]);
  const bad = L.clean({ ...s, hum: 'drums', loud: 99 }, now); assert.ok(!('hum' in bad) && !('loud' in bad));
});
test('the sound sinks evenly over the end of a timer, and only then', () => {
  const MIN = 6e4, at = (left, total) => S.near(left * MIN, total * MIN);
  assert.deepEqual([at(25, 25), at(3, 25), at(1, 5)], [1, 1, 1], 'full until the last three minutes, or the last fifth of a short one');
  assert.equal(at(0, 25), .25); assert.equal(S.near(-5000, 25 * MIN), .25);
  assert.ok(Math.abs(at(2, 25) / at(1, 25) - at(1, 25) / at(0, 25)) < 1e-9, 'each minute is the same step to the ear');
  for (let ms = 3 * MIN; ms > 0; ms -= 1000) assert.ok(S.near(ms - 1000, 25 * MIN) / S.near(ms, 25 * MIN) > .99, 'no second makes a jump');
});
test('time spent drifted off is not counted', () => {
  const now = Date.now(), MIN = 6e4, setup = () => { const s = L.empty(now), [i] = L.add(s, 'Essay', now); L.bringUp(s, i.id, now); L.start(s, i.id, 25, now); return [s, i]; };
  const [s, i] = setup(); L.drift(s, now + 4 * MIN, now + 15 * MIN); L.start(s, i.id, 5, now + 15 * MIN);
  assert.equal(i.spent, 4 * MIN); assert.equal(L.left(s.focus, now + 15 * MIN), 5 * MIN);
  assert.deepEqual(Object.keys(L.clean(s, now + 15 * MIN).focus).sort(), ['id', 'since', 'total', 'used'], 'and nothing about it is kept');
  const [b, j] = setup(); L.drift(b, now - MIN, now + MIN); assert.equal(j.spent, 0, 'never less than nothing');
});
