const test = require('node:test'), assert = require('node:assert');
const N = require('../stickies.js'), L = require('../logic.js'), Sync = require('../sync.js');
const NOW = new Date(2026, 5, 17, 15).getTime(), a = { id: 'a', text: 'Door code 4417', tab: 'todo', c: 2, x: -300, y: 120 };

test('kept by saves and backups, and absent when never used', () => {
  assert.ok(!('stickies' in L.clean(L.empty(NOW), NOW)));
  const s = L.empty(NOW); N.put(s, a);
  assert.deepEqual(L.clean(JSON.parse(JSON.stringify(s)), NOW).stickies, [a]);
  N.remove(s, 'a'); assert.deepEqual(L.clean(s, NOW).stickies, []); // deleted on purpose, not lost
});
test('anything can be handed in', () => {
  for (const x of [undefined, null, 'x', 5, {}]) assert.equal(N.tidy(x), null);
  assert.deepEqual(N.tidy([null, 3, {}, { id: 'b' }, { id: '__proto__', text: 'x' }, { id: '"><b>', text: 'x' }, { id: 'c', text: '  ' }, a, a]), [a]);
  assert.deepEqual(N.tidy([{ id: 'b', text: ' x ', tab: 'constructor', c: 9, x: 'left', y: 3, junk: 1 }]), [{ id: 'b', text: 'x', tab: 'home' }]);
  assert.deepEqual(N.tidy([{ id: 'b', text: 'x', tab: 'notes', x: 1e9, y: -5 }])[0], { id: 'b', text: 'x', tab: 'notes', x: 3000, y: 0 });
  assert.equal([...N.tidy([{ id: 'b', text: '😀'.repeat(400) }])[0].text].length, 280);
});
test('changing one leaves an earlier copy alone, so Undo works', () => {
  const s = L.empty(NOW); N.put(s, a); const was = s.stickies;
  N.put(s, { ...a, text: 'New' }); assert.equal(was[0].text, 'Door code 4417'); assert.equal(s.stickies[0].text, 'New');
  N.put(s, { ...a, text: '' }); assert.equal(s.stickies[0].text, 'New');
});
test('a new note finds a free place, right edge first', () => {
  const page = { left: -640, right: 640, top: 88, bottom: 720 }, size = { w: 184, h: 100 };
  assert.deepEqual(N.free(size, page, []), { x: 440, y: 88 });
  const p = N.free(size, page, [{ left: 430, right: 640, top: 0, bottom: 300 }]); assert.equal(p.x, 440); assert.ok(p.y >= 308);
  assert.equal(N.free(size, page, [{ left: 400, right: 640, top: 0, bottom: 900 }]).x, -624);
  assert.deepEqual(N.free(size, page, [{ left: -640, right: 640, top: 0, bottom: 900 }]), { x: 440, y: 88 });
});
test('notes reach the other device, with moves and deletes, apart from to-dos and routines', () => {
  const s = L.empty(NOW); N.put(s, a); L.add(s, 'essay', NOW);
  const one = Sync.stickies(s, {}, [], NOW), b = Sync.stickies(L.empty(NOW), {}, [one.book], NOW + 1);
  assert.deepEqual(b.state.stickies, [a]); assert.equal(b.state.items.length, 0); assert.ok(!('routines' in b.state));
  N.put(b.state, { ...a, x: 10, y: 200 });
  const two = Sync.stickies(b.state, b.book, [one.book], NOW + 2), back = Sync.stickies(one.state, one.book, [two.book], NOW + 3);
  assert.equal(back.state.stickies[0].x, 10); N.remove(back.state, 'a');
  const gone = Sync.stickies(back.state, back.book, [two.book], NOW + 4); assert.deepEqual(Sync.stickies(two.state, two.book, [gone.book], NOW + 5).state.stickies, []);
  const none = Sync.stickies(L.empty(NOW), {}, [undefined, {}], NOW); assert.ok(!('stickies' in none.state)); assert.deepEqual(none.book, {});
});
