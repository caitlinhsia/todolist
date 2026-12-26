const test = require('node:test'), assert = require('node:assert');
const Sync = require('../sync.js');
test('a change inside a repeat is noticed, and a different order of keys is not a change', () => {
  const book = Sync.note({}, [{ id: 'a', text: 'gym', repeat: { n: 1, unit: 'week', days: [2] } }], 1);
  assert.equal(Sync.note(book, [{ repeat: { unit: 'week', days: [2], n: 1 }, text: 'gym', id: 'a' }], 5).a.at, 1);
  const next = Sync.note(book, [{ id: 'a', text: 'gym', repeat: { n: 2, unit: 'week', days: [2] } }], 5);
  assert.deepEqual([next.a.at, next.a.item.repeat.n], [5, 2]);
});
