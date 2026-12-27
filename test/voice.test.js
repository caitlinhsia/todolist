const test = require('node:test'), assert = require('node:assert/strict'), V = require('../voice.js'), L = require('../logic.js');
const v = (name, lang = 'en-US', more) => ({ name, lang, localService: true, default: false, ...more });

test('only a voice on the device is ever used', () => {
  const far = { localService: false, default: true };
  assert.equal(V.choose([v('Google US English', 'en-US', far), v('Microsoft Aria Online (Natural)', 'en-US', far)], 'en-US'), null);
  assert.equal(V.choose([v('Google US English', 'en-US', far), v('Plain')], 'en-US').name, 'Plain');
  assert.equal(V.choose([v('Unsure', 'en-US', { localService: undefined })], 'en-US'), null);
  assert.equal(V.choose([], 'en-US'), null);
});
test('a clear voice, close to how the person speaks, and not a joke one', () => {
  const mac = ['Albert', 'Bad News', 'Eddy (English (US))', 'Samantha', 'Zarvox'].map(n => v(n, 'en-US', { default: true }));
  assert.equal(V.choose(mac, 'en-US').name, 'Samantha');
  assert.equal(V.choose([...mac, v('Daniel', 'en-GB')], 'en-GB').name, 'Daniel');
  assert.equal(V.choose([v('Anna', 'de-DE'), v('English', 'en_US')], 'de-DE').name, 'English'); // what the app says is in English
  assert.equal(V.choose([v('Anna', 'de-DE')], 'de-DE'), null);
});
test('the most natural voice comes first, even in another kind of English', () => {
  const all = [v('Samantha', 'en-US', { default: true }), v('Kate (Enhanced)', 'en-GB'), v('Zoe (Premium)', 'en-AU')];
  assert.equal(V.choose(all, 'en-US').name, 'Zoe (Premium)'); assert.equal(V.choose(all.slice(0, 2), 'en-US').name, 'Kate (Enhanced)');
  assert.equal(V.choose([v('Samantha'), v('Bells (Premium)')], 'en-US').name, 'Samantha');
  assert.deepEqual(all.map(V.natural), [false, true, true]);
});
test('what is said is short and plain', () => {
  assert.equal(V.words(['Math homework', V.minutes(15)]), 'Math homework. 15 minutes.');
  assert.equal(V.words(['Ready?', false, undefined, V.minutes(1)]), 'Ready? 1 minute.');
  assert.equal(V.words(['Read https://example.com/a?b=c 📚👩‍💻 now']), 'Read a link now.');
  assert.equal(V.words(['Do 3 of 10 #1 *']), 'Do 3 of 10 #1 *.');
  assert.equal(V.words(['🎉']), '');
  assert.ok(V.words(['word '.repeat(100)]).length <= 161);
});
test('halfway is said once, as it goes by', () => {
  const total = 10 * 6e4, half = V.halfway(), said = [];
  for (let t = 0; t <= total + 5000; t += 1000) if (half('a', t, total)) said.push(t);
  assert.deepEqual(said, [total / 2]);
  assert.equal(half('a', 0, total), false); // started again
  assert.equal(half('a', total / 2 + 900, total), true);
});
test('halfway is not said late, on short timers, or on opening the app past it', () => {
  const at = (from, to, total) => { const h = V.halfway(); if (from !== null) h('a', from, total); return h('a', to, total); };
  assert.equal(at(1000, 5 * 6e4 + 4e4, 10 * 6e4), true); // a background tab is only woken once a minute
  assert.equal(at(1000, 8 * 6e4, 10 * 6e4), false); // was asleep
  assert.equal(at(1000, 6e4, 2 * 6e4), false);
  assert.equal(at(null, 6 * 6e4, 10 * 6e4), false);
  assert.equal(at(1000, 10 * 6e4, 10 * 6e4), false);
  const h = V.halfway(); h('a', 1000, 10 * 6e4); assert.equal(h('b', 5 * 6e4, 10 * 6e4), false);
});
test('speaking is off until it is turned on, and stays on after that', () => {
  const now = Date.now(), s = L.empty(now);
  assert.ok(!('voice' in L.clean(s, now)));
  assert.equal(L.clean({ ...s, voice: 'on' }, now).voice, 'on');
  assert.ok(!('voice' in L.clean({ ...s, voice: true }, now)), 'turned on when it could only be a poor voice, so it starts again as off');
  assert.ok(!('voice' in L.clean({ ...s, voice: 'yes' }, now)));
});
