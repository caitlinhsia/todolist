const test = require('node:test'), assert = require('node:assert/strict'), S = require('../sounds.js'), L = require('../logic.js');
for (const name of S.names) test(`the ${name} sound is even, never too loud, and loops without a click`, () => {
  const { out, level } = S.make(name), loudest = level * S.strength(10);
  assert.ok(level > 0 && Number.isFinite(level));
  for (const o of out) {
    let top = 0, jump = 0;
    for (let i = 0; i < o.length; i++) { assert.ok(Number.isFinite(o[i])); top = Math.max(top, Math.abs(o[i])); if (i) jump = Math.max(jump, Math.abs(o[i] - o[i - 1])); }
    assert.ok(top * level < .6, `peak ${top * level}`);
    if (name !== 'pond') assert.ok(top * loudest < 1.6, `turned right up ${top * loudest}`);
    assert.ok(Math.abs(o[0] - o.at(-1)) <= jump, 'the seam is no rougher than the rest');
  }
});
test('the chosen sound and volume are kept, and nonsense is dropped', () => {
  const now = Date.now(), s = L.empty(now);
  assert.ok(!('hum' in L.clean(s, now)) && !('loud' in L.clean(s, now)));
  const kept = L.clean({ ...s, hum: 'rain', loud: 8 }, now); assert.deepEqual([kept.hum, kept.loud], ['rain', 8]);
  const bad = L.clean({ ...s, hum: 'drums', loud: 99 }, now); assert.ok(!('hum' in bad) && !('loud' in bad));
});
